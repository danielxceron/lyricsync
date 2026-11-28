import type { Letter, Line, Word } from '../shared/types'
import { uid } from './id'
import { tsToMs } from './timestamps'

export function stripHtmlTags(s: string): string {
  return (s || '').replace(/<[^>]+>/g, '')
}

export function splitWords(text: string): string[] {
  return (text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

export function makeWord(word: string, startMs: number | null = null, endMs: number | null = null): Word {
  return { id: uid('w'), word, startMs, endMs }
}

export function buildLine(
  text: string,
  startMs: number | null,
  endMs: number | null,
  words?: Word[]
): Line {
  const w = words ?? splitWords(text).map(word => makeWord(word))
  return {
    id: uid('l'),
    text,
    startMs: startMs ?? null,
    endMs: endMs ?? null,
    words: w
  }
}

export function parseSRT(text: string): Line[] {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\n+/)
    .map(block => {
      const lines = block.split('\n')
      if (lines.length < 3) return null
      const tm = lines[1].match(
        /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/
      )
      if (!tm) return null
      const lineText = stripHtmlTags(lines.slice(2).join('\n'))
      return buildLine(lineText, tsToMs(tm[1]), tsToMs(tm[2]))
    })
    .filter((l): l is Line => Boolean(l))
}

export function parseVTT(text: string): Line[] {
  const body = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n/i, '')
  return body
    .trim()
    .split(/\n\n+/)
    .map(block => {
      const lines = block.split('\n').filter(l => l.trim())
      if (!lines.length) return null
      const tIdx = lines.findIndex(l => l.includes('-->'))
      if (tIdx < 0) return null
      const tm = lines[tIdx].match(/([\d:.]+)\s*-->\s*([\d:.]+)/)
      if (!tm) return null
      const lineText = stripHtmlTags(lines.slice(tIdx + 1).join('\n'))
      return buildLine(lineText, tsToMs(tm[1]), tsToMs(tm[2]))
    })
    .filter((l): l is Line => Boolean(l))
}

const LRC_META_RE =
  /^\[(ti|ar|al|by|au|re|ve|length|language|lyricist|composer|translator)\s*:/i
const LRC_OFFSET_RE = /^\[offset:\s*([+-]?\d+)\s*\]/i
const LRC_TAG_RE = /^\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/

export function lrcTimeToMs(mm: string | number, ssStr: string | number): number {
  const m = parseInt(String(mm)) || 0
  const sp = String(ssStr).replace(',', '.').split('.')
  const s = parseInt(sp[0]) || 0
  const frac = sp[1] || '0'
  const fracMs =
    frac.length <= 2 ? (parseInt(frac) || 0) * 10 : parseInt(frac.slice(0, 3)) || 0
  return m * 60000 + s * 1000 + fracMs
}

function buildLineWithWordTimes(
  text: string,
  startMs: number,
  endMs: number,
  metaOffset = 0
): Line {
  const words: Word[] = []
  text = String(text || '')
  const re = /(?:<(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)>)|(\S+)/g
  let m: RegExpExecArray | null
  let pending: number | null = null
  while ((m = re.exec(text))) {
    if (m[0][0] === '<') {
      pending = lrcTimeToMs(m[1], m[2]) + metaOffset
    } else {
      words.push(makeWord(m[3].replace(/<[^>]+>/g, ''), pending, null))
      pending = null
    }
  }
  if (!words.length) {
    words.push(...splitWords(text).map(word => makeWord(word)))
  }
  return {
    id: uid('l'),
    text,
    startMs,
    endMs,
    words
  }
}

export function parseLRC(text: string, defaultDuration = 2000): Line[] {
  let metaOffset = 0
  const raw: { startMs: number; text: string }[] = []
  for (const line of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    const t = line.trim()
    if (!t) continue
    const mo = t.match(LRC_OFFSET_RE)
    if (mo) {
      metaOffset = parseInt(mo[1]) || 0
      continue
    }
    if (LRC_META_RE.test(t)) continue
    let rest = t
    const tags: number[] = []
    let m: RegExpMatchArray | null
    while ((m = rest.match(LRC_TAG_RE))) {
      tags.push(lrcTimeToMs(m[1], m[2]))
      rest = rest.slice(m[0].length)
    }
    if (!tags.length) continue
    const lineText = rest.trim()
    for (const startMs of tags) raw.push({ startMs, text: lineText })
  }
  raw.sort((a, b) => a.startMs - b.startMs)
  return raw.map((tl, i) => {
    const endMs = raw[i + 1] ? raw[i + 1].startMs - 1 : tl.startMs + defaultDuration
    return buildLineWithWordTimes(
      tl.text,
      tl.startMs + metaOffset,
      endMs + metaOffset,
      metaOffset
    )
  })
}

interface JsonLine {
  text?: unknown
  start?: unknown
  end?: unknown
  words?: Array<{
    word?: unknown
    start?: unknown
    end?: unknown
    letters?: Array<{ ch?: unknown; ms?: unknown; endMs?: unknown }>
  }>
}

function asTime(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null
}

export function parseLyricJson(text: string): Line[] {
  const data = JSON.parse(text) as unknown
  const arr: JsonLine[] = Array.isArray(data)
    ? (data as JsonLine[])
    : data && typeof data === 'object' && Array.isArray((data as { lines?: unknown }).lines)
      ? ((data as { lines: JsonLine[] }).lines)
      : []

  return arr.map(item => {
    const text = String(item.text ?? '')
    const words: Word[] = (item.words ?? []).map(w => {
      const letters: Letter[] | undefined = Array.isArray(w.letters)
        ? w.letters.map(l => ({
            ch: String(l.ch ?? ''),
            ms: asTime(l.ms),
            endMs: asTime(l.endMs)
          }))
        : undefined
      return {
        id: uid('w'),
        word: String(w.word ?? ''),
        startMs: asTime(w.start),
        endMs: asTime(w.end),
        letters
      }
    })
    if (!words.length) {
      words.push(...splitWords(text).map(w => makeWord(w)))
    }
    return {
      id: uid('l'),
      text,
      startMs: asTime(item.start),
      endMs: asTime(item.end),
      words
    }
  })
}

export function parseImported(
  fmt: string,
  text: string,
  defaultDuration = 2000
): Line[] {
  switch (fmt) {
    case 'srt':
      return parseSRT(text)
    case 'lrc':
      return parseLRC(text, defaultDuration)
    case 'vtt':
      return parseVTT(text)
    case 'json':
      return parseLyricJson(text)
    default:
      return []
  }
}

export function linesFromPlainText(text: string): Line[] {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => buildLine(line, null, null))
}
