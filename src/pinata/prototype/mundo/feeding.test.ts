import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { GardenPlot } from './garden.ts'
import { Feeding, type FeedingGame, type HandTimings, NO_CARDS } from './feeding.ts'
import { SEEDS, STACK, addItem } from './items.ts'
import { COMEDERO, Partida } from './partida.ts'
import { Pickups } from './pickups.ts'

const TIMINGS: HandTimings = { pick: { grab: 0.48, end: 0.95 }, throw: { release: 0.46, end: 0.9 }, shake: { dur: 0.9 }, sow: { plant: 0.75, end: 1.25 } }
const meadow: Ground = { walkable: () => true, habitat: () => null }
// an encino at (3, 0), 6 m tall
const trees = [3, 0, 1, 6]

function game(over: Partial<FeedingGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const pickups = new Pickups({ trees, bounds: { x0: -AREA, z0: -AREA, x1: AREA, z1: AREA }, lawn: () => false, open: () => false, extra: [{ id: 'tuna:0', item: 'tuna', x: 1, y: 1.1, z: 0 }] }, 0)
  const g: FeedingGame = { sim, pickups, partida, gardener: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, ground: () => 0, comedero: null, timings: TIMINGS, ...over }
  const f = new Feeding(g)
  // each message a second after the last, so none is joined to the one before unless a test says so
  let ms = 0
  f.clock = () => (ms += 1000)
  return { f, g, sim, pickups, partida }
}
/** runs `s` seconds of the hands (and the gardener's action clock, as the Gardener would) */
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

test('E by a pickup bends down for it; it is in the bag at the grab, and hops to the hand', () => {
  const { f, partida } = game()
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab - 0.05)
  assert.equal(partida.bag.tuna, 0)
  run(f, 0.1)
  assert.equal(partida.bag.tuna, 1)
  assert.equal(f.flights.length, 1)
  run(f, 1)
  assert.equal(f.flights.length, 0)
  assert.equal(f.game.gardener.act, undefined)
})

test('E by a food tree with nothing lying near shakes it: the fruit falls, hidden where it lies until it lands', () => {
  const { f, pickups } = game()
  pickups.take('tuna:0')
  for (const p of pickups.near(3, 0, 3)) pickups.take(p.id)
  f.game.gardener.pos.x = 1.5
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'shake')
  run(f, TIMINGS.shake.dur + 0.02)
  assert.ok(f.hidden.size >= 1)
  assert.equal(f.flights.length, f.hidden.size)
  run(f, 3)
  assert.equal(f.hidden.size, 0)
  assert.ok(pickups.near(3, 0, 3).length >= 1)
})

test('G throws the food in hand ahead at the release; it lands where the simulation put it', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'maiz', 2)
  f.choose('maiz')
  f.pressG()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.02)
  assert.equal(partida.bag.maiz, 1)
  assert.equal(sim.groundFood.length, 1)
  assert.ok(Math.abs(sim.groundFood[0]!.x - 4) < 1e-9)
  assert.equal(f.hiddenFood.size, 1)
  run(f, 1)
  assert.equal(f.hiddenFood.size, 0)
})

test('G with no food in hand does nothing but say so', () => {
  const { f } = game()
  f.pressG()
  assert.equal(f.game.gardener.act, undefined)
  assert.ok(f.said.length > 0)
})

test('R held holds the food out (the simulation offers it), and letting go stops', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  assert.equal(f.game.gardener.act?.clip, 'offer')
  assert.equal(sim.offering, true)
  assert.equal(sim.hand, 'bellota')
  f.holdR(false)
  assert.equal(f.game.gardener.act, undefined)
  assert.equal(sim.offering, false)
})

test('R holds out nothing that is not a food, and an emptied stack stops the offer', () => {
  const { f, partida, sim } = game()
  f.choose('semillaMaiz')
  f.holdR(true)
  assert.equal(sim.offering, false)
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  partida.bag.bellota = 0
  run(f, 0.05)
  assert.equal(f.hand, null)
  assert.equal(sim.offering, false)
  assert.equal(f.game.gardener.act, undefined)
})

