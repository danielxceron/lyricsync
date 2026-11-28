import assert from 'node:assert/strict'
import { test } from 'vitest'
import { generateFile } from './exporters'
import { buildLine, makeWord, parseLyricJson } from './parsers'
import type { Line } from '../shared/types'

const second: Line = {
  id: 'l_test',
  text: 'Second line',
  startMs: 5000,
  endMs: null,
  words: [makeWord('Second', 5000, 5300), makeWord('line', 5600, null)]
}

const lines: Line[] = [buildLine('Hello world', 1000, 4000), second]

test('srt uses sequential and escaped text', () => {
  const out = generateFile('srt', { lines, includeWords: true })
  assert.match(out, /^1\n00:00:01,000 --> 00:00:04,000\nHello world/)
  assert.match(out, /2\n00:00:05,000 --> 00:00:07,000\nSecond line/)
})

test('srt-word uses sequential cue numbers and skips unsynced words', () => {
  const out = generateFile('srt-word', { lines, includeWords: true })
  const cues = (out.match(/^\d+$/gm) || []).map(Number)
  assert.deepEqual(cues, [1, 2, 3])
  assert.match(out, /1\n00:00:01,000 --> 00:00:04,000\nHello world/)
  assert.match(out, /2\n00:00:05,000 --> 00:00:05,300\nSecond/)
  assert.match(out, /3\n00:00:05,600 --> 00:00:05,900\nline/)
})

test('lrc emits offset metadata and word tags', () => {
  const out = generateFile('lrc', {
    lines,
    includeWords: true,
    offset: 250,
    defaultDuration: 2500
  })
  assert.match(out, /^\[offset:250\]/)
  assert.match(out, /\[00:01\.25\]Hello world/)
  assert.match(out, /\[00:05\.25\]<00:05\.25>Second <00:05\.85>line/)
})

test('lrc without offset omits metadata', () => {
  const out = generateFile('lrc', { lines })
  assert.ok(!out.startsWith('[offset:'))
})

test('vtt has header', () => {
  const out = generateFile('vtt', { lines })
  assert.match(out, /^WEBVTT/)
})

test('ass has script header and k-tags', () => {
  const out = generateFile('ass', { lines, includeWords: true })
  assert.match(out, /^\[Script Info\]/)
  assert.match(out, /Dialogue: 0,0:00:05\.00,0:00:07\.00,Default,,0,0,0,,/)
  assert.match(out, /\{\\k30\}Second/)
  assert.match(out, /\{\\k30\}line/)
})

test('json structured', () => {
  const out = generateFile('json', { lines, includeWords: true })
  const data = JSON.parse(out)
  assert.equal(data.format, 'lyricsync-json')
  assert.equal(data.version, 1)
  assert.equal(data.includeWords, true)
  assert.equal(data.lines.length, 2)
  assert.equal(data.lines[0].start, 1000)
  assert.equal(data.lines[1].words[0].end, 5300)
})

test('json wrapper round-trips through parseLyricJson', () => {
  const out = generateFile('json', { lines, includeWords: true })
  const parsed = parseLyricJson(out)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].text, 'Hello world')
  assert.equal(parsed[0].startMs, 1000)
  assert.equal(parsed[1].words[0].startMs, 5000)
  assert.equal(parsed[1].words[1].endMs, null)
})

test('json without words omits the words key', () => {
  const out = generateFile('json', { lines, includeWords: false })
  const data = JSON.parse(out)
  assert.ok(!('words' in data.lines[0]))
  assert.equal(data.lines[1].end, 5000 + 2000)
})

test('onlySynced filters unsynced lines', () => {
  const withUnsynced = [buildLine('No time', null, null), ...lines]
  const out = generateFile('srt', { lines: withUnsynced, onlySynced: true })
  assert.ok(!out.includes('No time'))
})

test('zero-duration cues fall back to the default duration', () => {
  const zero: Line = { ...buildLine('Same time', 250, 250) }
  const srt = generateFile('srt', { lines: [zero], defaultDuration: 1500 })
  assert.match(srt, /00:00:00,250 --> 00:00:01,750/)
  const vtt = generateFile('vtt', { lines: [zero], defaultDuration: 1500 })
  assert.match(vtt, /00:00:00\.250 --> 00:00:01\.750/)
  const ass = generateFile('ass', { lines: [zero], defaultDuration: 1500 })
  assert.match(ass, /0:00:01\.75/)
})

test('json normaliza letters a la longitud de la palabra', () => {
  const line = buildLine('Hola', 0, 1000)
  line.words[0].letters = [{ ch: 'H', ms: 0, endMs: 100 }]
  const out = generateFile('json', { lines: [line], includeWords: true })
  const data = JSON.parse(out)
  assert.equal(data.lines[0].words[0].letters.length, 4)
  assert.equal(data.lines[0].words[0].letters[0].ms, 0)
  assert.equal(data.lines[0].words[0].letters[1].ch, 'o')
  assert.equal(data.lines[0].words[0].letters[1].ms, null)
})

test('escaping prevents tag injection', () => {
  const evil = buildLine('1 <b>x</b> & y', 0, 500)
  const out = generateFile('srt', { lines: [evil] })
  assert.ok(out.includes('&lt;b&gt;'))
  assert.ok(!out.includes('<b>'))
})
