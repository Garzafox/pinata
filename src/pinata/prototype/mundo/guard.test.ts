import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DODGE, Guard, HEAL, REGEN_AFTER, SAFE_AFTER, TOUCH_FIGHT, attacksOn, heartsFor, shoveStep, spaceDoes } from './guard.ts'

test('3 hearts at level 1, one more every 2 levels, at most 8', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 11, 30].map(heartsFor), [3, 3, 4, 4, 5, 7, 8, 8])
})

test('a hit takes its power in hearts, then nothing lands for a moment; at no hearts the gardener faints', () => {
  const g = new Guard(3)
  assert.equal(g.hurt(0.5), 'hurt')
  assert.equal(g.hearts, 2.5)
  assert.equal(g.hurt(0.5), 'safe')
  g.tick(SAFE_AFTER + 0.01)
  assert.equal(g.hurt(2), 'hurt')
  g.tick(SAFE_AFTER + 0.01)
  assert.equal(g.hurt(1), 'faint')
  assert.equal(g.hearts, 0)
  g.revive()
  assert.equal(g.hearts, 3)
})

test('a dodge keeps hits off for a moment and needs its cooldown', () => {
  const g = new Guard(3)
  assert.equal(g.dodge(), true)
  assert.equal(g.hurt(1), 'safe')
  assert.equal(g.dodge(), false)
  g.tick(DODGE.safe + 0.01)
  assert.equal(g.hurt(1), 'hurt')
  g.tick(DODGE.cooldown)
  assert.equal(g.dodge(), true)
})

test('food from the hand heals, never past full; out of a fight a heart comes back each game hour', () => {
  const g = new Guard(4, 1)
  assert.equal(g.eat('maiz'), HEAL.maiz)
  assert.equal(g.eat('zanahoria'), 0.5)
  assert.equal(g.hearts, 2.5)
  g.hurt(0.5)
  g.tick(1, 3)
  assert.equal(g.hearts, 2, 'too soon after a hit')
  g.tick(REGEN_AFTER, 0.6)
  g.tick(0.1, 0.6)
  assert.equal(g.hearts, 3)
  g.tick(0.1, 5)
  assert.equal(g.hearts, 4)
  assert.equal(new Guard(4, 3.5).eat('maiz'), 0.5)
})

test('a new level grows the hearts', () => {
  const g = new Guard(3, 2)
  g.setMax(4)
  assert.deepEqual([g.max, g.hearts], [4, 3])
  g.setMax(3)
  assert.deepEqual([g.max, g.hearts], [3, 3])
})

test('on a touch screen the piñatas do not attack until the phone controls turn them on', () => {
  assert.equal(TOUCH_FIGHT, false)
  assert.equal(attacksOn(false), true)
  assert.equal(attacksOn(true), false)
  assert.equal(attacksOn(true, true), true)
})

test('Space dodges with the bat in the hand, and jumps with anything else or nothing', () => {
  assert.equal(spaceDoes('bate'), 'dodge')
  for (const hand of [null, 'maiz', 'carta'] as const) assert.equal(spaceDoes(hand), 'jump')
})

test('a shove carries its whole way over its time, whatever the frames, then is over', () => {
  const shove = { x: 3, z: -1.5, dur: 0.25, t: 0 }
  const way = { x: 0, z: 0 }
  for (let step = shoveStep(shove, 0.1); step; step = shoveStep(shove, 0.1)) {
    way.x += step.x
    way.z += step.z
  }
  assert.ok(Math.abs(way.x - 3) < 1e-9 && Math.abs(way.z + 1.5) < 1e-9)
  assert.equal(shoveStep(null, 0.1), null)
})
