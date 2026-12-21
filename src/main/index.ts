import { imprimirDireto } from './impressao-direta'
import { montarEscPos } from '../core/escpos'
import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, shell } from 'electron'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { abrirEMigrar } from './db/banco'
import { aplicarRestauracaoPendente, backupDoDiaSeFaltar } from './servicos/backup'
import { criarHandlers, registrarIpc } from './ipc'
import { autoUpdater } from 'electron-updater'
import { criarAtualizacao } from './servicos/atualizacao'
import type { Impressora } from './servicos/fechamentos'
import { NUVEM } from '../shared/nuvem'
import { semearCategorias } from './servicos/produtos'
import { garantirPermissoesDoAdmin } from './servicos/permissoes'

const t0 = Date.now()
const dev = !app.isPackaged
// Dá para apontar outra pasta de dados (útil para testes): SAINT_LUIGER_DADOS=C:\caminho
if (process.env.SAINT_LUIGER_DADOS) app.setPath('userData', process.env.SAINT_LUIGER_DADOS)

if (!app.requestSingleInstanceLock()) app.quit()

let janela: BrowserWindow | null = null
// Um erro inesperado nunca pode fechar o caixa: grava no registro e segue.
process.on('uncaughtException', (e) => registrarGlobal(`erro inesperado: ${(e as Error)?.stack?.split('\n').slice(0, 4).join(' | ') ?? String(e)}`))
process.on('unhandledRejection', (e) => registrarGlobal(`promessa recusada: ${(e as Error)?.message ?? String(e)}`))
/** Tempos de abertura em userData/logs/sistema.log (ajuda a achar o que demora). */
let registrarGlobal: (linha: string) => void = () => undefined
const marca = (nome: string): void => registrarGlobal(`abertura: ${nome} em ${Date.now() - t0} ms`)

function criarJanela(): void {
  janela = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Saint Luiger PDV',
    icon: join(__dirname, '../../resources/icon.png'),
    backgroundColor: '#F4F5FA',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  // Se a tela travar ou cair, o programa recarrega em vez de fechar (a venda em andamento fica no banco, não na tela).
  janela.webContents.on('render-process-gone', (_e, d) => { registrarGlobal(`tela caiu: ${d.reason} (código ${d.exitCode})`); if (d.reason !== 'clean-exit' && janela && !janela.isDestroyed()) setTimeout(() => janela?.reload(), 500) })
  janela.on('unresponsive', () => registrarGlobal('tela sem resposta'))
  janela.once('ready-to-show', () => { if (janela && !janela.isDestroyed()) janela.show(); marca('janela visível') })
  janela.webContents.once('did-finish-load', () => marca('tela carregada'))
  janela.on('closed', () => { janela = null })
  // Nada de abrir sites dentro do programa nem navegar para fora.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  janela.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !(dev && url.startsWith(process.env.ELECTRON_RENDERER_URL ?? '\0'))) e.preventDefault()
  })
  if (dev && process.env.ELECTRON_RENDERER_URL) janela.loadURL(process.env.ELECTRON_RENDERER_URL)
  else janela.loadFile(join(__dirname, '../renderer/index.html'))
}

/** Imprime pelo driver do Windows (Epson TM-T20 etc.). Com SAINT_LUIGER_IMPRESSAO_ARQUIVO, só grava o cupom num arquivo (usado nos testes). */
const impressora: Impressora = {
  listar: async () => {
    if (process.env.SAINT_LUIGER_IMPRESSAO_ARQUIVO) return ['Impressora de teste']
    const w = janela && !janela.isDestroyed() ? janela : BrowserWindow.getAllWindows()[0]
    return w ? (await w.webContents.getPrintersAsync()).map((p) => p.name) : []
  },
  imprimir: (html, nome, larguraMm = 80, extra) =>
    new Promise<void>((resolve, reject) => {
      if (process.env.SAINT_LUIGER_IMPRESSAO_ARQUIVO) {
        writeFileSync(process.env.SAINT_LUIGER_IMPRESSAO_ARQUIVO, html)
        if (extra?.direta) writeFileSync(process.env.SAINT_LUIGER_IMPRESSAO_ARQUIVO + '.bin', montarEscPos(extra.linhas))
        return resolve()
      }
      // Térmica: manda o texto direto (ESC/POS) — só o papel necessário e corte no final.
      if (extra?.direta && nome) return void imprimirDireto(nome, montarEscPos(extra.linhas), extra.titulo).then(resolve, reject)
      const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } })
      w.webContents.once('did-fail-load', (_e, _c, descricao) => { w.destroy(); reject(new Error(descricao)) })
      w.webContents.once('did-finish-load', () => {
        // Papel de bobina (80 ou 58 mm): largura fixa e altura = número de linhas do cupom (senão o driver usa uma folha grande).
        const b58 = larguraMm === 58
        const nLinhas = (html.match(/\n/g) ?? []).length + 1
        const alturaMicrons = Math.max(60_000, Math.round((nLinhas * (b58 ? 3.31 : 3.64) + 14) * 1000))
        w.webContents.print({ silent: !!nome, deviceName: nome ?? undefined, printBackground: false, margins: { marginType: 'none' }, pageSize: { width: b58 ? 58_000 : 80_000, height: alturaMicrons } }, (ok, motivo) => {
          // Fechar a janela de impressão DENTRO do retorno do print derruba o programa em alguns Windows: fecha depois.
          setTimeout(() => { if (!w.isDestroyed()) w.destroy() }, 1500)
          // Quem fecha a janela de impressão do Windows não está errando nada.
          if (ok || motivo === 'cancelled' || motivo === 'Print job canceled') resolve()
          else reject(new Error(motivo))
        })
      })
      void w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    }),
}

