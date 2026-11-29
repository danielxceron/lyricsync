import assert from 'node:assert/strict'
import { test } from 'vitest'
import type { ColorMode, Line } from '../shared/types'
import {
  TAG_COLORS,
  applyTextColor,
  applyTextTag,
  autoColorForText,
  canTagText,
  collectRepeatedTexts,
  findTextColor,
  findTextTag,
  hashText,
  isHexColor,
  normalizeLineColors,
  normalizeLineTags,
  normalizeTagColor,
  readableTextColor,
  resolveLineTag,
  resolveLineTags,
  tagColorName
} from './colors'

function line(
  text: string,
  color: string | null = null,
  id = text,
  colorMode?: ColorMode
): Line {
  return { id, text, startMs: null, endMs: null, words: [], color, colorMode }
}

test('normalizeTagColor acepta hex de seis dígitos y lo pasa a minúsculas', () => {
  assert.equal(normalizeTagColor('#E5484D'), '#e5484d')
  assert.equal(normalizeTagColor('#e5484d'), '#e5484d')
  assert.equal(normalizeTagColor('red'), null)
  assert.equal(normalizeTagColor('#fff'), null)
  assert.equal(normalizeTagColor(null), null)
  assert.equal(isHexColor('#0d99ff'), true)
  assert.equal(isHexColor('#0d99fff'), false)
})

test('tagColorName reconoce la paleta y devuelve null si no es una etiqueta', () => {
  assert.equal(tagColorName('#E5484D'), 'Rojo')
  assert.equal(tagColorName('#123456'), null)
  assert.equal(tagColorName(null), null)
})

test('readableTextColor elige texto oscuro en colores claros y blanco en oscuros', () => {
  assert.equal(readableTextColor('#f5b301'), '#101014')
  assert.equal(readableTextColor('#e5484d'), '#ffffff')
  assert.equal(readableTextColor('nope'), '#ffffff')
})

test('canTagText rechaza líneas vacías o solo espacios', () => {
  assert.equal(canTagText('Coro'), true)
  assert.equal(canTagText('  Coro  '), true)
  assert.equal(canTagText(''), false)
  assert.equal(canTagText('   '), false)
})

test('findTextColor usa coincidencia exacta de texto', () => {
  const lines = [line('Coro', '#e5484d', 'a'), line('coro', '#30a46c', 'b')]
  assert.equal(findTextColor(lines, 'Coro'), '#e5484d')
  assert.equal(findTextColor(lines, 'coro'), '#30a46c')
  assert.equal(findTextColor(lines, 'Coro '), null)
  assert.equal(findTextColor(lines, 'Coro', 'a'), null)
})

test('applyTextColor solo colorea las líneas con el mismo texto exacto', () => {
  const lines = [line('Coro', null, 'a'), line('Coro', null, 'b'), line('coro', null, 'c')]
  applyTextColor(lines, 'Coro', '#0d99ff')
  assert.deepEqual(
    lines.map(l => l.color),
    ['#0d99ff', '#0d99ff', null]
  )
  applyTextColor(lines, 'Coro', null)
  assert.deepEqual(
    lines.map(l => l.color),
    [null, null, null]
  )
})

test('applyTextColor ignora texto vacío y normaliza el color', () => {
  const lines = [line('', null, 'a'), line('Coro', null, 'b')]
  applyTextColor(lines, '', '#e5484d')
  applyTextColor(lines, 'Coro', '#E5484D')
  assert.equal(lines[0].color, null)
  assert.equal(lines[1].color, '#e5484d')
})

test('normalizeLineColors deja un solo color por texto y limpia líneas vacías', () => {
  const lines = [
    line('Coro', '#e5484d', 'a'),
    line('Coro', '#30a46c', 'b'),
    line('', '#0d99ff', 'c'),
    line('Verso', null, 'd')
  ]
  normalizeLineColors(lines)
  assert.deepEqual(
    lines.map(l => l.color),
    ['#e5484d', '#e5484d', null, null]
  )
})

