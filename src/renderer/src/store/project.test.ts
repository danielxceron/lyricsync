import assert from 'node:assert/strict'
import { beforeEach, test } from 'vitest'
import { createEmptyProject } from '../../../shared/types'
import type { Line, Opts, Project } from '../../../shared/types'
import { useProjectStore, normalizeProject } from './project'

function makeLine(over: Partial<Line> = {}): Line {
  return {
    id: over.id ?? 'l1',
    text: over.text ?? 'Uno dos',
    startMs: over.startMs ?? 1000,
    endMs: over.endMs ?? 3000,
    words: over.words ?? [
      {
        id: 'w1',
        word: 'Uno',
        startMs: 1000,
        endMs: 1500,
        letters: [
          { ch: 'U', ms: 1000, endMs: 1100 },
          { ch: 'n', ms: 1100, endMs: 1200 }
        ]
      },
      { id: 'w2', word: 'dos', startMs: 2000, endMs: 2500 }
    ],
    color: over.color ?? null,
    colorMode: over.colorMode
  }
}

function seed(lines: Line[]): void {
  const project: Project = { ...createEmptyProject(), lines }
  useProjectStore.getState().setProject(project, null)
}

beforeEach(() => seed([makeLine()]))

test('setLineTimesMany con shiftWords mueve palabras y letras', () => {
  const store = useProjectStore.getState()
  store.beginGesture()
  store.setLineTimesMany([{ id: 'l1', startMs: 1750, endMs: 3750 }], true)
  store.endGesture()

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 1750)
  assert.equal(line.endMs, 3750)
  assert.equal(line.words[0].startMs, 1750)
  assert.equal(line.words[0].endMs, 2250)
  assert.equal(line.words[1].startMs, 2750)
  assert.equal(line.words[0].letters?.[0].ms, 1750)
  assert.equal(line.words[0].letters?.[1].ms, 1850)
})

test('setLineTimesMany sin shiftWords deja las palabras intactas', () => {
  const store = useProjectStore.getState()
  store.setLineTimesMany([{ id: 'l1', startMs: 4000, endMs: 6000 }])
  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 4000)
  assert.equal(line.words[0].startMs, 1000)
})

test('nudgeLines desplaza la linea y sus palabras juntas', () => {
  const store = useProjectStore.getState()
  store.beginGesture()
  store.nudgeLines(['l1'], 250, 60000)
  store.endGesture()

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 1250)
  assert.equal(line.endMs, 3250)
  assert.equal(line.words[0].startMs, 1250)
  assert.equal(line.words[1].startMs, 2250)
  assert.equal(line.words[0].letters?.[0].ms, 1250)
})

test('nudgeLines no baja de cero', () => {
  const store = useProjectStore.getState()
  store.nudgeLines(['l1'], -5000, 60000)
  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 0)
  assert.equal(line.words[0].startMs, 0)
})

test('duplicar desplaza la copia y sus palabras juntas', () => {
  const store = useProjectStore.getState()
  const created = store.duplicateLines(['l1'], 60000)
  const lines = useProjectStore.getState().project.lines
  assert.equal(created.length, 1)
  assert.equal(lines.length, 2)
  assert.notEqual(lines[1].id, lines[0].id)
  assert.equal(lines[1].text, lines[0].text)
  assert.equal(lines[1].startMs, 1250)
  assert.equal(lines[1].endMs, 3250)
  assert.equal(lines[1].words[0].startMs, 1250)
  assert.equal(lines[1].words[1].startMs, 2250)
  assert.notEqual(lines[1].words[0].id, lines[0].words[0].id)
})

