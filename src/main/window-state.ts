import { app, screen } from 'electron'
import type { BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
}

const DEFAULT: WindowState = { width: 1500, height: 940, maximized: false }
const MIN_WIDTH = 1120
const MIN_HEIGHT = 720

function statePath(): string {
  return join(app.getPath('userData'), 'window-state.json')
}

function isVisible(x: number, y: number, width: number, height: number): boolean {
  return screen.getAllDisplays().some(({ workArea }) => {
    const overlapX = Math.min(x + width, workArea.x + workArea.width) - Math.max(x, workArea.x)
    const overlapY = Math.min(y + height, workArea.y + workArea.height) - Math.max(y, workArea.y)
    return overlapX >= 120 && overlapY >= 80
  })
}

export function loadWindowState(): WindowState {
  try {
    const raw = JSON.parse(readFileSync(statePath(), 'utf8')) as Partial<WindowState>
    const width = Math.max(MIN_WIDTH, Number(raw.width) || DEFAULT.width)
    const height = Math.max(MIN_HEIGHT, Number(raw.height) || DEFAULT.height)
    const state: WindowState = { width, height, maximized: Boolean(raw.maximized) }
    if (Number.isFinite(raw.x) && Number.isFinite(raw.y)) {
      const x = Number(raw.x)
      const y = Number(raw.y)
      if (isVisible(x, y, width, height)) {
        state.x = x
        state.y = y
      }
    }
    return state
  } catch {
    return { ...DEFAULT }
  }
}

export function saveWindowState(win: BrowserWindow): void {
  try {
    const bounds = win.getNormalBounds()
    const state: WindowState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      maximized: win.isMaximized()
    }
    mkdirSync(dirname(statePath()), { recursive: true })
    writeFileSync(statePath(), JSON.stringify(state, null, 2), 'utf8')
  } catch {
    // Si falla el guardado, la próxima ventana usa los valores por defecto.
  }
}
