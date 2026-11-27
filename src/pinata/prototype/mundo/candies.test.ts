import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rng } from '../fauna/rng.ts'
import { CANDY_LIFE, Candies, PICK_R, SPILL_R } from './candies.ts'

test('a burst scatters its candy round where it burst, on walkable ground', () => {
  const c = new Candies()
  c.spill(10, 5, 8, 0, rng(1), () => true)
  assert.equal(c.list.length, 8)
  for (const k of c.list) assert.ok(Math.hypot(k.x - 10, k.z - 5) <= SPILL_R + 1e-9)
  const walled = new Candies()
  walled.spill(0, 0, 3, 0, rng(2), (x) => x < -100)
  assert.deepEqual(walled.list.map((k) => [k.x, k.z]), [[0, 0], [0, 0], [0, 0]])
})

test('walking over candy picks it up; what is left goes after CANDY_LIFE seconds', () => {
  const c = new Candies()
  c.spill(0, 0, 5, 0, rng(3), () => true)
  const near = c.list.filter((k) => Math.hypot(k.x - 1, k.z) <= PICK_R).length
  assert.equal(c.pickUp(1, 0, 10), near)
  assert.equal(c.list.length, 5 - near)
  assert.equal(c.pickUp(50, 50, CANDY_LIFE + 1), 0)
  assert.equal(c.list.length, 0)
})