test('setWordTimes con shiftLetters mueve la palabra y sus letras', () => {
  const store = useProjectStore.getState()
  store.beginGesture()
  store.setWordTimes('l1', 'w1', 1500, 2000, true)
  store.endGesture()

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.words[0].startMs, 1500)
  assert.equal(line.words[0].endMs, 2000)
  assert.equal(line.words[0].letters?.[0].ms, 1500)
  assert.equal(line.words[0].letters?.[1].ms, 1600)
  // La línea no se estira: el movimiento ocurre dentro de su rango.
  assert.equal(line.startMs, 1000)
  assert.equal(line.endMs, 3000)
})

test('setWordTimes sin shiftLetters recorta sin mover las letras', () => {
  const store = useProjectStore.getState()
  store.setWordTimes('l1', 'w1', 1200, 1400)
  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.words[0].startMs, 1200)
  assert.equal(line.words[0].endMs, 1400)
  assert.equal(line.words[0].letters?.[0].ms, 1000)
  assert.equal(line.words[0].letters?.[1].ms, 1100)
})

test('mover una palabra fuera del rango de la línea estira la línea', () => {
  const store = useProjectStore.getState()
  store.setWordTimes('l1', 'w1', 500, 1000, true)
  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 500)
  assert.equal(line.endMs, 3000)
  assert.equal(line.words[0].letters?.[0].ms, 500)
})

test('mover una palabra no fija el fin de una línea sin fin', () => {
  const base = makeLine()
  base.endMs = null
  seed([base])
  const store = useProjectStore.getState()
  store.setWordTimes('l1', 'w1', 1500, 2000, true)
  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.endMs, null)
  assert.equal(line.words[0].endMs, 2000)
})

test('undo revierte el desplazamiento con palabras', () => {
  const store = useProjectStore.getState()
  store.beginGesture()
  store.setLineTimesMany([{ id: 'l1', startMs: 1750, endMs: 3750 }], true)
  store.endGesture()
  store.undo()

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 1000)
  assert.equal(line.words[0].startMs, 1000)
})

test('duplicar inserta la copia en su posicion temporal', () => {
  seed([
    makeLine({ id: 'l1', startMs: 1000, endMs: 3000 }),
    makeLine({ id: 'l2', startMs: 5000, endMs: 7000 })
  ])
  const store = useProjectStore.getState()
  const created = store.duplicateLines(['l1'], 60000)
  const lines = useProjectStore.getState().project.lines

  assert.equal(lines.length, 3)
  assert.deepEqual(
    lines.map(l => l.id),
    ['l1', created[0], 'l2']
  )
  assert.equal(lines[1].startMs, 1250)
})

test('mover una linea la reordena en la lista', () => {
  seed([
    makeLine({ id: 'l1', startMs: 1000, endMs: 3000 }),
    makeLine({ id: 'l2', startMs: 5000, endMs: 7000 })
  ])
  const store = useProjectStore.getState()
  store.setLineTimes('l2', 500, 2500)

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.id),
    ['l2', 'l1']
  )
})

test('arrastrar una linea en el timeline la reordena en la lista', () => {
  seed([
    makeLine({ id: 'l1', startMs: 1000, endMs: 3000 }),
    makeLine({ id: 'l2', startMs: 5000, endMs: 7000 })
  ])
  const store = useProjectStore.getState()
  store.beginGesture()
  store.setLineTimesMany([{ id: 'l2', startMs: 200, endMs: 2200 }], true)
  store.endGesture()

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.id),
    ['l2', 'l1']
  )
})

test('las lineas sin sync quedan al final conservando su orden', () => {
  const unsynced = { ...makeLine({ id: 'c' }), startMs: null, endMs: null }
  seed([
    makeLine({ id: 'a', startMs: 2000, endMs: 3000 }),
    makeLine({ id: 'b', startMs: 1000, endMs: 2000 }),
    unsynced
  ])
  const store = useProjectStore.getState()
  store.clearSync(['a'])

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.id),
    ['b', 'a', 'c']
  )
})

