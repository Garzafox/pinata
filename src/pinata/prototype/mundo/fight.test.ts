import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WOOD, damageOf } from '../fauna/hurt.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { rng } from '../fauna/rng.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { SWING, SWING_DUR } from './bat.ts'
import { FOLD_HITS, GardenLife } from './dwellers.ts'
import { FAINT_FOR, Fight, type FightGame } from './fight.ts'
import { DODGE, SAFE_AFTER } from './guard.ts'
import { addItem, type ItemKey } from './items.ts'
import { Pickups } from './pickups.ts'
import type { Strike } from '../fauna/sim.ts'
import { newCard } from '../fauna/deck.ts'
import { Partida } from './partida.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }

function setup(over: Partial<FightGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const life = new GardenLife()
  const said: string[] = []
  const earned: string[] = []
  let shooed = 0
  const game: FightGame = {
    sim,
    partida,
    life,
    where: () => ({ x: 1, z: 1 }),
    shoo: () => void shooed++,
    walkable: () => true,
    say: (t) => void said.push(t),
    xp: (w) => void earned.push(w),
    r: rng(5),
    ...over,
  }
  return { fight: new Fight(game), sim, partida, life, said, earned, shooed: () => shooed }
}

function swingAt(f: Fight, t: Parameters<Fight['strike']>[0]) {
  f.bat.press()
  const r = f.strike(t)
  for (let s = 0; s < SWING_DUR + 0.2; s += 1 / 60) {
    f.tick(1 / 60, 50, 50)
    f.game.sim.tick(1 / 60, 50, 50)
  }
  return r
}

test('a swing strikes a piñata once, starting a hit-stop that holds the swing a moment', () => {
  const { fight, sim } = setup()
  const w = sim.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  fight.bat.press()
  assert.equal(fight.strike({ kind: 'wild', id: w.id })?.what, 'hit')
  assert.equal(fight.strike({ kind: 'wild', id: w.id }), null)
  assert.ok(fight.stop > 0)
  fight.tick(0.02, 50, 50)
  assert.equal(fight.bat.t, 0)
  fight.tick(0.1, 50, 50)
  fight.tick(0.1, 50, 50)
  assert.ok(fight.bat.t > 0)
})

test('burst: its candy spills where it stood, the win is earned, and walking over the candy picks it up', () => {
  const { fight, sim, partida, earned, said } = setup()
  const w = sim.population.add(KINDS.conejo, { x: 3, z: 0 })
  w.fresh = false
  let r = swingAt(fight, { kind: 'wild', id: w.id })
  while (r?.what !== 'burst') r = swingAt(fight, { kind: 'wild', id: w.id })
  assert.deepEqual(earned, ['fightWin'])
  const n = fight.candies.list.length
  assert.ok(n >= 2)
  assert.match(said.join(' | '), /reventó/)
  let got = 0
  for (const c of [...fight.candies.list]) got += fight.tick(0.01, c.x, c.z)
  assert.equal(got, n)
  assert.equal(partida.candy, n)
})

test('a dazing hit says a card catches it now', () => {
  const { fight, sim, said } = setup()
  const w = sim.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  let r = swingAt(fight, { kind: 'wild', id: w.id })
  while (r?.what === 'hit') r = swingAt(fight, { kind: 'wild', id: w.id })
  assert.equal(r?.what, 'dazed')
  assert.match(said.at(-1)!, /dazed/)
})

test("hitting a resident beats it, and the third in a day folds it into its card to rest until tomorrow", () => {
  const { fight, partida, life } = setup()
  partida.day = 4
  const card = newCard(7, 'cerdo', 'hembra', structuredClone(KINDS.gallo.base), 4, 0, 0)
  const bold = card.genes.temperament.boldness
  partida.deck.push(card)
  life.settle(card)
  const hits = Array.from({ length: FOLD_HITS }, () => swingAt(fight, { kind: 'resident', id: 7 })?.what)
  assert.deepEqual(hits, [...Array(FOLD_HITS - 1).fill('beaten'), 'folded'])
  assert.equal(life.has(7), false)
  assert.equal(card.rest, 5)
  assert.ok(card.genes.temperament.boldness < bold)
})

