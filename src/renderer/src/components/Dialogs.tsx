import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  Check,
  Clock,
  Headphones,
  Info,
  Keyboard,
  Music,
  RotateCcw,
  X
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
import { applyRecovery } from '../lib/project-actions'
import { toast } from '../lib/commands'

function Shell({
  name,
  title,
  subtitle,
  icon,
  wide,
  children,
  footer
}: {
  name: 'onboarding' | 'shortcuts' | 'about' | 'recovery' | 'calibration'
  title: string
  subtitle?: string
  icon?: ReactElement
  wide?: boolean
  children: ReactElement | ReactElement[]
  footer?: ReactElement
}): ReactElement {
  const open = useUiStore(s => s.dialogs[name])
  const close = (): void => useUiStore.getState().closeDialog(name)
  return (
    <Dialog.Root open={open} onOpenChange={v => (v ? null : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className={`dialog-content ${wide ? 'wide' : ''}`}
          aria-describedby={undefined}
        >
          <Dialog.Title className="dialog-title">
            {icon}
            {title}
          </Dialog.Title>
          {subtitle ? <div className="dialog-sub">{subtitle}</div> : null}
          <Dialog.Close className="dialog-close" aria-label="Cerrar">
            <X size={14} />
          </Dialog.Close>
          {children}
          {footer ? <div className="dialog-footer">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function OnboardingDialog(): ReactElement {
  return (
    <Shell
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
    </Shell>
  )
}

function ShortcutsDialog(): ReactElement {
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
    { label: 'Eliminar línea', keys: ['Shift', 'Supr'] },
    { label: 'Borrar sync', keys: ['Supr'] },
    { label: 'Seleccionar todo', keys: ['Ctrl', 'A'] },
    { group: 'Vista y archivo' },
    { label: 'Zoom', keys: ['+', '−'] },
    { label: 'Ajustar', keys: ['F'] },
    { label: 'Guardar', keys: ['Ctrl', 'S'] },
    { label: 'Abrir proyecto', keys: ['Ctrl', 'O'] },
    { label: 'Exportar SRT', keys: ['Ctrl', 'E'] },
    { label: 'Presentar', keys: ['F5'] },
    { label: 'Pantalla completa', keys: ['F11'] },
    { label: 'Ayuda', keys: ['?'] }
  ]

  return (
    <Shell
      name="shortcuts"
      title="Atajos de teclado"
      subtitle="Inspirados en editores de vídeo profesionales."
      icon={<Keyboard size={16} color="var(--accent)" />}
      wide
    >
      <div className="shortcut-grid">
        {rows.map((r, i) =>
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
      </div>
    </Shell>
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
    <Shell
      name="about"
      title="LyricSync"
      subtitle="Editor de sincronización de letras con línea de tiempo."
      icon={<Info size={16} color="var(--accent)" />}
    >
      <div className="insp-card">
        <div className="kv">
          <span className="k">Versión</span>
          <span className="v">{info?.version ?? '11.0.0'}</span>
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
    </Shell>
  )
}

function RecoveryDialog(): ReactElement {
  const project = useUiStore(s => s.recoveryProject)
  return (
    <Shell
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
    </Shell>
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
    <Shell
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
    </Shell>
  )
}

export function Dialogs(): ReactElement {
  return (
    <>
      <OnboardingDialog />
      <ShortcutsDialog />
      <AboutDialog />
      <RecoveryDialog />
      <CalibrationDialog />
    </>
  )
}

export { Check }
