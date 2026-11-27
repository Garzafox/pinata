import assert from 'node:assert/strict'
import { test } from 'node:test'
import { at, duration, fall, fallTimes, hop, step, toss } from './motion.ts'

const close = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`)

test('a fall starts at the crown, lands on its spot, bounces once and comes to rest there', () => {
  const f = fall({ x: 0, y: 5, z: 0 }, { x: 1, y: 0.2, z: 0 })
  const { drop, bounce } = fallTimes(f.from, f.to)
  close(at(f, 0).y, 5)
  close(at(f, drop).y, 0.2)
  close(at(f, drop).x, 1)
  assert.ok(at(f, drop + bounce / 2).y > 0.2)
  const end = at(f, duration(f))
  close(end.y, 0.2)
  close(end.x, 1)
})

test('a fall never goes below where it lies', () => {
  const f = fall({ x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: 0 })
  for (let t = 0; t <= duration(f); t += 0.01) assert.ok(at(f, t).y >= -1e-9)
})

test('a hop and a toss arc up between their ends and take their time', () => {
  const h = hop({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 })
  close(at(h, 0).y, 0)
  close(at(h, duration(h)).y, 1)
  assert.ok(at(h, duration(h) / 2).y > 0.5 + 0.5)
  const t = toss({ x: 0, y: 1, z: 0 }, { x: 4, y: 0, z: 0 })
  assert.ok(duration(t) > duration(h))
})

test('stepping says when it has ended', () => {
  const h = hop({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })
  assert.equal(step(h, 0.1), false)
  assert.equal(step(h, 1), true)
})
