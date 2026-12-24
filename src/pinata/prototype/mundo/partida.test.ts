import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { addItem, newBag } from './items.ts'
import { COMEDERO, KEYS, Partida, SAVE_VERSION, START_HOURS, normalizeRemembered } from './partida.ts'
import { Pickups } from './pickups.ts'
import { Saver, memoryStore } from './store.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const pickups = (day = 0) => new Pickups({ trees: [10, 10, 1, 6], bounds: { x0: 0, z0: 0, x1: AREA, z1: AREA }, lawn: () => false, open: () => true }, day)

test('a new game: starting bag, empty deck, day 0 in the morning', async () => {
  const p = new Partida()
  await p.load(memoryStore())
  assert.deepEqual(p.bag, newBag())
  assert.deepEqual(p.deck, [])
  assert.equal(p.day, 0)
  assert.equal(p.hours, START_HOURS)
})

test('everything saved comes back', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'bellota', 3)
  p.areas.add('conejo', 5, 5, 40)
  p.day = 3
  p.progress.xp = 235
  p.candy = 17
  p.hearts = 2.5
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
  sim.tick(1 / 60, 0, 0)
  w.touched = true
  w.trust = 22
  w.level = 3
  w.hp = w.genes.body.health / 2
  const pk = pickups(3)
  pk.shake(0)
  const saver = new Saver(store)
  const garden = { h: new Float32Array(4).fill(0.25), wall: new Float32Array(4), pieces: [{ id: 1, key: 'arbol' as const, tx: 2, tz: 3, rot: 0, at: 0 }], crops: [], nextId: 2 }
  p.save(saver, { hours: 14.5, pickups: pk, sim, garden })
  await saver.flush()
  assert.deepEqual([...store.data.keys()].sort(), [...KEYS].sort())
  const q = new Partida()
  await q.load(store)
  assert.equal(q.bag.bellota, 3)
  assert.equal(q.day, 3)
  assert.equal(q.hours, 14.5)
  assert.equal(q.progress.xp, 235)
  assert.equal(q.progress.level, 2)
  assert.equal(q.candy, 17)
  assert.equal(q.hearts, 2.5)
  assert.equal(q.bag.bate, 1)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
  assert.equal(q.remembered.length, 1)
  assert.equal(q.remembered[0]!.trust, 22)
  assert.equal(q.remembered[0]!.level, 3)
  assert.equal(q.remembered[0]!.hp, w.genes.body.health / 2)
  const again = pickups(3)
  again.restore(q.pickups)
  assert.deepEqual(again.shake(0), [])
  assert.deepEqual(q.garden, garden)
})

test('an older save starts a new game', async () => {
  const store = memoryStore()
  await store.set('meta', { version: SAVE_VERSION - 1, day: 9, hours: 3 })
  await store.set('bag', { bellota: 9 })
  const p = new Partida()
  await p.load(store)
  assert.equal(p.day, 0)
  assert.equal(p.bag.bellota, 0)
})

test('a new day fades the areas, puts the pickups back and clears the food on the ground', () => {
  const p = new Partida()
  p.areas.add('gallo', 1, 1, 50)
  const pk = pickups(0)
  const f = pk.near(10, 10, 5)[0]
  if (f) pk.take(f.id)
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.throwFood('maiz', 0, 0)
  const hurt = sim.population.add(KINDS.gallo, { x: 1, z: 1 })
  hurt.touched = true
  hurt.hp = 3
  sim.population.remember(hurt)
  p.newDay(2, pk, sim)
  assert.equal(sim.population.memory.get(hurt.id)!.hp, undefined)
  assert.equal(p.day, 2)
  assert.ok(Math.abs(p.areas.get('gallo', 1, 1) - 50 * 0.8 * 0.8) < 1e-9)
  assert.equal(pk.day, 2)
  if (f) assert.ok(pk.near(10, 10, 5).some((q) => q.id === f.id))
  assert.equal(sim.groundFood.length, 0)
  p.newDay(1, pk, sim)
  assert.equal(p.day, 2)
})

test('reset empties the save and starts again', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'tuna', 2)
  p.garden = { nextId: 9 }
  p.progress.xp = 50
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
  assert.equal(p.garden, null)
  assert.equal(p.progress.xp, 0)
})

test('ids never repeat across saves: the next id is past every card and remembered piñata', async () => {
  const store = memoryStore()
  const p = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.population.nextId = 12
  p.deck.push({ id: 20, kind: 'gallo', sex: 'macho', level: 1, genes: KINDS.gallo.base, number: 56, name: 'El Gallo', caught: { day: 0, x: 0, z: 0 } })
  const saver = new Saver(store)
  p.save(saver, { hours: 9, pickups: pickups(), sim })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.nextId, 21)
})

test('the comedero is full each dawn, and a same-day save keeps what was taken', async () => {
  const store = memoryStore()
  const p = new Partida()
  assert.equal(p.comedero.left, COMEDERO)
  p.comedero.left = 1
  p.day = 2
  p.comedero.day = 2
  const saver = new Saver(store)
  p.save(saver, { hours: 10, pickups: pickups(2), sim: null })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.comedero.left, 1)
  q.newDay(3, pickups(2), null)
  assert.deepEqual(q.comedero, { day: 3, left: COMEDERO })
})

test("a remembered piñata keeps its level; one saved before levels is level 1", () => {
  const genes = KINDS.gallo.base
  const [a, b] = normalizeRemembered([
    { id: 1, kind: 'gallo', sex: 'macho', level: 4, tamed: true, genes, trust: 30, home: { x: 1, z: 2 } },
    { id: 2, kind: 'gallo', sex: 'macho', genes, trust: 30, home: { x: 1, z: 2 } },
  ])
  assert.deepEqual([a!.level, b!.level], [4, 1])
  assert.deepEqual([a!.tamed, b!.tamed], [true, false])
})

test('a save from before the bat and candy gets the wooden bat and no candy; a remembered piñata hurt past its health is whole', async () => {
  const store = memoryStore()
  store.data.set('meta', { version: SAVE_VERSION, day: 1, hours: 9 })
  store.data.set('bag', { carta: 2, maiz: 4 })
  const genes = KINDS.gallo.base
  store.data.set('remembered', [{ id: 3, kind: 'gallo', sex: 'macho', genes, trust: 10, hp: 99, home: { x: 0, z: 0 } }, { id: 4, kind: 'gallo', sex: 'macho', genes, trust: 10, hp: 12, home: { x: 0, z: 0 } }])
  const p = new Partida()
  await p.load(store)
  assert.equal(p.bag.bate, 1)
  assert.equal(p.bag.maiz, 4)
  assert.equal(p.candy, 0)
  assert.equal(p.hearts, null)
  assert.deepEqual(p.remembered.map((m) => m.hp), [undefined, 12])
})
