import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarContasPagar } from '../src/main/servicos/contas-pagar'
import { diaLocal } from '../src/main/servicos/promocoes'
import { bancoConfigurado } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const c = criarContasPagar(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  return { db, c, adm: l.sessao.token, hoje: diaLocal(relogio.agora()) }
}

describe('contas a pagar', () => {
  it('valida e lista com situação', () => {
    const a = amb()
    expect(a.c.salvar(a.adm, { descricao: '', fornecedor: '', valorCentavos: 0, vencimento: 'x' }).ok).toBe(false)
    expect(a.c.salvar(a.adm, { descricao: 'Luz', fornecedor: 'Enel', valorCentavos: 25000, vencimento: '2000-01-01' }).ok).toBe(true)
    a.c.salvar(a.adm, { descricao: 'Aluguel', fornecedor: '', valorCentavos: 90000, vencimento: a.hoje })
    const l = a.c.listar(a.adm)
    expect(l.map((x) => x.situacao)).toEqual(['vencida', 'vence_hoje'])
  })
  it('pagar lança a despesa no financeiro, uma única vez', () => {
    const a = amb()
    const r = a.c.salvar(a.adm, { descricao: 'Luz', fornecedor: 'Enel', valorCentavos: 25000, vencimento: a.hoje })
    if (!r.ok) throw new Error('x')
    a.c.pagar(a.adm, r.id)
    const d = a.db.prepare("SELECT valor_centavos, tipo FROM lancamentos WHERE categoria = 'Contas a pagar'").all() as { valor_centavos: number; tipo: string }[]
    expect(d).toEqual([{ valor_centavos: 25000, tipo: 'despesa' }])
    expect(a.c.listar(a.adm)[0].situacao).toBe('paga')
    expect(() => a.c.pagar(a.adm, r.id)).toThrow()
  })
})
