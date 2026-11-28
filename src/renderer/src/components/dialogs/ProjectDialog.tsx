import {
  AlertTriangle,
  FileText,
  FolderOpen,
  Layers,
  Music,
  RotateCcw,
  Save,
  Wrench
} from 'lucide-react'
import type { ReactElement } from 'react'
import { countIssues, syncedCount } from '../../../../core/karaoke'
import { msToDisplay } from '../../../../core/timestamps'
import { useProjectStore } from '../../store/project'
import { useTransportStore } from '../../store/transport'
import { useUiStore } from '../../store/ui'
import { api } from '../../lib/api'
import { openAudioDialog } from '../../lib/audio-actions'
import { saveProject } from '../../lib/project-actions'
import { toast } from '../../lib/commands'
import { ModalShell } from './ModalShell'
import { Section } from '../ui/controls'

export function ProjectDialog(): ReactElement {
  const project = useProjectStore(s => s.project)
  const filePath = useProjectStore(s => s.filePath)
  const transportDuration = useTransportStore(s => s.durationMs)
  const store = useProjectStore.getState()

  const lines = project.lines
  const synced = syncedCount(lines)
  const issues = countIssues(lines)
  const words = lines.reduce((n, l) => n + l.words.length, 0)
  const letters = lines.reduce(
    (n, l) =>
      n + l.words.reduce((m, w) => m + (w.letters?.length || w.word.length), 0),
    0
  )
  const characters = lines.reduce((n, l) => n + l.text.length, 0)
  const duration = project.audio.durationMs || transportDuration
  const syncPct = lines.length ? Math.round((synced / lines.length) * 100) : 0

  const durations = lines
    .filter(l => l.startMs !== null)
    .map(l => (l.endMs ?? l.startMs! + project.opts.defaultDuration) - l.startMs!)
    .filter(d => d > 0)
  const avgDuration = durations.length
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : 0

  return (
    <ModalShell
      name="project"
      title="Propiedades del proyecto"
      subtitle="Datos generales, resumen de sincronización y mantenimiento."
      icon={<Layers size={16} color="var(--accent)" />}
      size="wide"
      className="project-dialog"
      footer={
        <>
          <button
            className="btn"
            onClick={() => useUiStore.getState().closeDialog('project')}
          >
            Cerrar
          </button>
          <button className="btn primary" onClick={() => void saveProject(false)}>
            <Save size={12} />
            Guardar
          </button>
        </>
      }
    >
      <Section title="General" icon={<FileText size={11} />}>
        <div className="field-row">
          <div className="field">
            <label>Título</label>
            <input
              value={project.meta.title}
              onChange={e => store.setMeta({ title: e.target.value })}
              placeholder="Título de la canción"
            />
          </div>
          <div className="field">
            <label>Artista</label>
            <input
              value={project.meta.artist}
              onChange={e => store.setMeta({ artist: e.target.value })}
              placeholder="Artista"
            />
          </div>
        </div>
        <div className="insp-card" style={{ marginTop: 4 }}>
          <div className="kv">
            <span className="k">Audio</span>
            <span className="v">{project.audio.name || 'Sin audio'}</span>
          </div>
          <div className="kv">
            <span className="k">Duración</span>
            <span className="v">{duration > 0 ? msToDisplay(duration) : '—'}</span>
          </div>
          <div className="kv">
            <span className="k">Archivo de proyecto</span>
            <span className="v" title={filePath ?? undefined}>
              {filePath ? filePath.split(/[\\/]/).pop() : 'Sin guardar'}
            </span>
          </div>
          <div className="kv">
            <span className="k">Formato</span>
            <span className="v">.lsproj · lyricsync-project v1</span>
          </div>
        </div>
        <div className="row gap-6" style={{ marginTop: 9, flexWrap: 'wrap' }}>
          <button className="btn small" onClick={() => void openAudioDialog()}>
            <Music size={11} />
            Cambiar audio…
          </button>
          <button className="btn small" onClick={() => void saveProject(true)}>
            <Save size={11} />
            Guardar como…
          </button>
          {filePath ? (
            <button
              className="btn small"
              onClick={() => void api.shell.showItem(filePath)}
            >
              <FolderOpen size={11} />
              Ver en el Explorador
            </button>
          ) : null}
        </div>
      </Section>

      <Section title="Resumen y estadísticas" icon={<Layers size={11} />}>
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-value">{lines.length}</span>
            <span className="stat-label">Líneas</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">
              {synced}/{lines.length}
            </span>
            <span className="stat-label">Sincronizadas ({syncPct}%)</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{words}</span>
            <span className="stat-label">Palabras</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{letters}</span>
            <span className="stat-label">Letras</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{characters}</span>
            <span className="stat-label">Caracteres</span>
          </div>
          <div className="stat-card">
            <span
              className="stat-value"
              style={{ color: issues ? 'var(--warn)' : 'var(--ok)' }}
            >
              {issues}
            </span>
            <span className="stat-label">Incidencias</span>
          </div>
        </div>
        <div className="insp-card" style={{ marginTop: 9 }}>
          <div className="kv">
            <span className="k">Duración media por línea</span>
            <span className="v">{avgDuration > 0 ? msToDisplay(avgDuration) : '—'}</span>
          </div>
          <div className="kv">
            <span className="k">Offset global</span>
            <span className="v">{project.opts.globalOffset} ms</span>
          </div>
          <div className="kv">
            <span className="k">Compensación de reacción</span>
            <span className="v">{project.opts.reactionOffset} ms</span>
          </div>
        </div>
      </Section>

      <Section title="Mantenimiento" icon={<Wrench size={11} />}>
        <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
          <button
            className="btn small"
            onClick={() => {
              store.setOpt('globalOffset', 0)
              store.setOpt('reactionOffset', 0)
              toast('Offsets restablecidos', 'success')
            }}
          >
            <RotateCcw size={11} />
            Resetear offsets
          </button>
          <button
            className="btn danger small"
            onClick={() => {
              if (!window.confirm('¿Borrar toda la sincronización del proyecto?')) return
              store.clearAllSync()
              toast('Sincronización borrada', 'success')
            }}
          >
            <AlertTriangle size={11} />
            Borrar toda la sincronización
          </button>
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          El borrado de sincronización no se puede deshacer. Guarda una copia antes si
          quieres conservar el trabajo.
        </div>
      </Section>
    </ModalShell>
  )
}
