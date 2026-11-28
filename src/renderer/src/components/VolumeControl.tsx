import { Volume1, Volume2, VolumeX } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTransportStore } from '../store/transport'
import { setAudioVolume, toggleAudioMute } from '../lib/audio-actions'

export function VolumeControl(): ReactElement {
  const volume = useTransportStore(s => s.volume)
  const muted = useTransportStore(s => s.muted)
  const pct = Math.round(volume * 100)
  const silent = muted || pct === 0
  const Icon = silent ? VolumeX : pct <= 50 ? Volume1 : Volume2
  const actionLabel = muted
    ? 'Activar sonido'
    : pct === 0
      ? 'Restaurar volumen'
      : 'Silenciar audio'

  return (
    <div
      className={`volume ${silent ? 'is-muted' : ''}`}
      title={`Volumen del audio: ${pct}%`}
    >
      <button
        className="volume-btn"
        type="button"
        onClick={toggleAudioMute}
        title={`${actionLabel} (M)`}
        aria-label={actionLabel}
        aria-pressed={silent}
      >
        <Icon size={14} />
      </button>
      <input
        className="volume-slider"
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        onChange={e => setAudioVolume(Number(e.target.value) / 100)}
        aria-label="Volumen del audio"
        aria-valuetext={`${pct}%`}
      />
      <span className="volume-value mono">{pct}%</span>
    </div>
  )
}
