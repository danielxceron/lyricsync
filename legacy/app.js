const state = {
  lines: [],
  activeIndex: -1,
  mode: 'line',
  history: [],
  future: []
}
const opts = {
  defaultDuration: 2000,
  autoAdvance: true,
  autoScroll: true,
  endOnSecondClick: false,
  globalOffset: 0
}
let selectedFormat = 'srt'
const audioEl = document.getElementById('audioEl')
let isPlaying = false,
  rafId = null,
  lastKaraokeActive = -1

// AUDIO
document
  .getElementById('audioFile')
  .addEventListener('change', e => loadAudio(e.target.files[0]))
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
  if (f && f.type.startsWith('audio/')) loadAudio(f)
})
function loadAudio(file) {
  if (!file) return
  audioEl.src = URL.createObjectURL(file)
  document.getElementById('trackName').textContent = file.name.replace(
    /\.[^.]+$/,
    ''
  )
  document.getElementById('dropZone').style.display = 'none'
  document.getElementById('audioPlayer').classList.add('visible')
  audioEl.load()
  audioEl.addEventListener(
    'loadedmetadata',
    () => {
      document.getElementById('totalTime').textContent = msToDisplay(
        audioEl.duration * 1000
      )
    },
    { once: true }
  )
}
document.getElementById('playBtn').addEventListener('click', togglePlay)
audioEl.addEventListener('ended', () => {
  isPlaying = false
  updatePlayBtn()
  cancelAnimationFrame(rafId)
})
function togglePlay() {
  if (!audioEl.src) {
    showToast('Carga un archivo de audio primero')
    return
  }
  if (isPlaying) {
    audioEl.pause()
    isPlaying = false
    cancelAnimationFrame(rafId)
  } else {
    audioEl.play()
    isPlaying = true
    rafLoop()
  }
  updatePlayBtn()
}
function updatePlayBtn() {
  document.getElementById('playBtn').innerHTML = isPlaying
    ? '&#9646;&#9646;'
    : '&#9654;'
}
function rafLoop() {
  updateTimeUI()
  rafId = requestAnimationFrame(rafLoop)
}
function updateTimeUI() {
  const ms = audioEl.currentTime * 1000
  const pct = audioEl.duration
    ? (audioEl.currentTime / audioEl.duration) * 100
    : 0
  document.getElementById('currentTime').textContent = msToDisplay(ms)
  document.getElementById('globalTime').textContent = msToDisplay(ms)
  document.getElementById('progressFill').style.width = pct + '%'
  highlightCurrentLine(ms)
  updateKaraokeActive(ms)
}
document.getElementById('progressBar').addEventListener('click', e => {
  if (!audioEl.duration) return
  const rect = e.currentTarget.getBoundingClientRect()
  audioEl.currentTime =
    ((e.clientX - rect.left) / rect.width) * audioEl.duration
  updateTimeUI()
})
document.querySelectorAll('.speed-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.speed-btn')
      .forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    audioEl.playbackRate = parseFloat(btn.dataset.speed)
  })
})

// IMPORT TEXT
document.getElementById('importBtn').addEventListener('click', importLyrics)
document
  .getElementById('clearLyricsBtn')
  .addEventListener(
    'click',
    () => (document.getElementById('lyricsInput').value = '')
  )
function importLyrics() {
  const raw = document.getElementById('lyricsInput').value
  if (!raw.trim()) {
    showToast('Pega una letra primero')
    return
  }
  pushHistory()
  state.lines = raw.split('\n').map(line => ({
    text: line,
    startMs: null,
    endMs: null,
    words: line
      .trim()
      .split(/\s+/)
      .filter(w => w)
      .map(w => ({ word: w, startMs: null, endMs: null }))
  }))
  state.activeIndex = -1
  renderLyrics()
  renderKaraoke()
  updateStats()
  showToast(state.lines.length + ' lineas importadas')
}

