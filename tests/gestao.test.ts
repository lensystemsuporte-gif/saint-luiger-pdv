import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarGestao } from '../src/main/servicos/gestao'
import { criarProdutos } from '../src/main/servicos/produtos'
import { hashPin } from '../src/core/pin'
import { ymd } from '../src/main/servicos/fechamentos'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado, lojaPadrao } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const g = criarGestao(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const adm = l.sessao.token
  const p = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('produto')
  est.movimentar(adm, { produtoId: p.id, tipo: 'entrada', qtdMilli: 100_000, motivo: '' })
  caixa.abrir(adm, 0)
  const vender = (qtd: number) => caixa.registrarVenda(adm, { id: novoId(), itens: [{ produtoId: p.id, qtdMilli: qtd * 1000 }], pagamentos: [{ forma: 'dinheiro', valorCentavos: qtd * 1000 }] })
  const op = (() => {
    const id = novoId(); const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, 20, 'Op', 'operador', lojaPadrao(db), hashPin('2468'), t, t)
    const x = auth.entrar(id, '2468'); if (!x.ok) throw new Error('x'); return x.sessao.token
  })()
  return { g, adm, op, vender, caixa, relogio, hoje: ymd(relogio.agora()) }
}
const L = (data: string, over = {}) => ({ tipo: 'despesa' as const, categoria: 'Aluguel', descricao: '', valorCentavos: 50000, data, ...over })

describe('financeiro', () => {
  it('resultado = vendas − custo + receitas extras − despesas (lançadas e do caixa)', () => {
    const a = amb()
    a.vender(10) // 100,00 vendido, custo 40,00
    a.caixa.movimento(a.adm, { tipo: 'despesa', valorCentavos: 500, motivo: 'gelo' })
    expect(a.g.salvar(a.adm, L(a.hoje, { valorCentavos: 2000, categoria: 'Energia' })).ok).toBe(true)
    expect(a.g.salvar(a.adm, L(a.hoje, { tipo: 'receita', categoria: 'Outros', valorCentavos: 300 })).ok).toBe(true)
    const r = a.g.resumo(a.adm, 'mes', a.hoje)
    expect(r).toMatchObject({ vendasCentavos: 10000, custoCentavos: 4000, lucroBrutoCentavos: 6000, despesasCaixaCentavos: 500, despesasLancadasCentavos: 2000, receitasExtrasCentavos: 300 })
    expect(r.resultadoCentavos).toBe(10000 - 4000 + 300 - 2000 - 500)
    expect(r.despesasPorCategoria.map((c) => c.categoria)).toEqual(['Energia', 'Despesas pagas no caixa'])
  })
  it('lançamento de outro mês não entra; editar e excluir funcionam', () => {
    const a = amb()
    const r1 = a.g.salvar(a.adm, L('2026-01-10')); if (!r1.ok) throw new Error('x')
    expect(a.g.resumo(a.adm, 'mes', a.hoje).lancamentos).toHaveLength(0)
    expect(a.g.resumo(a.adm, 'mes', '2026-01-20').lancamentos).toHaveLength(1)
    expect(a.g.salvar(a.adm, { ...L('2026-01-10', { valorCentavos: 70000 }), id: r1.id }).ok).toBe(true)
    expect(a.g.resumo(a.adm, 'mes', '2026-01-20').despesasLancadasCentavos).toBe(70000)
    a.g.excluir(a.adm, r1.id)
    expect(a.g.resumo(a.adm, 'mes', '2026-01-20').lancamentos).toHaveLength(0)
  })
  it('valida e exige permissão', () => {
    const a = amb()
    expect(a.g.salvar(a.adm, L('2026-02-31')).ok).toBe(false)
    expect(a.g.salvar(a.adm, L(a.hoje, { valorCentavos: 0, categoria: '' }))).toMatchObject({ ok: false })
    expect(() => a.g.resumo(a.op, 'dia', a.hoje)).toThrow(/permissão/)
    expect(() => a.g.salvar(a.op, L(a.hoje))).toThrow(/permissão/)
    expect(() => a.g.vendas(a.op, 'dia', a.hoje)).toThrow(/permissão/)
  })
})

describe('relatório de vendas', () => {
  it('ranking de produtos, lucro, categoria e hora; cancelada não conta', () => {
    const a = amb()
    a.vender(3); const v = a.vender(2)
    a.caixa.cancelarVenda(a.adm, { vendaId: v.id, motivo: 'erro' })
    const r = a.g.vendas(a.adm, 'dia', a.hoje)
    expect(r).toMatchObject({ vendas: 1, totalCentavos: 3000, lucroCentavos: 1800 })
    expect(r.produtos).toEqual([{ produtoId: expect.any(String), nome: 'Picolé', unidade: 'UN', qtdMilli: 3000, totalCentavos: 3000, lucroCentavos: 1800 }])
    expect(r.porCategoria).toEqual([{ nome: 'Sem categoria', totalCentavos: 3000 }])
    expect(r.porHora).toHaveLength(1)
    expect(r.porHora[0].vendas).toBe(1)
  })
})
