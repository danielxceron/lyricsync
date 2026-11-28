import { Music, Radio } from 'lucide-react'
import type { ReactElement } from 'react'
import { msToDisplay } from '../../../core/timestamps'
import { syncedCount } from '../../../core/karaoke'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { buildFrame, openPresenter } from '../lib/presenter'
import { KaraokeLine } from './KaraokeLine'

export function PreviewPanel(): ReactElement {
  const project = useProjectStore(s => s.project)
  const currentMs = useTransportStore(s => s.currentMs)
  const audioName = useTransportStore(s => s.audioName)
  const presenterOpen = useUiStore(s => s.presenterOpen)
  const frame = buildFrame(project, currentMs)
  const bg = project.opts.background
  const synced = syncedCount(project.lines)

  return (
    <section className="preview">
      <div className="panel-head">
        <Radio size={12} />
        Vista previa
        <span className="count">
          {synced}/{project.lines.length} sincronizadas
        </span>
        <span className="ratio-badge">16:9</span>
      </div>
      <div className="preview-body">
        <div
          className="stage-wrap"
          onDoubleClick={() => void openPresenter()}
          title="Doble clic para presentar"
        >
          <div
            className="stage"
            style={
              bg
                ? {
                    backgroundImage: `url("${bg}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }
                : undefined
            }
          >
            <div className="stage-badge">
              <span className="live" />
              {presenterOpen ? 'En vivo' : 'Preview'}
            </div>
            {frame.cur ? (
              <>
                <div className="stage-line">
                  <KaraokeLine
                    line={frame.cur}
                    ms={currentMs}
                    offset={frame.offset}
                    defaultDuration={project.opts.defaultDuration}
                    variant="accent"
                  />
                </div>
                <div className="stage-line next">
                  {frame.nxt ? frame.nxt.text : ''}
                </div>
              </>
            ) : (
              <div className="stage-empty">
                {project.lines.length
                  ? 'Esperando el inicio de la primera línea…'
                  : 'Importa una letra y carga un audio\npara ver la vista previa'}
              </div>
            )}
            <div
              className="stage-progress"
              style={{ width: `${Math.max(0, Math.min(100, frame.progress))}%` }}
            />
          </div>
        </div>
      </div>
      <div className="preview-meta">
        <span className="pm-audio">
          <Music size={10} />
          <b className="truncate">{audioName || 'Sin audio'}</b>
        </span>
        <span className="mono">{msToDisplay(currentMs)}</span>
        <span className="mono">
          {frame.idx >= 0 ? `Línea ${frame.idx + 1}` : '—'}
        </span>
      </div>
    </section>
  )
}
