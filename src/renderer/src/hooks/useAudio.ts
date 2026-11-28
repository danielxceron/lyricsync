import { useEffect } from 'react'
import { audioEngine } from '../../../core/audio-engine'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'

export function useAudio(): void {
  useEffect(() => {
    audioEngine.init()
    const transport = useTransportStore.getState()
    audioEngine.setVolume(transport.volume)
    audioEngine.setMuted(transport.muted)

    const unsubs = [
      audioEngine.on('playstate', () => {
        transport.setPlaying(audioEngine.isPlaying())
      }),
      audioEngine.on('metadata', () => {
        const ms = audioEngine.getDurationMs()
        transport.setDuration(ms)
        const project = useProjectStore.getState().project
        if (Math.abs((project.audio.durationMs || 0) - ms) > 250) {
          useProjectStore.getState().setAudio({ ...project.audio, durationMs: ms })
        }
      }),
      audioEngine.on('ended', () => {
        transport.setPlaying(false)
        transport.setCurrentMs(audioEngine.getCurrentMs())
      }),
      audioEngine.on('error', () => {
        useUiStore.getState().toast('No se pudo reproducir el audio', 'error')
      })
    ]

    let lastStore = 0
    const unsubFrame = audioEngine.subscribeFrame(ms => {
      const now = performance.now()
      if (now - lastStore >= 30) {
        lastStore = now
        transport.setCurrentMs(ms)
      }
      const t = useTransportStore.getState()
      if (t.loopOn && t.loopA !== null && t.loopB !== null && ms >= t.loopB) {
        audioEngine.seekToMs(t.loopA)
      }
    })

    return () => {
      unsubs.forEach(fn => fn())
      unsubFrame()
    }
  }, [])
}
