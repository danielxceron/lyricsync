import assert from 'node:assert/strict'
import { test } from 'vitest'
import { parseLRC, parseLyricJson, parseSRT, parseVTT } from './parsers'

test('parseSRT basic', () => {
  const text = `1
00:00:01,000 --> 00:00:04,000
Hola mundo

2
00:00:05,000 --> 00:00:06,500
Segunda<b> linea</b>`
  const lines = parseSRT(text)
  assert.equal(lines.length, 2)
  assert.equal(lines[0].text, 'Hola mundo')
  assert.equal(lines[0].startMs, 1000)
  assert.equal(lines[0].endMs, 4000)
  assert.equal(lines[0].words.length, 2)
  assert.equal(lines[1].text, 'Segunda linea')
  assert.ok(lines[0].id)
  assert.ok(lines[0].words[0].id)
})

test('parseSRT ignores invalid blocks', () => {
  const text = `garbage

1
00:00:01,000 --> 00:00:04,000
ok`
  const lines = parseSRT(text)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].text, 'ok')
})

test('parseVTT with header and settings', () => {
  const text = `WEBVTT - comment

00:00:01.000 --> 00:00:04.000
Uno

00:00:05.000 --> 00:00:06.500
Dos
`
  const lines = parseVTT(text)
  assert.equal(lines.length, 2)
  assert.equal(lines[0].startMs, 1000)
  assert.equal(lines[1].text, 'Dos')
})

test('parseLRC with offset and word timestamps', () => {
  const text = `[ti:Test]
[offset:-500]
[00:12.50]One <00:12.80>two <00:13.10>three
[00:20.00]Nex`
  const lines = parseLRC(text)
  assert.equal(lines.length, 2)
  assert.equal(lines[0].startMs, 12500 - 500)
  const words = lines[0].words
  assert.equal(words[0].startMs, null)
  assert.equal(words[1].startMs, 12800 - 500)
  assert.equal(words[2].startMs, 13100 - 500)
  assert.equal(lines[1].startMs, 19500)
})

test('parseLRC multi timestamp line', () => {
  const text = `[00:10.00][00:20.00]repeat
`
  const lines = parseLRC(text)
  assert.equal(lines.length, 2)
  assert.equal(lines[0].startMs, 10000)
  assert.equal(lines[1].startMs, 20000)
  assert.equal(lines[0].endMs, 19999)
})

test('parseLyricJson preserves letters', () => {
  const data = JSON.stringify([
    {
      text: 'Hola',
      start: 0,
      end: 1000,
      words: [{ word: 'Hola', start: 0, letters: [{ ch: 'H', ms: 0 }] }]
    }
  ])
  const lines = parseLyricJson(data)
  assert.equal(lines[0].words[0].letters?.[0].ms, 0)
})

test('parseLyricJson accepts the wrapped lyricsync-json format', () => {
  const data = JSON.stringify({
    format: 'lyricsync-json',
    version: 1,
    offset: 250,
    defaultDuration: 2000,
    includeWords: true,
    lines: [
      {
        text: 'Adios',
        start: 1250,
        end: 3250,
        words: [
          {
            word: 'Adios',
            start: 1250,
            end: null,
            letters: [{ ch: 'A', ms: 1250, endMs: 3000 }]
          }
        ]
      }
    ]
  })
  const lines = parseLyricJson(data)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].text, 'Adios')
  assert.equal(lines[0].startMs, 1250)
  assert.equal(lines[0].words[0].letters?.[0].ms, 1250)
  assert.equal(lines[0].words[0].letters?.[0].endMs, 3000)
})

test('parseLyricJson ignores unknown wrapper fields', () => {
  const data = JSON.stringify({
    format: 'otra-app',
    version: 99,
    lines: [{ text: 'x', start: 10 }]
  })
  const lines = parseLyricJson(data)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].startMs, 10)
})

test('parseLyricJson throws on invalid json', () => {
  assert.throws(() => parseLyricJson('not json'))
})
