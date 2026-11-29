import {
  AlertTriangle,
  Clock,
  FilePlus,
  FolderOpen,
  Headphones,
  Info,
  Keyboard,
  Music,
  RotateCcw,
  Search,
  Sparkles,
  Upload
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { AppInfo } from '../../../shared/types'
import { startCalibrationBeeps } from '../../../core/audio-engine'
import type { CalibrationSession } from '../../../core/audio-engine'
import { msToDisplay } from '../../../core/timestamps'
import { useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import { api } from '../lib/api'
import {
  applyRecovery,
  dismissMissingAudio,
  newProject,
  openProject,
  openRecentProject,
  openSampleProject,
  relinkAudio,
  removeProjectAudio
} from '../lib/project-actions'
import { toast } from '../lib/commands'
import { ModalShell } from './dialogs/ModalShell'
import { SettingsDialog } from './dialogs/SettingsDialog'
import { ExportDialog } from './dialogs/ExportDialog'
import { ProjectDialog } from './dialogs/ProjectDialog'
import { ImportLyricsDialog } from './dialogs/ImportLyricsDialog'

function OnboardingDialog(): ReactElement {
  return (
    <ModalShell
      name="onboarding"
      title="Bienvenido a LyricSync"
      subtitle="Un flujo rápido para sincronizar tu primera canción."
      icon={<Music size={16} color="var(--accent)" />}
      footer={
        <button
          className="btn primary"
          onClick={() => useUiStore.getState().closeDialog('onboarding')}
        >
          Empezar
        </button>
      }
    >
      <div className="onboard-steps">
        <div className="onboard-step">
          <span className="n">1</span>
          <div>
            <div>Carga el audio</div>
            <div className="desc">MP3, WAV, FLAC, OGG, M4A…</div>
          </div>
        </div>
        <div className="onboard-step">
          <span className="n">2</span>
          <div>
            <div>Importa la letra</div>
            <div className="desc">Pega el texto o abre SRT / LRC / VTT / JSON</div>
          </div>
        </div>
        <div className="onboard-step">
          <span className="n">3</span>
          <div>
            <div>Sincroniza</div>
            <div className="desc">
              Espacio reproduce, Enter marca. Cambia a modo palabra o letra para
              afinar.
            </div>
          </div>
        </div>
        <div className="onboard-step">
          <span className="n">4</span>
          <div>
            <div>Presenta y exporta</div>
            <div className="desc">F5 abre la presentación; exporta en 7 formatos.</div>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

function WelcomeDialog(): ReactElement {
  const recent = useUiStore(s => s.recent)
  const close = (): void => useUiStore.getState().closeDialog('welcome')
  const run = (fn: () => void | Promise<void>): void => {
    close()
    void fn()
  }

  return (
    <ModalShell
      name="welcome"
      title="LyricSync"
      subtitle="Sincroniza letras con audio y exporta karaoke por línea, palabra o letra."
      icon={<Music size={16} color="var(--accent)" />}
      size="wide"
      footer={
        <button className="btn" onClick={() => run(() => useUiStore.getState().openDialog('onboarding'))}>
          Ver guía rápida
        </button>
      }
    >
      <div className="welcome-actions">
        <button className="welcome-card" onClick={() => run(newProject)}>
          <FilePlus size={17} />
          <span className="t">Proyecto nuevo</span>
          <span className="d">Empieza con la letra y el audio</span>
        </button>
        <button className="welcome-card" onClick={() => run(openProject)}>
          <FolderOpen size={17} />
          <span className="t">Abrir proyecto</span>
          <span className="d">Archivos .lsproj</span>
        </button>
        <button className="welcome-card" onClick={() => run(openSampleProject)}>
          <Sparkles size={17} />
          <span className="t">Proyecto de ejemplo</span>
          <span className="d">Pruébalo sin preparar archivos</span>
        </button>
        <button className="welcome-card" onClick={() => run(() => useUiStore.getState().openDialog('importLyrics'))}>
          <Upload size={17} />
          <span className="t">Importar letra</span>
          <span className="d">SRT, LRC, VTT, JSON o texto</span>
        </button>
      </div>

      <div className="welcome-recent">
        <div className="insp-label">Proyectos recientes</div>
        {recent.length === 0 ? (
          <div className="hint">Todavía no has abierto ningún proyecto.</div>
        ) : (
          recent.slice(0, 6).map(entry => (
            <button
              key={entry.path}
              className="welcome-recent-row"
              title={entry.path}
              onClick={() => run(() => openRecentProject(entry))}
            >
              <span className="truncate">{entry.name.replace(/\.lsproj$/i, '')}</span>
              <span className="path truncate">{entry.path}</span>
            </button>
          ))
        )}
      </div>
    </ModalShell>
  )
}

function UnsavedDialog(): ReactElement {
  const request = useUiStore(s => s.unsavedRequest)
  const choose = (choice: 'save' | 'discard' | 'cancel'): void => {
    useUiStore.getState().resolveUnsaved(choice)
  }

  return (
    <ModalShell
      name="unsaved"
      title="Cambios sin guardar"
      subtitle={`Tienes cambios sin guardar. ¿Qué quieres hacer antes de ${request?.action ?? 'continuar'}?`}
      icon={<AlertTriangle size={16} color="var(--warn)" />}
      onClose={() => choose('cancel')}
      footer={
        <>
          <button className="btn" onClick={() => choose('cancel')}>
            Cancelar
          </button>
          <button className="btn danger" onClick={() => choose('discard')}>
            Descartar
          </button>
          <button className="btn primary" onClick={() => choose('save')}>
            Guardar
          </button>
        </>
      }
    >
      <div className="hint">
        Si descartas, el autoguardado de esta sesión también se eliminará.
      </div>
    </ModalShell>
  )
}

function AudioMissingDialog(): ReactElement {
  const missing = useUiStore(s => s.missingAudio)

  return (
    <ModalShell
      name="audioMissing"
      title="Audio no encontrado"
      subtitle="El proyecto apunta a un audio que ya no está en esa ruta."
      icon={<AlertTriangle size={16} color="var(--warn)" />}
      onClose={dismissMissingAudio}
      footer={
        <>
          <button className="btn" onClick={dismissMissingAudio}>
            Mantener ruta
          </button>
          <button className="btn danger" onClick={removeProjectAudio}>
            Quitar audio
          </button>
          <button className="btn primary" onClick={() => void relinkAudio()}>
            <FolderOpen size={12} />
            Buscar audio…
          </button>
        </>
      }
    >
      <div className="insp-card">
        <div className="kv">
          <span className="k">Archivo</span>
          <span className="v truncate" title={missing?.path}>
            {missing?.name || '—'}
          </span>
        </div>
        <div className="kv">
          <span className="k">Ruta</span>
          <span className="v truncate" title={missing?.path}>
            {missing?.path || '—'}
          </span>
        </div>
      </div>
      <div className="hint" style={{ marginTop: 9 }}>
        Busca el audio en su nueva ubicación para conservar la sincronización. La
        ruta se actualizará en el proyecto.
      </div>
    </ModalShell>
  )
}

function ShortcutsDialog(): ReactElement {
  const [query, setQuery] = useState('')
  const rows: { group?: string; label?: string; keys?: string[] }[] = [
    { group: 'Reproducción' },
    { label: 'Reproducir / pausar', keys: ['Espacio'] },
    { label: 'Detener', keys: ['K'] },
    { label: 'Retroceder 5 s', keys: ['J'] },
    { label: 'Reproducir', keys: ['L'] },
    { label: '±1 s', keys: ['←', '→'] },
    { label: '±10 s', keys: ['Shift', '←/→'] },
    { label: '±100 ms', keys: ['Alt', '←/→'] },
    { label: 'Loop A / B', keys: ['[', ']'] },
    { label: 'Activar loop', keys: ['Ctrl', 'L'] },
    { label: 'Silenciar audio', keys: ['M'] },
    { group: 'Sincronización' },
    { label: 'Marcar línea', keys: ['Enter'] },
    { label: 'Fijar inicio', keys: ['I'] },
    { label: 'Fijar fin', keys: ['O'] },
    { label: 'Ajustar ±10 ms', keys: [',', '.'] },
    { label: 'Imán', keys: ['S'] },
    { label: 'Ripple', keys: ['R'] },
    { label: 'Línea anterior / siguiente', keys: ['↑', '↓'] },
    { group: 'Edición' },
    { label: 'Deshacer / rehacer', keys: ['Ctrl', 'Z'] },
    { label: 'Dividir', keys: ['Ctrl', 'K'] },
    { label: 'Duplicar', keys: ['Ctrl', 'D'] },
    { label: 'Copiar línea', keys: ['Ctrl', 'C'] },
    { label: 'Pegar en el playhead', keys: ['Ctrl', 'V'] },
    { label: 'Eliminar línea', keys: ['Shift', 'Supr'] },
    { label: 'Borrar sync (letra, palabra o línea)', keys: ['Supr'] },
    { label: 'Seleccionar todo', keys: ['Ctrl', 'A'] },
    { group: 'Vista y archivo' },
    { label: 'Zoom', keys: ['+', '−'] },
    { label: 'Ajustar', keys: ['F'] },
    { label: 'Guardar', keys: ['Ctrl', 'S'] },
    { label: 'Abrir proyecto', keys: ['Ctrl', 'O'] },
    { label: 'Exportar…', keys: ['Ctrl', 'E'] },
    { label: 'Ajustes', keys: ['Ctrl', ','] },
    { label: 'Presentar', keys: ['F5'] },
    { label: 'Pantalla completa', keys: ['F11'] },
    { label: 'Ayuda', keys: ['?'] }
  ]

  const q = query.trim().toLowerCase()
  const filtered = q
    ? rows.filter(
        r =>
          !r.group &&
          ((r.label || '').toLowerCase().includes(q) ||
            (r.keys || []).join(' ').toLowerCase().includes(q))
      )
    : rows

  return (
    <ModalShell
      name="shortcuts"
      title="Atajos de teclado"
      subtitle="Inspirados en editores de vídeo profesionales."
      icon={<Keyboard size={16} color="var(--accent)" />}
      size="wide"
    >
      <div className="shortcut-search">
        <Search size={13} />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar por acción o tecla…"
          aria-label="Buscar atajos"
          autoFocus
        />
      </div>
      <div className="shortcut-grid">
        {filtered.map((r, i) =>
          r.group ? (
            <div key={i} className="shortcut-group-title">
              {r.group}
            </div>
          ) : (
            <div key={i} className="shortcut-row">
              <span>{r.label}</span>
              <span className="keys">
                {(r.keys || []).map((k, j) => (
                  <kbd key={j}>{k}</kbd>
                ))}
              </span>
            </div>
          )
        )}
        {filtered.length === 0 ? (
          <div className="hint" style={{ gridColumn: '1 / -1' }}>
            No hay atajos que coincidan con «{query}».
          </div>
        ) : null}
      </div>
    </ModalShell>
  )
}

function AboutDialog(): ReactElement {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    api.app
      .info()
      .then(setInfo)
      .catch(() => setInfo(null))
  }, [])
  return (
    <ModalShell
      name="about"
      title="LyricSync"
      subtitle="Editor de sincronización de letras con línea de tiempo."
      icon={<Info size={16} color="var(--accent)" />}
    >
      <div className="insp-card">
        <div className="kv">
          <span className="k">Versión</span>
          <span className="v">{info?.version ?? '11.1.0'}</span>
        </div>
        <div className="kv">
          <span className="k">Electron</span>
          <span className="v">{info?.electron ?? '—'}</span>
        </div>
        <div className="kv">
          <span className="k">Plataforma</span>
          <span className="v">{info?.platform ?? '—'}</span>
        </div>
        <div className="kv">
          <span className="k">Formato de proyecto</span>
          <span className="v">.lsproj</span>
        </div>
        <div className="kv">
          <span className="k">Plugin JSON</span>
          <span className="v">lyricsync-json v1</span>
        </div>
      </div>
      <div className="hint" style={{ marginTop: 9 }}>
        Los proyectos se guardan en JSON legible. La exportación mantiene el
        contrato del plugin para karaoke y reproductores.
      </div>
    </ModalShell>
  )
}

function RecoveryDialog(): ReactElement {
  const project = useUiStore(s => s.recoveryProject)
  return (
    <ModalShell
      name="recovery"
      title="Sesión sin guardar"
      subtitle="Encontramos trabajo de una sesión anterior que no se guardó. ¿Quieres recuperarlo?"
      icon={<AlertTriangle size={16} color="var(--warn)" />}
      footer={
        <>
          <button
            className="btn"
            onClick={() => {
              api.autosave.clear().catch(() => {})
              useUiStore.getState().setRecoveryProject(null)
              useUiStore.getState().closeDialog('recovery')
            }}
          >
            Descartar
          </button>
          <button
            className="btn primary"
            disabled={!project}
            onClick={() => project && applyRecovery(project)}
          >
            <RotateCcw size={12} />
            Recuperar sesión
          </button>
        </>
      }
    >
      <div className="insp-card">
        <div className="kv">
          <span className="k">Título</span>
          <span className="v">{project?.meta.title || 'Sin título'}</span>
        </div>
        <div className="kv">
          <span className="k">Líneas</span>
          <span className="v">{project?.lines.length ?? 0}</span>
        </div>
        <div className="kv">
          <span className="k">Audio</span>
          <span className="v">{project?.audio.name || '—'}</span>
        </div>
        <div className="kv">
          <span className="k">Última edición</span>
          <span className="v">
            {project?.meta.updatedAt
              ? new Date(project.meta.updatedAt).toLocaleString()
              : '—'}
          </span>
        </div>
      </div>
    </ModalShell>
  )
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function CalibrationDialog(): ReactElement {
  const open = useUiStore(s => s.dialogs.calibration)
  const [running, setRunning] = useState(false)
  const [taps, setTaps] = useState<number[]>([])
  const [result, setResult] = useState<number | null>(null)
  const [pulse, setPulse] = useState(false)
  const sessionRef = useRef<CalibrationSession | null>(null)
  const beatsRef = useRef<number[]>([])
  const tapsRef = useRef<number[]>([])
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pulseRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runningRef = useRef(false)

  const finish = (all: number[]): void => {
    runningRef.current = false
    setRunning(false)
    useUiStore.getState().setCalibrating(false)
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    sessionRef.current?.close()
    sessionRef.current = null
    const usable = all.filter(d => Math.abs(d) <= 420)
    if (!usable.length) {
      toast('No se registraron pulsaciones', 'error')
      return
    }
    const value = Math.max(0, Math.min(400, Math.round(median(usable))))
    useProjectStore.getState().setOpt('reactionOffset', value)
    setResult(value)
    toast('Latencia calibrada: ' + value + ' ms', 'success')
  }

  const tap = (): void => {
    if (!runningRef.current) return
    const now = performance.now()
    const beats = beatsRef.current
    let best = beats[0]
    let dist = Infinity
    for (const b of beats) {
      const d = Math.abs(now - b)
      if (d < dist) {
        dist = d
        best = b
      }
    }
    if (!Number.isFinite(best)) return
    const delta = now - best
    const next = [...tapsRef.current, delta]
    tapsRef.current = next
    setTaps(next)
    setPulse(true)
    if (pulseRef.current) clearTimeout(pulseRef.current)
    pulseRef.current = setTimeout(() => setPulse(false), 90)
    if (next.length >= beats.length) finish(next)
  }

  const start = async (): Promise<void> => {
    sessionRef.current?.close()
    tapsRef.current = []
    setTaps([])
    setResult(null)
    const session = await startCalibrationBeeps({ bpm: 96, count: 8 })
    sessionRef.current = session
    beatsRef.current = session.beats.map(b => b.wall)
    runningRef.current = true
    setRunning(true)
    useUiStore.getState().setCalibrating(true)
    timeoutRef.current = setTimeout(
      () => finish(tapsRef.current),
      session.totalMs
    )
  }

  const stop = (): void => {
    runningRef.current = false
    setRunning(false)
    useUiStore.getState().setCalibrating(false)
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    sessionRef.current?.close()
    sessionRef.current = null
  }

  useEffect(() => {
    if (!open) {
      stop()
      setTaps([])
      setResult(null)
      return
    }
    const onKey = (e: KeyboardEvent): void => {
      if (!runningRef.current) return
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        tap()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  useEffect(() => {
    return () => {
      stop()
      if (pulseRef.current) clearTimeout(pulseRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <ModalShell
      name="calibration"
      title="Calibrar latencia"
      subtitle="Pulsa Espacio (o toca el círculo) justo con cada beep. Usaremos la mediana de tus pulsaciones."
      icon={<Headphones size={16} color="var(--accent)" />}
      footer={
        <>
          <button className="btn" onClick={stop} disabled={!running}>
            Detener
          </button>
          <button className="btn primary" onClick={() => void start()}>
            <Clock size={12} />
            {running ? 'Reiniciar' : 'Empezar'}
          </button>
        </>
      }
    >
      <div className="calib-stage">
        <button
          className={`calib-ring ${pulse ? 'hit' : ''}`}
          onClick={tap}
          style={{ cursor: running ? 'pointer' : 'default' }}
        >
          {result !== null ? result : running ? taps.length : '—'}
        </button>
        <div className="calib-taps">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className={i < taps.length ? 'hit' : ''} />
          ))}
        </div>
        <div className="hint" style={{ marginTop: 0 }}>
          {result !== null
            ? `Offset aplicado: ${result} ms (${msToDisplay(result)}).`
            : running
              ? `Escucha y pulsa: ${taps.length}/8`
              : 'Pulsa Empezar para escuchar 8 beeps de referencia.'}
        </div>
      </div>
      <div className="hint">
        Se aplicará a la captura de tiempos (Enter) y a la sincronización de
        palabras y letras.
      </div>
    </ModalShell>
  )
}

export function Dialogs(): ReactElement {
  return (
    <>
      <WelcomeDialog />
      <OnboardingDialog />
      <UnsavedDialog />
      <AudioMissingDialog />
      <ShortcutsDialog />
      <AboutDialog />
      <RecoveryDialog />
      <CalibrationDialog />
      <SettingsDialog />
      <ExportDialog />
      <ProjectDialog />
      <ImportLyricsDialog />
    </>
  )
}
