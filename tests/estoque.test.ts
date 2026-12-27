import { describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque, statusDoSaldo } from '../src/main/servicos/estoque'
import { criarProdutos } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { hashPin } from '../src/core/pin'
import { bancoConfigurado, lojaPadrao } from './ajuda'

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const r = auth.entrar(admin.id, '482915')
  if (!r.ok) throw new Error('login')
  const adm = r.sessao.token
  const mk = (nome: string, unidade: 'UN' | 'KG', preco: number) => {
    const x = prod.salvar(adm, { nome, categoriaId: null, unidade, precoCentavos: preco, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [] })
    if (!x.ok) throw new Error('produto')
    return x.id
  }
  const usuario = (codigo: number, perfil: string, pin: string): string => {
    const id = novoId()
    const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, codigo, 'Func ' + codigo, perfil, lojaPadrao(db), hashPin(pin), t, t)
    const e = auth.entrar(id, pin)
    if (!e.ok) throw new Error('login')
    return e.sessao.token
  }
  return { db, est, caixa, adm, mk, picole: mk('Picolé', 'UN', 199), acai: mk('Açaí', 'KG', 5990), usuario }
}
const saldoDe = (est: ReturnType<typeof criarEstoque>, tk: string, id: string) => est.saldos(tk).find((s) => s.produtoId === id)!

describe('estoque', () => {
  it('status: ok, baixo, zerado, negativo', () => {
    expect(statusDoSaldo(10000, 5000)).toBe('ok')
    expect(statusDoSaldo(5000, 5000)).toBe('baixo')
    expect(statusDoSaldo(0, 5000)).toBe('zerado')
    expect(statusDoSaldo(-1000, 0)).toBe('negativo')
    expect(statusDoSaldo(3000, 0)).toBe('ok') // sem mínimo definido não alerta
  })
  it('entrada soma, perda e saída subtraem, e perda exige motivo', () => {
    const { est, adm, picole } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 100_000, motivo: '' })
    est.movimentar(adm, { produtoId: picole, tipo: 'perda', qtdMilli: 5000, motivo: 'derreteu' })
    est.movimentar(adm, { produtoId: picole, tipo: 'saida', qtdMilli: 2000, motivo: 'degustação' })
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(93_000)
    expect(() => est.movimentar(adm, { produtoId: picole, tipo: 'perda', qtdMilli: 1000, motivo: '' })).toThrow(/motivo/)
    expect(() => est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 1500, motivo: '' })).toThrow(/inteiras/)
    expect(() => est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 0, motivo: '' })).toThrow(/inválida/)
  })
  it('a venda baixa o estoque e o saldo pode ficar negativo (venda nunca é barrada)', () => {
    const { est, caixa, adm, picole, acai } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 10_000, motivo: '' })
    est.movimentar(adm, { produtoId: acai, tipo: 'entrada', qtdMilli: 5000, motivo: '' }) // 5 kg
    caixa.abrir(adm, 0)
    caixa.registrarVenda(adm, { id: randomUUID(), itens: [{ produtoId: picole, qtdMilli: 3000 }, { produtoId: acai, qtdMilli: 350 }], pagamentos: [{ forma: 'pix', valorCentavos: 2694 }] })
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(7000)
    expect(saldoDe(est, adm, acai).saldoMilli).toBe(4650)
    caixa.registrarVenda(adm, { id: randomUUID(), itens: [{ produtoId: picole, qtdMilli: 9000 }], pagamentos: [{ forma: 'pix', valorCentavos: 1791 }] })
    const s = saldoDe(est, adm, picole)
    expect(s.saldoMilli).toBe(-2000)
    expect(s.status).toBe('negativo')
  })
  it('venda repetida (mesmo id) baixa o estoque uma única vez', () => {
    const { est, caixa, adm, picole } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 10_000, motivo: '' })
    caixa.abrir(adm, 0)
    const v = { id: randomUUID(), itens: [{ produtoId: picole, qtdMilli: 1000 }], pagamentos: [{ forma: 'pix' as const, valorCentavos: 199 }] }
    caixa.registrarVenda(adm, v)
    caixa.registrarVenda(adm, v)
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(9000)
  })
  it('venda inválida não mexe no estoque', () => {
    const { est, caixa, adm, picole } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 10_000, motivo: '' })
    caixa.abrir(adm, 0)
    expect(() => caixa.registrarVenda(adm, { id: randomUUID(), itens: [{ produtoId: picole, qtdMilli: 1000 }], pagamentos: [{ forma: 'dinheiro', valorCentavos: 100 }] })).toThrow()
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(10_000)
  })
  it('contagem de inventário grava só a diferença e deixa o rastro', () => {
    const { est, adm, picole } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 50_000, motivo: '' })
    expect(est.ajustar(adm, { produtoId: picole, contadoMilli: 47_000, motivo: '' }).diferencaMilli).toBe(-3000)
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(47_000)
    expect(est.ajustar(adm, { produtoId: picole, contadoMilli: 47_000, motivo: '' }).diferencaMilli).toBe(0)
    const h = est.historico(adm, picole)
    expect(h.map((m) => [m.tipo, m.qtdMilli])).toEqual([['ajuste', -3000], ['entrada', 50_000]])
  })
  it('estoque mínimo gera o alerta de estoque baixo', () => {
    const { est, adm, picole } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 20_000, motivo: '' })
    est.minimo(adm, picole, 24_000)
    expect(saldoDe(est, adm, picole).status).toBe('baixo')
    est.minimo(adm, picole, 10_000)
    expect(saldoDe(est, adm, picole).status).toBe('ok')
    est.minimo(adm, picole, 5000)
    expect(saldoDe(est, adm, picole).minimoMilli).toBe(5000)
  })
  it('permissões: operador consulta mas não mexe; estoquista dá entrada mas não ajusta', () => {
    const { est, adm, picole, usuario } = ambiente()
    const op = usuario(2, 'operador', '2468')
    expect(est.saldos(op)).toHaveLength(2)
    expect(() => est.movimentar(op, { produtoId: picole, tipo: 'entrada', qtdMilli: 1000, motivo: '' })).toThrow(/permissão/)
    const e = usuario(3, 'estoquista', '1357')
    est.movimentar(e, { produtoId: picole, tipo: 'entrada', qtdMilli: 1000, motivo: '' })
    expect(() => est.ajustar(e, { produtoId: picole, contadoMilli: 0, motivo: '' })).toThrow(/permissão/)
    expect(() => est.minimo(e, picole, 1000)).toThrow(/permissão/)
    expect(saldoDe(est, adm, picole).saldoMilli).toBe(1000)
  })
})

