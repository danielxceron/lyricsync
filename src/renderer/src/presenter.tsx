import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { PresenterFrame, PresenterTheme } from '../../shared/types'
import { msToShort } from '../../core/timestamps'
import { api } from './lib/api'
import { KaraokeLine } from './components/KaraokeLine'
import './styles/base.css'
import './styles/karaoke.css'

const EMPTY_THEME: PresenterTheme = { background: '', theme: 'dark' }

export function Presenter(): ReactElement {
  const [frame, setFrame] = useState<PresenterFrame | null>(null)
  const [theme, setTheme] = useState<PresenterTheme>(EMPTY_THEME)

  useEffect(() => {
    const offFrame = api.presenter.onFrame(setFrame)
    const offTheme = api.presenter.onTheme(setTheme)
    return () => {
      offFrame()
      offTheme()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F11') {
        e.preventDefault()
        void api.presenter.toggleFullscreen()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        void api.presenter.close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const globalProgress =
    frame && frame.durationMs > 0
      ? Math.max(0, Math.min(100, (frame.ms / frame.durationMs) * 100))
      : frame
        ? Math.max(0, Math.min(100, frame.progress))
        : 0

  return (
    <div
      className={`presenter-root theme-${theme.theme}`}
      style={
        theme.background
          ? { backgroundImage: `url("${theme.background}")` }
          : undefined
      }
    >
      <div className="presenter-badge">
        <span className="dot" />
        LyricSync · Presentación
      </div>
      <div className="presenter-time">
        {frame ? msToShort(frame.ms) : '00:00.00'}
      </div>

      <div className="presenter-content">
        {frame?.cur ? (
          <>
            <div className="presenter-current">
              <KaraokeLine
                line={frame.cur}
                ms={frame.ms}
                offset={frame.offset}
                variant="accent"
              />
            </div>
            {frame.nxt ? (
              <div className="presenter-next">{frame.nxt.text}</div>
            ) : null}
          </>
        ) : (
          <div className="presenter-empty">
            {frame
              ? 'Esperando la primera línea sincronizada…'
              : 'Conectando con LyricSync…'}
          </div>
        )}
      </div>

      <div className="presenter-bar">
        <div
          className="presenter-bar-fill"
          style={{ width: `${globalProgress}%` }}
        />
      </div>
    </div>
  )
}

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<Presenter />)
}
