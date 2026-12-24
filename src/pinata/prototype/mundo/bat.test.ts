import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BAT_R, Bat, STEP, SWING, SWING_DUR, segDist2, stepRoom, sweptHits } from './bat.ts'

/** runs the bat `s` seconds in 1/60 s steps: when it could hit, and how far the gardener stepped */
function run(b: Bat, s: number) {
  const striking: number[] = []
  let stepped = 0
  for (let t = 0; t < s; t += 1 / 60) {
    b.tick(1 / 60)
    stepped += b.advance()
    if (b.striking) striking.push(b.t)
  }
  return { striking, stepped }
}

test('the swing starts on the press: a wind-up, a strike when it can hit, a recovery, then rest', () => {
  const b = new Bat()
  b.press()
  assert.equal(b.phase, 'swing')
  const { striking } = run(b, SWING_DUR + 0.05)
  assert.ok(striking.length > 0)
  assert.ok(Math.min(...striking) >= SWING.wind - 1e-9)
  assert.ok(Math.max(...striking) < SWING.wind + SWING.strike)
  assert.equal(b.phase, 'rest')
})

test('one press during a swing is remembered: the next swing follows as this one ends', () => {
  const b = new Bat()
  b.press()
  b.hit.add('w:1')
  run(b, 0.2)
  b.press()
  b.press()
  assert.equal(b.hit.size, 1)
  run(b, SWING_DUR - 0.15)
  assert.equal(b.phase, 'swing')
  assert.ok(b.t < 0.1)
  assert.equal(b.hit.size, 0)
  run(b, SWING_DUR)
  assert.equal(b.phase, 'rest')
  b.press()
  b.press()
  b.cancel()
  run(b, SWING_DUR)
  assert.equal(b.phase, 'rest')
})

test('the gardener steps STEP.dist forward by the end of the strike, and no more in the recovery', () => {
  const b = new Bat()
  b.press()
  assert.ok(Math.abs(run(b, STEP.dur + 0.02).stepped - STEP.dist) < 1e-9)
  assert.equal(run(b, SWING_DUR).stepped, 0)
  b.press()
  assert.ok(Math.abs(run(b, SWING_DUR + 0.02).stepped - STEP.dist) < 1e-9)
})

test('the recovery can end early, the wind-up and the strike cannot; a remembered press then swings at once', () => {
  const b = new Bat()
  b.press()
  run(b, SWING.wind / 2)
  assert.equal(b.finish(), false)
  run(b, SWING.wind / 2 + SWING.strike / 2)
  assert.equal(b.striking, true)
  assert.equal(b.finish(), false)
  run(b, SWING.strike / 2 + 0.02)
  assert.equal(b.recovering, true)
  assert.equal(b.finish(), true)
  assert.equal(b.phase, 'rest')
  b.press()
  run(b, SWING.wind + SWING.strike + 0.02)
  b.press()
  b.finish()
  assert.equal(b.phase, 'swing')
  assert.equal(b.t, 0)
})

test('the step stops short of a body ahead, and only one ahead', () => {
  const p = { x: 0, z: 0 }
  assert.equal(stepRoom(0.3, p, 0, []), 0.3)
  assert.ok(Math.abs(stepRoom(0.3, p, 0, [{ x: STEP.keep + 0.1, z: 0 }]) - 0.1) < 1e-9)
  assert.equal(stepRoom(0.3, p, 0, [{ x: 0.2, z: 0 }]), 0)
  assert.equal(stepRoom(0.3, p, 0, [{ x: -0.5, z: 0 }, { x: 0.5, z: 2 }]), 0.3)
  assert.equal(stepRoom(0.3, p, Math.PI / 2, [{ x: 0, z: -0.5 }]), 0)
})

test('the bat meets a body it passes through between two frames, its own thickness counted', () => {
  const c = { x: 1, y: 0.5, z: 0 }
  assert.equal(segDist2(c, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }), 0)
  assert.ok(Math.abs(segDist2(c, { x: 0, y: 0, z: 0 }, { x: 0, y: 2, z: 0 }) - 1) < 1e-9)
  // swept from behind it (z −1) to past it (z +1): the frames either side miss, the path meets it
  const a0 = { x: 0.5, y: 0.5, z: -1 }
  const b0 = { x: 1.5, y: 0.5, z: -1 }
  const a1 = { x: 0.5, y: 0.5, z: 1 }
  const b1 = { x: 1.5, y: 0.5, z: 1 }
  assert.ok(segDist2(c, a0, b0) > 0.3 ** 2 && segDist2(c, a1, b1) > 0.3 ** 2)
  assert.equal(sweptHits(a0, b0, a1, b1, c, 0.3), true)
  // too high over it
  const up = (p: typeof c) => ({ ...p, y: p.y + 0.3 + BAT_R + 0.05 + 0.3 })
  assert.equal(sweptHits(up(a0), up(b0), up(a1), up(b1), c, 0.3), false)
})
