import type { Line, PresenterFrame, PresenterLine, Project } from '../../../shared/types'
import { findActiveLineIdx } from '../../../core/karaoke'
import { audioEngine } from '../../../core/audio-engine'
import { useProjectStore } from '../store/project'
import { useUiStore } from '../store/ui'
import { api } from './api'

function toPresenterLine(line: Line): PresenterLine {
  return {
    text: line.text,
    startMs: line.startMs,
    endMs: line.endMs,
    words: line.words.map(w => ({
      word: w.word,
      startMs: w.startMs,
      endMs: w.endMs,
      letters: w.letters
    }))
  }
}

export function buildFrame(project: Project, ms: number): PresenterFrame {
  const offset = project.opts.globalOffset
  const lines = project.lines
  const idx = findActiveLineIdx(ms, lines, offset)
  const curLine = idx >= 0 ? lines[idx] : null
  const nextLine = idx + 1 < lines.length ? lines[idx + 1] : null

  let progress = 0
  if (curLine && curLine.startMs !== null) {
    const start = curLine.startMs + offset
    const end =
      curLine.endMs !== null
        ? curLine.endMs + offset
        : start + project.opts.defaultDuration
    if (ms >= end) progress = 100
    else if (ms > start) progress = ((ms - start) / Math.max(1, end - start)) * 100
  }

  return {
    idx,
    ms,
    offset,
    progress,
    durationMs: project.audio.durationMs,
    cur: curLine ? toPresenterLine(curLine) : null,
    nxt: nextLine ? toPresenterLine(nextLine) : null
  }
}

export function pushTheme(): void {
  const project = useProjectStore.getState().project
  api.presenter.theme({
    background: project.opts.background,
    theme: project.opts.theme
  })
}

export function pushFrame(): void {
  const project = useProjectStore.getState().project
  api.presenter.push(buildFrame(project, audioEngine.getCurrentMs()))
}

export async function openPresenter(): Promise<void> {
  const ok = await api.presenter.open()
  if (!ok) {
    useUiStore.getState().toast('No se pudo abrir la presentación', 'error')
    return
  }
  useUiStore.getState().setPresenterOpen(true)
  pushTheme()
  pushFrame()
}

export function closePresenter(): void {
  api.presenter.close()
  useUiStore.getState().setPresenterOpen(false)
}

export async function togglePresenterFullscreen(): Promise<void> {
  await api.presenter.toggleFullscreen()
}
