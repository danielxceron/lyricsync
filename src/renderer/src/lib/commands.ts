import { audioEngine } from '../../../core/audio-engine'
import { msToDisplay } from '../../../core/timestamps'
import { tagColorName } from '../../../core/colors'
import type { ColorMode } from '../../../shared/types'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { captureMs, playPause, seekBy, seekTo, stopPlayback } from './audio-actions'
import { openAudioDialog } from './audio-actions'
import { newProject, openProject, saveProject } from './project-actions'

export function toast(
  message: string,
  kind: 'info' | 'success' | 'error' = 'info',
  action?: { label: string; run: () => void }
): void {
  useUiStore.getState().toast(message, kind, action)
}

function durationMs(): number {
  return useTransportStore.getState().durationMs || 24 * 3600 * 1000
}

export function selectedLineId(): string | null {
  const ui = useUiStore.getState()
  return ui.selection[0] ?? ui.activeLineId
}

export function selectNext(delta: number): void {
  const { project } = useProjectStore.getState()
  const ui = useUiStore.getState()
  if (!project.lines.length) return
  const currentId = ui.selection[0] ?? ui.activeLineId
  const idx = currentId ? project.lines.findIndex(l => l.id === currentId) : -1
  const next = project.lines[Math.max(0, Math.min(project.lines.length - 1, idx + delta))]
  if (!next) return
  ui.selectLine(next.id)
  ui.setActiveLine(next.id)
}

export function selectAllLines(): void {
  const { project } = useProjectStore.getState()
  useUiStore.getState().selectAll(project.lines.map(l => l.id))
}

export function syncSelectedAtPlayhead(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const id = selectedLineId()
  if (!id) {
    toast('Selecciona una linea para sincronizar')
    return
  }
  const line = ps.project.lines.find(l => l.id === id)
  if (!line) return
  const ms = captureMs()

  if (line.startMs !== null && !ui.resyncMode) {
    if (ps.project.opts.endOnSecondClick && ui.activeLineId === id) {
      ps.beginGesture()
      ps.setLineTimes(id, line.startMs, Math.max(ms, line.startMs + 40))
      ps.endGesture()
      toast('Fin de linea: ' + msToDisplay(ms), 'success')
      return
    }
    selectNext(1)
    return
  }

  ps.beginGesture()
  const idx = ps.project.lines.findIndex(l => l.id === id)
  const prev = ps.project.lines[idx - 1]
  if (prev && prev.startMs !== null && prev.endMs === null) {
    ps.setLineTimes(prev.id, prev.startMs, Math.max(prev.startMs + 40, ms - 1))
  }
  ps.setLineTimes(id, ms, null)
  ps.endGesture()
  ui.setActiveLine(id)
  if (ps.project.opts.autoAdvance) selectNext(1)
}

export function setStartAtPlayhead(): void {
  const ps = useProjectStore.getState()
  const id = selectedLineId()
  if (!id) {
    toast('Selecciona una linea')
    return
  }
  const line = ps.project.lines.find(l => l.id === id)
  if (!line) return
  const ms = audioEngine.getCurrentMs()
  ps.beginGesture()
  ps.setLineTimes(id, ms, line.endMs !== null && line.endMs > ms ? line.endMs : null)
  ps.endGesture()
  toast('Inicio: ' + msToDisplay(ms), 'success')
}

export function setEndAtPlayhead(): void {
  const ps = useProjectStore.getState()
  const id = selectedLineId()
  if (!id) {
    toast('Selecciona una linea')
    return
  }
  const line = ps.project.lines.find(l => l.id === id)
  if (!line || line.startMs === null) {
    toast('La linea no tiene inicio')
    return
  }
  const ms = Math.max(line.startMs + 80, audioEngine.getCurrentMs())
  ps.beginGesture()
  ps.setLineTimes(id, line.startMs, ms)
  ps.endGesture()
  toast('Fin: ' + msToDisplay(ms), 'success')
}

function undoToast(message: string): void {
  toast(message, 'success', {
    label: 'Deshacer',
    run: () => useProjectStore.getState().undo()
  })
}

export function clearLineSyncAt(lineId: string): void {
  useProjectStore.getState().clearSync([lineId])
  undoToast('Sincronización de línea borrada')
}

