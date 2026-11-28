import { opts } from './store.js'

const audioEl =
  typeof document !== 'undefined' ? document.getElementById('audioEl') : null

let ctx = null
let source = null
let clockMode = 'el'
let baseElTime = 0
let baseCtxTime = 0
let objectUrl = null

const flags = { isPlaying: false, duration: 0, hasAudio: false, pendingPeaks: null }

const emitters = {}

export function subscribeAudio(event, fn) {
  ;(emitters[event] = emitters[event] || []).push(fn)
  return () => {
    const arr = emitters[event]
    if (!arr) return
    const i = arr.indexOf(fn)
    if (i >= 0) arr.splice(i, 1)
  }
}

function emitted(event) {
  const arr = emitters[event]
  if (arr) arr.slice().forEach(fn => fn())
}

export function getEl() {
  return audioEl
}

export function isPlaying() {
  return flags.isPlaying
}

export function getDuration() {
  return audioEl ? audioEl.duration || 0 : 0
}

export function getHasAudio() {
  return flags.hasAudio
}

export function initAudio() {
  if (!audioEl) return
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    ctx = new AC()
    source = ctx.createMediaElementSource(audioEl)
    source.connect(ctx.destination)
    clockMode = 'ctx'
    syncClockBase()
  } catch (e) {
    clockMode = 'el'
  }
}

function syncClockBase() {
  if (clockMode !== 'ctx' || !ctx || !audioEl) return
  baseElTime = audioEl.currentTime || 0
  baseCtxTime = ctx.currentTime
}

export function getCurrentMs() {
  if (!audioEl) return 0
  let ms
  if (clockMode === 'ctx' && ctx && flags.isPlaying) {
    ms =
      (baseElTime + (ctx.currentTime - baseCtxTime) * audioEl.playbackRate) * 1000
  } else {
    ms = audioEl.currentTime * 1000
  }
  return Math.max(0, ms)
}

export function captureMs() {
  return Math.max(0, getCurrentMs() - opts.reactionOffset)
}

export function loadAudioFile(file) {
  if (!file || !audioEl) return false
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = null
  }
  objectUrl = URL.createObjectURL(file)
  audioEl.src = objectUrl
  audioEl.load()
  flags.hasAudio = true
  flags.isPlaying = false
  emitted('sourcechange')
  return true
}

export function getObjectUrl() {
  return objectUrl
}

if (audioEl) {
  audioEl.addEventListener('loadedmetadata', () => {
    flags.duration = audioEl.duration || 0
    emitted('metadata')
  })

  audioEl.addEventListener('ended', () => {
    flags.isPlaying = false
    emitted('ended')
    emitted('playstate')
  })

  audioEl.addEventListener('seeked', () => syncClockBase())

  audioEl.addEventListener('error', () => emitted('error'))
}

export function play() {
  if (!audioEl || !audioEl.src) return false
  if (ctx && ctx.resume && ctx.state !== 'running') {
    ctx.resume().catch(() => {})
  }
  syncClockBase()
  flags.isPlaying = true
  emitted('playstate')
  const p = audioEl.play()
  if (p && p.then) {
    p.then(() => syncClockBase()).catch(() => {
      flags.isPlaying = false
      emitted('playstate')
    })
  }
  return true
}

export function pause() {
  if (audioEl) audioEl.pause()
  syncClockBase()
  flags.isPlaying = false
  emitted('playstate')
}

export function togglePlay() {
  if (!audioEl) return false
  if (!flags.hasAudio && !audioEl.src) return false
  if (flags.isPlaying) {
    pause()
  } else {
    play()
  }
  return true
}

export function seekToMs(ms) {
  if (!audioEl) return ms
  const durMs = getDuration() * 1000
  const target = Math.max(0, Math.min(durMs || Infinity, ms))
  audioEl.currentTime = target / 1000
  if (clockMode === 'ctx' && ctx) {
    baseElTime = target / 1000
    baseCtxTime = ctx.currentTime
  } else {
    syncClockBase()
  }
  emitted('time')
  return target
}

export function nudgeMs(delta) {
  const cur = getCurrentMs()
  seekToMs(cur + delta)
}

export function setPlaybackRate(rate) {
  if (!audioEl) return
  if (flags.isPlaying && clockMode === 'ctx' && ctx) {
    const nowMs = getCurrentMs()
    audioEl.currentTime = nowMs / 1000
    baseElTime = nowMs / 1000
    baseCtxTime = ctx.currentTime
  }
  audioEl.playbackRate = rate
  if (!flags.isPlaying || clockMode !== 'ctx') syncClockBase()
}

export async function computePeaks(url, buckets = 600) {
  const res = await fetch(url)
  const ab = await res.arrayBuffer()
  const AC = window.AudioContext || window.webkitAudioContext
  const actx = new AC()
  let buf
  try {
    buf = await actx.decodeAudioData(ab)
  } finally {
    actx.close().catch(() => {})
  }
  const ch = buf.getChannelData(0)
  const count = Math.max(1, Math.min(buckets, ch.length))
  const peaks = []
  const block = Math.floor(ch.length / count)
  for (let i = 0; i < count; i++) {
    let min = 0
    let max = 0
    const start = i * block
    const end = Math.min(ch.length, start + block)
    for (let j = start; j < end; j += 64) {
      const v = ch[j]
      if (v < min) min = v
      if (v > max) max = v
    }
    peaks.push({ min, max })
  }
  return peaks
}

export async function startCalibrationBeeps({ bpm = 90, count = 8, tick } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext
  const c = new AC()
  await c.resume()
  const nowP = performance.now()
  const startT = c.currentTime + 0.6
  const spacing = 60 / bpm
  const beats = []
  for (let k = 0; k < count; k++) {
    const t = startT + k * spacing
    beep(c, t)
    beats.push({ wall: nowP + (t - c.currentTime) * 1000 })
    if (tick) tick(k + 1, count)
  }
  const totalMs = (count - 1) * spacing * 1000 + 1800
  return { beats, totalMs, close: () => c.close().catch(() => {}) }
}

function beep(c, when) {
  for (const freq of [880, 660]) {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0, when)
    gain.gain.linearRampToValueAtTime(0.22, when + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.09)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(when)
    osc.stop(when + 0.12)
  }
}