test('E with a blank card in hand throws it at a tame piñata: caught at the release, its card handed on, experience earned', () => {
  let caught = ''
  const earned: string[] = []
  const { f, partida, sim } = game({ onCatch: (c) => void (caught = c.name), xp: (w) => void earned.push(w) })
  const w = sim.population.add(KINDS.venado, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.ok(caught === 'El Venado' || caught === 'La Cierva')
  assert.deepEqual(earned, ['catch'])
})

test('what the experience says in the same moment is joined with what the hands said, in order', () => {
  const { f, sim } = game()
  // the experience's words come in the same moment as the catch's
  f.clock = () => 5000
  f.game.xp = () => f.say('Nivel 2')
  const w = sim.population.add(KINDS.venado, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  run(f, TIMINGS.throw.release + 0.05)
  assert.match(f.said, /^Atrapaste a .+ · Nivel 2$/)
  // the same words twice, and words said a moment later, don't pile up
  f.say('Nivel 2')
  assert.match(f.said, /^Atrapaste a .+ · Nivel 2$/)
  const n = f.saidN
  f.clock = () => 5080
  f.say('Nothing within reach')
  assert.equal(f.said, 'Nothing within reach')
  assert.equal(f.saidN, n + 1)
})

test('E at the comedero takes its maíz; the gallos peck it down meanwhile', () => {
  const { f, partida, sim } = game({ comedero: { x: 1, z: 0 } })
  f.game.pickups.take('tuna:0')
  sim.place('maiz', 1, 0, COMEDERO, 'comedero')
  run(f, 0.05)
  assert.equal(partida.comedero.left, COMEDERO)
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, COMEDERO)
  assert.equal(partida.comedero.left, 0)
  assert.equal(sim.tagged('comedero'), null)
})

test('a comedero taken off the plot keeps what maíz was left in it for when it is placed again', () => {
  const { f, partida, sim } = game({ comedero: { x: 1, z: 0 } })
  f.game.pickups.take('tuna:0')
  sim.place('maiz', 1, 0, COMEDERO, 'comedero')
  run(f, 0.05)
  sim.tagged('comedero')!.bites = 3
  run(f, 0.05)
  assert.equal(partida.comedero.left, 3)
  // as the page does when the piece is removed: the plot has none, and its maíz comes off the ground
  f.game.comedero = null
  sim.takeTagged('comedero')
  run(f, 0.2)
  assert.equal(partida.comedero.left, 3)
})

test('a pickup says its name, not its key', () => {
  const { f } = game()
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(f.said, 'Picked up tuna')
})

test('a full stack of what a crop gives leaves the crop in the ground: nothing is harvested, nothing flies', () => {
  const { f, partida, plot, clock } = withGarden()
  const c = plot.sow('maiz', 11, 10, 8)!
  f.game.gardener.pos.x = 0.5
  clock.now = 8 + 72
  partida.bag.maiz = STACK
  f.pressE()
  assert.equal(f.said, 'The bag is full of those')
  assert.equal(f.game.gardener.act, undefined)
  assert.ok(plot.cropAt(c.tx, c.tz))
  // with room for one, only that one goes in and only it flies
  partida.bag.maiz = STACK - 1
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, STACK)
  assert.match(f.said, /^Harvested 1 maíz, /)
  assert.deepEqual(f.flights.map((x) => x.item), ['maiz'])
})

test('Q cycles through what the bag holds; nothing within reach says so', () => {
  const { f, partida } = game()
  f.game.pickups.take('tuna:0')
  for (const k of SEEDS) partida.bag[k] = 0
  addItem(partida.bag, 'trebol', 1)
  f.cycle()
  assert.equal(f.hand, 'bate')
  f.cycle()
  assert.equal(f.hand, 'trebol')
  f.cycle()
  assert.equal(f.hand, 'carta')
  f.game.gardener.pos.x = 50
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
})

