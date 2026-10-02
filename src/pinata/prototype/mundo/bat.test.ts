import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WOOD } from '../fauna/hurt.ts'
import { BAT_R, Bat, CHARGE, SMASH, SWING, segDist2, sweptHits, swingDur } from './bat.ts'

/** runs the bat `s` seconds in 1/60 s steps, noting when it could hit */
function run(b: Bat, s: number) {
  const striking: number[] = []
  for (let t = 0; t < s; t += 1 / 60) {
    b.tick(1 / 60)
    if (b.striking) striking.push(b.t)
  }
  return striking
}

test('pressed and let go at once it is a tap: a wind-up, a strike when it can hit, a recovery, then rest', () => {
  const b = new Bat()
  assert.equal(b.press(), true)
  assert.equal(b.press(), false)
  run(b, 0.1)
  assert.equal(b.release(), 'tap')
  assert.equal(b.power(), WOOD)
  const hits = run(b, swingDur('tap') + 0.05)
  assert.ok(hits.length > 0)
  assert.ok(Math.min(...hits) >= SWING.tap.wind - 1e-9)
  assert.ok(Math.max(...hits) < SWING.tap.wind + SWING.tap.strike)
  assert.equal(b.phase, 'rest')
  assert.equal(b.release(), null)
})

test('held CHARGE seconds it is a smash, twice the power, with a longer recovery', () => {
  const b = new Bat()
  b.press()
  run(b, CHARGE - 0.05)
  assert.equal(b.charged, false)
  run(b, 0.1)
  assert.equal(b.charged, true)
  assert.equal(b.release(), 'smash')
  assert.equal(b.power(), WOOD * SMASH)
  assert.ok(swingDur('smash') > swingDur('tap'))
  run(b, swingDur('smash') - 0.05)
  assert.equal(b.phase, 'swing')
  run(b, 0.1)
  assert.equal(b.phase, 'rest')
})

test('a new swing forgets what the last one hit; a cancelled charge swings nothing', () => {
  const b = new Bat()
  b.press()
  b.release()
  b.hit.add('w:1')
  run(b, 1)
  b.press()
  b.release()
  assert.equal(b.hit.size, 0)
  run(b, 1)
  b.press()
  b.cancel()
  assert.equal(b.phase, 'rest')
})

test('pressed during a swing it is remembered: let go meanwhile, the tap follows as the swing ends; held, it charges from the press', () => {
  const b = new Bat()
  b.press()
  b.release()
  run(b, swingDur('tap') - 0.2)
  // a click in the recovery: not lost, the next tap swings as this one ends
  assert.equal(b.press(), true)
  assert.equal(b.release(), null)
  run(b, 0.25)
  assert.equal(b.phase, 'swing')
  assert.equal(b.kind, 'tap')
  run(b, swingDur('tap'))
  assert.equal(b.phase, 'rest')
  // held through the recovery and on: it charges, the time held before the swing ended counted
  b.press()
  b.release()
  run(b, swingDur('tap') - 0.3)
  b.press()
  run(b, 0.35)
  assert.equal(b.phase, 'charge')
  run(b, CHARGE - 0.3)
  assert.equal(b.charged, true)
  assert.equal(b.release(), 'smash')
  // put away meanwhile: nothing follows
  run(b, swingDur('smash') - 0.2)
  b.press()
  b.cancel()
  run(b, 0.5)
  assert.equal(b.phase, 'rest')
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
