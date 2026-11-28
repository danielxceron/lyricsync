import type { PresenterFrame, PresenterTheme } from '../shared/types'
import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { IPC } from '../shared/ipc'

export interface PresenterManager {
  open: (parent: BrowserWindow | null) => boolean
  close: () => void
  push: (frame: PresenterFrame) => void
  theme: (theme: PresenterTheme) => void
  toggleFullscreen: () => boolean
  isOpen: () => boolean
}

export function createPresenterManager(): PresenterManager {
  let win: BrowserWindow | null = null
  let parent: BrowserWindow | null = null

  function isOpen(): boolean {
    return Boolean(win && !win.isDestroyed())
  }

  function open(parentWindow: BrowserWindow | null): boolean {
    if (isOpen()) {
      win?.focus()
      return true
    }
    parent = parentWindow
    win = new BrowserWindow({
      width: 1280,
      height: 720,
      useContentSize: true,
      minWidth: 640,
      minHeight: 360,
      title: 'LyricSync — Presentacion',
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false
      }
    })

    win.once('ready-to-show', () => win?.show())

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', event => event.preventDefault())

    const devUrl = process.env.ELECTRON_RENDERER_URL
    if (devUrl) {
      win.loadURL(devUrl.replace(/\/$/, '') + '/presenter.html')
    } else {
      win.loadFile(join(__dirname, '../renderer/presenter.html'))
    }

    win.on('closed', () => {
      win = null
      if (parent && !parent.isDestroyed()) {
        parent.webContents.send(IPC.presenterClosed)
      }
    })

    return true
  }

  function close(): void {
    if (win && !win.isDestroyed()) win.close()
    win = null
  }

  function push(frame: PresenterFrame): void {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.presenterFrame, frame)
    }
  }

  function theme(payload: PresenterTheme): void {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.presenterTheme, payload)
    }
  }

  function toggleFullscreen(): boolean {
    if (!win || win.isDestroyed()) return false
    win.setFullScreen(!win.isFullScreen())
    return win.isFullScreen()
  }

  return { open, close, push, theme, toggleFullscreen, isOpen }
}