// IMPORT FILES
function triggerFileImport(fmt) {
  document.getElementById('import-' + fmt).click()
}
;['srt', 'lrc', 'vtt', 'json'].forEach(fmt => {
  document.getElementById('import-' + fmt).addEventListener('change', e => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => parseImportedFile(fmt, ev.target.result, file.name)
    reader.readAsText(file)
    e.target.value = ''
  })
})
function parseImportedFile(fmt, text, filename) {
  pushHistory()
  let lines = []
  if (fmt === 'srt') lines = parseSRT(text)
  else if (fmt === 'lrc') lines = parseLRC(text)
  else if (fmt === 'vtt') lines = parseVTT(text)
  else if (fmt === 'json') {
    try {
      const data = JSON.parse(text)
      lines = (Array.isArray(data) ? data : []).map(item => ({
        text: item.text || '',
        startMs: item.start ?? null,
        endMs: item.end ?? null,
        words: (item.words || []).map(w => ({
          word: w.word,
          startMs: w.start ?? null,
          endMs: w.end ?? null
        }))
      }))
      lines.forEach(l => {
        if (!l.words.length)
          l.words = l.text
            .trim()
            .split(/\s+/)
            .filter(w => w)
            .map(w => ({ word: w, startMs: null, endMs: null }))
      })
    } catch (e) {
      showToast('JSON invalido')
      return
    }
  }
  if (!lines.length) {
    showToast('No se encontraron bloques validos')
    return
  }
  state.lines = lines
  state.activeIndex = -1
  renderLyrics()
  renderKaraoke()
  updateStats()
  const name = filename.replace(/\.[^.]+$/, '')
  if (document.getElementById('trackName').textContent === '—')
    document.getElementById('trackName').textContent = name
  showToast(lines.length + ' lineas desde .' + fmt + ' cargadas')
}
function parseSRT(text) {
  return text
    .trim()
    .split(/\n\n+/)
    .map(block => {
      const lines = block.split('\n')
      if (lines.length < 3) return null
      const tm = lines[1].match(
        /(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})/
      )
      if (!tm) return null
      const lineText = lines
        .slice(2)
        .join('\n')
        .replace(/<[^>]+>/g, '')
      return {
        text: lineText,
        startMs: tsToMs(tm[1]),
        endMs: tsToMs(tm[2]),
        words: lineText
          .trim()
          .split(/\s+/)
          .filter(w => w)
          .map(w => ({ word: w, startMs: null, endMs: null }))
      }
    })
    .filter(Boolean)
}
function parseLRC(text) {
  const lineRe = /^\[(\d{2}):(\d{2}[.:]\d{2,3})\](.*)/
  const metaRe = /^\[(?:ti|ar|al|by|offset):.*\]/i
  const timeLines = []
  text.split('\n').forEach(raw => {
    if (metaRe.test(raw.trim())) return
    const m = raw.trim().match(lineRe)
    if (m) {
      const mm = parseInt(m[1])
      const ss = parseFloat(m[2].replace(':', '.'))
      const ms =
        mm * 60000 + Math.floor(ss) * 1000 + Math.round((ss % 1) * 1000)
      timeLines.push({ startMs: ms, text: m[3].trim() })
    }
  })
  timeLines.sort((a, b) => a.startMs - b.startMs)
  return timeLines.map((tl, i) => {
    const endMs = timeLines[i + 1]
      ? timeLines[i + 1].startMs - 1
      : tl.startMs + opts.defaultDuration
    return {
      text: tl.text,
      startMs: tl.startMs,
      endMs,
      words: tl.text
        .split(/\s+/)
        .filter(w => w)
        .map(w => ({ word: w, startMs: null, endMs: null }))
    }
  })
}
function parseVTT(text) {
  const body = text.replace(/^WEBVTT[^\n]*\n/, '')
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
      const lineText = lines
        .slice(tIdx + 1)
        .join('\n')
        .replace(/<[^>]+>/g, '')
      return {
        text: lineText,
        startMs: tsToMs(tm[1]),
        endMs: tsToMs(tm[2]),
        words: lineText
          .trim()
          .split(/\s+/)
          .filter(w => w)
          .map(w => ({ word: w, startMs: null, endMs: null }))
      }
    })
    .filter(Boolean)
}
function tsToMs(ts) {
  const parts = ts.replace(',', '.').split(':')
  if (parts.length === 3) {
    const h = parseInt(parts[0]),
      m = parseInt(parts[1]),
      sp = parts[2].split('.'),
      s = parseInt(sp[0]),
      frac = sp[1] || '0'
    const fracMs =
      frac.length <= 2 ? parseInt(frac) * 10 : parseInt(frac.slice(0, 3))
    return h * 3600000 + m * 60000 + s * 1000 + fracMs
  } else if (parts.length === 2) {
    const m = parseInt(parts[0]),
      sp = parts[1].split('.'),
      s = parseInt(sp[0]),
      frac = sp[1] || '0'
    const fracMs =
      frac.length <= 2 ? parseInt(frac) * 10 : parseInt(frac.slice(0, 3))
    return m * 60000 + s * 1000 + fracMs
  }
  return 0
}

// RENDER EDITOR
function renderLyrics() {
  const c = document.getElementById('lyricsScroll')
  if (!state.lines.length) {
    c.innerHTML =
      '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:12px;">Importa la letra desde el panel de la derecha &rarr;</div>'
    return
  }
  c.innerHTML = ''
  state.lines.forEach((line, i) => c.appendChild(buildLineEl(line, i)))
  updateSyncProgressBar()
}
function buildLineEl(line, i) {
  const el = document.createElement('div')
  const cls = ['lyric-line']
  if (line.startMs !== null) cls.push('synced')
  if (i === state.activeIndex) cls.push('active-line')
  el.className = cls.join(' ')
  el.dataset.index = i
  const numEl = document.createElement('div')
  numEl.className = 'line-num'
  numEl.textContent = i + 1
  const contentEl = document.createElement('div')
  contentEl.className = 'line-content'
  if (state.mode === 'word' && line.text.trim()) {
    contentEl.innerHTML = renderWordTokens(line, i)
  } else if (state.mode === 'letter' && line.text.trim()) {
    contentEl.innerHTML = renderLetterTokens(line, i)
  } else {
    const textEl = document.createElement('div')
    textEl.className = 'line-text' + (!line.text.trim() ? ' empty-line' : '')
    textEl.textContent = line.text.trim() || '\u23CE (vacia)'
    contentEl.appendChild(textEl)
  }
  const tsEl = document.createElement('div')
  tsEl.className = 'timestamp-badge'
  tsEl.textContent =
    line.startMs !== null ? msToSrtTs(line.startMs + opts.globalOffset) : '—'
  const endEl = document.createElement('div')
  endEl.className = 'end-badge'
  endEl.textContent =
    line.endMs !== null
      ? '\u2192' + msToSrtTs(line.endMs + opts.globalOffset)
      : ''
  const actEl = document.createElement('div')
  actEl.className = 'line-actions'
  if (line.startMs !== null) {
    const seekBtn = document.createElement('button')
    seekBtn.className = 'line-action-btn seek-btn'
    seekBtn.textContent = '\u23E9'
    seekBtn.title = 'Saltar a este punto'
    seekBtn.addEventListener('click', e => {
      e.stopPropagation()
      seekToLine(i)
    })
    actEl.appendChild(seekBtn)
  }
  const editBtn = document.createElement('button')
  editBtn.className = 'line-action-btn'
  editBtn.textContent = '\u270E'
  editBtn.title = 'Editar letra (doble click)'
  editBtn.addEventListener('click', e => {
    e.stopPropagation()
    startLineEdit(i)
  })
  const finBtn = document.createElement('button')
  finBtn.className = 'line-action-btn'
  finBtn.textContent = '\u23F9 fin'
  finBtn.title = 'Marcar tiempo de salida'
  finBtn.addEventListener('click', e => {
    e.stopPropagation()
    setEndTime(i)
  })
  const delBtn = document.createElement('button')
  delBtn.className = 'line-action-btn del'
  delBtn.textContent = '\u2715'
  delBtn.title = 'Borrar timestamp'
  delBtn.addEventListener('click', e => {
    e.stopPropagation()
    clearLineTs(i)
  })
  actEl.appendChild(editBtn)
  actEl.appendChild(finBtn)
  actEl.appendChild(delBtn)
  el.appendChild(numEl)
  el.appendChild(contentEl)
  el.appendChild(endEl)
  el.appendChild(tsEl)
  el.appendChild(actEl)
  el.addEventListener('click', e => {
    if (
      e.target.classList.contains('word-token') ||
      e.target.classList.contains('letter-token') ||
      e.target.closest('.letter-word-group')
    )
      return
    handleLineClick(i)
  })
  el.addEventListener('dblclick', e => {
    e.stopPropagation()
    e.preventDefault()
    startLineEdit(i)
  })
  return el
}
function renderWordTokens(line, lineIdx) {
  return line.words
    .map((w, wi) => {
      const synced = w.startMs !== null
      const ts = synced ? msToSrtTs(w.startMs) : ''
      return (
        '<span class="word-token' +
        (synced ? ' word-synced' : '') +
        '" data-line="' +
        lineIdx +
        '" data-word="' +
        wi +
        '" data-ts="' +
        ts +
        '" onmousedown="handleWordPress(' +
        lineIdx +
        ',' +
        wi +
        ',event)" ontouchstart="handleWordPress(' +
        lineIdx +
        ',' +
        wi +
        ',event)">' +
        w.word +
        '</span> '
      )
    })
    .join('')
}

