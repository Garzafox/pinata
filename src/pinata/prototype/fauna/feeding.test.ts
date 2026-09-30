import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Areas } from '../mundo/areas.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { CATCH_REACH, FaunaSim, KEEP } from './sim.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
const sim = (areas?: Areas) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound, areas })
const run = (f: FaunaSim, s: number, at: (t: number) => [number, number] = () => [0, 0]) => {
  for (let t = 0; t < s; t += DT) f.tick(DT, ...at(t))
}
const counting = (f: FaunaSim) => {
  const spent: string[] = []
  f.spend = (food) => (spent.push(food), true)
  return spent
}

test('a bold gallo eats maíz from the hand held out, one bite at a time', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 12)
  assert.ok(spent.length >= 2, `${spent.length} bites`)
  assert.ok(spent.every((s) => s === 'maiz'))
  assert.ok(w.trust > 0 && w.touched)
  assert.ok(Math.hypot(w.x, w.z) < 1.6)
})

test('held but not held out, it comes close and waits, and nothing is eaten', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  run(f, 8)
  assert.equal(spent.length, 0)
  assert.equal(w.trust, 0)
})

test('a timid conejo keeps its distance from the hand until it trusts enough', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.conejo, { x: 6, z: 0 })
  f.hand = 'trebol'
  f.offering = true
  run(f, 10)
  assert.equal(spent.length, 0)
  assert.ok(Math.hypot(w.x, w.z) > KEEP.food + 0.5)
})

test('food it ignores draws nothing from the hand', () => {
  const f = sim()
  const spent = counting(f)
  f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'bellota'
  f.offering = true
  run(f, 8)
  assert.equal(spent.length, 0)
})

test('an empty bag empties the hand', () => {
  const f = sim()
  f.spend = () => false
  const w = f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 8)
  assert.equal(f.hand, null)
  assert.equal(w.trust, 0)
})

test('thrown food is eaten whole by a piñata that wants it, even a timid one far from the gardener', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  f.throwFood('trebol', 43, 0)
  f.throwFood('bellota', 41, 1)
  run(f, 10)
  assert.deepEqual(f.groundFood.map((g) => g.food), ['bellota'])
  const gain = biteTrust('conejo', w.genes.temperament, 2, false)
  assert.ok(Math.abs(w.trust - gain) < 1e-9, `${w.trust} vs ${gain}`)
  f.clearGround()
  assert.equal(f.groundFood.length, 0)
})

test('the others of its kind that see it fed take a share, and so does its area', () => {
  const areas = new Areas()
  const f = sim(areas)
  const a = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 43, z: 2 })
  const gallo = f.population.add(KINDS.gallo, { x: 42, z: -2 })
  run(f, 0.5)
  f.throwFood('trebol', 40.5, 0)
  run(f, 3)
  assert.ok(a.trust > 0)
  assert.ok(b.trust > 0 && b.trust < a.trust)
  assert.equal(gallo.trust, 0)
  assert.ok(areas.get('conejo', 40, 0) > 0)
})

test('scaring costs trust, and a hit costs more', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = 40
  run(f, 1.5, (t) => [4.2 * t, 0])
  assert.equal(w.intent, 'flee')
  assert.equal(w.trust, 40 - SCARE)
  f.startle(w.id)
  assert.equal(w.trust, 40 - SCARE - HIT)
})

test('a new piñata starts from half of what its area thinks of the gardener', () => {
  const areas = new Areas()
  areas.add('venado', 30, 30, 60)
  const f = sim(areas)
  const w = f.population.add(KINDS.venado, { x: 30, z: 30 })
  run(f, 0.05)
  assert.equal(w.trust, 30)
})

test('a tame piñata follows the gardener and never flees them', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  run(f, 5)
  assert.equal(w.intent, 'approach')
  assert.ok(Math.abs(Math.hypot(w.x, w.z) - KEEP.tame) < 0.3, `${Math.hypot(w.x, w.z)}`)
  run(f, 1, (t) => [4.2 * t, 0])
  assert.notEqual(w.intent, 'flee')
})

