import { Circle, MonitorPlay, Music2, Save } from 'lucide-react'
import type { ReactElement } from 'react'
import { countIssues, syncedCount } from '../../../core/karaoke'
import { msToShort } from '../../../core/timestamps'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'

export function StatusBar(): ReactElement {
  const project = useProjectStore(s => s.project)
  const dirty = useProjectStore(s => s.dirty)
  const filePath = useProjectStore(s => s.filePath)
  const durationMs = useTransportStore(s => s.durationMs)
  const audioName = useTransportStore(s => s.audioName)
  const selection = useUiStore(s => s.selection)
  const presenterOpen = useUiStore(s => s.presenterOpen)
  const lastAutosaveAt = useUiStore(s => s.lastAutosaveAt)
  const synced = syncedCount(project.lines)
  const issues = countIssues(project.lines)
  const autosaveTime = lastAutosaveAt
    ? new Date(lastAutosaveAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    : null

  return (
    <footer className="statusbar">
      <span className="sb-item">
        <Circle
          size={7}
          fill={dirty ? 'var(--warn)' : 'var(--ok)'}
          color={dirty ? 'var(--warn)' : 'var(--ok)'}
        />
        {dirty ? 'Cambios sin guardar' : filePath ? 'Guardado' : 'Proyecto nuevo'}
      </span>
      <span className="sep" />
      <span className="sb-item">
        <Music2 size={10} />
        <b className="truncate" style={{ maxWidth: 220 }}>
          {audioName || 'Sin audio'}
        </b>
        {durationMs > 0 ? <span className="mono">{msToShort(durationMs)}</span> : null}
      </span>
      {autosaveTime ? (
        <>
          <span className="sep" />
          <span className="sb-item" title="Copia de seguridad automática de esta sesión">
            <Save size={10} />
            Autoguardado <b className="mono">{autosaveTime}</b>
          </span>
        </>
      ) : null}
      <span className="sep" />
      <span className="sb-item">
        Sync <b>{synced}/{project.lines.length}</b>
      </span>
      <span className="sb-item">
        Incidencias{' '}
        <b className={issues ? 'warn' : 'ok'}>{issues}</b>
      </span>
      {selection.length > 0 ? (
        <span className="sb-item">
          Selección <b>{selection.length}</b>
        </span>
      ) : null}
      <span className="spacer" />
      {presenterOpen ? (
        <span className="sb-item">
          <MonitorPlay size={10} />
          Presentación activa
        </span>
      ) : null}
      <span className="sep" />
      <span className="sb-item">
        Zoom <b className="mono">{Math.round(project.view.pxPerSecond)} px/s</b>
      </span>
      <span className="sb-item">
        Snap <b className={project.opts.snap ? 'ok' : ''}>{project.opts.snap ? 'on' : 'off'}</b>
      </span>
      <span className="sep" />
      <span className="sb-item">LyricSync 11</span>
    </footer>
  )
}