// --- Representación en modo letra y pintura mediante arrastre ---------------------------------
// El gesto: presionar el mouse en cualquier lugar de una palabra inicia la pintura, luego, cuando
// el puntero se desliza por las letras de la palabra (aún presionado) cada letra
// lo que pasa se marca con el tiempo de reproducción actual, por lo que el
// el movimiento del arrastre en sí sigue el ritmo de la voz a través del
// palabra, sin requerir un clic separado por letra.
function renderLetterTokens(line, lineIdx) {
  return line.words
    .map((w, wi) => {
      const letters = ensureLetters(w)
      const spans = letters
        .map(
          (l, li) =>
            '<span class="letter-token' +
            (l.ms != null ? ' letter-synced' : '') +
            '" data-line="' +
            lineIdx +
            '" data-word="' +
            wi +
            '" data-letter="' +
            li +
            '">' +
            escHtml(l.ch) +
            '</span>'
        )
        .join('')
      return (
        '<span class="letter-word-group" data-line="' +
        lineIdx +
        '" data-word="' +
        wi +
        '" onmousedown="handleLetterPress(event)" ontouchstart="handleLetterPress(event)">' +
        spans +
        '</span> '
      )
    })
    .join('')
}
let letterDragActive = false
let letterDragTouchedLines = new Set()
function paintLetterAtPoint(evt) {
  const pt = evt.touches && evt.touches[0] ? evt.touches[0] : evt
  const el = document.elementFromPoint(pt.clientX, pt.clientY)
  if (!el || !el.classList.contains('letter-token')) return
  const lineIdx = parseInt(el.dataset.line),
    wordIdx = parseInt(el.dataset.word),
    letterIdx = parseInt(el.dataset.letter)
  const line = state.lines[lineIdx]
  const w = line && line.words[wordIdx]
  if (!w) return
  const letters = ensureLetters(w)
  if (letters[letterIdx].ms == null) {
    const ms = Math.round(audioEl.currentTime * 1000)
    letters[letterIdx].ms = ms
    el.classList.add('letter-synced')
    if (w.startMs === null || ms < w.startMs) w.startMs = ms
    if (w.endMs === null || ms > w.endMs) w.endMs = ms
    if (line.startMs === null) line.startMs = ms
    letterDragTouchedLines.add(lineIdx)
  }
}
function handleLetterPress(evt) {
  if (state.mode !== 'letter') return
  if (evt && evt.preventDefault) evt.preventDefault()
  if (evt && evt.stopPropagation) evt.stopPropagation()
  pushHistory()
  letterDragActive = true
  paintLetterAtPoint(evt)
}
function handleLetterDragMove(evt) {
  if (!letterDragActive) return
  if (evt && evt.preventDefault) evt.preventDefault()
  paintLetterAtPoint(evt)
}
function handleLetterDragEnd() {
  if (!letterDragActive) return
  letterDragActive = false
  if (letterDragTouchedLines.size) {
    const idx = [...letterDragTouchedLines]
    letterDragTouchedLines.clear()
    patchLines(idx)
    patchKaraokeLines(idx)
    updateStats()
  }
}
document.addEventListener('mousemove', handleLetterDragMove)
document.addEventListener('touchmove', handleLetterDragMove, { passive: false })
document.addEventListener('mouseup', handleLetterDragEnd)
document.addEventListener('touchend', handleLetterDragEnd)
function patchLines(indices) {
  const c = document.getElementById('lyricsScroll')
  indices.forEach(i => {
    const ex = c.querySelector('.lyric-line[data-index="' + i + '"]')
    if (!ex) return
    c.replaceChild(buildLineEl(state.lines[i], i), ex)
  })
  updateSyncProgressBar()
}

