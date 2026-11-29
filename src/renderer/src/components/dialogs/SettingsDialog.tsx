import {
  AlertTriangle,
  Eye,
  EyeOff,
  Headphones,
  Image,
  RotateCcw,
  SlidersHorizontal,
  Settings,
  Tag
} from 'lucide-react'
import { useRef } from 'react'
import type { ReactElement } from 'react'
import type { SettingsSection } from '../../store/ui'
import { useProjectStore } from '../../store/project'
import { useUiStore } from '../../store/ui'
import { toast } from '../../lib/commands'
import { ModalShell } from './ModalShell'
import { OptionRow, Section } from '../ui/controls'

const SECTIONS: { id: SettingsSection; label: string; icon: ReactElement }[] = [
  { id: 'sync', label: 'Sincronización', icon: <SlidersHorizontal size={13} /> },
  { id: 'latency', label: 'Reproducción y latencia', icon: <Headphones size={13} /> },
  { id: 'appearance', label: 'Apariencia', icon: <Image size={13} /> },
  { id: 'tracks', label: 'Pistas', icon: <Eye size={13} /> },
  { id: 'advanced', label: 'Avanzado', icon: <AlertTriangle size={13} /> }
]

const TRACKS = [
  { id: 'audio', label: 'Audio / onda', color: '#0d99ff' },
  { id: 'lines', label: 'Líneas', color: '#2f6f9e' },
  { id: 'words', label: 'Palabras', color: '#7a8cff' },
  { id: 'letters', label: 'Letras', color: '#ffb020' }
] as const

function SyncSection(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()
  const ripple = useUiStore(s => s.ripple)
  const opts = project.opts

  return (
    <>
      <Section title="Marcado" icon={<SlidersHorizontal size={11} />}>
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
          <div className="hint">Duración usada cuando una línea no tiene fin marcado.</div>
        </div>
        <OptionRow
          title="Auto-avance"
          description="Pasa a la siguiente línea al marcar."
          on={opts.autoAdvance}
          onChange={v => store.setOpt('autoAdvance', v)}
        />
        <OptionRow
          title="Segundo clic = fin"
          description="Marca el final al volver a pulsar la línea."
          on={opts.endOnSecondClick}
          onChange={v => store.setOpt('endOnSecondClick', v)}
        />
      </Section>

      <Section title="Vista durante la sincronización" icon={<Eye size={11} />}>
        <OptionRow
          title="Auto-scroll de letra"
          description="Mantiene visible la línea activa."
          on={opts.autoScroll}
          onChange={v => store.setOpt('autoScroll', v)}
        />
        <OptionRow
          title="Seguir al playhead"
          description="Desplaza la línea de tiempo durante la reproducción."
          on={opts.followPlayhead}
          onChange={v => store.setOpt('followPlayhead', v)}
        />
        <OptionRow
          title="Imán / snap"
          description="Ajusta a la rejilla y a otros clips."
          on={opts.snap}
          onChange={v => store.setOpt('snap', v)}
        />
        <OptionRow
          title="Ripple"
          description="Al mover una línea, desplaza las siguientes. Solo para esta sesión."
          on={ripple}
          onChange={v => useUiStore.getState().setRipple(v)}
        />
      </Section>
    </>
  )
}

function LatencySection(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()
  const opts = project.opts

  return (
    <>
      <Section title="Desplazamiento global" icon={<Headphones size={11} />}>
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
      </Section>

      <Section title="Latencia de reacción" icon={<RotateCcw size={11} />}>
        <div className="field">
          <label>Compensación (ms)</label>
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
              onClick={() => {
                useUiStore.getState().closeDialog('settings')
                useUiStore.getState().openDialog('calibration')
              }}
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
    </>
  )
}

