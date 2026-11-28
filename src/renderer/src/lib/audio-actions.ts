import { audioEngine, computePeaks } from '../../../core/audio-engine'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { api } from './api'
import { baseName, isAudioPath, mediaUrl } from './media'

export function loadAudioPath(path: string, name: string): void {
  const url = mediaUrl(path)
  audioEngine.load(url)
  const transport = useTransportStore.getState()
  transport.setAudioInfo(path, name, 0)
  transport.setPeaks([])
  transport.setPeaksLoading(true)
  transport.setCurrentMs(0)

  const projectStore = useProjectStore.getState()
  projectStore.setAudio({ path, name, durationMs: 0 })
  if (!projectStore.project.meta.title || projectStore.project.meta.title === 'Sin titulo') {
    projectStore.setMeta({ title: name })
  }

  computePeaks(url)
    .then(peaks => useTransportStore.getState().setPeaks(peaks))
    .catch(() => {
      useTransportStore.getState().setPeaksLoading(false)
      useUiStore.getState().toast('No se pudo analizar la forma de onda', 'error')
    })
}

export async function openAudioDialog(): Promise<void> {
  const res = await api.dialog.openAudio()
  if (!res) return
  loadAudioPath(res.path, res.name)
  useUiStore.getState().toast('Audio cargado: ' + res.name, 'success')
}

export function loadAudioFromFile(file: File): void {
  const path = api.file.pathForFile(file)
  if (path && isAudioPath(path)) {
    loadAudioPath(path, baseName(path))
    useUiStore.getState().toast('Audio cargado: ' + file.name, 'success')
    return
  }
  if (file.type.startsWith('audio/')) {
    const url = URL.createObjectURL(file)
    audioEngine.load(url)
    useTransportStore.getState().setAudioInfo(null, baseName(file.name), 0)
    useProjectStore.getState().setAudio({ path: null, name: baseName(file.name), durationMs: 0 })
    useUiStore.getState().toast('Audio cargado en memoria (sin ruta de archivo)')
    return
  }
  useUiStore.getState().toast('Formato de audio no soportado', 'error')
}

export function playPause(): void {
  if (!audioEngine.hasAudio()) {
    useUiStore.getState().toast('Carga un archivo de audio primero')
    return
  }
  audioEngine.toggle()
}

export function stopPlayback(): void {
  audioEngine.stop()
}

export function seekTo(ms: number): void {
  audioEngine.seekToMs(ms)
}

export function seekBy(deltaMs: number): void {
  audioEngine.nudge(deltaMs)
}

export function setRate(rate: number): void {
  audioEngine.setPlaybackRate(rate)
  useTransportStore.getState().setRate(rate)
}

export function setAudioVolume(value: number): void {
  useTransportStore.getState().setVolume(value)
  const { volume, muted } = useTransportStore.getState()
  audioEngine.setVolume(volume)
  audioEngine.setMuted(muted)
}

export function toggleAudioMute(): void {
  useTransportStore.getState().toggleMuted()
  const { volume, muted } = useTransportStore.getState()
  audioEngine.setVolume(volume)
  audioEngine.setMuted(muted)
}

export function captureMs(): number {
  const opts = useProjectStore.getState().project.opts
  return audioEngine.captureMs(opts.reactionOffset)
}
