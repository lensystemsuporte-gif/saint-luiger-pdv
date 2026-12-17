import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Banco } from '../db/banco'
import { copiarBanco } from '../db/banco'
import type { InfoBackup, TipoBackup } from '../../shared/ipc'
import { lerConfig, gravarConfig, auditar, ErroNegocio, type Relogio } from './base'

/** Quantos backups recentes ficam guardados (automáticos, de fechamento e manuais). */
export const MANTER_BACKUPS = 30
/** Cópias de segurança tiradas antes de migrar ou restaurar: guardamos as 5 mais novas. */
const MANTER_SEGURANCA = 5

const PADRAO = /^saint-luiger-(\d{4})-(\d{2})-(\d{2})-(\d{6})-(auto|fechamento|manual)\.db$/
const SEGURANCA = /^antes-da-(migracao|restauracao)-.*\.db$/

const pad = (n: number): string => String(n).padStart(2, '0')
/** Data e hora LOCAIS: é o que a equipe vê no relógio do computador. */
export function carimbo(d: Date): { dia: string; hora: string } {
  return { dia: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hora: `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}` }
}

export const pastaBackups = (pastaDados: string): string => join(pastaDados, 'dados', 'backups')

/** Abre a cópia e confere se o SQLite a considera íntegra. Nunca confie num backup que não foi lido. */
export function conferirIntegridade(arquivo: string): boolean {
  let c: DatabaseSync | null = null
  try {
    c = new DatabaseSync(arquivo, { readOnly: true })
    const r = c.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined
    const temEmpresa = c.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'empresa'").get()
    return r?.integrity_check === 'ok' && !!temEmpresa
  } catch {
    return false
  } finally {
    c?.close()
  }
}

function infoDe(pasta: string, nome: string): InfoBackup | null {
  const m = PADRAO.exec(nome)
  const seg = SEGURANCA.exec(nome)
  if (!m && !seg) return null
  const st = statSync(join(pasta, nome))
  return { nome, tipo: m ? (m[5] as TipoBackup) : 'seguranca', tamanhoBytes: st.size, criadoEm: st.mtime.toISOString() }
}

export function listarBackups(pastaDados: string): InfoBackup[] {
  const pasta = pastaBackups(pastaDados)
  if (!existsSync(pasta)) return []
  return readdirSync(pasta)
    .map((n) => infoDe(pasta, n))
    .filter((x): x is InfoBackup => x !== null)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.nome.localeCompare(a.nome))
}

function limparAntigos(pastaDados: string): void {
  const todos = listarBackups(pastaDados)
  const pasta = pastaBackups(pastaDados)
  const remover = [...todos.filter((b) => b.tipo !== 'seguranca').slice(MANTER_BACKUPS), ...todos.filter((b) => b.tipo === 'seguranca').slice(MANTER_SEGURANCA)]
  for (const b of remover) rmSync(join(pasta, b.nome), { force: true })
}

export interface ResultadoBackup { backup: InfoBackup; extraErro: string | null }

/**
 * Tira um backup consistente (inclui o que ainda está no WAL), confere a cópia e só então apaga os mais antigos.
 * Se houver pasta extra configurada (pen drive, OneDrive…), copia para lá também; falha na extra não invalida o backup local.
 */
export function criarBackup(db: Banco, pastaDados: string, agora: Relogio, tipo: Exclude<TipoBackup, 'seguranca'>): ResultadoBackup {
  const { dia, hora } = carimbo(agora())
  const nome = `saint-luiger-${dia}-${hora}-${tipo}.db`
  const destino = join(pastaBackups(pastaDados), nome)
  copiarBanco(db, destino)
  if (!conferirIntegridade(destino)) {
    rmSync(destino, { force: true })
    throw new ErroNegocio('O backup saiu com defeito e foi descartado. Tente de novo; se repetir, chame o suporte.')
  }
  let extraErro: string | null = null
  const extra = lerConfig(db, 'backup_pasta_extra')
  if (extra) {
    try {
      mkdirSync(extra, { recursive: true })
      copyFileSync(destino, join(extra, nome))
    } catch {
      extraErro = 'Não consegui copiar para a pasta extra. Confira se o pen drive ou a pasta está disponível.'
    }
  }
  gravarConfig(db, 'backup_ultimo_em', agora().toISOString(), agora)
  limparAntigos(pastaDados)
  return { backup: infoDe(pastaBackups(pastaDados), nome) as InfoBackup, extraErro }
}

