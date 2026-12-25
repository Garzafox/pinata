import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { rng } from '../fauna/rng.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { SWING, SWING_DUR } from './bat.ts'
import { AREA } from './areas.ts'
import { GardenLife } from './dwellers.ts'
import { Fight } from './fight.ts'
import { Feeding, type FeedingGame, type HandTimings, NO_CARDS } from './feeding.ts'
import { addItem } from './items.ts'
import { Partida } from './partida.ts'
import { Pickups } from './pickups.ts'

const TIMINGS: HandTimings = { pick: { grab: 0.48, end: 0.95 }, throw: { release: 0.46, end: 0.9 }, shake: { dur: 0.9 }, sow: { plant: 0.75, end: 1.25 } }
const meadow: Ground = { walkable: () => true, habitat: () => null }

function game(over: Partial<FeedingGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const pickups = new Pickups({ trees: [], bounds: { x0: -AREA, z0: -AREA, x1: AREA, z1: AREA }, lawn: () => false, open: () => false, extra: [] }, 0)
  const g: FeedingGame = { sim, pickups, partida, gardener: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, ground: () => 0, comedero: null, timings: TIMINGS, ...over }
  const f = new Feeding(g)
  let ms = 0
  f.clock = () => (ms += 1000)
  f.choose('bate')
  return { f, g, sim, partida }
}

function run(f: Feeding, s: number) {
  const g = f.game.gardener
  for (let t = 0; t < s; t += 1 / 60) {
    f.tick(1 / 60)
    if (g.act) {
      g.act.t += 1 / 60
      if (g.act.dur !== null && g.act.t >= g.act.dur) g.act = undefined
    }
    f.game.sim.tick(1 / 60, g.pos.x, g.pos.z)
  }
}

function dazed(sim: FaunaSim, x: number, z: number, seconds = 4) {
  const w = sim.population.add(KINDS.gallo, { x, z })
  w.dazed = seconds
  w.state = 'dazed'
  return w
}

test('bat in hand, dazed piñata: E catches it, and the bat stays in the hand', () => {
  const { f, sim, partida } = game()
  dazed(sim, 2, 0)
  f.pressE()
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.equal(f.hand, 'bate')
})

test('bat in hand, dazed piñata ahead: R turns to it and catches it', () => {
  const { f, sim, partida, g } = game()
  dazed(sim, 5, -2)
  f.holdR(true)
  f.holdR(false)
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(f.hand, 'bate')
  assert.ok(g.gardener.yaw > 0.3)
})

test('R with the bat and no piñata to catch ahead spends no card', () => {
  const { f, sim, partida } = game()
  dazed(sim, -5, 0)
  sim.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.holdR(true)
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.bag.carta, 5)
  assert.equal(partida.deck.length, 0)
})

test('the gardener shows a card while the throw goes, then the bat again', () => {
  const { f, sim } = game()
  dazed(sim, 2, 0)
  f.pressE()
  assert.equal(f.shown, 'carta')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(f.shown, 'bate')
})

test('E with food in hand by a tame piñata catches it and keeps the food', () => {
  const { f, sim, partida } = game()
  addItem(partida.bag, 'maiz', 2)
  f.choose('maiz')
  Object.assign(sim.population.add(KINDS.venado, { x: 2, z: 0 }), { trust: TAME, fresh: false })
  f.pressE()
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(f.hand, 'maiz')
})

for (const key of ['E', 'R'] as const) {
  test(`${key} pressed late in a swing is kept and runs when the swing ends`, () => {
    let dropped = 0
    const { f, sim, partida, g } = game({ dropQueuedSwing: () => void dropped++ })
    dazed(sim, 2, 0)
    g.gardener.act = { clip: 'swingA', t: SWING.wind + SWING.strike + 0.05, dur: SWING_DUR }
    if (key === 'E') f.pressE()
    else {
      f.holdR(true)
      f.holdR(false)
    }
    assert.equal(dropped, 1)
    assert.equal(partida.bag.carta, 5)
    run(f, SWING_DUR + TIMINGS.throw.end + 0.1)
    assert.equal(partida.deck.length, 1)
  })
}

for (const key of ['E', 'R'] as const) {
  test(`${key} is kept in a swing whose waiting press the daze cancelled`, () => {
    const made = game()
    const { f, sim, partida, g } = made
    const fight = new Fight({ sim, partida, life: new GardenLife(), where: () => null, shoo: () => {}, walkable: () => true, say: () => {}, xp: () => {}, r: rng(5) })
    const w = sim.population.add(KINDS.gallo, { x: 2, z: 0 })
    w.hp = w.genes.body.health * KINDS.gallo.catching.dazeAt + 0.01
    fight.bat.press()
    fight.bat.press()
    fight.strike({ kind: 'wild', id: w.id })
    g.gardener.act = { clip: 'swingA', t: SWING.wind + SWING.strike, dur: SWING_DUR }
    if (key === 'E') f.pressE()
    else {
      f.holdR(true)
      f.holdR(false)
    }
    run(f, SWING_DUR + TIMINGS.throw.end + 0.1)
    assert.equal(partida.deck.length, 1)
  })
}

