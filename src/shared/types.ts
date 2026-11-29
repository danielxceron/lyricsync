export type Mode = 'line' | 'word' | 'letter' | 'manual'
export type Theme = 'dark' | 'light'
/** Automático = color derivado del texto; off = exclusión explícita. */
export type ColorMode = 'auto' | 'off'
export type TrackId = 'audio' | 'lines' | 'words' | 'letters'
export type ExportFormat =
  | 'srt'
  | 'srt-word'
  | 'srt-karaoke'
  | 'lrc'
  | 'vtt'
  | 'json'
  | 'ass'

export interface Letter {
  ch: string
  ms: number | null
  endMs: number | null
}

export interface Word {
  id: string
  word: string
  startMs: number | null
  endMs: number | null
  letters?: Letter[]
}

export interface Line {
  id: string
  text: string
  startMs: number | null
  endMs: number | null
  words: Word[]
  /** Etiqueta de color compartida por todas las líneas con el mismo texto. */
  color?: string | null
  /** `off` excluye el texto del coloreado automático. Ausente = automático. */
  colorMode?: ColorMode
}

export interface Opts {
  defaultDuration: number
  autoAdvance: boolean
  autoScroll: boolean
  endOnSecondClick: boolean
  globalOffset: number
  reactionOffset: number
  snap: boolean
  followPlayhead: boolean
  theme: Theme
  background: string
  /** Colorea automáticamente los textos que se repiten. */
  autoColorTags: boolean
}

export interface TimelineView {
  pxPerSecond: number
  scrollMs: number
  collapsedTracks: TrackId[]
}

export interface ProjectMeta {
  title: string
  artist: string
  createdAt: string
  updatedAt: string
}

export interface AudioInfo {
  path: string | null
  name: string
  durationMs: number
}

export interface Project {
  format: 'lyricsync-project'
  version: 1
  audio: AudioInfo
  lines: Line[]
  opts: Opts
  view: TimelineView
  meta: ProjectMeta
}

export interface RecentEntry {
  path: string
  name: string
  openedAt: number
}

export interface OpenAudioResult {
  path: string
  name: string
}

export interface OpenProjectResult {
  path: string
  content: string
}

export interface SaveRequest {
  defaultName: string
  ext: string
  content: string
  path?: string | null
}

export interface SaveResult {
  path: string | null
  canceled: boolean
}

export interface AppInfo {
  version: string
  platform: string
  electron: string
}

export interface PresenterWord {
  word: string
  startMs: number | null
  endMs: number | null
  letters?: Letter[]
}

export interface PresenterLine {
  text: string
  startMs: number | null
  endMs: number | null
  words: PresenterWord[]
}

export interface PresenterFrame {
  idx: number
  ms: number
  offset: number
  progress: number
  durationMs: number
  cur: PresenterLine | null
  nxt: PresenterLine | null
}

export interface PresenterTheme {
  background: string
  theme: Theme
}

export const DEFAULT_OPTS: Opts = {
  defaultDuration: 2000,
  autoAdvance: true,
  autoScroll: true,
  endOnSecondClick: false,
  globalOffset: 0,
  reactionOffset: 0,
  snap: true,
  followPlayhead: true,
  theme: 'dark',
  background: '',
  autoColorTags: true
}

export const DEFAULT_VIEW: TimelineView = {
  pxPerSecond: 90,
  scrollMs: 0,
  collapsedTracks: []
}

export function createEmptyProject(): Project {
  const now = new Date().toISOString()
  return {
    format: 'lyricsync-project',
    version: 1,
    audio: { path: null, name: '', durationMs: 0 },
    lines: [],
    opts: { ...DEFAULT_OPTS },
    view: { ...DEFAULT_VIEW, collapsedTracks: [] },
    meta: { title: 'Sin titulo', artist: '', createdAt: now, updatedAt: now }
  }
}

export function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<Project>
  return p.format === 'lyricsync-project' && Array.isArray(p.lines)
}
