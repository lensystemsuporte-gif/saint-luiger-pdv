// Painel do dono - Sorvetes Saint Luiger. Só LÊ dados da nuvem (Supabase) com a conta de administrador.
// Usa apenas a URL e a chave PÚBLICA. Nunca coloque aqui a service_role nem senha do banco.
const URL_BASE = 'https://edmtrzyjveslhaqbwsor.supabase.co'
const CHAVE = 'sb_publishable_fQpXxdDzWyQXpsbuP3elnA_VAcQf9zv'
const ICO = {'pdf': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 14h6M9 17h4"/>','plus': '<path d="M12 5v14M5 12h14"/>','help': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>','out': '<path d="M12 2v10M5.6 6.6a8 8 0 1 0 12.8 0"/>','box': '<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>','ia': '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>', 'send': '<path d="M4 12l16-8-6 16-2.5-6.5z"/>','menu': '<path d="M4 6h16M4 12h16M4 18h16"/>', 'live': '<path d="M3 12h4l3-8 4 16 3-8h4"/>', 'store': '<path d="M3 9 5 3h14l2 6M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8"/>', 'cash': '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>', 'alert': '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', 'ok': '<path d="M20 6 9 17l-5-5"/>', 'ticket': '<path d="M3 7v3a2 2 0 0 1 0 4v3h18v-3a2 2 0 0 1 0-4V7z"/>', 'cart': '<path d="M3 4h2l2 11h10l2-8H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>', 'tag': '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>', 'x': '<path d="M6 6l12 12M18 6L6 18"/>', 'pct': '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2"/><circle cx="17" cy="17" r="2"/>', 'home': '<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>', 'bell': '<path d="M6 17V11a6 6 0 1112 0v6l2 2H4z"/><path d="M10 21h4"/>', 'users': '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4.500a3.500 3.500 0 010 7M18 14c2.500.6 4 2.500 4 6"/>', 'cog': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', 'ref': '<path d="M20 11a8 8 0 10-2.300 5.700M20 4v7h-7"/>'}
const ic = (n) => `<svg class="sv" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICO[n]}</svg>`
const VAPID_PUBLICA = 'BJI_lup0eG9mQcuQym7rsi2MQkI_zSjINpV22x9Sp1JmWjrQVFgbDZBxaI-o6gzKfN2BWjB20YPBNMMukyN9X1Y' // chave pública (a privada fica só no Supabase)
const $ = (s) => document.querySelector(s)
const R = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
// Fotos: a do cadastro (se a loja escolheu) ou a do catálogo Saint Luiger pelo nome.
const CATALOGO = ['2l-chocolate','2l-chocolate-creme','2l-coco','2l-creme','2l-creme-crocante','2l-flocos','2l-limao','2l-morango-creme','2l-morango-flocos','2l-passas-ao-rum','2l-trio-saboroso','2l-trio-tropical','2l-tripolitano','acai-10l','acai-1kg','acai-1kg-banana','acai-2l','acai-2l-banana','acai-ener-gy-banana','acai-ener-gy-guarana','acai-x-tream','alegria-frutas-vermelhas','alegria-limao','alegria-maracuja','alegria-uva','barlatte','caixa-5l','cheesecake-maracuja','cheesecake-morango','cheesecake-romeu-e-julieta','chocolate-trufado','chocomania','cocomania','crocante','diversao-chocolate','diversao-condensado','diversao-morango','fera-chocobaunilha','fera-flocos','fera-morango-baunilha','flocos-no-palito','frutandale-acai','frutandale-banana','frutandale-morango','gigaton-avela','gigaton-branco','gigaton-classico','gigaton-limao','gingelino-abacaxi','gingelino-framboesa','gingelino-limao','gingelino-maracuja','gingelino-uva','le-cone-chocolate','le-cone-crocante','le-cone-morango','lebadinha','leite-trufado','macoquinho','manjar-coco-frutas-vermelhas','milhomania','morango-trufado','morchoc','no-palito-manga','no-palito-morango','paleta-brigadeiro','pote-azul-chocolate','pote-azul-creme','pote-azul-creme-crocante','pote-azul-flocos','pote-azul-milho-verde','pote-azul-passas-ao-rum','pote-azul-trio-saboroso','pote-azul-trio-tropical','pote-azul-tripolitano','sherbet-limao','sundae-chocolate','sundae-chocolate-e-avela','sundae-creme-chocolate','sundae-creme-morango','sundae-dupla-abacaxi','sundae-iogurte-grego','sundae-morango','sundae-papaia-cassis','super-copao-trio-saboroso','super-copao-tripolitano','super-sundao-chocolate','super-sundao-dupla','super-sundao-morango','team-player-chocolate','team-player-creme','team-player-flocos','team-player-morango','trio-saboroso-no-palito','tripolitano-no-palito','unipicole'].sort((a, b) => b.length - a.length)
const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-(c|com|de|da|do|e)(?=-)/g, '').replace(/^-|-$/g, '')
function foto(nome) {
  const p = E.dados?.prods.find((x) => x.nome === nome); if (typeof p?.foto === 'string' && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p.foto)) return p.foto
  const s = slug(nome), k = CATALOGO.includes(s) ? s : CATALOGO.find((c) => c.length >= 8 && s.includes(c))
  return k ? `catalogo/${k}.webp` : ''
}
const fotoHtml = (nome, cls = 'ft') => { const f = foto(nome); return f ? `<img class="${cls}" src="${f}" alt="" loading="lazy">` : `<span class="${cls} sem">🍦</span>` }
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } }

const PADRAO = {
  on: { caixa_diferenca: true, sangria_alta: true, despesa_alta: true, desconto_alto: true, venda_cancelada: true, pin: true, fora_horario: true, perda: true, meta: true, sem_comunicar: true, estoque: true, produto_acabou: true },
  lim: { diferenca: 5, sangria: 200, despesa: 100, desconto: 20, horaIni: 6, horaFim: 22, horasSemDados: 30 }
}
let cfg = { on: { ...PADRAO.on, ...(ls.get('cfg', {}).on || {}) }, lim: { ...PADRAO.lim, ...(ls.get('cfg', {}).lim || {}) } }
const SPLASH_ATE = Date.now() + 3000
const E = { ia: { msgs: [] }, aba: 'inicio', filtro: 'tudo', periodo: 'hoje', loja: 'todas', dados: null, carregando: false, erro: '' }

// ---------- acesso ----------
let sess = ls.get('sess', null)
const jwt = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) } catch { return {} } }
async function auth(corpo, tipo) {
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: CHAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(r.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.')
  const papel = jwt(j.access_token)?.app_metadata?.papel
  if (papel !== 'admin') throw new Error('Esta conta não é de administrador. Peça o cadastro do dono.')
  sess = { access: j.access_token, refresh: j.refresh_token, email: corpo.email || sess?.email }
  ls.set('sess', sess)
}
// Renova o acesso uma vez só, mesmo que várias leituras peçam ao mesmo tempo (senão o servidor recusa o 2º pedido).
// Se o servidor não aceitar mais a sessão, volta para a tela de entrar em vez de mostrar "senha incorreta".
let renovando = null
async function renovar() {
  if (!sess?.refresh) throw new Error('sessao')
  if (!renovando) renovando = auth({ refresh_token: sess.refresh }, 'refresh_token').catch((e) => { throw /incorretos/.test(e.message) ? new Error('sessao') : e }).finally(() => { setTimeout(() => (renovando = null), 0) })
  return renovando
}
async function get(caminho, paginar = true) {
  let tudo = [], de = 0
  for (;;) {
    let r = await fetch(`${URL_BASE}/rest/v1/${caminho}`, { headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, Range: `${de}-${de + 999}` } })
    if (r.status === 401) { await renovar(); r = await fetch(`${URL_BASE}/rest/v1/${caminho}`, { headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, Range: `${de}-${de + 999}` } }) }
    if (!r.ok) throw new Error(`Falha ao ler ${caminho.split('?')[0]} (${r.status})`)
    const j = await r.json(); tudo = tudo.concat(j)
    if (!paginar || j.length < 1000 || tudo.length >= 20000) return tudo
    de += 1000
  }
}

