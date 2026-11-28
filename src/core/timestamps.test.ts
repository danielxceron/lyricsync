import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  msToAssTs,
  msToDisplay,
  msToLrcTs,
  msToShort,
  msToSrtTs,
  msToVttTs,
  tsToMs
} from './timestamps'

test('msToSrtTs formats and floors decimals', () => {
  assert.equal(msToSrtTs(0), '00:00:00,000')
  assert.equal(msToSrtTs(61001), '00:01:01,001')
  assert.equal(msToSrtTs(3661000), '01:01:01,000')
  assert.equal(msToSrtTs(1234.99), '00:00:01,234')
})

test('msToVttTs uses dot separator', () => {
  assert.equal(msToVttTs(61001), '00:01:01.001')
})

test('msToLrcTs uses centiseconds', () => {
  assert.equal(msToLrcTs(61001), '01:01.00')
  assert.equal(msToLrcTs(1250), '00:01.25')
})

test('msToAssTs uses h:mm:ss.cc', () => {
  assert.equal(msToAssTs(3661005), '1:01:01.00')
  assert.equal(msToAssTs(1250), '0:00:01.25')
})

test('msToDisplay and msToShort', () => {
  assert.equal(msToDisplay(61001), '00:01:01.001')
  assert.equal(msToShort(61001), '01:01.00')
})

test('tsToMs parses mm:ss,mmm and hh:mm:ss.mmm', () => {
  assert.equal(tsToMs('00:01:01,001'), 61001)
  assert.equal(tsToMs('00:01:01.001'), 61001)
  assert.equal(tsToMs('01:30.500'), 90500)
  assert.equal(tsToMs('01:30.50'), 90500)
  assert.equal(tsToMs(''), 0)
})

test('tsToMs handles garbage safely', () => {
  assert.equal(tsToMs('00:00:00,000'), 0)
  assert.equal(tsToMs('abc'), 0)
})
