import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import type { Peak } from '../../../../core/audio-engine'
import { pxToMs } from '../../../../core/timeline-math'

interface Props {
  peaks: Peak[]
  durationMs: number
  pxPerSecond: number
  offsetMs: number
  width: number
  height: number
  currentMs: number
}

export function Waveform({
  peaks,
  durationMs,
  pxPerSecond,
  offsetMs,
  width,
  height,
  currentMs
}: Props): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || width <= 0 || height <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const center = height / 2
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.fillRect(0, center, width, 1)

    if (!peaks.length || durationMs <= 0) return
    const amp = center - 4
    const stepMs = pxToMs(1, pxPerSecond)
    const count = peaks.length

    for (let x = 0; x < width; x++) {
      const t = offsetMs + x * stepMs
      if (t < 0 || t > durationMs) continue
      const idx = Math.min(count - 1, Math.floor((t / durationMs) * count))
      const peak = peaks[idx]
      if (!peak) continue
      const top = center - peak.max * amp
      const bottom = center - peak.min * amp
      ctx.fillStyle =
        t <= currentMs ? 'rgba(60, 168, 255, 0.92)' : 'rgba(47, 111, 158, 0.72)'
      ctx.fillRect(x, top, 1, Math.max(1, bottom - top))
    }

    // Línea de reproducción local (por si el playhead está fuera de vista)
    const playX = ((currentMs - offsetMs) / 1000) * pxPerSecond
    if (playX >= 0 && playX <= width) {
      ctx.fillStyle = 'rgba(13,153,255,0.5)'
      ctx.fillRect(playX, 0, 1, height)
    }
  }, [peaks, durationMs, pxPerSecond, offsetMs, width, height, currentMs])

  return (
    <canvas
      ref={ref}
      className="wf-canvas"
      style={{ width, height, left: 0 }}
    />
  )
}
