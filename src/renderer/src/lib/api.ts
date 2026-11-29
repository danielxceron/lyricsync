import type { LyricsyncApi } from '../../../shared/api'

const LS_OPTS = 'lyricsync:autosave'
const LS_RECENT = 'lyricsync:recent'

function download(name: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

const fallback: LyricsyncApi = {
  dialog: {
    openAudio: async () => null,
    openLyrics: async () => null,
    openProject: async () => null,
    openProjectPath: async () => null,
    saveProject: async req => {
      download(req.defaultName + '.' + req.ext, req.content)
      return { path: req.defaultName + '.' + req.ext, canceled: false }
    },
    saveProjectAs: async req => {
      download(req.defaultName + '.' + req.ext, req.content)
      return { path: req.defaultName + '.' + req.ext, canceled: false }
    },
    saveExport: async req => {
      download(req.defaultName + '.' + req.ext, req.content)
      return { path: req.defaultName + '.' + req.ext, canceled: false }
    }
  },
  autosave: {
    write: async content => {
      localStorage.setItem(LS_OPTS, content)
      return true
    },
    read: async () => localStorage.getItem(LS_OPTS),
    clear: async () => {
      localStorage.removeItem(LS_OPTS)
      return true
    }
  },
  recent: {
    list: async () => {
      try {
        return JSON.parse(localStorage.getItem(LS_RECENT) || '[]')
      } catch {
        return []
      }
    },
    add: async entry => {
      let list: { path: string; name: string; openedAt: number }[] = []
      try {
        list = JSON.parse(localStorage.getItem(LS_RECENT) || '[]')
      } catch {
        list = []
      }
      const next = [
        { ...entry, openedAt: Date.now() },
        ...list.filter(e => e.path !== entry.path)
      ].slice(0, 8)
      localStorage.setItem(LS_RECENT, JSON.stringify(next))
      return next
    },
    remove: async path => {
      let list: { path: string; name: string; openedAt: number }[] = []
      try {
        list = JSON.parse(localStorage.getItem(LS_RECENT) || '[]')
      } catch {
        list = []
      }
      const next = list.filter(e => e.path !== path)
      localStorage.setItem(LS_RECENT, JSON.stringify(next))
      return next
    },
    clear: async () => {
      localStorage.removeItem(LS_RECENT)
      return true
    }
  },
  demo: {
    create: async () => null
  },
  presenter: {
    open: async () => false,
    close: async () => false,
    push: () => {},
    theme: () => {},
    toggleFullscreen: async () => false,
    onFrame: () => () => {},
    onTheme: () => () => {},
    onClosed: () => () => {}
  },
  app: {
    info: async () => ({ version: 'web', platform: 'browser', electron: '-' }),
    toggleDevTools: async () => false,
    setTitle: async title => {
      document.title = title
      return true
    },
    confirmClose: () => {},
    closeAck: () => {},
    quit: () => {},
    onRequestClose: () => () => {},
    onOpenFile: () => () => {},
    rendererReady: () => {}
  },
  file: {
    pathForFile: () => ''
  },
  shell: {
    showItem: async () => false
  }
}

export const api: LyricsyncApi =
  typeof window !== 'undefined' && window.api ? window.api : fallback

export const isElectron = Boolean(typeof window !== 'undefined' && window.api)
