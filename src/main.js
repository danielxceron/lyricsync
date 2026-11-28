import {
  state,
  opts,
  pushHistory,
  undo,
  redo,
  clearHistory,
  setMode,
  setOpt,
  notifyLines,
  subscribe,
  hasHistory,
  hasFuture
} from './store.js'
import * as audio from './audio.js'
import {
  getDuration,
  getCurrentMs,
  isPlaying,
  togglePlay,
  loadAudioFile,
  seekToMs,
  setPlaybackRate,
  computePeaks,
  startCalibrationBeeps
} from './audio.js'
import {
  renderKaraoke,
  updateKaraokeActive,
  getLastKaraokeActive
} from './karaoke.js'
import {
  renderLyrics as renderEditorLyrics,
  patchLines,
  highlightCurrentLine,
  initLyricsList,
  handleLineClick
} from './render.js'
import {
  showToast,
  updateStats,
  updateSyncProgressBar,
  renderSrtPreview,
  initTabs,
  initOptions,
  loadPersistedState,
  useStateLocalStorage,
  clearPersistedProject
} from './ui.js'
import {
  initPresenterSender,
  openPresenter,
  presenterPush,
  setPresenterTheme
} from './presenter.js'
import { parseSRT, parseLRC, parseVTT, parseLyricJson, buildLine } from './parsers.js'
import { generateFile } from './exporters.js'
import { msToDisplay } from './timestamps.js'

// ---------- estado de UI local ----------
let selectedFormat = 'srt'
let rafId = null
let peaks = null
let loopA = null
let loopB = null
let loopOn = false
let calibrating = false
let calSession = null
let calTaps = []

// ---------- bootstrap ----------
audio.initAudio()
initLyricsList()
initPresenterSender()
const restored = loadPersistedState()
initOptions()
initTabs()
const stopLS = useStateLocalStorage(true)

if (restored) {
  renderEditorLyrics()
  renderKaraoke()
  showToast('Sesion recuperada desde autosave')
}
updateStats()
updateUndoButtons()
buildOnboarding()
setupWaveformUI()

// ---------- reproducción ----------
const playBtn = document.getElementById('playBtn')

function updatePlayBtn() {
  playBtn.innerHTML = isPlaying() ? '&#9646;&#9646;' : '&#9654;'
}

function updateTimeUI(ms) {
  document.getElementById('currentTime').textContent = msToDisplay(ms)
  document.getElementById('globalTime').textContent = msToDisplay(ms)
  const pct = getDuration() ? (ms / (getDuration() * 1000)) * 100 : 0
  document.getElementById('progressFill').style.width = pct + '%'
  const head = document.getElementById('wfHead')
  if (head) head.style.left = Math.min(100, pct) + '%'
  highlightCurrentLine(ms)
  const idx = updateKaraokeActive(ms)
  presenterPush(idx, ms)
  if (loopOn && loopA != null && loopB != null && ms >= loopB) {
    seekToMs(loopA)
    return
  }
}

function rafLoop() {
  updateTimeUI(getCurrentMs())
  rafId = requestAnimationFrame(rafLoop)
}

function startRaf() {
  if (!rafId) rafId = requestAnimationFrame(rafLoop)
}

function stopRaf() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

audio.subscribeAudio('playstate', () => {
  if (isPlaying()) startRaf()
  else {
    stopRaf()
    updateTimeUI(getCurrentMs())
  }
  updatePlayBtn()
})
audio.subscribeAudio('ended', () => {
  stopRaf()
  updatePlayBtn()
})
audio.subscribeAudio('time', () => updateTimeUI(getCurrentMs()))
audio.subscribeAudio('metadata', () => {
  document.getElementById('totalTime').textContent = msToDisplay(getDuration() * 1000)
  updateTimeUI(getCurrentMs())
})

function onAudioFile(file) {
  if (!file) return
  loadAudioFile(file)
  const name = file.name.replace(/\.[^.]+$/, '')
  document.getElementById('trackName').textContent = name
  document.getElementById('dropZone').style.display = 'none'
  document.getElementById('audioPlayer').classList.add('visible')
  loopA = loopB = null
  loopOn = false
  updateLoopUi()
  buildWaveform()
}

playBtn.addEventListener('click', () => {
  if (!togglePlay()) showToast('Carga un archivo de audio primero')
})

document.getElementById('audioFile').addEventListener('change', e =>
  onAudioFile(e.target.files[0])
)

