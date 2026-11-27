import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Mover, type MoveWorld, type Order, stepBody } from './body.ts'
import { rng } from './rng.ts'

const open: MoveWorld = { walkable: () => true }
const mover = (x: number, z = 0): Mover => ({ x, z, yaw: 0, state: 'idle', goal: null, pause: 0 })
const order = (over: Partial<Order>): Order => ({ intent: 'wander', from: { x: 0, z: 0 }, home: { x: 0, z: 0 }, walk: 1.5, run: 5, keep: 1.2, safe: 30, ...over })
const run = (m: Mover, o: Order, w: MoveWorld, s: number, check?: (m: Mover) => void) => {
  const r = rng(1)
  for (let t = 0; t < s; t += 1 / 60) {
    stepBody(m, o, w, 1 / 60, r)
    check?.(m)
  }
}

test('fleeing runs away from the threat', () => {
  const m = mover(3)
  run(m, order({ intent: 'flee' }), open, 1)
  assert.ok(m.x > 7.5, `x ${m.x}`)
  assert.equal(m.state, 'run')
})

test('fleeing never steps off walkable ground, and slides along a wall', () => {
  const wall: MoveWorld = { walkable: (x) => x < 5 }
  const m = mover(4)
  run(m, order({ intent: 'flee' }), wall, 2, (p) => assert.ok(wall.walkable(p.x, p.z), `off the ground at ${p.x}`))
  assert.ok(Math.hypot(m.x, m.z) > 6, `only got ${Math.hypot(m.x, m.z)} m away`)
})

test('a cornered flight stops instead of stepping back toward the threat', () => {
  const pen: MoveWorld = { walkable: (x, z) => x < 5 && Math.abs(z) < 1 }
  const m = mover(4)
  let d = Math.hypot(m.x, m.z)
  run(m, order({ intent: 'flee' }), pen, 3, (p) => {
    const now = Math.hypot(p.x, p.z)
    assert.ok(now >= d - 1e-9, `stepped back to ${now} m`)
    d = now
  })
  assert.equal(m.state, 'alert')
})

test('once safe it stops and looks back', () => {
  const m = mover(31)
  run(m, order({ intent: 'flee' }), open, 0.2)
  assert.equal(m.state, 'alert')
  assert.ok(Math.abs(m.x - 31) < 1e-9)
})

test('approaching stops at its keeping distance', () => {
  const m = mover(10)
  run(m, order({ intent: 'approach' }), open, 10)
  assert.ok(Math.abs(Math.hypot(m.x, m.z) - 1.2) < 0.2, `at ${Math.hypot(m.x, m.z)} m`)
  assert.equal(m.state, 'alert')
})

test('grazing stays put, eating', () => {
  const m = mover(4)
  run(m, order({ intent: 'graze' }), open, 2)
  assert.equal(m.x, 4)
  assert.equal(m.state, 'eat')
})

test('wandering stays near home', () => {
  const m = mover(0)
  run(m, order({ intent: 'wander' }), open, 60, (p) => assert.ok(Math.hypot(p.x, p.z) <= 10.5))
})

test('a body keeps its whole radius off a wall, not only its middle', () => {
  const wall: MoveWorld = { walkable: (x) => x < 5 }
  const goal = { x: 9, z: 0 }
  const o = order({ home: goal })
  for (const radius of [0.25, 0.5]) {
    const m = mover(2)
    m.goal = goal
    let far = -Infinity
    const r = rng(1)
    for (let t = 0; t < 8; t += 1 / 60) {
      stepBody(m, o, wall, 1 / 60, r, radius)
      far = Math.max(far, m.x + radius)
      if (!m.goal) m.goal = goal
    }
    assert.ok(far <= 5 + 1e-9, `radius ${radius}: its edge reached ${far}`)
  }
})
