import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { parseImported } from '../../core/parsers'
import { isProject } from '../../shared/types'
import { useProjectStore } from './store/project'
import { useUiStore } from './store/ui'
import { api } from './lib/api'
import { loadAudioFromFile } from './lib/audio-actions'
import {
  applyImportedLines,
  confirmUnsaved,
  importPlainText,
  openDroppedProject,
  openProjectPath,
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
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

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
    const timer = setTimeout(() => {
      const state = useProjectStore.getState()
      if (
        state.project.lines.length === 0 &&
        !useUiStore.getState().recoveryProject &&
        !Object.values(useUiStore.getState().dialogs).some(Boolean)
      ) {
        useUiStore.getState().openDialog('welcome')
      }
    }, 700)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    return api.app.onRequestClose(() => {
      api.app.closeAck()
      void (async () => {
        const allow = await confirmUnsaved('cerrar la aplicación')
        api.app.confirmClose(allow)
      })()
    })
  }, [])

  useEffect(() => {
    const unsubscribe = api.app.onOpenFile(path => {
      void openProjectPath(path)
    })
    api.app.rendererReady()
    return unsubscribe
  }, [])

  useEffect(() => {
    const onDragEnter = (e: DragEvent): void => {
      e.preventDefault()
      if (!e.dataTransfer?.types?.includes('Files')) return
      dragDepth.current += 1
      setDragging(true)
    }

    const onDragOver = (e: DragEvent): void => {
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }

    const onDragLeave = (e: DragEvent): void => {
      e.preventDefault()
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }

    const onDrop = async (e: DragEvent): Promise<void> => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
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
        if (ext === 'lsproj') {
          await openDroppedProject(api.file.pathForFile(file) || null, text)
          return
        }
        if (ext === 'json') {
          let data: unknown
          try {
            data = JSON.parse(text)
          } catch {
            toast('Archivo invalido: .json', 'error')
            return
          }
          if (isProject(data)) {
            await openDroppedProject(api.file.pathForFile(file) || null, text)
            return
          }
          if (!(await confirmUnsaved('reemplazar la letra actual'))) return
          try {
            const lines = parseImported(
              'json',
              text,
              useProjectStore.getState().project.opts.defaultDuration
            )
            applyImportedLines(lines, '.json')
          } catch {
            toast('Archivo invalido: .json', 'error')
          }
          return
        }
        if (LYRICS_RE.test(name) && ext !== 'txt') {
          if (!(await confirmUnsaved('reemplazar la letra actual'))) return
          const lines = parseImported(
            ext,
            text,
            useProjectStore.getState().project.opts.defaultDuration
          )
          applyImportedLines(lines, '.' + ext)
          return
        }
        if (ext === 'txt') {
          await importPlainText(text)
          return
        }
        toast('Formato no soportado: .' + ext, 'error')
      } catch {
        toast('No se pudo leer el archivo', 'error')
      }
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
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
      {dragging ? (
        <div className="drop-overlay">
          <div className="drop-card">
            <div className="drop-title">Suelta el archivo</div>
            <div className="drop-sub">Audio, letra o proyecto .lsproj</div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