const dz = document.getElementById('dropZone')
dz.addEventListener('dragover', e => {
  e.preventDefault()
  dz.classList.add('drag-over')
})
dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'))
dz.addEventListener('drop', e => {
  e.preventDefault()
  dz.classList.remove('drag-over')
  const f = e.dataTransfer.files[0]
  if (f && f.type.startsWith('audio/')) onAudioFile(f)
})

document.getElementById('progressBar').addEventListener('click', e => {
  if (!getDuration()) return
  const rect = e.currentTarget.getBoundingClientRect()
  seekToMs(((e.clientX - rect.left) / rect.width) * getDuration() * 1000)
})

document.querySelectorAll('.speed-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.speed-btn')
      .forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    setPlaybackRate(parseFloat(btn.dataset.speed))
  })
})

document.getElementById('kscreen').addEventListener('click', () => {
  const idx = getLastKaraokeActive()
  const l = idx >= 0 && idx < state.lines.length ? state.lines[idx] : null
  if (l && l.startMs !== null) {
    seekToMs(l.startMs + opts.globalOffset)
  }
})

// ---------- waveform ----------
function setupWaveformUI() {
  const canvas = document.getElementById('wfCanvas')
  if (!canvas) return
  const waveSeek = e => {
    if (!getDuration()) return
    const rect = canvas.getBoundingClientRect()
    let x
    if (e.touches && e.touches[0]) x = e.touches[0].clientX - rect.left
    else x = e.clientX - rect.left
    const f = Math.max(0, Math.min(1, x / rect.width))
    seekToMs(f * getDuration() * 1000)
    e.preventDefault && e.preventDefault()
  }
  canvas.addEventListener('mousedown', waveSeek)
  canvas.addEventListener('touchstart', waveSeek, { passive: false })
  let dragging = false
  canvas.addEventListener('mousedown', () => (dragging = true))
  document.addEventListener('mousemove', e => {
    if (dragging) waveSeek(e)
  })
  document.addEventListener('mouseup', () => (dragging = false))
  canvas.addEventListener('touchmove', e => {
    if (dragging) waveSeek(e)
  }, { passive: false })
  document.addEventListener('touchend', () => (dragging = false))
  window.addEventListener('resize', () => drawWaveform())
}

async function buildWaveform() {
  const url = audio.getObjectUrl()
  const canvas = document.getElementById('wfCanvas')
  if (!url || !canvas) return
  try {
    peaks = await computePeaks(url, 900)
    drawWaveform()
  } catch (e) {}
}

function drawWaveform() {
  const canvas = document.getElementById('wfCanvas')
  if (!canvas || !peaks) return
  const rect = canvas.getBoundingClientRect()
  if (!rect.width) return
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.max(1, Math.round(rect.width * dpr))
  canvas.height = 48 * dpr
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, rect.width, 48)
  const n = peaks.length
  const bw = rect.width / n
  c.fillStyle = 'rgba(255,255,255,0.14)'
  for (let i = 0; i < n; i++) {
    const amp = Math.max(1.5, Math.max(Math.abs(peaks[i].min), Math.abs(peaks[i].max)) * 20)
    c.fillRect(i * bw, 24 - amp, Math.max(1, bw - 1), amp * 2)
  }
  // marcadores de líneas sincronizadas
  const durMs = getDuration() * 1000
  if (durMs) {
    c.fillStyle = 'rgba(255,215,0,0.7)'
    state.lines.forEach(l => {
      if (l.startMs === null) return
      const x = ((l.startMs + opts.globalOffset) / durMs) * rect.width
      c.fillRect(x, 0, 1.5, 48)
    })
    c.fillStyle = 'rgba(255,107,53,0.9)'
    c.fillRect(0, 0, 1.5, 48)
  }
}

subscribe('lines', () => drawWaveform())
subscribe('opts', () => {
  drawWaveform()
  renderEditorLyrics()
  renderKaraoke()
})

// ---------- importar ----------
function applyLines(lines, msg) {
  pushHistory()
  state.lines = lines
  state.activeIndex = -1
  renderEditorLyrics()
  renderKaraoke()
  updateStats()
  notifyLines()
  if (msg) showToast(msg)
}

document.getElementById('importBtn').addEventListener('click', () => {
  const raw = document.getElementById('lyricsInput').value
  if (!raw.trim()) {
    showToast('Pega una letra primero')
    return
  }
  const lines = raw.split('\n').map(line => buildLine(line, null, null))
  applyLines(lines, lines.length + ' lineas importadas')
})

