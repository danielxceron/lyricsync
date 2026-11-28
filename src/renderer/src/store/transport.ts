import { create } from 'zustand'
import type { Peak } from '../../../core/audio-engine'

const VOLUME_KEY = 'lyricsync.audio.volume'
const MUTED_KEY = 'lyricsync.audio.muted'

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.max(0, Math.min(1, value))
}

function readVolume(): number {
  try {
    if (typeof localStorage === 'undefined') return 1
    const raw = localStorage.getItem(VOLUME_KEY)
    return raw === null ? 1 : clampVolume(Number(raw))
  } catch {
    return 1
  }
}

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

function persistVolume(volume: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VOLUME_KEY, String(volume))
    }
  } catch {
    // Preferencia no critica: se mantiene en memoria.
  }
}

function persistMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUTED_KEY, muted ? '1' : '0')
    }
  } catch {
    // idem
  }
}

export interface TransportStore {
  currentMs: number
  playing: boolean
  rate: number
  durationMs: number
  ready: boolean
  audioPath: string | null
  audioName: string
  peaks: Peak[]
  peaksLoading: boolean
  loopA: number | null
  loopB: number | null
  loopOn: boolean
  volume: number
  muted: boolean

  setCurrentMs: (ms: number) => void
  setPlaying: (playing: boolean) => void
  setRate: (rate: number) => void
  setDuration: (ms: number) => void
  setAudioInfo: (path: string | null, name: string, durationMs?: number) => void
  setPeaks: (peaks: Peak[]) => void
  setPeaksLoading: (loading: boolean) => void
  setLoopA: (ms: number | null) => void
  setLoopB: (ms: number | null) => void
  setLoopOn: (on: boolean) => void
  setVolume: (volume: number) => void
  setMuted: (muted: boolean) => void
  toggleMuted: () => void
  reset: () => void
}

export const useTransportStore = create<TransportStore>()((set, get) => ({
  currentMs: 0,
  playing: false,
  rate: 1,
  durationMs: 0,
  ready: false,
  audioPath: null,
  audioName: '',
  peaks: [],
  peaksLoading: false,
  loopA: null,
  loopB: null,
  loopOn: false,
  volume: readVolume(),
  muted: readMuted(),

  setCurrentMs: ms => set({ currentMs: ms }),
  setPlaying: playing => set({ playing }),
  setRate: rate => set({ rate }),
  setDuration: durationMs => set({ durationMs }),
  setAudioInfo: (path, name, durationMs = 0) =>
    set({ audioPath: path, audioName: name, durationMs, ready: Boolean(path) }),
  setPeaks: peaks => set({ peaks, peaksLoading: false }),
  setPeaksLoading: peaksLoading => set({ peaksLoading }),
  setLoopA: loopA => set({ loopA }),
  setLoopB: loopB => set({ loopB }),
  setLoopOn: loopOn => set({ loopOn }),
  setVolume: value => {
    const volume = clampVolume(value)
    const muted = volume > 0 ? false : get().muted
    persistVolume(volume)
    persistMuted(muted)
    set({ volume, muted })
  },
  setMuted: muted => {
    persistMuted(muted)
    set({ muted })
  },
  toggleMuted: () => {
    const { muted, volume } = get()
    if (volume === 0) {
      persistVolume(1)
      persistMuted(false)
      set({ volume: 1, muted: false })
      return
    }
    const next = !muted
    persistMuted(next)
    set({ muted: next })
  },
  reset: () =>
    set({
      currentMs: 0,
      playing: false,
      durationMs: 0,
      ready: false,
      audioPath: null,
      audioName: '',
      peaks: [],
      peaksLoading: false,
      loopA: null,
      loopB: null,
      loopOn: false
    })
}))
