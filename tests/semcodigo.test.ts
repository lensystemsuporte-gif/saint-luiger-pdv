import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarProdutos } from '../src/main/servicos/produtos'
import { bancoConfigurado } from './ajuda'

describe('produto sem código de barras', () => {
  const amb = () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const prod = criarProdutos(db, auth, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    return { prod, token: l.sessao.token }
  }
  it('cadastra sem código e aparece na lista e na busca por nome', () => {
    const { prod, token } = amb()
    const r = prod.salvar(token, { nome: 'Açaí no copo', categoriaId: null, unidade: 'UN', precoCentavos: 1500, custoCentavos: 0, fornecedor: '', ativo: true, codigos: [] })
    expect(r.ok).toBe(true)
    expect(prod.listar(token, { busca: 'acai' })[0].codigos).toEqual([])
  })
  it('importar sem código duas vezes não duplica e repetido no arquivo é recusado', () => {
    const { prod, token } = amb()
    const csv = 'Nome;Preço\nSundae;8,00\nBolo gelado;6,50\nSundae;9\n'
    expect(prod.importar(token, csv, true)).toMatchObject({ criar: 2, erros: 1 })
    expect(prod.importar(token, 'Nome;Preço\nSundae;8,50', true)).toMatchObject({ atualizar: 1, criar: 0 })
    expect(prod.listar(token, {}).map((p) => p.nome)).toEqual(['Bolo gelado', 'Sundae'])
  })
})
