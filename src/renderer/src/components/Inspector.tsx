import {
  Ban,
  FileText,
  FolderOpen,
  Layers,
  RotateCcw,
  Scissors,
  Settings,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import type { Line } from '../../../shared/types'
import { countIssues, syncedCount } from '../../../core/karaoke'
import { TAG_COLORS, collectRepeatedTexts, normalizeTagColor, resolveLineTag } from '../../../core/colors'
import { msToDisplay } from '../../../core/timestamps'
import { audioEngine } from '../../../core/audio-engine'
import { useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import {
  clearLineSyncAt,
  deleteSelected,
  duplicateSelected,
  setEndAtPlayhead,
  setLineColorAt,
  setStartAtPlayhead,
  splitAtPlayhead
} from '../lib/commands'
import { Section } from './ui/controls'

function TimeField({
  label,
  value,
  onCommit
}: {
  label: string
  value: number | null
  onCommit: (v: number | null) => void
}): ReactElement {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        className="mono"
        type="number"
        step={10}
        value={value === null ? '' : Math.round(value)}
        placeholder="—"
        onChange={e => {
          const raw = e.target.value
          if (raw === '') return onCommit(null)
          const n = Number(raw)
          if (Number.isFinite(n)) onCommit(Math.max(0, Math.round(n)))
        }}
      />
    </div>
  )
}

function LineTextEditor({ line }: { line: Line }): ReactElement {
  const [text, setText] = useState(line.text)
  useEffect(() => setText(line.text), [line.id, line.text])
  return (
    <textarea
      rows={3}
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={() => {
        const clean = text.replace(/\s+/g, ' ').trim()
        if (clean !== line.text) {
          useProjectStore.getState().setLineText(line.id, clean)
        }
      }}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          ;(e.target as HTMLTextAreaElement).blur()
        }
      }}
    />
  )
}

function ProjectSummary(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()
  const synced = syncedCount(project.lines)
  const issues = countIssues(project.lines)

  return (
    <>
      <Section title="Proyecto" icon={<Layers size={11} />}>
        <div className="insp-card">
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
        <div className="row gap-6" style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <button
            className="btn small"
            onClick={() => useUiStore.getState().openDialog('project')}
          >
            <FolderOpen size={11} />
            Propiedades…
          </button>
          <button
            className="btn small"
            onClick={() => useUiStore.getState().openDialog('importLyrics')}
          >
            <Upload size={11} />
            Importar letra…
          </button>
          <button
            className="btn small"
            onClick={() => useUiStore.getState().openSettings()}
          >
            <Settings size={11} />
            Ajustes…
          </button>
        </div>
      </Section>

      <Section title="Resumen" icon={<FileText size={11} />}>
        <div className="insp-card">
          <div className="kv">
            <span className="k">Líneas</span>
            <span className="v">{project.lines.length}</span>
          </div>
          <div className="kv">
            <span className="k">Sincronizadas</span>
            <span className="v">
              {synced}/{project.lines.length}
            </span>
          </div>
          <div className="kv">
            <span className="k">Palabras</span>
            <span className="v">
              {project.lines.reduce((n, l) => n + l.words.length, 0)}
            </span>
          </div>
          <div className="kv">
            <span className="k">Incidencias</span>
            <span
              className="v"
              style={{ color: issues ? 'var(--warn)' : undefined }}
            >
              {issues}
            </span>
          </div>
        </div>
        <div className="hint" style={{ marginTop: 7 }}>
          Selecciona una línea en la letra o en la línea de tiempo para editar sus
          tiempos.
        </div>
      </Section>
    </>
  )
}

