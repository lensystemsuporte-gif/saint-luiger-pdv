// Painel do dono - Sorvetes Saint Luiger. Só LÊ dados da nuvem (Supabase) com a conta de administrador.
// Usa apenas a URL e a chave PÚBLICA. Nunca coloque aqui a service_role nem senha do banco.
const URL_BASE = 'https://edmtrzyjveslhaqbwsor.supabase.co'
const CHAVE = 'sb_publishable_fQpXxdDzWyQXpsbuP3elnA_VAcQf9zv'
const $ = (s) => document.querySelector(s)
const R = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } }

const PADRAO = {
  on: { caixa_diferenca: true, sangria_alta: true, despesa_alta: true, desconto_alto: true, venda_cancelada: true, pin: true, fora_horario: true, perda: true, meta: true, sem_comunicar: true },
  lim: { diferenca: 5, sangria: 200, despesa: 100, desconto: 20, horaIni: 6, horaFim: 22, horasSemDados: 30 }
}
let cfg = { on: { ...PADRAO.on, ...(ls.get('cfg', {}).on || {}) }, lim: { ...PADRAO.lim, ...(ls.get('cfg', {}).lim || {}) } }
const E = { aba: 'inicio', periodo: 'hoje', loja: 'todas', dados: null, carregando: false, erro: '' }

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
    const emb = `vendas!inner(criada_em,status,loja_id)&vendas.criada_em=gte.${de}&vendas.status=eq.concluida`
    const [lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit] = await Promise.all([
      get('lojas?select=id,nome,meta_mensal_centavos,ativa&excluido_em=is.null'),
      get('usuarios?select=id,nome,perfil_id,loja_id,ativo'),
      get(`vendas?select=id,loja_id,operador_id,criada_em,total_centavos,desconto_centavos,status,numero,motivo_cancelamento,atualizado_em&criada_em=gte.${de}&order=criada_em.desc`),
      get(`venda_pagamentos?select=forma,valor_centavos,${emb}`),
      get(`venda_itens?select=nome,qtd_milli,total_centavos,${emb}`),
      get(`caixa_sessoes?select=id,loja_id,operador_id,aberta_em,fechada_em,diferenca_centavos,atualizado_em&aberta_em=gte.${de}&order=aberta_em.desc`),
      get(`caixa_movimentos?select=id,loja_id,tipo,valor_centavos,motivo,usuario_id,criado_em&criado_em=gte.${de}&order=criado_em.desc`),
      get(`estoque_movimentos?select=id,loja_id,produto_id,qtd_milli,motivo,usuario_id,criado_em&tipo=eq.perda&criado_em=gte.${de}&order=criado_em.desc`),
      get(`auditoria?select=id,data,usuario_id,loja_id,acao,detalhe&acao=in.(LOGIN_FALHA,LOGIN_BLOQUEADO)&data=gte.${de}&order=data.desc`)
    ])
    E.dados = { lojas, usuarios, vendas, pagtos, itens, caixas, movs, perdas, audit, em: new Date() }
    ls.set('ultimaCarga', Date.now())
  } catch (e) { E.erro = e.message === 'sessao' ? 'sessao' : e.message || 'Erro ao carregar.' }
  E.carregando = false; desenhar(); avisarNovos()
}

