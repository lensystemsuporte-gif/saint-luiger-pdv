import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarNuvem, lerJwt, type Http } from '../src/main/servicos/nuvem'
import { hashPin } from '../src/core/pin'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado, lojaPadrao } from './ajuda'

const jwt = (meta: object): string => `x.${Buffer.from(JSON.stringify({ app_metadata: meta })).toString('base64url')}.y`

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const est: { resposta: (c: { email: string; password: string }) => { status: number; body: unknown } | Error; chamadas: string[] } = {
    resposta: () => ({ status: 500, body: {} }), chamadas: [],
  }
  const http: Http = async (url, init) => {
    est.chamadas.push(url)
    const r = est.resposta(JSON.parse(init.body ?? '{}'))
    if (r instanceof Error) throw r
    return { status: r.status, json: async () => r.body }
  }
  let cofreOk = true
  const cofre = { disponivel: () => cofreOk, cifrar: (t: string) => `ENC(${t})`, decifrar: (t: string) => t.slice(4, -1) }
  const nuvem = criarNuvem(db, auth, relogio.agora, { http, cofre, url: 'https://x.supabase.co', chavePublica: 'pub' })
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const lojaId = lojaPadrao(db)
  const terminalId = (db.prepare("SELECT valor FROM config WHERE chave='terminal_id'").get() as { valor: string }).valor
  const id = novoId(); const t = relogio.agora().toISOString()
  db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, 40, "D'Ávila", 'operador', lojaId, hashPin('2468'), t, t)
  const x = auth.entrar(id, '2468'); if (!x.ok) throw new Error('x')
  const ok = (meta: object) => { est.resposta = () => ({ status: 200, body: { access_token: jwt(meta), expires_in: 3600 } }) }
  return { db, nuvem, est, adm: l.sessao.token, operador: x.sessao.token, lojaId, terminalId, ok, semCofre: () => { cofreOk = false } }
}
const MAIL = 'caixa-loja01@saintluiger.app'

describe('conexão com a nuvem', () => {
  it('conecta com a conta ligada a esta loja e terminal; senha só cifrada', async () => {
    const a = amb()
    a.ok({ papel: 'terminal', loja_id: a.lojaId, terminal_id: a.terminalId })
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toEqual({ ok: true })
    expect(a.est.chamadas[0]).toBe('https://x.supabase.co/auth/v1/token?grant_type=password')
    const e = a.nuvem.estado(a.adm)
    expect(e).toMatchObject({ conectado: true, email: MAIL, erro: '' })
    const gravada = (a.db.prepare("SELECT valor FROM config WHERE chave='nuvem_senha'").get() as { valor: string }).valor
    expect(gravada).toBe('ENC(senha-forte-1)')
    expect(await a.nuvem.acessoAtual()).toMatch(/^x\./)
    a.nuvem.desconectar(a.adm)
    expect(a.nuvem.estado(a.adm).conectado).toBe(false)
    expect(await a.nuvem.acessoAtual()).toBeNull()
  })
  it('explica cada falha em português simples', async () => {
    const a = amb()
    a.est.resposta = () => ({ status: 400, body: {} })
    expect(await a.nuvem.conectar(a.adm, MAIL, 'errada123')).toMatchObject({ ok: false, mensagem: expect.stringMatching(/incorretos/) })
    a.est.resposta = () => new Error('rede')
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toMatchObject({ ok: false, mensagem: expect.stringMatching(/internet/) })
    a.ok({})
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toMatchObject({ ok: false, mensagem: expect.stringMatching(/texto de registro/) })
    a.ok({ papel: 'terminal', loja_id: novoId(), terminal_id: a.terminalId })
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toMatchObject({ ok: false, mensagem: expect.stringMatching(/outra loja/) })
    a.ok({ papel: 'admin', loja_id: a.lojaId, terminal_id: a.terminalId })
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toMatchObject({ ok: false })
    expect(await a.nuvem.conectar(a.adm, 'sem-arroba', '123')).toMatchObject({ ok: false })
    expect(a.nuvem.estado(a.adm).conectado).toBe(false)
  })
  it('sem cofre do Windows não guarda a senha; só quem gerencia configurações mexe', async () => {
    const a = amb()
    a.ok({ papel: 'terminal', loja_id: a.lojaId, terminal_id: a.terminalId })
    a.semCofre()
    expect(await a.nuvem.conectar(a.adm, MAIL, 'senha-forte-1')).toMatchObject({ ok: false, mensagem: expect.stringMatching(/guardar a senha/) })
    expect(() => a.nuvem.estado(a.operador)).toThrow(/permissão/)
    expect(() => a.nuvem.sqlRegistro(a.operador, MAIL)).toThrow(/permissão/)
    await expect(a.nuvem.conectar(a.operador, MAIL, 'senha-forte-1')).rejects.toThrow(/permissão/)
  })
  it('texto de registro: liga a conta, leva equipe com hash e escapa aspas; sem segredos', () => {
    const a = amb()
    const sql = a.nuvem.sqlRegistro(a.adm, MAIL)
    expect(sql).toContain(`'${a.lojaId}'`)
    expect(sql).toContain(`'${a.terminalId}'`)
    expect(sql).toContain("WHERE lower(email) = 'caixa-loja01@saintluiger.app'")
    expect(sql).toContain("'D''Ávila'")
    expect(sql).toMatch(/scrypt\$/)
    expect(sql).not.toMatch(/482915|2468|service_role|sb_publishable/)
    expect(sql).toContain('INSERT INTO perfil_permissoes')
    expect(() => a.nuvem.sqlRegistro(a.adm, "x'; DROP TABLE lojas;--")).toThrow(/e-mail/)
  })
  it('lê o conteúdo do token sem quebrar com lixo', () => {
    expect(lerJwt(jwt({ papel: 'terminal' }))).toEqual({ app_metadata: { papel: 'terminal' } })
    expect(lerJwt('lixo')).toEqual({})
  })
})
