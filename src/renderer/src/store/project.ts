import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type {
  AudioInfo,
  ColorMode,
  Line,
  Opts,
  Project,
  ProjectMeta,
  TimelineView,
  TrackId,
  Word
} from '../../../shared/types'
import { DEFAULT_OPTS, DEFAULT_VIEW, createEmptyProject } from '../../../shared/types'
import { uid } from '../../../core/id'
import { moveRange, resizeRange, splitLineAt } from '../../../core/timeline-math'
import { ensureLetters } from '../../../core/karaoke'
import {
  applyTextTag,
  findTextTag,
  normalizeLineTags,
  normalizeTagColor
} from '../../../core/colors'
import type { TextTag } from '../../../core/colors'

const MAX_HISTORY = 120

interface HistoryState {
  past: Line[][]
  future: Line[][]
}

export interface ProjectStore {
  project: Project
  filePath: string | null
  dirty: boolean
  history: HistoryState
  gestureBase: Line[] | null

  setProject: (project: Project, filePath?: string | null) => void
  reset: () => void
  setAudio: (audio: AudioInfo) => void
  setMeta: (patch: Partial<ProjectMeta>) => void
  setOpt: <K extends keyof Opts>(key: K, value: Opts[K]) => void
  resetOpts: () => void
  setView: (patch: Partial<TimelineView>) => void
  toggleTrack: (id: TrackId) => void

  importLines: (lines: Line[]) => void
  setLineText: (id: string, text: string) => void
  setLineColor: (
    ids: string[],
    color: string | null,
    colorMode?: ColorMode
  ) => void
  updateLine: (id: string, patch: Partial<Pick<Line, 'startMs' | 'endMs'>>) => void
  setLineTimes: (id: string, startMs: number | null, endMs: number | null) => void
  setLineTimesMany: (
    updates: { id: string; startMs: number | null; endMs: number | null }[],
    shiftWords?: boolean
  ) => void
  moveLines: (ids: string[], deltaMs: number, durationMs: number) => void
  resizeLine: (
    id: string,
    edge: 'start' | 'end',
    ms: number,
    durationMs: number,
    minDuration?: number
  ) => void
  nudgeLines: (ids: string[], deltaMs: number, durationMs: number) => void
  setWordTimes: (
    lineId: string,
    wordId: string,
    startMs: number | null,
    endMs: number | null,
    shiftLetters?: boolean
  ) => void
  setLetterTime: (
    lineId: string,
    wordId: string,
    letterIndex: number,
    ms: number | null,
    endMs?: number | null
  ) => void
  clearSync: (ids: string[]) => void
  clearWordSync: (lineId: string, wordId: string) => void
  clearLetterSync: (lineId: string, wordId: string, letterIndex: number) => void
  clearAllSync: () => void
  deleteLines: (ids: string[]) => void
  duplicateLines: (ids: string[], durationMs: number) => string[]
  pasteLines: (
    source: Line[],
    atMs: number,
    durationMs: number,
    defaultDuration: number
  ) => string[]
  insertLineAfter: (id: string) => string | null
  addLine: (startMs: number | null) => string
  splitAt: (ms: number) => string | null
  undo: () => void
  redo: () => void
  beginGesture: () => void
  endGesture: () => void
  markSaved: (path: string) => void
  setDirty: (dirty: boolean) => void
}

function now(): string {
  return new Date().toISOString()
}

function normalizeLine(line: Partial<Line>): Line {
  return {
    id: line.id ?? uid('l'),
    text: String(line.text ?? ''),
    startMs: typeof line.startMs === 'number' ? line.startMs : null,
    endMs: typeof line.endMs === 'number' ? line.endMs : null,
    words: Array.isArray(line.words)
      ? line.words.map(w => ({
          id: w.id ?? uid('w'),
          word: String(w.word ?? ''),
          startMs: typeof w.startMs === 'number' ? w.startMs : null,
          endMs: typeof w.endMs === 'number' ? w.endMs : null,
          letters: Array.isArray(w.letters)
            ? w.letters.map(l => ({
                ch: String(l.ch ?? ''),
                ms: typeof l.ms === 'number' ? l.ms : null,
                endMs: typeof l.endMs === 'number' ? l.endMs : null
              }))
            : undefined
        }))
      : [],
    color: normalizeTagColor(line.color),
    colorMode: line.colorMode === 'off' ? 'off' : undefined
  }
}

