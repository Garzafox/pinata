import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Brain } from './brain.ts'
import { WOOD } from './hurt.ts'
import { KINDS } from './kinds.ts'
import { MOVES, lands, landsAt, moveDur, phaseOf, pickMove } from './moves.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim, type Strike } from './sim.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const angry: Brain = { key: 'utility', decide: () => ({ intent: 'confront', scores: null, reason: 'test' }) }

function fight(kind: 'gallo' | 'conejo' = 'gallo', x = 1) {
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: angry, perception: allRound })
  const strikes: Strike[] = []
  sim.onStrike = (s) => void strikes.push(s)
  const w = sim.population.add(KINDS[kind], { x, z: 0 })
  w.fresh = false
  return { sim, w, strikes, run: (s: number) => { for (let t = 0; t < s; t += 1 / 60) sim.tick(1 / 60, 0, 0) } }
}

test('the gallo pecks close and spur-kicks from further; a kind without moves has none', () => {
  assert.equal(pickMove('gallo', 0.8), 'peck')
  assert.equal(pickMove('gallo', 2), 'spur')
  assert.equal(pickMove('gallo', 4), null)
  assert.equal(pickMove('conejo', 0.8), null)
  const m = MOVES.peck
  assert.deepEqual([phaseOf(m, 0.1), phaseOf(m, m.wind + 0.1), phaseOf(m, m.wind + m.strike + 0.1), phaseOf(m, moveDur(m))], ['wind', 'strike', 'recover', null])
  assert.ok(landsAt(m, 0) > m.wind && landsAt(m, 2) < m.wind + m.strike)
})

test('a landing meets the gardener within its reach and in front, not behind or out of reach', () => {
  const at = { x: 0, z: 0, yaw: 0 }
  assert.equal(lands(MOVES.peck, at, { x: 0.9, z: 0 }, 0.3), true)
  assert.equal(lands(MOVES.peck, at, { x: -0.9, z: 0 }, 0.3), false)
  assert.equal(lands(MOVES.peck, at, { x: 2, z: 0 }, 0.3), false)
  assert.equal(lands(MOVES.peck, at, { x: 0.5, z: -0.5 }, 0.3), true)
})

test('a confronting gallo beside the gardener winds up, pecks three times, recovers, then waits before the next', () => {
  const { w, strikes, run } = fight()
  run(0.25)
  assert.equal(w.move?.key, 'peck')
  assert.equal(strikes.length, 0, 'nothing lands in the wind-up')
  run(MOVES.peck.wind + MOVES.peck.strike)
  assert.equal(strikes.length, 3)
  assert.ok(Math.abs(strikes[0]!.power - 0.5 * w.genes.body.strength) < 1e-9)
  run(MOVES.peck.recover)
  assert.equal(w.move, null)
  assert.ok(w.moveIn > 0)
})

test('the spur kick leaps at the gardener and knocks them back', () => {
  const { w, strikes, run } = fight('gallo', 2)
  run(0.1)
  assert.equal(w.move?.key, 'spur')
  run(moveDur(MOVES.spur))
  assert.ok(w.x < 2 - 0.5, `it leapt (${w.x.toFixed(2)})`)
  assert.equal(strikes.length, 1)
  assert.equal(strikes[0]!.knock, MOVES.spur.knock)
})

test('the spur kick reaches a gardener who stands still, from all its range, at any frame rate', () => {
  for (const x of [MOVES.spur.range[0] + 0.05, 2.2, MOVES.spur.range[1] - 0.05])
    for (const fps of [20, 30, 60, 120]) {
      const { sim, w, strikes } = fight('gallo', x)
      for (let t = 0; t < 0.1 + moveDur(MOVES.spur); t += 1 / fps) sim.tick(1 / fps, 0, 0)
      assert.equal(strikes.length, 1, `from ${x.toFixed(2)} m at ${fps} fps, it stopped ${w.x.toFixed(2)} m away`)
    }
})

test('a hit in its wind-up breaks the move off; none starts while the gardener is down', () => {
  const { sim, w, strikes, run } = fight()
  run(0.1)
  assert.equal(w.move?.key, 'peck')
  sim.hit(w.id, WOOD / 10)
  assert.equal(w.move, null)
  assert.ok(w.moveIn > 0)
  const b = fight()
  b.sim.down = true
  b.run(2)
  assert.equal(b.w.move, null)
  assert.equal(b.strikes.length, 0)
  assert.equal(strikes.length, 0)
})

test('a conejo, with no moves, confronts and never strikes', () => {
  const { w, strikes, run } = fight('conejo')
  run(3)
  assert.equal(w.move, null)
  assert.equal(strikes.length, 0)
})

test('a hit after the wind-up does not break the move off; a daze clears it', () => {
  const { sim, w, run } = fight()
  run(MOVES.peck.wind + 0.2)
  assert.equal(w.move?.key, 'peck')
  sim.hit(w.id, WOOD / 10)
  assert.equal(w.move?.key, 'peck')
  sim.hit(w.id, w.genes.body.health * 0.8)
  assert.ok(w.dazed > 0)
  assert.equal(w.move, null)
})

test('where the piñatas do not attack (a touch screen), no move starts', () => {
  const { sim, w, strikes, run } = fight()
  sim.attacks = false
  run(2)
  assert.equal(w.move, null)
  assert.equal(strikes.length, 0)
})

test('the leap stops at ground it cannot stand on', () => {
  const walled: Ground = { walkable: (x) => x > 1.5, habitat: () => 'pradera' }
  const sim = new FaunaSim({ ground: walled, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: angry, perception: allRound })
  const w = sim.population.add(KINDS.gallo, { x: 2.2, z: 0 })
  w.fresh = false
  for (let t = 0; t < moveDur(MOVES.spur) + 0.1; t += 1 / 60) sim.tick(1 / 60, 0, 0)
  assert.ok(w.x > 1.5, `it stayed on the ground (${w.x.toFixed(2)})`)
})

test('no move starts on a gardener who swims', () => {
  const { sim, w, strikes, run } = fight()
  sim.swimming = true
  run(3)
  assert.equal(w.move, null)
  assert.equal(strikes.length, 0)
  sim.swimming = false
  run(3)
  assert.ok(strikes.length > 0)
})
