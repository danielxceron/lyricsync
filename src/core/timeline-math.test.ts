import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  adaptiveGridMs,
  clamp,
  collectSnapCandidates,
  contentWidth,
  fitZoom,
  moveRange,
  msToPx,
  pxToMs,
  resizeRange,
  rulerSteps,
  snapValue,
  splitLineAt,
  visibleRange,
  zoomAt
} from './timeline-math'
import { buildLine, makeWord } from './parsers'

test('conversion ms <-> px', () => {
  assert.equal(msToPx(1000, 100), 100)
  assert.equal(pxToMs(100, 100), 1000)
  assert.equal(msToPx(500, 90), 45)
  assert.equal(pxToMs(45, 90), 500)
})

test('clamp', () => {
  assert.equal(clamp(5, 0, 10), 5)
  assert.equal(clamp(-5, 0, 10), 0)
  assert.equal(clamp(15, 0, 10), 10)
})

test('zoomAt mantiene el ancla bajo el cursor', () => {
  const view = { pxPerSecond: 100, scrollMs: 1000 }
  const anchorPx = 200
  const next = zoomAt(view, 2, anchorPx)
  assert.equal(next.pxPerSecond, 200)
  assert.equal(next.scrollMs, 2000)
  const before = view.scrollMs + pxToMs(anchorPx, view.pxPerSecond)
  const after = next.scrollMs + pxToMs(anchorPx, next.pxPerSecond)
  assert.equal(before, after)
})

test('zoomAt respeta limites', () => {
  assert.equal(zoomAt({ pxPerSecond: 100, scrollMs: 0 }, 100, 0).pxPerSecond, 4000)
  assert.equal(zoomAt({ pxPerSecond: 100, scrollMs: 0 }, 0.0001, 0).pxPerSecond, 4)
})

test('fitZoom ajusta la duracion al ancho', () => {
  assert.equal(fitZoom(60000, 600), 10)
  assert.equal(fitZoom(0, 600), 90)
  assert.equal(fitZoom(60000, 0), 90)
})

test('contentWidth incluye padding', () => {
  assert.equal(contentWidth(60000, 100), msToPx(64000, 100))
})

test('adaptiveGridMs y rulerSteps', () => {
  assert.equal(adaptiveGridMs(90), 100)
  assert.equal(adaptiveGridMs(10), 1000)
  assert.equal(adaptiveGridMs(400), 20)
  const steps = rulerSteps(90)
  assert.equal(steps.minor, 100)
  assert.equal(steps.major, 1000)
})

test('snapValue elige el candidato mas cercano dentro del umbral', () => {
  assert.deepEqual(snapValue(980, [1000, 2000], null, 40), {
    value: 1000,
    snapped: true,
    target: 1000
  })
  assert.deepEqual(snapValue(900, [1000, 2000], null, 40), {
    value: 900,
    snapped: false,
    target: null
  })
})

test('snapValue usa la rejilla cuando esta mas cerca', () => {
  assert.deepEqual(snapValue(1030, [], 100, 40), {
    value: 1000,
    snapped: true,
    target: 1000
  })
  assert.deepEqual(snapValue(1020, [1025], 100, 40), {
    value: 1025,
    snapped: true,
    target: 1025
  })
})

test('moveRange conserva duracion y limita a los extremos', () => {
  assert.deepEqual(moveRange(1000, 3000, 500, 10000), {
    startMs: 1500,
    endMs: 3500
  })
  assert.deepEqual(moveRange(1000, 3000, -5000, 10000), {
    startMs: 0,
    endMs: 2000
  })
  assert.deepEqual(moveRange(8000, 10000, 5000, 10000), {
    startMs: 8000,
    endMs: 10000
  })
})

test('resizeRange respeta duracion minima y limites', () => {
  assert.deepEqual(resizeRange(1000, 3000, 'start', 1500), {
    startMs: 1500,
    endMs: 3000
  })
  assert.deepEqual(resizeRange(1000, 3000, 'start', 5000), {
    startMs: 2920,
    endMs: 3000
  })
  assert.deepEqual(resizeRange(1000, 3000, 'end', 500), {
    startMs: 1000,
    endMs: 1080
  })
  assert.deepEqual(resizeRange(1000, 3000, 'end', 12000, 80, 10000), {
    startMs: 1000,
    endMs: 10000
  })
})

test('collectSnapCandidates excluye seleccionados e incluye palabras', () => {
  const a = buildLine('a', 1000, 2000)
  const b = buildLine('b', 3000, 4000)
  b.words[0] = makeWord('b', 3100, 3500)
  assert.deepEqual(collectSnapCandidates([a, b], [b.id]), [1000, 2000])
  assert.deepEqual(collectSnapCandidates([a, b], [], true), [1000, 2000, 3000, 4000, 3100, 3500])
})

test('visibleRange incluye margen', () => {
  assert.deepEqual(visibleRange(1000, 800, 100, 240), { fromMs: 0, toMs: 11400 })
})

test('splitLineAt parte por palabras sincronizadas', () => {
  const line = buildLine('uno dos tres cuatro', 0, 4000)
  line.words[0] = makeWord('uno', 0, 500)
  line.words[1] = makeWord('dos', 500, 1000)
  line.words[2] = makeWord('tres', 2000, 2500)
  line.words[3] = makeWord('cuatro', 3000, 4000)
  const res = splitLineAt(line, 2000)
  assert.ok(res)
  assert.equal(res.left.text, 'uno dos')
  assert.equal(res.left.startMs, 0)
  assert.equal(res.left.endMs, 2000)
  assert.equal(res.right.text, 'tres cuatro')
  assert.equal(res.right.startMs, 2000)
  assert.equal(res.right.endMs, 4000)
})

test('splitLineAt rechaza cortes fuera de rango', () => {
  const line = buildLine('uno dos', 0, 1000)
  assert.equal(splitLineAt(line, 0), null)
  assert.equal(splitLineAt(line, 1000), null)
  assert.equal(splitLineAt(buildLine('x', null, null), 500), null)
})
