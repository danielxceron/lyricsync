import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { handleMediaProtocol, registerMediaScheme } from './media-protocol'
import { registerIpc } from './ipc'
import { createPresenterManager } from './presenter'
import { loadWindowState, saveWindowState } from './window-state'
import { IPC } from '../shared/ipc'

registerMediaScheme()

// Permite aislar los datos en pruebas sin tocar el perfil real del usuario.
if (process.env.LYRICSYNC_USER_DATA) {
  app.setPath('userData', process.env.LYRICSYNC_USER_DATA)
}

const presenter = createPresenterManager()
let mainWindow: BrowserWindow | null = null
let pendingOpenPath: string | null = null
let allowClose = false
let closing = false
let rendererReady = false
let closeTimer: ReturnType<typeof setTimeout> | null = null
let stateTimer: ReturnType<typeof setTimeout> | null = null

function projectPathFromArgv(argv: string[]): string | null {
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]
    if (/\.lsproj$/i.test(arg) && existsSync(arg)) return arg
  }
  return null
}

function sendOpenFile(path: string): void {
  if (!mainWindow || !rendererReady) {
    pendingOpenPath = path
    return
  }
  mainWindow.webContents.send(IPC.appOpenFile, path)
}

function flushPendingOpenFile(): void {
  if (!pendingOpenPath || !mainWindow) return
  const path = pendingOpenPath
  pendingOpenPath = null
  mainWindow.webContents.send(IPC.appOpenFile, path)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  pendingOpenPath = projectPathFromArgv(process.argv)

  app.on('second-instance', (_event, argv) => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    const path = projectPathFromArgv(argv)
    if (path) sendOpenFile(path)
  })

  app.on('open-file', (event, path) => {
    event.preventDefault()
    sendOpenFile(path)
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.lyricsync.desktop')
    Menu.setApplicationMenu(null)
    handleMediaProtocol()
    registerIpc({ getMainWindow: () => mainWindow, presenter })

    ipcMain.on(IPC.appConfirmClose, (_event, allow: boolean) => {
      if (!closing) return
      closing = false
      if (closeTimer) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
      if (!allow) return
      allowClose = true
      mainWindow?.close()
    })

    ipcMain.on(IPC.appCloseAck, () => {
      // El renderer esta vivo y mostrando la confirmacion: esperamos sin limite.
      if (!closing) return
      if (closeTimer) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
    })

    ipcMain.on(IPC.appQuit, () => {
      mainWindow?.close()
    })

    ipcMain.on(IPC.appRendererReady, () => {
      rendererReady = true
      flushPendingOpenFile()
    })

    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', event => event.preventDefault())
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
  })
}

function createWindow(): void {
  const iconPath = join(__dirname, '../../build/icon.png')
  const state = loadWindowState()
  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    title: 'LyricSync',
    backgroundColor: '#1e1e1e',
    autoHideMenuBar: true,
    icon: existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  })

  const win = mainWindow

  const scheduleStateSave = (): void => {
    if (stateTimer) clearTimeout(stateTimer)
    stateTimer = setTimeout(() => {
      stateTimer = null
      if (mainWindow) saveWindowState(mainWindow)
    }, 400)
  }

  win.on('resize', scheduleStateSave)
  win.on('move', scheduleStateSave)
  win.on('maximize', scheduleStateSave)
  win.on('unmaximize', scheduleStateSave)

  win.once('ready-to-show', () => {
    win.show()
    if (state.maximized) win.maximize()
  })

  win.on('close', event => {
    saveWindowState(win)
    if (allowClose) return
    event.preventDefault()
    if (closing) return
    closing = true
    win.webContents.send(IPC.appRequestClose)
    // Si el renderer no responde, no dejamos la ventana bloqueada.
    closeTimer = setTimeout(() => {
      closeTimer = null
      if (!closing) return
      closing = false
      allowClose = true
      mainWindow?.close()
    }, 3000)
  })

  win.on('closed', () => {
    if (stateTimer) {
      clearTimeout(stateTimer)
      stateTimer = null
    }
    if (closeTimer) {
      clearTimeout(closeTimer)
      closeTimer = null
    }
    closing = false
    allowClose = false
    rendererReady = false
    mainWindow = null
    presenter.close()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    mainWindow.webContents.on('console-message', details => {
      if (details.level === 'error' || details.level === 'warning') {
        console.log(
          `[renderer:${details.level}] ${details.message} (${details.sourceId}:${details.lineNumber})`
        )
      }
    })
    mainWindow.loadURL(devUrl)
    if (process.env.LYRICSYNC_DEVTOOLS === '1') {
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    }
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