test('saying the same words twice is two messages: the counter goes up each time', () => {
  const { f } = game()
  f.game.gardener.pos.x = 50
  const n = f.saidN
  f.pressE()
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  assert.equal(f.saidN, n + 2)
})

test('R held, then E or G, lowers the offer while the one-shot plays and re-raises it when done', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'bellota', 2)
  f.choose('bellota')
  f.holdR(true)
  assert.equal(f.offering, true)
  assert.equal(sim.offering, true)
  f.pressG()
  assert.equal(f.offering, false)
  assert.equal(sim.offering, false)
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(f.offering, true)
  assert.equal(sim.offering, true)
  assert.equal(f.game.gardener.act?.clip, 'offer')
  f.holdR(false)
  assert.equal(f.offering, false)
  assert.equal(sim.offering, false)
})

/** a garden on dry ground, its clock at `clock.now` game hours */
function withGarden() {
  const clock = { now: 8 }
  const plot = new GardenPlot({ dry: () => true })
  const t = game({ garden: { plot, now: () => clock.now } })
  t.f.game.pickups.take('tuna:0')
  return { ...t, plot, clock }
}

test('E with seeds in hand kneels and sows the tile ahead at the planting, spending one seed', () => {
  const { f, partida, plot } = withGarden()
  f.choose('semillaZanahoria')
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'sow')
  run(f, TIMINGS.sow.plant - 0.05)
  assert.equal(plot.crops.length, 0)
  run(f, 0.1)
  assert.deepEqual(plot.crops.map((c) => [c.kind, c.tx, c.tz, c.at]), [['zanahoria', 10, 10, 8]])
  assert.equal(partida.bag.semillaZanahoria, 4)
  assert.equal(f.said, 'Sowed zanahoria')
  run(f, TIMINGS.sow.end)
  // the tile ahead is taken now: E picks up nothing and sows nothing
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  assert.equal(partida.bag.semillaZanahoria, 4)
})

test('E by a ripe crop harvests it at the grab: its food and seeds in the bag, the tile free again, experience earned', () => {
  const { f, partida, plot, clock } = withGarden()
  const earned: string[] = []
  f.game.xp = (w) => void earned.push(w)
  const c = plot.sow('maiz', 11, 10, 8)!
  f.game.gardener.pos.x = 0.5
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  clock.now = 8 + 72
  const before = partida.bag.semillaMaiz
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, 4)
  assert.ok(partida.bag.semillaMaiz - before >= 1)
  assert.equal(plot.cropAt(c.tx, c.tz), null)
  assert.ok(f.flights.some((x) => x.item === 'maiz'))
  assert.deepEqual(earned, ['harvest'])
})

test('a harvest that levels up shows both: the harvest, then the level', () => {
  const { f, plot, clock } = withGarden()
  f.clock = () => 5000
  f.game.xp = () => f.say('Nivel 2')
  plot.sow('maiz', 11, 10, 8)
  f.game.gardener.pos.x = 0.5
  clock.now = 8 + 72
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.match(f.said, /^Harvested 4 maíz, \d .+ · Nivel 2$/)
})

test('a cempasúchil in bloom gives only its seeds, and without a garden E never sows', () => {
  const { f, partida, plot, clock } = withGarden()
  plot.sow('cempasuchil', 11, 10, 8)
  f.game.gardener.pos.x = 0.5
  clock.now = 8 + 24
  const before = partida.bag.semillaCempasuchil
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.ok(partida.bag.semillaCempasuchil > before)
  assert.equal(plot.crops.length, 0)
  const plain = game()
  plain.f.game.pickups.take('tuna:0')
  plain.f.choose('semillaMaiz')
  plain.f.pressE()
  assert.equal(plain.f.said, 'Nothing within reach')
})