document.getElementById('clearLyricsBtn').addEventListener('click', () => {
  document.getElementById('lyricsInput').value = ''
})

document.querySelectorAll('.import-file-btn').forEach(btn => {
  const input = btn.querySelector('input[type="file"]')
  btn.addEventListener('click', () => {
    if (input) input.click()
  })
  if (input) {
    input.addEventListener('change', e => {
      const file = e.target.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = ev =>
        parseImported(btn.dataset.fmt, ev.target.result, file.name)
      reader.readAsText(file)
      e.target.value = ''
    })
  }
})

function parseImported(fmt, text, filename) {
  let lines
  try {
    if (fmt === 'srt') lines = parseSRT(text)
    else if (fmt === 'lrc') lines = parseLRC(text, opts.defaultDuration)
    else if (fmt === 'vtt') lines = parseVTT(text)
    else if (fmt === 'json') lines = parseLyricJson(text)
  } catch (e) {
    showToast('Archivo invalido: .' + fmt)
    return
  }
  if (!lines || !lines.length) {
    showToast('No se encontraron bloques validos')
    return
  }
  applyLines(lines, lines.length + ' lineas desde .' + fmt + ' cargadas')
  const track = document.getElementById('trackName')
  const name = filename.replace(/\.[^.]+$/, '')
  if (track.textContent === '\u2014') track.textContent = name
}

// ---------- modos ----------
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.mode-btn')
      .forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    setMode(btn.dataset.mode)
    document.getElementById('modeTag').textContent =
      state.mode.toUpperCase() + ' MODE'
    const hints = {
      line: 'Click en linea = timestamp',
      word: 'Click y mant\u00e9n presionado en cada palabra',
      letter:
        'Click y desliza sobre las letras \u00b7 mant\u00e9n la \u00faltima durante la nota',
      manual: 'Solo navegacion'
    }
    document.getElementById('modeHintText').textContent = hints[state.mode]
    renderEditorLyrics()
  })
})

document.getElementById('resyncBtn').addEventListener('click', () => {
  state.resyncMode = !state.resyncMode
  document
    .getElementById('resyncBtn')
    .classList.toggle('active', state.resyncMode)
  document.getElementById('modeHintText').textContent = state.resyncMode
    ? 'Re-sync: click sobreescribe timestamp'
    : 'Click en linea = timestamp'
  showToast(
    state.resyncMode
      ? 'Re-sync ON: click sobreescribe timestamps existentes'
      : 'Re-sync OFF'
  )
})

// ---------- undo/redo ----------
function updateUndoButtons() {
  document.getElementById('undoBtn').disabled = !hasHistory()
  document.getElementById('redoBtn').disabled = !hasFuture()
}
subscribe('history', updateUndoButtons)
subscribe('lines', updateStats)
document.getElementById('undoBtn').addEventListener('click', undo)
document.getElementById('redoBtn').addEventListener('click', redo)

// ---------- preview / export ----------
document
  .getElementById('refreshPreviewBtn')
  .addEventListener('click', renderSrtPreview)
document.getElementById('copyPreviewBtn').addEventListener('click', () => {
  navigator.clipboard
    .writeText(
      generateFile('srt', {
        lines: state.lines,
        offset: opts.globalOffset,
        defaultDuration: opts.defaultDuration
      })
    )
    .then(() => showToast('Copiado al portapapeles'))
})

document.querySelectorAll('.export-option').forEach(o => {
  o.addEventListener('click', () => {
    document
      .querySelectorAll('.export-option')
      .forEach(x => x.classList.remove('selected'))
    o.classList.add('selected')
    selectedFormat = o.dataset.format
  })
})

document.getElementById('exportBtn').addEventListener('click', () => {
  const content = generateFile(selectedFormat, {
    lines: state.lines,
    onlySynced: document.getElementById('exportOnlySynced').checked,
    includeWords: document.getElementById('exportWordSync').checked,
    offset: opts.globalOffset,
    defaultDuration: opts.defaultDuration
  })
  const extMap = {
    srt: 'srt',
    'srt-word': 'srt',
    'srt-karaoke': 'srt',
    lrc: 'lrc',
    vtt: 'vtt',
    json: 'json',
    ass: 'ass'
  }
  const ext = extMap[selectedFormat] || 'srt'
  const name = (
    document.getElementById('trackName').textContent || 'lyrics'
  ).replace(/[^a-zA-Z0-9_\-]/g, '_')
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.' + ext
  a.click()
  URL.revokeObjectURL(url)
  showToast('Descargado ' + name + '.' + ext)
})

