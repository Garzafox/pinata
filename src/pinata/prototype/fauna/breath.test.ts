import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodyScale } from '../mundo/levels.ts'
import { Legs, PARK_PACE } from '../mundo/stamina.ts'
import type { Brain, Intent } from './brain.ts'
import { fsmBrain } from './fsm.ts'
import { WOOD } from './hurt.ts'
import { KINDS, type KindKey } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { VARIANCE } from './stats.ts'
import { utilityBrain } from './utility.ts'
import { rememberOf, revive, type Wild } from './wild.ts'
import { rng } from './rng.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
/** the gardener's walk in the jardín (m/s); the park's legs multiply it */
const WALK = 2.2
/** how near the gardener is when the bat reaches (m) */
const REACH = 1.2
const KEYS: KindKey[] = ['conejo', 'gallo', 'venado']
const LEVELS = [1, 3, 5]

const only = (intent: Intent): Brain => ({ key: 'utility', decide: () => ({ intent, scores: null, reason: 'test' }) })

/** one piñata `dist` m from the gardener, the fastest of its kind at `level` */
function setup(kind: KindKey, level = 1, brain: Brain = only('flee'), dist = 8) {
  const f = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 3, brain, perception: allRound, pace: PARK_PACE })
  const w = f.population.add(KINDS[kind], { x: dist, z: 0 })
  w.fresh = false
  w.level = level
  w.genes.body.speed = KINDS[kind].base.body.speed * bodyScale(level) * (1 + VARIANCE)
  w.genes.body.health = w.hp = KINDS[kind].base.body.health * bodyScale(level)
  return { f, w, g: { x: 0, z: 0 }, legs: new Legs(PARK_PACE) }
}
type Chase = ReturnType<typeof setup>

/** one frame: the gardener sprints at the piñata, coming no nearer than `keep` m; how far it moved */
function step(c: Chase, keep = 0) {
  const { f, w, g, legs } = c
  const d = Math.hypot(w.x - g.x, w.z - g.z)
  const speed = legs.step(DT, d > keep, true) * WALK
  const k = d > 0 ? Math.min(speed * DT, Math.max(0, d - keep)) / d : 0
  g.x += (w.x - g.x) * k
  g.z += (w.z - g.z) * k
  const x = w.x
  const z = w.z
  f.tick(DT, g.x, g.z)
  return Math.hypot(w.x - x, w.z - z)
}

/** s until the bat reaches it, sprinting from a full bar (null: the bar ends first) */
function reach(c: Chase): number | null {
  for (let t = DT; !c.legs.winded; t += DT) {
    step(c)
    if (Math.hypot(c.w.x - c.g.x, c.w.z - c.g.z) <= REACH) return t
  }
  return null
}

/** chases it from a distance, with a bar that never ends; s until it runs at less than half its speed (null: never) */
function tire(c: Chase, limit = 30): number | null {
  for (let t = DT; t < limit; t += DT) {
    c.legs.stamina = 1
    const moved = step(c, 4)
    if (c.w.state === 'run' && moved / DT < c.w.genes.body.speed * 0.5) return t
  }
  return null
}

/** the gardener leaves for `s` seconds */
function leave(c: Chase, s: number) {
  for (let t = 0; t < s; t += DT) c.f.tick(DT, c.g.x, c.g.z)
}

/** its speed (m/s) over one second of being chased */
function pace(c: Chase) {
  let best = 0
  for (let t = 0; t < 1; t += DT) {
    c.legs.stamina = 1
    best = step(c, 4) / DT
  }
  return best
}

for (const kind of KEYS)
  for (const level of LEVELS)
    test(`a sprint from 8 m with a full bar reaches the fastest level-${level} ${kind}`, () => {
      const c = setup(kind, level)
      const t = reach(c)
      assert.ok(t !== null, `the bar ended ${Math.hypot(c.w.x - c.g.x, c.w.z - c.g.z).toFixed(1)} m short`)
    })

test('the venado takes the longest to reach', () => {
  const [conejo, gallo, venado] = KEYS.map((k) => reach(setup(k)) ?? Infinity)
  assert.ok(venado! > conejo! && venado! > gallo!, `${conejo} ${gallo} ${venado}`)
})

for (const kind of KEYS)
  test(`a chased ${kind} gets tired at every level, later at a higher one, and the conejo before the venado`, () => {
    const times = LEVELS.map((level) => tire(setup(kind, level)))
    assert.ok(times.every((t) => t !== null), `${times}`)
    assert.ok(times[0]! < times[1]! && times[1]! < times[2]!, `${times}`)
    if (kind === 'conejo') assert.ok(times[0]! < tire(setup('venado'))!)
  })

for (const brain of [utilityBrain, fsmBrain])
  test(`with the ${brain.key} brain a chased conejo gets tired`, () => {
    assert.notEqual(tire(setup('conejo', 1, brain)), null)
  })

test('a short stop gives no full breath; a long rest out of danger does', () => {
  const c = setup('venado', 1, utilityBrain)
  assert.notEqual(tire(c), null)
  leave(c, 2)
  assert.ok(pace(c) < c.w.genes.body.speed * 0.5, 'still tired after 2 s')
  c.g.x = c.w.x - 60
  c.f.last = null
  leave(c, 20)
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(pace(c) > c.w.genes.body.speed * 0.9, 'fresh after a rest')
})

test('a herd that flees from an alarm, with nobody chasing it, keeps its breath', () => {
  const c = setup('conejo', 1, only('flee'), 40)
  for (let t = 0; t < 10; t += DT) {
    c.f.alarms = [{ by: -1, x: c.w.x - 5, z: 0, kind: 'conejo', at: c.f.now, reach: 30 }]
    c.f.tick(DT, c.w.x - 40, 0)
  }
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(pace(c) > c.w.genes.body.speed * 0.9)
})

test('a tired piñata that wakes uncaught from a daze is still tired', () => {
  const c = setup('gallo')
  assert.notEqual(tire(c), null)
  while (c.f.hit(c.w.id, WOOD)!.kind !== 'dazed');
  leave(c, KINDS.gallo.catching.dazeSeconds + 0.5)
  assert.equal(c.w.dazed, 0)
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(pace(c) < c.w.genes.body.speed * 0.5)
})

test('the pause takes no breath and gives none', () => {
  const c = setup('conejo')
  assert.notEqual(tire(c), null)
  for (let i = 0; i < 2000; i++) c.f.tick(0, c.g.x, c.g.z)
  assert.ok(pace(c) < c.w.genes.body.speed * 0.5)
})

test('a tired piñata attacks at full speed', () => {
  const c = setup('gallo')
  assert.notEqual(tire(c), null)
  c.f.setBrain(only('confront'))
  c.f.attacks = false
  c.g.x = c.w.x - 10
  c.f.last = null
  c.f.tick(DT, c.g.x, c.g.z)
  const x = c.w.x
  c.f.tick(DT, c.g.x, c.g.z)
  assert.ok(Math.abs(c.w.x - x) / DT > c.w.genes.body.speed * 0.9)
})

test('a remembered piñata comes back fresh', () => {
  const c = setup('venado')
  assert.notEqual(tire(c), null)
  const back: Wild = revive(rememberOf(c.w), KINDS.venado, rng(1))
  c.f.population.wilds.splice(0, 1, back)
  c.w = back
  c.g.x = back.x - 8
  c.g.z = back.z
  c.f.last = null
  assert.ok(pace(c) > back.genes.body.speed * 0.9)
})
