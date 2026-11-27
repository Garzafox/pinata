import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Brain, type BrainInput, threatOf } from './brain.ts'
import { fsmBrain } from './fsm.ts'
import { KINDS, type KindKey } from './kinds.ts'
import { type Gardener, type Self, allRound } from './senses.ts'
import { DWELL, utilityBrain } from './utility.ts'

/** a kind's base piñata at (x, 0), home where it stands, seen by the all-round sense */
function input(kind: KindKey, x: number, g: Partial<Gardener>, over: Partial<BrainInput> = {}): BrainInput {
  const k = KINDS[kind]
  const self: Self = { x, z: 0, genes: k.base, noticed: false, panic: 0, sinceHurt: Infinity, home: { x, z: 0 }, territory: k.territory, hp: k.base.body.health, trust: 0 }
  const senses = allRound.sense(self, { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing', ...g })
  return { senses, temperament: k.base.temperament, current: 'graze', inFor: 10, ...over }
}

for (const brain of [utilityBrain, fsmBrain] as Brain[]) {
  test(`${brain.key}: a conejo flees the gardener running at it`, () => {
    assert.equal(brain.decide(input('conejo', 6, { vx: 4.2 })).intent, 'flee')
  })
  test(`${brain.key}: a gallo confronts the gardener standing in its territory`, () => {
    assert.equal(brain.decide(input('gallo', 3, {})).intent, 'confront')
  })
  test(`${brain.key}: a venado watches the gardener standing 12 m off`, () => {
    assert.equal(brain.decide(input('venado', 12, {})).intent, 'watch')
  })
  test(`${brain.key}: a conejo comes to food held out by a gardener standing still`, () => {
    assert.equal(brain.decide(input('conejo', 5, { held: 'food' })).intent, 'approach')
  })
  test(`${brain.key}: nobody near, it grazes or wanders`, () => {
    assert.ok(['graze', 'wander'].includes(brain.decide(input('venado', 200, {})).intent))
  })
}

test('threat grows as the gardener comes faster', () => {
  const slow = threatOf(input('conejo', 8, { vx: 1 }).senses)
  const fast = threatOf(input('conejo', 8, { vx: 4.2 }).senses)
  assert.ok(fast > slow)
})

test('utility: a calmer intent waits out the dwell, fleeing does not', () => {
  const calm = input('venado', 200, {}, { current: 'watch', inFor: DWELL / 2 })
  assert.equal(utilityBrain.decide(calm).intent, 'watch')
  const scared = input('conejo', 6, { vx: 4.2 }, { current: 'graze', inFor: 0 })
  assert.equal(utilityBrain.decide(scared).intent, 'flee')
})

test('utility: every decision carries its scores and a reason', () => {
  const d = utilityBrain.decide(input('conejo', 6, { vx: 4.2 }))
  assert.ok(d.scores && d.scores.flee > d.scores.graze)
  assert.ok(d.reason.length > 0)
})

test('utility: left alone, a piñata tires of grazing and wanders, then of wandering and grazes', () => {
  const far = input('conejo', 200, {})
  assert.equal(utilityBrain.decide({ ...far, current: 'graze', inFor: 2 }).intent, 'graze')
  assert.equal(utilityBrain.decide({ ...far, current: 'graze', inFor: 20 }).intent, 'wander')
  assert.equal(utilityBrain.decide({ ...far, current: 'wander', inFor: 20 }).intent, 'graze')
})

test('trust calms the threat of a gardener walking up', () => {
  const wary = input('conejo', 6, { vx: 2.2 })
  const trusting = { ...wary, senses: { ...wary.senses, trust: 0.8 } }
  assert.ok(threatOf(trusting.senses) < threatOf(wary.senses))
  assert.equal(utilityBrain.decide(wary).intent, 'flee')
  assert.notEqual(utilityBrain.decide(trusting).intent, 'flee')
})

for (const brain of [utilityBrain, fsmBrain] as Brain[]) {
  test(`${brain.key}: food on the ground draws it though it never saw the gardener`, () => {
    const far = input('conejo', 200, {})
    assert.equal(brain.decide({ ...far, senses: { ...far.senses, ground: 0.7 } }).intent, 'approach')
  })
}
