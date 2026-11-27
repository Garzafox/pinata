import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Soft, Trunks, separate } from './collide.ts'

test('a trunk blocks a body touching it, from any side and across grid squares', () => {
  const t = new Trunks([{ x: 3.9, z: 0, r: 0.4 }])
  assert.equal(t.blocked(4.5, 0, 0.3), true)
  assert.equal(t.blocked(3.3, 0.2, 0.3), true)
  assert.equal(t.blocked(5, 0, 0.3), false)
  assert.equal(t.blocked(3.9, 1, 0.3), false)
})

test('near lists only the trunks within reach', () => {
  const t = new Trunks([
    { x: 0, z: 0, r: 0.3 },
    { x: 2, z: 0, r: 0.3 },
    { x: 20, z: 0, r: 0.3 },
  ])
  assert.equal(t.near(1, 0, 1).length, 2)
})

const open = () => true
const run = (bodies: Soft[], walk: (x: number, z: number) => boolean, s: number) => {
  for (let t = 0; t < s; t += 1 / 60) separate(bodies, walk, 1 / 60)
}

test('two equal bodies overlapping are eased apart evenly', () => {
  const a: Soft = { x: 0, z: 0, r: 0.5, mass: 1 }
  const b: Soft = { x: 0.6, z: 0, r: 0.5, mass: 1 }
  separate([a, b], open, 1 / 60)
  assert.ok(a.x < 0 && b.x > 0.6)
  assert.ok(Math.abs(-a.x - (b.x - 0.6)) < 1e-9)
  run([a, b], open, 2)
  assert.ok(b.x - a.x > 0.99)
})

test('the heavier moves less', () => {
  const big: Soft = { x: 0, z: 0, r: 0.6, mass: 4 }
  const small: Soft = { x: 0.8, z: 0, r: 0.3, mass: 1 }
  run([big, small], open, 2)
  assert.ok(-big.x < small.x - 0.8)
})

test('a body against a wall stays on walkable ground and its partner takes the push', () => {
  const wall = (x: number, _z: number) => x < 1
  const a: Soft = { x: 0.9, z: 0, r: 0.5, mass: 1 }
  const b: Soft = { x: 0.5, z: 0, r: 0.5, mass: 1 }
  run([a, b], wall, 2)
  assert.ok(wall(a.x, a.z) && wall(b.x, b.z))
  assert.ok(a.x - b.x > 0.95, `${a.x - b.x}`)
})

test('bodies on the same spot are pushed apart all the same', () => {
  const a: Soft = { x: 1, z: 1, r: 0.3, mass: 1 }
  const b: Soft = { x: 1, z: 1, r: 0.3, mass: 1 }
  run([a, b], open, 1)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5)
})
