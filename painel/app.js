// Painel do dono - Sorvetes Saint Luiger. Só LÊ dados da nuvem (Supabase) com a conta de administrador.
// Usa apenas a URL e a chave PÚBLICA. Nunca coloque aqui a service_role nem senha do banco.
const URL_BASE = 'https://edmtrzyjveslhaqbwsor.supabase.co'
const CHAVE = 'sb_publishable_fQpXxdDzWyQXpsbuP3elnA_VAcQf9zv'
const ICO = {'cart': '<path d="M3 4h2l2 11h10l2-8H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>', 'tag': '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>', 'x': '<path d="M6 6l12 12M18 6L6 18"/>', 'pct': '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2"/><circle cx="17" cy="17" r="2"/>', 'home': '<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>', 'bell': '<path d="M6 17V11a6 6 0 1112 0v6l2 2H4z"/><path d="M10 21h4"/>', 'users': '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4.500a3.500 3.500 0 010 7M18 14c2.500.6 4 2.500 4 6"/>', 'cog': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', 'ref': '<path d="M20 11a8 8 0 10-2.300 5.700M20 4v7h-7"/>'}
const ic = (n) => `<svg class="sv" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICO[n]}</svg>`
const VAPID_PUBLICA = 'BJI_lup0eG9mQcuQym7rsi2MQkI_zSjINpV22x9Sp1JmWjrQVFgbDZBxaI-o6gzKfN2BWjB20YPBNMMukyN9X1Y' // chave pública (a privada fica só no Supabase)
const $ = (s) => document.querySelector(s)
const R = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } }

const PADRAO = {
  on: { caixa_diferenca: true, sangria_alta: true, despesa_alta: true, desconto_alto: true, venda_cancelada: true, pin: true, fora_horario: true, perda: true, meta: true, sem_comunicar: true, estoque: true },
  lim: { diferenca: 5, sangria: 200, despesa: 100, desconto: 20, horaIni: 6, horaFim: 22, horasSemDados: 30 }
}
let cfg = { on: { ...PADRAO.on, ...(ls.get('cfg', {}).on || {}) }, lim: { ...PADRAO.lim, ...(ls.get('cfg', {}).lim || {}) } }
const E = { aba: 'vivo', filtro: 'tudo', periodo: 'hoje', loja: 'todas', dados: null, carregando: false, erro: '' }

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
async function renovar() { if (!sess?.refresh) throw new Error('sessao'); await auth({ refresh_token: sess.refresh }, 'refresh_token') }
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
    const [lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit, estMov, prods, pLoja] = await Promise.all([
      get('lojas?select=id,nome,meta_mensal_centavos,ativa&excluido_em=is.null'),
      get('usuarios?select=id,nome,perfil_id,loja_id,ativo'),
      get(`vendas?select=id,loja_id,operador_id,criada_em,total_centavos,desconto_centavos,status,numero,motivo_cancelamento,atualizado_em&criada_em=gte.${deV}&order=criada_em.desc`),
      get(`venda_pagamentos?select=forma,valor_centavos,${emb}`),
      get(`venda_itens?select=nome,qtd_milli,total_centavos,${emb}`),
      get(`caixa_sessoes?select=id,loja_id,operador_id,aberta_em,fechada_em,diferenca_centavos,atualizado_em&aberta_em=gte.${de}&order=aberta_em.desc`),
      get(`caixa_movimentos?select=id,loja_id,tipo,valor_centavos,motivo,usuario_id,criado_em&criado_em=gte.${de}&order=criado_em.desc`),
      get(`estoque_movimentos?select=id,loja_id,produto_id,qtd_milli,motivo,usuario_id,criado_em&tipo=eq.perda&criado_em=gte.${de}&order=criado_em.desc`),
      get(`auditoria?select=id,data,usuario_id,loja_id,acao,detalhe&acao=in.(LOGIN_FALHA,LOGIN_BLOQUEADO)&data=gte.${de}&order=data.desc`),
      get('estoque_movimentos?select=loja_id,produto_id,qtd_milli'),
      get('produtos?select=id,nome,ativo&excluido_em=is.null'),
      get('produto_loja?select=produto_id,loja_id,estoque_minimo_milli')
    ])
    E.dados = { lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit, prods, pLoja, saldo: saldos(estMov), em: new Date() }
    ls.set('ultimaCarga', Date.now())
  } catch (e) { E.erro = e.message === 'sessao' ? 'sessao' : e.message || 'Erro ao carregar.' }
  E.carregando = false; desenhar(); avisarNovos()
}

