const MAX_HISTORY = 40

export const state = {
  lines: [],
  activeIndex: -1,
  mode: 'line',
  resyncMode: false,
  pressedWord: null
}

export const opts = {
  defaultDuration: 2000,
  autoAdvance: true,
  autoScroll: true,
  endOnSecondClick: false,
  globalOffset: 0,
  reactionOffset: 0
}

const history = { past: [], future: [], gestureActive: false }
const listeners = {}

export function subscribe(event, fn) {
  ;(listeners[event] = listeners[event] || []).push(fn)
  return () => {
    const arr = listeners[event]
    if (!arr) return
    const i = arr.indexOf(fn)
    if (i >= 0) arr.splice(i, 1)
  }
}

export function emit(event, payload) {
  const arr = listeners[event]
  if (!arr) return
  arr.slice().forEach(fn => fn(payload))
}

export function pushHistory() {
  if (history.gestureActive) return
  history.past.push(JSON.stringify(state.lines))
  if (history.past.length > MAX_HISTORY) history.past.shift()
  history.future = []
  emit('history')
}

export function beginGesture() {
  history.gestureActive = true
}

export function endGesture() {
  history.gestureActive = false
}

export function undo() {
  if (!history.past.length) return false
  history.future.push(JSON.stringify(state.lines))
  state.lines = JSON.parse(history.past.pop())
  emit('lines')
  emit('history')
  return true
}

export function redo() {
  if (!history.future.length) return false
  history.past.push(JSON.stringify(state.lines))
  state.lines = JSON.parse(history.future.pop())
  emit('lines')
  emit('history')
  return true
}

export function clearHistory() {
  history.past = []
  history.future = []
  emit('history')
}

export function hasHistory() {
  return history.past.length > 0
}

export function hasFuture() {
  return history.future.length > 0
}

export function setMode(mode) {
  if (state.mode === mode) return
  state.mode = mode
  emit('mode')
}

export function setOpt(key, value) {
  if (!(key in opts)) return
  opts[key] = value
  emit('opts')
}

export function notifyLines() {
  emit('lines')
}