import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FRESH, heed, prune, raise } from './herd.ts'
import { KINDS } from './kinds.ts'

const conejo = (x: number, panic = 0) => ({ id: x, x, z: 0, kind: 'conejo' as const, genes: KINDS.conejo.base, panic })
const venado = (x: number) => ({ id: 1000 + x, x, z: 0, kind: 'venado' as const, genes: KINDS.venado.base, panic: 0 })

test('its own kind nearby panics, far away does not', () => {
  const a = raise(conejo(0), 0)
  assert.ok(heed(conejo(3), [a], 0.1, 0.1).panic > 0.5)
  assert.equal(heed(conejo(a.reach + 1), [a], 0.1, 0.1).panic, 0)
})

test('another kind hears it less, by half its vigilance', () => {
  const a = raise(conejo(0), 0)
  const own = heed(conejo(3), [a], 0.1, 0.1).panic
  const other = heed(venado(3), [a], 0.1, 0.1).panic
  assert.ok(other > 0 && other < own)
})

test('panic fades, and stale alarms are neither heard nor kept', () => {
  assert.ok(heed(conejo(3, 0.5), [], 1, 1).panic < 0.5)
  const a = raise(conejo(0), 0)
  assert.equal(heed(conejo(3), [a], FRESH + 1, 0.1).panic, 0)
  assert.equal(prune([a], FRESH + 1).length, 0)
})

test('it knows where the alarm came from', () => {
  const a = raise(conejo(2), 0)
  assert.deepEqual(heed(conejo(4), [a], 0.1, 0.1).from, { x: 2, z: 0 })
})

test('a piñata never hears its own alarm', () => {
  const me = conejo(0)
  const heard = heed(me, [raise(me, 0)], 0.1, 0.1)
  assert.equal(heard.panic, 0)
  assert.equal(heard.from, null)
})