// CLICK HANDLERS
function handleLineClick(i) {
  const ms = Math.round(audioEl.currentTime * 1000)
  if (state.mode === 'manual') {
    const prev = state.activeIndex
    state.activeIndex = i
    const d = new Set([i])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    return
  }
  // If line already synced and NOT in resync mode, just select it (don't overwrite)
  if (state.lines[i].startMs !== null && !state.resyncMode) {
    if (opts.endOnSecondClick && state.activeIndex === i) {
      setEndTime(i)
      return
    }
    const prev = state.activeIndex
    state.activeIndex = i
    const d = new Set([i])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    if (opts.autoScroll) scrollToActiveIfNeeded()
    return
  }
  pushHistory()
  const dirty = new Set([i])
  const prev = state.activeIndex
  if (prev >= 0) dirty.add(prev)
  state.lines[i].startMs = ms
  state.activeIndex = i
  if (
    i > 0 &&
    state.lines[i - 1].startMs !== null &&
    state.lines[i - 1].endMs === null
  ) {
    state.lines[i - 1].endMs = ms - 1
    dirty.add(i - 1)
  }
  if (opts.autoAdvance && i < state.lines.length - 1) {
    state.activeIndex = i + 1
    dirty.add(i + 1)
  }
  patchLines([...dirty])
  patchKaraokeLines([...dirty])
  updateStats()
  if (opts.autoScroll) scrollToActiveIfNeeded()
}
function handleWordPress(lineIdx, wordIdx, evt) {
  if (state.mode !== 'word') return
  if (evt && evt.preventDefault) evt.preventDefault()
  if (evt && evt.stopPropagation) evt.stopPropagation()
  const ms = Math.round(audioEl.currentTime * 1000)
  pushHistory()
  state.lines[lineIdx].words[wordIdx].startMs = ms
  state.lines[lineIdx].words[wordIdx].endMs = null
  if (wordIdx > 0 && state.lines[lineIdx].words[wordIdx - 1].endMs === null)
    state.lines[lineIdx].words[wordIdx - 1].endMs = ms - 1
  if (state.lines[lineIdx].startMs === null) state.lines[lineIdx].startMs = ms
  state.pressedWord = { lineIdx, wordIdx, startMs: ms }
  patchLines([lineIdx])
  patchKaraokeLines([lineIdx])
}
function handleWordRelease() {
  const p = state.pressedWord
  if (!p) return
  state.pressedWord = null
  const ms = Math.round(audioEl.currentTime * 1000)
  // Only commit an explicit end time if the word was actually held/dragged
  // across a meaningful span — a quick tap keeps the old "until next word" behavior.
  if (ms - p.startMs >= 120) {
    const w = state.lines[p.lineIdx]?.words[p.wordIdx]
    if (w) {
      w.endMs = ms
      patchLines([p.lineIdx])
      patchKaraokeLines([p.lineIdx])
    }
  }
}
document.addEventListener('mouseup', handleWordRelease)
document.addEventListener('touchend', handleWordRelease)
document.addEventListener('mouseleave', handleWordRelease)
function setEndTime(i) {
  const ms = Math.round(audioEl.currentTime * 1000)
  pushHistory()
  state.lines[i].endMs = ms
  patchLines([i])
  patchKaraokeLines([i])
  showToast('Fin linea ' + (i + 1) + ': ' + msToDisplay(ms))
}
function clearLineTs(i) {
  pushHistory()
  state.lines[i].startMs = null
  state.lines[i].endMs = null
  state.lines[i].words.forEach(w => {
    w.startMs = null
    w.endMs = null
    if (w.letters) w.letters.forEach(l => (l.ms = null))
  })
  patchLines([i])
  patchKaraokeLines([i])
  updateStats()
}
function seekToLine(i) {
  const line = state.lines[i]
  if (line.startMs === null) return
  audioEl.currentTime = (line.startMs + opts.globalOffset) / 1000
  if (!isPlaying) updateTimeUI()
  showToast('Saltando a ' + msToDisplay(line.startMs + opts.globalOffset))
}