function AppearanceSection(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()
  const bgInput = useRef<HTMLInputElement>(null)
  const opts = project.opts

  return (
    <>
      <Section title="Fondo del karaoke" icon={<Image size={11} />}>
        <div className="field">
          <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
            <button className="btn small" onClick={() => bgInput.current?.click()}>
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
          <div className="hint">
            Se usa como fondo del preview y de la ventana de presentación.
          </div>
        </div>
        {opts.background ? (
          <div
            className="settings-bg-preview"
            style={{ backgroundImage: `url("${opts.background}")` }}
          />
        ) : null}
      </Section>

      <Section title="Tema de la interfaz" icon={<Settings size={11} />}>
        <div className="field">
          <label>Tema</label>
          <select
            value={opts.theme}
            onChange={e => store.setOpt('theme', e.target.value as 'dark' | 'light')}
          >
            <option value="dark">Oscuro</option>
            <option value="light">Claro</option>
          </select>
        </div>
      </Section>

      <Section title="Etiquetas de color" icon={<Tag size={11} />}>
        <OptionRow
          title="Colorear automáticamente las líneas repetidas"
          description="Las líneas con el mismo texto comparten color; las únicas quedan sin etiqueta. Los colores manuales tienen prioridad."
          on={opts.autoColorTags}
          onChange={v => store.setOpt('autoColorTags', v)}
        />
      </Section>
    </>
  )
}

function TracksSection(): ReactElement {
  const project = useProjectStore(s => s.project)
  const store = useProjectStore.getState()

  return (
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
      <div className="hint">
        Las pistas ocultas siguen existiendo; solo se pliegan en la línea de tiempo.
      </div>
    </Section>
  )
}

function AdvancedSection(): ReactElement {
  const store = useProjectStore.getState()

  return (
    <>
      <Section title="Offsets" icon={<RotateCcw size={11} />}>
        <div className="hint" style={{ marginTop: 0, marginBottom: 9 }}>
          Devuelve el desplazamiento global y la compensación de reacción a cero.
        </div>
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
      </Section>

      <Section title="Mantenimiento del proyecto" icon={<AlertTriangle size={11} />}>
        <div className="hint" style={{ marginTop: 0, marginBottom: 9 }}>
          El resumen, las estadísticas y el borrado de sincronización están en las
          propiedades del proyecto.
        </div>
        <button
          className="btn small"
          onClick={() => {
            useUiStore.getState().closeDialog('settings')
            useUiStore.getState().openDialog('project')
          }}
        >
          <AlertTriangle size={11} />
          Abrir propiedades del proyecto…
        </button>
      </Section>
    </>
  )
}

export function SettingsDialog(): ReactElement {
  const section = useUiStore(s => s.settingsSection)
  const setSection = useUiStore(s => s.setSettingsSection)
  const store = useProjectStore.getState()

  return (
    <ModalShell
      name="settings"
      title="Ajustes"
      subtitle="Preferencias de sincronización, apariencia y pistas."
      icon={<Settings size={16} color="var(--accent)" />}
      size="large"
      className="settings-dialog"
      footer={
        <>
          <button
            className="btn"
            onClick={() => {
              if (!window.confirm('¿Restablecer todos los ajustes a sus valores por defecto?')) return
              store.resetOpts()
              toast('Ajustes restablecidos', 'success')
            }}
          >
            <RotateCcw size={12} />
            Restablecer
          </button>
          <button
            className="btn primary"
            onClick={() => useUiStore.getState().closeDialog('settings')}
          >
            Cerrar
          </button>
        </>
      }
    >
      <div className="settings-layout">
        <nav className="settings-nav">
          {SECTIONS.map(s => (
            <button
              key={s.id}
              className={`settings-nav-item ${section === s.id ? 'active' : ''}`}
              onClick={() => setSection(s.id)}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </nav>
        <div className="settings-pane">
          {section === 'sync' ? <SyncSection /> : null}
          {section === 'latency' ? <LatencySection /> : null}
          {section === 'appearance' ? <AppearanceSection /> : null}
          {section === 'tracks' ? <TracksSection /> : null}
          {section === 'advanced' ? <AdvancedSection /> : null}
        </div>
      </div>
    </ModalShell>
  )
}
