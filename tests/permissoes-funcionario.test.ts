import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarFuncionarios } from '../src/main/servicos/funcionarios'
import { criarProdutos } from '../src/main/servicos/produtos'
import { bancoConfigurado } from './ajuda'

describe('permissões por funcionário', () => {
  it('operador já pode cadastrar produto e criar categoria; o dono marca o que cada um pode', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const fun = criarFuncionarios(db, auth, relogio.agora)
    const a = db.prepare('SELECT id, loja_id FROM usuarios WHERE codigo = 1').get() as { id: string; loja_id: string | null }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const adm = l.sessao.token
    const lojaId = (db.prepare('SELECT id FROM lojas LIMIT 1').get() as { id: string }).id
    const r = fun.salvar(adm, { nome: 'Maria', perfilId: 'operador', lojaId, pin: '4821' }); if (!r.ok) throw new Error(JSON.stringify(r.erros))
    const base = fun.permissoesDe(adm, r.id)
    expect(base).toContain('produtos.editar')
    // tira produtos.editar e libera desconto
    fun.salvarPermissoes(adm, r.id, [...base.filter((p) => p !== 'produtos.editar'), 'pdv.desconto'])
    const dep = fun.permissoesDe(adm, r.id)
    expect(dep).not.toContain('produtos.editar')
    expect(dep).toContain('pdv.desconto')
    // a própria conta e o admin não podem ser mexidos
    expect(() => fun.salvarPermissoes(adm, a.id, [])).toThrow()
    // Maria sem produtos.editar não cria categoria; com a permissão, cria
    const m = auth.entrar(r.id, '4821'); if (!m.ok) throw new Error('login maria')
    const prod = criarProdutos(db, auth, relogio.agora)
    expect(() => prod.salvarCategoria(m.sessao.token, { nome: 'Bolos', precoPadraoCentavos: null })).toThrow()
    fun.salvarPermissoes(adm, r.id, [...dep, 'produtos.editar'])
    const m2 = auth.entrar(r.id, '4821'); if (!m2.ok) throw new Error('login maria 2')
    expect(prod.salvarCategoria(m2.sessao.token, { nome: 'Bolos', precoPadraoCentavos: null }).ok).toBe(true)
  })
})
