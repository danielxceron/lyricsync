import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, Eye, EyeOff, Maximize2, MonitorPlay, Music, Settings } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import type { Mode, TrackId } from '../../../shared/types'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { handleMenuCommand } from '../lib/commands'
import { toggleAudioMute } from '../lib/audio-actions'
import {
  closePresenter,
  openPresenter,
  togglePresenterFullscreen
} from '../lib/presenter'

interface ItemProps {
  children: ReactNode
  shortcut?: string
  onSelect?: () => void
  checked?: boolean
  disabled?: boolean
  danger?: boolean
}

function Item({
  children,
  shortcut,
  onSelect,
  checked,
  disabled,
  danger
}: ItemProps): ReactElement {
  return (
    <DropdownMenu.Item
      className="menu-item"
      onSelect={onSelect}
      disabled={disabled}
      style={danger ? { color: 'var(--danger)' } : undefined}
    >
      <span className="check">{checked ? <Check size={12} /> : null}</span>
      <span>{children}</span>
      {shortcut ? <span className="shortcut">{shortcut}</span> : null}
    </DropdownMenu.Item>
  )
}

function Menu({
  label,
  children
}: {
  label: string
  children: ReactNode
}): ReactElement {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="menu-trigger">{label}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu-content" sideOffset={4} align="start">
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

const MODES: { id: Mode; label: string }[] = [
  { id: 'line', label: 'Línea' },
  { id: 'word', label: 'Palabra' },
  { id: 'letter', label: 'Letra' },
  { id: 'manual', label: 'Manual' }
]

const TRACKS: { id: TrackId; label: string }[] = [
  { id: 'audio', label: 'Audio / onda' },
  { id: 'lines', label: 'Líneas' },
  { id: 'words', label: 'Palabras' },
  { id: 'letters', label: 'Letras' }
]

export function AppBar(): ReactElement {
  const project = useProjectStore(s => s.project)
  const dirty = useProjectStore(s => s.dirty)
  const filePath = useProjectStore(s => s.filePath)
  const ui = useUiStore()
  const durationMs = useTransportStore(s => s.durationMs)
  const muted = useTransportStore(s => s.muted)

  const title = project.meta.title || project.audio.name || 'Sin título'
  const fileName = filePath ? filePath.split(/[\\/]/).pop() : null

  const toggleTrack = (id: TrackId): void => {
    useProjectStore.getState().toggleTrack(id)
  }

  return (
    <header className="appbar">
      <div className="brand">
        <div className="brand-mark">LS</div>
        <div className="brand-name">
          Lyric<span>Sync</span>
        </div>
      </div>

      <Menu label="Archivo">
        <Item shortcut="Ctrl+N" onSelect={() => handleMenuCommand('new')}>
          Nuevo proyecto
        </Item>
        <Item shortcut="Ctrl+O" onSelect={() => handleMenuCommand('open-project')}>
          Abrir proyecto…
        </Item>
        <Item
          shortcut="Ctrl+Shift+O"
          onSelect={() => handleMenuCommand('open-audio')}
        >
          Abrir audio…
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item shortcut="Ctrl+S" onSelect={() => handleMenuCommand('save')}>
          Guardar
        </Item>
        <Item shortcut="Ctrl+Shift+S" onSelect={() => handleMenuCommand('save-as')}>
          Guardar como…
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item onSelect={() => ui.openDialog('importLyrics')}>Importar letra…</Item>
        <Item shortcut="Ctrl+E" onSelect={() => ui.openDialog('export')}>
          Exportar…
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item onSelect={() => ui.openDialog('project')}>
          Propiedades del proyecto…
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item onSelect={() => window.close()}>Salir</Item>
      </Menu>

      <Menu label="Editar">
        <Item shortcut="Ctrl+Z" onSelect={() => handleMenuCommand('undo')}>
          Deshacer
        </Item>
        <Item shortcut="Ctrl+Shift+Z" onSelect={() => handleMenuCommand('redo')}>
          Rehacer
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item shortcut="Ctrl+D" onSelect={() => handleMenuCommand('duplicate')}>
          Duplicar línea
        </Item>
        <Item shortcut="Ctrl+C" onSelect={() => handleMenuCommand('copy')}>
          Copiar línea
        </Item>
        <Item
          shortcut="Ctrl+V"
          disabled={!ui.lineClipboard.length}
          onSelect={() => handleMenuCommand('paste')}
        >
          Pegar en el playhead
        </Item>
        <Item shortcut="Ctrl+K" onSelect={() => handleMenuCommand('split')}>
          Dividir en el playhead
        </Item>
        <Item shortcut="Supr" onSelect={() => handleMenuCommand('delete')}>
          Eliminar línea
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item shortcut="Ctrl+A" onSelect={() => handleMenuCommand('select-all')}>
          Seleccionar todo
        </Item>
        <Item onSelect={() => handleMenuCommand('clear-sync')}>
          Borrar sincronización
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item shortcut="Ctrl+," onSelect={() => ui.openSettings()}>
          Ajustes…
        </Item>
      </Menu>

      <Menu label="Sincronizar">
        {MODES.map(m => (
          <Item
            key={m.id}
            checked={ui.mode === m.id}
            onSelect={() => ui.setMode(m.id)}
          >
            Modo {m.label}
          </Item>
        ))}
        <DropdownMenu.Separator className="menu-sep" />
        <Item shortcut="Enter" onSelect={() => handleMenuCommand('sync-at-playhead')}>
          Marcar en el playhead
        </Item>
        <Item shortcut="I" onSelect={() => handleMenuCommand('set-start')}>
          Fijar inicio
        </Item>
        <Item shortcut="O" onSelect={() => handleMenuCommand('set-end')}>
          Fijar fin
        </Item>
        <Item
          checked={ui.resyncMode}
          onSelect={() => ui.setResyncMode(!ui.resyncMode)}
        >
          Modo re-sync
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item
          checked={project.opts.snap}
          shortcut="S"
          onSelect={() => handleMenuCommand('toggle-snap')}
        >
          Imán / snap
        </Item>
        <Item
          checked={ui.ripple}
          shortcut="R"
          onSelect={() => ui.setRipple(!ui.ripple)}
        >
          Ripple
        </Item>
      </Menu>

      <Menu label="Ver">
        <Item shortcut="+" onSelect={() => handleMenuCommand('zoom-in')}>
          Acercar
        </Item>
        <Item shortcut="−" onSelect={() => handleMenuCommand('zoom-out')}>
          Alejar
        </Item>
        <Item shortcut="F" onSelect={() => handleMenuCommand('fit')}>
          Ajustar a ventana
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item
          checked={project.opts.followPlayhead}
          onSelect={() => handleMenuCommand('toggle-follow')}
        >
          Seguir cursor y selección
        </Item>
        <Item
          checked={project.opts.autoScroll}
          onSelect={() =>
            useProjectStore
              .getState()
              .setOpt('autoScroll', !project.opts.autoScroll)
          }
        >
          Auto-scroll de letra
        </Item>
        <Item checked={muted} shortcut="M" onSelect={toggleAudioMute}>
          Silenciar audio
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <DropdownMenu.Label className="menu-label">Pistas</DropdownMenu.Label>
        {TRACKS.map(t => (
          <Item
            key={t.id}
            checked={!project.view.collapsedTracks.includes(t.id)}
            onSelect={() => toggleTrack(t.id)}
          >
            {t.label}
          </Item>
        ))}
        <DropdownMenu.Separator className="menu-sep" />
        <Item
          onSelect={() =>
            useProjectStore
              .getState()
              .setOpt('theme', project.opts.theme === 'dark' ? 'light' : 'dark')
          }
        >
          Tema {project.opts.theme === 'dark' ? 'claro' : 'oscuro'}
        </Item>
      </Menu>

      <Menu label="Presentar">
        <Item
          shortcut="F5"
          onSelect={() => {
            if (ui.presenterOpen) closePresenter()
            else void openPresenter()
          }}
        >
          {ui.presenterOpen ? 'Cerrar presentación' : 'Abrir presentación'}
        </Item>
        <Item
          onSelect={() => {
            void (async () => {
              if (!useUiStore.getState().presenterOpen) await openPresenter()
              await togglePresenterFullscreen()
            })()
          }}
        >
          Presentar en pantalla completa
        </Item>
        <Item
          shortcut="F11"
          onSelect={() => void togglePresenterFullscreen()}
          disabled={!ui.presenterOpen}
        >
          Pantalla completa
        </Item>
        <DropdownMenu.Separator className="menu-sep" />
        <Item onSelect={() => ui.openSettings('appearance')}>
          Apariencia del karaoke…
        </Item>
      </Menu>

      <Menu label="Ayuda">
        <Item shortcut="?" onSelect={() => handleMenuCommand('shortcuts')}>
          Atajos de teclado
        </Item>
        <Item onSelect={() => ui.openDialog('onboarding')}>Guía rápida</Item>
        <Item onSelect={() => ui.openDialog('about')}>Acerca de LyricSync</Item>
      </Menu>

      <div className="appbar-title">
        {dirty ? <span className="dot" /> : null}
        <span className="name truncate">{title}</span>
        {fileName ? <span className="truncate">— {fileName}</span> : null}
      </div>

      <div className="appbar-actions">
        {durationMs > 0 ? (
          <span className="mono" style={{ fontSize: 10, color: 'var(--text-mute)' }}>
            {project.lines.length} líneas
          </span>
        ) : null}
        <button
          className="icon-btn"
          title="Abrir audio"
          onClick={() => handleMenuCommand('open-audio')}
        >
          <Music size={15} />
        </button>
        <button
          className="icon-btn"
          title={ui.presenterOpen ? 'Cerrar presentación' : 'Presentar (F5)'}
          onClick={() => {
            if (ui.presenterOpen) closePresenter()
            else void openPresenter()
          }}
          style={ui.presenterOpen ? { color: 'var(--accent)' } : undefined}
        >
          <MonitorPlay size={15} />
        </button>
        <button
          className="icon-btn"
          title="Pantalla completa de presentación (F11)"
          onClick={() => void togglePresenterFullscreen()}
          disabled={!ui.presenterOpen}
        >
          <Maximize2 size={15} />
        </button>
        <button
          className="icon-btn"
          title="Ajustes (Ctrl+,)"
          onClick={() => ui.openSettings()}
        >
          <Settings size={15} />
        </button>
      </div>
    </header>
  )
}

export function TrackVisibilityIcon({ id }: { id: TrackId }): ReactElement {
  const collapsed = useProjectStore(s =>
    s.project.view.collapsedTracks.includes(id)
  )
  return collapsed ? <EyeOff size={12} /> : <Eye size={12} />
}

