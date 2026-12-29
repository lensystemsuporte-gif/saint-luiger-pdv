import type { Banco } from '../db/banco'
import { TABELAS_SYNC, type TabelaSync } from '../db/sync-tabelas'
import { transacao } from '../db/banco'
import type { ResultadoEnvio } from '../../shared/ipc'
import { lerConfig, gravarConfig, type Relogio } from './base'
import type { Http } from './nuvem'

const MAX_TENTATIVAS = 5

/** O que vem da nuvem para este computador (alterado em outro computador/loja). Na ordem das referências. */
const TABELAS_PULL: { nome: string; pk: string; cursor: 'atualizado_em' | 'criado_em'; versao: boolean; soNovos?: boolean; desdeDias?: number }[] = [
  { nome: 'categorias', pk: 'id', cursor: 'atualizado_em', versao: true },
  { nome: 'produtos', pk: 'id', cursor: 'atualizado_em', versao: true },
  { nome: 'produto_codigos_barras', pk: 'codigo', cursor: 'criado_em', versao: false },
  { nome: 'clientes', pk: 'id', cursor: 'atualizado_em', versao: true },
  { nome: 'chat_mensagens', pk: 'id', cursor: 'criado_em', versao: false },
  { nome: 'lancamentos', pk: 'id', cursor: 'atualizado_em', versao: true },
  // Entradas de estoque lançadas pelo app dos donos (a nuvem só mostra a este PC as da loja dele). Os daqui já existem e são ignorados.
  { nome: 'estoque_movimentos', pk: 'id', cursor: 'criado_em', versao: false, soNovos: true, desdeDias: 3 },
]

class ErroEnvio extends Error {
  constructor(msg: string, readonly transitorio: boolean) { super(msg) }
}

/**
 * Envia para a nuvem o que mudou aqui. A fila (sync_outbox) é alimentada por gatilhos do banco local, então
 * nada que grava dados precisa saber de sincronização. Cada item da fila só diz "esta linha mudou"; na hora de
 * enviar, lê-se o estado ATUAL da linha. Vários avisos da mesma linha viram um único envio.
 *
 * Falha de internet ou do servidor: para e tenta de novo no próximo ciclo (a ordem importa por causa das referências).
 * Falha definitiva (a nuvem recusou o dado): conta a tentativa; ao chegar a 5, o item fica "com problema" e a fila segue.
 */
