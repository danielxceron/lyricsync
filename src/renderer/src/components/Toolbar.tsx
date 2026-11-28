import {
  Clock,
  Languages,
  ListMusic,
  Magnet,
  MonitorPlay,
  MoveHorizontal,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  Square,
  Type
} from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import type { Mode } from '../../../shared/types'
import { msToDisplay, msToShort } from '../../../core/timestamps'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { setRate, seekBy } from '../lib/audio-actions'
import {
  markLoopA,
  markLoopB,
  syncSelectedAtPlayhead,
  toggleFollow,
  toggleLoop,
  toggleSnap,
  transportPlayPause,
  transportStop
} from '../lib/commands'
import { openPresenter } from '../lib/presenter'

const MODES: { id: Mode; label: string; icon: ReactNode }[] = [
  { id: 'line', label: 'Línea', icon: <Type size={13} /> },
  { id: 'word', label: 'Palabra', icon: <ListMusic size={13} /> },
  { id: 'letter', label: 'Letra', icon: <Languages size={13} /> }
]

export function Toolbar(): ReactElement {
  const playing = useTransportStore(s => s.playing)
  const currentMs = useTransportStore(s => s.currentMs)
  const durationMs = useTransportStore(s => s.durationMs)
  const rate = useTransportStore(s => s.rate)
  const loopA = useTransportStore(s => s.loopA)
  const loopB = useTransportStore(s => s.loopB)
  const loopOn = useTransportStore(s => s.loopOn)
  const opts = useProjectStore(s => s.project.opts)
  const mode = useUiStore(s => s.mode)
  const resync = useUiStore(s => s.resyncMode)
  const ripple = useUiStore(s => s.ripple)
  const setMode = useUiStore(s => s.setMode)
  const setResync = useUiStore(s => s.setResyncMode)
  const setRipple = useUiStore(s => s.setRipple)

  return (
    <div className="toolbar">
      <div className="transport">
        <button
          className="transport-btn"
          title="Retroceder 5 s (J)"
          onClick={() => seekBy(-5000)}
        >
          <SkipBack size={15} />
        </button>
        <button
          className="transport-btn play"
          title="Reproducir / pausar (Espacio)"
          onClick={transportPlayPause}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          className="transport-btn"
          title="Detener"
          onClick={transportStop}
        >
          <Square size={13} />
        </button>
        <button
          className={`transport-btn ${loopOn ? 'active' : ''}`}
          title="Loop A–B (L)"
          onClick={toggleLoop}
        >
          <Repeat size={15} />
        </button>
      </div>

      <div className="timecode" title="Posición actual / duración">
        <span className="tc-main">{msToDisplay(currentMs)}</span>
        <span className="tc-sub">
          {durationMs > 0 ? msToDisplay(durationMs) : '--:--:--.---'}
          {loopA !== null && loopB !== null ? (
            <>
              {'  '}· A {msToShort(loopA)} · B {msToShort(loopB)}
            </>
          ) : null}
        </span>
      </div>

      <div className="tb-group">
        <button className="btn small" title="Marcar inicio de loop ([)" onClick={markLoopA}>
          A
        </button>
        <button className="btn small" title="Marcar fin de loop (])" onClick={markLoopB}>
          B
        </button>
      </div>

      <select
        className="rate-select"
        value={rate}
        title="Velocidad de reproducción"
        onChange={e => setRate(Number(e.target.value))}
      >
        <option value={0.5}>0.5×</option>
        <option value={0.75}>0.75×</option>
        <option value={1}>1×</option>
        <option value={1.25}>1.25×</option>
        <option value={1.5}>1.5×</option>
      </select>

      <div className="sep" />

      <div className="seg">
        <span className="lbl">Sync</span>
        {MODES.map(m => (
          <button
            key={m.id}
            className={mode === m.id ? 'active accent' : ''}
            onClick={() => setMode(m.id)}
            title={`Modo ${m.label}`}
          >
            {m.icon}
            {m.label}
          </button>
        ))}
        <button
          className={resync ? 'active' : ''}
          onClick={() => setResync(!resync)}
          title="Re-sincronizar líneas ya marcadas"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <button className="btn primary" onClick={syncSelectedAtPlayhead}>
        <Clock size={13} />
        Marcar
        <kbd style={{ marginLeft: 3 }}>Enter</kbd>
      </button>

      <div className="spacer" />

      <div className="tb-group">
        <button
          className={`tl-toggle ${opts.snap ? 'on' : ''}`}
          onClick={toggleSnap}
          title="Imán / snap (S)"
        >
          <Magnet size={13} />
          Snap
        </button>
        <button
          className={`tl-toggle ${opts.followPlayhead ? 'on' : ''}`}
          onClick={toggleFollow}
          title="Seguir al playhead"
        >
          Seguir
        </button>
        <button
          className={`tl-toggle ${ripple ? 'on' : ''}`}
          onClick={() => setRipple(!ripple)}
          title="Ripple: al mover una línea, desplaza las siguientes"
        >
          <MoveHorizontal size={13} />
          Ripple
        </button>
        <button
          className="tl-toggle"
          onClick={() => void openPresenter()}
          title="Abrir presentación (F5)"
        >
          <MonitorPlay size={13} />
          Presentar
        </button>
      </div>
    </div>
  )
}
