import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Areas } from '../mundo/areas.ts'
import { BURST, CANDY, HIT_STOP, THIN, WAKE_AREA, WOOD, candyOf, hitsToDaze, thinChance } from './hurt.ts'
import { KINDS } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import { utilityBrain } from './utility.ts'
import { newWild, rememberOf, revive } from './wild.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const sim = (areas = new Areas()) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas })
const G = { x: 0, z: 0 }

test('the wooden bat dazes a level-1 conejo in 2 taps, a gallo in 4, a doe in 6 and a buck in 9', () => {
  const v = KINDS.venado
  const buck = { ...v.base.body, health: v.base.body.health * 1.3, toughness: v.base.body.toughness * 1.3 }
  assert.equal(hitsToDaze(KINDS.conejo.base.body, KINDS.conejo.catching.dazeAt, WOOD), 2)
  assert.equal(hitsToDaze(KINDS.gallo.base.body, KINDS.gallo.catching.dazeAt, WOOD), 4)
  assert.equal(hitsToDaze(v.base.body, v.catching.dazeAt, WOOD), 6)
  assert.equal(hitsToDaze(buck, v.catching.dazeAt, WOOD), 9)
  // a smash is about two taps
  assert.equal(hitsToDaze(KINDS.gallo.base.body, KINDS.gallo.catching.dazeAt, WOOD * 2), 2)
})

test('a buck is born sturdier than a doe (30% more health and toughness)', () => {
  const r = () => 0.5
  const buck = newWild(1, { ...KINDS.venado, sexes: ['macho'] }, G, G, r)
  const doe = newWild(2, { ...KINDS.venado, sexes: ['hembra'] }, G, G, r)
  assert.ok(Math.abs(buck.genes.body.health / doe.genes.body.health - 1.3) < 1e-9)
  assert.ok(Math.abs(buck.genes.body.toughness / doe.genes.body.toughness - 1.3) < 1e-9)
  assert.equal(buck.genes.body.speed, doe.genes.body.speed)
})

test('hits hurt it and cost trust, a hit-stop holds it, and at its daze line it is dazed and stands still', () => {
  const s = sim()
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  w.trust = 80
  const full = w.hp
  const first = s.hit(w.id, WOOD, { from: G })!
  assert.equal(first.kind, 'hit')
  assert.ok(w.hp < full)
  assert.equal(w.trust, 50)
  assert.equal(w.frozen, HIT_STOP)
  let last = first
  for (let i = 0; i < 10 && last.kind === 'hit'; i++) last = s.hit(w.id, WOOD, { from: G })!
  assert.equal(last.kind, 'dazed')
  assert.ok(w.hp <= w.genes.body.health * KINDS.gallo.catching.dazeAt)
  const at = { x: w.x, z: w.z }
  for (let i = 0; i < 10; i++) s.tick(0.1, 20, 20)
  assert.equal(w.state, 'dazed')
  assert.deepEqual({ x: w.x, z: w.z }, at)
})

test('a dazed piñata that wakes uncaught trusts the gardener not at all, and its area hears of it', () => {
  const areas = new Areas()
  const s = sim(areas)
  const w = s.population.add(KINDS.conejo, { x: 2, z: 0 })
  w.fresh = false
  while (s.hit(w.id, WOOD, { from: G })!.kind !== 'dazed');
  const before = areas.get('conejo', 2, 0)
  for (let t = 0; t < KINDS.conejo.catching.dazeSeconds + 0.5; t += 0.1) s.tick(0.1, 0, 0)
  assert.equal(w.dazed, 0)
  assert.equal(w.trust, 0)
  assert.ok(Math.abs(areas.get('conejo', 2, 0) - (before - WAKE_AREA)) < 1e-9)
  assert.notEqual(w.state, 'dazed')
})

test('at zero it bursts: gone, never remembered, and those that saw it and its area think far worse of you', () => {
  const areas = new Areas()
  const s = sim(areas)
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  const seer = s.population.add(KINDS.gallo, { x: 3, z: 0 })
  for (const x of [w, seer]) {
    x.fresh = false
    x.trust = 90
    x.senses = { ...allRound.sense({ x: x.x, z: x.z, genes: x.genes, noticed: false, panic: 0, sinceHurt: Infinity, home: x.home, territory: 0, hp: x.hp, trust: x.trust }, s.gardener) }
  }
  w.touched = true
  s.population.memory.set(w.id, rememberOf(w))
  let r = s.hit(w.id, WOOD, { from: G })!
  while (r.kind !== 'burst') r = s.hit(w.id, WOOD, { from: G })!
  assert.equal(r.wild, 'gallo')
  assert.ok(!s.wilds.includes(w))
  assert.ok(!s.population.memory.has(w.id))
  assert.equal(s.hit(w.id, WOOD, { from: G }), null)
  // the seer saw every hit (a quarter each) and the burst
  assert.ok(seer.trust <= 90 - BURST.seen)
  assert.ok(areas.get('gallo', 0, 0) <= -BURST.area)
})

