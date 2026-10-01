import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import { rng } from '../fauna/rng.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import type { Remembered } from '../fauna/wild.ts'
import { ARRIVES, BEATEN, CAP, type DawnCtx, FOLD_HITS, GardenLife, LEAVE_DAYS, type Pantry, TIMID, TRUST_LEFT, VISIT_HOURS, asleepAt, beaten, feed, gardenPantry, moveInCard, rivals, sendAway, timid } from './dwellers.ts'
import { GardenPlot } from './garden.ts'
import { type FoodKey, newBag } from './items.ts'

const card = (id: number, kind: 'gallo' | 'conejo' | 'cerdo' | 'venado' | 'monarca' | 'tortuga' = 'gallo', sex: 'macho' | 'hembra' = 'hembra') => ({ id, kind, sex })
/** a pantry holding these foods (each taken once), with blooms and a pond */
const pantry = (foods: FoodKey[] = [], blooms = 0, pond = 0): Pantry & { left: FoodKey[] } => {
  const left = [...foods]
  return { left, blooms, pond, take: (f) => (left.includes(f) ? (left.splice(left.indexOf(f), 1), true) : false) }
}
const ctx = (over: Partial<DawnCtx> = {}): DawnCtx => ({ pantry: pantry(['maiz', 'maiz', 'maiz', 'maiz', 'trebol', 'bellota']), met: () => true, notices: () => false, ...over })

test('cards settle in the garden up to CAP, once each, and fold back out', () => {
  const g = new GardenLife()
  for (let i = 1; i <= CAP; i++) assert.equal(g.settle(card(i)), true)
  assert.equal(g.settle(card(99)), false)
  assert.equal(g.settle(card(3)), false)
  assert.equal(g.fold(3)?.id, 3)
  assert.equal(g.fold(3), null)
  assert.equal(g.settle(card(99)), true)
})

test('rivals: two roosters, two bucks, a cerdo and a conejo; everyone else gets along', () => {
  assert.equal(rivals(card(1, 'gallo', 'macho'), card(2, 'gallo', 'macho')), true)
  assert.equal(rivals(card(1, 'gallo', 'macho'), card(2, 'gallo', 'hembra')), false)
  assert.equal(rivals(card(1, 'venado', 'macho'), card(2, 'venado', 'macho')), true)
  assert.equal(rivals(card(1, 'venado', 'hembra'), card(2, 'venado', 'hembra')), false)
  assert.equal(rivals(card(1, 'cerdo'), card(2, 'conejo')), true)
  assert.equal(rivals(card(1, 'conejo'), card(2, 'conejo', 'macho')), false)
  assert.equal(rivals(card(1, 'monarca'), card(2, 'tortuga')), false)
})

test('a resident eats its first food the garden has; the monarca nectar while something blooms; the pond dwellers while there is water', () => {
  const p = pantry(['zanahoria', 'maiz'])
  assert.equal(feed('conejo', p), true)
  assert.deepEqual(p.left, ['maiz'])
  assert.equal(feed('venado', p), false)
  assert.equal(feed('monarca', pantry([], 1)), true)
  assert.equal(feed('monarca', pantry(['maiz'])), false)
  assert.equal(feed('tortuga', pantry([], 0, 2)), true)
  assert.equal(feed('ajolote', pantry()), false)
})

test('happy with everything; fine on the first day without; unhappy, warned, then gone after LEAVE_DAYS dawns', () => {
  const g = new GardenLife()
  g.settle(card(1, 'gallo'))
  const r = g.residents[0]!
  assert.equal(g.mood(r, true), 'feliz')
  assert.equal(g.mood(r, false), 'bien')
  const a = g.dawn(1, ctx({ met: () => false }))
  assert.deepEqual([a.left.length, a.warned.map((x) => x.id), a.happy.length], [0, [1], 0])
  assert.equal(g.mood(r, false), 'triste')
  assert.equal(g.daysLeft(r), LEAVE_DAYS - 1)
  // a happy dawn clears it, and counts it happy
  assert.deepEqual(g.dawn(2, ctx()).happy.map((x) => x.id), [1])
  assert.equal(r.unhappy, 0)
  g.dawn(3, ctx({ met: () => false }))
  const b = g.dawn(4, ctx({ met: () => false }))
  assert.deepEqual(b.left.map((x) => x.id), [1])
  assert.equal(g.residents.length, 0)
  // the same dawn twice counts once
  assert.deepEqual(g.dawn(4, ctx()).left, [])
})

test('an unfed resident or a rival makes it unhappy', () => {
  const g = new GardenLife()
  g.settle(card(1, 'venado'))
  g.dawn(1, ctx({ pantry: pantry() }))
  assert.equal(g.residents[0]!.fed, false)
  assert.equal(g.residents[0]!.unhappy, 1)
  const h = new GardenLife()
  h.settle(card(1, 'cerdo'))
  h.settle(card(2, 'conejo'))
  h.dawn(1, ctx())
  assert.deepEqual(h.residents.map((r) => r.unhappy), [1, 1])
})