// HIGHLIGHT EDITOR
function highlightCurrentLine(ms) {
  let found = -1
  for (let i = 0; i < state.lines.length; i++) {
    const l = state.lines[i]
    if (l.startMs !== null && ms >= l.startMs + opts.globalOffset) {
      const nextStart = state.lines
        .slice(i + 1)
        .find(x => x.startMs !== null)?.startMs
      const end = nextStart != null ? nextStart + opts.globalOffset : Infinity
      if (ms < end) {
        found = i
        break
      }
    }
  }
  if (found !== state.activeIndex) {
    state.activeIndex = found
    document.querySelectorAll('.lyric-line').forEach(el => {
      const idx = parseInt(el.dataset.index)
      el.classList.toggle('active-line', idx === found)
    })
    if (found >= 0 && opts.autoScroll) scrollToActiveIfNeeded()
  }
}
function scrollToActiveIfNeeded() {
  const c = document.getElementById('lyricsScroll')
  const el = c.querySelector('.lyric-line.active-line')
  if (!el) return
  const cR = c.getBoundingClientRect(),
    eR = el.getBoundingClientRect()
  if (eR.top < cR.top + 60 || eR.bottom > cR.bottom - 60)
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

// ── VISTA PREVIA DE LA PANTALLA DE KARAOKE ───────────────────────── ──────────────────────────
// Arquitectura: dos zonas permanentes (kzone-cur, kzone-nxt).
// En la transición, reemplazamos el nodo DOM con un NUEVO nodo que ya tiene
// la clase de animación: el navegador la ve como un elemento nuevo y la reproduce
// el fotograma clave del fotograma 0 inmediatamente, no se necesitan trucos de setTimeout.

function escHtml(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// --- Sincronización con precisión de letras ---------------------------------------------
// Cada palabra puede llevar opcionalmente una matriz de `letras` (una entrada por
// carácter: {ch, ms}). Se crea de forma perezosa la primera vez en modo letra.
// toca una palabra y se mantiene sincronizado con la longitud del texto de la palabra.
function ensureLetters(w) {
  const chars = w.word.split('')
  if (!w.letters || w.letters.length !== chars.length) {
    const old = w.letters || []
    w.letters = chars.map((c, i) => ({ ch: c, ms: old[i] ? old[i].ms : null }))
  }
  return w.letters
}

// Asigna el tiempo de reproducción actual a una posición fraccionaria (0-100) a lo largo
// la palabra usando las marcas de tiempo de las letras registradas *reales*, interpolando
// entre letras conocidas. Vuelve a nulo si aún no se sincronizan letras,
// para que las personas que llaman puedan recurrir a la sincronización lineal simple a nivel de palabra.
function letterProgress(w, ms) {
  if (!w.letters) return null
  const n = w.letters.length
  if (!n) return null
  const pts = []
  w.letters.forEach((l, i) => {
    if (l.ms != null) pts.push({ i, ms: l.ms + opts.globalOffset })
  })
  if (!pts.length) return null
  pts.sort((a, b) => a.ms - b.ms)
  if (ms <= pts[0].ms) return (pts[0].i / n) * 100
  if (ms >= pts[pts.length - 1].ms)
    return Math.min(100, ((pts[pts.length - 1].i + 1) / n) * 100)
  for (let k = 0; k < pts.length - 1; k++) {
    if (ms >= pts[k].ms && ms <= pts[k + 1].ms) {
      const span = pts[k + 1].ms - pts[k].ms
      const frac = span > 0 ? (ms - pts[k].ms) / span : 0
      const letterPos = pts[k].i + frac * (pts[k + 1].i - pts[k].i)
      return Math.max(0, Math.min(100, (letterPos / n) * 100))
    }
  }
  return null
}

function makeWordHtml(line) {
  const hw = line.words.some(w => w.startMs !== null)
  if (hw) {
    return line.words
      .map(
        (w, wi) =>
          '<span class="kword" data-wi="' +
          wi +
          '">' +
          escHtml(w.word) +
          '</span>'
      )
      .join(' ')
  }
  return escHtml(line.text)
}

function setCurZone(line, animate) {
  const zone = document.getElementById('kzone-cur')
  if (!zone) return
  const row = document.createElement('div')
  row.className = 'krow krow-cur' + (animate ? ' anim-in-cur' : '')
  row.id = 'kcur-row'
  if (line) {
    row.innerHTML = makeWordHtml(line)
  } else {
    row.innerHTML =
      '<span style="color:rgba(255,255,255,.08);font-size:clamp(9px,2cqw,14px)">&#9679; &#9679; &#9679;</span>'
  }
  zone.innerHTML = ''
  zone.appendChild(row)
}

function setNxtZone(line, animate) {
  const zone = document.getElementById('kzone-nxt')
  if (!zone) return
  const row = document.createElement('div')
  row.className = 'krow krow-nxt' + (animate ? ' anim-in-nxt' : '')
  row.id = 'knxt-row'
  row.innerHTML = line ? escHtml(line.text) : ''
  zone.innerHTML = ''
  zone.appendChild(row)
}

function renderKaraoke() {
  lastKaraokeActive = -1
  const empty = document.getElementById('kscreenEmpty')
  if (empty) empty.style.display = state.lines.length ? 'none' : 'flex'
  setCurZone(null, false)
  setNxtZone(null, false)
}

function patchKaraokeLines(indices) {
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

function transitionKscreen(newIdx) {
  const cur =
    newIdx >= 0 && newIdx < state.lines.length ? state.lines[newIdx] : null
  const nxt =
    newIdx >= 0 && newIdx + 1 < state.lines.length
      ? state.lines[newIdx + 1]
      : null
  const empty = document.getElementById('kscreenEmpty')
  if (empty) empty.style.display = state.lines.length ? 'none' : 'flex'
  setCurZone(cur, true)
  setNxtZone(nxt, true)
  presenterPush(newIdx, audioEl.currentTime * 1000)
}

function updateKaraokeActive(ms) {
  // Progress bar
  if (audioEl.duration) {
    document.getElementById('kscreenProgress').style.width =
      (audioEl.currentTime / audioEl.duration) * 100 + '%'
  }
  if (!state.lines.length) return

  let found = -1
  for (let i = 0; i < state.lines.length; i++) {
    const l = state.lines[i]
    if (l.startMs !== null && ms >= l.startMs + opts.globalOffset) {
      // Stay on this line until the NEXT line's startMs (not until endMs).
      // If there's no next synced line, stay forever.
      const nextStart = state.lines
        .slice(i + 1)
        .find(x => x.startMs !== null)?.startMs
      const end = nextStart != null ? nextStart + opts.globalOffset : Infinity
      if (ms < end) {
        found = i
        break
      }
    }
  }
  if (found !== lastKaraokeActive) {
    lastKaraokeActive = found
    transitionKscreen(found)
  }

  // Word highlight — runs every RAF frame, purely class toggling, no DOM rebuild
  if (found >= 0 && state.lines[found]) {
    const line = state.lines[found]
    const row = document.getElementById('kcur-row')
    if (!row) return
    const wordEls = row.querySelectorAll('.kword')
    if (!wordEls.length) return
    wordEls.forEach((wEl, wi) => {
      const w = line.words[wi]
      const wasDone = wEl.classList.contains('kw-done')
      const wasNow = wEl.classList.contains('kw-now')
      let isDone = false,
        isNow = false,
        progress = 0
      if (w && w.startMs !== null) {
        const wS = w.startMs + opts.globalOffset
        let wE =
          w.endMs !== null
            ? w.endMs + opts.globalOffset
            : line.words[wi + 1]?.startMs != null
              ? line.words[wi + 1].startMs + opts.globalOffset
              : null
        // Last word of a line (or any word with no defined end) has no "next"
        // word to borrow a boundary from — fall back to the line's own end
        // time, or a sensible default span, so the sweep still animates
        // instead of freezing at 0%.
        if (wE == null)
          wE =
            line.endMs !== null
              ? line.endMs + opts.globalOffset
              : wS + opts.defaultDuration
        if (ms > wE) {
          isDone = true
          progress = 100
        } else if (ms >= wS) {
          isNow = true
          const lp = letterProgress(w, ms)
          progress =
            lp != null
              ? lp
              : Math.max(
                  0,
                  Math.min(100, ((ms - wS) / Math.max(1, wE - wS)) * 100)
                )
        }
      }
      if (isDone !== wasDone) wEl.classList.toggle('kw-done', isDone)
      if (isNow !== wasNow) wEl.classList.toggle('kw-now', isNow)
      if (isNow) wEl.style.setProperty('--progress', progress.toFixed(1) + '%')
      else if (!isDone && (wasNow || wasDone))
        wEl.style.setProperty('--progress', '0%')
    })
  }
  // Push to presenter every frame (localStorage write is cheap, poll is 50ms)
  presenterPush(found, ms)
}

// Click on screen = seek to current line
document.getElementById('kscreen').addEventListener('click', () => {
  const idx = lastKaraokeActive
  const l = idx >= 0 && idx < state.lines.length ? state.lines[idx] : null
  if (l && l.startMs !== null) {
    audioEl.currentTime = (l.startMs + opts.globalOffset) / 1000
    if (!isPlaying) updateTimeUI()
  }
})

// RESYNC MODE
state.resyncMode = false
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

// INLINE LINE EDIT
function startLineEdit(i) {
  const lineEl = document
    .getElementById('lyricsScroll')
    .querySelector('.lyric-line[data-index="' + i + '"]')
  if (!lineEl) return
  const contentEl = lineEl.querySelector('.line-content')
  const line = state.lines[i]
  const oldText = line.text
  // Replace content with input
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'line-edit-input'
  input.value = oldText
  contentEl.innerHTML = ''
  contentEl.appendChild(input)
  input.focus()
  input.select()
  const commit = () => {
    const newText = input.value
    if (newText !== oldText) {
      pushHistory()
      state.lines[i].text = newText
      // Rebuild words array preserving word-level sync if possible
      const newWords = newText
        .trim()
        .split(/\s+/)
        .filter(w => w)
      const oldWords = line.words || []
      state.lines[i].words = newWords.map((w, wi) => ({
        word: w,
        startMs: oldWords[wi]?.startMs ?? null,
        endMs: oldWords[wi]?.endMs ?? null
      }))
      patchLines([i])
      patchKaraokeLines([i])
      updateStats()
    } else {
      patchLines([i])
    }
  }
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      patchLines([i])
    }
    e.stopPropagation()
  })
  input.addEventListener('blur', commit)
}

