import assert from 'node:assert/strict'
import { test } from 'vitest'
import { findActiveLineIdx, letterProgress, wordState } from './karaoke'
import { buildLine, makeWord } from './parsers'
import type { Letter, Word } from '../shared/types'

function word(letters: Letter[]): Word {
  const w = makeWord('hola')
  w.letters = letters
  return w
}

function L(ms: number | null): Letter {
  return { ch: 'x', ms, endMs: null }
}

function LE(ms: number | null, endMs: number | null): Letter {
  return { ch: 'x', ms, endMs }
}

test('letterProgress: rampa lenta en la ultima letra hacia el fin de palabra', () => {
  const w = word([L(1000), L(1100), L(1200), L(1300)])
  const wE = 2300
  assert.equal(letterProgress(w, 500, 0, wE), 0)
  assert.equal(letterProgress(w, 1000, 0, wE), 0)
  assert.equal(letterProgress(w, 1300, 0, wE), 75)
  assert.equal(letterProgress(w, 1800, 0, wE), 87.5)
  assert.equal(letterProgress(w, 2100, 0, wE), 95)
  assert.equal(letterProgress(w, 2300, 0, wE), 100)
  assert.equal(letterProgress(w, 5000, 0, wE), 100)
})

test('letterProgress: sin wE conserva el comportamiento anterior', () => {
  const w = word([L(1000), L(1100), L(1200), L(1300)])
  assert.equal(letterProgress(w, 999), 0)
  assert.equal(letterProgress(w, 1000), 0)
  assert.equal(letterProgress(w, 1100), 25)
  assert.equal(letterProgress(w, 1300), 100)
  assert.equal(letterProgress(w, 2000), 100)
})

test('letterProgress: letra unica marcada sin wE se frena en su fraccion', () => {
  const w = word([L(1000), L(null), L(null), L(null)])
  assert.equal(letterProgress(w, 1000), 25)
  assert.equal(letterProgress(w, 999), 0)
  assert.equal(letterProgress(w, 2000), 25)
})

test('letterProgress: interpola entre letras marcadas', () => {
  const w = word([L(null), L(100), L(null), L(500)])
  assert.equal(letterProgress(w, 100), 25)
  assert.equal(letterProgress(w, 300), 50)
  assert.equal(letterProgress(w, 500), 100)
  assert.equal(letterProgress(w, 600), 100)
})

test('letterProgress: sosten manual (endMs) corta la rampa en el corte', () => {
  const w = word([L(1000), L(1100), L(1200), LE(1300, 2100)])
  const wE = 5000
  assert.equal(letterProgress(w, 1300, 0, wE), 75)
  assert.equal(letterProgress(w, 1600, 0, wE), 84.375)
  assert.equal(letterProgress(w, 2100, 0, wE), 100)
  assert.equal(letterProgress(w, 3000, 0, wE), 100)
})

test('letterProgress: offset equivale a letras pre-desplazadas', () => {
  const w = word([L(1000), L(1100), L(1200), L(1300)])
  const shifted = word([L(1100), L(1200), L(1300), L(1400)])
  const wE = 2300
  assert.equal(
    letterProgress(w, 1800, 100, wE + 100),
    letterProgress(shifted, 1800, 0, wE + 100)
  )
})

test('letterProgress: marca parcial con wE rellena el resto despacio', () => {
  const w = word([L(1000), L(null), L(1500), L(null)])
  const wE = 2500
  assert.equal(letterProgress(w, 500, 0, wE), 0)
  assert.equal(letterProgress(w, 1250, 0, wE), 25)
  assert.equal(letterProgress(w, 1500, 0, wE), 50)
  assert.equal(letterProgress(w, 2000, 0, wE), 75)
  assert.equal(letterProgress(w, 2500, 0, wE), 100)
})

test('letterProgress: sin letras o sin marcas devuelve null', () => {
  assert.equal(letterProgress({ id: 'w', word: 'x', startMs: null, endMs: null }, 100), null)
  assert.equal(letterProgress(word([L(null), L(null)]), 100), null)
})

test('findActiveLineIdx no asume orden y devuelve el ultimo inicio', () => {
  const lines = [
    buildLine('a', 2000, 3000),
    buildLine('b', null, null),
    buildLine('c', 1000, 1500)
  ]
  assert.equal(findActiveLineIdx(1500, lines), 2)
  assert.equal(findActiveLineIdx(2500, lines), 0)
  assert.equal(findActiveLineIdx(500, lines), -1)
  assert.equal(findActiveLineIdx(2500, lines, 1000), 2)
  assert.equal(findActiveLineIdx(3500, lines, 1000), 0)
})

test('wordState calcula idle, now y done con progreso', () => {
  const line = buildLine('hola mundo', 0, 3000)
  line.words[0] = makeWord('hola', 0, 1000)
  line.words[1] = makeWord('mundo', 1000, 3000)
  assert.deepEqual(wordState(line, 0, -10), { state: 'idle', progress: 0 })
  const now = wordState(line, 0, 500)
  assert.equal(now.state, 'now')
  assert.equal(now.progress, 50)
  assert.deepEqual(wordState(line, 0, 1500), { state: 'done', progress: 100 })
})
