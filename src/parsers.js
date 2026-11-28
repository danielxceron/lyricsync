import { tsToMs } from './timestamps.js'

export function stripHtmlTags(s) {
  return (s || '').replace(/<[^>]+>/g, '')
}

export function splitWords(text) {
  return (text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

export function buildLine(text, startMs, endMs, words) {
  const w =
    words || splitWords(text).map(word => ({ word, startMs: null, endMs: null }))
  return {
    text,
    startMs: startMs ?? null,
    endMs: endMs ?? null,
    words: w
  }
}

export function parseSRT(text) {
  return String(text || '')
    .trim()
    .split(/\n\n+/)
    .map(block => {
      const lines = block.split('\n')
      if (lines.length < 3) return null
      const tm = lines[1].match(
        /(\d{1,2}:\d{2}:\d{2}[,\.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,\.]\d{1,3})/
      )
      if (!tm) return null
      const lineText = stripHtmlTags(lines.slice(2).join('\n'))
      return buildLine(lineText, tsToMs(tm[1]), tsToMs(tm[2]))
    })
    .filter(Boolean)
}

export function parseVTT(text) {
  const body = String(text || '').replace(/^WEBVTT[^\n]*\n/i, '')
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
    .filter(Boolean)
}

const LRC_META_RE =
  /^\[(ti|ar|al|by|au|re|ve|length|language|lyricist|composer|translator)\s*:/i
const LRC_OFFSET_RE = /^\[offset:\s*([+-]?\d+)\s*\]/i
const LRC_TAG_RE = /^\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/

export function lrcTimeToMs(mm, ssStr) {
  const m = parseInt(mm) || 0
  const sp = String(ssStr).replace(',', '.').split('.')
  const s = parseInt(sp[0]) || 0
  const frac = sp[1] || '0'
  const fracMs =
    frac.length <= 2 ? (parseInt(frac) || 0) * 10 : (parseInt(frac.slice(0, 3)) || 0)
  return m * 60000 + s * 1000 + fracMs
}

function buildLineWithWordTimes(text, startMs, endMs, metaOffset = 0) {
  const words = []
  text = String(text || '')
  const re = /(?:<(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)>)|(\S+)/g
  let m
  let pending = null
  while ((m = re.exec(text))) {
    if (m[0][0] === '<') {
      pending = lrcTimeToMs(m[1], m[2]) + metaOffset
    } else {
      words.push({
        word: m[3].replace(/<[^>]+>/g, ''),
        startMs: pending,
        endMs: null
      })
      pending = null
    }
  }
  if (!words.length) {
    words.push(...splitWords(text).map(word => ({ word, startMs: null, endMs: null })))
  }
  return { text, startMs, endMs, words }
}

export function parseLRC(text, defaultDuration = 2000) {
  let metaOffset = 0
  const raw = []
  for (const line of String(text || '').split('\n')) {
    const t = line.trim()
    if (!t) continue
    const mo = t.match(LRC_OFFSET_RE)
    if (mo) {
      metaOffset = parseInt(mo[1]) || 0
      continue
    }
    if (LRC_META_RE.test(t)) continue
    let rest = t
    const tags = []
    let m
    while ((m = rest.match(LRC_TAG_RE))) {
      tags.push(lrcTimeToMs(m[1], m[2]))
      rest = rest.slice(m[0].length)
    }
    if (!tags.length) continue
    const text = rest.trim()
    for (const startMs of tags) raw.push({ startMs, text })
  }
  raw.sort((a, b) => a.startMs - b.startMs)
  return raw.map((tl, i) => {
    const endMs = raw[i + 1] ? raw[i + 1].startMs - 1 : tl.startMs + defaultDuration
    return buildLineWithWordTimes(tl.text, tl.startMs + metaOffset, endMs + metaOffset, metaOffset)
  })
}

export function parseLyricJson(text) {
  const data = JSON.parse(text)
  const arr = Array.isArray(data)
    ? data
    : data && Array.isArray(data.lines)
      ? data.lines
      : []
  return arr.map(item => ({
    text: String(item.text || ''),
    startMs: item.start ?? null,
    endMs: item.end ?? null,
    words: (item.words || []).map(w => ({
      word: String(w.word || ''),
      startMs: w.start ?? null,
      endMs: w.end ?? null,
      letters: Array.isArray(w.letters)
        ? w.letters.map(l => ({ ch: String(l.ch || ''), ms: l.ms ?? null, endMs: l.endMs ?? null }))
        : undefined
    }))
  })).map(l => {
    if (!l.words.length) {
      l.words = splitWords(l.text).map(word => ({ word, startMs: null, endMs: null }))
    }
    return l
  })
}