/**
 * Ordena las lineas por tiempo de inicio. Las que aun no tienen sync se
 * mantienen al final respetando su orden relativo. El orden es estable, asi
 * que las lineas que comparten tiempo no saltan entre si.
 */
export function sortLinesByTime(lines: Line[]): void {
  lines.sort((a, b) => {
    if (a.startMs === null && b.startMs === null) return 0
    if (a.startMs === null) return 1
    if (b.startMs === null) return -1
    return a.startMs - b.startMs
  })
}

export function normalizeProject(input: Partial<Project>): Project {
  const base = createEmptyProject()
  const lines = Array.isArray(input.lines) ? input.lines.map(normalizeLine) : []
  sortLinesByTime(lines)
  normalizeLineTags(lines)
  return {
    format: 'lyricsync-project',
    version: 1,
    audio: {
      path: input.audio?.path ?? null,
      name: String(input.audio?.name ?? ''),
      durationMs: Number(input.audio?.durationMs ?? 0)
    },
    lines,
    opts: { ...DEFAULT_OPTS, ...(input.opts ?? {}) },
    view: {
      ...DEFAULT_VIEW,
      ...(input.view ?? {}),
      collapsedTracks: Array.isArray(input.view?.collapsedTracks)
        ? input.view.collapsedTracks
        : []
    },
    meta: {
      ...base.meta,
      ...(input.meta ?? {})
    }
  }
}

function findLine(lines: Line[], id: string): Line | undefined {
  return lines.find(l => l.id === id)
}

/** Desplaza palabras y letras de una linea para que viajen con ella. */
function shiftLineWords(line: Line, deltaMs: number): void {
  for (const w of line.words) {
    if (w.startMs !== null) w.startMs += deltaMs
    if (w.endMs !== null) w.endMs += deltaMs
    if (w.letters) {
      for (const l of w.letters) {
        if (l.ms !== null) l.ms += deltaMs
        if (l.endMs !== null) l.endMs += deltaMs
      }
    }
  }
}

/** Copia una linea con ids nuevos, conservando texto, tiempos y estructura. */
function cloneLine(line: Line): Line {
  return {
    id: uid('l'),
    text: line.text,
    startMs: line.startMs,
    endMs: line.endMs,
    words: line.words.map(w => ({
      id: uid('w'),
      word: w.word,
      startMs: w.startMs,
      endMs: w.endMs,
      letters: w.letters
        ? w.letters.map(l => ({
            ch: l.ch,
            ms: l.ms,
            endMs: l.endMs ?? null
          }))
        : undefined
    })),
    color: line.color ?? null,
    colorMode: line.colorMode
  }
}

/** Primer tiempo conocido de una linea: su inicio o, si no lo tiene, sus palabras. */
function firstKnownMs(line: Line): number | null {
  if (line.startMs !== null) return line.startMs
  let min: number | null = null
  for (const w of line.words) {
    if (w.startMs !== null && (min === null || w.startMs < min)) min = w.startMs
    if (w.letters) {
      for (const l of w.letters) {
        if (l.ms !== null && (min === null || l.ms < min)) min = l.ms
      }
    }
  }
  return min
}

