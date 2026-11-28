export type AudioEvent =
  | 'playstate'
  | 'ended'
  | 'time'
  | 'seek'
  | 'metadata'
  | 'error'
  | 'sourcechange'

export interface Peak {
  min: number
  max: number
}

type Listener = () => void
type FrameListener = (ms: number) => void

export class AudioEngine {
  private el: HTMLAudioElement | null = null
  private playing = false
  private duration = 0
  private hasSource = false
  private listeners = new Map<AudioEvent, Set<Listener>>()
  private frameSubs = new Set<FrameListener>()
  private raf = 0
  private rate = 1
  private volume = 1
  private muted = false

  init(): void {
    if (this.el || typeof document === 'undefined') return
    const el = new Audio()
    el.preload = 'metadata'
    el.volume = this.volume
    el.muted = this.muted
    el.addEventListener('loadedmetadata', () => {
      this.duration = Number.isFinite(el.duration) ? el.duration : 0
      this.emit('metadata')
      this.emitFrame()
    })
    el.addEventListener('durationchange', () => {
      this.duration = Number.isFinite(el.duration) ? el.duration : 0
      this.emit('metadata')
    })
    el.addEventListener('ended', () => {
      this.playing = false
      this.stopLoop()
      this.emit('ended')
      this.emit('playstate')
      this.emitFrame()
    })
    el.addEventListener('pause', () => {
      if (this.playing) {
        this.playing = false
        this.stopLoop()
        this.emit('playstate')
        this.emitFrame()
      }
    })
    el.addEventListener('play', () => {
      if (!this.playing) {
        this.playing = true
        this.startLoop()
        this.emit('playstate')
      }
    })
    el.addEventListener('seeked', () => {
      this.emit('time')
      this.emitFrame()
    })
    el.addEventListener('error', () => this.emit('error'))
    this.el = el
  }

  on(event: AudioEvent, fn: Listener): () => void {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(fn)
    return () => set?.delete(fn)
  }

  private emit(event: AudioEvent): void {
    this.listeners.get(event)?.forEach(fn => fn())
  }

  subscribeFrame(fn: FrameListener): () => void {
    this.frameSubs.add(fn)
    fn(this.getCurrentMs())
    if (this.playing) this.startLoop()
    return () => this.frameSubs.delete(fn)
  }

  private emitFrame(): void {
    const ms = this.getCurrentMs()
    this.frameSubs.forEach(fn => fn(ms))
  }

  private startLoop(): void {
    if (this.raf) return
    const tick = (): void => {
      this.emitFrame()
      if (this.playing) this.raf = requestAnimationFrame(tick)
      else this.raf = 0
    }
    this.raf = requestAnimationFrame(tick)
  }

  private stopLoop(): void {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  load(url: string): boolean {
    this.init()
    if (!this.el) return false
    this.playing = false
    this.stopLoop()
    this.el.src = url
    this.el.volume = this.volume
    this.el.muted = this.muted
    this.el.load()
    this.hasSource = true
    this.emit('sourcechange')
    return true
  }

  unload(): void {
    if (!this.el) return
    this.el.pause()
    this.el.removeAttribute('src')
    this.el.load()
    this.playing = false
    this.hasSource = false
    this.duration = 0
    this.stopLoop()
    this.emit('sourcechange')
  }

  play(): boolean {
    this.init()
    if (!this.el || !this.el.src) return false
    this.playing = true
    this.startLoop()
    const p = this.el.play()
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        this.playing = false
        this.stopLoop()
        this.emit('playstate')
      })
    }
    this.emit('playstate')
    return true
  }

  pause(): void {
    if (!this.el) return
    this.el.pause()
    this.playing = false
    this.stopLoop()
    this.emit('playstate')
    this.emitFrame()
  }

  toggle(): boolean {
    if (!this.hasSource && !this.el?.src) return false
    if (this.playing) this.pause()
    else this.play()
    return true
  }

  stop(): void {
    if (!this.el) return
    this.el.pause()
    this.playing = false
    this.el.currentTime = 0
    this.stopLoop()
    this.emit('playstate')
    this.emitFrame()
  }

  seekToMs(ms: number): number {
    if (!this.el) return ms
    const target = Math.max(0, Math.min(this.duration ? this.duration * 1000 : ms, ms))
    this.el.currentTime = target / 1000
    this.emit('time')
    this.emit('seek')
    this.emitFrame()
    return target
  }

  nudge(deltaMs: number): number {
    return this.seekToMs(this.getCurrentMs() + deltaMs)
  }

  setPlaybackRate(rate: number): void {
    this.rate = rate
    if (this.el) this.el.playbackRate = rate
  }

  getPlaybackRate(): number {
    return this.rate
  }

  setVolume(value: number): void {
    if (Number.isFinite(value)) {
      this.volume = Math.max(0, Math.min(1, value))
    }
    if (this.el) this.el.volume = this.volume
  }

  getVolume(): number {
    return this.volume
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.el) this.el.muted = muted
  }

  isMuted(): boolean {
    return this.muted
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted)
    return this.muted
  }

  getCurrentMs(): number {
    if (!this.el) return 0
    return Math.max(0, (this.el.currentTime || 0) * 1000)
  }

  captureMs(reactionOffset = 0): number {
    return Math.max(0, this.getCurrentMs() - reactionOffset)
  }

  getDurationMs(): number {
    return Math.max(0, this.duration * 1000)
  }

  getDuration(): number {
    return this.duration
  }

  isPlaying(): boolean {
    return this.playing
  }

  hasAudio(): boolean {
    return this.hasSource
  }
}

export const audioEngine = new AudioEngine()

const peakCache = new Map<string, Peak[]>()

export async function computePeaks(url: string, buckets = 4096): Promise<Peak[]> {
  const cached = peakCache.get(url)
  if (cached) return cached
  const res = await fetch(url)
  const ab = await res.arrayBuffer()
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const actx = new AC()
  let buf: AudioBuffer
  try {
    buf = await actx.decodeAudioData(ab)
  } finally {
    actx.close().catch(() => {})
  }
  const ch = buf.getChannelData(0)
  const count = Math.max(1, Math.min(buckets, ch.length))
  const peaks: Peak[] = []
  const block = Math.floor(ch.length / count)
  for (let i = 0; i < count; i++) {
    let min = 0
    let max = 0
    const start = i * block
    const end = Math.min(ch.length, start + block)
    for (let j = start; j < end; j += 32) {
      const v = ch[j]
      if (v < min) min = v
      if (v > max) max = v
    }
    peaks.push({ min, max })
  }
  peakCache.set(url, peaks)
  return peaks
}

export interface CalibrationSession {
  beats: { wall: number }[]
  totalMs: number
  close: () => void
}

export async function startCalibrationBeeps({
  bpm = 96,
  count = 8
}: { bpm?: number; count?: number } = {}): Promise<CalibrationSession> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const c = new AC()
  await c.resume()
  const nowP = performance.now()
  const startT = c.currentTime + 0.6
  const spacing = 60 / bpm
  const beats: { wall: number }[] = []
  for (let k = 0; k < count; k++) {
    const t = startT + k * spacing
    beep(c, t)
    beats.push({ wall: nowP + (t - c.currentTime) * 1000 })
  }
  const totalMs = (count - 1) * spacing * 1000 + 1800
  return { beats, totalMs, close: () => c.close().catch(() => {}) }
}

function beep(c: AudioContext, when: number): void {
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
