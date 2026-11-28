import { state, opts } from './store.js'
import { getCurrentMs, getDuration } from './audio.js'
import { escHtml, buildWordSpans, applyWordStates, findActiveLineIdx } from './karaoke.js'

const CHANNEL = 'lyric-sync-v1'

let BC = null
let presenterOpen = false
let presenterWin = null
let presenterCheckInterval = null
let lastSent = { idx: -2, ms: -1 }

function serializeWords(words) {
  return (words || []).map(w => ({
    word: w.word,
    startMs: w.startMs,
    endMs: w.endMs,
    letters: w.letters
      ? w.letters.map(l => ({ ch: l.ch, ms: l.ms ?? null, endMs: l.endMs ?? null }))
      : undefined
  }))
}

function currentFrame() {
  const ms = getCurrentMs()
  const idx = findActiveLineIdx(ms)
  return { idx, ms }
}

export function initPresenterSender() {
  if (BC) return
  BC = new BroadcastChannel(CHANNEL)
  BC.addEventListener('message', ev => {
    if (ev.data.type === 'ready' && presenterOpen) {
      const { idx, ms } = currentFrame()
      presenterPush(idx, ms)
      sendTheme()
    }
  })
}

function sendTheme() {
  let bg = ''
  try {
    bg = localStorage.getItem('lyricsync:bg') || ''
  } catch (e) {}
  if (BC) BC.postMessage({ type: 'theme', bg })
}

export function setPresenterTheme(urlOrNull) {
  if (BC) BC.postMessage({ type: 'theme', bg: urlOrNull || '' })
}

export function presenterPush(lineIdx, ms) {
  if (!presenterOpen || !BC) return
  if (lineIdx === lastSent.idx && Math.abs(ms - lastSent.ms) < 40) return
  lastSent = { idx: lineIdx, ms }
  const line = lineIdx >= 0 && lineIdx < state.lines.length ? state.lines[lineIdx] : null
  const next =
    lineIdx >= 0 && lineIdx + 1 < state.lines.length ? state.lines[lineIdx + 1] : null
  BC.postMessage({
    type: 'frame',
    lineIdx,
    ms,
    offset: opts.globalOffset,
    progress: getDuration() ? ms / (getDuration() * 1000) : 0,
    cur: line
      ? { text: line.text, endMs: line.endMs, words: serializeWords(line.words) }
      : null,
    nxt: next ? { text: next.text } : null
  })
}

export function openPresenter(showToast) {
  if (presenterOpen && presenterWin && !presenterWin.closed) {
    presenterWin.focus()
    return
  }
  const outWindowURL = 'out.html'
  presenterWin = window.open(
    outWindowURL,
    'lyricPresenter',
    'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,scrollbars=no'
  )
  if (!presenterWin) {
    if (showToast) showToast('Popup bloqueado \u2014 permite popups en la barra del navegador')
    return
  }
  presenterOpen = true
  const btn = document.getElementById('launchBtn')
  if (btn) {
    btn.innerHTML = '&#9209; Presentando'
    btn.classList.add('presenting')
  }
  if (presenterCheckInterval) clearInterval(presenterCheckInterval)
  presenterCheckInterval = setInterval(() => {
    if (presenterWin.closed) {
      clearInterval(presenterCheckInterval)
      presenterWin = null
      presenterOpen = false
      lastSent = { idx: -2, ms: -1 }
      if (btn) {
        btn.innerHTML = '&#9654; Presentar'
        btn.classList.remove('presenting')
      }
    }
  }, 800)
}

export function getPresenterOpen() {
  return presenterOpen
}

// ---------------------------------------------------------------- CLIENTE (out.html)

export function initPresenterClient() {
  const bc = new BroadcastChannel(CHANNEL)
  let lastLineIdx = -2

  const curZone = document.getElementById('kzone-cur')
  const nxtZone = document.getElementById('kzone-nxt')
  const pb = document.getElementById('kscreenProgress')
  const ptime = document.getElementById('ptime')
  const empty = document.getElementById('kempty')

  function setCur(data, anim) {
    if (!curZone) return
    const row = document.createElement('div')
    row.id = 'kcur-row'
    row.className = 'krow krow-cur' + (anim ? ' anim-in-cur' : '')
    row.innerHTML = data
      ? data.words && data.words.length
        ? buildWordSpans(data.words)
        : escHtml(data.text)
      : '<span style="color:rgba(255,255,255,.06)">&#9679; &#9679; &#9679;</span>'
    curZone.innerHTML = ''
    curZone.appendChild(row)
  }

  function setNxt(data, anim) {
    if (!nxtZone) return
    const row = document.createElement('div')
    row.id = 'knxt-row'
    row.className = 'krow krow-nxt' + (anim ? ' anim-in-nxt' : '')
    row.innerHTML = data ? escHtml(data.text) : ''
    nxtZone.innerHTML = ''
    nxtZone.appendChild(row)
  }

  bc.addEventListener('message', ev => {
    const d = ev.data
    if (!d || d.type === 'theme') {
      if (d && d.type === 'theme') {
        const bg = d.bg || ''
        document.documentElement.style.setProperty(
          '--kscreen-bg',
          bg ? 'url("' + bg + '")' : ''
        )
      }
      return
    }
    if (d.type !== 'frame') return
    if (pb) pb.style.width = (d.progress || 0) * 100 + '%'

    if (d.lineIdx !== lastLineIdx) {
      lastLineIdx = d.lineIdx
      if (empty) empty.style.display = 'none'
      if (ptime) ptime.textContent = d.cur ? d.cur.text.slice(0, 60) : '\u2014'
      setCur(d.cur, true)
      setNxt(d.nxt, true)
    }

    if (d.cur) {
      const row = document.getElementById('kcur-row')
      applyWordStates(
        row,
        { text: d.cur.text, endMs: d.cur.endMs, words: d.cur.words },
        d.ms || 0,
        d.offset || 0
      )
    }

    if (ptime) {
      const ms = d.ms || 0
      const h = Math.floor(ms / 3600000)
      const m = Math.floor((ms % 3600000) / 60000)
      const s = Math.floor((ms % 60000) / 1000)
      ptime.textContent =
        String(h).padStart(2, '0') +
        ':' +
        String(m).padStart(2, '0') +
        ':' +
        String(s).padStart(2, '0')
    }
  })

  bc.postMessage({ type: 'ready' })
}