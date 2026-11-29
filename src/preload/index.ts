import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { LyricsyncApi } from '../shared/api'
import { IPC } from '../shared/ipc'

const api: LyricsyncApi = {
  dialog: {
    openAudio: () => ipcRenderer.invoke(IPC.openAudio),
    openLyrics: () => ipcRenderer.invoke(IPC.openLyricsFile),
    openProject: () => ipcRenderer.invoke(IPC.openProject),
    openProjectPath: path => ipcRenderer.invoke(IPC.openProjectPath, path),
    saveProject: req => ipcRenderer.invoke(IPC.saveProject, req),
    saveProjectAs: req => ipcRenderer.invoke(IPC.saveProjectAs, req),
    saveExport: req => ipcRenderer.invoke(IPC.saveExport, req)
  },
  autosave: {
    write: content => ipcRenderer.invoke(IPC.autosaveWrite, content),
    read: () => ipcRenderer.invoke(IPC.autosaveRead),
    clear: () => ipcRenderer.invoke(IPC.autosaveClear)
  },
  recent: {
    list: () => ipcRenderer.invoke(IPC.recentList),
    add: entry => ipcRenderer.invoke(IPC.recentAdd, entry),
    remove: path => ipcRenderer.invoke(IPC.recentRemove, path),
    clear: () => ipcRenderer.invoke(IPC.recentClear)
  },
  demo: {
    create: () => ipcRenderer.invoke(IPC.demoCreate)
  },
  presenter: {
    open: () => ipcRenderer.invoke(IPC.presenterOpen),
    close: () => ipcRenderer.invoke(IPC.presenterClose),
    push: frame => ipcRenderer.send(IPC.presenterPush, frame),
    theme: theme => ipcRenderer.send(IPC.presenterTheme, theme),
    toggleFullscreen: () => ipcRenderer.invoke(IPC.presenterToggleFullscreen),
    onFrame: cb => {
      const handler = (_e: Electron.IpcRendererEvent, frame: Parameters<typeof cb>[0]): void =>
        cb(frame)
      ipcRenderer.on(IPC.presenterFrame, handler)
      return () => ipcRenderer.removeListener(IPC.presenterFrame, handler)
    },
    onTheme: cb => {
      const handler = (_e: Electron.IpcRendererEvent, theme: Parameters<typeof cb>[0]): void =>
        cb(theme)
      ipcRenderer.on(IPC.presenterTheme, handler)
      return () => ipcRenderer.removeListener(IPC.presenterTheme, handler)
    },
    onClosed: cb => {
      const handler = (): void => cb()
      ipcRenderer.on(IPC.presenterClosed, handler)
      return () => ipcRenderer.removeListener(IPC.presenterClosed, handler)
    }
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo),
    toggleDevTools: () => ipcRenderer.invoke(IPC.appToggleDevTools),
    setTitle: title => ipcRenderer.invoke(IPC.appSetTitle, title),
    confirmClose: allow => ipcRenderer.send(IPC.appConfirmClose, allow),
    closeAck: () => ipcRenderer.send(IPC.appCloseAck),
    quit: () => ipcRenderer.send(IPC.appQuit),
    onRequestClose: cb => {
      const handler = (): void => cb()
      ipcRenderer.on(IPC.appRequestClose, handler)
      return () => ipcRenderer.removeListener(IPC.appRequestClose, handler)
    },
    onOpenFile: cb => {
      const handler = (_e: Electron.IpcRendererEvent, path: string): void => cb(path)
      ipcRenderer.on(IPC.appOpenFile, handler)
      return () => ipcRenderer.removeListener(IPC.appOpenFile, handler)
    },
    rendererReady: () => ipcRenderer.send(IPC.appRendererReady)
  },
  file: {
    pathForFile: file => webUtils.getPathForFile(file)
  },
  shell: {
    showItem: path => ipcRenderer.invoke('shell:show-item', path)
  }
}

contextBridge.exposeInMainWorld('api', api)
