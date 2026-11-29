import type {
  AppInfo,
  OpenAudioResult,
  OpenProjectResult,
  PresenterFrame,
  PresenterTheme,
  RecentEntry,
  SaveRequest,
  SaveResult
} from './types'

export interface LyricsFileResult {
  path: string
  name: string
  content: string
}

export interface LyricsyncApi {
  dialog: {
    openAudio: () => Promise<OpenAudioResult | null>
    openLyrics: () => Promise<LyricsFileResult | null>
    openProject: () => Promise<OpenProjectResult | null>
    openProjectPath: (path: string) => Promise<OpenProjectResult | null>
    saveProject: (req: SaveRequest) => Promise<SaveResult>
    saveProjectAs: (req: SaveRequest) => Promise<SaveResult>
    saveExport: (req: SaveRequest) => Promise<SaveResult>
  }
  autosave: {
    write: (content: string) => Promise<boolean>
    read: () => Promise<string | null>
    clear: () => Promise<boolean>
  }
  recent: {
    list: () => Promise<RecentEntry[]>
    add: (entry: { path: string; name: string }) => Promise<RecentEntry[]>
    remove: (path: string) => Promise<RecentEntry[]>
    clear: () => Promise<boolean>
  }
  demo: {
    create: () => Promise<string | null>
  }
  presenter: {
    open: () => Promise<boolean>
    close: () => Promise<boolean>
    push: (frame: PresenterFrame) => void
    theme: (theme: PresenterTheme) => void
    toggleFullscreen: () => Promise<boolean>
    onFrame: (cb: (frame: PresenterFrame) => void) => () => void
    onTheme: (cb: (theme: PresenterTheme) => void) => () => void
    onClosed: (cb: () => void) => () => void
  }
  app: {
    info: () => Promise<AppInfo>
    toggleDevTools: () => Promise<boolean>
    setTitle: (title: string) => Promise<boolean>
    confirmClose: (allow: boolean) => void
    closeAck: () => void
    quit: () => void
    onRequestClose: (cb: () => void) => () => void
    onOpenFile: (cb: (path: string) => void) => () => void
    rendererReady: () => void
  }
  file: {
    pathForFile: (file: File) => string
  }
  shell: {
    showItem: (path: string) => Promise<boolean>
  }
}

declare global {
  interface Window {
    api: LyricsyncApi
  }
}
