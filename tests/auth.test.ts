import { describe, expect, it } from 'vitest'
import {
  BLOQUEIO_BASE_SEGUNDOS, criarAuth, duracaoDoBloqueio, SESSAO_DURACAO_MS, SESSAO_OCIOSA_MS, TENTATIVAS_ATE_BLOQUEAR,
} from '../src/main/servicos/auth'
import { criarUsuario, desativarUsuario } from '../src/main/servicos/usuarios'
import { bancoConfigurado, lojaPadrao, usuarioPorCodigo } from './ajuda'

function cenario() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const loja = lojaPadrao(db)
  const yasmin = criarUsuario(db, relogio.agora, { nome: 'Yasmin', perfilId: 'operador', lojaId: loja, pin: '4827' })
  if (!yasmin.ok) throw new Error(yasmin.erro)
  return { db, relogio, auth, loja, admin: usuarioPorCodigo(db, 1), yasmin: yasmin.id }
}

describe('login', () => {
  it('entra com o PIN certo e devolve perfil, loja e permissões', () => {
    const { auth, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.sessao.usuario).toMatchObject({ nome: 'Yasmin', codigo: 2, perfilNome: 'Operador de caixa', lojaNome: 'Praia Grande · Centro' })
    expect(r.sessao.permissoes).toContain('pdv.vender')
    expect(r.sessao.permissoes).not.toContain('pdv.desconto')
    expect(r.sessao.token).toMatch(/^[0-9a-f]{64}$/)
  })
  it('recusa PIN errado dizendo quantas tentativas restam', () => {
    const { auth, yasmin } = cenario()
    expect(auth.entrar(yasmin, '0000')).toEqual({ ok: false, motivo: 'pin_incorreto', tentativasRestantes: 4 })
    expect(auth.entrar(yasmin, '9999')).toEqual({ ok: false, motivo: 'pin_incorreto', tentativasRestantes: 3 })
  })
  it('bloqueia depois de 5 erros, mesmo que o próximo PIN esteja certo', () => {
    const { auth, yasmin } = cenario()
    for (let i = 1; i < TENTATIVAS_ATE_BLOQUEAR; i++) auth.entrar(yasmin, '0000')
    expect(auth.entrar(yasmin, '0000')).toEqual({ ok: false, motivo: 'bloqueado', bloqueadoSegundos: BLOQUEIO_BASE_SEGUNDOS })
    expect(auth.entrar(yasmin, '4827')).toMatchObject({ ok: false, motivo: 'bloqueado' })
  })
  it('desbloqueia sozinho depois do tempo e zera o contador no acerto', () => {
    const { auth, relogio, yasmin, db } = cenario()
    for (let i = 0; i < TENTATIVAS_ATE_BLOQUEAR; i++) auth.entrar(yasmin, '0000')
    relogio.avancar(BLOQUEIO_BASE_SEGUNDOS * 1000 + 1)
    expect(auth.entrar(yasmin, '4827').ok).toBe(true)
    expect(db.prepare('SELECT falhas, bloqueado_ate FROM usuarios WHERE id = ?').get(yasmin)).toEqual({ falhas: 0, bloqueado_ate: null })
  })
  it('o bloqueio fica maior a cada nova série de erros', () => {
    expect(duracaoDoBloqueio(5)).toBe(60)
    expect(duracaoDoBloqueio(10)).toBe(120)
    expect(duracaoDoBloqueio(15)).toBe(240)
    expect(duracaoDoBloqueio(100)).toBe(900)
  })
  it('um bloqueio não afeta os outros funcionários', () => {
    const { auth, yasmin, admin } = cenario()
    for (let i = 0; i < TENTATIVAS_ATE_BLOQUEAR; i++) auth.entrar(yasmin, '0000')
    expect(auth.entrar(admin, '482915').ok).toBe(true)
  })
  it('recusa funcionário desativado e usuário que não existe', () => {
    const { auth, db, relogio, yasmin } = cenario()
    desativarUsuario(db, relogio.agora, yasmin)
    expect(auth.entrar(yasmin, '4827')).toEqual({ ok: false, motivo: 'inativo' })
    expect(auth.entrar('nao-existe', '4827')).toEqual({ ok: false, motivo: 'inativo' })
  })
  it('lista na tela de entrada só a equipe da loja deste computador e a administração', () => {
    const { db, relogio, auth } = cenario()
    db.prepare("INSERT INTO lojas (id, codigo, nome, criado_em, atualizado_em) VALUES ('l2', '02', 'Loja 02', 't', 't')").run()
    criarUsuario(db, relogio.agora, { nome: 'Ana', perfilId: 'operador', lojaId: 'l2', pin: '2468' })
    const { usuarios } = auth.listarUsuariosLogin()
    expect(usuarios.map((u) => u.nome)).toEqual(['Administrador', 'Yasmin'])
  })
})

