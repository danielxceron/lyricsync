import assert from 'node:assert/strict'
import { beforeEach, test } from 'vitest'
import { createEmptyProject } from '../../../shared/types'
import type { Line, Project } from '../../../shared/types'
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
    ]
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
