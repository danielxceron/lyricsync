import { app } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createEmptyProject } from '../shared/types'

const RATE = 22050
const SECONDS = 30

function buildWav(): Buffer {
  const total = RATE * SECONDS
  const data = Buffer.alloc(total * 2)
  let seed = 20261128
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let i = 0; i < total; i++) {
    const t = i / RATE
    const section = Math.floor(t / 5)
    const root = [220, 246.94, 261.63, 196, 220, 246.94][section % 6]
    const env = 0.32 + 0.22 * Math.sin((2 * Math.PI * t) / 5 - Math.PI / 2)
    const body =
      Math.sin(2 * Math.PI * root * t) * 0.5 +
      Math.sin(2 * Math.PI * root * 2 * t) * 0.2 +
      Math.sin(2 * Math.PI * root * 3 * t) * 0.08 +
      (rand() * 2 - 1) * 0.03
    const fade = Math.min(1, t / 1.2, (SECONDS - t) / 1.2)
    const sample = Math.max(-1, Math.min(1, body * env * fade * 0.65))
    data.writeInt16LE(Math.round(sample * 32767), i * 2)
  }

  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(RATE, 24)
  header.writeUInt32LE(RATE * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

const TEXTS = [
  'Luz de la mañana',
  'sobre la ciudad',
  'despierta despacio',
  'y empieza a sonar',
  'Un ritmo sencillo',
  'que invita a cantar',
  'sube la marea',
  'y vuelve a empezar'
]
const STARTS = [1500, 5000, 8500, 12000, 16500, 20000, 24000, 27500]
const ENDS = [4800, 8300, 11800, 16000, 19500, 23500, 27000, 29500]

export async function createDemoProject(): Promise<string> {
  const dir = join(app.getPath('userData'), 'demo')
  await mkdir(dir, { recursive: true })
  const wavPath = join(dir, 'demo.wav')
  await writeFile(wavPath, buildWav())

  const project = createEmptyProject()
  const now = new Date().toISOString()
  project.audio = {
    path: wavPath.replace(/\\/g, '/'),
    name: 'demo.wav',
    durationMs: SECONDS * 1000
  }
  project.lines = TEXTS.map((text, i) => {
    const words = text.split(' ')
    const from = STARTS[i]
    const to = ENDS[i]
    const step = (to - from) / words.length
    return {
      id: `l_demo${i + 1}`,
      text,
      startMs: from,
      endMs: to,
      words: words.map((word, j) => ({
        id: `w_demo${i + 1}_${j + 1}`,
        word,
        startMs: Math.round(from + step * j),
        endMs: Math.round(from + step * (j + 1) - 30)
      }))
    }
  })
  project.view.pxPerSecond = 62
  project.meta = {
    title: 'Canción de ejemplo',
    artist: 'LyricSync Demo',
    createdAt: now,
    updatedAt: now
  }

  const projectPath = join(dir, 'demo.lsproj')
  await writeFile(projectPath, JSON.stringify(project, null, 2), 'utf8')
  return projectPath
}