// INLINE TIMESTAMP EDIT — click on timestamp badge of synced line
document.getElementById('lyricsScroll').addEventListener('click', e => {
  const badge = e.target.closest('.timestamp-badge')
  if (!badge) return
  const lineEl = badge.closest('.lyric-line')
  if (!lineEl || !lineEl.classList.contains('synced')) return
  e.stopPropagation()
  const i = parseInt(lineEl.dataset.index)
  const line = state.lines[i]
  const oldMs = line.startMs
  const oldVal = msToSrtTs(oldMs + opts.globalOffset)
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'ts-edit-input'
  input.value = oldVal
  badge.innerHTML = ''
  badge.appendChild(input)
  input.focus()
  input.select()
  const commit = () => {
    try {
      const newMs = tsToMs(input.value.replace(',', '.'))
      if (newMs !== oldMs && newMs >= 0) {
        pushHistory()
        state.lines[i].startMs = newMs - opts.globalOffset
      }
    } catch (e) {}
    patchLines([i])
    patchKaraokeLines([i])
  }
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      patchLines([i])
    }
    e.stopPropagation()
  })
  input.addEventListener('blur', commit)
})

// MODES
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.mode-btn')
      .forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    state.mode = btn.dataset.mode
    document.getElementById('modeTag').textContent =
      state.mode.toUpperCase() + ' MODE'
    const hints = {
      line: 'Click en linea = timestamp',
      word: 'Click y mant\u00e9n presionado en cada palabra',
      letter: 'Click y desliza sobre las letras',
      manual: 'Solo navegacion'
    }
    document.getElementById('modeHintText').textContent = hints[state.mode]
    renderLyrics()
  })
})

// TABS
document.querySelectorAll('.panel-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document
      .querySelectorAll('.panel-tab')
      .forEach(t => t.classList.remove('active'))
    tab.classList.add('active')
    ;['import', 'preview', 'export', 'options'].forEach(id => {
      const el = document.getElementById('tab-' + id)
      if (id === tab.dataset.tab) {
        el.classList.add('active')
      } else {
        el.classList.remove('active')
      }
    })
    if (tab.dataset.tab === 'preview') renderSrtPreview()
  })
})

