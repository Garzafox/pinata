import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STICK_DEAD, STICK_R, STICK_RUN, knobAt, stickFrom, stickRuns } from './stick.ts'

test('a drag up walks forward and a drag right walks right', () => {
  assert.deepEqual(stickFrom(0, -STICK_R), { x: 0, y: 1 })
  assert.deepEqual(stickFrom(STICK_R / 2, 0), { x: 0.5, y: -0 })
})

test('a drag past the rim is a full push of length 1 in the same direction', () => {
  const s = stickFrom(300, 400)!
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-9)
  assert.ok(Math.abs(s.x - 0.6) < 1e-9 && Math.abs(s.y + 0.8) < 1e-9)
})

test('a thumb that rests near the centre does not walk', () => {
  assert.equal(stickFrom(0, 0), null)
  assert.equal(stickFrom(STICK_R * STICK_DEAD * 0.9, 0), null)
  assert.notEqual(stickFrom(STICK_R * STICK_DEAD * 1.1, 0), null)
})

test('only a push past STICK_RUN runs', () => {
  assert.equal(STICK_RUN, 0.9)
  assert.equal(stickRuns(stickFrom(0, -STICK_R * 0.89)), false)
  assert.equal(stickRuns(stickFrom(0, -STICK_R * 0.95)), true)
  assert.equal(stickRuns(null), false)
  assert.equal(stickRuns(undefined), false)
})

test('the knob follows the thumb and stops at the rim', () => {
  assert.deepEqual(knobAt(3, -4), { x: 3, y: -4 })
  const k = knobAt(3 * STICK_R, -4 * STICK_R)
  assert.ok(Math.abs(k.x - 0.6 * STICK_R) < 1e-9 && Math.abs(k.y + 0.8 * STICK_R) < 1e-9)
})