test('normalizeProject ordena las lineas por tiempo', () => {
  const unsynced = { ...makeLine({ id: 'none' }), startMs: null, endMs: null }
  const project = normalizeProject({
    ...createEmptyProject(),
    lines: [
      makeLine({ id: 'late', startMs: 9000, endMs: 9500 }),
      makeLine({ id: 'early', startMs: 1000, endMs: 1500 }),
      unsynced
    ]
  })

  assert.deepEqual(
    project.lines.map(l => l.id),
    ['early', 'late', 'none']
  )
})

test('pegar una linea en el playhead crea una copia con ids nuevos', () => {
  seed([makeLine({ id: 'l1', startMs: 1000, endMs: 3000 })])
  const store = useProjectStore.getState()
  const source = structuredClone(store.project.lines)
  const created = store.pasteLines(source, 8000, 60000, 2000)
  const lines = useProjectStore.getState().project.lines

  assert.equal(lines.length, 2)
  assert.equal(created.length, 1)
  const copy = lines.find(l => l.id === created[0])
  assert.ok(copy)
  assert.equal(copy.startMs, 8000)
  assert.equal(copy.endMs, 10000)
  assert.equal(copy.words[0].startMs, 8000)
  assert.equal(copy.words[0].endMs, 8500)
  assert.equal(copy.words[0].letters?.[0].ms, 8000)
  assert.notEqual(copy.words[0].id, lines[0].words[0].id)
  assert.deepEqual(
    lines.map(l => l.id),
    ['l1', created[0]]
  )
})

test('pegar un bloque conserva las distancias relativas', () => {
  seed([
    makeLine({ id: 'l1', startMs: 1000, endMs: 3000 }),
    makeLine({ id: 'l2', startMs: 5000, endMs: 7000 })
  ])
  const store = useProjectStore.getState()
  const source = structuredClone(store.project.lines)
  const created = store.pasteLines(source, 10000, 60000, 2000)
  const lines = useProjectStore.getState().project.lines
  const byId = new Map(lines.map(l => [l.id, l]))

  assert.equal(created.length, 2)
  assert.equal(byId.get(created[0])?.startMs, 10000)
  assert.equal(byId.get(created[0])?.endMs, 12000)
  assert.equal(byId.get(created[1])?.startMs, 14000)
  assert.equal(byId.get(created[1])?.endMs, 16000)
})

test('pegar recorta el bloque al final del audio', () => {
  seed([
    makeLine({ id: 'l1', startMs: 1000, endMs: 3000 }),
    makeLine({ id: 'l2', startMs: 5000, endMs: 7000 })
  ])
  const store = useProjectStore.getState()
  const source = structuredClone(store.project.lines)
  const created = store.pasteLines(source, 10000, 12000, 2000)
  const lines = useProjectStore.getState().project.lines
  const byId = new Map(lines.map(l => [l.id, l]))

  assert.equal(byId.get(created[0])?.startMs, 6000)
  assert.equal(byId.get(created[0])?.endMs, 8000)
  assert.equal(byId.get(created[1])?.startMs, 10000)
  assert.equal(byId.get(created[1])?.endMs, 12000)
})

test('pegar una linea sin sync la coloca en el playhead', () => {
  const unsynced = { ...makeLine({ id: 'u' }), startMs: null, endMs: null, words: [] }
  seed([unsynced])
  const store = useProjectStore.getState()
  const source = structuredClone(store.project.lines)
  const created = store.pasteLines(source, 4000, 60000, 2000)
  const copy = useProjectStore
    .getState()
    .project.lines.find(l => l.id === created[0])

  assert.ok(copy)
  assert.equal(copy.startMs, 4000)
  assert.equal(copy.endMs, 6000)
})

test('pegar es un solo paso de deshacer', () => {
  seed([makeLine({ id: 'l1', startMs: 1000, endMs: 3000 })])
  const store = useProjectStore.getState()
  const source = structuredClone(store.project.lines)
  store.pasteLines(source, 8000, 60000, 2000)
  assert.equal(useProjectStore.getState().project.lines.length, 2)

  useProjectStore.getState().undo()
  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.id),
    ['l1']
  )
})