test('hitting the visitor sends it off', () => {
  const { fight, life, shooed } = setup()
  life.visit = { kind: 'monarca', at: 0, until: 24 }
  assert.equal(swingAt(fight, { kind: 'visitor' })?.what, 'fled')
  assert.equal(shooed(), 1)
})

test('a strike on a resident that is not drawn returns null and changes nothing', () => {
  const { fight, partida, life } = setup({ where: () => null })
  partida.day = 1
  const card = newCard(7, 'gallo', 'hembra', structuredClone(KINDS.gallo.base), 1, 0, 0)
  partida.deck.push(card)
  life.settle(card)
  const before = { unhappy: life.residents[0]!.unhappy, hits: life.residents[0]!.hits }
  fight.bat.press()
  const r = fight.strike({ kind: 'resident', id: 7 })
  assert.equal(r, null)
  assert.deepEqual({ unhappy: life.residents[0]!.unhappy, hits: life.residents[0]!.hits }, before)
  assert.equal(fight.stop, 0)
})

const HERE = { x: 0, z: 0 }

const peck = (power = 0.5, knock = 0.3): Strike => ({ id: 1, kind: 'gallo', move: 'peck', power, knock, from: { x: 1, z: 0 } })

function hands(start: ItemKey | null) {
  const pickups = new Pickups({ trees: [], bounds: { x0: 0, z0: 0, x1: 1, z1: 1 }, lawn: () => false, open: () => false }, 0)
  const held = { now: start as ItemKey | null }
  const t = setup({ hand: () => held.now, letGo: () => void (held.now = t.partida.bag[held.now!] > 0 ? held.now : null), pickups })
  return { ...t, held, pickups }
}

test('a landing takes its power from the hearts and knocks the gardener away from it; the food held drops at their feet', () => {
  const { fight, partida, sim, held, said } = hands('maiz')
  addItem(partida.bag, 'maiz', 2)
  const hearts = fight.guard.hearts
  const r = fight.struck(peck(0.5, 0.3), HERE)
  assert.equal(r.what, 'hurt')
  assert.equal(fight.guard.hearts, hearts - 0.5)
  assert.deepEqual(r.knock, { x: -0.3, z: 0 })
  assert.equal(partida.bag.maiz, 1)
  assert.equal(sim.groundFood.length, 1)
  assert.equal(held.now, 'maiz')
  assert.match(said.at(-1)!, /Gallo: −0.5 ♥/)
  assert.equal(fight.struck(peck(), HERE).what, 'safe')
  fight.tick(SAFE_AFTER + 0.01, 50, 50)
  fight.guard.dodge()
  assert.equal(fight.struck(peck(), HERE).what, 'safe')
  fight.tick(DODGE.safe + 0.01, 50, 50)
  assert.equal(fight.struck(peck(), HERE).what, 'hurt')
})

test('at no hearts the gardener faints: the stack in hand (never the bat) left where they fell, no moves meanwhile, and they wake with every heart', () => {
  const { fight, partida, sim, held, pickups } = hands('tuna')
  addItem(partida.bag, 'tuna', 4)
  fight.guard.hearts = 0.5
  assert.equal(fight.struck(peck(1), HERE).what, 'faint')
  assert.equal(fight.down, 0)
  assert.equal(sim.down, true)
  assert.equal(partida.bag.tuna, 0)
  assert.equal(held.now, null)
  const lying = pickups.near(0, 0, 1)
  assert.deepEqual(lying.map((p) => [p.item, p.n]), [['tuna', 4]])
  assert.equal(fight.struck(peck(), HERE).what, 'safe')
  assert.equal(fight.fainting(FAINT_FOR - 0.1), false)
  assert.equal(fight.fainting(0.2), true)
  fight.wake()
  assert.equal(fight.down, null)
  assert.equal(sim.down, false)
  assert.equal(fight.guard.hearts, fight.guard.max)
  const bat = hands('bate')
  bat.fight.guard.hearts = 0.5
  bat.fight.struck(peck(1), HERE)
  assert.equal(bat.partida.bag.bate, 1)
  assert.equal(bat.pickups.near(0, 0, 1).length, 0)
})