describe('estoque rápido', () => {
  it('entrada em lote grava tudo de uma vez, com lote e validade', () => {
    const a = ambiente()
    const p1 = a.mk('Pote 2L', 'UN', 2490); const p2 = a.mk('Açaí kg', 'KG', 3990)
    expect(a.est.entradaLote(a.adm, [{ produtoId: p1, qtdMilli: 12000, lote: 'L1', validade: '2027-06-30' }, { produtoId: p2, qtdMilli: 2500 }], '')).toEqual({ itens: 2 })
    const s = a.est.saldos(a.adm)
    expect(s.find((x) => x.produtoId === p1)?.saldoMilli).toBe(12000)
    expect(s.find((x) => x.produtoId === p2)?.saldoMilli).toBe(2500)
    expect(a.est.validades(a.adm)).toEqual([])
  })
  it('entrada em lote é tudo ou nada', () => {
    const a = ambiente()
    const p1 = a.mk('Pote 2L', 'UN', 2490)
    expect(() => a.est.entradaLote(a.adm, [{ produtoId: p1, qtdMilli: 5000 }, { produtoId: p1, qtdMilli: 1500 }], '')).toThrow(/inteiras/)
    expect(a.est.saldos(a.adm).find((x) => x.produtoId === p1)?.saldoMilli).toBe(0)
    expect(() => a.est.entradaLote(a.adm, [], '')).toThrow()
  })
  it('contagem em lote corrige só o que tem diferença', () => {
    const a = ambiente()
    const p1 = a.mk('Pote 2L', 'UN', 2490); const p2 = a.mk('Pote 1L', 'UN', 1490)
    a.est.entradaLote(a.adm, [{ produtoId: p1, qtdMilli: 10000 }, { produtoId: p2, qtdMilli: 5000 }], '')
    expect(a.est.contagemLote(a.adm, [{ produtoId: p1, contadoMilli: 8000 }, { produtoId: p2, contadoMilli: 5000 }])).toEqual({ ajustados: 1 })
    const s = a.est.saldos(a.adm)
    expect(s.find((x) => x.produtoId === p1)?.saldoMilli).toBe(8000)
    expect(s.find((x) => x.produtoId === p2)?.saldoMilli).toBe(5000)
  })
})

describe('avisar que um produto acabou', () => {
  it('a funcionária avisa: o estoque vai a 0 na hora, vira aviso para a nuvem; repetido na mesma hora não duplica o aviso', () => {
    const { db, est, picole, acai, adm, usuario } = ambiente()
    est.movimentar(adm, { produtoId: picole, tipo: 'entrada', qtdMilli: 28000, motivo: 'nota' })
    const op = usuario(7, 'operador', '713529')
    const r = est.avisarFalta(op, [picole, acai])
    expect(r).toEqual({ avisados: 2, repetidos: 0 })
    const saldo = (id: string) => (db.prepare('SELECT COALESCE(SUM(qtd_milli),0) q FROM estoque_movimentos WHERE produto_id = ?').get(id) as { q: number }).q
    expect(saldo(picole)).toBe(0)
    expect((db.prepare("SELECT motivo FROM estoque_movimentos WHERE produto_id = ? AND tipo = 'ajuste'").get(picole) as { motivo: string }).motivo).toMatch(/^Esgotado/)
    const linhas = db.prepare("SELECT detalhe, loja_id FROM auditoria WHERE acao = 'PRODUTO_ACABOU' ORDER BY detalhe").all() as { detalhe: string; loja_id: string }[]
    expect(linhas.map((l) => l.detalhe)).toEqual(['Açaí', 'Picolé'])
    expect(linhas[0].loja_id).toBe(lojaPadrao(db))
    expect(est.avisarFalta(op, [picole])).toEqual({ avisados: 0, repetidos: 1 })
    expect(() => est.avisarFalta(op, [])).toThrow(/Escolha/)
  })
})