test('a hit on the gardener forgets the kept press', () => {
  const { f, sim, partida, g } = game()
  dazed(sim, 2, 0)
  g.gardener.act = { clip: 'swingA', t: SWING.wind, dur: SWING_DUR }
  f.pressE()
  f.interrupt()
  run(f, 2)
  assert.equal(partida.deck.length, 0)
})

test('a piñata that would wake before the release is still caught', () => {
  const { f, sim, partida } = game()
  dazed(sim, 2, 0, TIMINGS.throw.release / 2)
  f.pressE()
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.deck.length, 1)
})

test('no blank card by a dazed piñata: E and R say so', () => {
  const { f, sim, partida } = game()
  partida.bag.carta = 0
  dazed(sim, 2, 0)
  f.pressE()
  assert.equal(f.said, NO_CARDS)
  f.said = ''
  f.holdR(true)
  assert.equal(f.said, NO_CARDS)
})

test('a piñata that is only tired: E and R say it must be dazed first', () => {
  const { f, sim, partida } = game()
  sim.population.add(KINDS.gallo, { x: 2, z: 0 }).tired = true
  f.pressE()
  assert.match(f.said, /daze it first/)
  f.said = ''
  f.holdR(true)
  assert.match(f.said, /daze it first/)
  assert.equal(partida.bag.carta, 5)
})

test('card in hand: R at a piñata that is only tired keeps the card', () => {
  const { f, sim, partida } = game()
  f.choose('carta')
  sim.population.add(KINDS.gallo, { x: 4, z: 0 }).tired = true
  f.holdR(true)
  f.holdR(false)
  assert.match(f.said, /daze it first$/)
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.bag.carta, 5)
})

test('card in hand: a tired piñata that walks into the line of a throw costs no card', () => {
  const { f, sim, partida } = game()
  f.choose('carta')
  f.holdR(true)
  sim.population.add(KINDS.gallo, { x: 4, z: 0 }).tired = true
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(partida.bag.carta, 5)
  assert.match(f.said, /daze it first$/)
})

for (const [name, at] of [['nothing', null], ['a piñata that is not tired', { x: 4, z: 0 }]] as const) {
  test(`card in hand: R at ${name} spends the card`, () => {
    const { f, sim, partida } = game()
    f.choose('carta')
    if (at) sim.population.add(KINDS.gallo, at)
    sim.population.add(KINDS.gallo, { x: -4, z: 0 }).tired = true
    f.holdR(true)
    run(f, TIMINGS.throw.end + 0.05)
    assert.equal(partida.bag.carta, 4)
  })
}

test('the prompt shows only when the press works', () => {
  const { f, sim, partida } = game()
  assert.equal(f.prompt(), null)
  const w = dazed(sim, 2, 0)
  assert.match(f.prompt()!, /^E or R: catch /)
  w.x = -2
  assert.match(f.prompt()!, /^E: catch /)
  w.x = 6
  assert.match(f.prompt()!, /^R: catch /)
  w.x = -6
  assert.equal(f.prompt(), null)
  w.x = 2
  partida.bag.carta = 0
  assert.equal(f.prompt(), NO_CARDS)
  partida.bag.carta = 1
  addItem(partida.bag, 'maiz', 1)
  f.choose('maiz')
  assert.match(f.prompt()!, /^E: catch /)
})

test('the prompt shows during a swing, and not during another hand action', () => {
  const { f, sim, g } = game()
  dazed(sim, 2, 0)
  g.gardener.act = { clip: 'swingA', t: 0.3, dur: SWING_DUR }
  assert.match(f.prompt()!, /catch/)
  g.gardener.act = { clip: 'staggerA', t: 0, dur: 1 }
  assert.equal(f.prompt(), null)
})

test('quick slots: 1 the bat (again: back), 2 the blank card, 3 the last food', () => {
  const { f, partida } = game()
  addItem(partida.bag, 'maiz', 1)
  addItem(partida.bag, 'bellota', 1)
  assert.equal(f.slotItem(3), 'maiz')
  f.choose('bellota')
  f.slot(1)
  assert.equal(f.hand, 'bate')
  f.slot(2)
  assert.equal(f.hand, 'carta')
  f.slot(3)
  assert.equal(f.hand, 'bellota')
  f.slot(1)
  f.slot(1)
  assert.equal(f.hand, 'bellota')
  partida.bag.carta = 0
  f.slot(2)
  assert.equal(f.hand, 'bellota')
  assert.equal(f.said, NO_CARDS)
})
