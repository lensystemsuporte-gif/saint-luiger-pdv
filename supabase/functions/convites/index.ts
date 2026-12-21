// Função "convites": deixa o dono convidar outra pessoa para ser dona do app, sem ninguém entrar no Supabase.
//  - acao "criar"  (precisa estar logado como dono): gera um código de 6 números válido por 48 h.
//  - acao "aceitar" (sem login): e-mail + código + senha nova → cria a conta já como dona.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem dentro da função (nunca vão para o app nem para o GitHub).
// Ao publicar, DESLIGUE "Verify JWT" (o aceitar é feito por quem ainda não tem conta; o criar confere o login aqui dentro).

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const resp = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function sha256(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ erro: 'Método inválido.' }, 405)
  const env = (k: string) => Deno.env.get(k) ?? ''
  const URL_ = env('SUPABASE_URL'), SR = env('SUPABASE_SERVICE_ROLE_KEY')
  const h = { apikey: SR, Authorization: 'Bearer ' + SR, 'Content-Type': 'application/json' }
  let corpo: Record<string, unknown>
  try { corpo = await req.json() } catch { return resp({ erro: 'Pedido inválido.' }, 400) }
  const email = String(corpo.email ?? '').trim().toLowerCase()

  if (corpo.acao === 'criar') {
    const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const u = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: SR, Authorization: 'Bearer ' + jwt } })
    if (!u.ok) return resp({ erro: 'Entre de novo no app.' }, 401)
    const quem = await u.json()
    if (quem?.app_metadata?.papel !== 'admin') return resp({ erro: 'Só os donos podem convidar.' }, 403)
    const nome = String(corpo.nome ?? '').trim().slice(0, 60)
    if (!nome || !EMAIL.test(email)) return resp({ erro: 'Informe o nome e um e-mail válido.' }, 400)
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
    const id = crypto.randomUUID()
    const expira = new Date(Date.now() + 48 * 36e5).toISOString()
    // um convite novo cancela os anteriores do mesmo e-mail
    await fetch(`${URL_}/rest/v1/app_convites?email=eq.${encodeURIComponent(email)}&usado_em=is.null`, { method: 'PATCH', headers: h, body: JSON.stringify({ expira_em: new Date().toISOString() }) })
    const r = await fetch(URL_ + '/rest/v1/app_convites', { method: 'POST', headers: h, body: JSON.stringify({ id, email, nome, codigo_hash: await sha256(id + ':' + codigo), criado_por: quem.id, expira_em: expira }) })
    if (!r.ok) return resp({ erro: 'Não consegui criar o convite.' }, 500)
    return resp({ codigo, expira_em: expira })
  }

  if (corpo.acao === 'aceitar') {
    const codigo = String(corpo.codigo ?? '').replace(/\D/g, ''), senha = String(corpo.senha ?? '')
    if (!EMAIL.test(email) || codigo.length !== 6) return resp({ erro: 'Confira o e-mail e o código de 6 números.' }, 400)
    if (senha.length < 8 || senha.length > 72) return resp({ erro: 'A senha precisa ter de 8 a 72 letras ou números.' }, 400)
    const lr = await fetch(`${URL_}/rest/v1/app_convites?email=eq.${encodeURIComponent(email)}&usado_em=is.null&expira_em=gt.${encodeURIComponent(new Date().toISOString())}&order=criado_em.desc&limit=1`, { headers: h })
    const c = (await lr.json())?.[0]
    if (!c) return resp({ erro: 'Não achei um convite válido para este e-mail. Peça um novo ao dono.' }, 400)
    if (c.tentativas >= 5) return resp({ erro: 'Código errado muitas vezes. Peça um convite novo.' }, 400)
    // Conta a tentativa ANTES de conferir, de forma atômica (só grava se ninguém gravou no meio).
    // Assim, mandar vários pedidos ao mesmo tempo não dá mais de 5 chances de acertar o código.
    const tr = await fetch(`${URL_}/rest/v1/app_convites?id=eq.${c.id}&tentativas=eq.${c.tentativas}&usado_em=is.null`, { method: 'PATCH', headers: { ...h, Prefer: 'return=representation' }, body: JSON.stringify({ tentativas: c.tentativas + 1 }) })
    if (!tr.ok || !(await tr.json())?.length) return resp({ erro: 'Muitas tentativas ao mesmo tempo. Espere um pouco e tente de novo.' }, 429)
    if ((await sha256(c.id + ':' + codigo)) !== c.codigo_hash) {
      return resp({ erro: c.tentativas + 1 >= 5 ? 'Código errado muitas vezes. Peça um convite novo.' : `Código errado. Restam ${4 - c.tentativas} tentativa(s).` }, 400)
    }
    // Marca como usado antes de criar a conta (o mesmo código não serve duas vezes).
    const ur = await fetch(`${URL_}/rest/v1/app_convites?id=eq.${c.id}&usado_em=is.null`, { method: 'PATCH', headers: { ...h, Prefer: 'return=representation' }, body: JSON.stringify({ usado_em: new Date().toISOString() }) })
    if (!ur.ok || !(await ur.json())?.length) return resp({ erro: 'Este convite já foi usado.' }, 400)
    const cr = await fetch(URL_ + '/auth/v1/admin/users', { method: 'POST', headers: h, body: JSON.stringify({ email: c.email, password: senha, email_confirm: true, app_metadata: { papel: 'admin' }, user_metadata: { nome: c.nome } }) })
    if (!cr.ok) {
      const t = await cr.text()
      const jaExiste = /already|registered|exists/i.test(t)
      if (!jaExiste) await fetch(`${URL_}/rest/v1/app_convites?id=eq.${c.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ usado_em: null }) })
      return resp({ erro: jaExiste ? 'Este e-mail já tem acesso. Use "Entrar".' : 'Não consegui criar o acesso.' }, 400)
    }
    return resp({ ok: true })
  }
  return resp({ erro: 'Ação inválida.' }, 400)
})