// ---------- cálculo ----------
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
      out.push({ t: c.fechada_em, g: 'g', ti: 'Caixa fechou com diferença', tx: `${nomeL(c.loja_id)} · ${nomeU(c.operador_id)}: ${R(c.diferenca_centavos)}` })
    const h = new Date(c.aberta_em).getHours()
    if (on.fora_horario && (h < L.horaIni || h >= L.horaFim) && rec(c.aberta_em))
      out.push({ t: c.aberta_em, g: '', ti: 'Caixa aberto fora do horário', tx: `${nomeL(c.loja_id)} · ${nomeU(c.operador_id)} às ${hhmm(c.aberta_em).slice(-5)}` })
  }
  for (const m of d.movs) {
    if (!noLoja(m) || !rec(m.criado_em)) continue
    if (on.sangria_alta && m.tipo === 'sangria' && m.valor_centavos >= L.sangria * 100) out.push({ t: m.criado_em, g: '', ti: 'Sangria alta', tx: `${nomeL(m.loja_id)} · ${nomeU(m.usuario_id)}: ${R(m.valor_centavos)} (${esc(m.motivo)})` })
    if (on.despesa_alta && m.tipo === 'despesa' && m.valor_centavos >= L.despesa * 100) out.push({ t: m.criado_em, g: '', ti: 'Despesa alta no caixa', tx: `${nomeL(m.loja_id)} · ${nomeU(m.usuario_id)}: ${R(m.valor_centavos)} (${esc(m.motivo)})` })
  }
  for (const v of d.vendas) {
    if (!noLoja(v) || !rec(v.criada_em)) continue
    if (on.venda_cancelada && v.status === 'cancelada') out.push({ t: v.criada_em, g: 'g', ti: 'Venda cancelada', tx: `${nomeL(v.loja_id)} · venda ${v.numero} de ${R(v.total_centavos)}${v.motivo_cancelamento ? ' — ' + esc(v.motivo_cancelamento) : ''}` })
    if (on.desconto_alto && v.status === 'concluida' && v.desconto_centavos >= L.desconto * 100) out.push({ t: v.criada_em, g: '', ti: 'Desconto alto', tx: `${nomeL(v.loja_id)} · ${nomeU(v.operador_id)}: ${R(v.desconto_centavos)} na venda ${v.numero}` })
  }
  if (on.pin) for (const a of d.audit) if (noLoja(a) && rec(a.data)) out.push({ t: a.data, g: a.acao === 'LOGIN_BLOQUEADO' ? 'g' : '', ti: a.acao === 'LOGIN_BLOQUEADO' ? 'Tentativa durante bloqueio de PIN' : 'PIN errado', tx: `${nomeL(a.loja_id)} · ${nomeU(a.usuario_id)}` })
  if (on.perda) for (const p of d.perdas) if (noLoja(p) && rec(p.criado_em)) out.push({ t: p.criado_em, g: '', ti: 'Perda de estoque registrada', tx: `${nomeL(p.loja_id)} · ${nomeU(p.usuario_id)}: ${Math.abs(p.qtd_milli) / 1000} un. ${esc(p.motivo)}` })
  if (on.estoque) {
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
    if (on.meta && l.meta_mensal_centavos > 0 && tot >= l.meta_mensal_centavos) out.push({ t: new Date().toISOString(), g: 'o', ti: 'Meta do mês batida!', tx: `${l.nome}: ${R(tot)} de ${R(l.meta_mensal_centavos)}` })
    const ult = Math.max(0, ...d.vendas.filter((v) => v.loja_id === l.id).map((v) => new Date(v.atualizado_em).getTime()), ...d.caixas.filter((c) => c.loja_id === l.id).map((c) => new Date(c.atualizado_em).getTime()))
    if (on.sem_comunicar && l.ativa && (Date.now() - ult) / 36e5 > L.horasSemDados) out.push({ t: new Date().toISOString(), g: 'g', ti: 'Loja sem enviar dados', tx: `${l.nome}: ${ult ? 'último dado em ' + hhmm(ult) : 'nunca enviou dados'}` })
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
  const top = Object.entries(tp).sort((a, b) => b[1].t - a[1].t).slice(0, 5), mx = top[0]?.[1].t || 1
  const porLoja = d.lojas.filter((l) => l.ativa).map((l) => ({ l, t: vs.filter((v) => v.loja_id === l.id && v.status === 'concluida').reduce((a, v) => a + v.total_centavos, 0) }))
  const ant = resumo(vendasAnterior()), nAl = alertas().filter((x) => new Date(x.t).getTime() > ls.get('visto', 0)).length
  const NP = { hoje: 'hoje', semana: 'nos últimos 7 dias', mes: 'neste mês' }[E.periodo]
  return `<div class="hero"><div><div class="rot" style="color:#cfd6ff">Vendas ${NP}</div><div class="big">${R(r.total)}</div><div class="peq" style="color:#fff">${delta(r.total, ant.total) || '&nbsp;'}</div><button class="btn p" data-a="alertas" style="margin-top:12px">${nAl ? nAl + ' alerta(s) novo(s)' : 'Ver alertas'}</button></div></div>
  <div class="grade" style="margin-top:12px">
  <div class="cart"><div class="kc t">${ic('cart')}</div><div class="rot">Pedidos</div><div class="val">${r.n}</div><div class="peq">${delta(r.n, ant.n)}</div></div>
  <div class="cart"><div class="kc v">${ic('tag')}</div><div class="rot">Ticket médio</div><div class="val">${R(r.ticket)}</div><div class="peq">${delta(r.ticket, ant.ticket)}</div></div>
  <div class="cart"><div class="kc a">${ic('x')}</div><div class="rot">Canceladas</div><div class="val">${r.canc}</div></div>
  <div class="cart"><div class="kc o">${ic('pct')}</div><div class="rot">Descontos</div><div class="val">${R(r.desc)}</div></div></div>
  ${meta ? `<div class="cart" style="margin-top:12px"><div class="rot">Meta do mês · ${pct}%</div><div class="val" style="font-size:18px">${R(tm)} <small style="color:var(--s);font-size:13px">de ${R(meta)}</small></div><div class="barra r" style="margin-top:8px"><i style="width:${pct}%"></i></div></div>` : ''}
  <h2>${E.periodo === 'hoje' ? 'Vendas por hora' : 'Vendas por dia'}</h2><div class="cart">${grafico()}</div>
  <h2>Vendas dos últimos 30 dias</h2><div class="cart">${linha30()}</div>
  <h2>Formas de pagamento</h2><div class="cart">${Object.keys(pg).length ? Object.entries(pg).sort((a, b) => b[1] - a[1]).map(([f, v]) => `<div class="item"><div style="flex:1"><b>${NF[f] || f}</b><div class="barra" style="margin-top:6px"><i style="width:${Math.round((v / totp) * 100)}%"></i></div></div><div class="dir">${R(v)}<br><span>${Math.round((v / totp) * 100)}%</span></div></div>`).join('') : '<div class="vazio">Sem vendas no período.</div>'}</div>
  <h2>Mais vendidos</h2><div class="cart">${top.length ? top.map(([n, o], i) => `<div class="item"><div class="pos ${i ? '' : 'p1'}">${i + 1}</div><div style="flex:1"><b>${esc(n)}</b><div class="barra" style="margin-top:6px"><i style="width:${Math.round((o.t / mx) * 100)}%"></i></div></div><div class="dir">${R(o.t)}<br><span>${o.q % 1 ? o.q.toFixed(2) : o.q} un.</span></div></div>`).join('') : '<div class="vazio">Sem vendas no período.</div>'}</div>
  ${porLoja.length > 1 && E.loja === 'todas' ? `<h2>Por loja</h2><div class="cart">${porLoja.map((x) => `<div class="item"><div class="av">${esc(x.l.nome[0])}</div><b>${esc(x.l.nome)}</b><div class="dir">${R(x.t)}</div></div>`).join('')}</div>` : ''}`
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
const NOMES = { caixa_diferenca: 'Caixa fechado com diferença', sangria_alta: 'Sangria acima do limite', despesa_alta: 'Despesa acima do limite', desconto_alto: 'Desconto acima do limite', venda_cancelada: 'Venda cancelada', pin: 'PIN errado / bloqueio', fora_horario: 'Caixa aberto fora do horário', perda: 'Perda de estoque', meta: 'Meta do mês batida', sem_comunicar: 'Loja sem enviar dados', estoque: 'Estoque baixo ou zerado' }
function viewAjustes() {
  const L = cfg.lim, lim = { caixa_diferenca: ['diferenca', 'R$'], sangria_alta: ['sangria', 'R$'], despesa_alta: ['despesa', 'R$'], desconto_alto: ['desconto', 'R$'], sem_comunicar: ['horasSemDados', 'horas'] }
  return `<h2>Notificações (liga e desliga)</h2><div class="cart">${Object.keys(NOMES).map((k) => `<div class="tg"><label for="on_${k}">${NOMES[k]}</label>${lim[k] ? `<input type="number" min="0" data-lim="${lim[k][0]}" value="${L[lim[k][0]]}" aria-label="limite"><span class="rot">${lim[k][1]}</span>` : ''}<input type="checkbox" id="on_${k}" data-on="${k}" ${cfg.on[k] ? 'checked' : ''}></div>`).join('')}
  <div class="tg"><label>Caixa fora do horário (abre antes / fecha depois)</label><input type="number" data-lim="horaIni" value="${L.horaIni}"><input type="number" data-lim="horaFim" value="${L.horaFim}"></div></div>
  <div class="cart rot" style="line-height:1.5">Os avisos chegam no celular mesmo com o app fechado (depois de ativar abaixo) e também aparecem na tela Ao vivo.<br>Conta: ${esc(sess?.email || '')}</div>
  <button class="btn s" id="notif">${ls.get('pushAtivo', false) ? 'Avisos ativos neste celular · reativar' : 'Ativar avisos neste celular'}</button><div style="height:10px"></div><button class="btn s" id="sair">Sair</button>`
}
function viewLogin(msg = '') {
  return `<div class="login"><img class="logo" src="icones/logo.png" alt="Saint Luiger"><h1>Painel do Dono</h1><p>Sorvetes Saint Luiger</p>${msg ? `<div class="erro">${esc(msg)}</div>` : ''}<input id="em" type="email" placeholder="E-mail do administrador" autocomplete="username" value="${esc(sess?.email || ls.get('email', ''))}"><input id="se" type="password" placeholder="Senha" autocomplete="current-password"><button class="btn" id="ent">Entrar</button><p style="margin-top:22px;font-size:12px"><img src="icones/lencode.png" alt="" style="width:16px;height:16px;border-radius:4px;vertical-align:-3px"> Desenvolvido por <b>LenCode</b></p></div>`
}
function eventos() {
  const multi = E.dados.lojas.filter((l) => l.ativa).length > 1, lj = (id) => (multi ? ` · ${esc(nomeL(id))}` : '')
  const d = E.dados, lim7 = somaDias(ini(new Date()), -6).getTime(), out = []
  for (const v of d.vendas) if (noLoja(v) && v.status === 'concluida' && new Date(v.criada_em).getTime() >= lim7) out.push({ t: v.criada_em, k: '', ic: 'R$', ti: `Venda ${v.numero}`, tx: `${esc(nomeU(v.operador_id))}${lj(v.loja_id)}`, val: R(v.total_centavos) })
  for (const c of d.caixas) if (noLoja(c) && new Date(c.aberta_em).getTime() >= lim7) out.push({ t: c.aberta_em, k: 'g', ic: '✓', ti: 'Caixa aberto', tx: `${esc(nomeU(c.operador_id))}${lj(c.loja_id)}` })
  for (const c of d.caixas) if (noLoja(c) && c.fechada_em && new Date(c.fechada_em).getTime() >= lim7 && Math.abs(c.diferenca_centavos || 0) < cfg.lim.diferenca * 100) out.push({ t: c.fechada_em, k: 'g', ic: '✓', ti: 'Caixa fechado', tx: `${esc(nomeU(c.operador_id))} · sem diferença relevante` })
  for (const m of d.movs) if (noLoja(m) && new Date(m.criado_em).getTime() >= lim7 && !(m.tipo === 'sangria' && m.valor_centavos >= cfg.lim.sangria * 100) && !(m.tipo === 'despesa' && m.valor_centavos >= cfg.lim.despesa * 100)) out.push({ t: m.criado_em, k: '', ic: m.tipo === 'suprimento' ? '+' : '−', ti: { sangria: 'Sangria', despesa: 'Despesa', suprimento: 'Suprimento' }[m.tipo], tx: `${esc(nomeU(m.usuario_id))} · ${esc(m.motivo)}`, val: R(m.valor_centavos) })
  const al = alertas().map((x) => ({ t: x.t, k: x.g === 'g' ? 'r' : x.g === 'o' ? 'g' : 'y', ic: x.g === 'g' ? '✕' : x.g === 'o' ? '★' : '!', ti: x.ti, tx: x.tx, alerta: true }))
  const todos = [...out.map((x) => ({ ...x, k: x.k || 'b' })), ...al].sort((a, b) => new Date(b.t) - new Date(a.t))
  // venda cancelada aparece como alerta; não duplica a venda concluída (só canceladas têm status diferente)
  return todos
}
const diaRot = (t) => { const d = ini(t).getTime(), h = ini(new Date()).getTime(); return d === h ? 'Hoje' : d === h - 864e5 ? 'Ontem' : new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }) }
function viewVivo() {
  let ev = eventos(); if (E.filtro === 'alertas') ev = ev.filter((x) => x.alerta)
  ev = ev.slice(0, 80)
  let ult = '', html = ''
  for (const x of ev) {
    const r = diaRot(x.t); if (r !== ult) { html += `<div class="dia">${r}</div>`; ult = r }
    html += `<div class="ev"><div class="dot ${x.k}">${x.ic}</div><div class="c">${x.val ? `<span class="v">${x.val}</span>` : ''}<b>${esc(x.ti)}</b><small>${x.tx} · ${new Date(x.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div></div>`
  }
  return `<div class="filtro"><button class="${E.filtro === 'tudo' ? 'on' : ''}" data-f="tudo">Tudo</button><button class="${E.filtro === 'alertas' ? 'on' : ''}" data-f="alertas">Só alertas</button></div>
  <div class="tl">${html || '<div class="cart vazio">Nada por aqui nos últimos 7 dias.</div>'}</div>`
}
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
function desenhar() {
  const app = $('#app')
  if (!sess) { app.innerHTML = viewLogin(E.msg || ''); $('#ent').onclick = entrar; $('#se').onkeydown = (e) => e.key === 'Enter' && entrar(); return }
  const tit = { vivo: 'Ao vivo', inicio: 'Resumo', equipe: 'Equipe', lojas: 'Lojas', ajustes: 'Ajustes' }[E.aba]
  const nAl = E.dados ? alertas().filter((x) => new Date(x.t).getTime() > ls.get('visto', 0)).length : 0
  let corpo = ''
  if (E.erro === 'sessao') { sess = null; ls.set('sess', null); E.msg = 'Sua sessão expirou. Entre de novo.'; return desenhar() }
  if (E.erro) corpo = `<div class="cart"><div class="erro">${esc(E.erro)}</div><button class="btn" id="re">Tentar de novo</button></div>`
  else if (!E.dados) corpo = '<div class="cart vazio">Carregando…</div>'
  else corpo = { vivo: viewVivo, inicio: viewInicio, equipe: viewEquipe, lojas: viewLojas, ajustes: viewAjustes }[E.aba]()
  const lojas = E.dados?.lojas.filter((l) => l.ativa) || []
  let tot = ''
  if (E.dados) { const r = resumo(vendasPeriodo('hoje')); tot = `<div class="tots"><div><small>VENDAS HOJE</small><b>${R(r.total)}</b></div><div><small>PEDIDOS</small><b>${r.n}</b></div><div><small>TICKET</small><b>${R(r.ticket)}</b></div></div>` }
  const chipsP = E.aba === 'inicio' || E.aba === 'equipe'
  app.innerHTML = `<header class="hd"><div class="l"><img class="lg" src="icones/logo.png" alt="Saint Luiger"><div class="tt"><b>Saint Luiger</b><small>${E.carregando ? 'Atualizando…' : E.dados ? 'Atualizado às ' + E.dados.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}</small></div><div class="sp"></div><button class="ib" id="rec" aria-label="Atualizar">${ic('ref')}</button><button class="ib" data-a="vivo" data-alerta="1" aria-label="Alertas">${ic('bell')}${nAl ? `<span class="bolha">${nAl}</span>` : ''}</button><button class="ib" data-a="ajustes" aria-label="Ajustes">${ic('cog')}</button></div>${tot}</header>
  ${lojas.length > 1 && E.aba !== 'ajustes' && E.aba !== 'lojas' ? `<div class="chips"><button class="chip ${E.loja === 'todas' ? 'on' : ''}" data-l="todas">Todas as lojas</button>${lojas.map((l) => `<button class="chip ${E.loja === l.id ? 'on' : ''}" data-l="${l.id}">${esc(l.nome)}</button>`).join('')}</div>` : ''}
  ${chipsP ? `<div class="chips">${[['hoje', 'Hoje'], ['semana', '7 dias'], ['mes', 'Mês']].map(([k, n]) => `<button class="chip ${E.periodo === k ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}</div>` : ''}
  ${E.aba === 'ajustes' ? `<div class="ola"><h1>${tit}</h1></div>` : ''}
  <div class="corpo">${corpo}</div>
  <nav class="nav"><div>${[['vivo', ic('bell'), 'Ao vivo'], ['inicio', ic('home'), 'Resumo'], ['equipe', ic('users'), 'Equipe'], ['lojas', ic('tag'), 'Lojas']].map(([k, i, n]) => `<button data-a="${k}" class="${E.aba === k ? 'on' : ''}"><b>${i}</b>${n}</button>`).join('')}</div></nav>`
  app.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { E.aba = b.dataset.a; if (b.dataset.alerta) E.filtro = 'alertas'; if (E.aba === 'vivo') ls.set('visto', Date.now()); desenhar(); scrollTo(0, 0) }))
  app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { E.filtro = b.dataset.f; desenhar() }))
  app.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { E.periodo = b.dataset.p; desenhar() }))
  app.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { E.loja = b.dataset.l; desenhar() }))
  $('#rec').onclick = carregar
  const re = $('#re'); if (re) re.onclick = carregar
  app.querySelectorAll('[data-on]').forEach((i) => (i.onchange = () => { cfg.on[i.dataset.on] = i.checked; ls.set('cfg', cfg); salvarCfgNuvem() }))
  app.querySelectorAll('[data-lim]').forEach((i) => (i.onchange = () => { cfg.lim[i.dataset.lim] = Math.max(0, Number(i.value) || 0); ls.set('cfg', cfg); salvarCfgNuvem() }))
  const s = $('#sair'); if (s) s.onclick = () => { sess = null; ls.set('sess', null); E.dados = null; E.msg = ''; desenhar() }
  const n = $('#notif'); if (n) n.onclick = ativarAvisos
}
async function entrar() {
  const email = $('#em').value.trim(), senha = $('#se').value
  if (!email || !senha) return
  const b = $('#ent'); b.textContent = 'Entrando…'; b.disabled = true
  try { await auth({ email, password: senha }, 'password'); ls.set('email', email); E.msg = ''; desenhar(); carregar() }
  catch (e) { E.msg = e.message; desenhar() }
}
function avisarNovos() {
  if (ls.get('pushAtivo', false)) return // os avisos já chegam pelo servidor
  if (!E.dados || !('Notification' in window) || Notification.permission !== 'granted') return
  const visto = ls.get('avisado', 0), novos = alertas().filter((x) => new Date(x.t).getTime() > visto && x.ti !== 'Loja sem enviar dados' && !x.ti.startsWith('Meta') && !x.ti.startsWith('Estoque'))
  if (visto && novos.length) novos.slice(0, 3).forEach((x) => new Notification(x.ti, { body: x.tx.replace(/&[a-z#0-9]+;/g, ''), icon: 'icones/i192.png' }))
  ls.set('avisado', Date.now())
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
desenhar(); if (sess) carregar()
setInterval(() => { if (sess && !document.hidden && Date.now() - ls.get('ultimaCarga', 0) > 60000) carregar() }, 30000)
