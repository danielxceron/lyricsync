import type { Line, Word } from '../shared/types'

export function escHtml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function ensureLetters(w: Word): NonNullable<Word['letters']> {
  const chars = w.word.split('')
  if (!w.letters || w.letters.length !== chars.length) {
    const old = w.letters || []
    w.letters = chars.map((c, i) => ({
      ch: c,
      ms: old[i] ? old[i].ms : null,
      endMs: old[i] ? old[i].endMs ?? null : null
    }))
  }
  return w.letters
}

export function effectiveWordEnd(
  w: Word,
  next: Word | undefined,
  line: Line,
  defaultDuration: number
): number | null {
  if (w.endMs !== null) return w.endMs
  if (next && next.startMs !== null) return next.startMs
  if (line.endMs !== null) return line.endMs
  if (w.startMs !== null) return w.startMs + defaultDuration
  return null
}

export function letterProgress(
  w: Word,
  ms: number,
  offset = 0,
  wE: number | null = null
): number | null {
  if (!w.letters) return null
  const n = w.letters.length
  if (!n) return null
  const anchors: { f: number; t: number }[] = []
  let lastIdx = -1
  let maxT = -Infinity
  w.letters.forEach((l, i) => {
    if (l.ms != null) {
      anchors.push({ f: i / n, t: l.ms + offset })
      if (i > lastIdx) lastIdx = i
      if (l.ms + offset > maxT) maxT = l.ms + offset
    }
  })
  if (!anchors.length) return null
  w.letters.forEach((l, i) => {
    if (l.ms != null && l.endMs != null && l.endMs > l.ms) {
      const t = l.endMs + offset
      anchors.push({ f: (i + 1) / n, t })
      if (t > maxT) maxT = t
    }
  })
  if (wE != null && wE > maxT) {
    anchors.push({ f: 1, t: wE })
  } else {
    anchors.push({ f: (lastIdx + 1) / n, t: maxT })
  }
  anchors.sort((a, b) => a.t - b.t)
  if (ms < anchors[0].t) return Math.max(0, anchors[0].f * 100)
  const last = anchors[anchors.length - 1]
  if (ms >= last.t) return Math.min(100, last.f * 100)
  for (let k = 0; k < anchors.length - 1; k++) {
    const a = anchors[k]
    const b = anchors[k + 1]
    if (ms >= a.t && ms <= b.t) {
      const span = b.t - a.t
      const frac = span > 0 ? (ms - a.t) / span : 0
      return Math.max(0, Math.min(100, (a.f + frac * (b.f - a.f)) * 100))
    }
  }
  return null
}

export function findActiveLineIdx(
  ms: number,
  lines: Line[],
  offset = 0
): number {
  let active = -1
  let best = -Infinity
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (l.startMs === null) continue
    const t = l.startMs + offset
    if (ms >= t && t > best) {
      best = t
      active = i
    }
  }
  return active
}

export interface WordState {
  state: 'idle' | 'now' | 'done'
  progress: number
}

export function wordState(
  line: Line,
  wi: number,
  ms: number,
  offset = 0,
  defaultDuration = 2000
): WordState {
  const w = line.words[wi]
  if (!w || w.startMs === null) return { state: 'idle', progress: 0 }
  const next = line.words[wi + 1]
  const wS = w.startMs + offset
  const wEAbs = effectiveWordEnd(w, next, line, defaultDuration)
  const wE = wEAbs !== null ? wEAbs + offset : wS + defaultDuration
  if (ms > wE) return { state: 'done', progress: 100 }
  if (ms >= wS) {
    const lp = letterProgress(w, ms, offset, wE)
    const progress =
      lp != null
        ? lp
        : Math.max(0, Math.min(100, ((ms - wS) / Math.max(1, wE - wS)) * 100))
    return { state: 'now', progress }
  }
  return { state: 'idle', progress: 0 }
}

export function countIssues(lines: Line[]): number {
  let issues = 0
  lines.forEach(l => {
    if (l.startMs === null) return
    if (l.endMs !== null && l.endMs <= l.startMs) issues++
    l.words.forEach(w => {
      if (w.startMs === null) return
      if (w.endMs !== null && w.endMs <= w.startMs) issues++
      if (w.startMs !== null && l.startMs !== null && w.startMs < l.startMs - 1) issues++
      if (l.endMs !== null && w.endMs !== null && w.endMs > l.endMs + 1) issues++
    })
  })
  if (!issues && lines.length > 1) {
    const sorted = lines
      .filter(l => l.startMs !== null)
      .slice()
      .sort((a, b) => (a.startMs as number) - (b.startMs as number))
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const cur = sorted[i]
      if (prev.endMs !== null && (cur.startMs as number) < prev.endMs) issues++
    }
  }
  return issues
}

export function syncedCount(lines: Line[]): number {
  return lines.filter(l => l.startMs !== null).length
}

export function lineEnd(line: Line, defaultDuration: number): number {
  if (line.endMs !== null) return line.endMs
  if (line.startMs !== null) return line.startMs + defaultDuration
  return defaultDuration
}