describe('sessão', () => {
  it('o token vale, e o banco guarda só o hash dele', () => {
    const { auth, yasmin, db } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    expect(auth.sessaoAtual(r.sessao.token)?.usuario.nome).toBe('Yasmin')
    const ids = (db.prepare('SELECT id FROM sessoes').all() as { id: string }[]).map((s) => s.id)
    expect(ids).not.toContain(r.sessao.token)
  })
  it('token inventado ou vazio não passa', () => {
    const { auth } = cenario()
    expect(auth.sessaoAtual('x'.repeat(64))).toBeNull()
    expect(auth.sessaoAtual('')).toBeNull()
  })
  it('sair encerra a sessão', () => {
    const { auth, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    auth.sair(r.sessao.token)
    expect(auth.sessaoAtual(r.sessao.token)).toBeNull()
  })
  it('expira depois de 12 horas', () => {
    const { auth, relogio, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    // usa a sessão de hora em hora para não cair por ociosidade
    for (let h = 0; h < 11; h++) {
      relogio.avancar(60 * 60 * 1000)
      expect(auth.sessaoAtual(r.sessao.token)).not.toBeNull()
    }
    relogio.avancar(SESSAO_DURACAO_MS - 11 * 60 * 60 * 1000 + 1)
    expect(auth.sessaoAtual(r.sessao.token)).toBeNull()
  })
  it('expira se ficar parada por muito tempo', () => {
    const { auth, relogio, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    relogio.avancar(SESSAO_OCIOSA_MS + 1)
    expect(auth.sessaoAtual(r.sessao.token)).toBeNull()
  })
  it('desativar o funcionário derruba a sessão aberta na hora', () => {
    const { auth, db, relogio, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    desativarUsuario(db, relogio.agora, yasmin)
    expect(auth.sessaoAtual(r.sessao.token)).toBeNull()
  })
  it('exigirPermissao barra quem não tem a permissão', () => {
    const { auth, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    expect(() => auth.exigirPermissao(r.sessao.token, 'pdv.vender')).not.toThrow()
    expect(() => auth.exigirPermissao(r.sessao.token, 'pdv.desconto')).toThrow(/Sem permissão/)
    expect(() => auth.exigirPermissao('x'.repeat(64), 'pdv.vender')).toThrow(/Sessão expirada/)
  })
})

describe('auditoria do login', () => {
  const acoes = (db: ReturnType<typeof cenario>['db']) =>
    (db.prepare("SELECT acao FROM auditoria WHERE acao LIKE 'LOGIN%' OR acao = 'LOGOUT' ORDER BY rowid").all() as { acao: string }[]).map((a) => a.acao)

  it('registra falha, bloqueio, entrada e saída, com o usuário e a loja', () => {
    const { auth, db, yasmin, loja } = cenario()
    for (let i = 0; i < TENTATIVAS_ATE_BLOQUEAR; i++) auth.entrar(yasmin, '0000')
    auth.entrar(yasmin, '4827') // ainda bloqueado
    expect(acoes(db)).toEqual(['LOGIN_FALHA', 'LOGIN_FALHA', 'LOGIN_FALHA', 'LOGIN_FALHA', 'LOGIN_FALHA', 'LOGIN_BLOQUEADO'])
    expect(db.prepare("SELECT usuario_id, loja_id FROM auditoria WHERE acao='LOGIN_BLOQUEADO'").get()).toEqual({ usuario_id: yasmin, loja_id: loja })
  })
  it('registra entrada e saída', () => {
    const { auth, db, yasmin } = cenario()
    const r = auth.entrar(yasmin, '4827')
    if (!r.ok) throw new Error('login')
    auth.sair(r.sessao.token)
    expect(acoes(db)).toEqual(['LOGIN_OK', 'LOGOUT'])
  })
  it('nunca grava o PIN digitado na auditoria', () => {
    const { auth, db, yasmin } = cenario()
    auth.entrar(yasmin, '7391')
    const todo = JSON.stringify(db.prepare('SELECT * FROM auditoria').all())
    expect(todo).not.toContain('7391')
  })
})
