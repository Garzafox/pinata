import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reachable } from './reach.ts'

const bounds = { x0: -20, z0: -20, x1: 20, z1: 20 }
const yard = (x: number, z: number) => !(Math.max(Math.abs(x - 10), Math.abs(z - 10)) >= 4 && Math.max(Math.abs(x - 10), Math.abs(z - 10)) < 5)

test('ground is reachable only if it can be walked to from the start', () => {
  const to = reachable(yard, bounds, { x: 0, z: 0 })
  assert.ok(to(-15, -15))
  assert.ok(to(18, 0))
  assert.ok(!to(10, 10), 'a closed yard')
  assert.ok(!to(14.5, 10), 'a wall')
  assert.ok(!to(50, 0), 'off the map')
})

test('a start in a wall begins at the nearest free ground', () => {
  const to = reachable((x, z) => Math.hypot(x, z) > 3, bounds, { x: 0, z: 0 })
  assert.ok(to(10, 0))
})