// ---------- opciones & peligro ----------
document.getElementById('clearAllSyncBtn').addEventListener('click', () => {
  if (!confirm('Borrar toda la sincronizacion?')) return
  pushHistory()
  state.lines.forEach(l => {
    l.startMs = null
    l.endMs = null
    l.words.forEach(w => {
      w.startMs = null
      w.endMs = null
      if (w.letters) w.letters.forEach(le => {
        le.ms = null
        le.endMs = null
      })
    })
  })
  renderEditorLyrics()
  renderKaraoke()
  updateStats()
  notifyLines()
  showToast('Sincronizacion borrada')
})

document.getElementById('resetAppBtn').addEventListener('click', () => {
  if (!confirm('Reset completo?')) return
  state.lines = []
  state.activeIndex = -1
  clearHistory()
  clearPersistedProject()
  renderEditorLyrics()
  renderKaraoke()
  updateStats()
  document.getElementById('lyricsInput').value = ''
  showToast('Reset completo')
})

// ---------- calibración de latencia ----------
const calBtn = document.getElementById('optCalibrate')
const calStatus = document.getElementById('calStatus')
function updateCalStatus() {
  if (calStatus)
    calStatus.textContent =
      'Offset actual: ' + opts.reactionOffset + ' ms'
}
subscribe('opts', updateCalStatus)
updateCalStatus()

function finishCalibration() {
  calibrating = false
  const sess = calSession
  calSession = null
  if (sess) sess.close()
  if (!calTaps.length) {
    showToast('Calibracion cancelada (sin taps detectados)')
    return
  }
  const sorted = calTaps.slice().sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  const clamped = Math.max(0, Math.min(400, Math.round(median)))
  setOpt('reactionOffset', clamped)
  showToast('Latencia estimada: ' + clamped + ' ms (aplicada automaticamente)')
  updateCalStatus()
}

if (calBtn) {
  calBtn.addEventListener('click', async () => {
    if (calibrating) return
    calibrating = true
    calTaps = []
    showToast('Toca Espacio siguiendo el beat (' + 8 + ' taps)')
    const sess = await startCalibrationBeeps({ bpm: 96, count: 8 })
    calSession = sess
    setTimeout(finishCalibration, sess.totalMs + 400)
  })
}

const optResetReaction = document.getElementById('optResetReaction')
if (optResetReaction) {
  optResetReaction.addEventListener('click', () => {
    setOpt('reactionOffset', 0)
    updateCalStatus()
    showToast('Offset de reaccion restablecido a 0')
  })
}

// ---------- loop A-B ----------
function updateLoopUi() {
  const a = document.getElementById('loopA')
  const b = document.getElementById('loopB')
  const t = document.getElementById('loopToggle')
  if (a) a.textContent = loopA != null ? msToDisplay(loopA) : 'A'
  if (b) b.textContent = loopB != null ? msToDisplay(loopB) : 'B'
  if (t) {
    t.textContent = loopOn ? '\u23F9 Loop ON' : '\u23F9 Loop OFF'
    t.classList.toggle('on', loopOn)
  }
}
document.getElementById('loopA').addEventListener('click', () => {
  loopA = Math.round(getCurrentMs())
  updateLoopUi()
  showToast('Loop A: ' + msToDisplay(loopA))
})
document.getElementById('loopB').addEventListener('click', () => {
  const cur = Math.round(getCurrentMs())
  if (loopA != null && cur <= loopA) {
    showToast('Loop B debe ser mayor que A')
    return
  }
  loopB = cur
  updateLoopUi()
  showToast('Loop B: ' + msToDisplay(loopB))
})
document.getElementById('loopToggle').addEventListener('click', () => {
  if (loopA == null || loopB == null) {
    showToast('Marca primero A y B')
    return
  }
  loopOn = !loopOn
  updateLoopUi()
  if (loopOn) seekToMs(loopA)
})

// ---------- tema / fondo ----------
function applyBackground(url) {
  document.documentElement.style.setProperty(
    '--kscreen-bg',
    url ? 'url("' + url + '")' : ''
  )
  try {
    localStorage.setItem('lyricsync:bg', url || '')
  } catch (e) {}
  setPresenterTheme(url || null)
}