// GENERATE FILE & TIME FORMATS (Matemáticas corregidas para prevenir milisegundos decimales)
function generateFile(format, onlySynced, includeWords) {
  const offset = opts.globalOffset,
    dur = opts.defaultDuration
  let lines = state.lines.filter(l => !onlySynced || l.startMs !== null)
  let out = ''
  if (format === 'vtt') out = 'WEBVTT\n\n'
  lines.forEach((line, idx) => {
    const n = idx + 1
    const startMs = (line.startMs ?? 0) + offset
    const endMs = (line.endMs ?? (line.startMs ?? 0) + dur) + offset
    if (format === 'srt' || format === 'srt-karaoke') {
      const hw = includeWords && line.words.some(w => w.startMs !== null)
      out += n + '\n' + msToSrtTs(startMs) + ' --> ' + msToSrtTs(endMs) + '\n'
      if (format === 'srt-karaoke' && hw) {
        out += line.words
          .map(w => {
            const wS = w.startMs !== null ? w.startMs + offset : startMs
            const wE = w.endMs !== null ? w.endMs + offset : wS + 300
            return '{\\kf' + Math.round((wE - wS) / 10) + '}' + w.word
          })
          .join(' ')
      } else {
        out += line.text
      }
      out += '\n\n'
    } else if (format === 'srt-word') {
      if (line.words.some(w => w.startMs !== null)) {
        line.words.forEach((w, wi) => {
          if (w.startMs !== null) {
            const wS = w.startMs + offset,
              wE = (w.endMs ?? w.startMs + 300) + offset
            out +=
              n +
              '.' +
              (wi + 1) +
              '\n' +
              msToSrtTs(wS) +
              ' --> ' +
              msToSrtTs(wE) +
              '\n' +
              w.word +
              '\n\n'
          }
        })
      } else {
        out +=
          n +
          '\n' +
          msToSrtTs(startMs) +
          ' --> ' +
          msToSrtTs(endMs) +
          '\n' +
          line.text +
          '\n\n'
      }
    } else if (format === 'lrc') {
      if (line.startMs !== null) {
        const mm = String(Math.floor(startMs / 60000)).padStart(2, '0')
        const ss = String(Math.floor((startMs % 60000) / 1000)).padStart(2, '0')
        const cs = String(Math.floor((startMs % 1000) / 10)).padStart(2, '0')
        out += '[' + mm + ':' + ss + '.' + cs + ']' + line.text + '\n'
      }
    } else if (format === 'vtt') {
      out +=
        n +
        '\n' +
        msToVttTs(startMs) +
        ' --> ' +
        msToVttTs(endMs) +
        '\n' +
        line.text +
        '\n\n'
    }
  })
  if (format === 'json') {
    const data = lines.map((l, i) => ({
      index: i + 1,
      text: l.text,
      start: (l.startMs ?? 0) + offset,
      end: (l.endMs ?? (l.startMs ?? 0) + dur) + offset,
      ...(includeWords
        ? {
            words: l.words.map(w => ({
              word: w.word,
              start: w.startMs !== null ? w.startMs + offset : null,
              end: w.endMs !== null ? w.endMs + offset : null
            }))
          }
        : {})
    }))
    return JSON.stringify(data, null, 2)
  }
  return out.trim()
}

function msToSrtTs(ms) {
  ms = Math.floor(Math.max(0, ms)) // Trunca de inmediato los decimales
  const h = Math.floor(ms / 3600000),
    m = Math.floor((ms % 3600000) / 60000),
    s = Math.floor((ms % 60000) / 1000),
    mss = ms % 1000
  return (
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0') +
    ',' +
    String(mss).padStart(3, '0')
  )
}
function msToVttTs(ms) {
  return msToSrtTs(ms).replace(',', '.')
}
function msToDisplay(ms) {
  ms = Math.floor(Math.max(0, ms)) // Asegura la matemática limpia para los ms exactos
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const mss = ms % 1000
  return (
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0') +
    '.' +
    String(mss).padStart(3, '0')
  )
}

// PREVIEW + EXPORT
function renderSrtPreview() {
  const raw = generateFile('srt', false, true)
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
  document.getElementById('srtPreview').innerHTML = html || '— sin contenido —'
}
document
  .getElementById('refreshPreviewBtn')
  .addEventListener('click', renderSrtPreview)
