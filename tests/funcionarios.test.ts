import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarFuncionarios } from '../src/main/servicos/funcionarios'
import { bancoConfigurado, lojaPadrao } from './ajuda'

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const f = criarFuncionarios(db, auth, relogio.agora)
  const loja = lojaPadrao(db)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const entrar = (id: string, pin: string): string => {
    const l = auth.entrar(id, pin)
    if (!l.ok) throw new Error('login')
    return l.sessao.token
  }
  const adm = entrar(admin.id, '482915')
  const novo = (token: string, nome: string, perfilId: string, pin: string, lojaId: string | null = loja) => f.salvar(token, { nome, perfilId, lojaId, pin })
  const idDe = (r: { ok: boolean; id?: string }): string => { if (!r.ok || !r.id) throw new Error('cadastro'); return r.id }
  return { db, relogio, auth, f, loja, admin, adm, entrar, novo, idDe }
}

describe('funcionários', () => {
  it('cadastra, lista e a pessoa consegue entrar com o PIN novo', () => {
    const { f, adm, novo, idDe, auth } = ambiente()
    const id = idDe(novo(adm, 'Yasmin', 'operador', '2468'))
    expect(f.listar(adm).map((x) => x.nome)).toContain('Yasmin')
    expect(auth.entrar(id, '2468').ok).toBe(true)
  })

  it('valida nome, PIN fraco e PIN curto para perfil forte', () => {
    const { adm, novo } = ambiente()
    expect(novo(adm, 'A', 'operador', '2468')).toMatchObject({ ok: false })
    expect(novo(adm, 'Ana', 'operador', '1234')).toMatchObject({ ok: false, erros: { pin: expect.stringMatching(/sequência/) } })
    expect(novo(adm, 'Beto', 'gerente', '2468')).toMatchObject({ ok: false, erros: { pin: expect.stringMatching(/6/) } })
    expect(novo(adm, 'Cris', 'operador', '')).toMatchObject({ ok: false, erros: { pin: expect.any(String) } })
  })

  it('o PIN nunca é guardado em texto nem aparece na auditoria', () => {
    const { db, adm, novo } = ambiente()
    novo(adm, 'Dani', 'operador', '7391')
    expect(JSON.stringify(db.prepare('SELECT * FROM usuarios').all())).not.toContain('7391')
    expect(JSON.stringify(db.prepare('SELECT * FROM auditoria').all())).not.toContain('7391')
  })

  it('redefinir o PIN encerra as sessões, zera o bloqueio e o PIN antigo para de valer', () => {
    const { f, adm, novo, idDe, auth, db, loja } = ambiente()
    const id = idDe(novo(adm, 'Eva', 'operador', '2468'))
    const tokenEva = (auth.entrar(id, '2468') as { ok: true; sessao: { token: string } }).sessao.token
    for (let i = 0; i < 5; i++) auth.entrar(id, '9999')
    expect(f.listar(adm).find((x) => x.id === id)?.bloqueadoAte).not.toBeNull()
    expect(f.salvar(adm, { id, nome: 'Eva', perfilId: 'operador', lojaId: loja, pin: '8642' })).toMatchObject({ ok: true })
    expect(auth.sessaoAtual(tokenEva)).toBeNull()
    expect(f.listar(adm).find((x) => x.id === id)?.bloqueadoAte).toBeNull()
    expect(auth.entrar(id, '2468').ok).toBe(false)
    expect(auth.entrar(id, '8642').ok).toBe(true)
    expect((db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'USUARIO_PIN_REDEFINIDO'").get() as { n: number }).n).toBe(1)
  })

  it('desativar derruba a sessão e impede o login; reativar libera', () => {
    const { f, adm, novo, idDe, auth } = ambiente()
    const id = idDe(novo(adm, 'Fabi', 'operador', '2468'))
    const t = (auth.entrar(id, '2468') as { ok: true; sessao: { token: string } }).sessao.token
    f.ativar(adm, id, false)
    expect(auth.sessaoAtual(t)).toBeNull()
    expect(auth.entrar(id, '2468').ok).toBe(false)
    f.ativar(adm, id, true)
    expect(auth.entrar(id, '2468').ok).toBe(true)
  })

  it('ninguém desativa a si mesmo nem remove o último administrador', () => {
    const { f, adm, admin, loja } = ambiente()
    expect(() => f.ativar(adm, admin.id, false)).toThrow(/própria conta/)
    expect(() => f.salvar(adm, { id: admin.id, nome: 'Administrador', perfilId: 'gerente', lojaId: loja, pin: '135790' })).toThrow(/próprio perfil/)
  })

  it('gerente só gerencia a própria loja e não mexe em administrador', () => {
    const { f, adm, novo, idDe, entrar, db, relogio, loja } = ambiente()
    const gid = idDe(novo(adm, 'Gabi', 'gerente', '135790'))
    const g = entrar(gid, '135790')
    const op = f.salvar(g, { nome: 'Hugo', perfilId: 'operador', lojaId: loja, pin: '2468' })
    expect(op).toMatchObject({ ok: true })
    expect(() => f.salvar(g, { nome: 'Ivo', perfilId: 'admin', lojaId: null, pin: '482916' })).toThrow(/administrador/)
    const outra = '00000000-0000-0000-0000-000000000009'
    const t = relogio.agora().toISOString()
    db.prepare("INSERT INTO lojas (id, codigo, nome, criado_em, atualizado_em) VALUES (?, '02', 'Loja 2', ?, ?)").run(outra, t, t)
    expect(() => f.salvar(g, { nome: 'Joana', perfilId: 'operador', lojaId: outra, pin: '2468' })).toThrow(/sua loja/)
    const admRow = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    expect(() => f.ativar(g, admRow.id, false)).toThrow(/administrador/)
    expect(f.listar(g).every((x) => x.lojaId === loja)).toBe(true)
  })

  it('operador não vê nem altera funcionários', () => {
    const { f, adm, novo, idDe, entrar } = ambiente()
    const oid = idDe(novo(adm, 'Kaka', 'operador', '2468'))
    const o = entrar(oid, '2468')
    expect(() => f.listar(o)).toThrow(/permissão/)
    expect(() => f.salvar(o, { nome: 'X Y', perfilId: 'operador', lojaId: null, pin: '2468' })).toThrow(/permissão/)
  })

  it('subir para perfil forte exige PIN novo com 6 números', () => {
    const { f, adm, novo, idDe, loja } = ambiente()
    const id = idDe(novo(adm, 'Lia', 'operador', '2468'))
    expect(f.salvar(adm, { id, nome: 'Lia', perfilId: 'gerente', lojaId: loja })).toMatchObject({ ok: false, erros: { pin: expect.any(String) } })
    expect(f.salvar(adm, { id, nome: 'Lia', perfilId: 'gerente', lojaId: loja, pin: '135790' })).toMatchObject({ ok: true })
  })
})

describe('perfis e permissões', () => {
  it('administrador edita permissões de um perfil e fica na auditoria', () => {
    const { f, adm, db } = ambiente()
    const antes = f.listarPerfis(adm).find((p) => p.id === 'operador')!
    expect(antes.permissoes).not.toContain('pdv.desconto')
    f.salvarPerfil(adm, 'operador', [...antes.permissoes, 'pdv.desconto'])
    expect(f.listarPerfis(adm).find((p) => p.id === 'operador')!.permissoes).toContain('pdv.desconto')
    expect((db.prepare("SELECT detalhe FROM auditoria WHERE acao = 'PERMISSOES_ALTERADAS'").get() as { detalhe: string }).detalhe).toMatch(/\+\[pdv\.desconto\]/)
  })

  it('a mudança vale na hora para quem já está logado', () => {
    const { f, adm, novo, idDe, entrar, auth } = ambiente()
    const id = idDe(novo(adm, 'Mel', 'operador', '2468'))
    const t = entrar(id, '2468')
    expect(auth.sessaoAtual(t)!.permissoes).not.toContain('pdv.desconto')
    const base = f.listarPerfis(adm).find((p) => p.id === 'operador')!.permissoes
    f.salvarPerfil(adm, 'operador', [...base, 'pdv.desconto'])
    expect(auth.sessaoAtual(t)!.permissoes).toContain('pdv.desconto')
    f.salvarPerfil(adm, 'operador', base)
    expect(auth.sessaoAtual(t)!.permissoes).not.toContain('pdv.desconto')
  })

  it('o perfil Administrador é fixo e gerente não edita permissões', () => {
    const { f, adm, novo, idDe, entrar } = ambiente()
    expect(() => f.salvarPerfil(adm, 'admin', ['pdv.vender'])).toThrow(/sempre tem todas/)
    const g = entrar(idDe(novo(adm, 'Nina', 'gerente', '135790')), '135790')
    expect(() => f.salvarPerfil(g, 'operador', ['pdv.vender'])).toThrow(/permissão/)
    expect(f.listarPerfis(g).length).toBeGreaterThan(0)
  })

  it('ignora permissões que não existem e informa quantos funcionários usam o perfil', () => {
    const { f, adm, novo } = ambiente()
    novo(adm, 'Olga', 'operador', '2468')
    const base = f.listarPerfis(adm).find((p) => p.id === 'operador')!
    expect(base.funcionarios).toBe(1)
    f.salvarPerfil(adm, 'operador', [...base.permissoes, 'inventada.x'])
    expect(f.listarPerfis(adm).find((p) => p.id === 'operador')!.permissoes).not.toContain('inventada.x')
  })
})
