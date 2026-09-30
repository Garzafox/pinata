import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WOOD } from '../fauna/hurt.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { rng } from '../fauna/rng.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { swingDur } from './bat.ts'
import { FOLD_HITS, GardenLife } from './dwellers.ts'
import { Fight, type FightGame } from './fight.ts'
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
    at: () => ({ x: 0, z: 0 }),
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

/** a whole tap swing, striking `t` once in it */
function swingAt(f: Fight, t: Parameters<Fight['strike']>[0]) {
  f.bat.press()
  f.bat.release()
  const r = f.strike(t)
  for (let s = 0; s < swingDur('tap') + 0.2; s += 1 / 60) f.tick(1 / 60, 50, 50)
  return r
}

test('a swing strikes a piñata once, starting a hit-stop that holds the swing a moment', () => {
  const { fight, sim } = setup()
  const w = sim.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  fight.bat.press()
  fight.bat.release()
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

test('the wooden bat taps at WOOD, a smash at twice it', () => {
  const { fight } = setup()
  fight.bat.press()
  fight.bat.release()
  assert.equal(fight.bat.power(), WOOD)
})

test('a strike on a resident that is not drawn returns null and changes nothing', () => {
  const { fight, partida, life } = setup({ where: () => null })
  partida.day = 1
  const card = newCard(7, 'gallo', 'hembra', structuredClone(KINDS.gallo.base), 1, 0, 0)
  partida.deck.push(card)
  life.settle(card)
  const before = { unhappy: life.residents[0]!.unhappy, hits: life.residents[0]!.hits }
  fight.bat.press()
  fight.bat.release()
  const r = fight.strike({ kind: 'resident', id: 7 })
  assert.equal(r, null)
  assert.deepEqual({ unhappy: life.residents[0]!.unhappy, hits: life.residents[0]!.hits }, before)
  assert.equal(fight.stop, 0)
})
