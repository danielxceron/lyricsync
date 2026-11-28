import fs from 'node:fs'
import path from 'node:path'

const mode = process.argv[2] === 'out' ? 'out' : 'editor'
const root = path.resolve('.')
const htmlFile = mode === 'out' ? 'out.html' : 'index.html'
const html = fs.readFileSync(path.join(root, htmlFile), 'utf8')
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]))

function makeEl(tag = 'div') {
  const listeners = {}
  const el = {
    tagName: tag.toUpperCase(),
    dataset: {},
    style: {},
    classList: {
      _set: new Set(),
      add(...c) { c.forEach(x => this._set.add(x)) },
      remove(...c) { c.forEach(x => this._set.delete(x)) },
      toggle(c, force) {
        const has = this._set.has(c)
        const on = force === undefined ? !has : !!force
        if (on) this._set.add(c)
        else this._set.delete(c)
        return on
      },
      contains(c) { return this._set.has(c) }
    },
    children: [],
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    width: 0,
    height: 0,
    clientWidth: 100,
    clientHeight: 100,
    addEventListener(type, fn) {
      ;(listeners[type] = listeners[type] || []).push(fn)
    },
    removeEventListener() {},
    dispatchEvent() {},
    appendChild(c) { this.children.push(c); return c },
    removeChild(c) { this.children = this.children.filter(x => x !== c) },
    replaceChild(c, o) {
      this.children = this.children.map(x => (x === o ? c : x))
      return o
    },
    querySelector(sel) { return this.children.find(c => c.classList.contains(sel.split('.').pop())) || null },
    querySelectorAll(sel) {
      const cls = sel.split('.').pop()
      return this.children.filter(c => c.classList.contains(cls))
    },
    getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 48, width: 100, height: 48 } },
    remove() {},
    click() {},
    focus() {},
    select() {},
    play() { return Promise.resolve() },
    pause() {},
    load() {},
    setAttribute() {},
    getAttribute() { return null },
    getContext() { return { setTransform() {}, clearRect() {}, fillRect() {} } }
  }
  el.__listeners = listeners
  return el
}

const els = new Map()
function getEl(id) {
  if (!ids.has(id)) {
    if (mode === 'out') return null
    throw new Error(`getElementById de ID que NO existe en ${htmlFile}: #${id}`)
  }
  if (!els.has(id)) els.set(id, makeEl())
  return els.get(id)
}

const queryHandlers = {
  '.panel-tab': () => [],
  '.mode-btn': () =>
    ['line', 'word', 'letter', 'manual'].map(m => {
      const e = makeEl('button')
      e.dataset.mode = m
      e.classList.add('mode-btn')
      return e
    }),
  '.speed-btn': () =>
    ['0.5', '1', '1.5'].map(s => {
      const e = makeEl('button')
      e.dataset.speed = s
      return e
    }),
  '.export-option': () =>
    ['lrc', 'srt', 'srt-karaoke', 'srt-word', 'vtt', 'json', 'ass'].map(f => {
      const e = makeEl('div')
      e.dataset.format = f
      e.classList.add(f === 'srt' ? 'selected' : '')
      return e
    }),
  '.import-file-btn': () =>
    ['srt', 'lrc', 'vtt', 'json'].map(f => {
      const e = makeEl('div')
      e.dataset.fmt = f
      const inp = makeEl('input')
      inp.style.display = 'none'
      e.appendChild(inp)
      return e
    })
}

globalThis.document = {
  body: makeEl('body'),
  documentElement: { style: { setProperty() {} } },
  getElementById: getEl,
  querySelectorAll: sel => (queryHandlers[sel] ? queryHandlers[sel]() : []),
  querySelector: () => null,
  createElement: t => makeEl(t),
  addEventListener() {},
  removeEventListener() {}
}

globalThis.window = {
  devicePixelRatio: 1,
  addEventListener() {},
  removeEventListener() {},
  open() { return null }
}

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
}

Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true })

globalThis.performance = { now: () => Date.now() }

let rafCb = null
globalThis.requestAnimationFrame = cb => { rafCb = cb; return 1 }
globalThis.cancelAnimationFrame = () => {}

const bcChannels = []
globalThis.BroadcastChannel = class {
  constructor(name) { this.name = name; this.cbs = []; bcChannels.push(this) }
  postMessage(m) { this.cbs.forEach(fn => fn({ data: m })) }
  addEventListener(t, fn) { this.cbs.push(fn) }
  removeEventListener() {}
}

globalThis.Blob = class { constructor() {} }
globalThis.FileReader = class {
  readAsText() {}
  readAsDataURL() {}
}
globalThis.URL = {
  createObjectURL: () => 'blob:fake',
  revokeObjectURL: () => {}
}
globalThis.confirm = () => true
Object.defineProperty(globalThis, 'AudioContext', { value: undefined })

if (mode === 'out') {
  try {
    const clientIds = ['kzone-cur', 'kzone-nxt', 'kscreenProgress', 'ptime', 'kempty']
    const missing = clientIds.filter(id => !ids.has(id))
    if (missing.length) {
      console.error('SMOKE FAILED: out.html no tiene los IDs del cliente:', missing.join(', '))
      process.exit(1)
    }
    const { initPresenterClient } = await import('./src/presenter.js')
    initPresenterClient()
    const ch = bcChannels.find(c => c.name === 'lyric-sync-v1')
    ch.postMessage({ type: 'theme', bg: '' })
    ch.postMessage({
      type: 'frame',
      lineIdx: 0,
      ms: 5000,
      offset: 0,
      progress: 0.25,
      cur: {
        text: 'Hello world',
        endMs: 9000,
        words: [
          { word: 'Hello', startMs: 4000, endMs: 6000 },
          { word: 'world', startMs: 6000, endMs: 9000 }
        ]
      },
      nxt: { text: 'Next line' }
    })
    ch.postMessage({
      type: 'frame',
      lineIdx: 0,
      ms: 7000,
      offset: 0,
      progress: 0.3,
      cur: {
        text: 'Hello world',
        endMs: 9000,
        words: [
          { word: 'Hello', startMs: 4000, endMs: 6000 },
          { word: 'world', startMs: 6000, endMs: 9000 }
        ]
      },
      nxt: { text: 'Next line' }
    })
    const curRow = getEl('kzone-cur').children.find(c => c.id === 'kcur-row')
    if (!curRow || curRow.innerHTML.indexOf('Hello') < 0) {
      console.error('SMOKE FAILED: initPresenterClient no renderizó la línea')
      process.exit(1)
    }
    console.log('SMOKE OK — out.html / initPresenterClient procesa frames y tema')
    process.exit(0)
  } catch (e) {
    console.error('SMOKE FAILED:')
    console.error(e)
    process.exit(1)
  }
}

try {
  await import('./src/main.js')
  console.log('SMOKE OK — main.js arrancó sin errores')
  process.exit(0)
} catch (e) {
  console.error('SMOKE FAILED:')
  console.error(e)
  process.exit(1)
}