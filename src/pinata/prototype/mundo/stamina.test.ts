import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BREATH, DRAIN, Legs, RECOVER, SPRINT, WINDED } from './stamina.ts'
import { SWIM_DRAIN, SWIM_PACE, SWIM_SPRINT, SWIM_TIRED, WADE_PACE } from './swim.ts'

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

test('wading and swimming are slower than the walk', () => {
  const l = new Legs(2)
  l.water = 'wade'
  assert.equal(l.step(1 / 60, true, false), 2 * WADE_PACE)
  l.water = 'swim'
  assert.equal(l.step(1 / 60, true, false), 2 * SWIM_PACE)
  assert.equal(l.stamina, 1)
})

test('Shift swims faster and spends the stamina in SWIM_DRAIN seconds; with none it swims slowly', () => {
  const l = new Legs()
  l.water = 'swim'
  assert.equal(l.step(1 / 60, true, true), SWIM_PACE * SWIM_SPRINT)
  run(l, SWIM_DRAIN - 0.2, true, true)
  assert.ok(!l.winded)
  assert.equal(run(l, 0.4, true, true), SWIM_PACE * SWIM_TIRED)
  assert.ok(l.winded && SWIM_PACE * SWIM_TIRED > 0)
  let secs = 0
  while (l.winded && secs < 30) {
    l.step(1 / 60, true, true)
    secs += 1 / 60
  }
  assert.equal(l.step(1 / 60, true, true), SWIM_PACE * SWIM_SPRINT)
})

test('sprinting() is false with no ask, standing still, winded or wading, and true for the touch latch', () => {
  const l = new Legs()
  assert.equal(l.sprinting(true, true), true)
  assert.equal(l.sprinting(true, false), false)
  assert.equal(l.sprinting(false, true), false)
  l.latch = true
  assert.equal(l.sprinting(true, false), true)
  l.water = 'wade'
  assert.equal(l.sprinting(true, true), false)
  l.water = 'dry'
  run(l, DRAIN + 0.1, true, true)
  assert.equal(l.sprinting(true, true), false)
})
