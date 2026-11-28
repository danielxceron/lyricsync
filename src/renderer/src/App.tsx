import { useEffect } from 'react'
import type { ReactElement } from 'react'
import { isProject } from '../../shared/types'
import { parseImported } from '../../core/parsers'
import { useProjectStore } from './store/project'
import { useUiStore } from './store/ui'
import { api } from './lib/api'
import { loadAudioFromFile } from './lib/audio-actions'
import {
  applyImportedLines,
  applyProject,
  importPlainText,
  refreshRecent
} from './lib/project-actions'
import { toast } from './lib/commands'
import { useAudio } from './hooks/useAudio'
import { useAutosave } from './hooks/useAutosave'
import { useShortcuts } from './hooks/useShortcuts'
import { usePresenterSync } from './hooks/usePresenterSync'
import { AppBar } from './components/AppBar'
import { Toolbar } from './components/Toolbar'
import { ToolRail } from './components/ToolRail'
import { PreviewPanel } from './components/PreviewPanel'
import { LyricsPanel } from './components/LyricsPanel'
import { Inspector } from './components/Inspector'
import { Timeline } from './components/timeline/Timeline'
import { StatusBar } from './components/StatusBar'
import { Toasts } from './components/Toasts'
import { Dialogs } from './components/Dialogs'

const AUDIO_RE = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|aiff|aif|webm)$/i
const LYRICS_RE = /\.(srt|lrc|vtt|txt)$/i

export function App(): ReactElement {
  const theme = useProjectStore(s => s.project.opts.theme)
  const title = useProjectStore(s => s.project.meta.title)
  const audioName = useProjectStore(s => s.project.audio.name)
  const dirty = useProjectStore(s => s.dirty)

  useAudio()
  useShortcuts()
  useAutosave()
  usePresenterSync()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const name = title || audioName || 'Sin título'
    api.app
      .setTitle(`${dirty ? '• ' : ''}${name} — LyricSync`)
      .catch(() => {})
  }, [title, audioName, dirty])

  useEffect(() => {
    void refreshRecent()
  }, [])

  useEffect(() => {
    if (localStorage.getItem('lyricsync:onboarded')) return
    const timer = setTimeout(() => {
      const state = useProjectStore.getState()
      if (state.project.lines.length === 0 && !useUiStore.getState().recoveryProject) {
        useUiStore.getState().openDialog('onboarding')
      }
      localStorage.setItem('lyricsync:onboarded', '1')
    }, 800)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onDragOver = (e: DragEvent): void => {
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }

    const onDrop = async (e: DragEvent): Promise<void> => {
      e.preventDefault()
      const file = e.dataTransfer?.files?.[0]
      if (!file) return
      const name = file.name
      if (AUDIO_RE.test(name)) {
        loadAudioFromFile(file)
        return
      }
      try {
        const text = await file.text()
        const ext = (name.split('.').pop() || '').toLowerCase()
        if (ext === 'lsproj' || ext === 'json') {
          let data: unknown = null
          try {
            data = JSON.parse(text)
          } catch {
            data = null
          }
          if (data && isProject(data)) {
            applyProject(data, api.file.pathForFile(file) || null)
            toast('Proyecto abierto', 'success')
            return
          }
        }
        if (LYRICS_RE.test(name) && ext !== 'txt') {
          const lines = parseImported(
            ext,
            text,
            useProjectStore.getState().project.opts.defaultDuration
          )
          applyImportedLines(lines, '.' + ext)
          return
        }
        if (ext === 'json') {
          const lines = parseImported(
            'json',
            text,
            useProjectStore.getState().project.opts.defaultDuration
          )
          applyImportedLines(lines, '.json')
          return
        }
        if (ext === 'txt') {
          importPlainText(text)
          return
        }
        toast('Formato no soportado: .' + ext, 'error')
      } catch {
        toast('No se pudo leer el archivo', 'error')
      }
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  return (
    <div className="app">
      <AppBar />
      <Toolbar />
      <div className="workspace">
        <ToolRail />
        <div className="center">
          <PreviewPanel />
          <LyricsPanel />
        </div>
        <Inspector />
      </div>
      <Timeline />
      <StatusBar />
      <Toasts />
      <Dialogs />
    </div>
  )
}