test('one visitor a day at most, of a kind that notices the garden and does not live there; it moves in given its wants, or leaves when its time is up', () => {
  const g = new GardenLife()
  assert.equal(g.dawn(1, ctx()).visit, null)
  let day = 1
  let v = null
  while (!v && day < 40) v = g.dawn(++day, ctx({ notices: (k) => k === 'cerdo' })).visit
  assert.equal(v?.kind, 'cerdo')
  assert.equal(v!.at, day * 24 + ARRIVES)
  assert.equal(g.visiting(v!.at - 1), false)
  assert.equal(g.tick(v!.at - 1, true), null)
  assert.equal(g.visiting(v!.at + 1), true)
  assert.equal(g.tick(v!.at + 1, false), null)
  assert.equal(g.tick(v!.at + 1, true), 'moveIn')
  assert.equal(g.moveIn(card(7, 'cerdo')), true)
  assert.equal(g.visit, null)
  // it lives here now, so it isn't a visitor again
  for (let d = day + 1; d < day + 40; d++) assert.equal(g.dawn(d, ctx({ notices: (k) => k === 'cerdo' })).visit, null)
  const h = new GardenLife()
  let w = null
  for (let d = 1; !w && d < 40; d++) w = h.dawn(d, ctx({ notices: () => true })).visit
  assert.ok(w)
  assert.equal(h.tick(w!.at + VISIT_HOURS, false), 'leave')
  assert.equal(h.visit, null)
})

test('a visit whose time ran out unseen (days skipped) is dropped at the next dawn, which may choose a new visitor', () => {
  const g = new GardenLife()
  g.visit = { kind: 'cerdo', at: 24 * 3 + ARRIVES, until: 24 * 3 + ARRIVES + VISIT_HOURS }
  // still within its day: it stays (and no second visitor)
  assert.equal(g.dawn(3, ctx({ notices: () => true })).visit?.kind, 'cerdo')
  assert.equal(g.visit?.at, 24 * 3 + ARRIVES)
  // two days on, it's long gone, and a dawn chooses afresh
  let v = null
  for (let d = 5; !v && d < 40; d++) v = g.dawn(d, ctx({ notices: () => true })).visit
  assert.ok(v)
  assert.ok(v!.at > 24 * 5)
  // a visit that ends at midnight exactly is dropped too
  const h = new GardenLife()
  h.visit = { kind: 'cerdo', at: 1, until: 24 * 4 }
  h.dawn(4, ctx())
  assert.equal(h.visit, null)
})

test('keepOnly drops the residents whose card is gone and says who', () => {
  const g = new GardenLife()
  for (const i of [1, 2, 3]) g.settle(card(i))
  assert.deepEqual(g.keepOnly(new Set([1, 3, 9])).map((r) => r.id), [2])
  assert.deepEqual(g.residents.map((r) => r.id), [1, 3])
  assert.deepEqual(g.keepOnly(new Set([1, 3])), [])
})

test('a kind not yet unlocked never visits', () => {
  const g = new GardenLife()
  for (let d = 1; d < 40; d++) assert.equal(g.dawn(d, ctx({ notices: () => true, unlocked: () => false })).visit, null)
})

test("the park's garden as a pantry: the comedero's maíz a bite at a time, a ripe crop, food thrown into the plot", () => {
  const meadow: Ground = { walkable: () => true, habitat: () => null }
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const plot = new GardenPlot({ dry: () => true })
  sim.place('maiz', 0, 0, 2, 'comedero')
  plot.sow('zanahoria', 3, 3, 0)
  sim.place('bellota', 1, 1, 1)
  sim.place('bellota', 50, 50, 1)
  const p = gardenPantry({ sim, plot, now: 48, inPlot: (x, z) => Math.abs(x) < 10 && Math.abs(z) < 10, blooms: 0, pond: 0 })
  assert.equal(p.take('maiz'), true)
  assert.equal(sim.tagged('comedero')?.bites, 1)
  assert.equal(p.take('maiz'), true)
  assert.equal(p.take('maiz'), false)
  assert.equal(p.take('zanahoria'), true)
  assert.equal(plot.crops.length, 0)
  assert.equal(p.take('bellota'), true)
  assert.equal(p.take('bellota'), false)
  assert.equal(sim.groundFood.length, 1)
})

