import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import type {
  AppInfo,
  OpenAudioResult,
  OpenProjectResult,
  PresenterFrame,
  PresenterTheme,
  RecentEntry,
  SaveRequest,
  SaveResult
} from '../shared/types'
import { IPC } from '../shared/ipc'
import type { PresenterManager } from './presenter'
import { createDemoProject } from './demo'

interface IpcContext {
  getMainWindow: () => BrowserWindow | null
  presenter: PresenterManager
}

const AUDIO_FILTERS = [
  {
    name: 'Audio',
    extensions: ['mp3', 'wav', 'flac', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'aiff', 'aif', 'webm']
  }
]

const LYRICS_FILTERS = [
  { name: 'Letras', extensions: ['srt', 'lrc', 'vtt', 'json', 'txt'] },
  { name: 'Todos', extensions: ['*'] }
]

const PROJECT_FILTERS = [
  { name: 'Proyecto LyricSync', extensions: ['lsproj'] },
  { name: 'JSON', extensions: ['json'] }
]

function sanitizeFileName(name: string): string {
  const clean = (name || 'lyricsync').replace(/[\\/:*?"<>|]+/g, '_').trim()
  return clean || 'lyricsync'
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const tmp = filePath + '.tmp-' + process.pid
  await writeFile(tmp, content, 'utf8')
  try {
    await rename(tmp, filePath)
  } catch {
    await writeFile(filePath, content, 'utf8')
    await rm(tmp, { force: true }).catch(() => {})
  }
}

function recentPath(): string {
  return join(app.getPath('userData'), 'recent.json')
}

async function readRecent(): Promise<RecentEntry[]> {
  try {
    const raw = await readFile(recentPath(), 'utf8')
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    const valid = data.filter(
      (e): e is RecentEntry =>
        e && typeof e.path === 'string' && typeof e.name === 'string'
    )
    const existing = valid.filter(e => existsSync(e.path))
    if (existing.length !== valid.length) {
      await writeFile(recentPath(), JSON.stringify(existing, null, 2), 'utf8').catch(
        () => {}
      )
    }
    return existing
  } catch {
    return []
  }
}

async function addRecent(entry: { path: string; name: string }): Promise<RecentEntry[]> {
  const list = await readRecent()
  const next = [
    { path: entry.path, name: entry.name, openedAt: Date.now() },
    ...list.filter(e => e.path !== entry.path)
  ].slice(0, 8)
  await mkdir(dirname(recentPath()), { recursive: true })
  await writeFile(recentPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

async function removeRecent(path: string): Promise<RecentEntry[]> {
  const next = (await readRecent()).filter(e => e.path !== path)
  await mkdir(dirname(recentPath()), { recursive: true })
  await writeFile(recentPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

function autosavePath(): string {
  return join(app.getPath('userData'), 'autosave', 'session.lsproj')
}

async function ensureExtension(filePath: string, ext: string): Promise<string> {
  if (extname(filePath).toLowerCase() === '.' + ext) return filePath
  return filePath + '.' + ext
}

export function registerIpc(ctx: IpcContext): void {
  const win = (): BrowserWindow | null => ctx.getMainWindow()

  ipcMain.handle(IPC.openAudio, async (): Promise<OpenAudioResult | null> => {
    const parent = win()
    const res = parent
      ? await dialog.showOpenDialog(parent, {
          title: 'Abrir audio',
          properties: ['openFile'],
          filters: AUDIO_FILTERS
        })
      : await dialog.showOpenDialog({
          title: 'Abrir audio',
          properties: ['openFile'],
          filters: AUDIO_FILTERS
        })
    if (res.canceled || !res.filePaths[0]) return null
    const path = res.filePaths[0]
    return { path, name: basename(path).replace(/\.[^.]+$/, '') }
  })

  ipcMain.handle(IPC.openLyricsFile, async () => {
    const parent = win()
    const res = parent
      ? await dialog.showOpenDialog(parent, {
          title: 'Importar letra',
          properties: ['openFile'],
          filters: LYRICS_FILTERS
        })
      : await dialog.showOpenDialog({
          title: 'Importar letra',
          properties: ['openFile'],
          filters: LYRICS_FILTERS
        })
    if (res.canceled || !res.filePaths[0]) return null
    const path = res.filePaths[0]
    const content = await readFile(path, 'utf8')
    return { path, name: basename(path), content }
  })

  ipcMain.handle(IPC.openProject, async (): Promise<OpenProjectResult | null> => {
    const parent = win()
    const res = parent
      ? await dialog.showOpenDialog(parent, {
          title: 'Abrir proyecto',
          properties: ['openFile'],
          filters: PROJECT_FILTERS
        })
      : await dialog.showOpenDialog({
          title: 'Abrir proyecto',
          properties: ['openFile'],
          filters: PROJECT_FILTERS
        })
    if (res.canceled || !res.filePaths[0]) return null
    const path = res.filePaths[0]
    const content = await readFile(path, 'utf8')
    return { path, content }
  })

  ipcMain.handle(
    IPC.openProjectPath,
    async (_e, path: string): Promise<OpenProjectResult | null> => {
      if (!/\.(lsproj|json)$/i.test(path)) return null
      try {
        const content = await readFile(path, 'utf8')
        return { path, content }
      } catch {
        return null
      }
    }
  )

  ipcMain.handle(
    IPC.saveProject,
    async (_e, req: SaveRequest & { path?: string | null }): Promise<SaveResult> => {
      let target = req.path ?? null
      if (!target) {
        const parent = win()
        const defaultPath = sanitizeFileName(req.defaultName) + '.lsproj'
        const res = parent
          ? await dialog.showSaveDialog(parent, {
              title: 'Guardar proyecto',
              defaultPath,
              filters: PROJECT_FILTERS
            })
          : await dialog.showSaveDialog({
              title: 'Guardar proyecto',
              defaultPath,
              filters: PROJECT_FILTERS
            })
        if (res.canceled || !res.filePath) return { path: null, canceled: true }
        target = await ensureExtension(res.filePath, 'lsproj')
      }
      await atomicWrite(target, req.content)
      const name = basename(target).replace(/\.lsproj$/i, '')
      await addRecent({ path: target, name })
      return { path: target, canceled: false }
    }
  )

  ipcMain.handle(
    IPC.saveProjectAs,
    async (_e, req: SaveRequest): Promise<SaveResult> => {
      const parent = win()
      const defaultPath = sanitizeFileName(req.defaultName) + '.lsproj'
      const res = parent
        ? await dialog.showSaveDialog(parent, {
            title: 'Guardar proyecto como',
            defaultPath,
            filters: PROJECT_FILTERS
          })
        : await dialog.showSaveDialog({
            title: 'Guardar proyecto como',
            defaultPath,
            filters: PROJECT_FILTERS
          })
      if (res.canceled || !res.filePath) return { path: null, canceled: true }
      const target = await ensureExtension(res.filePath, 'lsproj')
      await atomicWrite(target, req.content)
      await addRecent({ path: target, name: basename(target).replace(/\.lsproj$/i, '') })
      return { path: target, canceled: false }
    }
  )

  ipcMain.handle(
    IPC.saveExport,
    async (_e, req: SaveRequest): Promise<SaveResult> => {
      const parent = win()
      const ext = (req.ext || 'txt').replace(/^\./, '')
      const defaultPath = sanitizeFileName(req.defaultName) + '.' + ext
      const res = parent
        ? await dialog.showSaveDialog(parent, {
            title: 'Exportar',
            defaultPath,
            filters: [
              { name: ext.toUpperCase(), extensions: [ext] },
              { name: 'Todos', extensions: ['*'] }
            ]
          })
        : await dialog.showSaveDialog({
            title: 'Exportar',
            defaultPath,
            filters: [
              { name: ext.toUpperCase(), extensions: [ext] },
              { name: 'Todos', extensions: ['*'] }
            ]
          })
      if (res.canceled || !res.filePath) return { path: null, canceled: true }
      const target = await ensureExtension(res.filePath, ext)
      await atomicWrite(target, req.content)
      return { path: target, canceled: false }
    }
  )

  ipcMain.handle(IPC.autosaveWrite, async (_e, content: string): Promise<boolean> => {
    await atomicWrite(autosavePath(), content)
    return true
  })

  ipcMain.handle(IPC.autosaveRead, async (): Promise<string | null> => {
    try {
      return await readFile(autosavePath(), 'utf8')
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.autosaveClear, async (): Promise<boolean> => {
    await rm(autosavePath(), { force: true }).catch(() => {})
    return true
  })

  ipcMain.handle(IPC.recentList, async (): Promise<RecentEntry[]> => readRecent())

  ipcMain.handle(
    IPC.recentAdd,
    async (_e, entry: { path: string; name: string }): Promise<RecentEntry[]> =>
      addRecent(entry)
  )

  ipcMain.handle(
    IPC.recentRemove,
    async (_e, path: string): Promise<RecentEntry[]> => removeRecent(path)
  )

  ipcMain.handle(IPC.demoCreate, async (): Promise<string | null> => {
    try {
      return await createDemoProject()
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.recentClear, async (): Promise<boolean> => {
    await rm(recentPath(), { force: true }).catch(() => {})
    return true
  })

  ipcMain.handle(IPC.presenterOpen, async (): Promise<boolean> => {
    const parent = win()
    return ctx.presenter.open(parent)
  })

  ipcMain.handle(IPC.presenterClose, async (): Promise<boolean> => {
    ctx.presenter.close()
    return true
  })

  ipcMain.on(IPC.presenterPush, (_e, frame: PresenterFrame) => {
    ctx.presenter.push(frame)
  })

  ipcMain.on(IPC.presenterTheme, (_e, theme: PresenterTheme) => {
    ctx.presenter.theme(theme)
  })

  ipcMain.handle(IPC.presenterToggleFullscreen, async (): Promise<boolean> =>
    ctx.presenter.toggleFullscreen()
  )

  ipcMain.handle(IPC.appInfo, async (): Promise<AppInfo> => ({
    version: app.getVersion(),
    platform: process.platform,
    electron: process.versions.electron
  }))

  ipcMain.handle(IPC.appToggleDevTools, async (): Promise<boolean> => {
    const w = win()
    if (!w) return false
    w.webContents.toggleDevTools()
    return true
  })

  ipcMain.handle(IPC.appSetTitle, async (_e, title: string): Promise<boolean> => {
    const w = win()
    if (!w) return false
    w.setTitle(title)
    return true
  })

  ipcMain.handle('shell:show-item', async (_e, filePath: string): Promise<boolean> => {
    if (!filePath) return false
    shell.showItemInFolder(filePath)
    return true
  })
}
