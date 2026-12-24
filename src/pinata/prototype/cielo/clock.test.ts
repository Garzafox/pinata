import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY_SECONDS, DayClock } from './clock.ts'

test('a clock without a rate stands still', () => {
  const c = new DayClock(10)
  c.update(100)
  assert.equal(c.hours, 10)
})

test('a running clock takes DAY_SECONDS for a game day, and counts it at midnight', () => {
  const c = new DayClock(23, 4)
  c.run()
  c.update(DAY_SECONDS / 24 / 2)
  assert.ok(Math.abs(c.hours - 23.5) < 1e-9)
  assert.equal(c.day, 4)
  c.update(DAY_SECONDS / 24)
  assert.ok(Math.abs(c.hours - 0.5) < 1e-9)
  assert.equal(c.day, 5)
})

test('a transition moves the hours by itself; the running clock waits for it', () => {
  const c = new DayClock(17.5)
  c.run()
  c.dusk(12)
  c.update(12)
  assert.ok(Math.abs(c.hours - 21.5) < 1e-9)
  c.update(DAY_SECONDS / 24)
  assert.ok(Math.abs(c.hours - 22.5) < 1e-9)
})

test('setting the hour keeps the day, and run(0) stops it', () => {
  const c = new DayClock(8, 2)
  c.run()
  c.set(3)
  assert.equal(c.day, 2)
  c.run(0)
  c.update(1000)
  assert.equal(c.hours, 3)
})

test('dawn from the evening is the next day; from the small hours, the same one', () => {
  const c = new DayClock(21, 3)
  c.dawn(1)
  c.update(1)
  assert.equal(c.day, 4)
  const d = new DayClock(2, 3)
  d.dawn(1)
  assert.equal(d.day, 3)
})

test('only set() counts as a jump: the running clock and a transition move the hour without one', () => {
  const c = new DayClock(8)
  c.run()
  c.update(10)
  c.tween(17.5, 21.5, 4)
  c.update(2)
  c.update(2)
  assert.equal(c.jumps, 0)
  c.set(12)
  assert.equal(c.jumps, 1)
  c.set(12)
  assert.equal(c.jumps, 2)
})

test('an hour ahead from before midnight is the next day', () => {
  const c = new DayClock(23.5, 2)
  c.advance(1)
  assert.equal(c.day, 3)
  assert.ok(Math.abs(c.hours - 0.5) < 1e-9)
})
