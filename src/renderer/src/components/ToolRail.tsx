import {
  Headphones,
  Magnet,
  Maximize2,
  MonitorPlay,
  MousePointer2,
  Redo2,
  Scissors,
  Settings,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import type { ReactElement } from 'react'
import { useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import {
  fitTimeline,
  splitAtPlayhead,
  toggleSnap,
  zoomBy
} from '../lib/commands'
import { openPresenter } from '../lib/presenter'

export function ToolRail(): ReactElement {
  const snap = useProjectStore(s => s.project.opts.snap)
  const canUndo = useProjectStore(s => s.history.past.length > 0)
  const canRedo = useProjectStore(s => s.history.future.length > 0)
  const setTab = useUiStore(s => s.setTab)
  const openDialog = useUiStore(s => s.openDialog)

  return (
    <nav className="toolrail">
      <button className="rail-btn active" title="Seleccionar (V)">
        <MousePointer2 size={16} />
      </button>
      <button
        className="rail-btn"
        title="Dividir en el playhead (Ctrl+K)"
        onClick={splitAtPlayhead}
      >
        <Scissors size={16} />
      </button>
      <button
        className={`rail-btn ${snap ? 'active' : ''}`}
        title="Imán / snap (S)"
        onClick={toggleSnap}
      >
        <Magnet size={16} />
      </button>

      <div className="rail-sep" />

      <button
        className="rail-btn"
        title="Deshacer (Ctrl+Z)"
        disabled={!canUndo}
        onClick={() => useProjectStore.getState().undo()}
      >
        <Undo2 size={16} />
      </button>
      <button
        className="rail-btn"
        title="Rehacer (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={() => useProjectStore.getState().redo()}
      >
        <Redo2 size={16} />
      </button>

      <div className="rail-sep" />

      <button className="rail-btn" title="Acercar (+)" onClick={() => zoomBy(1.25)}>
        <ZoomIn size={16} />
      </button>
      <button className="rail-btn" title="Alejar (−)" onClick={() => zoomBy(0.8)}>
        <ZoomOut size={16} />
      </button>
      <button
        className="rail-btn"
        title="Ajustar a ventana (F)"
        onClick={fitTimeline}
      >
        <Maximize2 size={15} />
      </button>

      <div className="rail-sep" />

      <button
        className="rail-btn"
        title="Calibrar latencia"
        onClick={() => openDialog('calibration')}
      >
        <Headphones size={16} />
      </button>
      <button
        className="rail-btn"
        title="Opciones del proyecto"
        onClick={() => setTab('options')}
      >
        <Settings size={16} />
      </button>
      <button
        className="rail-btn"
        title="Abrir presentación (F5)"
        onClick={() => void openPresenter()}
      >
        <MonitorPlay size={16} />
      </button>
    </nav>
  )
}