// ---------- cálculo ----------
const nomeU = (id) => E.dados.usuarios.find((u) => u.id === id)?.nome || 'Funcionário'
const nomeL = (id) => E.dados.lojas.find((l) => l.id === id)?.nome || 'Loja'
const noLoja = (x) => E.loja === 'todas' || x.loja_id === E.loja
function vendasPeriodo(p = E.periodo) { const i = inicioPeriodo(p).getTime(); return E.dados.vendas.filter((v) => noLoja(v) && new Date(v.criada_em).getTime() >= i) }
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
  return `<div class="grade">
  <div class="cart"><div class="rot">Vendas</div><div class="val v">${R(r.total)}</div></div>
  <div class="cart"><div class="rot">Nº de vendas</div><div class="val">${r.n}</div></div>
  <div class="cart"><div class="rot">Ticket médio</div><div class="val">${R(r.ticket)}</div></div>
  <div class="cart"><div class="rot">Canceladas / descontos</div><div class="val">${r.canc} <small style="font-size:13px;color:var(--s)">· ${R(r.desc)}</small></div></div></div>
  ${meta ? `<div class="cart" style="margin-top:12px"><div class="rot">Meta do mês · ${pct}%</div><div class="val" style="font-size:18px">${R(tm)} <small style="color:var(--s);font-size:13px">de ${R(meta)}</small></div><div class="barra r" style="margin-top:8px"><i style="width:${pct}%"></i></div></div>` : ''}
  <h2>${E.periodo === 'hoje' ? 'Vendas por hora' : 'Vendas por dia'}</h2><div class="cart">${grafico()}</div>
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
  return `<h2>Alertas dos últimos 7 dias</h2>${a.length ? a.map((x) => `<div class="al ${x.g}"><div><b>${esc(x.ti)}</b><span>${x.tx}</span><span>${hhmm(x.t)}</span></div></div>`).join('') : '<div class="cart vazio">Tudo tranquilo. Nenhum alerta. 🎉</div>'}`
}
const NOMES = { caixa_diferenca: 'Caixa fechado com diferença', sangria_alta: 'Sangria acima do limite', despesa_alta: 'Despesa acima do limite', desconto_alto: 'Desconto acima do limite', venda_cancelada: 'Venda cancelada', pin: 'PIN errado / bloqueio', fora_horario: 'Caixa aberto fora do horário', perda: 'Perda de estoque', meta: 'Meta do mês batida', sem_comunicar: 'Loja sem enviar dados' }
function viewAjustes() {
  const L = cfg.lim, lim = { caixa_diferenca: ['diferenca', 'R$'], sangria_alta: ['sangria', 'R$'], despesa_alta: ['despesa', 'R$'], desconto_alto: ['desconto', 'R$'], sem_comunicar: ['horasSemDados', 'horas'] }
  return `<h2>Notificações (liga e desliga)</h2><div class="cart">${Object.keys(NOMES).map((k) => `<div class="tg"><label for="on_${k}">${NOMES[k]}</label>${lim[k] ? `<input type="number" min="0" data-lim="${lim[k][0]}" value="${L[lim[k][0]]}" aria-label="limite"><span class="rot">${lim[k][1]}</span>` : ''}<input type="checkbox" id="on_${k}" data-on="${k}" ${cfg.on[k] ? 'checked' : ''}></div>`).join('')}
  <div class="tg"><label>Caixa fora do horário (abre antes / fecha depois)</label><input type="number" data-lim="horaIni" value="${L.horaIni}"><input type="number" data-lim="horaFim" value="${L.horaFim}"></div></div>
  <div class="cart rot" style="line-height:1.5">Os avisos aparecem aqui e, com o app aberto, também como notificação do celular. Avisos com o app fechado exigem um passo extra (próxima etapa).<br>Conta: ${esc(sess?.email || '')}</div>
  <button class="btn s" id="notif">Ativar notificações neste celular</button><div style="height:10px"></div><button class="btn s" id="sair">Sair</button>`
}
function viewLogin(msg = '') {
  return `<div class="login"><img class="logo" src="icones/logo.png" alt="Saint Luiger"><h1>Painel do Dono</h1><p>Sorvetes Saint Luiger</p>${msg ? `<div class="erro">${esc(msg)}</div>` : ''}<input id="em" type="email" placeholder="E-mail do administrador" autocomplete="username" value="${esc(sess?.email || ls.get('email', ''))}"><input id="se" type="password" placeholder="Senha" autocomplete="current-password"><button class="btn" id="ent">Entrar</button><p style="margin-top:22px;font-size:12px"><img src="icones/lencode.png" alt="" style="width:16px;height:16px;border-radius:4px;vertical-align:-3px"> Desenvolvido por <b>LenCode</b></p></div>`
}
function desenhar() {
  const app = $('#app')
  if (!sess) { app.innerHTML = viewLogin(E.msg || ''); $('#ent').onclick = entrar; $('#se').onkeydown = (e) => e.key === 'Enter' && entrar(); return }
  const tit = { inicio: 'Resumo', alertas: 'Alertas', equipe: 'Equipe', ajustes: 'Ajustes' }[E.aba]
  const nAl = E.dados ? alertas().filter((x) => new Date(x.t).getTime() > ls.get('visto', 0)).length : 0
  let corpo = ''
  if (E.erro === 'sessao') { sess = null; ls.set('sess', null); E.msg = 'Sua sessão expirou. Entre de novo.'; return desenhar() }
  if (E.erro) corpo = `<div class="cart"><div class="erro">${esc(E.erro)}</div><button class="btn" id="re">Tentar de novo</button></div>`
  else if (!E.dados) corpo = '<div class="cart vazio">Carregando…</div>'
  else corpo = E.aba === 'inicio' ? viewInicio() : E.aba === 'equipe' ? viewEquipe() : E.aba === 'alertas' ? viewAlertas() : viewAjustes()
  const lojas = E.dados?.lojas.filter((l) => l.ativa) || []
  app.innerHTML = `<div class="topo"><div class="linha"><img class="logo" src="icones/logo.png" alt=""><div><h1>${tit}</h1><small>${E.carregando ? 'Atualizando…' : E.dados ? 'Atualizado às ' + E.dados.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}</small></div><div class="sp"></div><button class="ic" id="rec" aria-label="Atualizar">⟳</button></div>
  ${E.aba !== 'ajustes' && E.aba !== 'alertas' ? `<div class="chips">${[['hoje', 'Hoje'], ['semana', '7 dias'], ['mes', 'Mês']].map(([k, n]) => `<button class="chip ${E.periodo === k ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}${lojas.length > 1 ? `<button class="chip ${E.loja === 'todas' ? 'on' : ''}" data-l="todas">Todas as lojas</button>${lojas.map((l) => `<button class="chip ${E.loja === l.id ? 'on' : ''}" data-l="${l.id}">${esc(l.nome)}</button>`).join('')}` : ''}</div>` : '<div style="height:6px"></div>'}</div>
  <div class="corpo">${corpo}</div>
  <nav class="nav"><div>${[['inicio', '🏠', 'Início'], ['alertas', '🔔', 'Alertas'], ['equipe', '👥', 'Equipe'], ['ajustes', '⚙️', 'Ajustes']].map(([k, i, n]) => `<button data-a="${k}" class="${E.aba === k ? 'on' : ''}"><b>${i}</b>${n}${k === 'alertas' && nAl ? `<span class="bolha">${nAl}</span>` : ''}</button>`).join('')}</div></nav>`
  app.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { E.aba = b.dataset.a; if (E.aba === 'alertas') ls.set('visto', Date.now()); desenhar(); scrollTo(0, 0) }))
  app.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { E.periodo = b.dataset.p; desenhar() }))
  app.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { E.loja = b.dataset.l; desenhar() }))
  $('#rec').onclick = carregar
  const re = $('#re'); if (re) re.onclick = carregar
  app.querySelectorAll('[data-on]').forEach((i) => (i.onchange = () => { cfg.on[i.dataset.on] = i.checked; ls.set('cfg', cfg) }))
  app.querySelectorAll('[data-lim]').forEach((i) => (i.onchange = () => { cfg.lim[i.dataset.lim] = Math.max(0, Number(i.value) || 0); ls.set('cfg', cfg) }))
  const s = $('#sair'); if (s) s.onclick = () => { sess = null; ls.set('sess', null); E.dados = null; E.msg = ''; desenhar() }
  const n = $('#notif'); if (n) n.onclick = async () => { if (!('Notification' in window)) return alert('Este navegador não suporta notificações.'); const r = await Notification.requestPermission(); alert(r === 'granted' ? 'Notificações ativadas neste celular.' : 'Notificações não permitidas.') }
}
async function entrar() {
  const email = $('#em').value.trim(), senha = $('#se').value
  if (!email || !senha) return
  const b = $('#ent'); b.textContent = 'Entrando…'; b.disabled = true
  try { await auth({ email, password: senha }, 'password'); ls.set('email', email); E.msg = ''; desenhar(); carregar() }
  catch (e) { E.msg = e.message; desenhar() }
}
function avisarNovos() {
  if (!E.dados || !('Notification' in window) || Notification.permission !== 'granted') return
  const visto = ls.get('avisado', 0), novos = alertas().filter((x) => new Date(x.t).getTime() > visto && x.ti !== 'Loja sem enviar dados' && !x.ti.startsWith('Meta'))
  if (visto && novos.length) novos.slice(0, 3).forEach((x) => new Notification(x.ti, { body: x.tx.replace(/&[a-z#0-9]+;/g, ''), icon: 'icones/i192.png' }))
  ls.set('avisado', Date.now())
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
desenhar(); if (sess) carregar()
setInterval(() => { if (sess && !document.hidden && Date.now() - ls.get('ultimaCarga', 0) > 60000) carregar() }, 30000)
