import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { abrirEMigrar } from '../src/main/db/banco'
import { configuracaoInicial } from '../src/main/servicos/setup'
import { aplicarRestauracaoPendente, backupDoDiaSeFaltar, conferirIntegridade, criarBackup, listarBackups, MANTER_BACKUPS, pastaBackups, prepararRestauracao, temBackupDeHoje } from '../src/main/servicos/backup'
import { definirPastaExtra } from '../src/main/servicos/backup'
import { criarRelogio, DADOS_VALIDOS } from './ajuda'

const pastas: string[] = []
function ambiente() {
  const pasta = mkdtempSync(join(tmpdir(), 'sl-bkp-'))
  pastas.push(pasta)
  const relogio = criarRelogio('2026-12-14T15:00:00.000Z')
  const caminho = join(pasta, 'dados', 'saint-luiger.db')
  const db = abrirEMigrar(caminho, relogio.agora)
  configuracaoInicial(db, relogio.agora, DADOS_VALIDOS)
  const admin = (db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }).id
  return { pasta, relogio, caminho, db, admin }
}
afterEach(() => { while (pastas.length) rmSync(pastas.pop()!, { recursive: true, force: true }) })
const DIA = 24 * 3600 * 1000

describe('backup', () => {
  it('cria uma cópia íntegra, com nome claro, e ela aparece na lista', () => {
    const { db, pasta, relogio } = ambiente()
    const r = criarBackup(db, pasta, relogio.agora, 'manual')
    expect(r.backup.nome).toMatch(/^saint-luiger-2026-12-\d{2}-\d{6}-manual\.db$/)
    expect(r.extraErro).toBeNull()
    expect(conferirIntegridade(join(pastaBackups(pasta), r.backup.nome))).toBe(true)
    expect(listarBackups(pasta).map((b) => b.tipo)).toEqual(['manual'])
    db.close()
  })

  it('o backup do dia só é feito uma vez por dia', () => {
    const { db, pasta, relogio } = ambiente()
    expect(temBackupDeHoje(pasta, relogio.agora)).toBe(false)
    backupDoDiaSeFaltar(db, pasta, relogio.agora)
    backupDoDiaSeFaltar(db, pasta, relogio.agora)
    expect(listarBackups(pasta)).toHaveLength(1)
    expect(temBackupDeHoje(pasta, relogio.agora)).toBe(true)
    relogio.avancar(DIA)
    backupDoDiaSeFaltar(db, pasta, relogio.agora)
    expect(listarBackups(pasta)).toHaveLength(2)
    db.close()
  })

  it('backup manual não conta como o do dia (o automático ainda acontece)', () => {
    const { db, pasta, relogio } = ambiente()
    criarBackup(db, pasta, relogio.agora, 'manual')
    expect(temBackupDeHoje(pasta, relogio.agora)).toBe(false)
    db.close()
  })

  it('guarda só os mais recentes', () => {
    const { db, pasta, relogio } = ambiente()
    for (let i = 0; i < MANTER_BACKUPS + 5; i++) { criarBackup(db, pasta, relogio.agora, 'auto'); relogio.avancar(DIA) }
    const lista = listarBackups(pasta)
    expect(lista).toHaveLength(MANTER_BACKUPS)
    expect(lista.map((b) => b.nome).some((n) => n.includes('2026-12-14-'))).toBe(false)
    db.close()
  })

  it('copia também para a pasta extra e avisa (sem falhar) quando ela não está disponível', () => {
    const { db, pasta, relogio, admin } = ambiente()
    const extra = join(pasta, 'pendrive')
    definirPastaExtra(db, relogio.agora, admin, extra)
    const r = criarBackup(db, pasta, relogio.agora, 'manual')
    expect(existsSync(join(extra, r.backup.nome))).toBe(true)
    expect(r.extraErro).toBeNull()
    // Pasta extra impossível (um "arquivo" no lugar da pasta): o backup local continua valendo.
    const arquivo = join(pasta, 'arquivo.txt'); writeFileSync(arquivo, 'x')
    db.prepare("UPDATE config SET valor = ? WHERE chave = 'backup_pasta_extra'").run(join(arquivo, 'dentro'))
    relogio.avancar(1000)
    const r2 = criarBackup(db, pasta, relogio.agora, 'manual')
    expect(r2.extraErro).toMatch(/pasta extra/)
    expect(existsSync(join(pastaBackups(pasta), r2.backup.nome))).toBe(true)
    db.close()
  })

  it('arquivo danificado não passa na conferência nem é restaurado', () => {
    const { db, pasta, relogio, admin } = ambiente()
    const nome = 'saint-luiger-2026-12-14-120000-manual.db'
    criarBackup(db, pasta, relogio.agora, 'manual')
    writeFileSync(join(pastaBackups(pasta), nome), 'isto não é um banco de dados')
    expect(conferirIntegridade(join(pastaBackups(pasta), nome))).toBe(false)
    expect(() => prepararRestauracao(db, pasta, relogio.agora, admin, nome)).toThrow(/danificado/)
    db.close()
  })

  it('restaura um backup: volta o estado antigo, guarda o atual e limpa o aviso', () => {
    const { db, pasta, relogio, admin, caminho } = ambiente()
    const marca = (n: string) => db.prepare("INSERT INTO config (chave, valor, atualizado_em) VALUES (?, 'x', ?) ON CONFLICT(chave) DO UPDATE SET valor = 'x'").run(n, relogio.agora().toISOString())
    marca('estado_antigo')
    const b = criarBackup(db, pasta, relogio.agora, 'manual').backup
    relogio.avancar(60_000)
    marca('estado_novo')
    prepararRestauracao(db, pasta, relogio.agora, admin, b.nome)
    expect(existsSync(join(pasta, 'dados', 'restaurar.json'))).toBe(true)
    expect(listarBackups(pasta).some((x) => x.tipo === 'seguranca')).toBe(true)
    db.close()

    expect(aplicarRestauracaoPendente(pasta)).toEqual({ aplicada: true, arquivo: b.nome })
    expect(existsSync(join(pasta, 'dados', 'restaurar.json'))).toBe(false)
    const novo = abrirEMigrar(caminho, relogio.agora)
    const tem = (n: string) => !!novo.prepare('SELECT 1 AS x FROM config WHERE chave = ?').get(n)
    expect(tem('estado_antigo')).toBe(true)
    expect(tem('estado_novo')).toBe(false)
    novo.close()
    // E a cópia de segurança do estado "novo" permite desfazer a restauração.
    const seg = listarBackups(pasta).find((x) => x.tipo === 'seguranca')!
    const cp = new DatabaseSync(join(pastaBackups(pasta), seg.nome))
    expect(cp.prepare("SELECT 1 AS x FROM config WHERE chave = 'estado_novo'").get()).toBeTruthy()
    cp.close()
  })

  it('não aceita nomes de arquivo fora da pasta de backups', () => {
    const { db, pasta, relogio, admin, caminho } = ambiente()
    for (const nome of ['../dados/saint-luiger.db', '..\\x.db', 'qualquer.db', '/etc/passwd']) {
      expect(() => prepararRestauracao(db, pasta, relogio.agora, admin, nome)).toThrow(/inválido/)
    }
    db.close()
    // Marcador adulterado: não troca nada e o aviso é apagado.
    writeFileSync(join(pasta, 'dados', 'restaurar.json'), JSON.stringify({ arquivo: '../saint-luiger.db' }))
    const antes = readdirSync(join(pasta, 'dados')).sort()
    const r = aplicarRestauracaoPendente(pasta)
    expect(r.aplicada).toBe(false)
    expect(existsSync(join(pasta, 'dados', 'restaurar.json'))).toBe(false)
    expect(existsSync(caminho)).toBe(true)
    expect(readdirSync(join(pasta, 'dados')).sort().filter((n) => n !== 'restaurar.json')).toEqual(antes.filter((n) => n !== 'restaurar.json'))
  })

  it('sem restauração pendente não faz nada', () => {
    const { pasta, db } = ambiente()
    db.close()
    expect(aplicarRestauracaoPendente(pasta)).toEqual({ aplicada: false })
  })
})
