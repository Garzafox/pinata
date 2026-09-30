import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from './kinds.ts'
import { type Gardener, type Self, allRound } from './senses.ts'

const self = (over: Partial<Self> = {}): Self => ({
  x: 10,
  z: 0,
  genes: KINDS.conejo.base,
  noticed: false,
  panic: 0,
  sinceHurt: Infinity,
  home: { x: 10, z: 0 },
  territory: 0,
  hp: KINDS.conejo.base.body.health,
  trust: 0,
  ...over,
})
const still: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }

test('running toward it is closing and louder than standing still', () => {
  const standing = allRound.sense(self(), still)
  const running = allRound.sense(self(), { ...still, vx: 4.2 })
  assert.equal(standing.closing, 0)
  assert.ok(Math.abs(running.closing - 4.2) < 1e-9)
  assert.ok(running.range > standing.range)
})

test('a more vigilant piñata notices from further', () => {
  const g = KINDS.conejo.base
  const dull = allRound.sense(self({ genes: { ...g, temperament: { ...g.temperament, vigilance: 0.1 } } }), still)
  const sharp = allRound.sense(self({ genes: { ...g, temperament: { ...g.temperament, vigilance: 0.9 } } }), still)
  assert.ok(sharp.range > dull.range)
})

test('once noticed, the gardener stays noticed a little past the range', () => {
  const s0 = allRound.sense(self(), still)
  const at = s0.range * 1.3
  assert.equal(allRound.sense(self({ x: at }), still).noticed, false)
  assert.equal(allRound.sense(self({ x: at, noticed: true }), still).noticed, true)
})

test('intruding only inside the territory it defends', () => {
  assert.equal(allRound.sense(self({ territory: 7, home: { x: 3, z: 0 } }), still).intruding, true)
  assert.equal(allRound.sense(self({ territory: 7, home: { x: 30, z: 0 } }), still).intruding, false)
  assert.equal(allRound.sense(self({ territory: 0, home: { x: 0, z: 0 } }), still).intruding, false)
})