document.getElementById('copyPreviewBtn').addEventListener('click', () => {
  navigator.clipboard
    .writeText(generateFile('srt'))
    .then(() => showToast('Copiado al portapapeles'))
})
function selectFormat(el, fmt) {
  document
    .querySelectorAll('.export-option')
    .forEach(o => o.classList.remove('selected'))
  el.classList.add('selected')
  selectedFormat = fmt
}
document.getElementById('exportBtn').addEventListener('click', () => {
  const onlySynced = document.getElementById('exportOnlySynced').checked
  const includeWords = document.getElementById('exportWordSync').checked
  const content = generateFile(selectedFormat, onlySynced, includeWords)
  const extMap = {
    srt: 'srt',
    'srt-word': 'srt',
    'srt-karaoke': 'srt',
    lrc: 'lrc',
    vtt: 'vtt',
    json: 'json'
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

// STATS
function updateStats() {
  const synced = state.lines.filter(l => l.startMs !== null).length
  document.getElementById('statLines').textContent = state.lines.length
  document.getElementById('statSynced').textContent = synced
  document.getElementById('statWords').textContent = state.lines.reduce(
    (a, l) => a + l.words.length,
    0
  )
  updateSyncProgressBar()
}
function updateSyncProgressBar() {
  const total = state.lines.length,
    synced = state.lines.filter(l => l.startMs !== null).length
  document.getElementById('syncProgress').style.width =
    (total ? (synced / total) * 100 : 0) + '%'
  document.getElementById('syncCount').textContent = synced + '/' + total
}

// UNDO/REDO
function pushHistory() {
  state.history.push(JSON.stringify(state.lines))
  state.future = []
  updateUndoButtons()
}
function undo() {
  if (!state.history.length) return
  state.future.push(JSON.stringify(state.lines))
  state.lines = JSON.parse(state.history.pop())
  renderLyrics()
  renderKaraoke()
  updateStats()
  updateUndoButtons()
}
function redo() {
  if (!state.future.length) return
  state.history.push(JSON.stringify(state.lines))
  state.lines = JSON.parse(state.future.pop())
  renderLyrics()
  renderKaraoke()
  updateStats()
  updateUndoButtons()
}
function updateUndoButtons() {
  document.getElementById('undoBtn').disabled = !state.history.length
  document.getElementById('redoBtn').disabled = !state.future.length
}
document.getElementById('undoBtn').addEventListener('click', undo)
document.getElementById('redoBtn').addEventListener('click', redo)

// KEYBOARD
document.addEventListener('keydown', e => {
  if (['textarea', 'input'].includes(e.target.tagName.toLowerCase())) return
  if (e.code === 'Space') {
    e.preventDefault()
    togglePlay()
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    audioEl.currentTime = Math.max(0, audioEl.currentTime - 1)
    updateTimeUI()
  }
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    audioEl.currentTime = Math.min(
      audioEl.duration || 0,
      audioEl.currentTime + 1
    )
    updateTimeUI()
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    const prev = state.activeIndex
    state.activeIndex = Math.min(state.lines.length - 1, state.activeIndex + 1)
    const d = new Set([state.activeIndex])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    if (opts.autoScroll) scrollToActiveIfNeeded()
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    const prev = state.activeIndex
    state.activeIndex = Math.max(0, state.activeIndex - 1)
    const d = new Set([state.activeIndex])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    if (opts.autoScroll) scrollToActiveIfNeeded()
  }
  if (e.key === 'Enter' && state.activeIndex >= 0) {
    e.preventDefault()
    handleLineClick(state.activeIndex)
  }
  if (e.ctrlKey && e.key === 'z') {
    e.preventDefault()
    undo()
  }
  if (e.ctrlKey && (e.key === 'y' || e.key === 'Z')) {
    e.preventDefault()
    redo()
  }
  if (e.ctrlKey && e.key === 's') {
    e.preventDefault()
    document.getElementById('exportBtn').click()
  }
})

// OPTIONS
function bindToggle(id, key) {
  const el = document.getElementById(id)
  el.addEventListener('click', () => {
    opts[key] = !opts[key]
    el.classList.toggle('on', opts[key])
  })
}
bindToggle('optAutoAdvance', 'autoAdvance')
bindToggle('optAutoScroll', 'autoScroll')
bindToggle('optEndOnSecondClick', 'endOnSecondClick')
document
  .getElementById('optDefaultDuration')
  .addEventListener(
    'input',
    e => (opts.defaultDuration = parseInt(e.target.value) || 2000)
  )
document.getElementById('optGlobalOffset').addEventListener('input', e => {
  opts.globalOffset = parseInt(e.target.value) || 0
  renderLyrics()
  renderKaraoke()
})
document.getElementById('clearAllSyncBtn').addEventListener('click', () => {
  if (!confirm('Borrar toda la sincronizacion?')) return
  pushHistory()
  state.lines.forEach(l => {
    l.startMs = null
    l.endMs = null
    l.words.forEach(w => {
      w.startMs = null
      w.endMs = null
      if (w.letters) w.letters.forEach(le => (le.ms = null))
    })
  })
  renderLyrics()
  renderKaraoke()
  updateStats()
  showToast('Sincronizacion borrada')
})
document.getElementById('resetAppBtn').addEventListener('click', () => {
  if (!confirm('Reset completo?')) return
  state.lines = []
  state.activeIndex = -1
  state.history = []
  state.future = []
  renderLyrics()
  renderKaraoke()
  updateStats()
  updateUndoButtons()
  document.getElementById('lyricsInput').value = ''
  showToast('Reset completo')
})

// TOAST
let toastTimer
function showToast(msg) {
  const t = document.getElementById('toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200)
}

// ── BROADCAST CHANNEL PRESENTER ───────────────────────────────────────────────
// Uses BroadcastChannel — works perfectly on http://localhost (VSCode Live Server)
// Channel name must match between editor and presenter window.
const BC = new BroadcastChannel('lyric-sync-v1')
let presenterWin = null
let presenterOpen = false
let presenterCheckInterval = null

// Send current line state to presenter
function presenterPush(lineIdx, ms) {
  if (!presenterOpen) return
  const line =
    lineIdx >= 0 && lineIdx < state.lines.length ? state.lines[lineIdx] : null
  const next =
    lineIdx >= 0 && lineIdx + 1 < state.lines.length
      ? state.lines[lineIdx + 1]
      : null
  BC.postMessage({
    type: 'frame',
    lineIdx,
    ms,
    progress: audioEl.duration ? audioEl.currentTime / audioEl.duration : 0,
    cur: line
      ? {
          text: line.text,
          words: line.words.map(w => ({
            word: w.word,
            s: w.startMs,
            e: w.endMs
          }))
        }
      : null,
    nxt: next ? { text: next.text } : null
  })
}

// ── Launch button ─────────────────────────────────────────────────────────────
document.getElementById('launchBtn').addEventListener('click', () => {
  // If already open, just focus it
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
    showToast('Popup bloqueado — permite popups en la barra del navegador')
    URL.revokeObjectURL(outWindowURL)
    return
  }

  // Listen for ready signal from presenter, then push current state
  BC.addEventListener('message', function onReady(ev) {
    if (ev.data.type === 'ready') {
      BC.removeEventListener('message', onReady)
      presenterPush(lastKaraokeActive, audioEl.currentTime * 1000)
    }
  })

  presenterOpen = true
  const btn = document.getElementById('launchBtn')
  btn.innerHTML = '&#9209; Presentando'
  btn.classList.add('presenting')

  // Detect window close
  if (presenterCheckInterval) clearInterval(presenterCheckInterval)
  presenterCheckInterval = setInterval(() => {
    if (presenterWin.closed) {
      clearInterval(presenterCheckInterval)
      presenterOpen = false
      btn.innerHTML = '&#9654; Presentar'
      btn.classList.remove('presenting')
      URL.revokeObjectURL(outWindowURL)
    }
  }, 800)
})

// BC: listen for any messages from presenter (e.g. ready ping after reload)
BC.addEventListener('message', ev => {
  if (ev.data.type === 'ready' && presenterOpen) {
    presenterPush(lastKaraokeActive, audioEl.currentTime * 1000)
  }
})

updateStats()
updateUndoButtons()
