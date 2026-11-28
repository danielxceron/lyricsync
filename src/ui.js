import { state, opts, subscribe, setOpt } from './store.js'
import { generateFile } from './exporters.js'

const LS_OPTS = 'lyricsync:opts'
const LS_PROJECT = 'lyricsync:project'

let toastTimer = null

export function showToast(msg) {
  const t = document.getElementById('toast')
  if (!t) return
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200)
}

export function updateStats() {
  const synced = state.lines.filter(l => l.startMs !== null).length
  document.getElementById('statLines').textContent = state.lines.length
  document.getElementById('statSynced').textContent = synced
  document.getElementById('statWords').textContent = state.lines.reduce(
    (a, l) => a + l.words.length,
    0
  )
  const warn = checkLineIssues()
  const el = document.getElementById('statIssues')
  if (el) {
    if (warn) {
      el.textContent = warn
      el.classList.add('warn')
    } else {
      el.textContent = ''
      el.classList.remove('warn')
    }
  }
  updateSyncProgressBar()
}

function checkLineIssues() {
  let issues = 0
  state.lines.forEach((l, i) => {
    if (l.startMs === null) return
    if (l.endMs !== null && l.endMs <= l.startMs) issues++
    l.words.forEach((w, j) => {
      if (w.startMs === null) return
      if (w.endMs !== null && w.endMs <= w.startMs) issues++
      if (w.startMs !== null && l.startMs !== null && w.startMs + opts.globalOffset < l.startMs + opts.globalOffset - 1)
        issues++
      if (
        l.endMs !== null &&
        w.endMs !== null &&
        w.endMs + opts.globalOffset > l.endMs + opts.globalOffset + 1
      )
        issues++
    })
  })
  if (!issues && state.lines.length > 1) {
    const sorted = state.lines
      .filter(l => l.startMs !== null)
      .sort((a, b) => a.startMs - b.startMs)
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const cur = sorted[i]
      if (prev.endMs !== null && cur.startMs < prev.endMs) issues++
    }
  }
  return issues ? issues + ' problema(s) de timing' : ''
}

export function updateSyncProgressBar() {
  const total = state.lines.length
  const synced = state.lines.filter(l => l.startMs !== null).length
  const bar = document.getElementById('syncProgress')
  if (bar)
    bar.style.width = (total ? (synced / total) * 100 : 0) + '%'
  const count = document.getElementById('syncCount')
  if (count) count.textContent = synced + '/' + total
}

export function renderSrtPreview() {
  const raw = generateFile('srt', {
    lines: state.lines,
    onlySynced: false,
    includeWords: true,
    offset: opts.globalOffset,
    defaultDuration: opts.defaultDuration
  })
  const el = document.getElementById('srtPreview')
  if (!el) return
  const html = raw
    .split('\n')
    .map(line => {
      if (/^\d+$/.test(line.trim()))
        return '<span class="srt-num">' + line + '</span>'
      if (/-->/.test(line)) return '<span class="srt-time">' + line + '</span>'
      if (/^\{\\k/.test(line))
        return '<span class="srt-tag">' + line + '</span>'
      return '<span class="srt-text">' + line + '</span>'
    })
    .join('\n')
  el.innerHTML = html || '\u2014 sin contenido \u2014'
}

export function copyPreview() {
  const text = generateFile('srt', {
    lines: state.lines,
    onlySynced: false,
    includeWords: false,
    offset: opts.globalOffset,
    defaultDuration: opts.defaultDuration
  })
  navigator.clipboard
    .writeText(text)
    .then(() => showToast('Copiado al portapapeles'))
    .catch(() => showToast('No se pudo copiar'))
}

// TABS
export function initTabs() {
  document.querySelectorAll('.panel-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document
        .querySelectorAll('.panel-tab')
        .forEach(t => t.classList.remove('active'))
      tab.classList.add('active')
      ;['import', 'preview', 'export', 'options'].forEach(id => {
        const el = document.getElementById('tab-' + id)
        if (el) el.classList.toggle('active', id === tab.dataset.tab)
      })
      if (tab.dataset.tab === 'preview') renderSrtPreview()
    })
  })
}

// PERSISTENCIA DE OPCIONES + AUTOSAVE DE PROYECTO
let persistTimer = null

function persistOptions() {
  clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    try {
      localStorage.setItem(LS_OPTS, JSON.stringify(opts))
    } catch (e) {}
  }, 250)
}

function persistProject() {
  clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    try {
      localStorage.setItem(
        LS_PROJECT,
        JSON.stringify({ lines: state.lines, savedAt: Date.now() })
      )
    } catch (e) {}
  }, 800)
}

export function loadPersistedState() {
  let restored = false
  try {
    const o = JSON.parse(localStorage.getItem(LS_OPTS) || '{}')
    for (const k of Object.keys(o)) {
      if (k in opts && typeof o[k] === typeof opts[k]) opts[k] = o[k]
    }
  } catch (e) {}
  try {
    const p = localStorage.getItem(LS_PROJECT)
    if (p) {
      const data = JSON.parse(p)
      if (Array.isArray(data.lines) && data.lines.length) {
        state.lines = data.lines
        restored = true
      }
    }
  } catch (e) {}
  return restored
}

export function clearPersistedProject() {
  useStateLocalStorage(false)
  try {
    localStorage.removeItem(LS_PROJECT)
  } catch (e) {}
}

export function useStateLocalStorage(enabled) {
  const unsubs = []
  if (enabled) {
    unsubs.push(subscribe('opts', persistOptions))
    unsubs.push(subscribe('lines', persistProject))
  }
  return () => unsubs.forEach(fn => fn())
}

// OPTIONS
export function initOptions() {
  const bindToggle = (id, key) => {
    const el = document.getElementById(id)
    if (!el) return
    el.addEventListener('click', () => {
      setOpt(key, !opts[key])
      el.classList.toggle('on', opts[key])
    })
  }
  bindToggle('optAutoAdvance', 'autoAdvance')
  bindToggle('optAutoScroll', 'autoScroll')
  bindToggle('optEndOnSecondClick', 'endOnSecondClick')

  const dur = document.getElementById('optDefaultDuration')
  if (dur) {
    dur.value = opts.defaultDuration
    dur.addEventListener('input', e => {
      setOpt('defaultDuration', parseInt(e.target.value) || 2000)
    })
  }
  const off = document.getElementById('optGlobalOffset')
  if (off) {
    off.value = opts.globalOffset
    off.addEventListener('input', e => {
      setOpt('globalOffset', parseInt(e.target.value) || 0)
    })
  }
}