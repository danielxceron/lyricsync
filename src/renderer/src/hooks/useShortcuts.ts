import { useEffect } from 'react'
import { audioEngine } from '../../../core/audio-engine'
import { api } from '../lib/api'
import { openAudioDialog, toggleAudioMute } from '../lib/audio-actions'
import { closePresenter, openPresenter, togglePresenterFullscreen } from '../lib/presenter'
import {
  clearSelectedSync,
  copySelectedLines,
  deleteSelected,
  duplicateSelected,
  fitTimeline,
  markLoopA,
  markLoopB,
  nudgeSelected,
  openShortcuts,
  pasteLinesAt,
  selectAllLines,
  selectNext,
  setEndAtPlayhead,
  setStartAtPlayhead,
  splitAtPlayhead,
  syncSelectedAtPlayhead,
  toast,
  toggleLoop,
  toggleSnap,
  zoomBy
} from '../lib/commands'
import { newProject, openProject, saveProject } from '../lib/project-actions'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'

export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const ui = useUiStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      // Atajos globales: funcionan aunque el foco este en un campo de texto
      // o haya un modal abierto.
      if (e.key === 'F12' || (mod && e.shiftKey && key === 'i')) {
        e.preventDefault()
        api.app.toggleDevTools()
        return
      }

      if (e.key === 'F5') {
        e.preventDefault()
        if (ui.presenterOpen) closePresenter()
        else void openPresenter()
        return
      }

      if (e.key === 'F11') {
        e.preventDefault()
        void togglePresenterFullscreen()
        return
      }

      if (mod && key === ',') {
        e.preventDefault()
        ui.openSettings()
        return
      }

      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return

      if (ui.calibrating) return
      if (Object.values(ui.dialogs).some(Boolean)) return

      if (mod && key === 's') {
        e.preventDefault()
        saveProject(e.shiftKey)
        return
      }
      if (mod && key === 'o') {
        e.preventDefault()
        if (e.shiftKey) openAudioDialog()
        else openProject()
        return
      }
      if (mod && key === 'n') {
        e.preventDefault()
        newProject()
        return
      }
      if (mod && key === 'e') {
        e.preventDefault()
        useUiStore.getState().openDialog('export')
        return
      }
      if (mod && key === 'a') {
        e.preventDefault()
        selectAllLines()
        return
      }
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) useProjectStore.getState().redo()
        else useProjectStore.getState().undo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        useProjectStore.getState().redo()
        return
      }
      if (mod && key === 'k') {
        e.preventDefault()
        splitAtPlayhead()
        return
      }
      if (mod && key === 'd') {
        e.preventDefault()
        duplicateSelected()
        return
      }
      if (mod && key === 'c') {
        e.preventDefault()
        copySelectedLines()
        return
      }
      if (mod && key === 'v') {
        e.preventDefault()
        pasteLinesAt()
        return
      }
      if (mod && key === 'l') {
        e.preventDefault()
        toggleLoop()
        return
      }
      if (mod) return

      if (e.code === 'Space') {
        if (tag === 'button' || tag === 'a') return
        e.preventDefault()
        if (!audioEngine.hasAudio()) {
          toast('Carga un archivo de audio primero')
          return
        }
        audioEngine.toggle()
        return
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const step = e.shiftKey ? 10000 : e.altKey ? 100 : 1000
        audioEngine.nudge(-step)
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        const step = e.shiftKey ? 10000 : e.altKey ? 100 : 1000
        audioEngine.nudge(step)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        selectNext(-1)
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        selectNext(1)
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        audioEngine.seekToMs(0)
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        audioEngine.seekToMs(useTransportStore.getState().durationMs)
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        syncSelectedAtPlayhead()
        return
      }
      if (key === 'i') {
        e.preventDefault()
        setStartAtPlayhead()
        return
      }
      if (key === 'o') {
        e.preventDefault()
        setEndAtPlayhead()
        return
      }
      if (key === 'j') {
        e.preventDefault()
        audioEngine.nudge(-5000)
        return
      }
      if (key === 'k') {
        e.preventDefault()
        audioEngine.pause()
        return
      }
      if (key === 'l') {
        e.preventDefault()
        if (audioEngine.hasAudio()) audioEngine.play()
        return
      }
      if (key === '[') {
        e.preventDefault()
        markLoopA()
        return
      }
      if (key === ']') {
        e.preventDefault()
        markLoopB()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        if (e.shiftKey) deleteSelected()
        else clearSelectedSync()
        return
      }
      if (e.key === ',' || e.key === '.') {
        e.preventDefault()
        nudgeSelected(e.key === ',' ? -10 : 10)
        return
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        zoomBy(1.25)
        return
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        zoomBy(0.8)
        return
      }
      if (key === 'f') {
        e.preventDefault()
        fitTimeline()
        return
      }
      if (key === 's' && !mod) {
        e.preventDefault()
        toggleSnap()
        return
      }
      if (key === 'r' && !mod) {
        e.preventDefault()
        const ui = useUiStore.getState()
        const next = !ui.ripple
        ui.setRipple(next)
        toast(next ? 'Ripple activado' : 'Ripple desactivado')
        return
      }
      if (key === 'm' && !mod) {
        e.preventDefault()
        toggleAudioMute()
        return
      }
      if (e.key === '?') {
        e.preventDefault()
        openShortcuts()
        return
      }
      if (e.key === 'Escape') {
        useUiStore.getState().clearSelection()
        return
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
