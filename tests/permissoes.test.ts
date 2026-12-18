import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { garantirPermissoesDoAdmin, permissoesDoUsuario } from '../src/main/servicos/permissoes'
import { criarUsuario } from '../src/main/servicos/usuarios'
import { PERFIS_PADRAO, TODAS_PERMISSOES } from '../src/shared/permissoes'
import { abrirEMigrar } from '../src/main/db/banco'
import { bancoConfigurado, lojaPadrao, usuarioPorCodigo } from './ajuda'

describe('perfis e permissões', () => {
  it('os quatro perfis existem com as permissões esperadas', () => {
    const { db } = bancoConfigurado()
    const loja = lojaPadrao(db)
    const mk = (perfilId: string, pin: string) => {
      const r = criarUsuario(db, () => new Date(), { nome: perfilId, perfilId, lojaId: loja, pin })
      if (!r.ok) throw new Error(r.erro)
      return permissoesDoUsuario(db, r.id)
    }
    const admin = permissoesDoUsuario(db, usuarioPorCodigo(db, 1))
    const gerente = mk('gerente', '482915')
    const operador = mk('operador', '4827')
    const estoquista = mk('estoquista', '5731')
    expect(admin).toEqual([...TODAS_PERMISSOES].sort())
    expect(gerente).toContain('pdv.desconto')
    expect(gerente).not.toContain('permissoes.gerenciar')
    expect(gerente).not.toContain('config.gerenciar')
    expect(operador).toContain('pdv.vender')
    expect(operador).not.toContain('pdv.desconto')
    expect(operador).not.toContain('caixa.sangria')
    expect(estoquista).toContain('estoque.movimentar')
    expect(estoquista).not.toContain('pdv.vender')
    expect(PERFIS_PADRAO).toHaveLength(4)
  })
  it('permissão personalizada libera ou retira além do perfil', () => {
    const { db, relogio } = bancoConfigurado()
    const r = criarUsuario(db, relogio.agora, { nome: 'Yasmin', perfilId: 'operador', lojaId: lojaPadrao(db), pin: '4827' })
    if (!r.ok) throw new Error(r.erro)
    db.prepare("INSERT INTO usuario_permissoes VALUES (?, 'pdv.desconto', 1)").run(r.id)
    db.prepare("INSERT INTO usuario_permissoes VALUES (?, 'caixa.fechar', 0)").run(r.id)
    const p = permissoesDoUsuario(db, r.id)
    expect(p).toContain('pdv.desconto')
    expect(p).not.toContain('caixa.fechar')
    expect(p).toContain('pdv.vender')
  })
  it('o administrador ganha automaticamente permissões novas', () => {
    const { db } = bancoConfigurado()
    db.prepare("DELETE FROM perfil_permissoes WHERE perfil_id='admin' AND permissao='auditoria.ver'").run()
    garantirPermissoesDoAdmin(db)
    expect(permissoesDoUsuario(db, usuarioPorCodigo(db, 1))).toContain('auditoria.ver')
  })
  it('na primeira abertura (banco vazio) não quebra', () => {
    const db = abrirEMigrar(':memory:')
    expect(() => garantirPermissoesDoAdmin(db)).not.toThrow()
    expect(db.prepare('SELECT COUNT(*) AS n FROM perfil_permissoes').get()).toEqual({ n: 0 })
  })
  it('funcionário novo respeita as regras de PIN do perfil', () => {
    const { db, relogio } = bancoConfigurado()
    const loja = lojaPadrao(db)
    expect(criarUsuario(db, relogio.agora, { nome: 'Carlos', perfilId: 'gerente', lojaId: loja, pin: '4827' })).toEqual({
      ok: false, erro: 'O PIN deve ter pelo menos 6 números.',
    })
    expect(criarUsuario(db, relogio.agora, { nome: 'X', perfilId: 'operador', lojaId: loja, pin: '4827' }).ok).toBe(false)
    expect(criarUsuario(db, relogio.agora, { nome: 'Fulano', perfilId: 'inexistente', lojaId: loja, pin: '4827' }).ok).toBe(false)
  })
  it('a sessão traz as permissões efetivas', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const r = auth.entrar(usuarioPorCodigo(db, 1), '482915')
    expect(r.ok && r.sessao.permissoes.length).toBe(TODAS_PERMISSOES.length)
  })
})