async function escrever(caminho, corpo, prefer = 'resolution=merge-duplicates,return=minimal') {
  const f = () => fetch(`${URL_BASE}/rest/v1/${caminho}`, { method: 'POST', headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, 'Content-Type': 'application/json', Prefer: prefer }, body: JSON.stringify(corpo) })
  let r = await f()
  if (r.status === 401) { await renovar(); r = await f() }
  if (!r.ok) throw new Error(`Falha ao salvar (${r.status})`)
}
async function alterar(caminho, corpo, metodo = 'PATCH', prefer = '') {
  const f = () => fetch(`${URL_BASE}/rest/v1/${caminho}`, { method: metodo, headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, 'Content-Type': 'application/json', Prefer: prefer + 'return=minimal' }, body: JSON.stringify(corpo) })
  let r = await f()
  if (r.status === 401) { await renovar(); r = await f() }
  if (!r.ok) throw new Error(`Não consegui salvar (${r.status}). Verifique a internet.`)
}
async function funcao(nome, corpo, logado) {
  const r = await fetch(`${URL_BASE}/functions/v1/${nome}`, { method: 'POST', headers: { apikey: CHAVE, Authorization: `Bearer ${logado ? sess.access : CHAVE}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro || (r.status === 404 ? 'O convite ainda não está ligado no servidor. Fale com a LenCode.' : 'Não consegui agora. Tente de novo.'))
  return j
}
const meuNome = () => (jwt(sess?.access || '')?.user_metadata?.nome || '').trim()
const lerR = (t) => { const s = String(t || '').replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); const n = Math.round(Number(s) * 100); return s && Number.isFinite(n) && n >= 0 ? n : null }
const dIsoL = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const CATS_DESP = ['Fornecedor', 'Aluguel', 'Salários', 'Energia', 'Água', 'Internet', 'Manutenção', 'Impostos', 'Outras']
const COR_CAT = ['#1E2A6E', '#1FA2D6', '#C8202F', '#F4B400', '#17845A', '#7B3C8F', '#E07B39', '#5E6B8A', '#A0A6BC']
let _t
function salvarCfgNuvem() { clearTimeout(_t); _t = setTimeout(() => escrever('push_config?on_conflict=id', { id: 1, config: cfg, atualizado_em: new Date().toISOString() }).catch(() => {}), 600) }
const b64 = (b) => { const p = '='.repeat((4 - (b.length % 4)) % 4), s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)) }
async function ativarAvisos() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return alert('Este navegador não suporta avisos. No iPhone, instale o app na tela inicial primeiro (Compartilhar > Adicionar à Tela de Início) e abra por lá.')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return alert('Os avisos não foram permitidos. Libere nas configurações do navegador.')
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLICA) }))
    const j = sub.toJSON()
    await escrever('push_assinaturas?on_conflict=endpoint', { id: crypto.randomUUID(), endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth })
    salvarCfgNuvem()
    ls.set('pushAtivo', true)
    alert('Avisos ativados neste celular. Eles chegam mesmo com o app fechado.')
    desenhar()
  } catch (e) { alert('Não consegui ativar os avisos: ' + (e.message || e)) }
}

// ---------- datas ----------
const ini = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
function inicioPeriodo(p) { const h = ini(new Date()); return p === 'hoje' ? h : p === 'semana' ? somaDias(h, -6) : new Date(h.getFullYear(), h.getMonth(), 1) }
const hhmm = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// ---------- carga ----------
async function carregar() {
  E.carregando = true; E.erro = ''; desenhar()
  try {
    const hoje = ini(new Date()), mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
    const de = (mes < somaDias(hoje, -6) ? mes : somaDias(hoje, -6)).toISOString()
    const deV = somaDias(hoje, -62).toISOString()
    const emb = `vendas!inner(criada_em,status,loja_id)&vendas.criada_em=gte.${de}&vendas.status=eq.concluida`
    const anoIni = new Date(hoje.getFullYear(), 0, 1), dIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const [lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit, estMov, estSt, prods, cats, pLoja, lancs, contas, tStatus] = await Promise.all([
      get('lojas?select=id,nome,meta_mensal_centavos,ativa&excluido_em=is.null'),
      get('usuarios?select=id,nome,perfil_id,loja_id,ativo'),
      get(`vendas?select=id,loja_id,operador_id,criada_em,total_centavos,desconto_centavos,status,numero,motivo_cancelamento,atualizado_em&criada_em=gte.${deV}&order=criada_em.desc`),
      get(`venda_pagamentos?select=venda_id,forma,valor_centavos,${emb}`),
      get(`venda_itens?select=venda_id,nome,qtd_milli,total_centavos,${emb}`),
      get(`caixa_sessoes?select=id,numero,loja_id,operador_id,aberta_em,fechada_em,fechada_por,valor_inicial_centavos,esperado_centavos,contado_centavos,diferenca_centavos,atualizado_em&aberta_em=gte.${de}&order=aberta_em.desc`),
      get(`caixa_movimentos?select=id,loja_id,tipo,valor_centavos,motivo,usuario_id,criado_em&criado_em=gte.${de}&order=criado_em.desc`),
      get(`estoque_movimentos?select=id,loja_id,produto_id,qtd_milli,motivo,usuario_id,criado_em&tipo=eq.perda&criado_em=gte.${de}&order=criado_em.desc`),
      get(`auditoria?select=id,data,usuario_id,loja_id,acao,detalhe&acao=in.(LOGIN_FALHA,LOGIN_BLOQUEADO,PRODUTO_ACABOU)&data=gte.${new Date(Math.min(new Date(de).getTime(), Date.now() - 15 * 864e5)).toISOString()}&order=data.desc`),
      get('estoque_movimentos?select=loja_id,produto_id,qtd_milli,tipo,motivo,criado_em'),
      get(`esgotados_status?select=chave,oculto_ate,qtd,unidade&atualizado_em=gte.${de}`).catch(() => null),
      get('produtos?select=id,nome,ativo,foto,categoria_id,preco_centavos,custo_centavos,unidade,versao&excluido_em=is.null'),
      get('categorias?select=id,nome&excluido_em=is.null'),
      get('produto_loja?select=produto_id,loja_id,estoque_minimo_milli'),
      get(`lancamentos?select=id,loja_id,tipo,categoria,descricao,valor_centavos,data,usuario_id,criado_em,versao&tipo=eq.despesa&excluido_em=is.null&data=gte.${dIso(anoIni)}&order=data.desc,criado_em.desc`),
      get('contas_pagar?select=id,loja_id,descricao,fornecedor,valor_centavos,vencimento&pago_em=is.null&excluido_em=is.null&order=vencimento.asc'),
      get('terminal_status?select=loja_id,ultimo_contato').catch(() => null)
    ])
    E.dados = { lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit, prods, cats, pLoja, lancs, contas, saldo: saldos(estMov), estMov, tStatus, esgStatus: estSt ? Object.fromEntries(estSt.map((x) => [x.chave, x])) : ls.get('esgStatus', {}), em: new Date() }
    ls.set('ultimaCarga', Date.now())
  } catch (e) { E.erro = e.message === 'sessao' ? 'sessao' : e.message || 'Erro ao carregar.' }
  E.carregando = false; desenhar(); avisarNovos()
}

// ---------- cálculo ----------
// Loja com caixa aberto cujo computador não fala com a nuvem há mais de 15 minutos (sem internet ou desligado).
function lojasSemConexao() {
  const d = E.dados; if (!d.tStatus) return []
  return d.lojas.filter((l) => l.ativa && noLoja({ loja_id: l.id }) && d.caixas.some((c) => c.loja_id === l.id && !c.fechada_em)).map((l) => {
    const u = d.tStatus.filter((t) => t.loja_id === l.id).reduce((m, t) => Math.max(m, new Date(t.ultimo_contato).getTime()), 0)
    return { l, u }
  }).filter((x) => !x.u || Date.now() - x.u > 15 * 60000)
}
function semConexaoHtml() {
  return lojasSemConexao().map(({ l, u }) => {
    const min = u ? Math.round((Date.now() - u) / 60000) : 0, ha = min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${Math.floor(min / 1440)} dia(s)`
    return `<div class="offBan"><span class="ob">${ic('alert')}</span><div><b>${esc(l.nome)} sem conexão${u ? ` desde ${hhmm(new Date(u).toISOString())} (há ${ha})` : ''}</b><small>As vendas ficam guardadas no computador da loja e aparecem aqui quando a internet voltar. Peça para conferir a internet ou reiniciar o roteador.</small></div></div>`
  }).join('')
}
function saldos(mov) { const m = new Map(); for (const x of mov) { const k = x.loja_id + '|' + x.produto_id; m.set(k, (m.get(k) || 0) + x.qtd_milli) } return m }
const nomeU = (id) => E.dados.usuarios.find((u) => u.id === id)?.nome || 'Funcionário'
const nomeL = (id) => E.dados.lojas.find((l) => l.id === id)?.nome || 'Loja'
const noLoja = (x) => E.loja === 'todas' || x.loja_id === E.loja
function vendasPeriodo(p = E.periodo) { const i = inicioPeriodo(p).getTime(); return E.dados.vendas.filter((v) => noLoja(v) && new Date(v.criada_em).getTime() >= i) }
function vendasAnterior() {
  const h = ini(new Date()); let a, b
  if (E.periodo === 'hoje') { a = somaDias(h, -1); b = h } else if (E.periodo === 'semana') { a = somaDias(h, -13); b = somaDias(h, -6) } else { a = new Date(h.getFullYear(), h.getMonth() - 1, 1); b = new Date(h.getFullYear(), h.getMonth(), 1) }
  return E.dados.vendas.filter((v) => noLoja(v) && new Date(v.criada_em) >= a && new Date(v.criada_em) < b)
}
function delta(atual, antes) { if (!antes) return ''; const p = Math.round(((atual - antes) / antes) * 100); return `<span class="${p >= 0 ? 'up' : 'dn'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}% ${{ hoje: 'vs ontem', semana: 'vs semana anterior', mes: 'vs mês anterior' }[E.periodo]}</span>` }
function resumo(vs) { const ok = vs.filter((v) => v.status === 'concluida'); const t = ok.reduce((a, v) => a + v.total_centavos, 0); return { total: t, n: ok.length, ticket: ok.length ? Math.round(t / ok.length) : 0, canc: vs.length - ok.length, desc: ok.reduce((a, v) => a + v.desconto_centavos, 0) } }

function alertas() {
  const d = E.dados, L = cfg.lim, on = cfg.on, out = [], lim7 = somaDias(ini(new Date()), -6).getTime()
  const rec = (t) => new Date(t).getTime() >= lim7
  for (const c of d.caixas) {
    if (!noLoja(c)) continue
    if (on.caixa_diferenca && c.fechada_em && Math.abs(c.diferenca_centavos || 0) >= L.diferenca * 100 && rec(c.fechada_em))
      out.push({ t: c.fechada_em, g: 'g', ti: 'Caixa fechou com diferença', tx: `${esc(nomeL(c.loja_id))} · ${esc(nomeU(c.operador_id))}: ${R(c.diferenca_centavos)}` })
    const h = new Date(c.aberta_em).getHours()
    if (on.fora_horario && (h < L.horaIni || h >= L.horaFim) && rec(c.aberta_em))
      out.push({ t: c.aberta_em, g: '', ti: 'Caixa aberto fora do horário', tx: `${esc(nomeL(c.loja_id))} · ${esc(nomeU(c.operador_id))} às ${hhmm(c.aberta_em).slice(-5)}` })
  }
  for (const m of d.movs) {
    if (!noLoja(m) || !rec(m.criado_em)) continue
    if (on.despesa_alta && m.tipo === 'despesa' && m.valor_centavos >= L.despesa * 100) out.push({ t: m.criado_em, g: '', ti: 'Despesa alta no caixa', tx: `${esc(nomeL(m.loja_id))} · ${esc(nomeU(m.usuario_id))}: ${R(m.valor_centavos)} (${esc(m.motivo)})` })
  }
  for (const v of d.vendas) {
    if (!noLoja(v) || !rec(v.criada_em)) continue
    if (on.venda_cancelada && v.status === 'cancelada') out.push({ t: v.criada_em, g: 'g', ti: 'Venda cancelada', tx: `${esc(nomeL(v.loja_id))} · venda ${v.numero} de ${R(v.total_centavos)}${v.motivo_cancelamento ? ' — ' + esc(v.motivo_cancelamento) : ''}` })
    if (on.desconto_alto && v.status === 'concluida' && v.desconto_centavos >= L.desconto * 100) out.push({ t: v.criada_em, g: '', ti: 'Desconto alto', tx: `${esc(nomeL(v.loja_id))} · ${esc(nomeU(v.operador_id))}: ${R(v.desconto_centavos)} na venda ${v.numero}` })
  }
  // Só alertas de dinheiro no app (sem PIN, perdas e estoque, a pedido da loja).
  if (false) for (const a of d.audit) if (a.acao !== 'PRODUTO_ACABOU' && noLoja(a) && rec(a.data)) out.push({ t: a.data, g: a.acao === 'LOGIN_BLOQUEADO' ? 'g' : '', ti: a.acao === 'LOGIN_BLOQUEADO' ? 'Tentativa durante bloqueio de PIN' : 'PIN errado', tx: `${esc(nomeL(a.loja_id))} · ${esc(nomeU(a.usuario_id))}` })
  if (false) for (const p of d.perdas) if (noLoja(p) && rec(p.criado_em)) out.push({ t: p.criado_em, g: '', ti: 'Perda de estoque registrada', tx: `${esc(nomeL(p.loja_id))} · ${esc(nomeU(p.usuario_id))}: ${Math.abs(p.qtd_milli) / 1000} un. ${esc(p.motivo)}` })
  if (false) {
    const nome = new Map(d.prods.filter((p) => p.ativo).map((p) => [p.id, p.nome])), minimo = new Map(d.pLoja.map((x) => [x.loja_id + '|' + x.produto_id, x.estoque_minimo_milli]))
    const un = (m) => { const q = m / 1000; return Number.isInteger(q) ? q : q.toFixed(2) }
    for (const [k, saldo] of d.saldo) {
      const [lj, pr] = k.split('|'); if (!nome.has(pr) || !(E.loja === 'todas' || lj === E.loja)) continue
      const min = minimo.get(k) || 0
      if (saldo <= 0) out.push({ t: new Date().toISOString(), g: 'g', ti: 'Estoque zerado', tx: `${esc(nome.get(pr))}${d.lojas.length > 1 ? ' · ' + esc(nomeL(lj)) : ''}: ${un(saldo)} un.` })
      else if (min > 0 && saldo <= min) out.push({ t: new Date().toISOString(), g: '', ti: 'Estoque baixo', tx: `${esc(nome.get(pr))}${d.lojas.length > 1 ? ' · ' + esc(nomeL(lj)) : ''}: ${un(saldo)} un. (mínimo ${un(min)})` })
    }
  }
  const mes = new Date(ini(new Date()).getFullYear(), ini(new Date()).getMonth(), 1).getTime()
  for (const l of d.lojas) {
    if (E.loja !== 'todas' && l.id !== E.loja) continue
    const tot = d.vendas.filter((v) => v.loja_id === l.id && v.status === 'concluida' && new Date(v.criada_em).getTime() >= mes).reduce((a, v) => a + v.total_centavos, 0)
    if (on.meta && l.meta_mensal_centavos > 0 && tot >= l.meta_mensal_centavos) out.push({ t: new Date().toISOString(), g: 'o', ti: 'Meta do mês batida!', tx: `${esc(l.nome)}: ${R(tot)} de ${R(l.meta_mensal_centavos)}` })
    const ult = Math.max(0, ...d.vendas.filter((v) => v.loja_id === l.id).map((v) => new Date(v.atualizado_em).getTime()), ...d.caixas.filter((c) => c.loja_id === l.id).map((c) => new Date(c.atualizado_em).getTime()))
    if (on.sem_comunicar && l.ativa && (Date.now() - ult) / 36e5 > L.horasSemDados) out.push({ t: new Date().toISOString(), g: 'g', ti: 'Loja sem enviar dados', tx: `${esc(l.nome)}: ${ult ? 'último dado em ' + hhmm(ult) : 'nunca enviou dados'}` })
  }
  return out.sort((a, b) => new Date(b.t) - new Date(a.t))
}

// ---------- telas ----------
function grafico() {
  const vs = vendasPeriodo().filter((v) => v.status === 'concluida')
  let rot = [], val = []
  if (E.periodo === 'hoje') { for (let h = 6; h <= 22; h++) { rot.push(h); val.push(0) }; vs.forEach((v) => { const h = new Date(v.criada_em).getHours(); const i = Math.min(Math.max(h, 6), 22) - 6; val[i] += v.total_centavos }) }
  else { const a = inicioPeriodo(); for (let d = new Date(a); d <= new Date(); d = somaDias(d, 1)) { rot.push(d.getDate()); val.push(vs.filter((v) => ini(v.criada_em).getTime() === d.getTime()).reduce((s, v) => s + v.total_centavos, 0)) } }
  const max = Math.max(1, ...val), W = 320, H = 120, bw = W / val.length
  const barras = val.map((x, i) => { const h = (x / max) * (H - 18); return `<rect x="${i * bw + 2}" y="${H - 14 - h}" width="${Math.max(2, bw - 4)}" height="${h}" rx="3" fill="${x === max && x > 0 ? '#C8202F' : '#1FA2D6'}"/>` + (rot.length <= 17 || i % 3 === 0 ? `<text x="${i * bw + bw / 2}" y="${H}" text-anchor="middle">${rot[i]}</text>` : '') }).join('')
  return `<svg viewBox="0 0 ${W} ${H + 2}" width="100%">${barras}</svg>`
}
function linha30() {
  const h = ini(new Date()), vs = E.dados.vendas.filter((v) => noLoja(v) && v.status === 'concluida'), val = [], rot = []
  for (let i = 29; i >= 0; i--) { const d = somaDias(h, -i); rot.push(d.getDate()); val.push(vs.filter((v) => ini(v.criada_em).getTime() === d.getTime()).reduce((a, v) => a + v.total_centavos, 0)) }
  const max = Math.max(1, ...val), W = 320, H = 130, px = (i) => 8 + (i * (W - 16)) / 29, py = (x) => H - 20 - (x / max) * (H - 40)
  const pts = val.map((x, i) => `${px(i).toFixed(1)},${py(x).toFixed(1)}`)
  return `<svg viewBox="0 0 ${W} ${H}" width="100%"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1FA2D6" stop-opacity=".35"/><stop offset="1" stop-color="#1FA2D6" stop-opacity="0"/></linearGradient></defs>
  <polygon points="8,${H - 20} ${pts.join(' ')} ${px(29)},${H - 20}" fill="url(#g)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#C8202F" stroke-width="2.2" stroke-linejoin="round"/>
  ${val.map((x, i) => (x === max && x > 0 ? `<circle cx="${px(i)}" cy="${py(x)}" r="4" fill="#C8202F"/>` : '')).join('')}
  ${[0, 7, 14, 21, 29].map((i) => `<text x="${px(i)}" y="${H - 4}" text-anchor="middle">${rot[i]}</text>`).join('')}</svg>`
}
function viewInicio() {
  const d = E.dados, vs = vendasPeriodo(), r = resumo(vs)
  const mesVs = vendasPeriodo('mes'), tm = resumo(mesVs).total
  const meta = d.lojas.filter((l) => E.loja === 'todas' || l.id === E.loja).reduce((a, l) => a + l.meta_mensal_centavos, 0)
  const pct = meta ? Math.min(100, Math.round((tm / meta) * 100)) : 0
  const i0 = inicioPeriodo().getTime()
  const pg = {}; d.pagtos.filter((p) => noLoja(p.vendas) && new Date(p.vendas.criada_em).getTime() >= i0).forEach((p) => { pg[p.forma] = (pg[p.forma] || 0) + p.valor_centavos })
  const totp = Object.values(pg).reduce((a, b) => a + b, 0) || 1
  const NF = { dinheiro: 'Dinheiro', pix: 'Pix', cartao_debito: 'Débito', cartao_credito: 'Crédito' }
  const tp = {}; d.itens.filter((p) => noLoja(p.vendas) && new Date(p.vendas.criada_em).getTime() >= i0).forEach((p) => { const o = (tp[p.nome] ||= { q: 0, t: 0 }); o.q += p.qtd_milli / 1000; o.t += p.total_centavos })
  const top0 = Object.entries(tp).sort((a, b) => b[1].t - a[1].t).slice(0, 9), top = top0.length > 2 && top0.length % 2 === 0 ? top0.slice(0, -1) : top0
  const pPorNome = new Map(d.prods.map((p) => [p.nome, p])), cNome = new Map((d.cats || []).map((c) => [c.id, c.nome])), cg = {}
  for (const [n, o] of Object.entries(tp)) { const k = cNome.get(pPorNome.get(n)?.categoria_id) || 'Outros'; const c = (cg[k] ||= { nome: k, t: 0, top: n, mt: 0 }); c.t += o.t; if (o.t > c.mt) { c.mt = o.t; c.top = n } }
  const cats = Object.values(cg).sort((a, b) => b.t - a.t).slice(0, 6), totc = cats.reduce((a, c) => a + c.t, 0) || 1
  const porLoja = d.lojas.filter((l) => l.ativa).map((l) => ({ l, t: vs.filter((v) => v.loja_id === l.id && v.status === 'concluida').reduce((a, v) => a + v.total_centavos, 0) }))
  const ant = resumo(vendasAnterior()), nAl = alertas().filter((x) => new Date(x.t).getTime() > ls.get('visto', 0)).length
  const NP = { hoje: 'hoje', semana: 'nos últimos 7 dias', mes: 'neste mês' }[E.periodo]
  void nAl
  const c1 = top[0]
  const qt = (o) => (o.q % 1 ? o.q.toFixed(2).replace('.', ',') : o.q)
  const share = c1 && r.total ? Math.round((c1[1].t / r.total) * 100) : 0
  const NP2 = { hoje: 'hoje', semana: 'em 7 dias', mes: 'no mês' }[E.periodo]
  const mx2 = top[1]?.[1].t || 1
  const esgL = listaEsgotados(), esgN = esgL.length
  const esgBox = esgN ? `<button class="esgBan" data-a="esgotados"><span class="eb">${ic('bell')}</span><div><b>${esgN} ${esgN === 1 ? 'produto esgotado' : 'produtos esgotados'}</b><small>${esc(esgL.slice(0, 3).map((x) => x.nome).join(', '))}${esgN > 3 ? '…' : ''}</small></div><em>Ver ›</em></button>` : ''
  return `${semConexaoHtml()}${esgBox}${c1 ? `<div class="hero2"><span class="bdg"><b>#1</b> Campeão de vendas</span><h2>${esc(c1[0])}</h2><p class="q">${qt(c1[1])} vendidos ${NP2}</p><p class="v" data-cont="${c1[1].t}" data-din="1">${R(c1[1].t)}</p>${share ? `<p class="sh">${share}% das vendas ${NP2 === 'hoje' ? 'do dia' : 'do período'}</p>` : ''}${fotoHtml(c1[0], 'hp')}</div>` : `<div class="hero2 vz"><h2>Nenhuma venda ${NP2}</h2><p class="q">Assim que a loja vender, o campeão aparece aqui com a foto.</p></div>`}
  ${top.length > 1 ? `<div class="sec"><h2>Mais vendidos</h2></div><div class="gradep">${top.slice(1).map(([n, o], i) => `<div class="pcard"><span class="rk ${['s', 'b'][i] || ''}">${i + 2}</span><div class="im">${fotoHtml(n, 'gp')}</div><b>${esc(n)}</b><div class="ln"><small>${qt(o)} un.</small><strong>${R(o.t)}</strong></div>${i < 2 ? `<div class="br"><i style="width:${Math.round((o.t / mx2) * 100)}%"></i></div>` : ''}</div>`).join('')}</div>` : ''}
  <div class="sec"><h2>Resumo ${{ hoje: 'do dia', semana: 'da semana', mes: 'do mês' }[E.periodo]}</h2></div>
  <div class="kp2"><div class="k"><div class="ki az">${ic('cash')}</div><small>Vendido</small><b data-cont="${r.total}" data-din="1">${R(r.total)}</b><em>${delta(r.total, ant.total)}</em></div>
  <div class="k"><div class="ki vm">${ic('cart')}</div><small>Pedidos</small><b data-cont="${r.n}">${r.n}</b><em>${delta(r.n, ant.n)}</em></div>
  <div class="k"><div class="ki ce">${ic('ticket')}</div><small>Ticket médio</small><b>${R(r.ticket)}</b></div>
  <div class="k"><div class="ki am">${ic('x')}</div><small>Canceladas · descontos</small><b>${r.canc} · ${R(r.desc)}</b></div></div>
  ${cats.length ? `<div class="sec"><h2>Por categoria</h2></div><div class="cart cats">${cats.map((c) => `<div class="ct">${fotoHtml(c.top, 'cf')}<div style="flex:1;min-width:0"><b>${esc(c.nome)}</b><div class="barra" style="margin-top:6px"><i style="width:${Math.round((c.t / cats[0].t) * 100)}%"></i></div></div><div class="dir">${R(c.t)}<br><span>${Math.round((c.t / totc) * 100)}%</span></div></div>`).join('')}</div>` : ''}
  ${meta ? `<div class="cart" style="margin-top:12px"><div class="rot">Meta do mês · ${pct}%</div><div class="val" style="font-size:18px">${R(tm)} <small style="color:var(--s);font-size:13px">de ${R(meta)}</small></div><div class="barra r" style="margin-top:8px"><i style="width:${pct}%"></i></div></div>` : ''}
  <h2>${E.periodo === 'hoje' ? 'Vendas por hora' : 'Vendas por dia'}</h2><div class="cart">${grafico()}</div>
  <h2>Vendas dos últimos 30 dias</h2><div class="cart">${linha30()}</div>
  <h2>Formas de pagamento</h2><div class="cart">${Object.keys(pg).length ? Object.entries(pg).sort((a, b) => b[1] - a[1]).map(([f, v]) => `<div class="item"><div style="flex:1"><b>${NF[f] || f}</b><div class="barra" style="margin-top:6px"><i style="width:${Math.round((v / totp) * 100)}%"></i></div></div><div class="dir">${R(v)}<br><span>${Math.round((v / totp) * 100)}%</span></div></div>`).join('') : '<div class="vazio">Sem vendas no período.</div>'}</div>
  ${porLoja.length > 1 && E.loja === 'todas' ? `<h2>Por loja</h2><div class="cart">${porLoja.map((x) => `<div class="item"><div class="av">${esc(x.l.nome[0])}</div><b>${esc(x.l.nome)}</b><div class="dir">${R(x.t)}</div></div>`).join('')}</div>` : ''}
  <div class="bn2"><img src="img/donos.webp" alt="Os donos da Saint Luiger"><p>Mais sabor em<br>cada momento!<small>Saint Luiger · desde 1995</small></p></div>`
}
function viewEquipe() {
  const vs = vendasPeriodo(), por = {}
  vs.forEach((v) => { const o = (por[v.operador_id] ||= { t: 0, n: 0, c: 0, d: 0 }); if (v.status === 'concluida') { o.t += v.total_centavos; o.n++; o.d += v.desconto_centavos } else o.c++ })
  const lista = Object.entries(por).sort((a, b) => b[1].t - a[1].t), mx = lista[0]?.[1].t || 1
  return `<h2>Desempenho da equipe</h2><div class="cart">${lista.length ? lista.map(([id, o], i) => `<div class="item"><div class="pos ${i ? '' : 'p1'}">${i + 1}</div><div class="av">${esc(nomeU(id)[0])}</div><div style="flex:1"><b>${esc(nomeU(id))}</b><span>${o.n} vendas · ticket ${R(o.n ? Math.round(o.t / o.n) : 0)} · ${o.c} canc. · desc. ${R(o.d)}</span><div class="barra" style="margin-top:6px"><i style="width:${Math.round((o.t / mx) * 100)}%"></i></div></div><div class="dir">${R(o.t)}</div></div>`).join('') : '<div class="vazio">Sem vendas no período.</div>'}</div>`
}
function viewAlertas() {
  const a = alertas()
  return `<h2>Alertas dos últimos 7 dias</h2>${a.length ? a.map((x) => `<div class="al ${x.g}"><div><b>${esc(x.ti)}</b><span>${x.tx}</span><span>${hhmm(x.t)}</span></div></div>`).join('') : '<div class="cart vazio">Tudo certo. Nenhum alerta no período.</div>'}`
}
const NOMES = { caixa_diferenca: 'Caixa fechado com diferença', despesa_alta: 'Despesa acima do limite', desconto_alto: 'Desconto acima do limite', venda_cancelada: 'Venda cancelada', fora_horario: 'Caixa aberto fora do horário', meta: 'Meta do mês batida', sem_comunicar: 'Loja sem enviar dados', produto_acabou: 'Produto esgotado (aviso da funcionária)' }
function viewAjustes() {
  const nomeH = `<h2>Seu nome</h2><div class="cart" style="padding:14px"><p class="peq" style="margin-bottom:8px">Usado para te cumprimentar no app.</p><div class="g2"><input class="busca" style="margin:0" id="mn" maxlength="40" value="${esc(meuNome())}" placeholder="Seu primeiro nome"><button class="btn s" id="salvaN" style="margin:0">Salvar</button></div></div>`
  const L = cfg.lim, lim = { caixa_diferenca: ['diferenca', 'R$'], despesa_alta: ['despesa', 'R$'], desconto_alto: ['desconto', 'R$'], sem_comunicar: ['horasSemDados', 'horas'] }
  return `${nomeH}<h2>Notificações (liga e desliga)</h2><div class="cart">${Object.keys(NOMES).map((k) => `<div class="tg"><label for="on_${k}">${NOMES[k]}</label>${lim[k] ? `<input type="number" min="0" data-lim="${lim[k][0]}" value="${L[lim[k][0]]}" aria-label="limite"><span class="rot">${lim[k][1]}</span>` : ''}<input type="checkbox" id="on_${k}" data-on="${k}" ${cfg.on[k] ? 'checked' : ''}></div>`).join('')}
  <div class="tg"><label>Caixa fora do horário (abre antes / fecha depois)</label><input type="number" data-lim="horaIni" value="${L.horaIni}"><input type="number" data-lim="horaFim" value="${L.horaFim}"></div></div>
  <div class="cart rot" style="line-height:1.5">Os avisos chegam no celular mesmo com o app fechado (depois de ativar abaixo) e também aparecem na tela Ao vivo.<br>Conta: ${esc(sess?.email || '')}</div>
  <button class="btn s" id="notif">${ls.get('pushAtivo', false) ? 'Avisos ativos neste celular · reativar' : 'Ativar avisos neste celular'}</button><div style="height:10px"></div><button class="btn s" id="sair">Sair</button>`
}
// ---------- Custos e margem (só donos) ----------
function custoDe(p) { return p && p.custo_centavos > 0 ? p.custo_centavos : 0 }
function viewMargem() {
  const d = E.dados, mes = new Date(ini(new Date()).getFullYear(), ini(new Date()).getMonth(), 1).getTime()
  const vm = new Set(d.vendas.filter((v) => noLoja(v) && v.status === 'concluida' && new Date(v.criada_em).getTime() >= mes).map((v) => v.id))
  const its = d.itens.filter((x) => vm.has(x.venda_id))
  const porNome = new Map(d.prods.map((p) => [p.nome, p]))
  let vend = 0, cust = 0, semCusto = 0
  const qtdMes = {}
  for (const x of its) {
    vend += x.total_centavos; const p = porNome.get(x.nome); const q = x.qtd_milli / 1000
    qtdMes[x.nome] = (qtdMes[x.nome] || 0) + q
    if (custoDe(p)) cust += Math.round(custoDe(p) * q); else semCusto += x.total_centavos
  }
  const lucro = vend - semCusto - cust
  const q = (E.busca || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const lista = d.prods.filter((p) => p.ativo && p.nome !== 'Item avulso' && (!q || p.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(q)))
    .sort((a, b) => (qtdMes[b.nome] || 0) - (qtdMes[a.nome] || 0) || a.nome.localeCompare(b.nome))
  const item = (p) => {
    const c = custoDe(p), pr = p.preco_centavos || 0, g = pr - c, m = pr > 0 && c ? Math.round((g / pr) * 100) : null
    const cl = m === null ? 'sc' : m >= 40 ? 'ok' : m >= 25 ? 'md' : 'bx'
    return `<button class="mgi" data-custo="${p.id}">${fotoHtml(p.nome, 'ft')}<div class="tx"><b>${esc(p.nome)}</b><span>${c ? `Paga ${R(c)} · Vende ${R(pr)}${p.unidade === 'KG' ? '/kg' : ''}` : `Vende ${R(pr)} · <u>informar quanto paga</u>`}</span></div><div class="mg">${m === null ? '<small class="sc">sem custo</small>' : `<b>${R(g)}</b><small class="${cl}">${m}%</small>`}</div></button>`
  }
  return `<div class="mgbox"><div><small>Vendido no mês</small><b>${R(vend)}</b></div><div><small>Custo</small><b>${R(cust)}</b></div><div><small>Lucro bruto</small><b class="g">${R(lucro)}</b></div></div>
  ${semCusto ? `<p class="nota">${R(semCusto)} vendidos em produtos sem custo informado ficaram fora do lucro.</p>` : ''}
  <input class="busca" id="busca" placeholder="Buscar produto…" value="${esc(E.busca || '')}">
  <div id="lmg">${lista.slice(0, 150).map(item).join('') || '<div class="cart vazio">Nenhum produto.</div>'}</div>`
}
function sheetCusto(id) {
  const p = E.dados.prods.find((x) => x.id === id); if (!p) return ''
  const c = custoDe(p)
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><div class="shp">${fotoHtml(p.nome, 'ft')}<div><b>${esc(p.nome)}</b><small>Vende ${R(p.preco_centavos)}${p.unidade === 'KG' ? ' o quilo' : ''}</small></div></div>
  <label class="fl">Quanto vocês pagam${p.unidade === 'KG' ? ' (por quilo)' : ''}<input id="cv" inputmode="decimal" value="${c ? (c / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00" autofocus></label>
  <div class="res" id="res"></div>
  ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}
  <button class="btn ent" id="salvaC">Salvar custo</button>
  <p class="peq" style="text-align:center;margin-top:10px">O custo fica só com os donos. As funcionárias não veem.</p></div>`
}

// ---------- Cadastrar produto (vai para o caixa das lojas pela nuvem) ----------
function sheetProduto() {
  const cats = [...(E.dados.cats || [])].sort((a, b) => a.nome.localeCompare(b.nome))
  const v = E.np || {}, lojas = E.dados.lojas.filter((l) => l.ativa), lj = v.loja || (E.loja !== 'todas' ? E.loja : lojas[0]?.id)
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><h3>Cadastrar produto</h3>
  <label class="fl">Nome<input id="pn" maxlength="80" placeholder="Ex.: Pote 2L Napolitano" value="${esc(v.nome || '')}" autofocus></label>
  <div class="g2"><label class="fl">Preço de venda<input id="pp" inputmode="decimal" placeholder="0,00" value="${esc(v.preco || '')}"></label><label class="fl">Quanto vocês pagam<input id="pc" inputmode="decimal" placeholder="0,00 (opcional)" value="${esc(v.custo || '')}"></label></div>
  <div class="res" id="pres"></div>
  <label class="fl">Categoria<select id="pk"><option value="">Sem categoria</option>${cats.map((c) => `<option value="${c.id}" ${v.cat === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}<option value="+" ${v.cat === '+' ? 'selected' : ''}>+ Nova categoria…</option></select></label>
  <label class="fl" id="pkn" style="${v.cat === '+' ? '' : 'display:none'}">Nome da nova categoria<input id="pkt" maxlength="40" value="${esc(v.catNova || '')}"></label>
  <label class="fl">Vende por<select id="pu"><option value="UN">Unidade</option><option value="KG" ${v.un === 'KG' ? 'selected' : ''}>Quilo (balança)</option></select></label>
  <label class="fl">Código de barras</label><div class="bipl"><input id="pb" inputmode="numeric" maxlength="14" placeholder="opcional" value="${esc(v.cod || '')}" aria-label="Código de barras"><button type="button" class="bipb" id="bipar">${ICB}<span>Bipar</span></button></div><div id="pbinfo" class="peq" style="margin-top:6px"></div>
  <div class="g2"><label class="fl">Quantidade em estoque<input id="pq" inputmode="decimal" placeholder="opcional" value="${esc(v.qtd || '')}"></label>${lojas.length > 1 ? `<label class="fl">Em qual loja<select id="pl">${lojas.map((l) => `<option value="${l.id}" ${l.id === lj ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select></label>` : ''}</div>
  <p class="peq" style="margin-top:4px">Unidades (ou quilos, se vende por quilo). Entra no estoque da loja e aparece no caixa.</p>
  ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}
  <button class="btn ent" id="salvaP">Cadastrar</button>
  <p class="peq" style="text-align:center;margin-top:8px">Em até 1 minuto aparece no caixa de todas as lojas. O custo só os donos veem.</p></div>`
}
// ---------- Bipar código de barras com a câmera do celular ----------
const ICB = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>'
const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
let _zx = null
function carregarZXing() {
  if (window.ZXing) return Promise.resolve(window.ZXing)
  if (_zx) return _zx
  _zx = new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = 'vendor/zxing.min.js'; sc.onload = () => ok(window.ZXing); sc.onerror = () => { _zx = null; erro(new Error('Sem internet para abrir o leitor.')) }; document.head.appendChild(sc) })
  return _zx
}
function bipe() {
  try { navigator.vibrate?.(80) } catch {}
  try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 1750; g.gain.value = 0.15; o.connect(g); g.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close() }, 120) } catch {}
}
/** Abre a câmera traseira e devolve o código lido (ou null se cancelar). Usa o leitor do próprio celular quando existe; senão, o ZXing. */
function biparCodigo() {
  return new Promise((resolve) => {
    if (!navigator.mediaDevices?.getUserMedia) { alert('Este celular não deixa usar a câmera aqui. Digite o código.'); return resolve(null) }
    const ov = document.createElement('div'); ov.className = 'scan'
    ov.innerHTML = '<video playsinline muted autoplay></video><div class="scmira"><i></i></div><p class="sctx">Aponte para o código de barras</p><button type="button" class="scx">Cancelar</button>'
    document.body.appendChild(ov)
    const video = ov.querySelector('video'), tx = ov.querySelector('.sctx')
    let fim = false, stream = null, timer = 0
    const acabar = (cod) => {
      if (fim) return; fim = true
      clearTimeout(timer)
      try { stream?.getTracks().forEach((t) => t.stop()) } catch {}
      ov.remove(); resolve(cod)
    }
    ov.querySelector('.scx').onclick = () => acabar(null)
    const achou = (bruto) => { const c = String(bruto || '').replace(/\D/g, ''); if (c.length >= 6 && c.length <= 14) { bipe(); acabar(c) } }
    const falhou = (e) => { if (fim) return; const n = e?.name || ''; alert(n === 'NotAllowedError' ? 'A câmera não foi liberada. Libere a câmera para este app nas configurações do celular e tente de novo.' : n === 'NotFoundError' ? 'Não achei a câmera deste celular.' : 'Não consegui abrir a câmera: ' + (e?.message || e)); acabar(null) }
    const cam = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
    ;(async () => {
      try {
        const nativo = 'BarcodeDetector' in window ? await window.BarcodeDetector.getSupportedFormats().catch(() => []) : []
        const fmts = FORMATOS.filter((f) => nativo.includes(f))
        let ler
        if (fmts.length) {
          const det = new window.BarcodeDetector({ formats: fmts })
          ler = async () => (await det.detect(video))[0]?.rawValue
        } else {
          tx.textContent = 'Abrindo o leitor…'
          const Z = await carregarZXing()
          const r = new Z.MultiFormatReader()
          r.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF]], [Z.DecodeHintType.TRY_HARDER, true]]))
          const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })
          ler = async () => {
            const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return null
            // Lê a faixa do meio da imagem (onde fica a mira), em tamanho reduzido: mais rápido no celular.
            const esc2 = Math.min(1, 960 / w), sh = Math.round(h * 0.6), sy = Math.round(h * 0.2)
            cv.width = Math.round(w * esc2); cv.height = Math.round(sh * esc2)
            cx.drawImage(video, 0, sy, w, sh, 0, 0, cv.width, cv.height)
            try { return r.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText() } catch { return null }
          }
        }
        if (fim) return
        stream = await navigator.mediaDevices.getUserMedia(cam); if (fim) return acabar(null)
        video.srcObject = stream; await video.play().catch(() => {})
        tx.textContent = 'Aponte para o código de barras'
        const passo = async () => { if (fim) return; try { if (video.readyState >= 2) { const c = await ler(); if (c) return achou(c) } } catch {} timer = setTimeout(passo, 150) }
        passo()
      } catch (e) { falhou(e) }
    })()
  })
}
async function conferirCodigo(cod) {
  const info = $('#pbinfo'); if (!info) return
  if (!cod) { info.textContent = ''; return }
  info.textContent = 'Conferindo o código…'
  try {
    const j = await get(`produto_codigos_barras?select=produto_id&codigo=eq.${encodeURIComponent(cod)}`, false)
    const p = j[0] && E.dados.prods.find((x) => x.id === j[0].produto_id)
    info.innerHTML = j.length ? `<b style="color:#C8202F">Esse código já é do produto "${esc(p?.nome || 'outro produto')}".</b>` : '<span style="color:#17845A">Código livre ✓</span>'
  } catch { info.textContent = '' }
}

function ligarProduto(app) {
  const ab = () => { E.np = {}; abrirSheet('produto', null) }
  const b1 = $('#novoP'), b2 = $('#novoP2'); if (b1) b1.onclick = ab; if (b2) b2.onclick = ab
  const sv = $('#salvaP'); if (!sv) return
  const ler = () => ({ nome: $('#pn').value, preco: $('#pp').value, custo: $('#pc').value, cat: $('#pk').value, catNova: $('#pkt').value, un: $('#pu').value, cod: $('#pb').value, qtd: $('#pq').value, loja: $('#pl')?.value || '' })
  const calc = () => { const pr = lerR($('#pp').value), c = lerR($('#pc').value), res = $('#pres'); res.innerHTML = pr && c ? `<div><small>Ganho por ${$('#pu').value === 'KG' ? 'quilo' : 'unidade'}</small><b>${R(pr - c)}</b></div><div style="text-align:right"><small>Margem</small><b>${Math.round(((pr - c) / pr) * 100)}%</b></div>` : '<div><small>Com o preço e o custo, mostro a margem.</small></div>'; res.className = 'res' + (pr && c && pr - c < 0 ? ' neg' : '') }
  $('#pp').oninput = calc; $('#pc').oninput = calc; $('#pu').onchange = calc; calc()
  const bb = $('#bipar')
  if (bb) bb.onclick = async () => { const c = await biparCodigo(); if (c) { $('#pb').value = c; conferirCodigo(c) } }
  $('#pb').onchange = () => conferirCodigo($('#pb').value.replace(/\D/g, ''))
  $('#pk').onchange = () => { $('#pkn').style.display = $('#pk').value === '+' ? '' : 'none'; if ($('#pk').value === '+') $('#pkt').focus() }
  const semA = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  sv.onclick = async () => {
    E.np = ler()
    const nome = E.np.nome.replace(/\s+/g, ' ').trim(), preco = lerR(E.np.preco), custo = E.np.custo.trim() ? lerR(E.np.custo) : 0, cod = E.np.cod.replace(/\D/g, '')
    if (nome.length < 2) { E.shErro = 'Digite o nome do produto.'; return desenhar() }
    if (!preco) { E.shErro = 'Digite o preço de venda. Ex.: 24,90'; return desenhar() }
    if (custo === null) { E.shErro = 'Custo inválido. Ex.: 13,90'; return desenhar() }
    if (cod && (cod.length < 3 || cod.length > 14)) { E.shErro = 'Código de barras inválido.'; return desenhar() }
    const qTxt = E.np.qtd.trim().replace(',', '.'), q = qTxt ? Number(qTxt) : 0
    if (!(q >= 0 && q <= 99999) || (E.np.un !== 'KG' && !Number.isInteger(q))) { E.shErro = E.np.un === 'KG' ? 'Quantidade inválida. Ex.: 2,5' : 'Quantidade inválida: use um número inteiro.'; return desenhar() }
    const lojaEst = E.np.loja || (E.loja !== 'todas' ? E.loja : E.dados.lojas.find((l) => l.ativa)?.id)
    if (E.dados.prods.some((x) => semA(x.nome) === semA(nome))) { E.shErro = 'Já existe um produto com esse nome.'; return desenhar() }
    sv.disabled = true; sv.textContent = 'Cadastrando…'
    try {
      const t = new Date().toISOString()
      if (cod) { const j = await get(`produto_codigos_barras?select=codigo&codigo=eq.${cod}`, false); if (j.length) throw new Error('Esse código de barras já é de outro produto.') }
      let catId = E.np.cat && E.np.cat !== '+' ? E.np.cat : null
      if (E.np.cat === '+') {
        const cn = E.np.catNova.replace(/\s+/g, ' ').trim().slice(0, 40)
        if (cn.length < 2) throw new Error('Digite o nome da nova categoria.')
        const ja = (E.dados.cats || []).find((c) => semA(c.nome) === semA(cn))
        if (ja) catId = ja.id
        else { const c = { id: crypto.randomUUID(), nome: cn, ordem: 0, criado_em: t, atualizado_em: t, versao: 1 }; await alterar('categorias', c, 'POST'); E.dados.cats.push({ id: c.id, nome: c.nome }); catId = c.id }
      }
      const novo = { id: crypto.randomUUID(), nome, categoria_id: catId, unidade: E.np.un === 'KG' ? 'KG' : 'UN', preco_centavos: preco, custo_centavos: custo, fornecedor: '', ativo: true, criado_em: t, atualizado_em: t, versao: 1 }
      await alterar('produtos', novo, 'POST')
      E.dados.prods.push({ ...novo, foto: null })
      let avisoEst = '', avisoCod = ''
      if (cod) { try { await alterar('produto_codigos_barras', { codigo: cod, produto_id: novo.id, criado_em: t }, 'POST') } catch { avisoCod = ' O código de barras não foi salvo: cadastre pelo computador da loja.' } }
      if (q > 0 && lojaEst) {
        const m = { id: crypto.randomUUID(), loja_id: lojaEst, produto_id: novo.id, tipo: 'entrada', qtd_milli: Math.round(q * 1000), motivo: `Cadastro pelo app${meuNome() ? ` (${meuNome()})` : ''}`.slice(0, 120), usuario_id: null, referencia_id: null, criado_em: new Date().toISOString() }
        try { await alterar('estoque_movimentos', m, 'POST'); const k = lojaEst + '|' + novo.id; E.dados.saldo.set(k, (E.dados.saldo.get(k) || 0) + m.qtd_milli); avisoEst = ` com ${String(q).replace('.', ',')} em estoque` }
        catch { avisoEst = ', mas o estoque não foi salvo (falta ativar o passo 18 no Supabase). Dê entrada pelo computador da loja' }
      }
      E.np = {}; fecharSheet(); setTimeout(() => alert(`"${nome}" cadastrado${avisoEst}. Em até 1 minuto aparece no caixa das lojas.${avisoCod}`), 50)
    } catch (e) { E.shErro = e.message; sv.disabled = false; desenhar() }
  }
}

// ---------- Despesas ----------
function viewDespesas() {
  const d = E.dados, per = E.perD || 'mes', h = ini(new Date())
  const ini2 = per === 'semana' ? somaDias(h, -6) : per === 'ano' ? new Date(h.getFullYear(), 0, 1) : new Date(h.getFullYear(), h.getMonth(), 1)
  const de = dIsoL(ini2)
  const ls2 = d.lancs.filter((x) => noLoja(x) && x.data >= de)
  const tot = ls2.reduce((a, x) => a + x.valor_centavos, 0)
  const pc = {}; for (const x of ls2) pc[x.categoria] = (pc[x.categoria] || 0) + x.valor_centavos
  const cats = Object.entries(pc).sort((a, b) => b[1] - a[1])
  const cor = (k) => COR_CAT[Math.max(0, cats.findIndex((c) => c[0] === k)) % COR_CAT.length]
  const lim = dIsoL(somaDias(h, 7)), contas = d.contas.filter((c) => noLoja(c) && c.vencimento <= lim)
  const br = (t) => t.split('-').reverse().slice(0, 2).join('/')
  const nomePer = { semana: 'nos últimos 7 dias', mes: 'no mês', ano: 'no ano' }[per]
  return `<div class="seg2" style="margin:0 0 12px">${[['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']].map(([k, n]) => `<button class="${per === k ? 'on' : ''}" data-pd="${k}">${n}</button>`).join('')}</div>
  <div class="cart dtot"><small>Gasto ${nomePer}</small><b>${R(tot)}</b>
  ${tot ? `<div class="dbar">${cats.map(([k, v]) => `<i style="width:${(v / tot) * 100}%;background:${cor(k)}"></i>`).join('')}</div><div class="dleg">${cats.map(([k, v]) => `<span><i style="background:${cor(k)}"></i>${esc(k)} ${Math.round((v / tot) * 100)}%</span>`).join('')}</div>` : ''}</div>
  ${contas.length ? `<div class="pend"><b>${contas.length} conta(s) a pagar ${contas.some((c) => c.vencimento < dIsoL()) ? 'vencida(s) ou ' : ''}vencendo</b><br>${contas.slice(0, 4).map((c) => `${esc(c.descricao)} (${br(c.vencimento)}) ${R(c.valor_centavos)}`).join(' · ')}</div>` : ''}
  ${ls2.length ? ls2.slice(0, 80).map((x) => `<button class="dpi" data-desp="${x.id}"><span class="dic" style="background:${cor(x.categoria)}1a;color:${cor(x.categoria)}">${esc(x.categoria.slice(0, 3).toUpperCase())}</span><div class="tx"><b>${esc(x.descricao || x.categoria)}</b><span>${esc(x.categoria)} · ${x.data === dIsoL() ? 'hoje' : br(x.data)}${d.lojas.filter((l) => l.ativa).length > 1 ? ' · ' + esc(nomeL(x.loja_id)) : ''}</span></div><b>${R(x.valor_centavos)}</b></button>`).join('') : `<div class="cart vazio">Nenhuma despesa ${nomePer}.</div>`}
  <button class="fab" id="novaD">+ Nova despesa</button>`
}
function sheetDespesa(id) {
  const d = E.dados, x = id ? d.lancs.find((l) => l.id === id) : null, lojas = d.lojas.filter((l) => l.ativa)
  if (x) return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><h3>${esc(x.descricao || x.categoria)}</h3><p class="peq">${esc(x.categoria)} · ${x.data.split('-').reverse().join('/')} · ${esc(nomeL(x.loja_id))}</p><p class="vbig">${R(x.valor_centavos)}</p>
    ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}<button class="btn s" id="excD" style="color:#C8202F">Excluir esta despesa</button></div>`
  const lj = E.loja !== 'todas' ? E.loja : lojas[0]?.id
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><h3>Nova despesa</h3>
  <label class="fl">Valor<input id="dv" inputmode="decimal" placeholder="0,00" autofocus></label>
  <label class="fl">Tipo<select id="dc">${CATS_DESP.map((c) => `<option>${c}</option>`).join('')}</select></label>
  <label class="fl">Descrição<input id="dd" maxlength="80" placeholder="Ex.: Conta de luz de dezembro"></label>
  <div class="g2"><label class="fl">Data<input id="dt" type="date" value="${dIsoL()}"></label>${lojas.length > 1 ? `<label class="fl">Loja<select id="dl">${lojas.map((l) => `<option value="${l.id}" ${l.id === lj ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select></label>` : ''}</div>
  ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}
  <button class="btn ent" id="salvaD">Lançar despesa</button><p class="peq" style="text-align:center;margin-top:8px">Aparece também no Fluxo de caixa do computador da loja.</p></div>`
}


// ---------- Assistente (IA) ----------
const SUGESTOES = ['Cadastra o 2L Napolitano a R$ 24,90, custo R$ 14,50', 'Quanto vendemos hoje?', 'Quais os 5 sabores que mais venderam este mês?', 'Quais produtos estão com estoque baixo?', 'Qual produto tem a menor margem?', 'Tem validade vencendo?', 'Me dá uma ideia de promoção para esta semana']
function mdLeve(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n').map((l) => /^\s*[-•]\s+/.test(l) ? `<span class="li">• ${l.replace(/^\s*[-•]\s+/, '')}</span>` : l).join('<br>').replace(/<\/span><br>/g, '</span>')
}
function viewIA() {
  const st = E.ia
  const msgs = st.msgs.map((m, k) => m.role === 'user' ? `<div class="bl eu">${esc(m.content)}</div>`
    : `<div class="bl ela">${mdLeve(m.content)}${(m.acoes || []).map((a) => `<div class="acao ${a.estado || ''}"><div class="ar">${ic('ia')}<span>${esc(a.resumo)}</span></div>${a.estado === 'feito' ? '<div class="aok">✓ Feito</div>' : a.estado === 'descartado' ? '<div class="aok cz">Descartado</div>' : a.estado === 'fazendo' ? '<div class="aok cz">Salvando…</div>' : `${a.erro ? `<div class="erro">${esc(a.erro)}</div>` : ''}<div class="ab"><button class="btn s" data-iadesc="${k}:${esc(a.id)}">Descartar</button><button class="btn ent" data-iaok="${k}:${esc(a.id)}">Confirmar</button></div>`}</div>`).join('')}</div>`).join('')
  const vazio = !st.msgs.length ? `<div class="iaw"><div class="iab">${ic('ia')}</div><h3>Pergunte qualquer coisa da sorveteria</h3><p class="peq">Vendas, sabores, estoque, validade, margem, despesas, ideias de promoção… Para mudar algo, ela mostra antes e você confirma.</p><div class="sug">${SUGESTOES.map((x) => `<button class="chip" data-sug="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>` : ''
  return `<div class="iach">${vazio}${msgs}${st.ocupado ? '<div class="bl ela dig"><i></i><i></i><i></i></div>' : ''}${st.erro ? `<div class="erro">${esc(st.erro)}</div>` : ''}</div>
  <div class="iain"><textarea id="iaq" rows="1" maxlength="1500" placeholder="Escreva sua pergunta…">${esc(st.rascunho || '')}</textarea><button id="iaenv" class="iasend" aria-label="Enviar" ${st.ocupado ? 'disabled' : ''}>${ic('send')}</button></div>
  ${st.msgs.length ? '<button class="lk" id="ialimpa" style="display:block;margin:6px auto 0">Nova conversa</button>' : ''}`
}
async function perguntarIA(texto) {
  const st = E.ia
  texto = String(texto || '').trim().slice(0, 1500)
  if (!texto || st.ocupado) return
  st.msgs.push({ role: 'user', content: texto }); st.rascunho = ''; st.ocupado = true; st.erro = ''; desenhar(); rolarIA()
  const corpo = { mensagens: st.msgs.map((m) => ({ role: m.role, content: m.content })), quem: meuNome() }
  const f = () => fetch(`${URL_BASE}/functions/v1/ia`, { method: 'POST', headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  try {
    let r = await f()
    if (r.status === 401) { await renovar(); r = await f() }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.erro || (r.status === 404 ? 'A IA ainda não foi ligada na nuvem. Fale com a LenCode.' : 'A IA não respondeu. Tente de novo.'))
    st.msgs.push({ role: 'assistant', content: String(j.resposta || ''), acoes: Array.isArray(j.acoes) ? j.acoes : [] })
  } catch (e) { st.erro = e.message === 'Failed to fetch' ? 'Sem internet agora. Tente de novo.' : e.message; st.msgs.pop(); st.rascunho = texto }
  st.ocupado = false; desenhar(); rolarIA()
}
const rolarIA = () => setTimeout(() => scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 30)
async function executarAcaoIA(a) {
  const d = E.dados, t = new Date().toISOString(), quem = meuNome()
  if (a.tipo === 'lancamento') {
    if (!d.lojas.some((l) => l.id === a.loja_id)) throw new Error('Loja não encontrada.')
    const adm = d.usuarios.find((u) => u.perfil_id === 'admin' && u.ativo) || d.usuarios.find((u) => u.perfil_id === 'admin')
    if (!adm) throw new Error('Cadastre o administrador no programa da loja primeiro.')
    const v = Math.round(Number(a.valor_centavos))
    if (!(v > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(a.data)) throw new Error('Dados inválidos.')
    const l = { id: crypto.randomUUID(), loja_id: a.loja_id, tipo: a.lancamento_tipo === 'receita' ? 'receita' : 'despesa', categoria: String(a.categoria || 'Outros').slice(0, 40), descricao: `${a.descricao || a.categoria} · pela IA${quem ? ` (${quem})` : ''}`.slice(0, 120), valor_centavos: v, data: a.data, usuario_id: adm.id, criado_em: t, atualizado_em: t, versao: 1 }
    await alterar('lancamentos', l, 'POST')
    if (l.tipo === 'despesa') d.lancs.unshift(l)
    return
  }
  if (a.tipo === 'produto') {
    const nome = String(a.nome || '').trim().slice(0, 80), preco = Math.round(Number(a.preco_centavos)), custo = Math.max(0, Math.round(Number(a.custo_centavos) || 0))
    if (nome.length < 2 || !(preco > 0)) throw new Error('Dados do produto inválidos.')
    if (d.prods.some((x) => x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um produto com esse nome.')
    const novo = { id: crypto.randomUUID(), nome, categoria_id: d.cats.some((c) => c.id === a.categoria_id) ? a.categoria_id : null, unidade: a.unidade === 'KG' ? 'KG' : 'UN', preco_centavos: preco, custo_centavos: custo, fornecedor: '', ativo: true, criado_em: t, atualizado_em: t, versao: 1 }
    await alterar('produtos', novo, 'POST')
    const cod = String(a.codigo || '').replace(/\D/g, '')
    if (cod) { try { await alterar('produto_codigos_barras', { codigo: cod, produto_id: novo.id, criado_em: t }, 'POST') } catch { throw new Error('Produto cadastrado, mas o código de barras já existe em outro produto.') } }
    d.prods.push({ ...novo, foto: null })
    return
  }
  const p = d.prods.find((x) => x.id === a.produto_id)
  if (!p) throw new Error('Produto não encontrado. Atualize o app.')
  const campo = a.tipo === 'preco' ? 'preco_centavos' : 'custo_centavos'
  const v = Math.round(Number(a[campo]))
  if (!(v >= 0) || (a.tipo === 'preco' && !(v > 0))) throw new Error('Valor inválido.')
  const nv = (p.versao || 1) + 1
  await alterar(`produtos?id=eq.${p.id}`, { [campo]: v, versao: nv, atualizado_em: t })
  p[campo] = v; p.versao = nv
}
function ligarIA(app) {
  const q = $('#iaq')
  if (!q) return
  const env = () => perguntarIA(q.value)
  q.oninput = () => { E.ia.rascunho = q.value; q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 120) + 'px' }
  q.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); env() } }
  $('#iaenv').onclick = env
  const lp = $('#ialimpa'); if (lp) lp.onclick = () => { E.ia = { msgs: [] }; desenhar() }
  app.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => perguntarIA(b.dataset.sug)))
  const achar = (v) => { const [k, id] = v.split(':'); return E.ia.msgs[Number(k)]?.acoes?.find((a) => a.id === id) }
  app.querySelectorAll('[data-iadesc]').forEach((b) => (b.onclick = () => { const a = achar(b.dataset.iadesc); if (a) { a.estado = 'descartado'; desenhar() } }))
  app.querySelectorAll('[data-iaok]').forEach((b) => (b.onclick = async () => {
    const a = achar(b.dataset.iaok); if (!a || a.estado) return
    a.estado = 'fazendo'; a.erro = ''; desenhar()
    try { await executarAcaoIA(a); a.estado = 'feito' } catch (e) { a.estado = ''; a.erro = e.message }
    desenhar()
  }))
}


// ---------- Estoque (saldo de cada produto, por loja) ----------
function viewEstoque() {
  const d = E.dados, lojas = E.loja === 'todas' ? d.lojas : d.lojas.filter((l) => l.id === E.loja)
  const minimo = (pid, lid) => d.pLoja.find((x) => x.produto_id === pid && x.loja_id === lid)?.estoque_minimo_milli || 0
  const qt = (m, u) => u === 'KG' ? (m / 1000).toFixed(3).replace('.', ',') + ' kg' : String(Math.round(m / 1000))
  const sem = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  let valor = 0, acabando = 0, zerados = 0
  const linhas = d.prods.filter((p) => p.ativo && p.nome !== 'Item avulso').map((p) => {
    const porLoja = lojas.map((l) => ({ l, s: d.saldo.get(l.id + '|' + p.id) || 0, min: minimo(p.id, l.id) }))
    const tot = porLoja.reduce((t, x) => t + x.s, 0)
    const baixo = porLoja.some((x) => x.s <= 0 || (x.min ? x.s <= x.min : x.s <= 3000))
    if (tot > 0) valor += Math.round((custoDe(p) || 0) * tot / 1000)
    if (porLoja.some((x) => x.s <= 0)) zerados++; else if (baixo) acabando++
    return { p, porLoja, tot, baixo, zero: porLoja.some((x) => x.s <= 0) }
  }).sort((a, b) => (b.zero - a.zero) || (b.baixo - a.baixo) || a.p.nome.localeCompare(b.p.nome))
  const f = E.filtroEst || 'todos'
  const vis = linhas.filter((x) => f === 'todos' || (f === 'baixo' ? x.baixo && !x.zero : x.zero))
  const row = (x) => `<button class="mgi est" data-est="${x.p.id}" data-n="${esc(sem(x.p.nome))}">${fotoHtml(x.p.nome, 'ft')}<div class="tx"><b>${esc(x.p.nome)}</b><span>${lojas.length > 1 ? x.porLoja.map((y) => `${esc(y.l.nome.split('·')[0].split('*')[0].trim().replace(/^loja\s+/i, ''))}: <i class="q ${y.s <= 0 ? 'zr' : ''}">${qt(y.s, x.p.unidade)}</i>`).join(' · ') : (x.porLoja[0]?.min ? `Mínimo ${qt(x.porLoja[0].min, x.p.unidade)}` : (custoDe(x.p) ? `Paga ${R(custoDe(x.p))} cada` : ''))}</span></div><div class="mg"><b class="${x.zero ? 'zr' : x.baixo ? 'ac' : ''}">${qt(x.tot, x.p.unidade)}</b><small>${x.zero ? (x.tot > 0 ? 'zerou em ' + esc(x.porLoja.filter((y) => y.s <= 0).map((y) => y.l.nome.replace(/^loja\s+/i, '')).join(', ')) : 'zerado') : x.baixo ? 'acabando' : 'em estoque'}</small></div></button>`
  return `<button class="btn ent" id="novoP" style="margin:0 0 12px">+ Cadastrar produto</button><div class="mgbox"><div><small>Valor em estoque</small><b>${R(valor)}</b></div><div><small>Acabando</small><b class="ac">${acabando}</b></div><div><small>Zerados</small><b class="zr">${zerados}</b></div></div>
  <p class="nota">Toque no produto para corrigir o estoque de cada loja. Atualiza sozinho com o que as lojas vendem e dão entrada${d.em ? ` · ${hhmm(d.em)}` : ''}.</p>
  <div class="segE">${[['todos', 'Todos'], ['baixo', 'Acabando'], ['zero', 'Zerados']].map(([k, t]) => `<button data-fe="${k}" class="${f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <input class="busca" id="buscaE" placeholder="Buscar produto…">
  <div id="lest">${vis.map(row).join('') || '<div class="cart vazio">Nenhum produto aqui.</div>'}</div>`
}
// Corrigir o estoque de um produto já cadastrado, loja por loja. O dono digita quanto TEM agora;
// o app grava só a diferença como "ajuste" e o caixa daquela loja recebe pela nuvem.
const qtdTxt = (m, u) => (u === 'KG' ? String(Math.round(m) / 1000).replace('.', ',') : String(Math.round(m / 1000)))
function sheetEstoque(id) {
  const d = E.dados, p = d.prods.find((x) => x.id === id); if (!p) return ''
  const lojas = d.lojas.filter((l) => l.ativa), kg = p.unidade === 'KG', v = E.ajEst || {}
  const linha = (l) => {
    const atual = d.saldo.get(l.id + '|' + p.id) || 0, val = v[l.id] ?? qtdTxt(Math.max(0, atual), p.unidade)
    return `<div class="ajl"><div class="ajn"><b>${esc(l.nome)}</b><small>Agora: <b class="${atual <= 0 ? 'zr' : ''}">${qtdTxt(atual, p.unidade)}${kg ? ' kg' : ''}</b></small></div>
    <div class="ajq"><button type="button" data-aj="${l.id}" data-d="-1" aria-label="Menos">−</button><input data-ajv="${l.id}" data-atual="${atual}" inputmode="decimal" value="${esc(val)}" aria-label="Estoque em ${esc(l.nome)}"><button type="button" data-aj="${l.id}" data-d="1" aria-label="Mais">+</button></div>
    <div class="ajd" id="ajd-${l.id}"></div></div>`
  }
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><div class="shp">${fotoHtml(p.nome, 'ft')}<div><b>${esc(p.nome)}</b><small>Estoque por loja${kg ? ' (em quilos)' : ''}</small></div></div>
  <p class="peq" style="margin:2px 0 10px">Digite <b>quanto tem agora</b> em cada loja. O app ajusta a diferença sozinho.</p>
  ${lojas.map(linha).join('')}
  ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}
  <button class="btn ent" id="salvaE">Salvar estoque</button>
  <p class="peq" style="text-align:center;margin-top:8px">Em até 1 minuto o caixa de cada loja recebe o estoque novo.</p></div>`
}
function ligarAjusteEstoque() {
  const sv = $('#salvaE'); if (!sv) return
  const p = E.dados.prods.find((x) => x.id === E.sheet.id), kg = p.unidade === 'KG'
  const ler = (t) => { const x = String(t).trim().replace(/\./g, '').replace(',', '.'); if (x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : NaN }
  const mostra = (inp) => {
    const n = ler(inp.value), atual = Number(inp.dataset.atual) / 1000, el = $('#ajd-' + inp.dataset.ajv)
    E.ajEst = { ...(E.ajEst || {}), [inp.dataset.ajv]: inp.value }
    if (n === null || Number.isNaN(n)) { el.textContent = ''; return }
    const dif = Math.round((n - Math.max(0, atual)) * 1000) / 1000
    el.innerHTML = dif ? `<span class="${dif > 0 ? 'mais' : 'menos'}">${dif > 0 ? '+' : '−'}${String(Math.abs(dif)).replace('.', ',')} ${kg ? 'kg' : dif === 1 || dif === -1 ? 'unidade' : 'unidades'}</span>` : '<span>sem mudança</span>'
  }
  document.querySelectorAll('[data-ajv]').forEach((i) => { i.oninput = () => mostra(i); mostra(i) })
  document.querySelectorAll('[data-aj]').forEach((b) => (b.onclick = () => {
    const i = document.querySelector(`[data-ajv="${b.dataset.aj}"]`), n = ler(i.value) || 0
    i.value = String(Math.max(0, Math.round((n + Number(b.dataset.d)) * 1000) / 1000)).replace('.', ','); mostra(i)
  }))
  sv.onclick = async () => {
    const mudar = []
    for (const i of document.querySelectorAll('[data-ajv]')) {
      const n = ler(i.value); if (n === null) continue
      if (Number.isNaN(n) || n < 0 || n > 99999 || (!kg && !Number.isInteger(n))) { E.shErro = kg ? 'Quantidade inválida. Ex.: 2,5' : 'Quantidade inválida: use um número inteiro.'; return desenhar() }
      mudar.push({ loja: i.dataset.ajv, novo: Math.round(n * 1000) })
    }
    sv.disabled = true; sv.textContent = 'Salvando…'
    try {
      const feito = []
      for (const m of mudar) {
        // Confere o saldo na nuvem na hora de salvar (as lojas podem ter vendido enquanto a tela estava aberta).
        const mv = await get(`estoque_movimentos?select=qtd_milli&loja_id=eq.${m.loja}&produto_id=eq.${p.id}`)
        const atual = mv.reduce((t, x) => t + x.qtd_milli, 0), dif = m.novo - atual
        if (!dif) continue
        const k = m.loja + '|' + p.id
        const mov = { id: crypto.randomUUID(), loja_id: m.loja, produto_id: p.id, tipo: 'ajuste', qtd_milli: dif, motivo: `Ajuste pelo app${meuNome() ? ` (${meuNome()})` : ''}`.slice(0, 120), usuario_id: null, referencia_id: null, criado_em: new Date().toISOString() }
        await alterar('estoque_movimentos', mov, 'POST')
        E.dados.saldo.set(k, m.novo); E.dados.estMov.push(mov)
        feito.push(`${nomeL(m.loja)}: ${qtdTxt(m.novo, p.unidade)}`)
      }
      E.ajEst = null; fecharSheet()
      setTimeout(() => alert(feito.length ? `Estoque de "${p.nome}" salvo.\n${feito.join('\n')}` : 'Nada mudou no estoque.'), 50)
    } catch (e) {
      E.shErro = /42501|row-level|permission/i.test(String(e.message)) ? 'Falta ativar o passo 20 no Supabase para corrigir estoque pelo app.' : e.message
      sv.disabled = false; desenhar()
    }
  }
}
function ligarEstoque(app) {
  app.querySelectorAll('[data-est]').forEach((b) => (b.onclick = () => { E.ajEst = null; abrirSheet('estoque', b.dataset.est) }))
  ligarAjusteEstoque()
  app.querySelectorAll('[data-fe]').forEach((b) => (b.onclick = () => { E.filtroEst = b.dataset.fe; desenhar() }))
  const q = $('#buscaE'); if (!q) return
  q.oninput = () => { const t = q.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); app.querySelectorAll('#lest .est').forEach((r) => { r.style.display = !t || r.dataset.n.includes(t) ? '' : 'none' }) }
}

// ---------- Produtos esgotados (avisos das funcionárias) ----------
// Separado do estoque ao vivo. Daqui o dono zera o estoque só dos produtos avisados e exporta a lista em PDF para o pedido.
const esgSt = () => E.dados?.esgStatus || ls.get('esgStatus', {})
const esgOcultos = () => { const o = {}; for (const [k, v] of Object.entries(esgSt())) if (v.oculto_ate) o[k] = v.oculto_ate; return o }
function listaEsgotados() {
  const d = E.dados; if (!d) return []
  const ocultos = esgOcultos(), grupos = new Map()
  for (const a of d.audit) {
    if (a.acao !== 'PRODUTO_ACABOU' || !noLoja(a) || new Date(a.data).getTime() < Date.now() - 15 * 864e5) continue
    const det = String(a.detalhe || ''), i = det.indexOf(' — '), nome = i >= 0 ? det.slice(0, i) : det
    const p = d.prods.find((x) => x.nome === nome)
    const k = a.loja_id + '|' + (p?.id || nome)
    const g = grupos.get(k)
    if (!g) grupos.set(k, { k, p, nome, loja: a.loja_id, ultimo: a.data, quem: [nomeU(a.usuario_id)], n: 1 })
    else { g.n++; if (a.data > g.ultimo) g.ultimo = a.data; const q = nomeU(a.usuario_id); if (!g.quem.includes(q)) g.quem.push(q) }
  }
  const ordem = new Map(d.lojas.map((l, n) => [l.id, n]))
  return [...grupos.values()].filter((g) => !(ocultos[g.k] && ocultos[g.k] >= g.ultimo)).sort((a, b) => ((ordem.get(a.loja) ?? 99) - (ordem.get(b.loja) ?? 99)) || (b.ultimo > a.ultimo ? 1 : -1))
}
const esgQtd = () => { const o = {}; for (const [k, v] of Object.entries(esgSt())) if (v.qtd) o[k] = { n: Number(v.qtd), u: v.unidade || 'cx' }; return o }
const curtoL = (id) => nomeL(id).replace(/^loja\s+/i, '')
const txQtd = (q) => (q && q.n ? `${String(q.n).replace('.', ',')} ${q.u === 'un' ? (q.n == 1 ? 'unidade' : 'unidades') : q.n == 1 ? 'caixa' : 'caixas'}` : '')
function porLojaEsg(l) { const out = []; for (const x of l) { let g = out.find((y) => y.loja === x.loja); if (!g) out.push((g = { loja: x.loja, itens: [] })); g.itens.push(x) } return out }
function viewEsgotados() {
  const l = listaEsgotados(), qs = esgQtd()
  if (!l.length) return '<div class="cart vazio">Nenhum produto esgotado avisado nos últimos 15 dias. 🎉</div>'
  const grupos = porLojaEsg(l)
  return `<p class="nota" style="margin-top:0">Toque no produto para anotar quanto vão pedir (opcional). O estoque já foi zerado quando a funcionária avisou.</p>
  ${grupos.map((g) => `<div class="esgL"><div class="esgH"><h2>${esc(nomeL(g.loja))}</h2><span>${g.itens.length} ${g.itens.length === 1 ? 'produto' : 'produtos'}</span></div>
  ${g.itens.map((x) => { const q = qs[x.k]; return `<button class="esgC" data-qt="${esc(x.k)}"><div class="tx"><b>${esc(x.nome)}</b><span>Avisado por <strong>${esc(x.quem.join(', '))}</strong> · ${quando(new Date(x.ultimo).getTime())}${x.n > 1 ? ` · ${x.n} avisos` : ''}</span></div><div class="ped ${q?.n ? 'on' : ''}">${q?.n ? `<small>Pedir</small><b>${txQtd(q)}</b>` : '<small>Qtd.</small><b>+</b>'}</div></button>` }).join('')}
  <button class="btn ent esgPdf" data-pdf="${esc(g.loja)}">${ic('pdf')} Salvar lista de ${esc(curtoL(g.loja))}</button>
  <button class="lk esgLimpa" data-limpa="${esc(g.loja)}">Excluir todos os avisos de ${esc(curtoL(g.loja))}</button></div>`).join('')}
  <p class="nota" style="text-align:center">Para excluir um aviso (ex.: teste), toque no produto e use "Excluir aviso".</p>`
}
function sheetQtdEsg() {
  const x = listaEsgotados().find((y) => y.k === E.sheet.id); if (!x) return ''
  const q = esgQtd()[x.k] || { n: '', u: 'cx' }
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div>
  <p class="peq" style="margin:0">${esc(nomeL(x.loja))}</p><h3 style="font-size:24px;margin:2px 0 4px">${esc(x.nome)}</h3>
  <p class="peq">Avisado por <b>${esc(x.quem.join(', '))}</b> · ${quando(new Date(x.ultimo).getTime())}</p>
  <label class="fl" style="margin-top:14px">Quantidade a pedir <span style="font-weight:400;color:#8A90A6">(opcional)</span></label>
  <div class="qtdl"><button type="button" class="qb" id="qm">−</button><input id="qn" inputmode="decimal" placeholder="0" value="${esc(String(q.n || ''))}"><button type="button" class="qb" id="qp">+</button></div>
  <div class="segE" style="margin-top:10px"><button data-qu="cx" class="${q.u !== 'un' ? 'on' : ''}">Caixas</button><button data-qu="un" class="${q.u === 'un' ? 'on' : ''}">Unidades</button></div>
  <button class="btn ent" id="qok" style="margin-top:14px">Salvar</button>
  <button class="lk" id="qtira" style="display:block;margin:14px auto 0;color:#C8202F">Excluir aviso (teste ou já resolvido)</button></div>`
}
let _pdf = null
function carregarPdf() { if (window.jspdf) return Promise.resolve(window.jspdf); if (_pdf) return _pdf; _pdf = new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = 'vendor/jspdf.min.js'; sc.onload = () => ok(window.jspdf); sc.onerror = () => { _pdf = null; erro(new Error('Sem internet para gerar o PDF.')) }; document.head.appendChild(sc) }); return _pdf }
async function exportarEsgotadosPdf(lojaId) {
  const itens = listaEsgotados().filter((x) => x.loja === lojaId), qs = esgQtd()
  if (!itens.length) throw new Error('não há produtos na lista desta loja.')
  const { jsPDF } = await carregarPdf()
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210, M = 16, AZ = [30, 42, 110], VM = [200, 32, 47]
  let logo = null
  try { const b = await fetch('icones/logo.png').then((r) => r.blob()); logo = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b) }) } catch {}
  const hoje = new Date(), loja = nomeL(lojaId)
  const topo = (primeira) => {
    doc.setFillColor(...AZ); doc.rect(0, 0, W, primeira ? 46 : 22, 'F')
    doc.setFillColor(...VM); doc.rect(0, primeira ? 46 : 22, W, 1.6, 'F')
    if (primeira) {
      doc.setFillColor(255, 255, 255); doc.roundedRect(M, 8, 31, 31, 5, 5, 'F')
      if (logo) doc.addImage(logo, 'PNG', M + 2.5, 10.5, 26, 26)
      doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(21); doc.text('Pedido de reposição', M + 39, 20)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(12.5); doc.text(`Sorvetes Saint Luiger · ${loja}`, M + 39, 28)
      doc.setFontSize(10); doc.setTextColor(200, 206, 235)
      const dt = hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
      doc.text(`${dt[0].toUpperCase() + dt.slice(1)} · ${hoje.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`, M + 39, 35)
    } else { doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(`Pedido de reposição · ${loja} (continuação)`, M, 14) }
  }
  const cols = [['#', 12], ['Produto', 108], ['Avisado', 26], ['Qtd. a pedir', 32]]
  let y
  const cab = () => { doc.setFillColor(238, 241, 250); doc.rect(M, y, W - 2 * M, 9, 'F'); doc.setTextColor(...AZ); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); let x = M + 3; for (const [t, w] of cols) { doc.text(t.toUpperCase(), x, y + 6); x += w } y += 9 }
  topo(true); y = 58
  doc.setTextColor(60); doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5)
  const comQ = itens.filter((x) => qs[x.k]?.n).length
  doc.text(`${itens.length} ${itens.length === 1 ? 'produto esgotado' : 'produtos esgotados'}${comQ ? ` · ${comQ} com quantidade definida` : ''}`, M, y); y += 5
  cab()
  itens.forEach((it, i) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5)
    const linhas = doc.splitTextToSize(it.nome, 104)
    const h = Math.max(13, linhas.length * 5 + 8)
    if (y + h > 270) { doc.addPage(); topo(false); y = 32; cab(); doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5) }
    if (i % 2) { doc.setFillColor(248, 249, 252); doc.rect(M, y, W - 2 * M, h, 'F') }
    const meio = y + h / 2 + 1.6 - (linhas.length - 1) * 2.5
    doc.setTextColor(160); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(String(i + 1).padStart(2, '0'), M + 3, y + h / 2 + 1.6)
    doc.setTextColor(15, 21, 51); doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.text(linhas, M + 15, meio)
    doc.setTextColor(110); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text(new Date(it.ultimo).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), M + 123, y + h / 2 + 1.6)
    const bx = M + 148, bw = 30, q = qs[it.k]
    doc.setDrawColor(...(q?.n ? AZ : [190, 194, 208])); doc.setLineWidth(q?.n ? 0.5 : 0.3); doc.roundedRect(bx, y + 2.2, bw, h - 4.4, 1.5, 1.5, 'S')
    if (q?.n) { doc.setTextColor(...AZ); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text(txQtd(q), bx + bw / 2, y + h / 2 + 1.6, { align: 'center' }) }
    y += h; doc.setDrawColor(230); doc.setLineWidth(0.2); doc.line(M, y, W - M, y)
  })
  if (y > 245) { doc.addPage(); topo(false); y = 32 }
  y += 18; doc.setDrawColor(170); doc.setLineWidth(0.3)
  doc.line(M, y, M + 72, y); doc.line(W - M - 72, y, W - M, y)
  doc.setFontSize(9); doc.setTextColor(120); doc.setFont('helvetica', 'normal'); doc.text('Responsável pelo pedido', M, y + 5); doc.text('Fornecedor / recebido por', W - M - 72, y + 5)
  const pags = doc.getNumberOfPages()
  for (let n = 1; n <= pags; n++) { doc.setPage(n); doc.setFontSize(8.5); doc.setTextColor(150); doc.text(`Saint Luiger · ${loja} · página ${n} de ${pags}`, W / 2, 289, { align: 'center' }) }
  const nome = `Pedido ${curtoL(lojaId)} ${hoje.toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`
  const blob = doc.output('blob'), arq = new File([blob], nome, { type: 'application/pdf' })
  if (navigator.canShare && navigator.canShare({ files: [arq] })) { try { await navigator.share({ files: [arq], title: `Pedido ${loja}` }); return } catch (e) { if (e?.name === 'AbortError') return } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 4000)
}
// Situação de cada aviso (quantidade a pedir, excluído) fica na nuvem para os donos verem igual; sem o passo 19, fica só neste celular.
async function salvarStatusEsg(chave, dados) {
  const st = E.dados.esgStatus || (E.dados.esgStatus = {})
  st[chave] = { ...(st[chave] || {}), ...dados }
  ls.set('esgStatus', st)
  const { chave: _c, ...resto } = st[chave]
  try { await alterar('esgotados_status?on_conflict=chave', { chave, oculto_ate: resto.oculto_ate ?? null, qtd: resto.qtd ?? null, unidade: resto.unidade ?? null, atualizado_em: new Date().toISOString() }, 'POST', 'resolution=merge-duplicates,') } catch {}
}
function ligarEsgotados(app) {
  app.querySelectorAll('[data-pdf]').forEach((b) => (b.onclick = async () => { const t = b.innerHTML; b.disabled = true; b.textContent = 'Gerando PDF…'; try { await exportarEsgotadosPdf(b.dataset.pdf) } catch (e) { alert('Não consegui gerar o PDF: ' + e.message) } b.disabled = false; b.innerHTML = t }))
  app.querySelectorAll('[data-qt]').forEach((b) => (b.onclick = () => abrirSheet('qtdEsg', b.dataset.qt)))
  app.querySelectorAll('[data-limpa]').forEach((b) => (b.onclick = async () => {
    const itens = listaEsgotados().filter((x) => x.loja === b.dataset.limpa)
    if (!confirm(`Excluir os ${itens.length} avisos de ${nomeL(b.dataset.limpa)}?\n\nUse para apagar testes ou quando o pedido já foi feito.`)) return
    for (const x of itens) await salvarStatusEsg(x.k, { oculto_ate: x.ultimo, qtd: null, unidade: null })
    desenhar()
  }))
  const ok = $('#qok'); if (!ok) return
  let u = esgQtd()[E.sheet.id]?.u || 'cx'
  app.querySelectorAll('[data-qu]').forEach((b) => (b.onclick = () => { u = b.dataset.qu; app.querySelectorAll('[data-qu]').forEach((c) => c.classList.toggle('on', c === b)) }))
  const inp = $('#qn'), val = () => Number(String(inp.value).replace(',', '.')) || 0
  $('#qm').onclick = () => { inp.value = String(Math.max(0, val() - 1)).replace('.', ',') }
  $('#qp').onclick = () => { inp.value = String(val() + 1).replace('.', ',') }
  ok.onclick = async () => { const n = val(); ok.disabled = true; await salvarStatusEsg(E.sheet.id, n > 0 ? { qtd: Math.round(n * 100) / 100, unidade: u } : { qtd: null, unidade: null }); fecharSheet() }
  $('#qtira').onclick = async () => { const x = listaEsgotados().find((y) => y.k === E.sheet.id); if (x) await salvarStatusEsg(x.k, { oculto_ate: x.ultimo, qtd: null, unidade: null }); fecharSheet() }
}

// ---------- Mais ----------
function viewMais() {
  // Menu em blocos grandes, separado por assunto, para achar tudo fácil.
  const t = (k, i, cor, tit, sub, extra = '') => `<button class="tile" ${k.startsWith('#') ? `id="${k.slice(1)}"` : `data-a="${k}"`}><span class="ti ${cor}">${ic(i)}</span><b>${tit}${extra}</b><small>${sub}</small></button>`
  const nEsg = listaEsgotados().length
  return `<div class="sec"><h2>Produtos</h2></div><div class="tiles">
    ${t('esgotados', 'bell', 'vm', 'Esgotados', 'Avisos das lojas e pedido', nEsg ? ` <i class="bdg">${nEsg}</i>` : '')}
    ${t('estoque', 'box', 'az', 'Estoque', 'Quanto tem em cada loja')}
    ${t('#novoP2', 'plus', 'vd', 'Cadastrar produto', 'Com bipe do código')}
    ${t('margem', 'tag', 'lj', 'Preços e margem', 'Custo, preço e lucro')}
  </div>
  <div class="sec"><h2>Dinheiro e lojas</h2></div><div class="tiles">
    ${t('despesas', 'cash', 'vm', 'Despesas', 'Contas do mês')}
    ${t('lojas', 'store', 'az', 'Lojas e metas', 'Resultado de cada loja')}
    ${t('equipe', 'users', 'vd', 'Equipe', 'Vendas por funcionária')}
    ${t('ia', 'ia', 'lj', 'Assistente IA', 'Pergunte qualquer coisa')}
  </div>
  <div class="sec"><h2>Configurações</h2></div><div class="tiles">
    ${t('ajustes', 'cog', 'az', 'Ajustes e avisos', 'Notificações, seu nome, sair')}
    ${t('#conv', 'users', 'vd', 'Convidar dono(a)', 'Dar acesso ao app')}
  </div>
  <p class="peq" style="text-align:center;margin:10px 0 4px">Conectado como <b>${esc(meuNome() || sess?.email || '')}</b></p>
  <div class="sec"><h2>Suporte técnico</h2></div>
  <div class="cart" style="padding:14px;display:flex;gap:12px;align-items:center"><img src="icones/lencode.png" alt="" style="width:40px;height:40px;border-radius:10px"><div><b style="font-size:14px">Suporte LenCode</b><p class="peq" style="margin-top:2px">A LenCode, que desenvolveu o sistema, acompanha se os computadores das lojas estão funcionando e enviando dados (versão, conexão e erros). Ela <b>não vê valores de venda</b> por esse acesso.</p></div></div>`
}
function sheetConvite() {
  if (E.convite) return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><h3>Convite pronto</h3>
    <p class="peq">Passe este código para <b>${esc(E.convite.nome)}</b>. Vale por 48 horas e só pode ser usado uma vez.</p>
    <div class="cod">${E.convite.codigo.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>
    <p class="peq">Ela abre o app, toca em <b>“Tenho um convite”</b>, digita o e-mail <b>${esc(E.convite.email)}</b>, este código e cria a senha.</p>
    <button class="btn ent" id="copia">Copiar mensagem para enviar</button></div>`
  return `<div class="ov" data-fecha="1"></div><div class="sheet"><div class="gr"></div><h3>Convidar dono(a)</h3><p class="peq">A pessoa terá acesso a tudo do app, igual a você.</p>
  <label class="fl">Nome<input id="cn" maxlength="60" placeholder="Ex.: Lúcia" autofocus></label>
  <label class="fl">E-mail dela<input id="ce" type="email" placeholder="email@exemplo.com"></label>
  ${E.shErro ? `<div class="erro">${esc(E.shErro)}</div>` : ''}<button class="btn ent" id="gerar">Gerar código do convite</button></div>`
}
function viewConviteLogin(msg = '') {
  return `<div class="login"><div class="lgc"><img src="icones/logo.png" alt="Saint Luiger"></div><h1 class="slogan">CRIAR MEU ACESSO</h1>
  <p class="peq" style="color:#cfd6ff;margin:10px 0 18px">Digite o e-mail convidado, o código de 6 números que o dono te passou e crie a sua senha.</p>
  ${msg ? `<div class="erro">${esc(msg)}</div>` : ''}
  <label class="cp">✉<input id="ae" type="email" placeholder="Seu e-mail" autocomplete="username"></label>
  <label class="cp">#<input id="ac" inputmode="numeric" maxlength="7" placeholder="Código do convite"></label>
  <label class="cp">🔒<input id="as" type="password" placeholder="Crie uma senha (mín. 8)" autocomplete="new-password"></label>
  <label class="cp">🔒<input id="as2" type="password" placeholder="Repita a senha" autocomplete="new-password"></label>
  <button class="btn ent" id="aceitar">Criar acesso e entrar</button>
  <button class="lk2" id="voltaL">‹ Já tenho acesso</button></div>`
}
function viewLogin(msg = '') {
  return `<div class="login"><div class="lgc"><img src="icones/logo.png" alt="Saint Luiger"></div><h1 class="slogan">SABOR E QUALIDADE<br>EM CADA MOMENTO!</h1>
  <div class="bolas"><img src="img/bola1.webp" alt="" class="b1"><img src="img/bola2.webp" alt="" class="b2"><img src="img/bola3.webp" alt="" class="b3"></div>
  ${msg ? `<div class="erro">${esc(msg)}</div>` : ''}
  <label class="cp">✉<input id="em" type="email" placeholder="E-mail do administrador" autocomplete="username" value="${esc(sess?.email || ls.get('email', ''))}"></label>
  <label class="cp">🔒<input id="se" type="password" placeholder="Senha" autocomplete="current-password"></label>
  <button class="btn ent" id="ent">Entrar</button>
  <button class="lk2" id="temConv">Tenho um convite</button>
  <p class="por"><img src="icones/lencode.png" alt=""> Desenvolvido por <b>LenCode</b></p></div>`
}
function eventos() {
  const multi = E.dados.lojas.filter((l) => l.ativa).length > 1, lj = (id) => (multi ? ` · ${esc(nomeL(id))}` : '')
  const d = E.dados, lim7 = somaDias(ini(new Date()), -6).getTime(), out = []
  for (const v of d.vendas) if (noLoja(v) && v.status === 'concluida' && new Date(v.criada_em).getTime() >= lim7) out.push({ t: v.criada_em, k: '', ic: 'R$', ti: `Venda ${v.numero}`, tx: `${esc(nomeU(v.operador_id))}${lj(v.loja_id)}`, val: R(v.total_centavos) })
  for (const c of d.caixas) if (noLoja(c) && new Date(c.aberta_em).getTime() >= lim7) out.push({ t: c.aberta_em, k: 'g', ic: '✓', ti: 'Caixa aberto', tx: `${esc(nomeU(c.operador_id))}${lj(c.loja_id)}` })
  for (const c of d.caixas) if (noLoja(c) && c.fechada_em && new Date(c.fechada_em).getTime() >= lim7 && Math.abs(c.diferenca_centavos || 0) < cfg.lim.diferenca * 100) out.push({ t: c.fechada_em, k: 'g', ic: '✓', ti: 'Caixa fechado', tx: `${esc(nomeU(c.operador_id))} · sem diferença relevante` })
  for (const m of d.movs) if (noLoja(m) && new Date(m.criado_em).getTime() >= lim7 && !(m.tipo === 'despesa' && m.valor_centavos >= cfg.lim.despesa * 100)) out.push({ t: m.criado_em, k: '', ic: m.tipo === 'suprimento' ? '+' : '−', ti: { sangria: 'Sangria', despesa: 'Despesa', suprimento: 'Suprimento' }[m.tipo], tx: `${esc(nomeU(m.usuario_id))} · ${esc(m.motivo)}`, val: R(m.valor_centavos) })
  const al = alertas().map((x) => ({ t: x.t, k: x.g === 'g' ? 'r' : x.g === 'o' ? 'g' : 'y', ic: x.g === 'g' ? '✕' : x.g === 'o' ? '★' : '!', ti: x.ti, tx: x.tx, alerta: true }))
  const todos = [...out.map((x) => ({ ...x, k: x.k || 'b' })), ...al].sort((a, b) => new Date(b.t) - new Date(a.t))
  // venda cancelada aparece como alerta; não duplica a venda concluída (só canceladas têm status diferente)
  return todos
}
const diaRot = (t) => { const d = ini(t).getTime(), h = ini(new Date()).getTime(); return d === h ? 'Hoje' : d === h - 864e5 ? 'Ontem' : new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }) }
function viewVivo() {
  const al = alertas(), visto = ls.get('vistoAntes', 0), novos = al.filter((x) => new Date(x.t).getTime() > visto).length
  const alHtml = (x) => `<div class="al2 ${x.g === 'o' ? 'ok' : x.g === 'g' ? 'gr' : ''}"><span class="ai">${ic(x.g === 'o' ? 'ok' : 'alert')}</span><div style="flex:1;min-width:0"><b>${esc(x.ti)}</b><span>${x.tx}</span></div><em>${quando(x.t)}</em></div>`
  if (E.filtro === 'alertas') return `<div class="sec"><h2>Alertas de dinheiro (7 dias)</h2><button class="lk" data-f="tudo">‹ Voltar</button></div>${al.length ? al.map(alHtml).join('') : '<div class="cart vazio">Tudo certo. Nenhum alerta.</div>'}`
  const d = E.dados, lim7 = somaDias(ini(new Date()), -6).getTime()
  const vs = d.vendas.filter((v) => noLoja(v) && v.status === 'concluida' && new Date(v.criada_em).getTime() >= lim7).slice(0, 30)
  const NF = { dinheiro: ['Dinheiro', 'din'], pix: ['Pix', 'pix'], cartao_debito: ['Débito', 'deb'], cartao_credito: ['Crédito', 'cre'], fiado: ['Fiado', 'fia'] }
  const multi = d.lojas.filter((l) => l.ativa).length > 1
  const lojasV = d.lojas.filter((l) => l.ativa && (E.loja === 'todas' || l.id === E.loja)).map((l) => {
    const cx = d.caixas.find((c) => c.loja_id === l.id && !c.fechada_em), hj = resumo(vendasPeriodo('hoje').filter((v) => v.loja_id === l.id))
    return `<div class="live"><span class="dot ${cx ? '' : 'off'}"></span><div style="flex:1;min-width:0"><b>${esc(l.nome)} ${cx ? 'vendendo agora' : 'com caixa fechado'}</b><small>${cx ? `Caixa aberto por ${esc(nomeU(cx.operador_id))} às ${new Date(cx.aberta_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Nenhum caixa aberto'}</small></div><strong>${R(hj.total)}</strong></div>`
  }).join('')
  const vHtml = (v) => {
    const its = d.itens.filter((x) => x.venda_id === v.id).sort((a, b) => b.total_centavos - a.total_centavos)
    const fs = [...new Set(d.pagtos.filter((p) => p.venda_id === v.id).map((p) => p.forma))]
    const nomes = its.map((x) => x.nome)
    return `<div class="vd"><div class="st">${nomes.slice(0, 2).map((n) => fotoHtml(n, 'sp')).join('') || '<span class="sp sem">🛒</span>'}</div><div class="tx"><b>Venda nº ${v.numero}</b><span>${esc(nomes.slice(0, 2).join(' + ') || 'Venda')}${nomes.length > 2 ? ` + ${nomes.length - 2}` : ''}</span><div class="pgs">${fs.map((f) => `<i class="pg ${NF[f]?.[1] || ''}">${NF[f]?.[0] || esc(f)}</i>`).join('')}${multi ? `<i class="pg">${esc(nomeL(v.loja_id))}</i>` : ''}</div></div><div class="vl"><b>${R(v.total_centavos)}</b><small>${quando(v.criada_em)}</small><small>${esc(nomeU(v.operador_id).split(' ')[0])}</small></div></div>`
  }
  // Só o que mexe com dinheiro: abrir e fechar caixa, sangria, suprimento e despesa.
  const hoje0 = ini(new Date()).getTime(), lj = (id) => (multi ? ` · ${esc(nomeL(id))}` : '')
  const ev = []
  for (const c of d.caixas) {
    if (!noLoja(c)) continue
    if (new Date(c.aberta_em).getTime() >= lim7) ev.push({ t: c.aberta_em, k: 'ab', ti: 'Caixa aberto', tx: `${esc(nomeU(c.operador_id))}${lj(c.loja_id)}`, v: c.valor_inicial_centavos ? `troco ${R(c.valor_inicial_centavos)}` : '' })
    if (c.fechada_em && new Date(c.fechada_em).getTime() >= lim7) ev.push({ t: c.fechada_em, k: 'fe', ti: 'Caixa fechado', tx: `${esc(nomeU(c.fechada_por || c.operador_id))}${lj(c.loja_id)}`, v: c.esperado_centavos != null ? `gaveta ${R(c.esperado_centavos)}` : '' })
  }
  const TM = { sangria: ['sg', 'Sangria'], suprimento: ['sp', 'Suprimento'], despesa: ['dp', 'Despesa no caixa'] }
  const desfeitos = new Set(d.movs.map((m) => /#([0-9a-f-]{36})$/.exec(m.motivo || '')?.[1]).filter(Boolean))
  for (const m of d.movs) if (noLoja(m) && new Date(m.criado_em).getTime() >= lim7 && TM[m.tipo] && !desfeitos.has(m.id) && !/#[0-9a-f-]{36}$/.test(m.motivo || '')) ev.push({ t: m.criado_em, k: TM[m.tipo][0], ti: TM[m.tipo][1], tx: `${esc(nomeU(m.usuario_id))}${lj(m.loja_id)}${m.motivo && !/^(Sangria|Suprimento|Despesa)$/.test(m.motivo) ? ' · ' + esc(String(m.motivo).replace(/\s*#[0-9a-f-]{36}$/, '')) : ''}`, v: (m.tipo === 'suprimento' ? '+ ' : '− ') + R(m.valor_centavos) })
  ev.sort((a, b) => (a.t < b.t ? 1 : -1))
  const IK = { ab: 'ok', fe: 'cash', sg: 'cash', sp: 'cash', dp: 'ticket' }
  const evHtml = (x) => `<div class="mv mv-${x.k}"><span class="mi">${ic(IK[x.k])}</span><div class="tx"><b>${x.ti}</b><span>${x.tx}</span></div><div class="vl"><b>${x.v}</b><small>${quando(x.t)}</small></div></div>`
  const evHoje = ev.filter((x) => new Date(x.t).getTime() >= hoje0), evAnt = ev.filter((x) => new Date(x.t).getTime() < hoje0).slice(0, 15)
  return `${semConexaoHtml()}${lojasV}
  ${al.length ? `<button class="alt" data-f="alertas">${ic('alert')}<span>${al.length} alerta(s) de dinheiro nos últimos 7 dias</span>${novos ? `<i>${novos} novo(s)</i>` : ''}<em>›</em></button>` : ''}
  <div class="sec"><h2>Movimentações do caixa</h2></div>
  <div class="cart" style="padding:4px 12px">${evHoje.length ? evHoje.map(evHtml).join('') : '<p class="peq" style="padding:12px 0">Nada hoje ainda.</p>'}${evAnt.length ? `<p class="ddv">Dias anteriores</p>${evAnt.map(evHtml).join('')}` : ''}</div>
  <div class="sec"><h2>Últimas vendas</h2></div>
  ${vs.length ? vs.map(vHtml).join('') : '<div class="cart vazio">Nenhuma venda nos últimos 7 dias.</div>'}`
}
const quando = (t) => { const h = new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); const r = diaRot(t); return Date.now() - new Date(t).getTime() < 120000 ? 'agora' : r === 'Hoje' ? h : r === 'Ontem' ? 'ontem ' + h : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + h }
function viewLojas() {
  const d = E.dados, mes = new Date(ini(new Date()).getFullYear(), ini(new Date()).getMonth(), 1).getTime(), hoje = ini(new Date()).getTime()
  return `<h2>Lojas</h2>` + d.lojas.filter((l) => l.ativa).map((l) => {
    const vs = d.vendas.filter((v) => v.loja_id === l.id && v.status === 'concluida'), tm = vs.filter((v) => new Date(v.criada_em).getTime() >= mes).reduce((a, v) => a + v.total_centavos, 0), th = vs.filter((v) => new Date(v.criada_em).getTime() >= hoje).reduce((a, v) => a + v.total_centavos, 0)
    const pct = l.meta_mensal_centavos ? Math.min(100, Math.round((tm / l.meta_mensal_centavos) * 100)) : 0
    const ult = Math.max(0, ...d.vendas.filter((v) => v.loja_id === l.id).map((v) => new Date(v.atualizado_em).getTime()), ...d.caixas.filter((c) => c.loja_id === l.id).map((c) => new Date(c.atualizado_em).getTime()))
    const aberto = d.caixas.some((c) => c.loja_id === l.id && !c.fechada_em)
    return `<div class="cart"><div class="item" style="border:0;padding:0"><div class="av">${esc(l.nome[0])}</div><div style="flex:1"><b>${esc(l.nome)}</b><span>${aberto ? '🟢 Caixa aberto' : 'Caixa fechado'} · último dado ${ult ? hhmm(ult) : '—'}</span></div></div>
    <div class="grade" style="margin-top:12px"><div><div class="rot">Hoje</div><div class="val" style="font-size:19px">${R(th)}</div></div><div><div class="rot">Mês</div><div class="val" style="font-size:19px">${R(tm)}</div></div></div>
    ${l.meta_mensal_centavos ? `<div class="rot" style="margin-top:10px">Meta ${R(l.meta_mensal_centavos)} · ${pct}%</div><div class="barra r" style="margin-top:6px"><i style="width:${pct}%"></i></div>` : '<div class="rot" style="margin-top:10px">Sem meta definida (Lojas e metas, no sistema).</div>'}</div>`
  }).join('')
}
function viewSplash() {
  return `<div class="splash"><div class="onda o1"></div><div class="onda o2"></div>
  <div class="anel pop"><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="100" class="fundo"/><circle cx="110" cy="110" r="100" class="gira"/></svg><div class="lgc"><img src="icones/logo.png" alt="Saint Luiger"></div></div>
  <p class="msg">${sess ? 'Buscando as vendas das lojas' : 'Preparando o seu painel'}<span class="dots"><i>.</i><i>.</i><i>.</i></span></p>
  <p class="por"><img src="icones/lencode.png" alt=""> LenCode</p></div>`
}
function contar() {
  document.querySelectorAll('[data-cont]').forEach((el) => {
    const fim = Number(el.dataset.cont), t0 = performance.now(), dur = 900, din = el.dataset.din === '1'
    const passo = (t) => { const k = Math.min(1, (t - t0) / dur), v = fim * (1 - Math.pow(1 - k, 3)); el.textContent = din ? R(Math.round(v)) : Math.round(v); if (k < 1) requestAnimationFrame(passo) }
    requestAnimationFrame(passo)
  })
}
let ultimaAba = ''
// Toque na notificação de esgotado: abre a tela de Esgotados.
try {
  if (location.hash === '#esgotados') { E.aba = 'esgotados'; history.replaceState(null, '', location.pathname) }
  navigator.serviceWorker?.addEventListener('message', (ev) => { if (ev.data?.abrir === 'esgotados') { E.aba = 'esgotados'; desenhar(); carregar() } })
} catch {}
function desenhar() {
  if (Date.now() < SPLASH_ATE || (sess && !E.dados && !E.erro)) { $('#app').innerHTML = viewSplash(); if (Date.now() < SPLASH_ATE) setTimeout(desenhar, SPLASH_ATE - Date.now() + 20); return }
  const app = $('#app')
  if (!sess && E.telaConv) {
    app.innerHTML = viewConviteLogin(E.msg || '')
    $('#voltaL').onclick = () => { E.telaConv = false; E.msg = ''; desenhar() }
    $('#aceitar').onclick = aceitarConvite
    return
  }
  if (!sess) { app.innerHTML = viewLogin(E.msg || ''); $('#ent').onclick = entrar; $('#se').onkeydown = (e) => e.key === 'Enter' && entrar(); $('#temConv').onclick = () => { E.telaConv = true; E.msg = ''; desenhar() }; return }
  const tit = { vivo: 'Ao vivo', inicio: 'Início', equipe: 'Equipe', lojas: 'Lojas', ajustes: 'Ajustes', margem: 'Custos e margem', despesas: 'Despesas', mais: 'Menu', ia: 'Assistente IA', estoque: 'Estoque', esgotados: 'Esgotados' }[E.aba]
  const nAl = E.dados ? alertas().filter((x) => new Date(x.t).getTime() > ls.get('visto', 0)).length : 0
  let corpo = ''
  if (E.erro === 'sessao') { sess = null; ls.set('sess', null); E.msg = 'Sua sessão expirou. Entre de novo.'; return desenhar() }
  if (E.erro) corpo = `<div class="cart"><div class="erro">${esc(E.erro)}</div><button class="btn" id="re">Tentar de novo</button></div>`
  else if (!E.dados) corpo = '<div class="cart vazio">Carregando…</div>'
  else corpo = ({ equipe: 1, lojas: 1, ajustes: 1, estoque: 1, margem: 1, ia: 1 }[E.aba] ? '<button class="lk volta" data-a="mais">‹ Menu</button>' : '') + { vivo: viewVivo, inicio: viewInicio, equipe: viewEquipe, lojas: viewLojas, ajustes: viewAjustes, margem: viewMargem, ia: viewIA, estoque: viewEstoque, esgotados: viewEsgotados, despesas: viewDespesas, mais: viewMais }[E.aba]()
  const lojas = E.dados?.lojas.filter((l) => l.ativa) || []
  let tot = ''
  if (E.dados) { const r = resumo(vendasPeriodo('hoje')); tot = `<div class="tots"><div><small>VENDAS HOJE</small><b>${R(r.total)}</b></div><div><small>PEDIDOS</small><b>${r.n}</b></div><div><small>TICKET</small><b>${R(r.ticket)}</b></div></div>` }
  const chipsP = E.aba === 'inicio' || E.aba === 'equipe'
  const dono = (E.dados?.usuarios.find((u) => u.perfil_id === 'admin')?.nome || '').split(' ')[0]
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const lojaTxt = E.loja === 'todas' ? (lojas.length > 1 ? 'Todas as lojas' : lojas[0]?.nome || '') : nomeL(E.loja)
  const ultLoja = E.dados ? Math.max(0, ...E.dados.vendas.map((v) => new Date(v.atualizado_em).getTime())) : 0
  const sub = E.aba === 'inicio' ? `${hoje[0].toUpperCase() + hoje.slice(1)} · ${esc(lojaTxt)}`
    : E.aba === 'vivo' ? `<i class="pt ${ultLoja && Date.now() - ultLoja < 36e5 ? 'on' : ''}"></i>${ultLoja ? 'Última venda ' + quando(ultLoja) : 'Sem vendas recentes'} · ${E.carregando ? 'Atualizando…' : E.dados ? 'Atualizado às ' + E.dados.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}`
    : esc(lojaTxt)
  void tot
  const hr = new Date().getHours(), saud = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'
  const nm = meuNome() || dono
  const titulo = E.aba === 'inicio' ? `${saud}${nm ? ', ' + esc(nm.split(' ')[0]) : ''}` : tit
  const sub2 = E.aba === 'inicio' ? `${hoje[0].toUpperCase() + hoje.slice(1)} · ${esc(lojaTxt)}` : E.aba === 'vivo' ? (E.carregando ? 'Atualizando…' : E.dados ? 'Atualizado às ' + E.dados.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '') : E.aba === 'margem' ? '🔒 Só os donos veem esta tela' : E.aba === 'despesas' ? `${new Date().toLocaleDateString('pt-BR', { month: 'long' }).replace(/^./, (c) => c.toUpperCase())} · ${esc(lojaTxt)}` : esc(lojaTxt)
  void sub
  app.innerHTML = `<header class="hd2"><img class="lg" src="icones/logo.png" alt="Saint Luiger"><div class="t"><b>${titulo}</b><small id="rec" role="button">${sub2}</small></div><button class="ib2" data-a="vivo" data-alerta="1" aria-label="Alertas">${ic('bell')}${nAl ? '<i></i>' : ''}</button><button class="ib2" data-a="ajustes" aria-label="Ajustes">${ic('cog')}</button></header>
  ${lojas.length > 1 && E.aba !== 'ajustes' && E.aba !== 'lojas' && E.aba !== 'ia' ? `<div class="chips"><button class="chip ${E.loja === 'todas' ? 'on' : ''}" data-l="todas">Todas as lojas</button>${lojas.map((l) => `<button class="chip ${E.loja === l.id ? 'on' : ''}" data-l="${l.id}">${esc(l.nome)}</button>`).join('')}</div>` : ''}
  ${chipsP ? `<div class="seg2">${[['hoje', 'Hoje'], ['semana', '7 dias'], ['mes', 'Mês']].map(([k, n]) => `<button class="${E.periodo === k ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}</div>` : ''}
  <div class="corpo">${corpo}</div>${E.sheet && E.dados ? `<div class="shw">${{ custo: () => sheetCusto(E.sheet.id), despesa: () => sheetDespesa(E.sheet.id), convite: sheetConvite, produto: sheetProduto, qtdEsg: sheetQtdEsg, estoque: () => sheetEstoque(E.sheet.id) }[E.sheet.tipo]()}</div>` : ''}
  ${E.dados && E.aba !== 'ia' && E.aba !== 'despesas' && E.aba !== 'esgotados' ? `<button class="fabia" data-a="ia" aria-label="Assistente IA">${ic('ia')}<span>Pergunte à IA</span></button>` : ''}
  <nav class="nav"><div>${[['inicio', ic('home'), 'Início'], ['vivo', ic('live'), 'Ao vivo'], ['esgotados', ic('bell'), 'Esgotados'], ['despesas', ic('cash'), 'Despesas'], ['mais', ic('menu'), 'Menu']].map(([k, i, n]) => `<button data-a="${k}" class="${E.aba === k || (k === 'mais' && { equipe: 1, lojas: 1, ajustes: 1, estoque: 1, margem: 1, ia: 1 }[E.aba]) ? 'on' : ''}"><b>${i}${k === 'esgotados' && E.dados && listaEsgotados().length ? `<i class="nbd">${listaEsgotados().length}</i>` : ''}</b>${n}</button>`).join('')}</div></nav>`
  app.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { E.aba = b.dataset.a; E.filtro = b.dataset.alerta ? 'alertas' : b.dataset.f || 'tudo'; if (E.aba === 'vivo') { ls.set('vistoAntes', ls.get('visto', 0)); ls.set('visto', Date.now()) } desenhar(); scrollTo(0, 0) }))
  app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { E.filtro = b.dataset.f; desenhar() }))
  app.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { E.periodo = b.dataset.p; desenhar() }))
  app.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { E.loja = b.dataset.l; desenhar() }))
  $('#rec').onclick = carregar
  if (ultimaAba !== E.aba) { app.classList.remove('entra'); void app.offsetWidth; app.classList.add('entra'); contar(); ultimaAba = E.aba }
  const re = $('#re'); if (re) re.onclick = carregar
  app.querySelectorAll('[data-on]').forEach((i) => (i.onchange = () => { cfg.on[i.dataset.on] = i.checked; ls.set('cfg', cfg); salvarCfgNuvem() }))
  app.querySelectorAll('[data-lim]').forEach((i) => (i.onchange = () => { cfg.lim[i.dataset.lim] = Math.max(0, Number(i.value) || 0); ls.set('cfg', cfg); salvarCfgNuvem() }))
  const s = $('#sair'); if (s) s.onclick = () => { sess = null; ls.set('sess', null); E.dados = null; E.msg = ''; desenhar() }
  const n = $('#notif'); if (n) n.onclick = ativarAvisos
  ligarNovos(app)
  ligarIA(app)
  ligarEstoque(app)
  ligarEsgotados(app)
  ligarProduto(app)
}
function abrirSheet(tipo, id) { E.sheet = { tipo, id }; E.shErro = ''; E.convite = null; desenhar() }
function fecharSheet() { E.sheet = null; E.shErro = ''; E.convite = null; desenhar() }
function ligarNovos(app) {
  app.querySelectorAll('[data-custo]').forEach((b) => (b.onclick = () => abrirSheet('custo', b.dataset.custo)))
  app.querySelectorAll('[data-desp]').forEach((b) => (b.onclick = () => abrirSheet('despesa', b.dataset.desp)))
  app.querySelectorAll('[data-pd]').forEach((b) => (b.onclick = () => { E.perD = b.dataset.pd; desenhar() }))
  app.querySelectorAll('[data-fecha]').forEach((b) => (b.onclick = fecharSheet))
  const nd = $('#novaD'); if (nd) nd.onclick = () => abrirSheet('despesa', null)
  const cv0 = $('#conv'); if (cv0) cv0.onclick = () => abrirSheet('convite', null)
  const sem = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const bu = $('#busca')
  if (bu) bu.oninput = () => { E.busca = bu.value; const q = sem(bu.value); app.querySelectorAll('.mgi').forEach((el) => { el.style.display = !q || sem(el.querySelector('b').textContent).includes(q) ? '' : 'none' }) }
  // custo
  const cv = $('#cv'), res = $('#res')
  if (cv && res) {
    const p = E.dados.prods.find((x) => x.id === E.sheet.id)
    const calc0 = () => { const c = lerR(cv.value), pr = p.preco_centavos || 0; res.innerHTML = c && pr ? `<div><small>Ganho por ${p.unidade === 'KG' ? 'quilo' : 'unidade'}</small><b>${R(pr - c)}</b></div><div style="text-align:right"><small>Margem</small><b>${Math.round(((pr - c) / pr) * 100)}%</b></div>` : '<div><small>Digite quanto vocês pagam para ver a margem.</small></div>'; res.className = 'res' + (c && pr && pr - c < 0 ? ' neg' : '') }
    // Custo subiu: sugere preço novo (mantém a margem %, arredondado em ,90) e permite salvar os dois de uma vez.
    const a90 = (c) => { c = Math.ceil(c); const a = Math.floor(c / 100) * 100 + 90; return a >= c ? a : a + 100 }
    const calc = () => {
      calc0()
      const c = lerR(cv.value), ant = custoDe(p), pr = p.preco_centavos || 0
      const box = $('#sug'); if (box) box.remove()
      if (!(c > ant && ant > 0 && pr > ant)) return
      const mm = a90(pr * c / ant), ml = a90(pr + c - ant)
      const margem = Math.round((pr - ant) / pr * 1000) / 10, sub = Math.round((c - ant) / ant * 1000) / 10
      res.insertAdjacentHTML('afterend', `<div id="sug" class="sug2"><b>O custo subiu ${String(sub).replace('.', ',')}%</b>
        <button class="sgo on" data-np="${mm}"><small>Manter a margem de ${String(margem).replace('.', ',')}%</small><span>Vender por <b>${R(mm)}</b></span></button>
        <button class="sgo" data-np="${ml}"><small>Mínimo p/ ganhar os mesmos ${R(pr - ant)}</small><span>Vender por <b>${R(ml)}</b></span></button>
        <button class="sgo" data-np="0"><small>Não mudar o preço agora</small><span>Fica ${R(pr)}</span></button></div>`)
      app.querySelectorAll('.sgo').forEach((b) => (b.onclick = () => { app.querySelectorAll('.sgo').forEach((x) => x.classList.remove('on')); b.classList.add('on'); const n = Number(b.dataset.np); $('#salvaC').textContent = n ? `Salvar custo e vender por ${R(n)}` : 'Salvar só o custo' }))
      $('#salvaC').textContent = `Salvar custo e vender por ${R(mm)}`
    }
    cv.oninput = calc; calc(); setTimeout(() => cv.focus(), 50)
    $('#salvaC').onclick = async () => {
      const c = lerR(cv.value); if (c === null) { E.shErro = 'Valor inválido. Ex.: 13,90'; return desenhar() }
      const b = $('#salvaC'); b.disabled = true; b.textContent = 'Salvando…'
      try { const v = (p.versao || 1) + 1, t = new Date().toISOString(), np = Number(app.querySelector('.sgo.on')?.dataset.np || 0); const mud = { custo_centavos: c, versao: v, atualizado_em: t }; if (np > 0) mud.preco_centavos = np; await alterar(`produtos?id=eq.${p.id}`, mud); p.custo_centavos = c; if (np > 0) p.preco_centavos = np; p.versao = v; fecharSheet() }
      catch (e) { E.shErro = e.message; desenhar() }
    }
  }
  // despesa nova
  const sd = $('#salvaD')
  if (sd) sd.onclick = async () => {
    const v = lerR($('#dv').value), cat = $('#dc').value, desc = $('#dd').value.trim().slice(0, 80), data = $('#dt').value
    const lj = $('#dl')?.value || (E.loja !== 'todas' ? E.loja : E.dados.lojas.find((l) => l.ativa)?.id)
    if (!v) { E.shErro = 'Digite o valor.'; return desenhar() }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { E.shErro = 'Data inválida.'; return desenhar() }
    const adm = E.dados.usuarios.find((u) => u.perfil_id === 'admin' && u.ativo) || E.dados.usuarios.find((u) => u.perfil_id === 'admin')
    if (!adm || !lj) { E.shErro = 'Cadastre a loja e o administrador no programa da loja primeiro.'; return desenhar() }
    const t = new Date().toISOString(), quem = meuNome()
    const l = { id: crypto.randomUUID(), loja_id: lj, tipo: 'despesa', categoria: cat, descricao: `${desc || cat} · pelo app${quem ? ` (${quem})` : ""}`.slice(0, 120), valor_centavos: v, data, usuario_id: adm.id, criado_em: t, atualizado_em: t, versao: 1 }
    sd.disabled = true; sd.textContent = 'Lançando…'
    try { await alterar('lancamentos', l, 'POST'); E.dados.lancs.unshift(l); E.dados.lancs.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0)); fecharSheet() }
    catch (e) { E.shErro = e.message; desenhar() }
  }
  const ex = $('#excD')
  if (ex) ex.onclick = async () => {
    const x = E.dados.lancs.find((l) => l.id === E.sheet.id); if (!x || !confirm('Excluir esta despesa? Ela sai também do computador da loja.')) return
    try { const t = new Date().toISOString(); await alterar(`lancamentos?id=eq.${x.id}`, { excluido_em: t, atualizado_em: t, versao: (x.versao || 1) + 1 }); E.dados.lancs = E.dados.lancs.filter((l) => l.id !== x.id); fecharSheet() }
    catch (e) { E.shErro = e.message; desenhar() }
  }
  // convite
  const g = $('#gerar')
  if (g) g.onclick = async () => {
    const nome = $('#cn').value.trim(), email = $('#ce').value.trim().toLowerCase()
    if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { E.shErro = 'Informe o nome e um e-mail válido.'; return desenhar() }
    g.disabled = true; g.textContent = 'Gerando…'
    try { const r = await funcao('convites', { acao: 'criar', nome, email }, true); E.convite = { codigo: r.codigo, nome, email }; E.shErro = ''; desenhar() }
    catch (e) { E.shErro = e.message; desenhar() }
  }
  const cp = $('#copia')
  if (cp) cp.onclick = async () => {
    const c = E.convite, link = location.origin + location.pathname
    const msg = `Olá ${c.nome}! Seu acesso ao app de donos da Saint Luiger:\n1) Abra ${link}\n2) Toque em "Tenho um convite"\n3) E-mail: ${c.email}\n4) Código: ${c.codigo}\nO código vale por 48 horas.`
    try { if (navigator.share) await navigator.share({ text: msg }); else { await navigator.clipboard.writeText(msg); cp.textContent = 'Copiado! Cole no WhatsApp' } } catch {}
  }
  // seu nome
  const sn = $('#salvaN')
  if (sn) sn.onclick = async () => {
    const nome = $('#mn').value.trim().slice(0, 40); if (!nome) return
    sn.disabled = true; sn.textContent = '…'
    try {
      const f = () => fetch(`${URL_BASE}/auth/v1/user`, { method: 'PUT', headers: { apikey: CHAVE, Authorization: `Bearer ${sess.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { nome } }) })
      let r = await f(); if (r.status === 401) { await renovar(); r = await f() }
      if (!r.ok) throw new Error()
      await renovar(); sn.textContent = 'Salvo ✓'; setTimeout(desenhar, 700)
    } catch { sn.disabled = false; sn.textContent = 'Tentar de novo' }
  }
}
async function aceitarConvite() {
  const email = $('#ae').value.trim().toLowerCase(), codigo = $('#ac').value.replace(/\D/g, ''), senha = $('#as').value, s2 = $('#as2').value
  if (!email || codigo.length !== 6) { E.msg = 'Digite o e-mail e o código de 6 números.'; return desenhar() }
  if (senha.length < 8) { E.msg = 'A senha precisa ter pelo menos 8 letras ou números.'; return desenhar() }
  if (senha !== s2) { E.msg = 'As duas senhas não são iguais.'; return desenhar() }
  const b = $('#aceitar'); b.disabled = true; b.textContent = 'Criando…'
  try { await funcao('convites', { acao: 'aceitar', email, codigo, senha }, false); await auth({ email, password: senha }, 'password'); ls.set('email', email); E.telaConv = false; E.msg = ''; desenhar(); carregar() }
  catch (e) { E.msg = e.message; desenhar() }
}
async function entrar() {
  const email = $('#em').value.trim(), senha = $('#se').value
  if (!email || !senha) return
  const b = $('#ent'); b.textContent = 'Entrando…'; b.disabled = true
  try { await auth({ email, password: senha }, 'password'); ls.set('email', email); E.msg = ''; desenhar(); carregar() }
  catch (e) { E.msg = e.message; desenhar() }
}
function avisarNovos() {
  avisarEsgotadosLocal()
  if (ls.get('pushAtivo', false)) return // os avisos já chegam pelo servidor
  if (!E.dados || !('Notification' in window) || Notification.permission !== 'granted') return
  const visto = ls.get('avisado', 0), novos = alertas().filter((x) => new Date(x.t).getTime() > visto && x.ti !== 'Loja sem enviar dados' && !x.ti.startsWith('Meta') && !x.ti.startsWith('Estoque'))
  if (visto && novos.length) novos.slice(0, 3).forEach((x) => new Notification(x.ti, { body: x.tx.replace(/&[a-z#0-9]+;/g, ''), icon: 'icones/notif.png', badge: 'icones/badge.png' }))
  ls.set('avisado', Date.now())
}
// Com o app aberto e sem os avisos do servidor ativos, o próprio app avisa os esgotados novos.
function avisarEsgotadosLocal() {
  if (ls.get('pushAtivo', false) || !E.dados || !('Notification' in window) || Notification.permission !== 'granted') return
  const visto = ls.get('esgAvisado', 0), novos = listaEsgotados().filter((x) => new Date(x.ultimo).getTime() > visto)
  if (visto) novos.slice(0, 5).forEach((x) => { try { navigator.serviceWorker?.ready.then((reg) => reg.showNotification('🍦 ' + x.nome.toUpperCase(), { body: `ESGOTOU · avisado por ${x.quem[0]} às ${new Date(x.ultimo).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${nomeL(x.loja)}`, icon: 'icones/notif.png', badge: 'icones/badge.png', tag: 'esg:' + x.k, data: { abrir: 'esgotados' } })) } catch {} })
  ls.set('esgAvisado', Date.now())
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
desenhar(); if (sess) carregar()
setInterval(() => { if (sess && !document.hidden && Date.now() - ls.get('ultimaCarga', 0) > 60000) carregar() }, 30000)
