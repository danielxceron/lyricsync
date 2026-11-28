import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioEngine } from './audio-engine'

class FakeAudio {
  volume = 1
  muted = false
  preload = ''
  src = ''
  currentTime = 0
  duration = 0
  playbackRate = 1
  addEventListener(): void {}
  load(): void {}
  pause(): void {}
  play(): Promise<void> {
    return Promise.resolve()
  }
  removeAttribute(): void {}
}

describe('AudioEngine volumen y silencio', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('inicia al 100 % y sin silencio', () => {
    const engine = new AudioEngine()
    expect(engine.getVolume()).toBe(1)
    expect(engine.isMuted()).toBe(false)
  })

  it('limita el volumen al rango 0..1', () => {
    const engine = new AudioEngine()
    engine.setVolume(0.42)
    expect(engine.getVolume()).toBeCloseTo(0.42)
    engine.setVolume(-2)
    expect(engine.getVolume()).toBe(0)
    engine.setVolume(3)
    expect(engine.getVolume()).toBe(1)
    engine.setVolume(Number.NaN)
    expect(engine.getVolume()).toBe(1)
  })

  it('alterna el silencio', () => {
    const engine = new AudioEngine()
    expect(engine.toggleMuted()).toBe(true)
    expect(engine.isMuted()).toBe(true)
    expect(engine.toggleMuted()).toBe(false)
    expect(engine.isMuted()).toBe(false)
  })

  it('aplica volumen y silencio al elemento de audio', () => {
    const created: FakeAudio[] = []
    vi.stubGlobal('document', {})
    vi.stubGlobal(
      'Audio',
      class extends FakeAudio {
        constructor() {
          super()
          created.push(this)
        }
      }
    )

    const engine = new AudioEngine()
    engine.init()
    engine.setVolume(0.3)
    engine.setMuted(true)

    expect(created).toHaveLength(1)
    expect(created[0].volume).toBeCloseTo(0.3)
    expect(created[0].muted).toBe(true)
  })
})
