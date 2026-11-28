import { state, opts } from './store.js'
import { getDuration } from './audio.js'

export function escHtml(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function ensureLetters(w) {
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

export function letterProgress(w, ms, offset = 0, wE = null) {
  if (!w.letters) return null
  const n = w.letters.length
  if (!n) return null
  const anchors = []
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

export function findActiveLineIdx(ms, lines = state.lines, offset = opts.globalOffset) {
  let active = -1
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (l.startMs === null) continue
    if (ms >= l.startMs + offset) active = i
    else break
  }
  return active
}

export function buildWordSpans(words) {
  if (!words || !words.length) return ''
  const hasSync = words.some(w => w.startMs !== null)
  if (!hasSync) return escHtml(words.map(w => w.word).join(' '))
  return words
    .map(
      (w, wi) =>
        '<span class="kword" data-wi="' + wi + '">' + escHtml(w.word) + '</span>'
    )
    .join(' ')
}

export function applyWordStates(row, line, ms, offset = 0) {
  if (!row || !line) return
  const wordEls = row.querySelectorAll('.kword')
  const words = line.words || []
  if (!wordEls.length || !words.length) return
  wordEls.forEach((wEl, wi) => {
    const w = words[wi]
    const wasDone = wEl.classList.contains('kw-done')
    const wasNow = wEl.classList.contains('kw-now')
    let isDone = false
    let isNow = false
    let progress = 0
    if (w && w.startMs !== null) {
      const wS = w.startMs + offset
      let wE =
        w.endMs !== null
          ? w.endMs + offset
          : words[wi + 1]?.startMs != null
            ? words[wi + 1].startMs + offset
            : null
      if (wE == null)
        wE =
          line.endMs != null
            ? line.endMs + offset
            : wS + opts.defaultDuration
      if (ms > wE) {
        isDone = true
        progress = 100
      } else if (ms >= wS) {
        isNow = true
        const lp = letterProgress(w, ms, offset, wE)
        progress =
          lp != null
            ? lp
            : Math.max(0, Math.min(100, ((ms - wS) / Math.max(1, wE - wS)) * 100))
      }
    }
    if (isDone !== wasDone) wEl.classList.toggle('kw-done', isDone)
    if (isNow !== wasNow) wEl.classList.toggle('kw-now', isNow)
    if (isNow) wEl.style.setProperty('--progress', progress.toFixed(1) + '%')
    else if (!isDone && (wasNow || wasDone)) wEl.style.setProperty('--progress', '0%')
  })
}

let lastKaraokeActive = -1

function makeRowHtml(kind, html) {
  const row = document.createElement('div')
  row.className = 'krow ' + kind
  row.innerHTML = html
  return row
}

export function setCurZone(line, animate) {
  const zone = document.getElementById('kzone-cur')
  if (!zone) return
  const row = makeRowHtml(
    'krow-cur' + (animate ? ' anim-in-cur' : ''),
    line
      ? buildWordSpans(line.words)
      : '<span style="color:rgba(255,255,255,.08);font-size:clamp(9px,2cqw,14px)">&#9679; &#9679; &#9679;</span>'
  )
  row.id = 'kcur-row'
  zone.innerHTML = ''
  zone.appendChild(row)
}

export function setNxtZone(line, animate) {
  const zone = document.getElementById('kzone-nxt')
  if (!zone) return
  const row = makeRowHtml(
    'krow-nxt' + (animate ? ' anim-in-nxt' : ''),
    line ? escHtml(line.text) : ''
  )
  row.id = 'knxt-row'
  zone.innerHTML = ''
  zone.appendChild(row)
}

export function renderKaraoke() {
  lastKaraokeActive = -1
  const empty = document.getElementById('kscreenEmpty')
  if (empty) empty.style.display = state.lines.length ? 'none' : 'flex'
  setCurZone(null, false)
  setNxtZone(null, false)
}

export function patchKaraokeLines(indices) {
  if (
    indices.includes(lastKaraokeActive) ||
    indices.includes(lastKaraokeActive + 1)
  ) {
    const cur = lastKaraokeActive >= 0 ? state.lines[lastKaraokeActive] : null
    const nxt =
      lastKaraokeActive >= 0 && lastKaraokeActive + 1 < state.lines.length
        ? state.lines[lastKaraokeActive + 1]
        : null
    setCurZone(cur, false)
    setNxtZone(nxt, false)
  }
}

export function transitionKscreen(newIdx) {
  const cur =
    newIdx >= 0 && newIdx < state.lines.length ? state.lines[newIdx] : null
  const nxt =
    newIdx >= 0 && newIdx + 1 < state.lines.length ? state.lines[newIdx + 1] : null
  const empty = document.getElementById('kscreenEmpty')
  if (empty) empty.style.display = state.lines.length ? 'none' : 'flex'
  setCurZone(cur, true)
  setNxtZone(nxt, true)
}

export function updateKaraokeActive(ms) {
  const dur = getDuration()
  if (dur) {
    const pb = document.getElementById('kscreenProgress')
    if (pb) pb.style.width = Math.min(100, (ms / (dur * 1000)) * 100) + '%'
  }
  if (!state.lines.length) return -1

  const found = findActiveLineIdx(ms)
  if (found !== lastKaraokeActive) {
    lastKaraokeActive = found
    transitionKscreen(found)
  }
  if (found >= 0 && state.lines[found]) {
    applyWordStates(
      document.getElementById('kcur-row'),
      state.lines[found],
      ms,
      opts.globalOffset
    )
  }
  return found
}

export function getLastKaraokeActive() {
  return lastKaraokeActive
}