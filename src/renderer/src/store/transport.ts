import { create } from 'zustand'
import type { Peak } from '../../../core/audio-engine'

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
  reset: () => void
}

export const useTransportStore = create<TransportStore>()(set => ({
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