test('hashText y autoColorForText son estables y usan la paleta', () => {
  assert.equal(hashText('Coro'), hashText('Coro'))
  assert.notEqual(hashText('Coro'), hashText('Verso'))
  assert.equal(autoColorForText('Coro'), autoColorForText('Coro'))
  const values = new Set(TAG_COLORS.map(c => c.value))
  assert.ok(values.has(autoColorForText('Coro')))
  assert.equal(TAG_COLORS.length, 18)
})

test('collectRepeatedTexts agrupa por texto exacto e ignora líneas vacías', () => {
  const repeated = collectRepeatedTexts([
    line('Coro', null, 'a'),
    line('Coro', null, 'b'),
    line('coro', null, 'c'),
    line('Verso', null, 'd'),
    line('  ', null, 'e'),
    line('', null, 'f')
  ])
  assert.deepEqual([...repeated], ['Coro'])
})

test('resolveLineTag prioriza manual, luego exclusión y luego automático', () => {
  const repeated = new Set(['Coro'])
  assert.equal(
    resolveLineTag(line('Coro', '#e5484d', 'a'), repeated, true),
    '#e5484d'
  )
  assert.equal(
    resolveLineTag(line('Coro', null, 'a', 'off'), repeated, true),
    null
  )
  assert.equal(
    resolveLineTag(line('Coro', null, 'a'), repeated, true),
    autoColorForText('Coro')
  )
  assert.equal(resolveLineTag(line('Verso', null, 'a'), repeated, true), null)
  assert.equal(resolveLineTag(line('Coro', null, 'a'), repeated, false), null)
  assert.equal(
    resolveLineTag(line('Coro', '#e5484d', 'a'), repeated, false),
    '#e5484d'
  )
})

test('resolveLineTags devuelve solo las líneas que tienen color efectivo', () => {
  const colors = resolveLineTags(
    [
      line('Coro', null, 'a'),
      line('Coro', null, 'b'),
      line('Verso', null, 'c'),
      line('Puente', '#30a46c', 'd'),
      line('Puente', null, 'e', 'off')
    ],
    true
  )
  assert.equal(colors.get('a'), autoColorForText('Coro'))
  assert.equal(colors.get('b'), autoColorForText('Coro'))
  assert.equal(colors.get('c'), undefined)
  assert.equal(colors.get('d'), '#30a46c')
  assert.equal(colors.get('e'), undefined)
})

test('findTextTag y applyTextTag propagan color y exclusión por texto', () => {
  const lines = [
    line('Coro', '#e5484d', 'a'),
    line('Coro', null, 'b'),
    line('Puente', null, 'c', 'off'),
    line('Puente', null, 'd')
  ]
  assert.deepEqual(findTextTag(lines, 'Coro'), {
    color: '#e5484d',
    colorMode: 'auto'
  })
  assert.deepEqual(findTextTag(lines, 'Puente'), {
    color: null,
    colorMode: 'off'
  })
  assert.equal(findTextTag(lines, 'Nuevo'), null)

  applyTextTag(lines, 'Coro', { color: '#e5484d', colorMode: 'auto' })
  applyTextTag(lines, 'Puente', { color: null, colorMode: 'off' })
  assert.deepEqual(
    lines.map(l => [l.color, l.colorMode ?? 'auto']),
    [
      ['#e5484d', 'auto'],
      ['#e5484d', 'auto'],
      [null, 'off'],
      [null, 'off']
    ]
  )

  applyTextTag(lines, 'Puente', { color: '#0d99ff', colorMode: 'auto' })
  assert.deepEqual(
    lines.slice(2).map(l => [l.color, l.colorMode ?? 'auto']),
    [
      ['#0d99ff', 'auto'],
      ['#0d99ff', 'auto']
    ]
  )
})

test('normalizeLineTags conserva la exclusión si el grupo no tiene color manual', () => {
  const lines = [
    line('Coro', null, 'a', 'off'),
    line('Coro', null, 'b'),
    line('Coro', '#e5484d', 'c'),
    line('Verso', null, 'd', 'off'),
    line('', '#0d99ff', 'e', 'off')
  ]
  normalizeLineTags(lines)
  assert.deepEqual(
    lines.map(l => [l.color, l.colorMode ?? 'auto']),
    [
      ['#e5484d', 'auto'],
      ['#e5484d', 'auto'],
      ['#e5484d', 'auto'],
      [null, 'off'],
      [null, 'auto']
    ]
  )
})