test('a card catches a tame piñata in reach, and nothing else', () => {
  const f = sim()
  const shy = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  const far = f.population.add(KINDS.venado, { x: 20, z: 0 })
  run(f, 0.05)
  far.trust = TAME
  assert.equal(f.catch(shy.id), null)
  assert.equal(f.catch(far.id), null)
  shy.trust = TAME
  const v = f.version
  const caught = f.catch(shy.id)
  assert.ok(caught && caught.kind === 'conejo' && caught.id === shy.id)
  assert.ok(!f.wilds.includes(shy))
  assert.ok(f.version > v)
  assert.ok(CATCH_REACH >= 2)
})

test('piñatas on top of each other ease apart, and a venado shoves the gardener', () => {
  const f = sim()
  const a = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const v = f.population.add(KINDS.venado, { x: 0.2, z: 0 })
  f.tick(DT, 0, 0)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0)
  assert.ok(f.push.x < 0, `${f.push.x}`)
  assert.ok(v.x > 0.2)
})

test('a tame piñata eats nothing: thrown food is left for the others, the hand stays full', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.throwFood('trebol', 3, 0)
  f.hand = 'trebol'
  f.offering = true
  run(f, 6)
  assert.equal(f.groundFood.length, 1)
  assert.equal(spent.length, 0)
})

test("an area moves by the witnesses' share of a bite", () => {
  const areas = new Areas()
  const f = sim(areas)
  const w = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  f.throwFood('trebol', 41, 0)
  run(f, 4)
  const gain = biteTrust('conejo', w.genes.temperament, 2, false)
  assert.ok(Math.abs(areas.get('conejo', 40, 0) - gain * WITNESS) < 1e-9)
})

test('a hit costs exactly HIT, though it sets the piñata fleeing', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 5, z: 0 })
  run(f, 0.5)
  w.trust = 60
  f.startle(w.id)
  run(f, 1)
  assert.equal(w.intent, 'flee')
  assert.equal(w.trust, 60 - HIT)
})

test('a tame piñata keeps up with the gardener walking away', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  run(f, 10, (t) => [-2.2 * t, 0])
  assert.ok(Math.hypot(w.x - -22, w.z) < 4, `${Math.hypot(w.x + 22, w.z)} m behind`)
})

test('food thrown into water lands on the shore, and is eaten', () => {
  const shore: Ground = { walkable: (x) => x < 45, habitat: () => 'pradera' }
  const f = new FaunaSim({ ground: shore, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound })
  const w = f.population.add(KINDS.conejo, { x: 40, z: 5 })
  run(f, 0.1, () => [30, 0])
  const id = f.throwFood('trebol', 47, 0)
  assert.ok(id !== null)
  assert.ok(f.groundFood[0]!.x < 45)
  run(f, 10, () => [30, 0])
  assert.equal(f.groundFood.length, 0)
  assert.ok(w.trust > 0)
})

test('with nowhere walkable on the way, nothing is thrown', () => {
  const f = new FaunaSim({ ground: { walkable: () => false, habitat: () => null }, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound })
  assert.equal(f.throwFood('maiz', 3, 0), null)
  assert.equal(f.groundFood.length, 0)
})

test('food set down with several bites is eaten a bite at a time, and taken back by its tag', () => {
  const f = sim()
  const w = f.population.add(KINDS.gallo, { x: 40, z: 0 })
  f.place('maiz', 41, 0, 3, 'comedero')
  run(f, 4)
  const left = f.tagged('comedero')?.bites ?? 0
  assert.ok(left < 3, `${left} bites left`)
  assert.ok(w.trust > 0)
  assert.equal(f.takeTagged('comedero'), left)
  assert.equal(f.tagged('comedero'), null)
  assert.equal(f.takeTagged('comedero'), 0)
})