test('setLineColor propaga el color a las líneas con el mismo texto exacto', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro' }),
    makeLine({ id: 'b', text: 'Coro' }),
    makeLine({ id: 'c', text: 'coro' })
  ])
  useProjectStore.getState().setLineColor(['a'], '#E5484D')

  const lines = useProjectStore.getState().project.lines
  assert.deepEqual(
    lines.map(l => l.color),
    ['#e5484d', '#e5484d', null]
  )
})

test('setLineColor con null quita la etiqueta del grupo', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro', color: '#e5484d' }),
    makeLine({ id: 'b', text: 'Coro', color: '#e5484d' })
  ])
  useProjectStore.getState().setLineColor(['a'], null)

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.color),
    [null, null]
  )
})

test('editar el texto adopta el color del grupo existente', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro', color: '#e5484d' }),
    makeLine({ id: 'b', text: 'Verso' })
  ])
  useProjectStore.getState().setLineText('b', 'Coro')

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => l.color),
    ['#e5484d', '#e5484d']
  )
})

test('editar el texto arrastra el color de la línea a un texto nuevo', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro', color: '#e5484d' }),
    makeLine({ id: 'b', text: 'Verso' }),
    makeLine({ id: 'c', text: 'Puente' })
  ])
  useProjectStore.getState().setLineColor(['b'], '#0d99ff')
  useProjectStore.getState().setLineText('b', 'Estribillo')

  const lines = useProjectStore.getState().project.lines
  const byId = new Map(lines.map(l => [l.id, l]))
  assert.equal(byId.get('b')?.color, '#0d99ff')
  assert.equal(byId.get('a')?.color, '#e5484d')
  assert.equal(byId.get('c')?.color, null)
})

test('editar el texto adopta el estado automático del grupo existente', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro' }),
    makeLine({ id: 'b', text: 'Verso' })
  ])
  useProjectStore.getState().setLineColor(['b'], '#0d99ff')
  useProjectStore.getState().setLineText('b', 'Coro')

  const lines = useProjectStore.getState().project.lines
  assert.deepEqual(
    lines.map(l => l.color),
    [null, null]
  )
})

test('setLineColor con off excluye el texto del color automático', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro' }),
    makeLine({ id: 'b', text: 'Coro' })
  ])
  useProjectStore.getState().setLineColor(['a'], null, 'off')

  const lines = useProjectStore.getState().project.lines
  assert.deepEqual(
    lines.map(l => [l.color, l.colorMode]),
    [
      [null, 'off'],
      [null, 'off']
    ]
  )
})

test('setLineColor con color manual limpia la exclusión del grupo', () => {
  seed([
    makeLine({ id: 'a', text: 'Coro', colorMode: 'off' }),
    makeLine({ id: 'b', text: 'Coro', colorMode: 'off' })
  ])
  useProjectStore.getState().setLineColor(['a'], '#e5484d')

  assert.deepEqual(
    useProjectStore.getState().project.lines.map(l => [l.color, l.colorMode]),
    [
      ['#e5484d', undefined],
      ['#e5484d', undefined]
    ]
  )
})

test('setLineColor sin color restaura el modo automático', () => {
  seed([makeLine({ id: 'a', text: 'Coro', color: '#e5484d' })])
  useProjectStore.getState().setLineColor(['a'], null, 'auto')

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.color, null)
  assert.equal(line.colorMode, undefined)
})

test('normalizeProject unifica colores por texto y limpia líneas vacías', () => {
  const project = normalizeProject({
    ...createEmptyProject(),
    lines: [
      makeLine({ id: 'a', text: 'Coro', color: '#e5484d', startMs: 1000 }),
      makeLine({ id: 'b', text: 'Coro', color: '#30a46c', startMs: 2000 }),
      makeLine({ id: 'c', text: '', color: '#0d99ff', startMs: 3000 })
    ]
  })

  assert.deepEqual(
    project.lines.map(l => l.color),
    ['#e5484d', '#e5484d', null]
  )
})

