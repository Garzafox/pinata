import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STICK_DEAD, STICK_R, STICK_RUN, knobAt, sprints, stickFrom, stickRuns, walkAxes } from './stick.ts'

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

test('the joystick walks as the keys do, and the two add', () => {
  assert.deepEqual(walkAxes(new Set(), { x: 0.5, y: 0.8 }), { f: 0.8, r: 0.5 })
  assert.deepEqual(walkAxes(new Set(['w', 'arrowleft'])), { f: 1, r: -1 })
  assert.deepEqual(walkAxes(new Set(['s']), { x: 0, y: 1 }), { f: 0, r: 0 })
  assert.deepEqual(walkAxes(new Set(), null), { f: 0, r: 0 })
})

test('Shift sprints, and so does a push past STICK_RUN', () => {
  assert.equal(sprints(new Set(['shift'])), true)
  assert.equal(sprints(new Set(), { x: 0, y: 1 }), true)
  assert.equal(sprints(new Set(), { x: 0, y: 0.5 }), false)
})
