import { msToSrtTs, msToVttTs, msToLrcTs, msToAssTs } from './timestamps.js'

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function resolveEnd(line, offset, defaultDuration) {
  return (line.endMs ?? (line.startMs ?? 0) + defaultDuration) + offset
}

function wordRange(w, lineStart, offset, fallback = 300) {
  const s = w.startMs !== null ? w.startMs + offset : lineStart
  const e = w.endMs !== null ? w.endMs + offset : s + fallback
  return { s, e }
}

export function generateFile(
  format,
  { lines, onlySynced = false, includeWords = false, offset = 0, defaultDuration = 2000 }
) {
  const sel = lines.filter(l => !onlySynced || l.startMs !== null)
  switch (format) {
    case 'json':
      return genJSON(sel, { includeWords, offset, defaultDuration })
    case 'lrc':
      return genLRC(sel, { includeWords, offset, defaultDuration })
    case 'vtt':
      return genVTT(sel, { includeWords, offset, defaultDuration })
    case 'ass':
      return genASS(sel, { includeWords, offset, defaultDuration })
    case 'srt-word':
      return genSRTWord(sel, { includeWords, offset, defaultDuration })
    case 'srt-karaoke':
      return genSRTKaraoke(sel, { includeWords, offset, defaultDuration })
    default:
      return genSRT(sel, { includeWords, offset, defaultDuration })
  }
}

function genSRT(lines, o) {
  let out = ''
  lines.forEach((line, idx) => {
    const startMs = (line.startMs ?? 0) + o.offset
    const endMs = resolveEnd(line, o.offset, o.defaultDuration)
    out +=
      idx + 1 +
      '\n' + msToSrtTs(startMs) + ' --> ' + msToSrtTs(endMs) + '\n' +
      escHtml(line.text) +
      '\n\n'
  })
  return out.trim()
}

function genVTT(lines, o) {
  let out = 'WEBVTT\n\n'
  lines.forEach((line, idx) => {
    const startMs = (line.startMs ?? 0) + o.offset
    const endMs = resolveEnd(line, o.offset, o.defaultDuration)
    out +=
      idx + 1 +
      '\n' + msToVttTs(startMs) + ' --> ' + msToVttTs(endMs) + '\n' +
      escHtml(line.text) +
      '\n\n'
  })
  return out.trim()
}

function genSRTKaraoke(lines, o) {
  let out = ''
  lines.forEach((line, idx) => {
    const startMs = (line.startMs ?? 0) + o.offset
    const endMs = resolveEnd(line, o.offset, o.defaultDuration)
    const hw = o.includeWords && line.words.some(w => w.startMs !== null)
    out += idx + 1 + '\n' + msToSrtTs(startMs) + ' --> ' + msToSrtTs(endMs) + '\n'
    if (hw) {
      out += line.words
        .map(w => {
          const { s, e } = wordRange(w, startMs, o.offset)
          return '{\\kf' + Math.round((e - s) / 10) + '}' + escHtml(w.word)
        })
        .join(' ')
    } else {
      out += escHtml(line.text)
    }
    out += '\n\n'
  })
  return out.trim()
}

function genSRTWord(lines, o) {
  let out = ''
  let cue = 0
  for (const line of lines) {
    if (o.includeWords && line.words.some(w => w.startMs !== null)) {
      for (const w of line.words) {
        if (w.startMs === null) continue
        cue++
        const { s, e } = wordRange(w, (line.startMs ?? 0) + o.offset, o.offset)
        out += cue + '\n' + msToSrtTs(s) + ' --> ' + msToSrtTs(e) + '\n' + escHtml(w.word) + '\n\n'
      }
    } else {
      cue++
      const startMs = (line.startMs ?? 0) + o.offset
      const endMs = resolveEnd(line, o.offset, o.defaultDuration)
      out += cue + '\n' + msToSrtTs(startMs) + ' --> ' + msToSrtTs(endMs) + '\n' + escHtml(line.text) + '\n\n'
    }
  }
  return out.trim()
}

function genLRC(lines, o) {
  let out = ''
  if (o.offset !== 0) out += '[offset:' + o.offset + ']\n'
  for (const line of lines) {
    if (line.startMs === null) continue
    const startMs = line.startMs + o.offset
    const hw = o.includeWords && line.words.some(w => w.startMs !== null)
    out += '[' + msToLrcTs(startMs) + ']'
    if (hw) {
      line.words.forEach((w, wi) => {
        if (wi) out += ' '
        if (w.startMs !== null) out += '<' + msToLrcTs(w.startMs + o.offset) + '>'
        out += w.word
      })
    } else {
      out += line.text
    }
    out += '\n'
  }
  return out.trimEnd()
}

function genASS(lines, o) {
  let out = '[Script Info]\n'
  out += 'Title: LyricSync Karaoke\n'
  out += 'ScriptType: v4.00+\n'
  out += 'PlayResX: 1920\n'
  out += 'PlayResY: 1080\n'
  out += 'WrapStyle: 0\n\n'
  out += '[V4+ Styles]\n'
  out += 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'
  out += 'Style: Default,Segoe UI,72,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2.5,1.2,8,50,50,40,1\n\n'
  out += '[Events]\n'
  out += 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
  for (const line of lines) {
    const startMs = (line.startMs ?? 0) + o.offset
    let endMs = resolveEnd(line, o.offset, o.defaultDuration)
    if (endMs <= startMs) endMs = startMs + o.defaultDuration
    const hw = o.includeWords && line.words.some(w => w.startMs !== null)
    let text
    if (hw) {
      text = line.words
        .map(w => {
          const { s, e } = wordRange(w, startMs, o.offset)
          return '{\\k' + Math.max(1, Math.round((e - s) / 10)) + '}' + escHtml(w.word)
        })
        .join(' ')
    } else {
      text = escHtml(line.text || ' ')
    }
    out +=
      'Dialogue: 0,' +
      msToAssTs(startMs) + ',' + msToAssTs(endMs) +
      ',Default,,0,0,0,,' + text + '\n'
  }
  return out.trim()
}

function genJSON(lines, o) {
  const data = {
    format: 'lyricsync-json',
    version: 1,
    exportedAt: new Date().toISOString(),
    source: 'LyricSync',
    offset: o.offset,
    defaultDuration: o.defaultDuration,
    includeWords: o.includeWords,
    lines: lines.map((l, i) => ({
      index: i + 1,
      text: l.text,
      start: (l.startMs ?? 0) + o.offset,
      end: resolveEnd(l, o.offset, o.defaultDuration),
      ...(o.includeWords
        ? {
            words: l.words.map(w => ({
              word: w.word,
              start: w.startMs !== null ? w.startMs + o.offset : null,
              end: w.endMs !== null ? w.endMs + o.offset : null,
              ...(w.letters && w.letters.some(x => x.ms != null || x.endMs != null)
                ? {
                    letters: w.letters.map(x => ({
                      ch: x.ch,
                      ms: x.ms ?? null,
                      endMs: x.endMs ?? null
                    }))
                  }
                : {})
            }))
          }
        : {})
    }))
  }
  return JSON.stringify(data, null, 2)
}