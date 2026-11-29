import type { Line } from '../shared/types'
import { uid } from './id'

export interface Viewport {
  pxPerSecond: number
  scrollMs: number
}

export const MIN_PPS = 4
export const MAX_PPS = 4000

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function msToPx(ms: number, pxPerSecond: number): number {
  return (ms / 1000) * pxPerSecond
}

export function pxToMs(px: number, pxPerSecond: number): number {
  return (px / pxPerSecond) * 1000
}

export function zoomAt(
  view: Viewport,
  factor: number,
  anchorPx: number,
  min = MIN_PPS,
  max = MAX_PPS
): Viewport {
  const anchorMs = view.scrollMs + pxToMs(anchorPx, view.pxPerSecond)
  const pxPerSecond = clamp(view.pxPerSecond * factor, min, max)
  const scrollMs = Math.max(0, anchorMs - pxToMs(anchorPx, pxPerSecond))
  return { pxPerSecond, scrollMs }
}

export function fitZoom(durationMs: number, widthPx: number): number {
  if (!durationMs || widthPx <= 0) return 90
  return clamp((widthPx / durationMs) * 1000, MIN_PPS, MAX_PPS)
}

export function contentWidth(durationMs: number, pxPerSecond: number, padMs = 4000): number {
  return msToPx(Math.max(durationMs, 1000) + padMs, pxPerSecond)
}

const GRID_STEPS = [
  10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000,
  300000
]

export function adaptiveGridMs(pxPerSecond: number): number {
  for (const step of GRID_STEPS) {
    if (msToPx(step, pxPerSecond) >= 8) return step
  }
  return GRID_STEPS[GRID_STEPS.length - 1]
}

const LABEL_STEPS = [
  100, 200, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000
]

export function rulerSteps(pxPerSecond: number): { minor: number; major: number } {
  const minor = adaptiveGridMs(pxPerSecond)
  let major = LABEL_STEPS[LABEL_STEPS.length - 1]
  for (const step of LABEL_STEPS) {
    if (msToPx(step, pxPerSecond) >= 74) {
      major = step
      break
    }
  }
  return { minor, major }
}

export interface SnapResult {
  value: number
  snapped: boolean
  target: number | null
}

export function snapValue(
  value: number,
  candidates: number[],
  gridMs: number | null,
  thresholdMs: number
): SnapResult {
  let best: number | null = null
  let bestDist = thresholdMs
  for (const c of candidates) {
    const d = Math.abs(c - value)
    if (d <= bestDist) {
      bestDist = d
      best = c
    }
  }
  if (gridMs && gridMs > 0) {
    const g = Math.round(value / gridMs) * gridMs
    const d = Math.abs(g - value)
    if (d <= bestDist) {
      bestDist = d
      best = g
    }
  }
  return best === null
    ? { value, snapped: false, target: null }
    : { value: best, snapped: true, target: best }
}

export function moveRange(
  startMs: number,
  endMs: number,
  deltaMs: number,
  durationMs: number
): { startMs: number; endMs: number } {
  const span = Math.max(0, endMs - startMs)
  const maxStart = Math.max(0, durationMs - span)
  const start = clamp(startMs + deltaMs, 0, maxStart)
  return { startMs: Math.round(start), endMs: Math.round(start + span) }
}

export type ResizeEdge = 'start' | 'end'

export function resizeRange(
  startMs: number,
  endMs: number,
  edge: ResizeEdge,
  ms: number,
  minDuration = 80,
  durationMs = Number.MAX_SAFE_INTEGER
): { startMs: number; endMs: number } {
  if (edge === 'start') {
    const start = clamp(ms, 0, endMs - minDuration)
    return { startMs: Math.round(start), endMs: Math.round(endMs) }
  }
  const end = clamp(ms, startMs + minDuration, durationMs)
  return { startMs: Math.round(startMs), endMs: Math.round(end) }
}

export function collectSnapCandidates(
  lines: Line[],
  excludeLineIds: string[] = [],
  includeWords = false
): number[] {
  const exclude = new Set(excludeLineIds)
  const out: number[] = []
  for (const line of lines) {
    if (exclude.has(line.id)) continue
    if (line.startMs !== null) out.push(line.startMs)
    if (line.endMs !== null) out.push(line.endMs)
    if (includeWords) {
      for (const w of line.words) {
        if (w.startMs !== null) out.push(w.startMs)
        if (w.endMs !== null) out.push(w.endMs)
      }
    }
  }
  return out
}

export function visibleRange(
  scrollMs: number,
  widthPx: number,
  pxPerSecond: number,
  marginPx = 240
): { fromMs: number; toMs: number } {
  return {
    fromMs: Math.max(0, scrollMs - pxToMs(marginPx, pxPerSecond)),
    toMs: scrollMs + pxToMs(widthPx + marginPx, pxPerSecond)
  }
}

export function splitLineAt(
  line: Line,
  ms: number
): { left: Line; right: Line } | null {
  if (line.startMs === null) return null
  const start = line.startMs
  const end = line.endMs ?? line.startMs + 2000
  if (ms <= start + 40 || ms >= end - 40) return null

  const timed = line.words.filter(w => w.startMs !== null)
  let leftWords = line.words
  let rightWords: Line['words'] = []

  if (timed.length >= 2) {
    const idx = line.words.findIndex(w => w.startMs !== null && (w.startMs as number) >= ms)
    const cut = idx < 0 ? line.words.length : idx
    leftWords = line.words.slice(0, cut)
    rightWords = line.words.slice(cut)
    if (!leftWords.length || !rightWords.length) return null
  } else {
    const words = line.text.trim().split(/\s+/).filter(Boolean)
    if (words.length >= 2) {
      const cut = Math.ceil(words.length / 2)
      leftWords = words.slice(0, cut).map(w => ({
        id: uid('w'),
        word: w,
        startMs: null,
        endMs: null
      }))
      rightWords = words.slice(cut).map(w => ({
        id: uid('w'),
        word: w,
        startMs: null,
        endMs: null
      }))
    } else {
      return null
    }
  }

  const left: Line = {
    id: uid('l'),
    text: leftWords.map(w => w.word).join(' '),
    startMs: start,
    endMs: ms,
    words: leftWords.map(w => ({ ...w })),
    color: line.color ?? null,
    colorMode: line.colorMode
  }
  const right: Line = {
    id: uid('l'),
    text: rightWords.map(w => w.word).join(' '),
    startMs: ms,
    endMs: end,
    words: rightWords.map(w => ({ ...w })),
    color: line.color ?? null,
    colorMode: line.colorMode
  }
  return { left, right }
}
