import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BREATH, DRAIN, Legs, RECOVER, SPRINT, WINDED } from './stamina.ts'

/** steps the legs `secs` seconds in 1/60 s frames; the last frame's pace */
const run = (l: Legs, secs: number, moving: boolean, sprint: boolean) => {
  let pace = 0
  for (let t = 0; t < secs; t += 1 / 60) pace = l.step(1 / 60, moving, sprint)
  return pace
}

test('walking is the legs’ pace, sprinting SPRINT times it, and walking spends nothing', () => {
  const l = new Legs(2)
  assert.equal(run(l, 3, true, false), 2)
  assert.equal(l.stamina, 1)
  assert.equal(l.step(1 / 60, true, true), 2 * SPRINT)
  assert.ok(l.stamina < 1)
})

test('Shift held standing still spends nothing', () => {
  const l = new Legs()
  run(l, 3, false, true)
  assert.equal(l.stamina, 1)
})

test('a sprint runs dry in DRAIN seconds, then it is winded: slower, and no sprint till RECOVER is back', () => {
  const l = new Legs()
  run(l, DRAIN - 0.2, true, true)
  assert.ok(!l.winded)
  assert.equal(run(l, 0.4, true, true), WINDED)
  assert.ok(l.winded)
  // still holding Shift: it walks winded, getting its breath back, and sprints again once RECOVER is back
  let secs = 0
  while (l.winded) {
    const pace = l.step(1 / 60, true, true)
    assert.equal(pace, l.winded ? WINDED : 1)
    secs += 1 / 60
  }
  assert.ok(l.stamina >= RECOVER && secs > 1)
  assert.equal(l.step(1 / 60, true, true), SPRINT)
})

test('stamina comes back only after a breath, and faster standing than walking', () => {
  const stand = new Legs()
  const walk = new Legs()
  for (const l of [stand, walk]) run(l, DRAIN / 2, true, true)
  const half = stand.stamina
  run(stand, BREATH - 0.1, false, false)
  assert.equal(stand.stamina, half)
  run(stand, 1.1, false, false)
  run(walk, BREATH + 1, true, false)
  assert.ok(stand.stamina > walk.stamina && walk.stamina > half)
  run(stand, 30, false, false)
  assert.equal(stand.stamina, 1)
})

test('the sprint latch (a touch screen’s button) sprints without Shift', () => {
  const l = new Legs()
  l.latch = true
  assert.equal(l.step(1 / 60, true, false), SPRINT)
})
