import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarProdutos } from '../src/main/servicos/produtos'
import { bancoConfigurado } from './ajuda'

const FOTO = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='
describe('foto do produto', () => {
  it('salva, mantém quando não informada, remove e recusa lixo', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const prod = criarProdutos(db, auth, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const t = l.sessao.token
    const base = { nome: 'Picolé', categoriaId: null, unidade: 'UN' as const, precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] }
    expect(prod.salvar(t, { ...base, foto: 'http://x/a.png' }).ok).toBe(false)
    const r = prod.salvar(t, { ...base, foto: FOTO }); if (!r.ok) throw new Error('x')
    expect(prod.listar(t, {})[0].foto).toBe(FOTO)
    prod.salvar(t, { ...base, id: r.id, nome: 'Picolé 2' })
    expect(prod.listar(t, {})[0].foto).toBe(FOTO)
    prod.salvar(t, { ...base, id: r.id, foto: null })
    expect(prod.listar(t, {})[0].foto).toBeNull()
  })
})
