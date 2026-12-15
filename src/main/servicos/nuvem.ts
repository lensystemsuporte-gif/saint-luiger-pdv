import type { Banco } from '../db/banco'
import type { EstadoNuvem, ResultadoNuvem } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, ErroNegocio, gravarConfig, lerConfig, type Relogio } from './base'

/** Faz a chamada HTTP (fetch no app; falso nos testes). */
export type Http = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json(): Promise<unknown> }>
/** Guarda a senha cifrada pelo Windows (safeStorage). Sem isso, a senha não é guardada. */
export interface Cofre { disponivel(): boolean; cifrar(texto: string): string; decifrar(texto: string): string }

export interface OpcoesNuvem { http: Http; cofre: Cofre; url: string; chavePublica: string }

const lit = (v: string | number | null): string => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`)
const bool = (v: number): string => (v ? 'true' : 'false')
const EMAIL = /^[^\s@']+@[^\s@']+\.[^\s@']+$/

/** Lê o conteúdo (payload) de um token JWT, sem validar assinatura: quem valida é o Supabase. */
export function lerJwt(token: string): Record<string, unknown> {
  try { return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown> } catch { return {} }
}

/**
 * Conexão deste computador com o Supabase. A conta do terminal (e-mail + senha) é criada pelo dono no painel;
 * o texto de registro (sqlRegistro) liga essa conta à loja e ao terminal. Nada aqui usa chave secreta.
 */
export function criarNuvem(db: Banco, auth: Auth, agora: Relogio, op: OpcoesNuvem) {
  let acesso: { token: string; expiraEm: number } | null = null
  let ultimoErro = ''

  const ids = (): { lojaId: string; terminalId: string } => ({ lojaId: lerConfig(db, 'terminal_loja_id') ?? '', terminalId: lerConfig(db, 'terminal_id') ?? '' })

  function estado(token: string): EstadoNuvem {
    auth.exigirPermissao(token, 'config.gerenciar')
    const { lojaId, terminalId } = ids()
    const pendentes = (db.prepare('SELECT COUNT(*) AS n FROM sync_outbox WHERE enviado_em IS NULL').get() as { n: number }).n
    return {
      lojaId, terminalId,
      email: lerConfig(db, 'nuvem_email') ?? '',
      conectado: !!lerConfig(db, 'nuvem_senha') && !!lerConfig(db, 'nuvem_conectada_em'),
      conectadaEm: lerConfig(db, 'nuvem_conectada_em'),
      pendentes, erro: ultimoErro,
      cofreDisponivel: op.cofre.disponivel(),
    }
  }

  /** Texto para colar no SQL Editor do Supabase: registra empresa, loja, terminal e equipe e liga a conta do terminal. */
  function sqlRegistro(token: string, email: string): string {
    auth.exigirPermissao(token, 'config.gerenciar')
    const mail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!EMAIL.test(mail)) throw new ErroNegocio('Informe o e-mail da conta do computador (ex.: caixa-loja01@saintluiger.app).')
    const { lojaId, terminalId } = ids()
    const q = <T,>(sql: string, ...a: string[]): T[] => db.prepare(sql).all(...a) as T[]
    const out: string[] = [
      '-- Saint Luiger: registrar este computador na nuvem. Gerado pelo app; não contém senhas nem chaves secretas (só o hash dos PINs).',
      'DO $$ BEGIN',
      `  UPDATE auth.users SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('papel','terminal','loja_id',${lit(lojaId)},'terminal_id',${lit(terminalId)}) WHERE lower(email) = ${lit(mail)};`,
      `  IF NOT FOUND THEN RAISE EXCEPTION 'Conta % não encontrada. Crie em Authentication > Users primeiro.', ${lit(mail)}; END IF;`,
      'END $$;',
    ]
    for (const e of q<Record<string, string | number>>('SELECT * FROM empresa'))
      out.push(`INSERT INTO empresa (id,razao,fantasia,cnpj,ie,endereco,cidade,uf,cep,telefone,criado_em,atualizado_em,versao) VALUES (${[e.id, e.razao, e.fantasia, e.cnpj, e.ie, e.endereco, e.cidade, e.uf, e.cep, e.telefone, e.criado_em, e.atualizado_em, e.versao].map((x) => lit(x as string | number)).join(',')}) ON CONFLICT (id) DO NOTHING;`)
    for (const p of q<Record<string, string | number>>('SELECT * FROM perfis'))
      out.push(`INSERT INTO perfis (id,nome,sistema,criado_em,atualizado_em,versao) VALUES (${lit(p.id as string)},${lit(p.nome as string)},${bool(p.sistema as number)},${lit(p.criado_em as string)},${lit(p.atualizado_em as string)},${p.versao}) ON CONFLICT (id) DO NOTHING;`)
    for (const p of q<{ perfil_id: string; permissao: string }>('SELECT * FROM perfil_permissoes'))
      out.push(`INSERT INTO perfil_permissoes (perfil_id,permissao) VALUES (${lit(p.perfil_id)},${lit(p.permissao)}) ON CONFLICT DO NOTHING;`)
    for (const l of q<Record<string, string | number>>('SELECT * FROM lojas WHERE id = ?', lojaId))
      out.push(`INSERT INTO lojas (id,codigo,nome,endereco,cidade,uf,cep,telefone,meta_mensal_centavos,ativa,criado_em,atualizado_em,versao) VALUES (${lit(l.id as string)},${lit(l.codigo as string)},${lit(l.nome as string)},${lit(l.endereco as string)},${lit(l.cidade as string)},${lit(l.uf as string)},${lit(l.cep as string)},${lit(l.telefone as string)},${l.meta_mensal_centavos},${bool(l.ativa as number)},${lit(l.criado_em as string)},${lit(l.atualizado_em as string)},${l.versao}) ON CONFLICT (id) DO NOTHING;`)
    for (const t of q<Record<string, string | number>>('SELECT * FROM terminais WHERE id = ?', terminalId))
      out.push(`INSERT INTO terminais (id,loja_id,numero,nome,ativo,criado_em,atualizado_em,versao) VALUES (${lit(t.id as string)},${lit(t.loja_id as string)},${t.numero},${lit(t.nome as string)},${bool(t.ativo as number)},${lit(t.criado_em as string)},${lit(t.atualizado_em as string)},${t.versao}) ON CONFLICT (id) DO NOTHING;`)
    const ids2: string[] = []
    for (const u of q<Record<string, string | number | null>>('SELECT * FROM usuarios WHERE loja_id = ? OR loja_id IS NULL', lojaId)) {
      ids2.push(u.id as string)
      out.push(`INSERT INTO usuarios (id,codigo,nome,perfil_id,loja_id,pin_hash,cor,ativo,falhas,bloqueado_ate,ultimo_acesso,criado_em,atualizado_em,versao,excluido_em) VALUES (${lit(u.id as string)},${u.codigo},${lit(u.nome as string)},${lit(u.perfil_id as string)},${lit(u.loja_id as string | null)},${lit(u.pin_hash as string)},${lit(u.cor as string)},${bool(u.ativo as number)},0,NULL,${lit(u.ultimo_acesso as string | null)},${lit(u.criado_em as string)},${lit(u.atualizado_em as string)},${u.versao},${lit(u.excluido_em as string | null)}) ON CONFLICT (id) DO NOTHING;`)
    }
    for (const id of ids2)
      for (const p of q<{ permissao: string; concedida: number }>('SELECT permissao, concedida FROM usuario_permissoes WHERE usuario_id = ?', id))
        out.push(`INSERT INTO usuario_permissoes (usuario_id,permissao,concedida) VALUES (${lit(id)},${lit(p.permissao)},${bool(p.concedida)}) ON CONFLICT DO NOTHING;`)
    return out.join('\n') + '\n'
  }

  async function entrar(email: string, senha: string): Promise<{ ok: true; token: string; expiraEm: number } | { ok: false; mensagem: string }> {
    let r
    try {
      r = await op.http(`${op.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: op.chavePublica, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: senha }) })
    } catch {
      return { ok: false, mensagem: 'Sem internet ou o Supabase não respondeu. Confira a conexão e tente de novo.' }
    }
    const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number }
    if (r.status === 400 || r.status === 401) return { ok: false, mensagem: 'E-mail ou senha incorretos.' }
    if (r.status >= 300 || !j.access_token) return { ok: false, mensagem: 'O Supabase recusou a conexão. Tente de novo em instantes.' }
    return { ok: true, token: j.access_token, expiraEm: Date.now() + (j.expires_in ?? 3600) * 1000 }
  }

  async function conectar(token: string, email: string, senha: string): Promise<ResultadoNuvem> {
    const s = auth.exigirPermissao(token, 'config.gerenciar')
    const mail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!EMAIL.test(mail) || typeof senha !== 'string' || senha.length < 6) return { ok: false, mensagem: 'Informe o e-mail e a senha da conta do computador.' }
    if (!op.cofre.disponivel()) return { ok: false, mensagem: 'Este Windows não permite guardar a senha com segurança. Não é possível conectar.' }
    const r = await entrar(mail, senha)
    if (!r.ok) { ultimoErro = r.mensagem; return r }
    const meta = (lerJwt(r.token).app_metadata ?? {}) as { papel?: string; loja_id?: string; terminal_id?: string }
    const { lojaId, terminalId } = ids()
    if (!meta.papel) { ultimoErro = 'A conta existe, mas ainda não foi ligada a esta loja. Rode o texto de registro (passo 2) no Supabase e tente de novo.'; return { ok: false, mensagem: ultimoErro } }
    if (meta.papel !== 'terminal' || meta.loja_id !== lojaId || meta.terminal_id !== terminalId) {
      ultimoErro = 'Esta conta está ligada a outra loja ou a outro computador. Use a conta criada para este computador.'
      return { ok: false, mensagem: ultimoErro }
    }
    gravarConfig(db, 'nuvem_email', mail, agora)
    gravarConfig(db, 'nuvem_senha', op.cofre.cifrar(senha), agora)
    gravarConfig(db, 'nuvem_conectada_em', agora().toISOString(), agora)
    acesso = { token: r.token, expiraEm: r.expiraEm }
    ultimoErro = ''
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'NUVEM_CONECTADA', detalhe: mail })
    return { ok: true }
  }

  function desconectar(token: string): void {
    const s = auth.exigirPermissao(token, 'config.gerenciar')
    db.prepare("DELETE FROM config WHERE chave IN ('nuvem_email','nuvem_senha','nuvem_conectada_em')").run()
    acesso = null
    ultimoErro = ''
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: ids().lojaId, acao: 'NUVEM_DESCONECTADA', detalhe: '' })
  }

  /** Token de acesso válido para a sincronização: reaproveita o atual ou entra de novo com a senha guardada. */
  async function acessoAtual(): Promise<string | null> {
    if (acesso && acesso.expiraEm - 60_000 > Date.now()) return acesso.token
    const email = lerConfig(db, 'nuvem_email')
    const cifrada = lerConfig(db, 'nuvem_senha')
    if (!email || !cifrada) return null
    let senha: string
    try { senha = op.cofre.decifrar(cifrada) } catch { return null }
    const r = await entrar(email, senha)
    if (!r.ok) { ultimoErro = r.mensagem; return null }
    acesso = { token: r.token, expiraEm: r.expiraEm }
    ultimoErro = ''
    return acesso.token
  }

  return { estado, sqlRegistro, conectar, desconectar, acessoAtual }
}
export type Nuvem = ReturnType<typeof criarNuvem>
