import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CELLS, Heightfield, WATER } from './terrain.ts'

test('wet: a plot nothing dips into is dry, so its water plane can stay undrawn', () => {
  const f = new Heightfield()
  assert.equal(f.wet(), false)
})

test('wet: digging shows at once, while the mesh is still pending, and after the flush', () => {
  const f = new Heightfield()
  f.sculpt('dig', 0, 0, 3, 1)
  assert.equal(f.pending, true)
  assert.equal(f.wet(), true)
  f.flush()
  assert.equal(f.wet(), true)
})

test('wet: a vertex exactly at the water line counts (the plane ties with it and draws), one just above does not', () => {
  const f = new Heightfield()
  const middle = Math.floor(CELLS / 2) + 7
  const dry = new Float32Array(CELLS).fill(0.5)
  const at = dry.slice()
  at[middle] = WATER
  assert.ok(f.restore(at, f.wall))
  assert.equal(f.wet(), true)
  const above = dry.slice()
  above[middle] = WATER + 0.01
  assert.ok(f.restore(above, f.wall))
  assert.equal(f.wet(), false)
})

test('wet: the answer follows the mesh version, so refilling the pond dries it again', () => {
  const f = new Heightfield()
  f.sculpt('dig', 0, 0, 3, 1)
  f.flush()
  assert.equal(f.wet(), true)
  assert.ok(f.restore(new Float32Array(CELLS).fill(0.5), f.wall))
  assert.equal(f.wet(), false)
})
