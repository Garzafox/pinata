import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TAME } from './trust.ts'
import { makeCard, normalizeDeck } from './deck.ts'
import { KINDS } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { utilityBrain } from './utility.ts'
import { newWild, rememberOf, revive } from './wild.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }

test("a piñata appears at the level of its home, its body grown a tenth a level", () => {
  const p = new Population({ kinds: [KINDS.conejo], cap: 1, ...RING, levelAt: (home) => (home.x > 100 ? 4 : 1) }, rng(3))
  const near = p.add(KINDS.conejo, { x: 0, z: 0 })
  const far = p.add(KINDS.conejo, { x: 200, z: 0 })
  assert.deepEqual([near.level, far.level], [1, 4])
  const a = newWild(1, KINDS.conejo, { x: 0, z: 0 }, { x: 0, z: 0 }, rng(9))
  const b = newWild(1, KINDS.conejo, { x: 0, z: 0 }, { x: 0, z: 0 }, rng(9), 4)
  assert.ok(Math.abs(b.genes.body.health / a.genes.body.health - 1.3) < 1e-9)
  assert.equal(b.hp, b.genes.body.health)
  assert.deepEqual(b.genes.temperament, a.genes.temperament)
})

test('a remembered piñata comes back at its level', () => {
  const w = newWild(7, KINDS.gallo, { x: 0, z: 0 }, { x: 5, z: 5 }, rng(2), 3)
  w.touched = true
  const m = rememberOf(w)
  assert.equal(m.level, 3)
  assert.equal(revive(m, KINDS.gallo, rng(1)).level, 3)
  assert.equal(revive({ ...m, level: undefined }, KINDS.gallo, rng(1)).level, 1)
})

test('a higher level gives less trust a bite, and turning tame is told once', () => {
  const sim = new FaunaSim({ ground: meadow, kinds: [KINDS.conejo], cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const tamed: number[] = []
  sim.onTame = (w) => void tamed.push(w.id)
  const low = sim.population.add(KINDS.conejo, { x: 0, z: 0 })
  const high = sim.population.add(KINDS.conejo, { x: 0, z: 0 })
  high.level = 4
  high.genes = low.genes
  sim.ate(low, 'trebol', false)
  sim.ate(high, 'trebol', false)
  assert.ok(Math.abs(high.trust / low.trust - 0.76) < 0.02, `${high.trust} / ${low.trust}`)
  low.trust = TAME - 0.5
  sim.ate(low, 'trebol', false)
  sim.ate(low, 'trebol', false)
  assert.deepEqual(tamed, [low.id])
})

test('a caught piñata keeps its level on its card; a card from before levels is level 1', () => {
  const card = makeCard({ id: 3, kind: 'venado', sex: 'hembra', level: 5, genes: KINDS.venado.base, x: 0, z: 0, fought: false }, 2)
  assert.equal(card.level, 5)
  const [a, b] = normalizeDeck([card, { ...card, id: 4, level: undefined }])
  assert.deepEqual([a!.level, b!.level], [5, 1])
})

test('taming gives experience once per piñata: batted below TAME and fed back over, onTame is not told again', () => {
  const sim = new FaunaSim({ ground: meadow, kinds: [KINDS.conejo], cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const tamed: number[] = []
  sim.onTame = (w) => void tamed.push(w.id)
  const w = sim.population.add(KINDS.conejo, { x: 0, z: 0 })
  w.trust = TAME - 0.5
  sim.ate(w, 'trebol', false)
  assert.equal(w.tamed, true)
  w.trust = TAME - 0.5
  sim.ate(w, 'trebol', false)
  assert.deepEqual(tamed, [w.id])
  // and it's kept when it's remembered and comes back
  const back = revive(rememberOf(w), KINDS.conejo, rng(1))
  assert.equal(back.tamed, true)
  back.trust = TAME - 0.5
  sim.ate(back, 'trebol', false)
  assert.deepEqual(tamed, [w.id])
})
