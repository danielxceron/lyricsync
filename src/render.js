import { state, opts, pushHistory, beginGesture, endGesture } from './store.js'
import { captureMs, seekToMs } from './audio.js'
import { msToSrtTs, tsToMs, msToDisplay } from './timestamps.js'
import {
  escHtml,
  ensureLetters,
  findActiveLineIdx,
  patchKaraokeLines
} from './karaoke.js'
import { showToast, updateStats, updateSyncProgressBar } from './ui.js'

export function renderLyrics() {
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

export function buildLineEl(line, i) {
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
    line.startMs !== null ? msToSrtTs(line.startMs + opts.globalOffset) : '\u2014'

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

export function renderWordTokens(line, lineIdx) {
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
        '">' +
        escHtml(w.word) +
        '</span> '
      )
    })
    .join('')
}

export function renderLetterTokens(line, lineIdx) {
  return line.words
    .map((w, wi) => {
      ensureLetters(w)
      const letters = w.letters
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
        '">' +
        spans +
        '</span> '
      )
    })
    .join('')
}

// --- Gestos de pintado (letras) y pulsado (palabras), con delegación de eventos ---

let letterDragActive = false
let letterDragTouchedLines = new Set()
let lastPaintedLetter = null

export function paintLetterAtPoint(evt) {
  const pt = evt.touches && evt.touches[0] ? evt.touches[0] : evt
  const el = document.elementFromPoint(pt.clientX, pt.clientY)
  if (!el || !el.classList.contains('letter-token')) return
  const lineIdx = parseInt(el.dataset.line)
  const wordIdx = parseInt(el.dataset.word)
  const letterIdx = parseInt(el.dataset.letter)
  const line = state.lines[lineIdx]
  const w = line && line.words[wordIdx]
  if (!w) return
  const letters = ensureLetters(w)
  lastPaintedLetter = { lineIdx, wordIdx, letterIdx }
  if (letters[letterIdx].ms == null) {
    const ms = captureMs()
    letters[letterIdx].ms = ms
    letters[letterIdx].endMs = null
    el.classList.add('letter-synced')
    if (w.startMs === null || ms < w.startMs) w.startMs = ms
    if (w.endMs === null || ms > w.endMs) w.endMs = ms
    if (line.startMs === null) line.startMs = ms
    letterDragTouchedLines.add(lineIdx)
  }
}

export function handleLetterPress(evt) {
  if (state.mode !== 'letter') return
  if (evt && evt.preventDefault) evt.preventDefault()
  if (evt && evt.stopPropagation) evt.stopPropagation()
  pushHistory()
  beginGesture()
  letterDragActive = true
  lastPaintedLetter = null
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
  endGesture()
  if (lastPaintedLetter) {
    const { lineIdx, wordIdx, letterIdx } = lastPaintedLetter
    const w = state.lines[lineIdx]?.words[wordIdx]
    const letter = w && w.letters ? w.letters[letterIdx] : null
    if (letter && letter.ms != null) {
      const end = captureMs()
      if (end - letter.ms >= 120) {
        letter.endMs = end
        letterDragTouchedLines.add(lineIdx)
      }
    }
  }
  lastPaintedLetter = null
  if (letterDragTouchedLines.size) {
    const idx = [...letterDragTouchedLines]
    letterDragTouchedLines.clear()
    patchLines(idx)
    patchKaraokeLines(idx)
    updateStats()
  }
}

export function handleWordPress(lineIdx, wordIdx, evt) {
  if (state.mode !== 'word') return
  if (evt && evt.preventDefault) evt.preventDefault()
  if (evt && evt.stopPropagation) evt.stopPropagation()
  const ms = captureMs()
  pushHistory()
  beginGesture()
  state.lines[lineIdx].words[wordIdx].startMs = ms
  state.lines[lineIdx].words[wordIdx].endMs = null
  if (
    wordIdx > 0 &&
    state.lines[lineIdx].words[wordIdx - 1].endMs === null
  )
    state.lines[lineIdx].words[wordIdx - 1].endMs = ms - 1
  if (state.lines[lineIdx].startMs === null) state.lines[lineIdx].startMs = ms
  state.pressedWord = { lineIdx, wordIdx, startMs: ms }
  patchLines([lineIdx])
  patchKaraokeLines([lineIdx])
}