export function clearWordSyncAt(lineId: string, wordId: string): void {
  const ps = useProjectStore.getState()
  const line = ps.project.lines.find(l => l.id === lineId)
  const word = line?.words.find(w => w.id === wordId)
  if (!line || !word) return
  const hasSync =
    word.startMs != null ||
    word.endMs != null ||
    (word.letters?.some(l => l.ms != null || l.endMs != null) ?? false)
  if (!hasSync) {
    toast('La palabra no tiene sincronización')
    return
  }
  ps.clearWordSync(lineId, wordId)
  undoToast('Sincronización de palabra borrada')
}

export function clearLetterSyncAt(
  lineId: string,
  wordId: string,
  letterIndex: number
): void {
  const ps = useProjectStore.getState()
  const line = ps.project.lines.find(l => l.id === lineId)
  const word = line?.words.find(w => w.id === wordId)
  const letter = word?.letters?.[letterIndex]
  if (!line || !word || !letter || (letter.ms == null && letter.endMs == null)) {
    toast('La letra no tiene sincronización')
    return
  }
  ps.clearLetterSync(lineId, wordId, letterIndex)
  undoToast('Sincronización de letra borrada')
}

export function setLineColorAt(
  ids: string | string[],
  color: string | null,
  colorMode: ColorMode = 'auto'
): void {
  const ps = useProjectStore.getState()
  const list = Array.isArray(ids) ? ids : [ids]
  const lines = ps.project.lines.filter(
    l => list.includes(l.id) && l.text.trim()
  )
  if (!lines.length) return
  ps.setLineColor(list, color, colorMode)
  if (!color) {
    undoToast(
      colorMode === 'off'
        ? 'Texto excluido del color automático'
        : 'Color automático restaurado'
    )
    return
  }
  const name = tagColorName(color)
  undoToast(`Etiqueta ${name ?? 'de color'} aplicada`)
}

export function clearSelectedSync(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const sw = ui.selectedWord
  if (sw) {
    const line = ps.project.lines.find(l => l.id === sw.lineId)
    const word = line?.words.find(w => w.id === sw.wordId)
    if (line && word) {
      if (sw.letterIndex !== undefined) {
        clearLetterSyncAt(sw.lineId, sw.wordId, sw.letterIndex)
      } else {
        clearWordSyncAt(sw.lineId, sw.wordId)
      }
      return
    }
  }
  const ids = ui.selection.length
    ? ui.selection
    : ui.activeLineId
      ? [ui.activeLineId]
      : []
  if (!ids.length) {
    toast('Selecciona una linea')
    return
  }
  ps.clearSync(ids)
  undoToast('Sincronización borrada')
}

export function deleteSelected(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const ids = ui.selection.length
    ? ui.selection
    : ui.activeLineId
      ? [ui.activeLineId]
      : []
  if (!ids.length) return
  ps.deleteLines(ids)
  ui.clearSelection()
  ui.setActiveLine(null)
  toast(ids.length + ' linea(s) eliminada(s)', 'info', {
    label: 'Deshacer',
    run: () => useProjectStore.getState().undo()
  })
}

export function duplicateSelected(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const ids = ui.selection.length
    ? ui.selection
    : ui.activeLineId
      ? [ui.activeLineId]
      : []
  if (!ids.length) return
  const created = ps.duplicateLines(ids, durationMs())
  ui.selectAll(created)
  toast(created.length + ' linea(s) duplicada(s)')
}

export function copySelectedLines(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const ids = ui.selection.length
    ? ui.selection
    : ui.activeLineId
      ? [ui.activeLineId]
      : []
  if (!ids.length) {
    toast('Selecciona una línea para copiar')
    return
  }
  const set_ = new Set(ids)
  const lines = ps.project.lines.filter(l => set_.has(l.id))
  if (!lines.length) return
  ui.setLineClipboard(structuredClone(lines))
  toast(lines.length + ' línea(s) copiada(s)', 'success')
}

export function pasteLinesAt(atMs?: number): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  if (!ui.lineClipboard.length) {
    toast('No hay líneas copiadas')
    return
  }
  const ms = Math.round(atMs ?? audioEngine.getCurrentMs())
  const created = ps.pasteLines(
    ui.lineClipboard,
    ms,
    durationMs(),
    ps.project.opts.defaultDuration
  )
  if (!created.length) return
  ui.selectLine(created[0])
  ui.selectAll(created)
  ui.setActiveLine(created[0])
  toast(created.length + ' línea(s) pegada(s)', 'success')
}