test('normalizeProject conserva la exclusión y activa el color automático', () => {
  const base = createEmptyProject()
  const oldOpts: Partial<Opts> = { ...base.opts }
  delete oldOpts.autoColorTags
  const project = normalizeProject({
    ...base,
    opts: oldOpts as Opts,
    lines: [
      makeLine({ id: 'a', text: 'Coro', colorMode: 'off', startMs: 1000 }),
      makeLine({ id: 'b', text: 'Coro', startMs: 2000 }),
      makeLine({ id: 'c', text: 'Verso', startMs: 3000 })
    ]
  })

  assert.equal(project.opts.autoColorTags, true)
  assert.deepEqual(
    project.lines.map(l => [l.color, l.colorMode ?? 'auto']),
    [
      [null, 'off'],
      [null, 'off'],
      [null, 'auto']
    ]
  )
})

test('la opción autoColorTags se guarda por proyecto', () => {
  seed([makeLine()])
  useProjectStore.getState().setOpt('autoColorTags', false)
  assert.equal(
    useProjectStore.getState().project.opts.autoColorTags,
    false
  )
  useProjectStore.getState().setOpt('autoColorTags', true)
  assert.equal(useProjectStore.getState().project.opts.autoColorTags, true)
})

test('dividir una línea conserva el modo de color', () => {
  seed([makeLine({ id: 'l1', text: 'Uno dos', colorMode: 'off' })])
  const rightId = useProjectStore.getState().splitAt(2000)

  assert.ok(rightId)
  const lines = useProjectStore.getState().project.lines
  assert.deepEqual(
    lines.map(l => l.colorMode),
    ['off', 'off']
  )
})

test('dividir una línea hereda el color en ambas mitades', () => {
  seed([makeLine({ id: 'l1', text: 'Uno dos', color: '#8e4ec6' })])
  const rightId = useProjectStore.getState().splitAt(2000)

  assert.ok(rightId)
  const lines = useProjectStore.getState().project.lines
  assert.equal(lines.length, 2)
  assert.deepEqual(
    lines.map(l => l.color),
    ['#8e4ec6', '#8e4ec6']
  )
})

test('clearWordSync borra la palabra y sus letras sin tocar la línea', () => {
  useProjectStore.getState().clearWordSync('l1', 'w1')

  const line = useProjectStore.getState().project.lines[0]
  assert.equal(line.startMs, 1000)
  assert.equal(line.endMs, 3000)
  assert.equal(line.words[0].startMs, null)
  assert.equal(line.words[0].endMs, null)
  assert.equal(line.words[0].letters?.[0].ms, null)
  assert.equal(line.words[0].letters?.[0].endMs, null)
  assert.equal(line.words[0].letters?.[1].ms, null)
  assert.equal(line.words[1].startMs, 2000)
})

test('clearLetterSync borra solo la letra indicada', () => {
  useProjectStore.getState().clearLetterSync('l1', 'w1', 0)

  const word = useProjectStore.getState().project.lines[0].words[0]
  assert.equal(word.startMs, 1000)
  assert.equal(word.letters?.[0].ms, null)
  assert.equal(word.letters?.[0].endMs, null)
  assert.equal(word.letters?.[1].ms, 1100)
  assert.equal(word.letters?.[1].endMs, 1200)
})

test('undo revierte el cambio de color', () => {
  useProjectStore.getState().setLineColor(['l1'], '#e5484d')
  assert.equal(useProjectStore.getState().project.lines[0].color, '#e5484d')

  useProjectStore.getState().undo()
  assert.equal(useProjectStore.getState().project.lines[0].color, null)
})