test('the hearts come back with the game hours out of a fight, not while the gardener is down', () => {
  const { fight } = setup()
  fight.guard.hearts = 1
  fight.tick(20, 50, 50)
  fight.byTheHour(2)
  assert.equal(fight.guard.hearts, 3)
  fight.guard.hearts = 1
  fight.down = 0
  fight.byTheHour(2)
  assert.equal(fight.guard.hearts, 1)
})

test('the hearts start from the save, within the level’s most', () => {
  const partida = new Partida()
  partida.hearts = 1.5
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const f = new Fight({ sim, partida, life: new GardenLife(), where: () => null, shoo: () => {}, walkable: () => true, say: () => {}, xp: () => {}, r: rng(1) })
  assert.deepEqual([f.guard.hearts, f.guard.max], [1.5, 3])
})

test('a dodge does not end the wind-up or the strike of a swing; in the recovery it ends the swing', () => {
  const { fight } = setup()
  fight.bat.press()
  assert.equal(fight.dodge(), false)
  fight.tick(SWING.wind + 0.01, 50, 50)
  assert.equal(fight.dodge(), false)
  assert.equal(fight.bat.phase, 'swing')
  assert.equal(fight.guard.cool, 0, 'a refused dodge costs no cooldown')
  fight.bat.press()
  fight.tick(SWING.strike, 50, 50)
  assert.ok(fight.bat.recovering)
  assert.equal(fight.dodge(), true)
  assert.equal(fight.bat.phase, 'rest', 'the remembered press is dropped too')
})

test('no dodge in its cooldown or while the gardener is down', () => {
  const { fight } = setup()
  assert.equal(fight.dodge(), true)
  assert.equal(fight.dodge(), false)
  fight.tick(DODGE.cooldown + 0.01, 50, 50)
  fight.down = 0
  assert.equal(fight.dodge(), false)
})

function play(f: Fight, t: { kind: 'wild'; id: number }, s: number) {
  for (let i = 0; i < s * 60; i++) {
    f.tick(1 / 60, 50, 50)
    f.game.sim.tick(1 / 60, 50, 50)
    if (f.bat.striking) f.strike(t)
  }
}

function oneHitFromDaze(kind: 'conejo' | 'gallo' | 'venado') {
  const s = setup()
  const w = s.sim.population.add(KINDS[kind], { x: 1, z: 0 })
  w.fresh = false
  const t = { kind: 'wild' as const, id: w.id }
  const line = w.genes.body.health * KINDS[kind].catching.dazeAt
  while (w.hp - damageOf(WOOD, w.genes.body.toughness) > line) swingAt(s.fight, t)
  return { ...s, w, t }
}

for (const kind of ['conejo', 'gallo', 'venado'] as const) {
  test(`${kind}: the swing that waits does not run after a hit dazes`, () => {
    const { fight, sim, w, t } = oneHitFromDaze(kind)
    fight.bat.press()
    fight.bat.press()
    play(fight, t, SWING.wind + 0.02)
    assert.ok(w.dazed > 0)
    const hp = w.hp
    play(fight, t, SWING_DUR * 3)
    assert.ok(sim.wilds.includes(w))
    assert.equal(w.hp, hp)
    assert.equal(fight.bat.phase, 'rest')
  })

  test(`${kind}: a late click does not hurt just after the daze starts, and hurts after that`, () => {
    const { fight, w, t } = oneHitFromDaze(kind)
    fight.bat.press()
    play(fight, t, SWING.wind + 0.02)
    assert.ok(w.dazed > 0)
    const hp = w.hp
    fight.bat.press()
    play(fight, t, 0.47)
    assert.equal(w.hp, hp)
    play(fight, t, SWING_DUR)
    fight.bat.press()
    play(fight, t, SWING_DUR)
    assert.ok(w.hp < hp)
  })
}

test('the guard of a dazed piñata does not cover one beside it', () => {
  const { fight, sim, w, t } = oneHitFromDaze('gallo')
  const other = sim.population.add(KINDS.gallo, { x: 1.2, z: 0 })
  other.fresh = false
  fight.bat.press()
  play(fight, t, SWING.wind + 0.02)
  assert.ok(w.dazed > 0)
  assert.equal(fight.strike({ kind: 'wild', id: other.id })?.what, 'hit')
})
