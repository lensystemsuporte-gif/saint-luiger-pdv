// Função "avisos": roda a cada minuto (agendada), procura acontecimentos novos nas lojas e manda notificação ao celular do dono.
// Variáveis (Secrets do Supabase): VAPID_PUBLIC, VAPID_PRIVATE, VAPID_ASSUNTO (mailto:...), CRON_SECRET.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem dentro da função (nunca vão para o app nem para o GitHub).

export interface Aviso { chave: string; tipo: string; titulo: string; texto: string }
type Linha = Record<string, any>
export interface Dados { vendasCanc: Linha[]; vendasDesc: Linha[]; caixas: Linha[]; movs: Linha[]; audit: Linha[]; usuarios: Linha[]; lojas: Linha[] }
const R = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const PADRAO = { on: { caixa_diferenca: true, sangria_alta: true, despesa_alta: true, desconto_alto: true, venda_cancelada: true, pin: true, fora_horario: true, produto_acabou: true }, lim: { diferenca: 5, sangria: 200, despesa: 100, desconto: 20, horaIni: 6, horaFim: 22 } }

const hm = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
export function montarAvisos(d: Dados, cfgIn: Linha | null, horaLocal: (iso: string) => number): Aviso[] {
  const on = { ...PADRAO.on, ...(cfgIn?.on ?? {}) } as Record<string, boolean>, L = { ...PADRAO.lim, ...(cfgIn?.lim ?? {}) } as Record<string, number>
  const nome = (id: string) => d.usuarios.find((u) => u.id === id)?.nome ?? 'Funcionário'
  const loja = (id: string) => d.lojas.find((l) => l.id === id)?.nome ?? 'Loja'
  const multi = d.lojas.filter((l) => l.ativa).length > 1, lj = (id: string) => (multi ? ` · ${loja(id)}` : '')
  const out: Aviso[] = []
  if (on.venda_cancelada) for (const v of d.vendasCanc) out.push({ chave: 'canc:' + v.id, tipo: 'venda_cancelada', titulo: 'Venda cancelada', texto: `Venda ${v.numero} de ${R(v.total_centavos)}${lj(v.loja_id)}${v.motivo_cancelamento ? ' — ' + v.motivo_cancelamento : ''}` })
  if (on.desconto_alto) for (const v of d.vendasDesc) if (v.desconto_centavos >= L.desconto * 100) out.push({ chave: 'desc:' + v.id, tipo: 'desconto_alto', titulo: 'Desconto alto', texto: `${nome(v.operador_id)}: ${R(v.desconto_centavos)} na venda ${v.numero}${lj(v.loja_id)}` })
  for (const c of d.caixas) {
    if (on.caixa_diferenca && c.fechada_em && Math.abs(c.diferenca_centavos || 0) >= L.diferenca * 100) out.push({ chave: 'dif:' + c.id, tipo: 'caixa_diferenca', titulo: 'Caixa fechou com diferença', texto: `${nome(c.operador_id)}: ${R(c.diferenca_centavos)}${lj(c.loja_id)}` })
    const h = horaLocal(c.aberta_em)
    if (on.fora_horario && (h < L.horaIni || h >= L.horaFim)) out.push({ chave: 'hor:' + c.id, tipo: 'fora_horario', titulo: 'Caixa aberto fora do horário', texto: `${nome(c.operador_id)} abriu às ${String(h).padStart(2, '0')}h${lj(c.loja_id)}` })
  }
  for (const m of d.movs) {
    if (on.sangria_alta && m.tipo === 'sangria' && m.valor_centavos >= L.sangria * 100) out.push({ chave: 'mov:' + m.id, tipo: 'sangria_alta', titulo: 'Sangria alta', texto: `${nome(m.usuario_id)}: ${R(m.valor_centavos)} (${m.motivo})${lj(m.loja_id)}` })
    if (on.despesa_alta && m.tipo === 'despesa' && m.valor_centavos >= L.despesa * 100) out.push({ chave: 'mov:' + m.id, tipo: 'despesa_alta', titulo: 'Despesa alta no caixa', texto: `${nome(m.usuario_id)}: ${R(m.valor_centavos)} (${m.motivo})${lj(m.loja_id)}` })
  }
  // Esgotado: o produto em destaque no título; no texto, quem avisou, a hora e a loja.
  if (on.produto_acabou) for (const a of d.audit) if (a.acao === 'PRODUTO_ACABOU') out.push({ chave: 'aud:' + a.id, tipo: 'produto_acabou', titulo: '🍦 ' + String(a.detalhe || 'Produto').split(' — ')[0].toUpperCase().slice(0, 60), texto: `ESGOTOU · avisado por ${nome(a.usuario_id)}${a.data ? ' às ' + hm(a.data) : ''}${lj(a.loja_id)}` })
  if (on.pin) for (const a of d.audit) if (a.acao !== 'PRODUTO_ACABOU') out.push({ chave: 'aud:' + a.id, tipo: 'pin', titulo: a.acao === 'LOGIN_BLOQUEADO' ? 'Tentativa durante bloqueio de PIN' : 'PIN errado', texto: `${nome(a.usuario_id)}${lj(a.loja_id)}` })
  return out
}

