import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarProdutos } from '../src/main/servicos/produtos'
import { criarPromocoes, diaLocal } from '../src/main/servicos/promocoes'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const pro = criarPromocoes(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const adm = l.sessao.token
  const p = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('produto')
  caixa.abrir(adm, 0)
  const hoje = diaLocal(relogio.agora())
  return { db, prod, caixa, pro, adm, pid: p.id, hoje }
}

describe('promoções', () => {
  it('valida preço (menor que o normal) e datas', () => {
    const a = amb()
    expect(a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 1000, inicio: a.hoje, fim: a.hoje, ativo: true }).ok).toBe(false)
    expect(a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 800, inicio: '2026-12-20', fim: '2026-12-10', ativo: true }).ok).toBe(false)
    expect(a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 800, inicio: a.hoje, fim: a.hoje, ativo: true }).ok).toBe(true)
  })
  it('vigente: aparece na lista de produtos e a venda cobra o preço da promoção', () => {
    const a = amb()
    a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 800, inicio: a.hoje, fim: a.hoje, ativo: true })
    expect(a.prod.listar(a.adm, {})[0].promoCentavos).toBe(800)
    const v = a.caixa.registrarVenda(a.adm, { id: novoId(), itens: [{ produtoId: a.pid, qtdMilli: 2000 }], pagamentos: [{ forma: 'dinheiro', valorCentavos: 1600 }] })
    expect(v.totalCentavos).toBe(1600)
  })
  it('pausada ou fora do período não vale', () => {
    const a = amb()
    a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 800, inicio: a.hoje, fim: a.hoje, ativo: false })
    a.pro.salvar(a.adm, { produtoId: a.pid, precoPromoCentavos: 700, inicio: '2020-01-01', fim: '2020-01-02', ativo: true })
    expect(a.prod.listar(a.adm, {})[0].promoCentavos).toBeNull()
    expect(a.pro.listar(a.adm).map((x) => x.situacao).sort()).toEqual(['encerrada', 'pausada'])
  })
})