/** Já existe backup automático (ou de fechamento) feito hoje? */
export function temBackupDeHoje(pastaDados: string, agora: Relogio): boolean {
  const hoje = carimbo(agora()).dia
  return listarBackups(pastaDados).some((b) => b.tipo !== 'seguranca' && b.tipo !== 'manual' && b.nome.includes(`-${hoje}-`))
}

/** Faz o backup do dia se ainda não houve. Nunca lança: backup não pode derrubar o caixa. */
export function backupDoDiaSeFaltar(db: Banco, pastaDados: string, agora: Relogio, log: (s: string) => void = () => undefined): void {
  try {
    if (!temBackupDeHoje(pastaDados, agora)) {
      const r = criarBackup(db, pastaDados, agora, 'auto')
      log(`backup automático ${r.backup.nome}${r.extraErro ? ' (pasta extra falhou)' : ''}`)
    }
  } catch (e) {
    log(`backup automático falhou: ${(e as Error).message}`)
  }
}

export function definirPastaExtra(db: Banco, agora: Relogio, usuarioId: string, pasta: string | null): void {
  if (pasta) {
    mkdirSync(pasta, { recursive: true })
    const prova = join(pasta, '.saint-luiger-teste')
    writeFileSync(prova, 'ok')
    unlinkSync(prova)
  }
  gravarConfig(db, 'backup_pasta_extra', pasta ?? '', agora)
  auditar(db, agora, { usuarioId, acao: 'BACKUP_PASTA_EXTRA', detalhe: pasta ?? 'removida' })
}

const MARCADOR = (pastaDados: string): string => join(pastaDados, 'dados', 'restaurar.json')
const BANCO = (pastaDados: string): string => join(pastaDados, 'dados', 'saint-luiger.db')

/**
 * Passo 1 da restauração: confere o backup escolhido, guarda uma cópia do banco ATUAL e deixa um aviso para o próximo início.
 * A troca do arquivo só acontece com o programa fechado (passo 2), nunca com o banco aberto.
 */
export function prepararRestauracao(db: Banco, pastaDados: string, agora: Relogio, usuarioId: string, nome: string): void {
  if (basename(nome) !== nome || !(PADRAO.test(nome) || SEGURANCA.test(nome))) throw new ErroNegocio('Backup inválido.')
  const arquivo = join(pastaBackups(pastaDados), nome)
  if (!existsSync(arquivo)) throw new ErroNegocio('Esse backup não existe mais.')
  if (!conferirIntegridade(arquivo)) throw new ErroNegocio('Esse backup está danificado e não pode ser restaurado.')
  const { dia, hora } = carimbo(agora())
  copiarBanco(db, join(pastaBackups(pastaDados), `antes-da-restauracao-${dia}-${hora}.db`))
  limparAntigos(pastaDados)
  writeFileSync(MARCADOR(pastaDados), JSON.stringify({ arquivo: nome, pedidoEm: agora().toISOString() }))
  auditar(db, agora, { usuarioId, acao: 'BACKUP_RESTAURACAO_PEDIDA', detalhe: nome })
}

export type ResultadoRestauracao = { aplicada: false } | { aplicada: true; arquivo: string } | { aplicada: false; erro: string }

/** Passo 2: chamado ANTES de abrir o banco. Troca o arquivo e apaga os restos do WAL. */
export function aplicarRestauracaoPendente(pastaDados: string): ResultadoRestauracao {
  const marcador = MARCADOR(pastaDados)
  if (!existsSync(marcador)) return { aplicada: false }
  try {
    const { arquivo } = JSON.parse(readFileSync(marcador, 'utf8')) as { arquivo: string }
    if (basename(arquivo) !== arquivo) throw new Error('nome inválido')
    const origem = join(pastaBackups(pastaDados), arquivo)
    if (!conferirIntegridade(origem)) throw new Error('backup danificado ou ausente')
    const alvo = BANCO(pastaDados)
    for (const sufixo of ['-wal', '-shm']) rmSync(alvo + sufixo, { force: true })
    copyFileSync(origem, alvo)
    return { aplicada: true, arquivo }
  } catch (e) {
    return { aplicada: false, erro: (e as Error).message }
  } finally {
    rmSync(marcador, { force: true })
  }
}
