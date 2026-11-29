import * as ContextMenu from '@radix-ui/react-context-menu'
import {
  Ban,
  Check,
  ChevronRight,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  EyeOff,
  LocateFixed,
  Magnet,
  Maximize2,
  Music,
  Plus,
  Scissors,
  Tag,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactElement
} from 'react'
import type { Line, TrackId, Word } from '../../../../shared/types'
import { effectiveWordEnd, findActiveLineIdx } from '../../../../core/karaoke'
import { TAG_COLORS, normalizeTagColor, readableTextColor, resolveLineTags } from '../../../../core/colors'
import { msToDisplay, msToShort } from '../../../../core/timestamps'
import { audioEngine } from '../../../../core/audio-engine'
import {
  adaptiveGridMs,
  clamp,
  collectSnapCandidates,
  contentWidth,
  fitZoom,
  msToPx,
  pxToMs,
  rulerSteps,
  snapValue,
  zoomAt
} from '../../../../core/timeline-math'
import { useProjectStore } from '../../store/project'
import { useTransportStore } from '../../store/transport'
import { useUiStore } from '../../store/ui'
import { seekTo } from '../../lib/audio-actions'
import {
  clearLetterSyncAt,
  clearLineSyncAt,
  clearWordSyncAt,
  copySelectedLines,
  deleteSelected,
  duplicateSelected,
  pasteLinesAt,
  setEndAtPlayhead,
  setLineColorAt,
  setStartAtPlayhead,
  splitAtPlayhead,
  toast,
  toggleFollow,
  toggleSnap
} from '../../lib/commands'
import { Waveform } from './Waveform'

const LABEL_W = 116
const WORD_MIN_MS = 40
const ROW_H: Record<TrackId, number> = {
  audio: 62,
  lines: 48,
  words: 36,
  letters: 30
}