export const useProjectStore = create<ProjectStore>()(
  immer((set, get) => {
    const record = (before: Line[]): void => {
      set(s => {
        s.history.past.push(before)
        if (s.history.past.length > MAX_HISTORY) s.history.past.shift()
        s.history.future = []
        s.dirty = true
        s.project.meta.updatedAt = now()
      })
    }

    const mutate = (fn: (lines: Line[]) => void, recordHistory = true): void => {
      const before = recordHistory ? structuredClone(get().project.lines) : null
      set(s => {
        fn(s.project.lines)
        // El orden del array es la fuente de verdad para la lista de letra y
        // para los exportadores: se mantiene siempre alineado con el tiempo.
        sortLinesByTime(s.project.lines)
        s.project.meta.updatedAt = now()
        if (!recordHistory) s.dirty = true
      })
      if (recordHistory && before) record(before)
    }

    return {
      project: createEmptyProject(),
      filePath: null,
      dirty: false,
      history: { past: [], future: [] },
      gestureBase: null,

      setProject: (project, filePath = null) =>
        set(s => {
          s.project = normalizeProject(project)
          s.filePath = filePath
          s.dirty = false
          s.history = { past: [], future: [] }
          s.gestureBase = null
        }),

      reset: () =>
        set(s => {
          s.project = createEmptyProject()
          s.filePath = null
          s.dirty = false
          s.history = { past: [], future: [] }
          s.gestureBase = null
        }),

      setAudio: audio =>
        set(s => {
          const cur = s.project.audio
          if (cur.path === audio.path && cur.name === audio.name) {
            if (
              audio.durationMs > 0 &&
              Math.abs(cur.durationMs - audio.durationMs) >= 1
            ) {
              s.project.audio.durationMs = audio.durationMs
            }
            return
          }
          s.project.audio = { ...audio }
          s.dirty = true
          s.project.meta.updatedAt = now()
        }),

      setMeta: patch =>
        set(s => {
          Object.assign(s.project.meta, patch)
          s.dirty = true
          s.project.meta.updatedAt = now()
        }),

      setOpt: (key, value) =>
        set(s => {
          s.project.opts[key] = value as never
          s.dirty = true
          s.project.meta.updatedAt = now()
        }),

      resetOpts: () =>
        set(s => {
          s.project.opts = { ...DEFAULT_OPTS }
          s.dirty = true
          s.project.meta.updatedAt = now()
        }),

      setView: patch =>
        set(s => {
          Object.assign(s.project.view, patch)
        }),

      toggleTrack: id =>
        set(s => {
          const arr = s.project.view.collapsedTracks
          const i = arr.indexOf(id)
          if (i >= 0) arr.splice(i, 1)
          else arr.push(id)
        }),

      importLines: lines => mutate(current => {
        current.splice(0, current.length, ...lines)
      }),

      setLineText: (id, text) =>
        mutate(lines => {
          const line = findLine(lines, id)
          if (!line) return
          const old = line.words
          const oldTag: TextTag = {
            color: line.color ?? null,
            colorMode: line.colorMode ?? 'auto'
          }
          line.text = text
          const words = text.trim().split(/\s+/).filter(Boolean)
          line.words = words.map((w, i) => ({
            id: old[i]?.id ?? uid('w'),
            word: w,
            startMs: old[i]?.startMs ?? null,
            endMs: old[i]?.endMs ?? null,
            letters: old[i]?.letters
          }))
          if (!text.trim()) {
            line.color = null
            delete line.colorMode
            return
          }
          // Si el nuevo texto ya pertenece a un grupo etiquetado, adopta su
          // estado; si no, la línea conserva el suyo y lo arrastra al grupo.
          const group = findTextTag(lines, text, id)
          const tag: TextTag = group ?? oldTag
          applyTextTag(lines, text, tag)
        }),

      setLineColor: (ids, color, colorMode = 'auto') =>
        mutate(lines => {
          const selected = new Set(ids)
          const texts = new Set(
            lines
              .filter(l => selected.has(l.id) && l.text.trim())
              .map(l => l.text)
          )
          if (!texts.size) return
          const tag: TextTag = {
            color: color ? normalizeTagColor(color) : null,
            colorMode: color ? 'auto' : colorMode
          }
          for (const text of texts) applyTextTag(lines, text, tag)
        }),

      updateLine: (id, patch) =>
        mutate(lines => {
          const line = findLine(lines, id)
          if (!line) return
          Object.assign(line, patch)
        }),

      setLineTimes: (id, startMs, endMs) =>
        mutate(lines => {
          const line = findLine(lines, id)
          if (!line) return
          line.startMs = startMs
          line.endMs = endMs
        }, false),

      setLineTimesMany: (updates, shiftWords = false) =>
        mutate(lines => {
          for (const u of updates) {
            const line = findLine(lines, u.id)
            if (!line) continue
            const prevStart = line.startMs
            line.startMs = u.startMs
            line.endMs = u.endMs
            if (shiftWords && prevStart !== null && u.startMs !== null) {
              const d = u.startMs - prevStart
              if (d !== 0) shiftLineWords(line, d)
            }
          }
        }, false),

      moveLines: (ids, deltaMs, durationMs) =>
        mutate(lines => {
          const selected = ids
            .map(id => findLine(lines, id))
            .filter((l): l is Line => Boolean(l) && l!.startMs !== null)
          if (!selected.length) return
          let minStart = Infinity
          let maxEnd = -Infinity
          for (const l of selected) {
            minStart = Math.min(minStart, l.startMs as number)
            maxEnd = Math.max(maxEnd, l.endMs ?? ((l.startMs as number) + 1000))
          }
          const clamped = Math.max(-minStart, Math.min(durationMs - maxEnd, deltaMs))
          for (const l of selected) {
            const range = moveRange(
              l.startMs as number,
              l.endMs ?? ((l.startMs as number) + 1000),
              clamped,
              durationMs
            )
            l.startMs = range.startMs
            l.endMs = range.endMs
          }
        }, false),

      resizeLine: (id, edge, ms, durationMs, minDuration = 80) =>
        mutate(lines => {
          const line = findLine(lines, id)
          if (!line || line.startMs === null) return
          const end = line.endMs ?? line.startMs + 2000
          const range = resizeRange(line.startMs, end, edge, ms, minDuration, durationMs)
          line.startMs = range.startMs
          line.endMs = range.endMs
        }, false),

      nudgeLines: (ids, deltaMs, durationMs) =>
        mutate(lines => {
          const selected = ids
            .map(id => findLine(lines, id))
            .filter((l): l is Line => Boolean(l) && l!.startMs !== null)
          if (!selected.length) return
          let minStart = Infinity
          let maxEnd = -Infinity
          for (const l of selected) {
            minStart = Math.min(minStart, l.startMs as number)
            maxEnd = Math.max(maxEnd, l.endMs ?? ((l.startMs as number) + 1000))
          }
          const clamped = Math.max(-minStart, Math.min(durationMs - maxEnd, deltaMs))
          for (const l of selected) {
            const prevStart = l.startMs as number
            const range = moveRange(
              prevStart,
              l.endMs ?? (prevStart + 1000),
              clamped,
              durationMs
            )
            if (range.startMs !== null && range.startMs !== prevStart) {
              shiftLineWords(l, range.startMs - prevStart)
            }
            l.startMs = range.startMs
            l.endMs = range.endMs
          }
        }),

      setWordTimes: (lineId, wordId, startMs, endMs, shiftLetters = false) =>
        mutate(lines => {
          const line = findLine(lines, lineId)
          if (!line) return
          const word = line.words.find(w => w.id === wordId)
          if (!word) return
          const prevStart = word.startMs
          word.startMs = startMs
          word.endMs = endMs
          // Al mover una palabra, sus letras viajan con ella para que el
          // karaoke no se desalinee.
          if (shiftLetters && prevStart !== null && startMs !== null) {
            const d = startMs - prevStart
            if (d !== 0 && word.letters) {
              for (const l of word.letters) {
                if (l.ms !== null) l.ms += d
                if (l.endMs !== null) l.endMs += d
              }
            }
          }
          if (startMs !== null && (line.startMs === null || startMs < line.startMs)) {
            line.startMs = startMs
          }
          // No tocamos line.endMs: el fin de una palabra no debe redefinir el
          // rango de la linea (al mover una palabra, el fin implicito de la
          // linea se convertiria en un tope artificial para el siguiente
          // arrastre). El fin de linea solo cambia con operaciones de linea.
        }, false),

      setLetterTime: (lineId, wordId, letterIndex, ms, endMs) =>
        mutate(lines => {
          const line = findLine(lines, lineId)
          if (!line) return
          const word = line.words.find(w => w.id === wordId)
          if (!word) return
          const letters = ensureLetters(word)
          if (!letters[letterIndex]) return
          letters[letterIndex].ms = ms
          if (endMs !== undefined) letters[letterIndex].endMs = endMs
          if (ms !== null) {
            if (word.startMs === null || ms < word.startMs) word.startMs = ms
            if (word.endMs === null || ms > word.endMs) word.endMs = ms
            if (line.startMs === null || ms < line.startMs) line.startMs = ms
            if (line.endMs === null || ms > line.endMs) line.endMs = ms
          }
        }, false),

      clearSync: ids =>
        mutate(lines => {
          const set_ = new Set(ids)
          for (const line of lines) {
            if (set_.size && !set_.has(line.id)) continue
            line.startMs = null
            line.endMs = null
            for (const w of line.words) {
              w.startMs = null
              w.endMs = null
              if (w.letters) {
                for (const l of w.letters) {
                  l.ms = null
                  l.endMs = null
                }
              }
            }
          }
        }),

      clearWordSync: (lineId, wordId) =>
        mutate(lines => {
          const line = findLine(lines, lineId)
          const word = line?.words.find(w => w.id === wordId)
          if (!word) return
          word.startMs = null
          word.endMs = null
          if (word.letters) {
            for (const l of word.letters) {
              l.ms = null
              l.endMs = null
            }
          }
        }),

      clearLetterSync: (lineId, wordId, letterIndex) =>
        mutate(lines => {
          const line = findLine(lines, lineId)
          const word = line?.words.find(w => w.id === wordId)
          const letter = word?.letters?.[letterIndex]
          if (!letter) return
          letter.ms = null
          letter.endMs = null
        }),

      clearAllSync: () =>
        mutate(lines => {
          for (const line of lines) {
            line.startMs = null
            line.endMs = null
            for (const w of line.words) {
              w.startMs = null
              w.endMs = null
              if (w.letters) {
                for (const l of w.letters) {
                  l.ms = null
                  l.endMs = null
                }
              }
            }
          }
        }),

      deleteLines: ids =>
        mutate(lines => {
          const set_ = new Set(ids)
          for (let i = lines.length - 1; i >= 0; i--) {
            if (set_.has(lines[i].id)) lines.splice(i, 1)
          }
        }),

      duplicateLines: (ids, durationMs) => {
        const created: string[] = []
        mutate(lines => {
          const set_ = new Set(ids)
          const copies = lines.filter(l => set_.has(l.id))
          let insertAt = lines.length
          for (const line of copies) {
            const copy = cloneLine(line)
            const shift = 250
            if (copy.startMs !== null) {
              const prevStart = copy.startMs
              const range = moveRange(
                prevStart,
                copy.endMs ?? prevStart + 1000,
                shift,
                durationMs
              )
              if (range.startMs !== null && range.startMs !== prevStart) {
                shiftLineWords(copy, range.startMs - prevStart)
              }
              copy.startMs = range.startMs
              copy.endMs = range.endMs
            }
            created.push(copy.id)
            lines.splice(insertAt, 0, copy)
            insertAt++
          }
        })
        return created
      },

      pasteLines: (source, atMs, durationMs, defaultDuration) => {
        const created: string[] = []
        if (!source.length) return created
        mutate(lines => {
          const anchors = source.map(firstKnownMs)
          const known = anchors.filter((a): a is number => a !== null)
          const base = known.length ? Math.min(...known) : null
          let delta = base === null ? 0 : Math.round(atMs - base)

          if (base !== null) {
            let maxEnd = -Infinity
            source.forEach((line, i) => {
              const anchor = anchors[i]
              if (anchor === null) return
              maxEnd = Math.max(
                maxEnd,
                (line.endMs ?? anchor + defaultDuration) + delta
              )
            })
            if (durationMs > 0 && maxEnd > durationMs) {
              delta -= maxEnd - durationMs
            }
            if (base + delta < 0) delta = -base
          }

          // Las lineas sin ningun tiempo se apilan tras el bloque pegado.
          let cursor = atMs
          if (base !== null) {
            source.forEach((line, i) => {
              const anchor = anchors[i]
              if (anchor === null) return
              cursor = Math.max(
                cursor,
                (line.endMs ?? anchor + defaultDuration) + delta
              )
            })
          }

          for (let i = 0; i < source.length; i++) {
            const line = source[i]
            const anchor = anchors[i]
            const copy = cloneLine(line)
            if (anchor !== null) {
              if (delta !== 0) shiftLineWords(copy, delta)
              copy.startMs = anchor + delta
              copy.endMs = (line.endMs ?? anchor + defaultDuration) + delta
            } else {
              copy.startMs = Math.round(cursor)
              copy.endMs = Math.round(cursor + defaultDuration)
              cursor += defaultDuration
            }
            created.push(copy.id)
            lines.push(copy)
          }
        })
        return created
      },

      insertLineAfter: id => {
        const line = findLine(get().project.lines, id)
        if (!line) return null
        const start =
          line.endMs ?? (line.startMs !== null ? line.startMs + 1000 : null)
        const newLine: Line = {
          id: uid('l'),
          text: '',
          startMs: start,
          endMs: start !== null ? start + 1000 : null,
          words: [],
          color: null
        }
        mutate(lines => {
          const i = lines.findIndex(l => l.id === id)
          lines.splice(i + 1, 0, newLine)
        })
        return newLine.id
      },

      addLine: startMs => {
        const line: Line = {
          id: uid('l'),
          text: '',
          startMs,
          endMs: startMs !== null ? startMs + 1000 : null,
          words: [],
          color: null
        }
        mutate(lines => {
          lines.push(line)
        })
        return line.id
      },

      splitAt: ms => {
        const lines = get().project.lines
        const target = lines.find(
          l =>
            l.startMs !== null &&
            ms > l.startMs &&
            ms < (l.endMs ?? l.startMs + 2000)
        )
        if (!target) return null
        const res = splitLineAt(target, ms)
        if (!res) return null
        mutate(current => {
          const i = current.findIndex(l => l.id === target.id)
          if (i < 0) return
          const others = current.filter(l => l.id !== target.id)
          const leftTag: TextTag = findTextTag(others, res.left.text) ?? {
            color: res.left.color ?? null,
            colorMode: res.left.colorMode ?? 'auto'
          }
          const rightTag: TextTag = findTextTag(others, res.right.text) ?? {
            color: res.right.color ?? null,
            colorMode: res.right.colorMode ?? 'auto'
          }
          res.left.color = leftTag.color
          res.left.colorMode = leftTag.colorMode === 'off' ? 'off' : undefined
          res.right.color = rightTag.color
          res.right.colorMode = rightTag.colorMode === 'off' ? 'off' : undefined
          current.splice(i, 1, res.left, res.right)
          applyTextTag(current, res.left.text, leftTag)
          applyTextTag(current, res.right.text, rightTag)
        })
        return res.right.id
      },

      undo: () => {
        const { history, project } = get()
        if (!history.past.length) return
        const prev = history.past[history.past.length - 1]
        const current = structuredClone(project.lines)
        set(s => {
          s.project.lines = prev
          s.history.past.pop()
          s.history.future.push(current)
          s.dirty = true
          s.project.meta.updatedAt = now()
        })
      },

      redo: () => {
        const { history, project } = get()
        if (!history.future.length) return
        const next = history.future[history.future.length - 1]
        const current = structuredClone(project.lines)
        set(s => {
          s.project.lines = next
          s.history.future.pop()
          s.history.past.push(current)
          s.dirty = true
          s.project.meta.updatedAt = now()
        })
      },

      beginGesture: () => {
        if (get().gestureBase) return
        const base = structuredClone(get().project.lines)
        set(s => {
          s.gestureBase = base
        })
      },

      endGesture: () => {
        const base = get().gestureBase
        if (!base) return
        const changed = JSON.stringify(base) !== JSON.stringify(get().project.lines)
        set(s => {
          s.gestureBase = null
          if (changed) {
            s.history.past.push(base)
            if (s.history.past.length > MAX_HISTORY) s.history.past.shift()
            s.history.future = []
            s.dirty = true
          }
        })
      },

      markSaved: path =>
        set(s => {
          s.filePath = path
          s.dirty = false
        }),

      setDirty: dirty =>
        set(s => {
          s.dirty = dirty
        })
    }
  })
)