async function principal(req: Request): Promise<Response> {
  const env = (k: string) => Deno.env.get(k) ?? ''
  if (!env('CRON_SECRET') || req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return new Response('negado', { status: 401 })
  const base = env('SUPABASE_URL') + '/rest/v1/', h = { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY'), 'Content-Type': 'application/json' }
  const ler = async (p: string) => { const r = await fetch(base + p, { headers: h }); if (!r.ok) throw new Error(`${p.split('?')[0]}: ${r.status}`); return await r.json() }
  const desde = encodeURIComponent(new Date(Date.now() - 24 * 36e5).toISOString())
  const [cfgL, vendasCanc, vendasDesc, caixas, movs, audit, usuarios, lojas, subs, enviadosAntes] = await Promise.all([
    ler('push_config?id=eq.1'), ler(`vendas?select=id,numero,total_centavos,loja_id,motivo_cancelamento&status=eq.cancelada&cancelada_em=gte.${desde}`),
    ler(`vendas?select=id,numero,desconto_centavos,operador_id,loja_id&status=eq.concluida&desconto_centavos=gt.0&criada_em=gte.${desde}`),
    ler(`caixa_sessoes?select=id,loja_id,operador_id,aberta_em,fechada_em,diferenca_centavos&aberta_em=gte.${desde}`),
    ler(`caixa_movimentos?select=id,loja_id,tipo,valor_centavos,motivo,usuario_id&criado_em=gte.${desde}`),
    ler(`auditoria?select=id,data,usuario_id,loja_id,acao,detalhe&acao=in.(LOGIN_FALHA,LOGIN_BLOQUEADO,PRODUTO_ACABOU)&data=gte.${desde}`),
    ler('usuarios?select=id,nome'), ler('lojas?select=id,nome,ativa'), ler('push_assinaturas'), ler('push_enviados?select=chave&limit=1')
  ])
  const hora = (iso: string) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date(iso))) % 24
  const todos = montarAvisos({ vendasCanc, vendasDesc, caixas, movs, audit, usuarios, lojas }, cfgL[0]?.config ?? null, hora)
  const jaVistos = new Set<string>()
  if (todos.length) { const j = await ler('push_enviados?select=chave&chave=in.(' + todos.map((a) => '"' + a.chave + '"').join(',') + ')'); j.forEach((x: Linha) => jaVistos.add(x.chave)) }
  const novos = todos.filter((a) => !jaVistos.has(a.chave))
  if (novos.length) await fetch(base + 'push_enviados?on_conflict=chave', { method: 'POST', headers: { ...h, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(novos.map((a) => ({ chave: a.chave }))) })
  const primeiraVez = enviadosAntes.length === 0 // na 1ª execução só "marca" o que já existia, sem avisar
  let enviados = 0
  if (!primeiraVez && novos.length && subs.length) {
    const webpush = (await import('npm:web-push@3.6.7')).default
    webpush.setVapidDetails(env('VAPID_ASSUNTO') || 'mailto:contato@exemplo.com', env('VAPID_PUBLIC'), env('VAPID_PRIVATE'))
    // Esgotados vão sempre um por um (separados); os outros avisos se juntam num resumo quando são muitos.
    const esg = novos.filter((a) => a.tipo === 'produto_acabou'), outros = novos.filter((a) => a.tipo !== 'produto_acabou')
    const msgs = [...esg.map((a) => ({ titulo: a.titulo, texto: a.texto, tag: a.chave, abrir: 'esgotados' })), ...(outros.length > 3 ? [{ titulo: `${outros.length} avisos novos`, texto: outros.slice(0, 3).map((a) => a.titulo).join(', ') + '…', tag: 'resumo' }] : outros.map((a) => ({ titulo: a.titulo, texto: a.texto, tag: a.chave })))]
    for (const s of subs) for (const m of msgs) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(m)); enviados++ }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { await fetch(base + 'push_assinaturas?id=eq.' + s.id, { method: 'DELETE', headers: h }); break } }
    }
  }
  if (Math.random() < 0.02) await fetch(base + 'push_enviados?em=lt.' + encodeURIComponent(new Date(Date.now() - 4 * 864e5).toISOString()), { method: 'DELETE', headers: h })
  return Response.json({ novos: novos.length, enviados, primeiraVez })
}
// @ts-ignore Deno só existe dentro do Supabase
if (typeof Deno !== 'undefined' && (Deno as any).serve) (Deno as any).serve((req: Request) => principal(req).catch((e) => new Response(String(e?.message ?? e), { status: 500 })))
