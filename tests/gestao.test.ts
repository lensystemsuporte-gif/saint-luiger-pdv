import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { ymd } from '../src/main/servicos/fechamentos'
import { criarGestao } from '../src/main/servicos/gestao'
import { criarProdutos } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const g = criarGestao(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const t = l.sessao.token
  const p = prod.salvar(t, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('p')
  est.movimentar(t, { produtoId: p.id, tipo: 'entrada', qtdMilli: 100_000, motivo: '' })
  caixa.abrir(t, 0)
  const vender = (q: number) => caixa.registrarVenda(t, { id: novoId(), itens: [{ produtoId: p.id, qtdMilli: q * 1000 }], pagamentos: [{ forma: 'dinheiro', valorCentavos: q * 1000 }] })
  return { g, t, caixa, vender, dia: ymd(relogio.agora()) }
}

describe('financeiro', () => {
  it('resultado = vendas − custo + receitas − despesas lançadas − despesas do caixa', () => {
    const a = amb()
    a.vender(10) // 100,00 de venda, custo 40,00
    a.caixa.movimento(a.t, { tipo: 'despesa', valorCentavos: 500, motivo: 'gelo' })
    expect(a.g.salvar(a.t, { tipo: 'despesa', categoria: 'Aluguel', descricao: '', valorCentavos: 2000, data: a.dia }).ok).toBe(true)
    expect(a.g.salvar(a.t, { tipo: 'receita', categoria: 'Outras', descricao: 'evento', valorCentavos: 300, data: a.dia }).ok).toBe(true)
    const r = a.g.resumo(a.t, 'dia', a.dia)
    expect(r).toMatchObject({ vendasCentavos: 10000, custoCentavos: 4000, lucroBrutoCentavos: 6000, despesasCaixaCentavos: 500, receitasExtrasCentavos: 300, despesasLancadasCentavos: 2000, resultadoCentavos: 3800 })
    expect(r.despesasPorCategoria.map((x) => x.categoria)).toEqual(['Aluguel', 'Despesas pagas no caixa'])
  })
  it('valida, edita, exclui e respeita o período', () => {
    const a = amb()
    expect(a.g.salvar(a.t, { tipo: 'despesa', categoria: 'x', descricao: '', valorCentavos: 0, data: '2026-02-31' })).toMatchObject({ ok: false })
    const r = a.g.salvar(a.t, { tipo: 'despesa', categoria: 'Energia', descricao: '', valorCentavos: 1000, data: '2026-11-05' })
    if (!r.ok) throw new Error('x')
    expect(a.g.resumo(a.t, 'mes', '2026-11-20').despesasLancadasCentavos).toBe(1000)
    expect(a.g.resumo(a.t, 'mes', '2026-12-20').despesasLancadasCentavos).toBe(0)
    a.g.salvar(a.t, { id: r.id, tipo: 'despesa', categoria: 'Energia', descricao: '', valorCentavos: 1500, data: '2026-11-05' })
    expect(a.g.resumo(a.t, 'mes', '2026-11-20').despesasLancadasCentavos).toBe(1500)
    a.g.excluir(a.t, r.id)
    expect(a.g.resumo(a.t, 'mes', '2026-11-20').lancamentos).toHaveLength(0)
  })
  it('exige permissão', () => {
    const a = amb()
    expect(() => a.g.resumo('falso', 'dia', a.dia)).toThrow()
  })
})

describe('relatório de vendas', () => {
  it('ranking de produtos, lucro, categoria e hora', () => {
    const a = amb()
    a.vender(3); a.vender(2)
    const r = a.g.vendas(a.t, 'dia', a.dia)
    expect(r).toMatchObject({ vendas: 2, totalCentavos: 5000, lucroCentavos: 3000 })
    expect(r.produtos[0]).toMatchObject({ nome: 'Picolé', qtdMilli: 5000, totalCentavos: 5000 })
    expect(r.porCategoria[0].nome).toBe('Sem categoria')
    expect(r.porHora.reduce((s, h) => s + h.vendas, 0)).toBe(2)
  })
})
