import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarProdutos } from '../src/main/servicos/produtos'
import { bancoConfigurado } from './ajuda'

describe('quantidade em estoque no cadastro do produto', () => {
  it('cadastro entra como estoque inicial; edição vira ajuste; sem mexer não lança nada', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const prod = criarProdutos(db, auth, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const t = l.sessao.token
    const base = { nome: 'Picolé', categoriaId: null, unidade: 'UN' as const, precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] }
    expect(prod.salvar(t, { ...base, estoqueMilli: -1 }).ok).toBe(false)
    const r = prod.salvar(t, { ...base, estoqueMilli: 12000 }); if (!r.ok) throw new Error('x')
    expect(prod.listar(t, {})[0].saldoMilli).toBe(12000)
    prod.salvar(t, { ...base, id: r.id, estoqueMilli: 10000 })
    prod.salvar(t, { ...base, id: r.id })
    prod.salvar(t, { ...base, id: r.id, estoqueMilli: 10000 })
    const movs = db.prepare('SELECT tipo, qtd_milli FROM estoque_movimentos ORDER BY criado_em').all() as { tipo: string; qtd_milli: number }[]
    expect(movs).toEqual([{ tipo: 'entrada', qtd_milli: 12000 }, { tipo: 'ajuste', qtd_milli: -2000 }])
    expect(prod.listar(t, {})[0].saldoMilli).toBe(10000)
  })
})