app.whenReady().then(() => {
  if (!dev) Menu.setApplicationMenu(null)
  try {
    const pastaDados = app.getPath('userData')
    const registrar = (linha: string): void => {
      try {
        const pasta = join(pastaDados, 'logs')
        mkdirSync(pasta, { recursive: true })
        appendFileSync(join(pasta, 'sistema.log'), `${new Date().toISOString()} ${linha}\n`)
      } catch { /* log nunca pode derrubar o caixa */ }
    }
    registrarGlobal = registrar
    marca('app pronto')
    // Se alguém pediu para restaurar um backup, a troca acontece agora, antes de o banco ser aberto.
    const restauracao = aplicarRestauracaoPendente(pastaDados)
    if (restauracao.aplicada) registrar(`backup restaurado: ${restauracao.arquivo}`)
    else if ('erro' in restauracao) registrar(`restauração falhou: ${restauracao.erro}`)
    const caminho = join(pastaDados, 'dados', 'saint-luiger.db')
    const db = abrirEMigrar(caminho)
    marca('banco aberto')
    garantirPermissoesDoAdmin(db)
    // O backup do dia e a semeadura de categorias esperam a tela aparecer (não seguram a abertura).
    setTimeout(() => {
      backupDoDiaSeFaltar(db, pastaDados, () => new Date(), registrar)
      // Instalações antigas (0.3.x) ganham as categorias das plaquinhas; só acontece uma vez e só se já houver loja configurada.
      if (db.prepare('SELECT 1 AS x FROM empresa').get()) semearCategorias(db, () => new Date())
      marca('backup e categorias')
    }, 4000).unref()
    // Se o programa ficar dias aberto, garante um backup por dia.
    setInterval(() => backupDoDiaSeFaltar(db, pastaDados, () => new Date(), registrar), 60 * 60 * 1000).unref()
    // Atualização automática só no programa instalado (em desenvolvimento não há o que baixar).
    const atualizacao = criarAtualizacao(dev || process.env.SAINT_LUIGER_SEM_ATUALIZACAO ? null : autoUpdater, undefined, (linha) => {
      try {
        const pasta = join(app.getPath('userData'), 'logs')
        mkdirSync(pasta, { recursive: true })
        appendFileSync(join(pasta, 'atualizacao.log'), `${new Date().toISOString()} ${linha}\n`)
      } catch { /* log nunca pode derrubar o caixa */ }
    }, 90_000)
    registrarIpc(ipcMain, criarHandlers(db, app.getVersion(), undefined, atualizacao, {
      pastaDados,
      log: registrar,
      impressora,
      nuvem: {
        url: NUVEM.url,
        chavePublica: NUVEM.chavePublica,
        http: async (url, init) => { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) }); return { status: r.status, json: () => r.json() } },
        cofre: {
          disponivel: () => safeStorage.isEncryptionAvailable(),
          cifrar: (t) => safeStorage.encryptString(t).toString('base64'),
          decifrar: (t) => safeStorage.decryptString(Buffer.from(t, 'base64')),
        },
      },
      escolherPasta: async () => {
        const r = await dialog.showOpenDialog(janela ?? undefined!, { title: 'Escolha a pasta para a cópia extra dos backups', properties: ['openDirectory', 'createDirectory'] })
        return r.canceled ? null : (r.filePaths[0] ?? null)
      },
      reiniciar: () => { if (!process.env.SAINT_LUIGER_SEM_RELANCAR) app.relaunch(); app.exit(0) },
    }))
    app.on('before-quit', () => db.close())
    criarJanela()
    app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && criarJanela())
  } catch (erro) {
    console.error(erro)
    dialog.showErrorBox('Não foi possível abrir o Saint Luiger', `${(erro as Error).message}\n\nSeus dados não foram alterados. Fale com o suporte.`)
    app.quit()
  }
})

app.on('second-instance', () => {
  if (janela && !janela.isDestroyed()) {
    if (janela.isMinimized()) janela.restore()
    janela.focus()
  }
})
app.on('window-all-closed', () => app.quit())
