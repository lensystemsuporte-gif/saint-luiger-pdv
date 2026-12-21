import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarProdutos } from '../src/main/servicos/produtos'
import { criarZerar } from '../src/main/servicos/zerar'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

function amb(nuvem: number | null) {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const t = l.sessao.token
  const prod = criarProdutos(db, auth, relogio.agora)
  const r = prod.salvar(t, { nome: 'Pote', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 500, fornecedor: '', ativo: true, codigos: ['789'], estoqueMilli: 10000 })
  if (!r.ok) throw new Error('p')
  const caixa = criarCaixa(db, auth, relogio.agora); caixa.abrir(t, 0)
  caixa.registrarVenda(t, { id: novoId(), itens: [{ produtoId: r.id, qtdMilli: 1000 }], pagamentos: [{ forma: 'pix', valorCentavos: 1000 }] })
  let backups = 0
  const z = criarZerar(db, auth, relogio.agora, async () => nuvem, () => { backups++ })
  return { db, t, z, caixa, prodId: r.id, backups: () => backups }
}
const n = (db: ReturnType<typeof amb>['db'], t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n

describe('zerar dados de teste', () => {
  it('apaga o movimento, mantém o cadastro, faz backup e a numeração recomeça', async () => {
    const a = amb(0)
    await expect(a.z.zerar(a.t, 'zera')).rejects.toThrow(/ZERAR/)
    const r = await a.z.zerar(a.t, 'zerar')
    expect(r.apagados).toBeGreaterThan(0)
    expect(a.backups()).toBe(1)
    for (const t of ['vendas', 'venda_itens', 'venda_pagamentos', 'caixa_sessoes', 'estoque_movimentos']) expect(n(a.db, t), t).toBe(0)
    expect(n(a.db, 'produto_codigos_barras')).toBe(1)
    expect((a.db.prepare("SELECT custo_centavos AS c FROM produtos WHERE nome = 'Pote'").get() as { c: number }).c).toBe(500)
    expect((a.db.prepare('SELECT acao FROM auditoria').all() as { acao: string }[]).map((x) => x.acao)).toEqual(['SISTEMA_ZERADO'])
    a.caixa.abrir(a.t, 0)
    const v = a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: a.prodId, qtdMilli: 1000 }], pagamentos: [{ forma: 'pix', valorCentavos: 1000 }] })
    expect(v.numero).toBe(1)
  })
  it('não zera se a nuvem ainda tem vendas de teste ou está sem internet', async () => {
    const a = amb(3)
    await expect(a.z.zerar(a.t, 'ZERAR')).rejects.toThrow(/limpar a nuvem/)
    expect(n(a.db, 'vendas')).toBe(1)
    const b = amb(null)
    await expect(b.z.zerar(b.t, 'ZERAR')).rejects.toThrow(/internet/)
  })
})

describe('zerar só vendas', () => {
  it('apaga vendas e caixas, devolve o estoque e mantém entradas e auditoria', async () => {
    const a = amb(0)
    const saldo = () => (a.db.prepare('SELECT COALESCE(SUM(qtd_milli),0) AS s FROM estoque_movimentos WHERE produto_id = ?').get(a.prodId) as { s: number }).s
    expect(saldo()).toBe(9000)
    await a.z.zerar(a.t, 'ZERAR', 'vendas')
    for (const t of ['vendas', 'venda_itens', 'venda_pagamentos', 'caixa_sessoes']) expect(n(a.db, t), t).toBe(0)
    expect(saldo()).toBe(10000)
    expect(n(a.db, 'auditoria')).toBeGreaterThan(1)
    expect((a.db.prepare("SELECT COUNT(*) AS n FROM sync_outbox WHERE entidade IN ('vendas','caixa_sessoes')").get() as { n: number }).n).toBe(0)
    a.caixa.abrir(a.t, 0)
    expect(a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: a.prodId, qtdMilli: 1000 }], pagamentos: [{ forma: 'pix', valorCentavos: 1000 }] }).numero).toBe(1)
  })
})