function startDrag(
  e: ReactPointerEvent,
  onMove: (ev: PointerEvent) => void,
  onEnd?: () => void
): void {
  const move = (ev: PointerEvent): void => onMove(ev)
  const up = (): void => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    onEnd?.()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

interface BaseTimes {
  start: number | null
  end: number | null
}

export function Timeline(): ReactElement {
  const project = useProjectStore(s => s.project)
  const currentMs = useTransportStore(s => s.currentMs)
  const playing = useTransportStore(s => s.playing)
  const durationMs = useTransportStore(s => s.durationMs)
  const peaks = useTransportStore(s => s.peaks)
  const selection = useUiStore(s => s.selection)
  const selectedWord = useUiStore(s => s.selectedWord)
  const activeLineId = useUiStore(s => s.activeLineId)
  const revealLineId = useUiStore(s => s.revealLineId)
  const lineClipboard = useUiStore(s => s.lineClipboard)
  const height = useUiStore(s => s.timelineHeight)

  const pps = project.view.pxPerSecond
  const opts = project.opts
  const tagColors = useMemo(
    () => resolveLineTags(project.lines, opts.autoColorTags),
    [project.lines, opts.autoColorTags]
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const scrollSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const laneMenuMs = useRef(0)
  const [wordMenu, setWordMenu] = useState<{
    lineId: string
    wordId: string
  } | null>(null)
  const [letterMenu, setLetterMenu] = useState<{
    lineId: string
    wordId: string
    letterIndex: number
  } | null>(null)
  const wordMenuRef = useRef<{ lineId: string; wordId: string } | null>(null)
  const letterMenuRef = useRef<{
    lineId: string
    wordId: string
    letterIndex: number
  } | null>(null)
  const [viewportW, setViewportW] = useState(1200)
  const [scrollLeft, setScrollLeft] = useState(() =>
    msToPx(project.view.scrollMs, pps)
  )

  const lastEnd = useMemo(
    () =>
      project.lines.reduce(
        (m, l) =>
          Math.max(
            m,
            l.endMs ?? (l.startMs !== null ? l.startMs + opts.defaultDuration : 0)
          ),
        0
      ),
    [project.lines, opts.defaultDuration]
  )
  const totalMs = Math.max(durationMs, lastEnd, 30000)
  const laneWidth = contentWidth(totalMs, pps)
  const laneViewW = Math.max(120, viewportW - LABEL_W)
  const scrollMs = Math.max(0, pxToMs(scrollLeft, pps))
  const gridPx = Math.max(4, msToPx(adaptiveGridMs(pps), pps))
  const steps = rulerSteps(pps)
  const liveIdx = findActiveLineIdx(currentMs, project.lines, opts.globalOffset)
  const liveId = liveIdx >= 0 ? project.lines[liveIdx].id : null

  const fromMs = Math.max(0, scrollMs - pxToMs(80, pps))
  const toMs = scrollMs + pxToMs(laneViewW + 160, pps)

  /* ---------------- tamaño y scroll ---------------- */
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportW(el.clientWidth))
    ro.observe(el)
    setViewportW(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const target = msToPx(project.view.scrollMs, pps)
    if (Math.abs(el.scrollLeft - target) > 1.5) {
      el.scrollLeft = target
      setScrollLeft(target)
    }
  }, [pps, project.view.scrollMs])

  const onScroll = (): void => {
    const el = scrollRef.current
    if (!el) return
    setScrollLeft(el.scrollLeft)
    if (scrollSaveRef.current) clearTimeout(scrollSaveRef.current)
    scrollSaveRef.current = setTimeout(() => {
      useProjectStore
        .getState()
        .setView({ scrollMs: Math.max(0, pxToMs(el.scrollLeft, pps)) })
    }, 300)
  }

  const msFromClientX = (clientX: number): number => {
    const el = scrollRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    return Math.max(
      0,
      pxToMs(scrollLeft + (clientX - rect.left) - LABEL_W, pps)
    )
  }

  const seekAt = (clientX: number): void => {
    useUiStore.getState().clearWordSelection()
    const ms = msFromClientX(clientX)
    const limit = durationMs > 0 ? durationMs : totalMs
    seekTo(Math.max(0, Math.min(limit, ms)))
  }

  /** Desplaza el carril solo si el punto queda fuera de la zona visible. */
  const ensureVisible = (ms: number): void => {
    const el = scrollRef.current
    if (!el) return
    const px = msToPx(ms, pps)
    const viewLeft = el.scrollLeft
    const viewRight = el.scrollLeft + laneViewW
    if (px < viewLeft + 24 || px > viewRight - 70) {
      el.scrollLeft = Math.max(0, px - laneViewW * 0.28)
    }
  }

  const applyZoom = (factor: number, clientX?: number): void => {
    const rect = scrollRef.current?.getBoundingClientRect()
    const anchorPx =
      clientX !== undefined && rect
        ? Math.max(0, clientX - rect.left - LABEL_W)
        : laneViewW / 2
    const next = zoomAt({ pxPerSecond: pps, scrollMs }, factor, anchorPx)
    useProjectStore.getState().setView({
      pxPerSecond: next.pxPerSecond,
      scrollMs: next.scrollMs
    })
  }

  const fit = (): void => {
    const duration = Math.max(durationMs, lastEnd, 1000)
    const nextPps = fitZoom(duration, Math.max(200, laneViewW))
    useProjectStore.getState().setView({ pxPerSecond: nextPps, scrollMs: 0 })
  }

  useEffect(() => {
    const onZoom = (e: Event): void =>
      applyZoom((e as CustomEvent<number>).detail || 1.25)
    const onFit = (): void => fit()
    window.addEventListener('lyricsync:zoom', onZoom)
    window.addEventListener('lyricsync:fit', onFit)
    return () => {
      window.removeEventListener('lyricsync:zoom', onZoom)
      window.removeEventListener('lyricsync:fit', onFit)
    }
  })

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        applyZoom(e.deltaY < 0 ? 1.15 : 0.87, e.clientX)
        return
      }
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  useEffect(() => {
    if (!opts.followPlayhead || !playing) return
    ensureVisible(currentMs)
  }, [currentMs, playing, opts.followPlayhead, pps, laneViewW])

  // Saltos en pausa (clic en letra, regla, flechas, Home/End, «Ir»…).
  useEffect(() => {
    if (!opts.followPlayhead) return
    return audioEngine.on('seek', () => ensureVisible(audioEngine.getCurrentMs()))
  }, [opts.followPlayhead, pps, laneViewW])

  // Línea seleccionada desde fuera del timeline (letra, ↑/↓…).
  useEffect(() => {
    if (!revealLineId) return
    useUiStore.getState().consumeReveal()
    if (!opts.followPlayhead) return
    const line = useProjectStore
      .getState()
      .project.lines.find(l => l.id === revealLineId)
    if (!line || line.startMs === null) return
    ensureVisible(line.startMs)
  }, [revealLineId, opts.followPlayhead, pps, laneViewW])

  /* ---------------- interacciones ---------------- */
  const onResizeDown = (e: ReactPointerEvent): void => {
    e.preventDefault()
    const startY = e.clientY
    const startH = height
    startDrag(e, ev => {
      useUiStore.getState().setTimelineHeight(startH - (ev.clientY - startY))
    })
  }

  const onRulerDown = (e: ReactPointerEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    seekAt(e.clientX)
    startDrag(e, ev => seekAt(ev.clientX))
  }

  const onPlayheadDown = (e: ReactPointerEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    startDrag(e, ev => seekAt(ev.clientX))
  }

  const onLoopDrag = (e: ReactPointerEvent, which: 'a' | 'b'): void => {
    e.preventDefault()
    e.stopPropagation()
    const t = useTransportStore.getState()
    startDrag(e, ev => {
      let ms = Math.round(msFromClientX(ev.clientX))
      if (opts.snap) {
        const snap = snapValue(
          ms,
          [],
          adaptiveGridMs(pps),
          pxToMs(6, pps)
        )
        if (snap.snapped) ms = snap.target ?? ms
      }
      if (which === 'a') {
        const b = t.loopB
        t.setLoopA(b !== null ? Math.min(ms, b - 1) : ms)
      } else {
        const a = t.loopA
        t.setLoopB(a !== null ? Math.max(ms, a + 1) : ms)
      }
    })
  }

  const baseTimes = (ids: string[]): Map<string, BaseTimes> => {
    const map = new Map<string, BaseTimes>()
    for (const line of useProjectStore.getState().project.lines) {
      if (ids.includes(line.id)) {
        map.set(line.id, { start: line.startMs, end: line.endMs })
      }
    }
    return map
  }

  const onClipDown = (e: ReactPointerEvent, line: Line): void => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const ui = useUiStore.getState()
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    if (additive) ui.toggleLine(line.id)
    else if (!ui.selection.includes(line.id)) ui.selectLine(line.id)
    ui.setActiveLine(line.id)
    ui.clearWordSelection()
    // Seleccionar desde el propio timeline no debe desplazar el carril.
    ui.consumeReveal()

    const ids = useUiStore.getState().selection
    const effectiveIds = ids.includes(line.id) ? ids : [line.id]
    const base = baseTimes(effectiveIds)
    const primary = base.get(line.id)
    if (!primary || primary.start === null) return

    const store = useProjectStore.getState()
    const startX = e.clientX
    const linesSnapshot = store.project.lines
    const ripple = useUiStore.getState().ripple
    const allBase = new Map<string, BaseTimes>()
    if (ripple) {
      for (const l of linesSnapshot) {
        allBase.set(l.id, { start: l.startMs, end: l.endMs })
      }
    }
    let moved = false
    store.beginGesture()

    startDrag(
      e,
      ev => {
        let delta = pxToMs(ev.clientX - startX, pps)
        if (opts.snap) {
          const candidates = collectSnapCandidates(
            linesSnapshot,
            effectiveIds,
            true
          )
          const snap = snapValue(
            primary.start! + delta,
            candidates,
            adaptiveGridMs(pps),
            pxToMs(7, pps)
          )
          if (snap.snapped) delta = snap.target! - primary.start!
        }
        let minStart = Infinity
        let maxEnd = -Infinity
        base.forEach(b => {
          if (b.start === null) return
          minStart = Math.min(minStart, b.start)
          maxEnd = Math.max(maxEnd, b.end ?? b.start + 1000)
        })
        if (!Number.isFinite(minStart)) return
        const limit = durationMs > 0 ? durationMs : totalMs
        delta = Math.max(-minStart, Math.min(limit - maxEnd, delta))
        const updates = [...base.entries()].map(([id, b]) => ({
          id,
          startMs: b.start === null ? null : Math.round(b.start + delta),
          endMs: b.end === null ? null : Math.round(b.end + delta)
        }))
        if (ripple) {
          // Ripple: desplaza en bloque todo lo que empieza tras el fin del
          // conjunto arrastrado, conservando las distancias relativas.
          let rippleFrom = -Infinity
          base.forEach(b => {
            if (b.start === null) return
            rippleFrom = Math.max(rippleFrom, b.end ?? b.start)
          })
          if (Number.isFinite(rippleFrom)) {
            allBase.forEach((b, id) => {
              if (effectiveIds.includes(id)) return
              if (b.start === null || b.start < rippleFrom) return
              updates.push({
                id,
                startMs: Math.round(b.start + delta),
                endMs: b.end === null ? null : Math.round(b.end + delta)
              })
            })
          }
        }
        store.setLineTimesMany(updates, true)
        moved = true
      },
      () => {
        store.endGesture()
        if (!moved) {
          audioEngine.seekToMs(
            Math.max(0, primary.start! + opts.globalOffset)
          )
        }
      }
    )
  }

  const onTrimDown = (
    e: ReactPointerEvent,
    line: Line,
    edge: 'start' | 'end'
  ): void => {
    if (e.button !== 0) return
    if (line.startMs === null) return
    e.stopPropagation()
    e.preventDefault()
    const start = line.startMs
    const end = line.endMs ?? start + opts.defaultDuration
    const startX = e.clientX
    const store = useProjectStore.getState()
    const candidates = collectSnapCandidates(store.project.lines, [line.id], true)
    store.beginGesture()
    startDrag(
      e,
      ev => {
        let ms =
          (edge === 'start' ? start : end) + pxToMs(ev.clientX - startX, pps)
        if (opts.snap) {
          const snap = snapValue(
            ms,
            candidates,
            adaptiveGridMs(pps),
            pxToMs(7, pps)
          )
          if (snap.snapped) ms = snap.target ?? ms
        }
        store.resizeLine(line.id, edge, ms, durationMs || totalMs)
      },
      () => store.endGesture()
    )
  }

  const wordBounds = (line: Line): { min: number; max: number } => ({
    min: line.startMs ?? 0,
    max: line.endMs ?? (durationMs > 0 ? durationMs : totalMs)
  })

  const onWordDown = (
    e: ReactPointerEvent,
    line: Line,
    word: Word,
    endMs: number
  ): void => {
    if (e.button !== 0) return
    if (word.startMs === null) return
    e.stopPropagation()
    e.preventDefault()
    const ui = useUiStore.getState()
    ui.selectWord(line.id, word.id)
    ui.setActiveLine(line.id)
    const start = word.startMs
    const end = Math.max(start + WORD_MIN_MS, endMs)
    const span = end - start
    const startX = e.clientX
    const store = useProjectStore.getState()
    const candidates = collectSnapCandidates(store.project.lines, [line.id], true)
    const bounds = wordBounds(line)
    // Si la palabra no cabe en el rango de la línea (datos descuadrados),
    // no la dejamos saltar: se queda donde está y solo puede recortarse.
    const rawMaxStart = bounds.max - span
    const maxStart = rawMaxStart >= start ? rawMaxStart : start
    let moved = false
    store.beginGesture()
    startDrag(
      e,
      ev => {
        let delta = pxToMs(ev.clientX - startX, pps)
        if (opts.snap) {
          const snap = snapValue(
            start + delta,
            candidates,
            adaptiveGridMs(pps),
            pxToMs(6, pps)
          )
          if (snap.snapped) delta = (snap.target ?? start + delta) - start
        }
        const nextStart = clamp(Math.round(start + delta), bounds.min, maxStart)
        const d = nextStart - start
        store.setWordTimes(
          line.id,
          word.id,
          nextStart,
          Math.round(end + d),
          true
        )
        moved = true
      },
      () => {
        store.endGesture()
        if (!moved) seekTo(Math.max(0, start + opts.globalOffset))
      }
    )
  }

  const onWordTrimDown = (
    e: ReactPointerEvent,
    line: Line,
    word: Word,
    edge: 'start' | 'end',
    endMs: number
  ): void => {
    if (e.button !== 0) return
    if (word.startMs === null) return
    e.stopPropagation()
    e.preventDefault()
    const start = word.startMs
    const end = Math.max(start + WORD_MIN_MS, endMs)
    const startX = e.clientX
    const store = useProjectStore.getState()
    const candidates = collectSnapCandidates(store.project.lines, [line.id], true)
    const bounds = wordBounds(line)
    store.beginGesture()
    startDrag(
      e,
      ev => {
        let ms =
          (edge === 'start' ? start : end) + pxToMs(ev.clientX - startX, pps)
        if (opts.snap) {
          const snap = snapValue(
            ms,
            candidates,
            adaptiveGridMs(pps),
            pxToMs(6, pps)
          )
          if (snap.snapped) ms = snap.target ?? ms
        }
        if (edge === 'start') {
          const nextStart = clamp(
            Math.round(ms),
            bounds.min,
            end - WORD_MIN_MS
          )
          store.setWordTimes(line.id, word.id, nextStart, end)
        } else {
          const nextEnd = clamp(
            Math.round(ms),
            start + WORD_MIN_MS,
            bounds.max
          )
          store.setWordTimes(line.id, word.id, start, nextEnd)
        }
      },
      () => store.endGesture()
    )
  }

  const onLetterDown = (
    e: ReactPointerEvent,
    line: Line,
    word: Word,
    index: number,
    ms: number
  ): void => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const ui = useUiStore.getState()
    ui.selectWord(line.id, word.id, index)
    ui.setActiveLine(line.id)
    const startX = e.clientX
    const store = useProjectStore.getState()
    store.beginGesture()
    startDrag(
      e,
      ev => {
        const next = Math.max(0, Math.round(ms + pxToMs(ev.clientX - startX, pps)))
        store.setLetterTime(line.id, word.id, index, next)
      },
      () => store.endGesture()
    )
  }

  const selectForMenu = (line: Line): void => {
    const ui = useUiStore.getState()
    ui.selectLine(line.id)
    ui.setActiveLine(line.id)
    ui.consumeReveal()
  }

  const colorMenu = (line: Line): ReactElement => {
    const manual = normalizeTagColor(line.color)
    const isOff = !manual && line.colorMode === 'off'
    const effective = tagColors.get(line.id) ?? null
    return (
      <ContextMenu.Sub>
        <ContextMenu.SubTrigger
          className="menu-item menu-sub-trigger"
          disabled={!line.text.trim()}
        >
          <span className="check">
            {effective ? (
              <Tag size={12} style={{ color: effective }} />
            ) : isOff ? (
              <Ban size={12} />
            ) : null}
          </span>
          <span>Etiqueta de color</span>
          <ChevronRight size={12} className="sub-chevron" />
        </ContextMenu.SubTrigger>
        <ContextMenu.Portal>
          <ContextMenu.SubContent
            className="menu-content menu-sub-content menu-color-content"
            sideOffset={6}
            alignOffset={-4}
          >
            <div className="menu-color-grid">
              {TAG_COLORS.map(c => {
                const active = manual === c.value.toLowerCase()
                return (
                  <ContextMenu.Item
                    key={c.id}
                    className={`menu-color-cell ${active ? 'active' : ''}`}
                    title={c.name}
                    style={{
                      background: c.value,
                      color: readableTextColor(c.value)
                    }}
                    onSelect={() => {
                      selectForMenu(line)
                      setLineColorAt(line.id, c.value)
                    }}
                  >
                    {active ? <Check size={12} /> : null}
                  </ContextMenu.Item>
                )
              })}
            </div>
            <ContextMenu.Separator className="menu-sep" />
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                setLineColorAt(line.id, null, 'auto')
              }}
            >
              <span className="check">
                {!manual && !isOff ? <Check size={12} /> : null}
              </span>
              <span>Automático</span>
            </ContextMenu.Item>
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                setLineColorAt(line.id, null, 'off')
              }}
            >
              <span className="check">{isOff ? <Check size={12} /> : null}</span>
              <span>Sin color</span>
            </ContextMenu.Item>
          </ContextMenu.SubContent>
        </ContextMenu.Portal>
      </ContextMenu.Sub>
    )
  }

  const addLineAt = (ms: number): void => {
    const store = useProjectStore.getState()
    const id = store.addLine(Math.round(ms))
    const ui = useUiStore.getState()
    ui.selectLine(id)
    ui.setActiveLine(id)
    toast('Línea añadida en ' + msToDisplay(ms))
  }

  /* ---------------- datos visibles ---------------- */
  const lineClips = project.lines.map(line => {
    if (line.startMs === null) return null
    const start = line.startMs
    const end = line.endMs ?? start + opts.defaultDuration
    if (end < fromMs || start > toMs) return null
    const left = msToPx(start, pps)
    const width = Math.max(3, msToPx(Math.max(0, end - start), pps))
    const selected = selection.includes(line.id)
    const tag = tagColors.get(line.id) ?? null
    return (
      <ContextMenu.Root key={line.id}>
        <ContextMenu.Trigger asChild>
          <div
            className={`clip ${selected ? 'selected' : ''} ${
              line.id === liveId ? 'active' : ''
            } ${tag ? 'tagged' : ''}`}
            style={{
              left,
              width,
              ...(tag
                ? ({
                    '--tag': tag,
                    '--tag-fg': readableTextColor(tag)
                  } as CSSProperties)
                : {})
            }}
            onPointerDown={e => onClipDown(e, line)}
            onDoubleClick={e => {
              e.stopPropagation()
              seekTo(Math.max(0, start + opts.globalOffset))
              useUiStore.getState().selectLine(line.id)
            }}
            title={line.text || '(línea vacía)'}
          >
            <span className="clip-text">{line.text || '—'}</span>
            {width > 120 ? (
              <span className="clip-time">{msToShort(start)}</span>
            ) : null}
            <span
              className="handle start"
              onPointerDown={e => onTrimDown(e, line, 'start')}
            />
            <span
              className="handle end"
              onPointerDown={e => onTrimDown(e, line, 'end')}
            />
          </div>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className="menu-content">
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => seekTo(Math.max(0, start + opts.globalOffset))}
            >
              Ir al inicio
            </ContextMenu.Item>
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                setStartAtPlayhead()
              }}
            >
              Marcar inicio en el playhead
            </ContextMenu.Item>
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                setEndAtPlayhead()
              }}
            >
              Marcar fin en el playhead
            </ContextMenu.Item>
            <ContextMenu.Separator className="menu-sep" />
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                splitAtPlayhead()
              }}
            >
              Dividir en el playhead
            </ContextMenu.Item>
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                duplicateSelected()
              }}
            >
              Duplicar
            </ContextMenu.Item>
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                copySelectedLines()
              }}
            >
              <Copy size={12} />
              Copiar línea
            </ContextMenu.Item>
            {colorMenu(line)}
            <ContextMenu.Item
              className="menu-item"
              onSelect={() => {
                selectForMenu(line)
                clearLineSyncAt(line.id)
              }}
            >
              Limpiar sincronización
            </ContextMenu.Item>
            <ContextMenu.Separator className="menu-sep" />
            <ContextMenu.Item
              className="menu-item"
              style={{ color: 'var(--danger)' }}
              onSelect={() => {
                selectForMenu(line)
                deleteSelected()
              }}
            >
              Eliminar
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    )
  })

  const wordClips: ReactElement[] = []
  const letterMarks: ReactElement[] = []
  for (const line of project.lines) {
    for (const word of line.words) {
      if (word.startMs === null) continue
      const next = line.words[line.words.indexOf(word) + 1]
      const end =
        effectiveWordEnd(word, next, line, opts.defaultDuration) ??
        word.startMs + 300
      if (end >= fromMs && word.startMs <= toMs) {
        const left = msToPx(word.startMs, pps)
        const width = Math.max(3, msToPx(Math.max(0, end - word.startMs), pps))
        const selected =
          selectedWord?.lineId === line.id && selectedWord.wordId === word.id
        const tag = tagColors.get(line.id) ?? null
        wordClips.push(
          <div
            key={'w' + word.id}
            className={`word-clip synced ${selected ? 'selected' : ''} ${
              tag ? 'tagged' : ''
            }`}
            style={{
              left,
              width,
              ...(tag
                ? ({
                    '--tag': tag,
                    '--tag-fg': readableTextColor(tag)
                  } as CSSProperties)
                : {})
            }}
            title={`${word.word} · ${msToDisplay(word.startMs)}`}
            onPointerDown={e => onWordDown(e, line, word, end)}
            onContextMenu={() => {
              wordMenuRef.current = { lineId: line.id, wordId: word.id }
              setWordMenu({ lineId: line.id, wordId: word.id })
              useUiStore.getState().selectWord(line.id, word.id)
            }}
          >
            {width > 28 ? word.word : ''}
            {width >= 16 ? (
              <>
                <span
                  className="handle start"
                  onPointerDown={e =>
                    onWordTrimDown(e, line, word, 'start', end)
                  }
                />
                <span
                  className="handle end"
                  onPointerDown={e =>
                    onWordTrimDown(e, line, word, 'end', end)
                  }
                />
              </>
            ) : null}
          </div>
        )
      }
      if (word.letters) {
        word.letters.forEach((letter, i) => {
          if (letter.ms === null) return
          if (letter.ms < fromMs || letter.ms > toMs) return
          const left = msToPx(letter.ms, pps)
          const selected =
            selectedWord?.lineId === line.id &&
            selectedWord.wordId === word.id &&
            selectedWord.letterIndex === i
          const tag = tagColors.get(line.id) ?? null
          const tagStyle = tag
            ? ({
                '--tag': tag,
                '--tag-fg': readableTextColor(tag)
              } as CSSProperties)
            : {}
          const openLetterMenu = (): void => {
            letterMenuRef.current = {
              lineId: line.id,
              wordId: word.id,
              letterIndex: i
            }
            setLetterMenu({
              lineId: line.id,
              wordId: word.id,
              letterIndex: i
            })
            useUiStore.getState().selectWord(line.id, word.id, i)
          }
          if (pps >= 240) {
            letterMarks.push(
              <div
                key={`l${word.id}-${i}`}
                className={`letter-chip-tl ${selected ? 'selected' : ''} ${
                  tag ? 'tagged' : ''
                }`}
                style={{ left, ...tagStyle, ...(selected ? { color: '#fff' } : {}) }}
                title={`${letter.ch} · ${msToDisplay(letter.ms)}`}
                onPointerDown={e => onLetterDown(e, line, word, i, letter.ms!)}
                onContextMenu={openLetterMenu}
              >
                {letter.ch === ' ' ? '␣' : letter.ch}
              </div>
            )
          } else {
            letterMarks.push(
              <div
                key={`l${word.id}-${i}`}
                className={`letter-mark ${selected ? 'selected' : ''} ${
                  tag ? 'tagged' : ''
                }`}
                style={{ left, ...tagStyle }}
                title={`${letter.ch} · ${msToDisplay(letter.ms)}`}
                onPointerDown={e => onLetterDown(e, line, word, i, letter.ms!)}
                onContextMenu={openLetterMenu}
              />
            )
          }
        })
      }
    }
  }

  const rulerTicks: ReactElement[] = []
  const majorStart = Math.ceil(fromMs / steps.major) * steps.major
  for (let t = majorStart, i = 0; t <= toMs && i < 900; t += steps.major, i++) {
    rulerTicks.push(
      <div
        key={'M' + t}
        className="ruler-tick major"
        style={{ left: msToPx(t, pps) }}
      />
    )
    rulerTicks.push(
      <div
        key={'L' + t}
        className="ruler-label"
        style={{ left: msToPx(t, pps) }}
      >
        {msToShort(t)}
      </div>
    )
  }
  const minorStart = Math.ceil(fromMs / steps.minor) * steps.minor
  for (let t = minorStart, i = 0; t <= toMs && i < 4000; t += steps.minor, i++) {
    if (t % steps.major === 0) continue
    rulerTicks.push(
      <div
        key={'m' + t}
        className="ruler-tick minor"
        style={{ left: msToPx(t, pps) }}
      />
    )
  }

  const loopA = useTransportStore(s => s.loopA)
  const loopB = useTransportStore(s => s.loopB)
  const loopOn = useTransportStore(s => s.loopOn)
  const loopLeft =
    loopA !== null && loopB !== null
      ? Math.min(msToPx(loopA, pps), msToPx(loopB, pps))
      : 0
  const loopWidth =
    loopA !== null && loopB !== null
      ? Math.abs(msToPx(loopB, pps) - msToPx(loopA, pps))
      : 0

  const laneStyle = {
    width: laneWidth,
    '--grid': `${gridPx}px`
  } as CSSProperties

  const syncedLines = project.lines.filter(l => l.startMs !== null).length
  const syncedWords = project.lines.reduce(
    (n, l) => n + l.words.filter(w => w.startMs !== null).length,
    0
  )
  const syncedLetters = project.lines.reduce(
    (n, l) =>
      n +
      l.words.reduce(
        (m, w) => m + (w.letters?.filter(x => x.ms !== null).length ?? 0),
        0
      ),
    0
  )

  const trackLabel = (
    id: TrackId,
    name: string,
    detail: string,
    icon: ReactElement,
    color: string
  ): ReactElement => {
    const isCollapsed = project.view.collapsedTracks.includes(id)
    return (
      <div className="tl-label">
        <span className="swatch" style={{ background: color }} />
        {icon}
        <span className="tname">
          <b>{name}</b>
          <span>{detail}</span>
        </span>
        <button
          className="mini-eye"
          title={isCollapsed ? 'Mostrar pista' : 'Ocultar pista'}
          onClick={() => useProjectStore.getState().toggleTrack(id)}
        >
          {isCollapsed ? <EyeOff size={11} /> : <Eye size={11} />}
        </button>
      </div>
    )
  }

  const isCollapsed = (id: TrackId): boolean =>
    project.view.collapsedTracks.includes(id)

  return (
    <section className="timeline" style={{ height }}>
      <div className="tl-resize" onPointerDown={onResizeDown} title="Redimensionar" />
      <header className="tl-head">
        <div className="tl-title">
          <Clock size={12} />
          Línea de tiempo
        </div>
        <div className="tl-head-actions">
          <button
            className={`tl-toggle ${opts.snap ? 'on' : ''}`}
            onClick={toggleSnap}
            title="Imán / snap (S)"
          >
            <Magnet size={12} />
            Snap
          </button>
          <button
            className={`tl-toggle ${opts.followPlayhead ? 'on' : ''}`}
            onClick={toggleFollow}
            title="Seguir cursor y selección"
          >
            <LocateFixed size={12} />
            Seguir
          </button>
          <div className="tl-zoom">
            <button
              className="icon-btn"
              title="Alejar (−)"
              onClick={() => applyZoom(0.8)}
            >
              <ZoomOut size={13} />
            </button>
            <span className="level">{Math.round(pps)} px/s</span>
            <button
              className="icon-btn"
              title="Acercar (+)"
              onClick={() => applyZoom(1.25)}
            >
              <ZoomIn size={13} />
            </button>
            <button className="icon-btn" title="Ajustar (F)" onClick={fit}>
              <Maximize2 size={12} />
            </button>
          </div>
        </div>
      </header>

      <div className="tl-scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="tl-inner" style={{ width: LABEL_W + laneWidth }}>
          <div className="tl-row ruler">
            <div className="tl-label ruler-head">Tiempo</div>
            <div
              className="tl-lane ruler-lane"
              style={{ width: laneWidth }}
              onPointerDown={onRulerDown}
            >
              {rulerTicks}
              {loopA !== null && loopB !== null ? (
                <div
                  className={`loop-region ${loopOn ? 'on' : ''}`}
                  style={{ left: loopLeft, width: loopWidth }}
                />
              ) : null}
              {loopA !== null ? (
                <div
                  className="loop-flag"
                  style={{ left: msToPx(loopA, pps) }}
                  title={'Loop A: ' + msToDisplay(loopA)}
                  onPointerDown={e => onLoopDrag(e, 'a')}
                >
                  A
                </div>
              ) : null}
              {loopB !== null ? (
                <div
                  className="loop-flag b"
                  style={{ left: msToPx(loopB, pps) }}
                  title={'Loop B: ' + msToDisplay(loopB)}
                  onPointerDown={e => onLoopDrag(e, 'b')}
                >
                  B
                </div>
              ) : null}
              <div
                className="ph-handle"
                style={{ left: msToPx(currentMs, pps) }}
                title={msToDisplay(currentMs)}
                onPointerDown={onPlayheadDown}
              />
            </div>
          </div>

          {/* Audio */}
          <div
            className={`tl-row ${isCollapsed('audio') ? 'collapsed' : ''}`}
            style={{ height: isCollapsed('audio') ? 23 : ROW_H.audio }}
          >
            {trackLabel(
              'audio',
              'Audio',
              durationMs > 0 ? msToShort(durationMs) : 'sin cargar',
              <Music size={11} />,
              '#0d99ff'
            )}
            <div
              className="tl-lane audio"
              style={laneStyle}
              onPointerDown={e => {
                if (e.button === 0) seekAt(e.clientX)
              }}
            >
              {!isCollapsed('audio') ? (
                peaks.length ? (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: msToPx(scrollMs, pps),
                      width: laneViewW
                    }}
                  >
                    <Waveform
                      peaks={peaks}
                      durationMs={durationMs}
                      pxPerSecond={pps}
                      offsetMs={scrollMs}
                      width={laneViewW}
                      height={ROW_H.audio - 2}
                      currentMs={currentMs}
                    />
                  </div>
                ) : (
                  <div className="wf-empty">
                    <Music size={13} />
                    Carga un audio para ver la forma de onda
                  </div>
                )
              ) : null}
            </div>
          </div>

          {/* Líneas */}
          <ContextMenu.Root>
            <ContextMenu.Trigger asChild>
              <div
                className={`tl-row ${isCollapsed('lines') ? 'collapsed' : ''}`}
                style={{ height: isCollapsed('lines') ? 23 : ROW_H.lines }}
              >
                {trackLabel(
                  'lines',
                  'Líneas',
                  `${syncedLines}/${project.lines.length}`,
                  <span style={{ width: 11 }} />,
                  '#2f6f9e'
                )}
                <div
                  className="tl-lane lines"
                  style={laneStyle}
                  onPointerDown={e => {
                    if (e.button === 0) seekAt(e.clientX)
                  }}
                  onContextMenu={e => {
                    laneMenuMs.current = msFromClientX(e.clientX)
                  }}
                >
                  {!isCollapsed('lines') ? lineClips : null}
                </div>
              </div>
            </ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Content className="menu-content">
                <ContextMenu.Item
                  className="menu-item"
                  onSelect={() => addLineAt(laneMenuMs.current)}
                >
                  <Plus size={12} />
                  Añadir línea aquí
                </ContextMenu.Item>
                <ContextMenu.Item
                  className="menu-item"
                  disabled={!lineClipboard.length}
                  onSelect={() => pasteLinesAt(laneMenuMs.current)}
                >
                  <ClipboardPaste size={12} />
                  Pegar aquí
                </ContextMenu.Item>
                <ContextMenu.Item
                  className="menu-item"
                  onSelect={splitAtPlayhead}
                >
                  <Scissors size={12} />
                  Dividir en el playhead
                </ContextMenu.Item>
                <ContextMenu.Item
                  className="menu-item"
                  onSelect={() => audioEngine.seekToMs(laneMenuMs.current)}
                >
                  Ir a este punto
                </ContextMenu.Item>
              </ContextMenu.Content>
            </ContextMenu.Portal>
          </ContextMenu.Root>

          {/* Palabras */}
          <div
            className={`tl-row ${isCollapsed('words') ? 'collapsed' : ''}`}
            style={{ height: isCollapsed('words') ? 23 : ROW_H.words }}
          >
            {trackLabel(
              'words',
              'Palabras',
              `${syncedWords}`,
              <span style={{ width: 11 }} />,
              '#7a8cff'
            )}
            <ContextMenu.Root
              onOpenChange={open => {
                if (!open) {
                  wordMenuRef.current = null
                  setWordMenu(null)
                }
              }}
            >
              <ContextMenu.Trigger asChild>
                <div
                  className="tl-lane words"
                  style={laneStyle}
                  onPointerDown={e => {
                    if (e.button === 0) seekAt(e.clientX)
                  }}
                  onContextMenu={e => {
                    if (!wordMenuRef.current) e.preventDefault()
                  }}
                >
                  {!isCollapsed('words') ? wordClips : null}
                </div>
              </ContextMenu.Trigger>
              <ContextMenu.Portal>
                <ContextMenu.Content className="menu-content">
                  {wordMenu
                    ? (() => {
                        const line = project.lines.find(
                          l => l.id === wordMenu.lineId
                        )
                        if (!line) return null
                        return (
                          <>
                            <ContextMenu.Item
                              className="menu-item"
                              onSelect={() =>
                                clearWordSyncAt(
                                  wordMenu.lineId,
                                  wordMenu.wordId
                                )
                              }
                            >
                              Limpiar sincronización de palabra
                            </ContextMenu.Item>
                            <ContextMenu.Separator className="menu-sep" />
                            {colorMenu(line)}
                          </>
                        )
                      })()
                    : null}
                </ContextMenu.Content>
              </ContextMenu.Portal>
            </ContextMenu.Root>
          </div>

          {/* Letras */}
          <div
            className={`tl-row ${isCollapsed('letters') ? 'collapsed' : ''}`}
            style={{ height: isCollapsed('letters') ? 23 : ROW_H.letters }}
          >
            {trackLabel(
              'letters',
              'Letras',
              `${syncedLetters}`,
              <span style={{ width: 11 }} />,
              '#ffb020'
            )}
            <ContextMenu.Root
              onOpenChange={open => {
                if (!open) {
                  letterMenuRef.current = null
                  setLetterMenu(null)
                }
              }}
            >
              <ContextMenu.Trigger asChild>
                <div
                  className="tl-lane letters"
                  style={laneStyle}
                  onPointerDown={e => {
                    if (e.button === 0) seekAt(e.clientX)
                  }}
                  onContextMenu={e => {
                    if (!letterMenuRef.current) e.preventDefault()
                  }}
                >
                  {!isCollapsed('letters') ? letterMarks : null}
                </div>
              </ContextMenu.Trigger>
              <ContextMenu.Portal>
                <ContextMenu.Content className="menu-content">
                  {letterMenu
                    ? (() => {
                        const line = project.lines.find(
                          l => l.id === letterMenu.lineId
                        )
                        if (!line) return null
                        return (
                          <>
                            <ContextMenu.Item
                              className="menu-item"
                              onSelect={() =>
                                clearLetterSyncAt(
                                  letterMenu.lineId,
                                  letterMenu.wordId,
                                  letterMenu.letterIndex
                                )
                              }
                            >
                              Limpiar sincronización de letra
                            </ContextMenu.Item>
                            <ContextMenu.Separator className="menu-sep" />
                            {colorMenu(line)}
                          </>
                        )
                      })()
                    : null}
                </ContextMenu.Content>
              </ContextMenu.Portal>
            </ContextMenu.Root>
          </div>

          {!project.lines.length && !durationMs ? (
            <div className="tl-hint">
              <div className="box">
                <b>La línea de tiempo está vacía</b>
                Carga un audio e importa la letra para comenzar.
              </div>
            </div>
          ) : null}

          <div
            className="playhead"
            style={{ left: LABEL_W + msToPx(currentMs, pps) }}
          >
            <div className="ph-line" />
          </div>
        </div>
      </div>

      <footer className="tl-foot">
        <span className="dot on" />
        <span className="mono">{msToDisplay(currentMs)}</span>
        <span className="sep" />
        <span>
          A{' '}
          <b className="mono">
            {loopA !== null ? msToShort(loopA) : '—'}
          </b>{' '}
          · B{' '}
          <b className="mono">
            {loopB !== null ? msToShort(loopB) : '—'}
          </b>{' '}
          {loopOn ? <span style={{ color: 'var(--warn)' }}>ON</span> : null}
        </span>
        <span className="sep" />
        <span>
          Selección <b>{selection.length}</b>
        </span>
        {activeLineId ? (
          <>
            <span className="sep" />
            <span>Línea activa</span>
          </>
        ) : null}
        <span className="spacer" />
        <span>Rueda: scroll · Ctrl+rueda: zoom · Arrastra clips para mover</span>
      </footer>
    </section>
  )
}