export function splitAtPlayhead(): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const ms = audioEngine.getCurrentMs()
  const newId = ps.splitAt(ms)
  if (!newId) {
    toast('No hay linea bajo el playhead')
    return
  }
  ui.selectLine(newId)
  toast('Linea dividida en ' + msToDisplay(ms), 'success')
}

export function nudgeSelected(deltaMs: number): void {
  const ps = useProjectStore.getState()
  const ui = useUiStore.getState()
  const ids = ui.selection.length
    ? ui.selection
    : ui.activeLineId
      ? [ui.activeLineId]
      : []
  if (!ids.length) {
    toast('Selecciona una linea')
    return
  }
  ps.nudgeLines(ids, deltaMs, durationMs())
}

export function toggleSnap(): void {
  const ps = useProjectStore.getState()
  ps.setOpt('snap', !ps.project.opts.snap)
}

export function toggleFollow(): void {
  const ps = useProjectStore.getState()
  ps.setOpt('followPlayhead', !ps.project.opts.followPlayhead)
}

export function zoomBy(factor: number): void {
  window.dispatchEvent(new CustomEvent('lyricsync:zoom', { detail: factor }))
}

export function fitTimeline(): void {
  window.dispatchEvent(new Event('lyricsync:fit'))
}

export function toggleLoop(): void {
  const t = useTransportStore.getState()
  if (t.loopA === null || t.loopB === null) {
    toast('Marca primero los puntos A y B')
    return
  }
  const on = !t.loopOn
  t.setLoopOn(on)
  if (on && (t.currentMs < t.loopA || t.currentMs > t.loopB)) {
    seekTo(t.loopA)
  }
}

export function markLoopA(): void {
  const ms = Math.round(audioEngine.getCurrentMs())
  useTransportStore.getState().setLoopA(ms)
  toast('Loop A: ' + msToDisplay(ms))
}

export function markLoopB(): void {
  const t = useTransportStore.getState()
  const ms = Math.round(audioEngine.getCurrentMs())
  if (t.loopA !== null && ms <= t.loopA) {
    toast('B debe ser mayor que A', 'error')
    return
  }
  t.setLoopB(ms)
  toast('Loop B: ' + msToDisplay(ms))
}

export function transportPlayPause(): void {
  playPause()
}

export function transportStop(): void {
  stopPlayback()
}

export function transportSeekBy(delta: number): void {
  seekBy(delta)
}

export function openShortcuts(): void {
  useUiStore.getState().openDialog('shortcuts')
}

export function handleMenuCommand(command: string): void {
  switch (command) {
    case 'new':
      newProject()
      break
    case 'open-project':
      openProject()
      break
    case 'save':
      saveProject(false)
      break
    case 'save-as':
      saveProject(true)
      break
    case 'open-audio':
      openAudioDialog()
      break
    case 'undo':
      useProjectStore.getState().undo()
      break
    case 'redo':
      useProjectStore.getState().redo()
      break
    case 'split':
      splitAtPlayhead()
      break
    case 'sync-at-playhead':
      syncSelectedAtPlayhead()
      break
    case 'set-start':
      setStartAtPlayhead()
      break
    case 'set-end':
      setEndAtPlayhead()
      break
    case 'toggle-snap':
      toggleSnap()
      break
    case 'toggle-follow':
      toggleFollow()
      break
    case 'zoom-in':
      zoomBy(1.25)
      break
    case 'zoom-out':
      zoomBy(0.8)
      break
    case 'fit':
      fitTimeline()
      break
    case 'delete':
      deleteSelected()
      break
    case 'duplicate':
      duplicateSelected()
      break
    case 'copy':
      copySelectedLines()
      break
    case 'paste':
      pasteLinesAt()
      break
    case 'clear-sync':
      clearSelectedSync()
      break
    case 'select-all':
      selectAllLines()
      break
    case 'play':
      transportPlayPause()
      break
    case 'stop':
      transportStop()
      break
    case 'loop':
      toggleLoop()
      break
    case 'loop-a':
      markLoopA()
      break
    case 'loop-b':
      markLoopB()
      break
    case 'shortcuts':
      openShortcuts()
      break
    default:
      break
  }
}