export function handleWordRelease() {
  const p = state.pressedWord
  if (!p) return
  state.pressedWord = null
  endGesture()
  const ms = captureMs()
  if (ms - p.startMs >= 120) {
    const w = state.lines[p.lineIdx]?.words[p.wordIdx]
    if (w) {
      w.endMs = ms
      patchLines([p.lineIdx])
      patchKaraokeLines([p.lineIdx])
    }
  }
}

function onPointerStart(e) {
  const t = e.target
  const wordToken = t.closest && t.closest('.word-token')
  if (wordToken && state.mode === 'word') {
    handleWordPress(parseInt(wordToken.dataset.line), parseInt(wordToken.dataset.word), e)
    return
  }
  const group = t.closest && t.closest('.letter-word-group')
  if (group && state.mode === 'letter') {
    handleLetterPress(e)
  }
}

function onPointerUp() {
  if (letterDragActive) handleLetterDragEnd()
  handleWordRelease()
}

export function patchLines(indices) {
  const c = document.getElementById('lyricsScroll')
  indices.forEach(i => {
    const ex = c.querySelector('.lyric-line[data-index="' + i + '"]')
    if (!ex) return
    c.replaceChild(buildLineEl(state.lines[i], i), ex)
  })
  updateSyncProgressBar()
}

export function handleLineClick(i) {
  const ms = captureMs()
  if (state.mode === 'manual') {
    const prev = state.activeIndex
    state.activeIndex = i
    const d = new Set([i])
    if (prev >= 0) d.add(prev)
    patchLines([...d])
    return
  }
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

function setEndTime(i) {
  const ms = captureMs()
  pushHistory()
  state.lines[i].endMs = ms
  patchLines([i])
  patchKaraokeLines([i])
  showToast('Fin linea ' + (i + 1) + ': ' + msToDisplay(ms))
}

export function clearLineTs(i) {
  pushHistory()
  state.lines[i].startMs = null
  state.lines[i].endMs = null
  state.lines[i].words.forEach(w => {
    w.startMs = null
    w.endMs = null
    if (w.letters) w.letters.forEach(l => {
      l.ms = null
      l.endMs = null
    })
  })
  patchLines([i])
  patchKaraokeLines([i])
  updateStats()
}

export function seekToLine(i) {
  const line = state.lines[i]
  if (line.startMs === null) return
  seekToMs(line.startMs + opts.globalOffset)
  showToast('Saltando a ' + msToDisplay(line.startMs + opts.globalOffset))
}

// HIGHLIGHT EDITOR
export function highlightCurrentLine(ms) {
  const found = findActiveLineIdx(ms)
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
  const cR = c.getBoundingClientRect()
  const eR = el.getBoundingClientRect()
  if (eR.top < cR.top + 60 || eR.bottom > cR.bottom - 60)
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

// INLINE LINE EDIT
export function startLineEdit(i) {
  const lineEl = document
    .getElementById('lyricsScroll')
    .querySelector('.lyric-line[data-index="' + i + '"]')
  if (!lineEl) return
  const contentEl = lineEl.querySelector('.line-content')
  const line = state.lines[i]
  const oldText = line.text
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

// INLINE TIMESTAMP EDIT
function inlineTsEdit(badge, i) {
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
}

export function initLyricsList() {
  const c = document.getElementById('lyricsScroll')
  c.addEventListener('mousedown', onPointerStart)
  c.addEventListener('touchstart', onPointerStart, { passive: false })
  c.addEventListener('click', e => {
    const badge = e.target.closest('.timestamp-badge')
    if (!badge) return
    const lineEl = badge.closest('.lyric-line')
    if (!lineEl || !lineEl.classList.contains('synced')) return
    e.stopPropagation()
    const i = parseInt(lineEl.dataset.index)
    if (state.lines[i].startMs === null) return
    inlineTsEdit(badge, i)
  })
  document.addEventListener('mousemove', handleLetterDragMove)
  document.addEventListener('touchmove', handleLetterDragMove, { passive: false })
  document.addEventListener('mouseup', onPointerUp)
  document.addEventListener('touchend', onPointerUp)
  document.addEventListener('mouseleave', () => handleWordRelease())
  window.addEventListener('blur', () => {
    if (letterDragActive) handleLetterDragEnd()
    handleWordRelease()
    endGesture()
  })
}