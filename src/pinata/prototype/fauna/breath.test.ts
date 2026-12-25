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
const WALK = 2.2
const REACH = 1.2
const KEYS: KindKey[] = ['conejo', 'gallo', 'venado']
const LEVELS = [1, 3, 5]

const only = (intent: Intent): Brain => ({ key: 'utility', decide: () => ({ intent, scores: null, reason: 'test' }) })

function chaseFastest(kind: KindKey, level = 1, brain: Brain = only('flee'), dist = 8) {
  const f = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 3, brain, perception: allRound, pace: PARK_PACE })
  const w = f.population.add(KINDS[kind], { x: dist, z: 0 })
  w.fresh = false
  w.level = level
  w.genes.body.speed = KINDS[kind].base.body.speed * bodyScale(level) * (1 + VARIANCE)
  w.genes.body.health = w.hp = KINDS[kind].base.body.health * bodyScale(level)
  return { f, w, g: { x: 0, z: 0 }, legs: new Legs(PARK_PACE) }
}
type Chase = ReturnType<typeof chaseFastest>

function sprintFrame(c: Chase, keep = 0) {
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

function secondsToReach(c: Chase): number | null {
  for (let t = DT; !c.legs.winded; t += DT) {
    sprintFrame(c)
    if (Math.hypot(c.w.x - c.g.x, c.w.z - c.g.z) <= REACH) return t
  }
  return null
}

function secondsUntilTired(c: Chase, limit = 30): number | null {
  for (let t = DT; t < limit; t += DT) {
    c.legs.stamina = 1
    const moved = sprintFrame(c, 4)
    if (c.w.state === 'run' && moved / DT < c.w.genes.body.speed * 0.5) return t
  }
  return null
}

function chase(c: Chase, keep: number, limit = 90) {
  let tired: number | null = null
  for (let t = DT; t < limit; t += DT) {
    sprintFrame(c, keep)
    if (c.w.tired) tired ??= t
    if (keep === 0 && Math.hypot(c.w.x - c.g.x, c.w.z - c.g.z) <= REACH) return { reached: t, tired }
    if (keep > 0 && tired !== null) break
  }
  return { reached: null, tired }
}

function tire(c: Chase) {
  assert.notEqual(secondsUntilTired(c), null)
}

function standAway(c: Chase, metres: number, seconds: number) {
  c.g.x = c.w.x - metres
  c.g.z = c.w.z
  c.f.last = null
  leave(c, seconds)
}

const slow = (c: Chase) => {
  c.f.setBrain(only('flee'))
  c.g.x = c.w.x - 8
  c.g.z = c.w.z
  c.f.last = null
  return speedAfterOneSecond(c) < c.w.genes.body.speed * 0.5
}

function leave(c: Chase, s: number) {
  for (let t = 0; t < s; t += DT) c.f.tick(DT, c.g.x, c.g.z)
}

function speedAfterOneSecond(c: Chase) {
  let last = 0
  for (let t = 0; t < 1; t += DT) {
    c.legs.stamina = 1
    last = sprintFrame(c, 4) / DT
  }
  return last
}

for (const kind of KEYS)
  test(`a sprint from 8 m with a full bar reaches the fastest level-1 ${kind}`, () => {
    const c = chaseFastest(kind)
    const t = secondsToReach(c)
    assert.ok(t !== null, `the bar ended ${Math.hypot(c.w.x - c.g.x, c.w.z - c.g.z).toFixed(1)} m short`)
  })

for (const kind of KEYS)
  for (const level of LEVELS)
    test(`a chase that sprints and walks reaches the fastest level-${level} ${kind}`, (t) => {
      const hunt = chase(chaseFastest(kind, level), 0)
      const behind = chase(chaseFastest(kind, level), 4)
      t.diagnostic(`reached at ${hunt.reached?.toFixed(1)} s; held 4 m behind, tired at ${behind.tired?.toFixed(1)} s`)
      assert.ok(hunt.reached !== null && hunt.reached <= 30, `reached: ${hunt.reached}`)
      assert.ok(behind.tired !== null && behind.tired <= 40, `tired: ${behind.tired}`)
    })

const BREATH_FLOOR: Record<KindKey, number> = { conejo: 3.5, gallo: 5.5, venado: 8.5 }

test('each kind has its own breath, clearly apart: conejo, then gallo, then venado', () => {
  for (const level of LEVELS) {
    const [conejo, gallo, venado] = KEYS.map((k) => secondsUntilTired(chaseFastest(k, level))!)
    assert.ok(conejo! >= BREATH_FLOOR.conejo && gallo! >= BREATH_FLOOR.gallo && venado! >= BREATH_FLOOR.venado, `level ${level}: ${conejo} ${gallo} ${venado}`)
    assert.ok(gallo! - conejo! >= 1.5 && venado! - gallo! >= 1.5, `level ${level}: ${conejo} ${gallo} ${venado}`)
  }
})

const DAZE_FLOOR: Record<KindKey, number> = { conejo: 8, gallo: 6, venado: 7 }

for (const kind of KEYS)
  test(`a dazed ${kind} stays catchable for ${DAZE_FLOOR[kind]} s, and the time left runs down`, () => {
    const c = chaseFastest(kind)
    assert.equal(c.f.catchLeft(c.w), null)
    c.w.genes.body.health = 1000
    c.w.hp = 1000 * KINDS[kind].catching.dazeAt + 0.1
    assert.equal(c.f.hit(c.w.id, WOOD)!.kind, 'dazed')
    assert.equal(c.f.catchLeft(c.w), 1)
    leave(c, DAZE_FLOOR[kind] / 2)
    assert.ok(Math.abs(c.f.catchLeft(c.w)! - 0.5) < 0.05, `${c.f.catchLeft(c.w)}`)
    leave(c, DAZE_FLOOR[kind] / 2 - 0.1)
    assert.ok(c.f.catchable(c.w))
    leave(c, 0.5)
    assert.equal(c.f.catchLeft(c.w), null)
  })

test('a tame piñata is catchable with no countdown, and is not tired', () => {
  const c = chaseFastest('venado')
  tire(c)
  c.w.trust = 100
  leave(c, 0.5)
  assert.equal(c.f.catchLeft(c.w), 1)
  assert.equal(c.w.tired, false)
})

for (const kind of KEYS)
  test(`a tired ${kind} that stops fleeing next to the gardener stays tired`, () => {
    const c = chaseFastest(kind)
    tire(c)
    c.f.setBrain(only('watch'))
    standAway(c, 4, 40)
    assert.ok(slow(c))
  })

test('a follower who walks, or stops to get the sprint bar back, gives no breath back', () => {
  const c = chaseFastest('venado')
  tire(c)
  c.f.setBrain(only('watch'))
  c.g.x = c.w.x - 70
  c.f.last = null
  for (let t = 0; t < 12; t += DT) {
    c.g.x += 3 * DT
    c.f.tick(DT, c.g.x, c.g.z)
  }
  leave(c, 3.5)
  assert.ok(slow(c))
})

test('the conejo gets its breath back sooner than the venado', () => {
  const after = (kind: KindKey) => {
    const c = chaseFastest(kind)
    tire(c)
    c.f.setBrain(only('watch'))
    standAway(c, 40, 13)
    return slow(c)
  }
  assert.equal(after('conejo'), false)
  assert.equal(after('venado'), true)
})

test('the venado takes the longest to reach', () => {
  const [conejo, gallo, venado] = KEYS.map((k) => secondsToReach(chaseFastest(k)) ?? Infinity)
  assert.ok(venado! > conejo! && venado! > gallo!, `${conejo} ${gallo} ${venado}`)
})

for (const kind of KEYS)
  test(`a chased ${kind} gets tired at every level, later at a higher one, and the conejo before the venado`, () => {
    const times = LEVELS.map((level) => secondsUntilTired(chaseFastest(kind, level)))
    assert.ok(times.every((t) => t !== null), `${times}`)
    assert.ok(times[0]! < times[1]! && times[1]! < times[2]!, `${times}`)
    if (kind === 'conejo') assert.ok(times[0]! < secondsUntilTired(chaseFastest('venado'))!)
  })

for (const brain of [utilityBrain, fsmBrain])
  test(`with the ${brain.key} brain a chased conejo gets tired`, () => {
    assert.notEqual(secondsUntilTired(chaseFastest('conejo', 1, brain)), null)
  })

test('a short stop gives no full breath; a long rest out of danger does', () => {
  const c = chaseFastest('venado', 1, utilityBrain)
  assert.notEqual(secondsUntilTired(c), null)
  leave(c, 2)
  assert.ok(speedAfterOneSecond(c) < c.w.genes.body.speed * 0.5, 'still tired after 2 s')
  c.g.x = c.w.x - 60
  c.f.last = null
  leave(c, 20)
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(speedAfterOneSecond(c) > c.w.genes.body.speed * 0.9, 'fresh after a rest')
})

test('a herd that flees from an alarm, with nobody chasing it, keeps its breath', () => {
  const c = chaseFastest('conejo', 1, only('flee'), 40)
  for (let t = 0; t < 10; t += DT) {
    c.f.alarms = [{ by: -1, x: c.w.x - 5, z: 0, kind: 'conejo', at: c.f.now, reach: 30 }]
    c.f.tick(DT, c.w.x - 40, 0)
  }
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(speedAfterOneSecond(c) > c.w.genes.body.speed * 0.9)
})

test('a tired piñata that wakes uncaught from a daze is still tired', () => {
  const c = chaseFastest('gallo')
  assert.notEqual(secondsUntilTired(c), null)
  while (c.f.hit(c.w.id, WOOD)!.kind !== 'dazed');
  leave(c, KINDS.gallo.catching.dazeSeconds + 0.5)
  assert.equal(c.w.dazed, 0)
  c.g.x = c.w.x - 8
  c.f.last = null
  assert.ok(speedAfterOneSecond(c) < c.w.genes.body.speed * 0.5)
})

test('the pause takes no breath and gives none', () => {
  const c = chaseFastest('conejo')
  assert.notEqual(secondsUntilTired(c), null)
  for (let i = 0; i < 2000; i++) c.f.tick(0, c.g.x, c.g.z)
  assert.ok(speedAfterOneSecond(c) < c.w.genes.body.speed * 0.5)
})

test('a tired piñata attacks at full speed', () => {
  const c = chaseFastest('gallo')
  assert.notEqual(secondsUntilTired(c), null)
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
  const c = chaseFastest('venado')
  assert.notEqual(secondsUntilTired(c), null)
  const back: Wild = revive(rememberOf(c.w), KINDS.venado, rng(1))
  c.f.population.wilds.splice(0, 1, back)
  c.w = back
  c.g.x = back.x - 8
  c.g.z = back.z
  c.f.last = null
  assert.ok(speedAfterOneSecond(c) > back.genes.body.speed * 0.9)
})
