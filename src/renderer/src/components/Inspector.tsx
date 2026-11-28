import {
  Clipboard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image,
  Layers,
  Music,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Upload
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { ExportFormat, Line, TrackId } from '../../../shared/types'
import { EXPORT_EXT, EXPORT_LABELS, generateFile } from '../../../core/exporters'
import { countIssues, syncedCount } from '../../../core/karaoke'
import { msToDisplay } from '../../../core/timestamps'
import { audioEngine } from '../../../core/audio-engine'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import {
  exportLyrics,
  importLyricsDialog,
  importPlainText
} from '../lib/project-actions'
import {
  duplicateSelected,
  deleteSelected,
  setEndAtPlayhead,
  setStartAtPlayhead,
  splitAtPlayhead,
  toast
} from '../lib/commands'

const TABS = [
  { id: 'clip', label: 'Clip' },
  { id: 'lyrics', label: 'Letra' },
  { id: 'export', label: 'Exportar' },
  { id: 'options', label: 'Opciones' }
] as const

const FORMATS: ExportFormat[] = [
  'srt',
  'lrc',
  'vtt',
  'srt-word',
  'srt-karaoke',
  'json',
  'ass'
]

const TRACKS: { id: TrackId; label: string; color: string }[] = [
  { id: 'audio', label: 'Audio / onda', color: '#0d99ff' },
  { id: 'lines', label: 'Líneas', color: '#2f6f9e' },
  { id: 'words', label: 'Palabras', color: '#7a8cff' },
  { id: 'letters', label: 'Letras', color: '#ffb020' }
]

function Section({
  title,
  children,
  icon,
  action
}: {
  title: string
  children: ReactNode
  icon?: ReactNode
  action?: ReactNode
}): ReactElement {
  return (
    <div className="insp-section">
      <div className="insp-label">
        {icon}
        {title}
        <span className="spacer" />
        {action}
      </div>
      {children}
    </div>
  )
}

function Switch({
  on,
  onChange
}: {
  on: boolean
  onChange: (v: boolean) => void
}): ReactElement {
  return (
    <button
      className={`switch ${on ? 'on' : ''}`}
      onClick={() => onChange(!on)}
      aria-pressed={on}
    />
  )
}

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

function ClipTab(): ReactElement {
  const project = useProjectStore(s => s.project)
  const selection = useUiStore(s => s.selection)
  const activeLineId = useUiStore(s => s.activeLineId)
  const id = selection[0] ?? activeLineId
  const line = id ? project.lines.find(l => l.id === id) : undefined
  const store = useProjectStore.getState()

  if (!line) {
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
                {syncedCount(project.lines)}/{project.lines.length}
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
                style={{ color: countIssues(project.lines) ? 'var(--warn)' : undefined }}
              >
                {countIssues(project.lines)}
              </span>
            </div>
          </div>
          <div className="hint" style={{ marginTop: 7 }}>
            Selecciona una línea en la letra o en la línea de tiempo para editar
            sus tiempos.
          </div>
        </Section>
      </>
    )
  }

  return (
    <>
      <Section
        title={`Línea ${project.lines.indexOf(line) + 1}`}
        icon={<FileText size={11} />}
        action={
          <span className="count mono" style={{ fontSize: 9, color: 'var(--text-mute)' }}>
            {line.words.length} palabras
          </span>
        }
      >
        <LineTextEditor line={line} />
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
            onClick={() => store.clearSync([line.id])}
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

function LyricsTab(): ReactElement {
  const project = useProjectStore(s => s.project)
  const [text, setText] = useState('')
  const issues = countIssues(project.lines)

  return (
    <>
      <Section title="Pegar letra" icon={<Upload size={11} />}>
        <textarea
          rows={7}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={'Pega la letra aquí…\nCada línea será un bloque sincronizable.'}
        />
        <div className="row gap-6" style={{ marginTop: 7, flexWrap: 'wrap' }}>
          <button
            className="btn primary small"
            onClick={() => {
              if (!text.trim()) {
                toast('Pega primero algo de texto', 'error')
                return
              }
              importPlainText(text)
              setText('')
            }}
          >
            <Upload size={11} />
            Importar
          </button>
          <button
            className="btn small"
            onClick={() => void importLyricsDialog()}
          >
            <FileText size={11} />
            Abrir archivo…
          </button>
        </div>
      </Section>

      <Section title="Estadísticas" icon={<Layers size={11} />}>
        <div className="insp-card">
          <div className="kv">
            <span className="k">Líneas totales</span>
            <span className="v">{project.lines.length}</span>
          </div>
          <div className="kv">
            <span className="k">Líneas sincronizadas</span>
            <span className="v">
              {syncedCount(project.lines)}/{project.lines.length}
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
            <span className="v" style={{ color: issues ? 'var(--warn)' : 'var(--ok)' }}>
              {issues}
            </span>
          </div>
        </div>
      </Section>

      <Section title="Mantenimiento" icon={<RotateCcw size={11} />}>
        <button
          className="btn danger small"
          onClick={() => {
            if (!window.confirm('¿Borrar toda la sincronización del proyecto?')) return
            useProjectStore.getState().clearAllSync()
            toast('Sincronización borrada')
          }}
        >
          <Trash2 size={11} />
          Borrar toda la sincronización
        </button>
      </Section>
    </>
  )
}

function ExportTab(): ReactElement {
  const project = useProjectStore(s => s.project)
  const [format, setFormat] = useState<ExportFormat>('srt')
  const [onlySynced, setOnlySynced] = useState(false)
  const [includeWords, setIncludeWords] = useState(true)

  const content = useMemo(
    () =>
      generateFile(format, {
        lines: project.lines,
        onlySynced,
        includeWords,
        offset: project.opts.globalOffset,
        defaultDuration: project.opts.defaultDuration
      }),
    [project.lines, project.opts, format, onlySynced, includeWords]
  )

  const preview = content.length > 6000 ? content.slice(0, 6000) + '\n…' : content

  return (
    <>
      <Section title="Formato" icon={<Download size={11} />}>
        <div className="export-grid">
          {FORMATS.map(f => (
            <button
              key={f}
              className={`export-card ${format === f ? 'selected' : ''}`}
              onClick={() => setFormat(f)}
            >
              <span className="t">{EXPORT_LABELS[f].title}</span>
              <span className="d">{EXPORT_LABELS[f].desc}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Opciones">
        <div className="opt-row">
          <div>
            <div className="opt-title">Solo líneas sincronizadas</div>
            <div className="opt-desc">Omite las líneas sin timestamp.</div>
          </div>
          <Switch on={onlySynced} onChange={setOnlySynced} />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Incluir palabras</div>
            <div className="opt-desc">Exporta el timing de palabra cuando exista.</div>
          </div>
          <Switch on={includeWords} onChange={setIncludeWords} />
        </div>
      </Section>

      <Section
        title="Vista previa"
        action={
          <button
            className="btn small"
            onClick={() => {
              navigator.clipboard
                .writeText(content)
                .then(() => toast('Copiado al portapapeles', 'success'))
                .catch(() => toast('No se pudo copiar', 'error'))
            }}
          >
            <Clipboard size={11} />
            Copiar
          </button>
        }
      >
        <pre className="srt-preview" style={{ maxHeight: 170, overflow: 'auto' }}>
          {preview || '— sin contenido —'}
        </pre>
      </Section>

      <button
        className="btn primary"
        style={{ width: '100%', justifyContent: 'center' }}
        onClick={() => void exportLyrics(format, onlySynced, includeWords)}
      >
        <Download size={13} />
        Exportar .{EXPORT_EXT[format]}
      </button>
      <div className="hint" style={{ marginTop: 6 }}>
        El JSON mantiene el contrato <b>lyricsync-json v1</b> del plugin.
      </div>
    </>
  )
}

function OptionsTab(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()
  const bgInput = useRef<HTMLInputElement>(null)
  const opts = project.opts

  return (
    <>
      <Section title="Sincronización" icon={<SlidersHorizontal size={11} />}>
        <div className="field">
          <label>Duración automática (ms)</label>
          <input
            type="number"
            className="mono"
            min={100}
            max={10000}
            step={100}
            value={opts.defaultDuration}
            onChange={e =>
              store.setOpt(
                'defaultDuration',
                Math.max(100, Math.min(10000, Number(e.target.value) || 2000))
              )
            }
          />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Auto-avance</div>
            <div className="opt-desc">Pasa a la siguiente línea al marcar.</div>
          </div>
          <Switch on={opts.autoAdvance} onChange={v => store.setOpt('autoAdvance', v)} />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Segundo clic = fin</div>
            <div className="opt-desc">Marca el final al volver a pulsar la línea.</div>
          </div>
          <Switch
            on={opts.endOnSecondClick}
            onChange={v => store.setOpt('endOnSecondClick', v)}
          />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Auto-scroll de letra</div>
            <div className="opt-desc">Mantiene visible la línea activa.</div>
          </div>
          <Switch on={opts.autoScroll} onChange={v => store.setOpt('autoScroll', v)} />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Seguir al playhead</div>
            <div className="opt-desc">Desplaza la línea de tiempo durante la reproducción.</div>
          </div>
          <Switch
            on={opts.followPlayhead}
            onChange={v => store.setOpt('followPlayhead', v)}
          />
        </div>
        <div className="opt-row">
          <div>
            <div className="opt-title">Imán / snap</div>
            <div className="opt-desc">Ajusta a la rejilla y a otros clips.</div>
          </div>
          <Switch on={opts.snap} onChange={v => store.setOpt('snap', v)} />
        </div>
      </Section>

      <Section title="Desplazamiento" icon={<Music size={11} />}>
        <div className="field">
          <label>Offset global (ms)</label>
          <input
            type="number"
            className="mono"
            step={10}
            value={opts.globalOffset}
            onChange={e => store.setOpt('globalOffset', Number(e.target.value) || 0)}
          />
          <div className="hint">Se suma a todos los timestamps al exportar y presentar.</div>
        </div>
        <div className="field">
          <label>Compensar latencia de reacción (ms)</label>
          <div className="field-row">
            <input
              type="number"
              className="mono"
              step={5}
              value={opts.reactionOffset}
              onChange={e => store.setOpt('reactionOffset', Number(e.target.value) || 0)}
            />
            <button
              className="btn small"
              onClick={() => useUiStore.getState().openDialog('calibration')}
              title="Calibrar con beeps"
            >
              Calibrar
            </button>
            <button
              className="btn small icon"
              title="Poner a cero"
              onClick={() => store.setOpt('reactionOffset', 0)}
            >
              <RotateCcw size={11} />
            </button>
          </div>
          <div className="hint">Se resta al capturar el playhead con Enter.</div>
        </div>
      </Section>

      <Section title="Apariencia" icon={<Image size={11} />}>
        <div className="field">
          <label>Fondo del karaoke</label>
          <div className="row gap-6">
            <button
              className="btn small"
              onClick={() => bgInput.current?.click()}
            >
              <Image size={11} />
              Elegir imagen
            </button>
            <button
              className="btn small"
              onClick={() => store.setOpt('background', '')}
              disabled={!opts.background}
            >
              Quitar
            </button>
          </div>
          <input
            ref={bgInput}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={e => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => {
                store.setOpt('background', String(reader.result || ''))
                toast('Fondo actualizado', 'success')
              }
              reader.readAsDataURL(file)
              e.target.value = ''
            }}
          />
        </div>
        <div className="field">
          <label>Tema de la interfaz</label>
          <select
            value={opts.theme}
            onChange={e => store.setOpt('theme', e.target.value as 'dark' | 'light')}
          >
            <option value="dark">Oscuro</option>
            <option value="light">Claro</option>
          </select>
        </div>
      </Section>

      <Section title="Pistas visibles" icon={<Eye size={11} />}>
        <div className="track-toggles">
          {TRACKS.map(t => {
            const collapsed = project.view.collapsedTracks.includes(t.id)
            return (
              <button
                key={t.id}
                className={`track-toggle ${collapsed ? 'off' : ''}`}
                onClick={() => store.toggleTrack(t.id)}
              >
                <span className="swatch" style={{ background: t.color }} />
                {t.label}
                <span className="eye">
                  {collapsed ? <EyeOff size={12} /> : <Eye size={12} />}
                </span>
              </button>
            )
          })}
        </div>
      </Section>
    </>
  )
}

export function Inspector(): ReactElement {
  const tab = useUiStore(s => s.tab)
  const setTab = useUiStore(s => s.setTab)

  return (
    <aside className="inspector">
      <div className="insp-tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`insp-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="insp-body">
        {tab === 'clip' ? <ClipTab /> : null}
        {tab === 'lyrics' ? <LyricsTab /> : null}
        {tab === 'export' ? <ExportTab /> : null}
        {tab === 'options' ? <OptionsTab /> : null}
      </div>
    </aside>
  )
}