export function criarSincronizacao(db: Banco, acesso: () => Promise<string | null>, agora: Relogio, op: { http: Http; url: string; chavePublica: string }, versaoApp = '') {
  let rodando = false
  let ultimoStatus = 0

  /** "Sinal de vida" para o painel técnico da LenCode: versão, fila, erros e hora da última venda. Nenhum valor de venda. */
  async function enviarStatus(token: string, erro: string): Promise<void> {
    if (Date.now() - ultimoStatus < 120_000) return
    const terminalId = lerConfig(db, 'terminal_id'), lojaId = lerConfig(db, 'terminal_loja_id')
    if (!terminalId || !lojaId) return
    ultimoStatus = Date.now()
    const c = contagens()
    const hoje = new Date(agora().getFullYear(), agora().getMonth(), agora().getDate()).toISOString()
    const v = db.prepare("SELECT MAX(criada_em) AS u, COALESCE(SUM(criada_em >= ?), 0) AS h FROM vendas WHERE status = 'concluida'").get(hoje) as { u: string | null; h: number }
    const prob = c.comProblema ? (db.prepare('SELECT erro FROM sync_outbox WHERE enviado_em IS NULL AND erro IS NOT NULL ORDER BY id DESC LIMIT 1').get() as { erro: string } | undefined)?.erro ?? '' : ''
    const corpo = { terminal_id: terminalId, loja_id: lojaId, versao: versaoApp, ultimo_contato: agora().toISOString(), pendentes: c.pendentes, com_problema: c.comProblema, ultimo_erro: (erro || prob).slice(0, 300) || null, ultima_venda: v.u, vendas_hoje: v.h, sistema: `${process.platform} ${process.arch}` }
    try {
      await op.http(`${op.url}/rest/v1/terminal_status?on_conflict=terminal_id`, { method: 'POST', headers: { apikey: op.chavePublica, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(corpo) })
    } catch { /* sem internet: tenta no próximo ciclo */ ultimoStatus = 0 }
  }

  const spec = new Map<string, TabelaSync>(TABELAS_SYNC.map((t) => [t.nome, t]))

  function linhaPara(t: TabelaSync, row: Record<string, unknown>): Record<string, unknown> {
    const o: Record<string, unknown> = { ...row }
    for (const b of t.bools ?? []) o[b] = o[b] === 1 || o[b] === true
    // Colunas novas (v13): só vão quando têm valor, para não travar se a nuvem ainda não tiver a coluna.
    for (const c of ['lote', 'validade', 'plu']) if (o[c] === null || o[c] === undefined) delete o[c]
    if (t.nome === 'usuarios') { o.falhas = 0; o.bloqueado_ate = null } // tentativas de PIN são locais de cada computador
    return o
  }

  async function chamar(token: string, metodo: string, caminho: string, corpo: unknown, prefer: string): Promise<void> {
    let r
    try {
      r = await op.http(`${op.url}/rest/v1/${caminho}`, {
        method: metodo,
        headers: { apikey: op.chavePublica, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: prefer },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      })
    } catch {
      throw new ErroEnvio('sem internet', true)
    }
    if (r.status >= 200 && r.status < 300) return
    const j = (await r.json().catch(() => ({}))) as { message?: string; code?: string }
    const msg = `${r.status}${j.code ? ` ${j.code}` : ''} ${j.message ?? ''}`.trim()
    throw new ErroEnvio(msg, r.status === 401 || r.status === 408 || r.status === 429 || r.status >= 500)
  }

  /**
   * Categoria com o mesmo nome criada em dois computadores (ex.: as categorias que vêm prontas na instalação).
   * A nuvem aceita só uma por nome: aqui adotamos a da nuvem e passamos os produtos daqui para ela.
   */
  function mesclarCategoria(nuvem: Record<string, unknown>, jaEmTransacao = false): boolean {
    const idNuvem = String(nuvem.id)
    const local = db.prepare('SELECT id FROM categorias WHERE lower(nome) = lower(?) AND excluido_em IS NULL AND id <> ?').get(String(nuvem.nome), idNuvem) as { id: string } | undefined
    if (!local) return false
    const t = agora().toISOString()
    const fazer = () => {
      db.prepare("UPDATE categorias SET nome = nome || ' #' || id WHERE id = ?").run(local.id)
      const existe = db.prepare('SELECT 1 FROM categorias WHERE id = ?').get(idNuvem)
      if (!existe) {
        const colunas = (db.prepare('PRAGMA table_info(categorias)').all() as { name: string }[]).map((c) => c.name).filter((c) => c in nuvem)
        const val = colunas.map((c) => { const v = nuvem[c]; return typeof v === 'string' && c.endsWith('_em') ? new Date(v).toISOString() : (v ?? null) }) as (string | number | null)[]
        db.prepare(`INSERT INTO categorias (${colunas.join(',')}) VALUES (${colunas.map(() => '?').join(',')})`).run(...val)
      }
      db.prepare('UPDATE produtos SET categoria_id = ?, atualizado_em = ?, versao = versao + 1 WHERE categoria_id = ?').run(idNuvem, t, local.id)
      db.prepare('DELETE FROM categorias WHERE id = ?').run(local.id)
      // A categoria da nuvem já está lá; a antiga daqui não existe mais.
      db.prepare("DELETE FROM sync_outbox WHERE enviado_em IS NULL AND entidade = 'categorias' AND entidade_id IN (?, ?)").run(idNuvem, local.id)
    }
    if (jaEmTransacao) fazer()
    else transacao(db, fazer)
    return true
  }

  const filtroPk = (t: TabelaSync, valores: string[]): string => t.pk.map((c, i) => `${c}=eq.${encodeURIComponent(valores[i])}`).join('&')

  async function enviarLinha(token: string, nome: string, entidadeId: string): Promise<'enviado' | 'ignorado'> {
    const t = spec.get(nome)
    if (!t) return 'ignorado'
    const valores = entidadeId.split('|')
    const ondePk = t.pk.map((c) => `${c} = ?`).join(' AND ')
    const row = db.prepare(`SELECT * FROM ${t.nome} WHERE ${ondePk}`).get(...valores) as Record<string, unknown> | undefined
    if (!row) {
      if (!t.apagavel) return 'ignorado'
      await chamar(token, 'DELETE', `${t.nome}?${filtroPk(t, valores)}`, undefined, 'return=minimal')
      return 'enviado'
    }
    if (t.onde && !db.prepare(`SELECT 1 AS x FROM ${t.nome} WHERE ${ondePk} AND (${t.onde})`).get(...valores)) return 'ignorado'
    const corpo = linhaPara(t, row)
    if (t.nome === 'categorias') {
      try { await chamar(token, 'POST', `categorias?on_conflict=id`, corpo, 'resolution=ignore-duplicates,return=minimal') } catch (e) {
        if (!(e instanceof ErroEnvio) || !e.message.includes('ux_categorias_nome')) throw e
        const r = await op.http(`${op.url}/rest/v1/categorias?select=*&excluido_em=is.null&nome=ilike.${encodeURIComponent(String(row.nome).replace(/[%*_\\]/g, (c) => '\\' + c))}`, { method: 'GET', headers: { apikey: op.chavePublica, Authorization: `Bearer ${token}` } })
        const achadas = r.status >= 200 && r.status < 300 ? ((await r.json()) as Record<string, unknown>[]) : []
        const igual = achadas.find((c) => String(c.nome).toLowerCase() === String(row.nome).toLowerCase())
        if (!igual || !mesclarCategoria(igual)) throw e
        return 'enviado'
      }
    }
    if (t.modo === 'mesclar') {
      await chamar(token, 'POST', `${t.nome}?on_conflict=${t.pk.join(',')}`, corpo, 'resolution=merge-duplicates,return=minimal')
      return 'enviado'
    }
    await chamar(token, 'POST', `${t.nome}?on_conflict=${t.pk.join(',')}`, corpo, 'resolution=ignore-duplicates,return=minimal')
    const versao = Number(row.versao ?? 1)
    if (t.versao && versao > 1) {
      // Só atualiza se a nuvem estiver numa versão mais antiga: reenviar a mesma coisa não dá erro nem sobrescreve algo mais novo.
      const resto = { ...corpo }
      for (const c of t.pk) delete resto[c]
      await chamar(token, 'PATCH', `${t.nome}?${filtroPk(t, valores)}&versao=lt.${versao}`, resto, 'return=minimal')
    }
    return 'enviado'
  }

  /** Um ciclo: envia o que está na fila (até `limite` linhas). Seguro chamar de tempos em tempos; nunca roda duas vezes ao mesmo tempo. */
  async function ciclo(limite = 300): Promise<ResultadoEnvio> {
    if (rodando) return { enviados: 0, ...contagens(), erro: '' }
    rodando = true
    let enviados = 0
    let erro = ''
    try {
      const token = await acesso()
      if (!token) return { enviados, ...contagens(), erro: 'Sem conexão com a nuvem.' }
      const marcar = db.prepare('UPDATE sync_outbox SET enviado_em = ?, erro = NULL WHERE enviado_em IS NULL AND entidade = ? AND entidade_id = ? AND id <= ?')
      const falha = db.prepare('UPDATE sync_outbox SET tentativas = tentativas + 1, erro = ? WHERE enviado_em IS NULL AND entidade = ? AND entidade_id = ? AND id <= ?')
      // Já sabemos resolver nomes de categoria repetidos: tenta de novo os que tinham travado por isso.
      db.prepare("UPDATE sync_outbox SET tentativas = 0 WHERE enviado_em IS NULL AND erro LIKE '%ux_categorias_nome%'").run()
      const fila = db.prepare(`SELECT entidade, entidade_id, MAX(id) AS ate, MIN(id) AS primeiro FROM sync_outbox
        WHERE enviado_em IS NULL AND tentativas < ${MAX_TENTATIVAS} GROUP BY entidade, entidade_id ORDER BY primeiro LIMIT ?`).all(limite) as { entidade: string; entidade_id: string; ate: number }[]
      for (const f of fila) {
        try {
          const r = await enviarLinha(token, f.entidade, f.entidade_id)
          marcar.run(agora().toISOString(), f.entidade, f.entidade_id, f.ate)
          if (r === 'enviado') enviados++
        } catch (e) {
          const x = e as ErroEnvio
          if (x.transitorio) { erro = x.message; break }
          falha.run(x.message.slice(0, 300), f.entidade, f.entidade_id, f.ate)
        }
      }
      if (enviados > 0) {
        gravarConfig(db, 'sync_ultimo_envio', agora().toISOString(), agora)
        // Recusas por "referência que ainda não existe na nuvem" (ex.: movimento de um produto que ainda não subiu): tenta de novo.
        db.prepare("UPDATE sync_outbox SET tentativas = 0 WHERE enviado_em IS NULL AND tentativas > 0 AND erro LIKE '%23503%'").run()
      }
      if (!erro) await enviarStatus(token, '')
    } finally {
      rodando = false
    }
    return { enviados, ...contagens(), erro }
  }


  /**
   * Traz da nuvem o que foi criado/alterado em outro computador: produtos, preços, categorias, códigos de barras e clientes.
   * Regras: só entra se a linha não existe aqui ou a nuvem tem versão MAIOR (nunca sobrescreve algo mais novo daqui);
   * o que entra não volta para a fila de envio; falha de internet só adia para o próximo ciclo.
   */
  async function puxar(): Promise<{ recebidos: number; erro: string }> {
    let recebidos = 0
    let erro = ''
    const token = await acesso()
    if (!token) return { recebidos, erro: 'Sem conexão com a nuvem.' }
    for (const t of TABELAS_PULL) {
      const chaveCursor = `pull_${t.nome}`
      let cursor = lerConfig(db, chaveCursor) ?? (t.desdeDias ? new Date(agora().getTime() - t.desdeDias * 864e5).toISOString() : '')
      try {
        for (let pagina = 0; pagina < 40; pagina++) {
          // Tabelas só de inclusão (estoque): na 1ª página relê os últimos 10 minutos, porque uma linha feita pelo
          // app do dono pode chegar com horário um pouco anterior ao da última venda já recebida. Repetidas são ignoradas.
          const desde = cursor && t.soNovos && pagina === 0 ? new Date(new Date(cursor).getTime() - 10 * 60000).toISOString() : cursor
          const filtro = desde ? `&${t.cursor}=gt.${encodeURIComponent(desde)}` : ''
          const r = await op.http(`${op.url}/rest/v1/${t.nome}?select=*&order=${t.cursor}.asc,${t.pk}.asc&limit=500${filtro}`, {
            method: 'GET', headers: { apikey: op.chavePublica, Authorization: `Bearer ${token}` },
          })
          if (r.status < 200 || r.status >= 300) { erro = `${t.nome}: ${r.status}`; break }
          const linhas = (await r.json()) as Record<string, unknown>[]
          if (!Array.isArray(linhas) || linhas.length === 0) break
          recebidos += aplicarLinhas(t, linhas)
          cursor = String(linhas[linhas.length - 1][t.cursor])
          gravarConfig(db, chaveCursor, cursor, agora)
          if (linhas.length < 500) break
        }
      } catch (e) {
        erro = e instanceof ErroEnvio ? e.message : `${t.nome}: ${(e as Error).message ?? e}`.slice(0, 160)
        break // internet caiu ou a ordem das referências falhou: tenta de novo no próximo ciclo
      }
    }
    if (recebidos > 0) gravarConfig(db, 'sync_ultimo_recebimento', agora().toISOString(), agora)
    return { recebidos, erro }
  }

  function aplicarLinhas(t: (typeof TABELAS_PULL)[number], linhas: Record<string, unknown>[]): number {
    const colunas = (db.prepare(`PRAGMA table_info(${t.nome})`).all() as { name: string }[]).map((c) => c.name)
    const bools = new Set(spec.get(t.nome)?.bools ?? [])
    let n = 0
    transacao(db, () => {
      const antes = (db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM sync_outbox').get() as { m: number }).m
      for (const l of linhas) {
        const pk = String(l[t.pk])
        if (t.nome === 'categorias' && !l.excluido_em && mesclarCategoria(l, true)) { n++; continue }
        if (t.versao) {
          const local = db.prepare(`SELECT versao FROM ${t.nome} WHERE ${t.pk} = ?`).get(pk) as { versao: number } | undefined
          if (local && Number(l.versao ?? 1) <= local.versao) continue
        }
        const o: Record<string, unknown> = {}
        for (const c of colunas) {
          if (!(c in l)) continue
          let v = l[c]
          if (bools.has(c)) v = v === true || v === 1 ? 1 : 0
          else if (typeof v === 'string' && c.endsWith('_em')) v = new Date(v).toISOString()
          o[c] = v ?? null
        }
        const cols = Object.keys(o)
        // UPSERT (não REPLACE): REPLACE apaga a linha antes, o que levaria junto os códigos de barras e travaria em vendas já feitas.
        const upd = cols.filter((c) => c !== t.pk).map((c) => `${c} = excluded.${c}`).join(', ')
        const r = db.prepare(`INSERT INTO ${t.nome} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(${t.pk}) DO ${upd && !t.soNovos ? 'UPDATE SET ' + upd : 'NOTHING'}`).run(...(cols.map((c) => o[c]) as (string | number | null)[]))
        if (!t.soNovos || Number(r.changes) > 0) n++
      }
      // O que veio da nuvem não precisa voltar para a nuvem.
      db.prepare('DELETE FROM sync_outbox WHERE id > ? AND entidade = ?').run(antes, t.nome)
    })
    return n
  }

  function contagens(): { pendentes: number; comProblema: number } {
    const p = db.prepare(`SELECT COALESCE(SUM(tentativas < ${MAX_TENTATIVAS}), 0) AS ok, COALESCE(SUM(tentativas >= ${MAX_TENTATIVAS}), 0) AS ruim FROM
      (SELECT DISTINCT entidade, entidade_id, tentativas FROM sync_outbox WHERE enviado_em IS NULL)`).get() as { ok: number; ruim: number }
    return { pendentes: p.ok, comProblema: p.ruim }
  }

  function ultimoEnvio(): string | null { return lerConfig(db, 'sync_ultimo_envio') }

  /** Itens que a nuvem recusou, para o dono/suporte ver o motivo. */
  function problemas(): { entidade: string; entidadeId: string; erro: string }[] {
    return (db.prepare(`SELECT entidade, entidade_id, erro FROM sync_outbox WHERE enviado_em IS NULL AND tentativas >= ${MAX_TENTATIVAS} GROUP BY entidade, entidade_id LIMIT 50`).all() as { entidade: string; entidade_id: string; erro: string | null }[])
      .map((p) => ({ entidade: p.entidade, entidadeId: p.entidade_id, erro: p.erro ?? '' }))
  }

  /** Tenta de novo os itens que ficaram "com problema" (depois de corrigir a causa). */
  function tentarDeNovo(): void { db.prepare('UPDATE sync_outbox SET tentativas = 0 WHERE enviado_em IS NULL AND tentativas >= ?').run(MAX_TENTATIVAS) }

  return { ciclo, puxar, contagens, ultimoEnvio, problemas, tentarDeNovo }
}
export type Sincronizacao = ReturnType<typeof criarSincronizacao>