const bgInput = document.getElementById('optBgFile')
const bgPickBtn = document.getElementById('optBgPick')
if (bgPickBtn) {
  bgPickBtn.addEventListener('click', () => bgInput && bgInput.click())
}
if (bgInput) {
  bgInput.addEventListener('change', e => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const url = reader.result
      if (typeof url === 'string' && url.length > 500000) {
        showToast('Imagen demasiado grande (max ~500KB)')
        return
      }
      applyBackground(url)
      showToast('Fondo actualizado')
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  })
}
const bgResetBtn = document.getElementById('optBgReset')
if (bgResetBtn) {
  bgResetBtn.addEventListener('click', () => applyBackground(''))
}

function initTheme() {
  let bg = ''
  try {
    bg = localStorage.getItem('lyricsync:bg') || ''
  } catch (e) {}
  if (bg) {
    document.documentElement.style.setProperty('--kscreen-bg', 'url("' + bg + '")')
  }
}
initTheme()

// ---------- onboarding ----------
function buildOnboarding() {
  const box = document.getElementById('onboard')
  if (!box) return
  if (localStorage.getItem('lyricsync:onboard')) {
    box.remove()
    return
  }
  box.classList.add('show')
  const startBtn = document.getElementById('onboardStart')
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      localStorage.setItem('lyricsync:onboard', '1')
      box.remove()
    })
  }
}

// ---------- presentador ----------
document.getElementById('launchBtn').addEventListener('click', () =>
  openPresenter(showToast)
)

// ---------- teclado ----------
document.addEventListener('keydown', e => {
  const tag = e.target.tagName.toLowerCase()
  if (['textarea', 'input'].includes(tag)) return

  if (calibrating && e.code === 'Space') {
    e.preventDefault()
    const t = performance.now()
    if (calSession) {
      let best = null
      let bestD = Infinity
      calSession.beats.forEach(b => {
        const d = t - b.wall
        if (Math.abs(d) < 300 && Math.abs(d) < Math.abs(bestD)) {
          bestD = d
          best = d
        }
      })
      if (best !== null) calTaps.push(best)
    }
    return
  }

  if (e.code === 'Space') {
    e.preventDefault()
    if (!togglePlay()) showToast('Carga un archivo de audio primero')
    return
  }

  const step = e.shiftKey ? 10 : e.altKey ? 100 : 1000
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    seekToMs(getCurrentMs() - step)
  }
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    seekToMs(getCurrentMs() + step)
  }

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    const prev = state.activeIndex
    state.activeIndex = Math.min(state.lines.length - 1, state.activeIndex + 1)
    const d = new Set([state.activeIndex])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    if (opts.autoScroll) scrollActiveLineIntoView()
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    const prev = state.activeIndex
    state.activeIndex = Math.max(0, state.activeIndex - 1)
    const d = new Set([state.activeIndex])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    if (opts.autoScroll) scrollActiveLineIntoView()
  }
  if (e.key === 'Enter' && state.activeIndex >= 0) {
    e.preventDefault()
    handleLineClick(state.activeIndex)
  }
  if (e.key === '[') {
    loopA = Math.round(getCurrentMs())
    updateLoopUi()
  }
  if (e.key === ']') {
    const cur = Math.round(getCurrentMs())
    if (loopA != null && cur <= loopA) {
      showToast('Loop B debe ser mayor que A')
    } else {
      loopB = cur
      updateLoopUi()
    }
  }
  if (e.key.toLowerCase() === 'l') {
    if (loopA != null && loopB != null) {
      loopOn = !loopOn
      updateLoopUi()
      if (loopOn) seekToMs(loopA)
    }
  }
  if (e.ctrlKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
    e.preventDefault()
    undo()
  }
  if (
    (e.ctrlKey && e.key.toLowerCase() === 'y') ||
    (e.ctrlKey && e.key.toLowerCase() === 'z' && e.shiftKey)
  ) {
    e.preventDefault()
    redo()
  }
  if (e.ctrlKey && e.key.toLowerCase() === 's') {
    e.preventDefault()
    document.getElementById('exportBtn').click()
  }
})

function scrollActiveLineIntoView() {
  const c = document.getElementById('lyricsScroll')
  const el = c.querySelector('.lyric-line.active-line')
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

updateUndoButtons()
updateLoopUi()