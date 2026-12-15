import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { abrirEMigrar } from './db/banco'
import { criarHandlers, registrarIpc } from './ipc'
import { autoUpdater } from 'electron-updater'
import { criarAtualizacao } from './servicos/atualizacao'
import { semearCategorias } from './servicos/produtos'
import { garantirPermissoesDoAdmin } from './servicos/permissoes'

const dev = !app.isPackaged
// Dá para apontar outra pasta de dados (útil para testes): SAINT_LUIGER_DADOS=C:\caminho
if (process.env.SAINT_LUIGER_DADOS) app.setPath('userData', process.env.SAINT_LUIGER_DADOS)

if (!app.requestSingleInstanceLock()) app.quit()

let janela: BrowserWindow | null = null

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
  janela.once('ready-to-show', () => janela?.show())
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

app.whenReady().then(() => {
  if (!dev) Menu.setApplicationMenu(null)
  try {
    const caminho = join(app.getPath('userData'), 'dados', 'saint-luiger.db')
    const db = abrirEMigrar(caminho)
    garantirPermissoesDoAdmin(db)
    // Instalações antigas (0.3.x) ganham as categorias das plaquinhas; só acontece uma vez e só se já houver loja configurada.
    if (db.prepare('SELECT 1 AS x FROM empresa').get()) semearCategorias(db, () => new Date())
    // Atualização automática só no programa instalado (em desenvolvimento não há o que baixar).
    const atualizacao = criarAtualizacao(dev || process.env.SAINT_LUIGER_SEM_ATUALIZACAO ? null : autoUpdater, undefined, (linha) => {
      try {
        const pasta = join(app.getPath('userData'), 'logs')
        mkdirSync(pasta, { recursive: true })
        appendFileSync(join(pasta, 'atualizacao.log'), `${new Date().toISOString()} ${linha}\n`)
      } catch { /* log nunca pode derrubar o caixa */ }
    })
    registrarIpc(ipcMain, criarHandlers(db, app.getVersion(), undefined, atualizacao))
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
  if (janela) {
    if (janela.isMinimized()) janela.restore()
    janela.focus()
  }
})
app.on('window-all-closed', () => app.quit())
