import { useEffect } from 'react'
import { isProject } from '../../../shared/types'
import { normalizeProject, useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import { api } from '../lib/api'

export function useAutosave(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let disposed = false
    let unsub: (() => void) | null = null

    const start = (): void => {
      unsub = useProjectStore.subscribe((state, prev) => {
        const changed =
          state.project.lines !== prev.project.lines ||
          state.project.opts !== prev.project.opts ||
          state.project.audio !== prev.project.audio ||
          state.project.meta !== prev.project.meta
        if (!changed) return
        if (!state.dirty) return
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          // Si el usuario guardo o abrio otro proyecto mientras esperabamos,
          // no dejamos un autosave fantasma que dispare "recuperar sesion".
          if (!useProjectStore.getState().dirty) return
          api.autosave
            .write(JSON.stringify(state.project))
            .then(() => useUiStore.getState().setLastAutosaveAt(Date.now()))
            .catch(() => {})
        }, 1400)
      })
    }

    api.autosave
      .read()
      .then(raw => {
        if (disposed) return
        if (raw) {
          try {
            const data = JSON.parse(raw) as unknown
            let project = null
            if (isProject(data)) {
              project = normalizeProject(data)
            } else if (data && typeof data === 'object') {
              const maybe = data as { lines?: unknown }
              if (Array.isArray(maybe.lines)) {
                project = normalizeProject({ lines: maybe.lines } as never)
              }
            }
            const hasContent =
              project && (project.lines.length > 0 || Boolean(project.audio.path))
            const currentEmpty = useProjectStore.getState().project.lines.length === 0
            if (project && hasContent && currentEmpty) {
              useUiStore.getState().setRecoveryProject(project)
              useUiStore.getState().openDialog('recovery')
            }
          } catch {
            // autosave corrupto: se ignora
          }
        }
        start()
      })
      .catch(() => start())

    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      unsub?.()
    }
  }, [])
}