test('a smash knocks it back and staggers it', () => {
  const s = sim()
  const w = s.population.add(KINDS.venado, { x: 1, z: 0 })
  w.fresh = false
  s.hit(w.id, WOOD * 2, { smash: true, from: G })
  assert.ok(w.x > 2)
  assert.ok(w.stagger > 0)
})

test('a card catches a dazed piñata (a fought catch) or a tame one, within reach', () => {
  const s = sim()
  const d = s.population.add(KINDS.conejo, { x: 2, z: 0 })
  const t = s.population.add(KINDS.conejo, { x: 0, z: 2 })
  const n = s.population.add(KINDS.conejo, { x: -2, z: 0 })
  for (const w of [d, t, n]) w.fresh = false
  t.trust = TAME
  while (s.hit(d.id, WOOD, { from: G })!.kind !== 'dazed');
  assert.equal(s.catch(n.id), null)
  assert.equal(s.catch(d.id, 1), null)
  assert.equal(s.catch(d.id)?.fought, true)
  assert.equal(s.catch(t.id)?.fought, false)
})

test('a hurt piñata heals over a game day, is remembered hurt, and is whole again at the next dawn', () => {
  const s = sim()
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  s.hit(w.id, WOOD, { from: G })
  const hurt = w.hp
  s.heal(0.05)
  assert.ok(Math.abs(w.hp - (hurt + w.genes.body.health * 0.05)) < 1e-9)
  s.heal(2)
  assert.equal(w.hp, w.genes.body.health)
  w.hp = 10
  const m = rememberOf(w)
  assert.equal(m.hp, 10)
  assert.equal(revive(m, KINDS.gallo, rng(1)).hp, 10)
  assert.equal(rememberOf(revive({ ...m, hp: undefined }, KINDS.gallo, rng(1))).hp, undefined)
  const p = new Population({ kinds: [KINDS.gallo], cap: 1, ...RING }, rng(1))
  p.memory.set(m.id, m)
  p.healMemory()
  assert.equal(p.memory.get(m.id)!.hp, undefined)
})

test("burst candy is the kind's base times its level, give or take a fifth", () => {
  for (let i = 0; i < 50; i++) {
    const r = rng(i)
    const c = candyOf('gallo', 3, r)
    assert.ok(c >= Math.round(CANDY.gallo * 3 * 0.8) && c <= Math.round(CANDY.gallo * 3 * 1.2), `${c}`)
  }
  assert.equal(candyOf('conejo', 1, () => 0), 2)
})

test('bursting many thins a kind out of an area', () => {
  assert.equal(thinChance(0), 0)
  assert.equal(thinChance(THIN.from), 0)
  assert.equal(thinChance(THIN.to), 1)
  assert.ok(Math.abs(thinChance((THIN.from + THIN.to) / 2) - 0.5) < 1e-9)
  const empty = new Population({ kinds: [KINDS.conejo], cap: 50, ...RING, thin: () => 1 }, rng(4))
  const full = new Population({ kinds: [KINDS.conejo], cap: 50, ...RING, thin: () => 0 }, rng(4))
  for (let i = 0; i < 40; i++) {
    empty.update(0, 0, meadow)
    full.update(0, 0, meadow)
  }
  assert.equal(empty.wilds.length, 0)
  assert.ok(full.wilds.length > 10)
})

test('a piñata still under its daze line is dazed again by the next hit', () => {
  const s = sim()
  const w = s.population.add(KINDS.conejo, { x: 0, z: 0 })
  w.fresh = false
  // daze it
  while (s.hit(w.id, WOOD, { from: G })!.kind !== 'dazed');
  const dazedHp = w.hp
  // let it wake
  for (let t = 0; t < KINDS.conejo.catching.dazeSeconds + 0.1; t += 0.1) s.tick(0.1, 0, 0)
  assert.equal(w.dazed, 0)
  // it's still weak; a light touch should daze it, not burst it
  const result = s.hit(w.id, 0.5, { from: G })
  assert.equal(result!.kind, 'dazed')
  assert.ok(w.hp > 0)
})

test('a thrown card meets the nearest piñata on its line, within its range', () => {
  const s = sim()
  const a = s.population.add(KINDS.gallo, { x: 3, z: 0.2 })
  const b = s.population.add(KINDS.gallo, { x: 5, z: 0 })
  s.population.add(KINDS.gallo, { x: 2, z: 2 })
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 8), a)
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 2.5), null)
  assert.equal(s.cardAlong(G, { x: -1, z: 0 }, 8), null)
  a.x = 3
  a.z = 1
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 8), b)
})