function LineInspector({ line }: { line: Line }): ReactElement {
  const selection = useUiStore(s => s.selection)
  const lines = useProjectStore(s => s.project.lines)
  const autoColorTags = useProjectStore(s => s.project.opts.autoColorTags)
  const store = useProjectStore.getState()
  const colorTargets = selection.length ? selection : [line.id]
  const manual = normalizeTagColor(line.color)
  const isOff = !manual && line.colorMode === 'off'
  const repeated = useMemo(() => collectRepeatedTexts(lines), [lines])
  const effective = resolveLineTag(line, repeated, autoColorTags)
  const stateLabel = manual
    ? 'Color manual'
    : isOff
      ? 'Sin color'
      : !autoColorTags
        ? 'Automático desactivado'
        : effective
          ? 'Color automático'
          : 'Sin etiqueta (texto único)'

  return (
    <>
      <Section
        title="Texto"
        icon={<FileText size={11} />}
        action={
          <span className="count mono" style={{ fontSize: 9, color: 'var(--text-mute)' }}>
            {line.words.length} palabras
          </span>
        }
      >
        <LineTextEditor line={line} />
      </Section>

      <Section title="Etiqueta" icon={<Tag size={11} />}>
        <div className="tag-picker">
          {TAG_COLORS.map(c => (
            <button
              key={c.id}
              className={`tag-swatch-btn ${
                manual === c.value.toLowerCase() ? 'active' : ''
              }`}
              style={{ background: c.value }}
              title={c.name}
              disabled={!line.text.trim()}
              onClick={() => setLineColorAt(colorTargets, c.value)}
            />
          ))}
        </div>
        <div className="tag-mode-row">
          <button
            className={`tag-mode-btn ${!manual && !isOff ? 'active' : ''}`}
            title="Color automático según el texto"
            disabled={!line.text.trim()}
            onClick={() => setLineColorAt(colorTargets, null, 'auto')}
          >
            <RotateCcw size={11} />
            Automático
          </button>
          <button
            className={`tag-mode-btn ${isOff ? 'active' : ''}`}
            title="No colorear este texto"
            disabled={!line.text.trim()}
            onClick={() => setLineColorAt(colorTargets, null, 'off')}
          >
            <Ban size={11} />
            Sin color
          </button>
        </div>
        <div className="tag-state">
          <span
            className="tag-state-dot"
            style={effective ? { background: effective } : undefined}
          />
          {stateLabel}
        </div>
        <div className="hint" style={{ marginTop: 6 }}>
          Se aplica a todas las líneas con el mismo texto.
        </div>
      </Section>

      <Section title="Tiempos" icon={<SlidersHorizontal size={11} />}>
        <div className="field-row">
          <TimeField
            label="Inicio (ms)"
            value={line.startMs}
            onCommit={v => store.setLineTimes(line.id, v, line.endMs)}
          />
          <TimeField
            label="Fin (ms)"
            value={line.endMs}
            onCommit={v => store.setLineTimes(line.id, line.startMs, v)}
          />
        </div>
        <div className="kv">
          <span className="k">Duración</span>
          <span className="v">
            {line.startMs !== null && line.endMs !== null
              ? msToDisplay(line.endMs - line.startMs)
              : '—'}
          </span>
        </div>
        <div className="row gap-6" style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <button className="btn small" onClick={setStartAtPlayhead}>
            Inicio aquí
          </button>
          <button className="btn small" onClick={setEndAtPlayhead}>
            Fin aquí
          </button>
          <button
            className="btn small"
            onClick={() => audioEngine.seekToMs(line.startMs ?? 0)}
          >
            Ir
          </button>
        </div>
      </Section>

      <Section title="Acciones" icon={<Scissors size={11} />}>
        <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
          <button className="btn small" onClick={splitAtPlayhead}>
            <Scissors size={11} />
            Dividir
          </button>
          <button className="btn small" onClick={duplicateSelected}>
            Duplicar
          </button>
          <button
            className="btn small"
            onClick={() => clearLineSyncAt(line.id)}
          >
            <RotateCcw size={11} />
            Limpiar sync
          </button>
          <button className="btn small danger" onClick={deleteSelected}>
            <Trash2 size={11} />
            Eliminar
          </button>
        </div>
      </Section>

      {selection.length > 1 ? (
        <div className="hint">
          {selection.length} líneas seleccionadas. Las acciones se aplican a toda
          la selección.
        </div>
      ) : null}
    </>
  )
}

export function Inspector(): ReactElement {
  const project = useProjectStore(s => s.project)
  const selection = useUiStore(s => s.selection)
  const activeLineId = useUiStore(s => s.activeLineId)
  const id = selection[0] ?? activeLineId
  const line = id ? project.lines.find(l => l.id === id) : undefined

  return (
    <aside className="inspector">
      <div className="insp-head">
        <SlidersHorizontal size={12} />
        <span>Inspector</span>
        <span className="count">
          {line ? `Línea ${project.lines.indexOf(line) + 1}` : 'Proyecto'}
        </span>
      </div>
      <div className="insp-body">
        {line ? <LineInspector line={line} /> : <ProjectSummary />}
      </div>
    </aside>
  )
}