test('E with nothing in hand by a resident plays the pick and folds it back into its card at the grab', () => {
  const folded: number[] = []
  const { f } = game({ residents: { near: () => [{ id: 12, x: 1, z: 0 }], fold: (id) => { folded.push(id); return true } } })
  f.game.pickups.take('tuna:0')
  f.choose(null)
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab - 0.05)
  assert.deepEqual(folded, [])
  run(f, 0.1)
  assert.deepEqual(folded, [12])
  assert.equal(f.said, 'De vuelta en la baraja')
})

test('if a resident goes off while E is folding, the message is different', () => {
  let called = false
  const { f } = game({ residents: { near: () => [{ id: 15, x: 1, z: 0 }], fold: (id) => { called = true; return false } } })
  f.game.pickups.take('tuna:0')
  f.choose(null)
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(called, true)
  assert.equal(f.said, 'Se fue')
})

test('X swaps straight to the bat and back to what was held; the piñatas see the bat', () => {
  const { f, sim } = game()
  f.choose('carta')
  f.swapBat()
  assert.equal(f.hand, 'bate')
  assert.equal(sim.hand, 'bat')
  f.swapBat()
  assert.equal(f.hand, 'carta')
  assert.equal(sim.hand, null)
})

test('E with a card by a dazed piñata catches it: a catch and a win', () => {
  const earned: string[] = []
  const { f, partida, sim } = game({ xp: (w) => void earned.push(w) })
  const w = sim.population.add(KINDS.gallo, { x: 2, z: 0 })
  run(f, 0.1)
  w.dazed = 2
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.deepEqual(earned, ['catch', 'fightWin'])
})

test('R throws a card straight ahead: it catches the dazed piñata on its line, and a miss spends it', () => {
  const { f, partida, sim } = game()
  const w = sim.population.add(KINDS.gallo, { x: 6, z: 0 })
  run(f, 0.1)
  w.dazed = 5
  f.choose('carta')
  f.holdR(true)
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.ok(f.flights.some((x) => x.item === 'carta'))
  run(f, 1)
  // nothing on its line now: the card flies and is spent
  f.holdR(true)
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.bag.carta, 3)
  assert.equal(partida.deck.length, 1)
  assert.match(f.said, /spent/)
  run(f, 1)
  // a piñata on its line that is neither tame nor dazed shrugs it off: spent too
  sim.population.add(KINDS.gallo, { x: 4, z: 0 })
  run(f, 0.05)
  f.holdR(true)
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.bag.carta, 2)
  assert.equal(partida.deck.length, 1)
})

test('C eats the food in hand at the bite, hearts back; not with full hearts, nor without a food', () => {
  const healed: string[] = []
  const heart = { n: 2, max: 3 }
  const { f, partida } = game({
    timings: { ...TIMINGS, eat: { bite: 0.45, end: 0.9 } },
    eating: { clip: 'eatA', full: () => heart.n >= heart.max, eat: (food) => (healed.push(food), (heart.n += 1), 1) },
  })
  addItem(partida.bag, 'maiz', 2)
  f.choose('carta')
  f.eat()
  assert.equal(f.said, 'Hold a food to eat')
  f.choose('maiz')
  f.eat()
  assert.equal(f.game.gardener.act?.clip, 'eatA')
  run(f, 0.4)
  assert.equal(partida.bag.maiz, 2)
  run(f, 0.1)
  assert.equal(partida.bag.maiz, 1)
  assert.deepEqual(healed, ['maiz'])
  assert.match(f.said, /\+1 ♥/)
  run(f, 1)
  f.eat()
  assert.equal(f.said, 'Your hearts are full')
})

test('E picks up a dropped stack whole', () => {
  const { f, partida, pickups } = game()
  pickups.take('tuna:0')
  pickups.drop('zanahoria', 4, 0.5, 0)
  f.pressE()
  run(f, 1)
  assert.equal(partida.bag.zanahoria, 4)
  assert.match(f.said, /Picked up 4 zanahoria/)
})

