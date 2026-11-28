import { useEffect } from 'react'
import { useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import { api } from '../lib/api'
import { pushFrame, pushTheme } from '../lib/presenter'

export function usePresenterSync(): void {
  const open = useUiStore(s => s.presenterOpen)

  useEffect(() => {
    return api.presenter.onClosed(() => {
      useUiStore.getState().setPresenterOpen(false)
    })
  }, [])

  useEffect(() => {
    if (!open) return
    pushTheme()
    pushFrame()

    let raf = 0
    let last = 0
    const tick = (t: number): void => {
      if (t - last >= 50) {
        last = t
        pushFrame()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    const unsub = useProjectStore.subscribe((state, prev) => {
      if (
        state.project.opts.background !== prev.project.opts.background ||
        state.project.opts.theme !== prev.project.opts.theme
      ) {
        pushTheme()
      }
    })

    return () => {
      cancelAnimationFrame(raf)
      unsub()
    }
  }, [open])
}
