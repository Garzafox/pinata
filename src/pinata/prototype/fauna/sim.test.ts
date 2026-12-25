import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fsmBrain } from './fsm.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
const sim = (cap: number) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap, seed: 5, brain: utilityBrain, perception: allRound })
/** runs `s` seconds with the gardener at `at(t)` */
const run = (f: FaunaSim, s: number, at: (t: number) => [number, number] = () => [0, 0]) => {
  for (let t = 0; t < s; t += DT) f.tick(DT, ...at(t))
}

test('piñatas appear round the gardener, never more than the cap', () => {
  const f = sim(6)
  run(f, 8)
  assert.ok(f.wilds.length > 0 && f.wilds.length <= 6, `${f.wilds.length}`)
  assert.ok(f.version > 0)
})

test('they go once the gardener is far away', () => {
  const f = sim(6)
  run(f, 5)
  const first = f.wilds.map((w) => w.id)
  run(f, 0.6, () => [2000, 0])
  assert.ok(f.wilds.every((w) => !first.includes(w.id)))
})

test('a conejo flees the gardener running at it, and logs why', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 1.5, (t) => [4.2 * t, 0])
  assert.equal(w.intent, 'flee')
  assert.ok(w.x - 4.2 * 1.5 > 3, `gap ${w.x - 6.3}`)
  const last = w.log.at(-1)
  assert.equal(last?.to, 'flee')
  assert.ok(last && last.reason.length > 0)
})

test('a startled conejo sets its herd fleeing though they never saw the gardener', () => {
  const f = sim(0)
  const a = f.population.add(KINDS.conejo, { x: 100, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 104, z: 0 })
  run(f, 0.3)
  f.startle(a.id)
  run(f, 0.6)
  assert.equal(a.intent, 'flee')
  assert.equal(b.noticed, false)
  assert.equal(b.intent, 'flee')
})

test('a gallo runs at the gardener standing in its territory and stops close', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.gallo, { x: 0, z: 0 })
  run(f, 2, () => [4, 0])
  assert.equal(w.intent, 'confront')
  assert.ok(Math.abs(Math.hypot(w.x - 4, w.z) - 1.1) < 0.2, `at ${Math.hypot(w.x - 4, w.z)} m`)
})

test('switching the brain takes effect at the next thought', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.venado, { x: 12, z: 0 })
  run(f, 0.5)
  assert.ok(w.decision?.scores)
  f.setBrain(fsmBrain)
  run(f, 0.05)
  assert.equal(w.decision?.scores, null)
})

test('left alone, a piñata keeps changing between grazing and wandering', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.venado, { x: 60, z: 0 })
  run(f, 60)
  assert.ok(w.log.length >= 4, `only ${w.log.length} changes of mind`)
})

test('a frame with no time does not push the gardener again', () => {
  const f = sim(0)
  f.population.add(KINDS.gallo, { x: 0.1, z: 0 })
  f.tick(DT, 0, 0)
  assert.ok(f.push.x || f.push.z)
  f.tick(0, 0, 0)
  assert.deepEqual({ ...f.push }, { x: 0, z: 0 })
})