test("the garden's life is saved and comes back; what's odd is dropped", () => {
  const g = new GardenLife()
  g.settle(card(1, 'gallo', 'macho'))
  g.settle(card(2, 'tortuga'))
  g.dawn(3, ctx({ met: (r) => r.id === 1 }))
  g.visit = { kind: 'monarca', at: 81, until: 93 }
  const h = new GardenLife()
  h.load(structuredClone(g.toJSON()))
  assert.deepEqual(h.toJSON(), g.toJSON())
  const k = new GardenLife()
  k.load({ residents: [{ id: 1, kind: 'dragon', sex: 'macho' }, { id: 2, kind: 'gallo', sex: 'x' }, { id: 3, kind: 'cerdo', sex: 'hembra', unhappy: 'x' }], visit: { kind: 'dragon', at: 1, until: 2 }, day: 'x' })
  assert.deepEqual(k.residents.map((r) => [r.id, r.unhappy]), [[3, 0]])
  assert.equal(k.visit, null)
  assert.equal(k.day, -1)
  k.load(null)
  assert.deepEqual(k.residents, [])
})

test('a visitor moving in gets a card of its kind with rolled genes; a resident sent away returns a blank card, and a caught one is wild again', () => {
  const card = moveInCard('monarca', 40, rng(3), 5, { x: 1, z: 2 })
  assert.deepEqual([card.id, card.kind, card.number, card.name, card.caught], [40, 'monarca', 58, 'La Monarca', { day: 5, x: 1, z: 2 }])
  const gallo = moveInCard('gallo', 41, rng(4), 5, { x: 300, z: -20 })
  const deck = [card, gallo]
  const bag = newBag()
  const cards = bag.carta
  const remembered: Remembered[] = []
  sendAway({ id: 40, kind: 'monarca', sex: card.sex, unhappy: 2, fed: false, hits: 0 }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(deck.map((c) => c.id), [41])
  assert.equal(bag.carta, cards + 1)
  assert.equal(remembered.length, 0)
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false, hits: 0 }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(remembered, [{ id: 41, kind: 'gallo', sex: gallo.sex, level: 1, genes: gallo.genes, trust: TRUST_LEFT, tamed: true, home: { x: 300, z: -20 } }])
  assert.equal(asleepAt(21), true)
  assert.equal(asleepAt(5.5), true)
  assert.equal(asleepAt(12), false)
})

test('a caught piñata that leaves the garden keeps its level, and it was tame', () => {
  const gallo = { ...moveInCard('gallo', 41, rng(4), 5, { x: 300, z: -20 }), level: 5 }
  const remembered: Remembered[] = []
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false, hits: 0 }, { deck: [gallo], bag: newBag(), remember: (m) => remembered.push(m) })
  assert.equal(remembered[0]?.level, 5)
  assert.equal(remembered[0]?.tamed, true)
})

test('each hit of the bat on a resident is an unhappy day on the spot, and the third in a day folds it', () => {
  const life = new GardenLife()
  life.settle(card(1))
  assert.equal(life.beat(9), null)
  assert.deepEqual([life.beat(1)!.folded, life.residents[0]!.unhappy], [false, 1])
  life.dawn(1, ctx())
  assert.equal(life.residents[0]!.hits, 0)
  for (let i = 1; i < FOLD_HITS; i++) assert.equal(life.beat(1)!.folded, false)
  assert.equal(life.beat(1)!.folded, true)
  assert.equal(life.has(1), false)
  assert.equal(new GardenLife().toJSON().residents.length, 0)
})

test("a beating lowers a resident's boldness for good; under TIMID it's timid", () => {
  const c = { genes: { temperament: { boldness: TIMID + BEATEN / 2 } } }
  assert.equal(timid(c), false)
  beaten(c)
  assert.ok(Math.abs(c.genes.temperament.boldness - (TIMID - BEATEN / 2)) < 1e-9)
  assert.equal(timid(c), true)
  for (let i = 0; i < 10; i++) beaten(c)
  assert.equal(c.genes.temperament.boldness, 0)
})

test("today's hits are saved with the residents", () => {
  const life = new GardenLife()
  life.settle(card(1))
  life.beat(1)
  const again = new GardenLife()
  again.load(JSON.parse(JSON.stringify(life.toJSON())))
  assert.equal(again.residents[0]!.hits, 1)
})

test('a happy dawn does not clear the unhappy days of a resident beaten that day', () => {
  const life = new GardenLife()
  life.settle(card(1))
  life.beat(1)
  assert.equal(life.residents[0]!.unhappy, 1)
  life.dawn(1, ctx())
  assert.equal(life.residents[0]!.unhappy, 1)
  assert.equal(life.residents[0]!.hits, 0)
  life.dawn(2, ctx())
  assert.equal(life.residents[0]!.unhappy, 0)
})

test('only the first hit in a day counts an unhappy day: a resident hit twice is warned at dawn, not lost', () => {
  const life = new GardenLife()
  life.settle(card(1))
  life.beat(1)
  life.beat(1)
  assert.equal(life.residents[0]!.unhappy, 1)
  assert.equal(life.residents[0]!.hits, 2)
  const r = life.dawn(1, ctx())
  assert.equal(life.has(1), true)
  assert.equal(life.residents[0]!.unhappy, 1)
  assert.deepEqual(r.left.map((x) => x.id), [])
  assert.deepEqual(r.warned.map((x) => x.id), [1])
})