test('a dropped stack that does not fit in the bag leaves the rest where it lay', () => {
  const { f, partida, pickups } = game()
  pickups.take('tuna:0')
  addItem(partida.bag, 'zanahoria', STACK - 1)
  pickups.drop('zanahoria', 4, 0.5, 0)
  f.pressE()
  run(f, 1)
  assert.equal(partida.bag.zanahoria, STACK)
  assert.deepEqual(pickups.near(0, 0, 2).map((p) => p.n), [3])
})

test('interrupted, the hands do not finish the action, and a held R offers again', () => {
  const { f, partida } = game()
  f.pressE()
  f.interrupt()
  f.game.gardener.act = undefined
  run(f, 1)
  assert.equal(partida.bag.tuna, 0)
  addItem(partida.bag, 'maiz', 1)
  f.choose('maiz')
  f.holdR(true)
  f.interrupt()
  assert.equal(f.offering, false)
  f.game.gardener.act = undefined
  run(f, 0.1)
  assert.equal(f.game.gardener.act!.clip, 'offer')
})

test('in deep water the gardener cannot pick, throw, feed, eat or take the bat; the item stays for the shore', () => {
  const { f, g, sim, partida } = game()
  addItem(partida.bag, 'tuna', 2)
  f.choose('tuna')
  g.gardener.water = 'swim'
  f.tick(1 / 60)
  f.pressE()
  f.pressG()
  f.holdR(true)
  f.eat()
  f.swapBat()
  run(f, 2)
  assert.equal(g.gardener.act, undefined)
  assert.equal(partida.bag.tuna, 2)
  assert.equal(f.hand, 'tuna')
  assert.equal(sim.hand, null)
  assert.equal(sim.offering, false)
  assert.equal(sim.swimming, true)
  f.holdR(false)
  g.gardener.water = 'dry'
  f.tick(1 / 60)
  assert.equal(sim.hand, 'tuna')
  assert.equal(sim.swimming, false)
})

test('a gardener who reaches deep water while holding food out stops holding it out', () => {
  const { f, g, sim, partida } = game()
  addItem(partida.bag, 'tuna', 1)
  f.choose('tuna')
  f.holdR(true)
  assert.equal(g.gardener.act?.clip, 'offer')
  g.gardener.water = 'swim'
  f.tick(1 / 60)
  assert.equal(g.gardener.act, undefined)
  assert.equal(sim.offering, false)
})

test('the bat is not out while the gardener swims, and is out again on the shore', () => {
  const { f, g } = game()
  f.swapBat()
  assert.equal(f.batOut, true)
  g.gardener.water = 'swim'
  f.tick(1 / 60)
  assert.equal(f.batOut, false)
  assert.equal(f.hand, 'bate')
  g.gardener.water = 'dry'
  assert.equal(f.batOut, true)
})

test('with no card left, a throw and the last card both say that cards appear each morning', () => {
  const { f, partida } = game()
  partida.bag.carta = 0
  f.throwCard()
  assert.equal(f.said, NO_CARDS)
  assert.match(NO_CARDS, /each morning/)

  f.said = ''
  f.holdR(true)
  assert.equal(f.said, NO_CARDS)

  partida.bag.carta = 1
  f.choose('carta')
  f.holdR(true)
  run(f, 2)
  assert.equal(partida.bag.carta, 0)
  assert.ok(f.said.includes(NO_CARDS), f.said)
})

test('E at a tame piñata with no card says that cards appear each morning', () => {
  const { f, sim, partida, pickups } = game()
  pickups.take('tuna:0')
  for (const p of pickups.near(0, 0, 8)) pickups.take(p.id)
  partida.bag.carta = 0
  const w = sim.population.add(KINDS.conejo, { x: 1, z: 0 })
  w.trust = TAME
  f.pressE()
  assert.equal(f.said, NO_CARDS)
})
