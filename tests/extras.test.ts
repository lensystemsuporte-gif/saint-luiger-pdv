import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarProdutos } from '../src/main/servicos/produtos'
import { criarFuncionarios } from '../src/main/servicos/funcionarios'
import { novoId } from '../src/main/servicos/base'
import { abrirEMigrar } from '../src/main/db/banco'
import { configuracaoInicial } from '../src/main/servicos/setup'
import { digitoEan13, lerEtiquetaBalanca } from '../src/core/balanca'
import { ID_AVULSO } from '../src/shared/ids'
import { bancoConfigurado, criarRelogio } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const t = l.sessao.token
  const caixa = criarCaixa(db, auth, relogio.agora); caixa.abrir(t, 0)
  return { db, relogio, auth, t, caixa, prod: criarProdutos(db, auth, relogio.agora), est: criarEstoque(db, auth, relogio.agora) }
}
const etiqueta = (onze: string): string => { const doze = '2' + onze; return doze + digitoEan13(doze) }

describe('extras', () => {
  it('produtos da lista e do balcão nascem uma vez, sem duplicar', () => {
    const r = criarRelogio()
    const db = abrirEMigrar(':memory:', r.agora)
    const nomes = (db.prepare("SELECT nome, preco_centavos FROM produtos WHERE id LIKE '5a1e0000-%' ORDER BY nome").all() as { nome: string; preco_centavos: number }[])
    expect(nomes.find((p) => p.nome === 'Delicinho')?.preco_centavos).toBe(199)
    expect(nomes.find((p) => p.nome === 'Açaí grande')?.preco_centavos).toBe(3000)
    expect(nomes).toHaveLength(18)
    void configuracaoInicial
  })
  it('item avulso: vende com nome e valor digitados, não mexe no estoque', () => {
    const a = amb()
    const v = a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: ID_AVULSO, qtdMilli: 2000, avulso: { nome: 'Bolo de pote', precoCentavos: 750 } }], pagamentos: [{ forma: 'pix', valorCentavos: 1500 }] })
    expect(v.totalCentavos).toBe(1500)
    expect((a.db.prepare('SELECT nome FROM venda_itens').get() as { nome: string }).nome).toBe('Avulso: Bolo de pote')
    expect((a.db.prepare("SELECT COUNT(*) n FROM estoque_movimentos WHERE produto_id = ?").get(ID_AVULSO) as { n: number }).n).toBe(0)
    expect(() => a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: ID_AVULSO, qtdMilli: 1000 }], pagamentos: [{ forma: 'pix', valorCentavos: 1 }] })).toThrow()
    expect(a.prod.listar(a.t, {}).some((p) => p.id === ID_AVULSO)).toBe(false)
  })
  it('etiqueta da balança: lê código e valor, confere o dígito', () => {
    const c = etiqueta('00120001250')
    expect(lerEtiquetaBalanca(c, { digitos: 4, modo: 'preco' })).toEqual({ plu: 12, valor: 1250 })
    expect(lerEtiquetaBalanca(etiqueta('00012001250'), { digitos: 5, modo: 'preco' })).toEqual({ plu: 12, valor: 1250 })
    expect(lerEtiquetaBalanca(c.slice(0, 12) + ((Number(c[12]) + 1) % 10), { digitos: 4, modo: 'preco' })).toBeNull()
    expect(lerEtiquetaBalanca('7891234567895', { digitos: 4, modo: 'preco' })).toBeNull()
  })
  it('venda pela etiqueta com preço: vale o valor impresso; código da balança é único', () => {
    const a = amb()
    const r = a.prod.salvar(a.t, { nome: 'Sorvete a quilo', categoriaId: null, unidade: 'KG', precoCentavos: 4990, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [], plu: 12 })
    if (!r.ok) throw new Error(JSON.stringify(r.erros))
    expect(a.prod.salvar(a.t, { nome: 'Outro', categoriaId: null, unidade: 'KG', precoCentavos: 100, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [], plu: 12 }).ok).toBe(false)
    expect(a.prod.listar(a.t, {})[0].plu).toBe(12)
    const qtd = Math.round((1237 * 1000) / 4990)
    const v = a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: r.id, qtdMilli: qtd, totalCentavos: 1237 }], pagamentos: [{ forma: 'pix', valorCentavos: 1237 }] })
    expect(v.totalCentavos).toBe(1237)
    expect(() => a.caixa.registrarVenda(a.t, { id: novoId(), itens: [{ produtoId: r.id, qtdMilli: qtd, totalCentavos: 5000 }], pagamentos: [{ forma: 'pix', valorCentavos: 5000 }] })).toThrow(/etiqueta/)
  })
  it('validade e lote: entrada grava e aparece como vencendo', () => {
    const a = amb()
    const r = a.prod.salvar(a.t, { nome: 'Pote 2L', categoriaId: null, unidade: 'UN', precoCentavos: 2490, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [] })
    if (!r.ok) throw new Error('x')
    const em = (d: number): string => new Date(a.relogio.agora().getTime() + d * 86_400_000).toISOString().slice(0, 10)
    a.est.movimentar(a.t, { produtoId: r.id, tipo: 'entrada', qtdMilli: 5000, motivo: '', lote: 'L123', validade: em(10) })
    a.est.movimentar(a.t, { produtoId: r.id, tipo: 'entrada', qtdMilli: 5000, motivo: '', validade: em(90) })
    expect(() => a.est.movimentar(a.t, { produtoId: r.id, tipo: 'entrada', qtdMilli: 1000, motivo: '', validade: '31/12/2026' })).toThrow(/validade/)
    const v = a.est.validades(a.t)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ lote: 'L123', nome: 'Pote 2L' })
    expect(v[0].dias).toBeGreaterThanOrEqual(9)
  })
})

describe('custo só para os donos', () => {
  it('funcionária não vê o custo e, ao editar o produto, não apaga o custo gravado', () => {
    const a = amb()
    const r = a.prod.salvar(a.t, { nome: 'Pote 2L', categoriaId: null, unidade: 'UN', precoCentavos: 2490, custoCentavos: 1390, fornecedor: '', ativo: true, codigos: [] })
    if (!r.ok) throw new Error('x')
    const lojaId = (a.db.prepare('SELECT id FROM lojas LIMIT 1').get() as { id: string }).id
    const fun = criarFuncionarios(a.db, a.auth, a.relogio.agora)
    const m = fun.salvar(a.t, { nome: 'Maria', perfilId: 'operador', lojaId, pin: '4821' }); if (!m.ok) throw new Error('m')
    const l = a.auth.entrar(m.id, '4821'); if (!l.ok) throw new Error('login')
    expect(a.prod.listar(l.sessao.token, {})[0].custoCentavos).toBe(0)
    expect(a.prod.salvar(l.sessao.token, { id: r.id, nome: 'Pote 2L Chocolate', categoriaId: null, unidade: 'UN', precoCentavos: 2490, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [] }).ok).toBe(true)
    expect(a.prod.listar(a.t, {})[0]).toMatchObject({ nome: 'Pote 2L Chocolate', custoCentavos: 1390 })
  })
})
