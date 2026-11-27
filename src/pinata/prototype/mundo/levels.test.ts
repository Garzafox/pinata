import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ATTRACTS } from '../fauna/pinatas.ts'
import { rng } from '../fauna/rng.ts'
import { Progress, WILD, XP, areaLevel, bodyScale, levelOf, toNext, trustScale, unlocked, wildLevel } from './levels.ts'

test('level n needs 100 × n more; a total of experience reads as a level and how far into it', () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: 100 })
  assert.deepEqual(levelOf(99), { level: 1, into: 99, need: 100 })
  assert.deepEqual(levelOf(100), { level: 2, into: 0, need: 200 })
  assert.deepEqual(levelOf(350), { level: 3, into: 50, need: 300 })
  assert.equal(toNext(4), 400)
  assert.equal(levelOf(-5).level, 1)
})

test('each level lets one more garden kind come, in order, the monarca first and the ajolote last', () => {
  assert.deepEqual(unlocked(1), ['monarca'])
  assert.deepEqual(unlocked(3), ['monarca', 'gallo', 'cerdo'])
  assert.deepEqual(unlocked(9), ATTRACTS)
})

test('experience from deeds; reaching a level says which kind it lets come', () => {
  const p = new Progress()
  assert.equal(p.gain('harvest'), null)
  assert.equal(p.xp, XP.harvest)
  p.xp = 90
  assert.deepEqual(p.gain('tame'), { level: 2, kind: 'gallo' })
  assert.equal(p.gain('happyDay', 3), null)
  assert.equal(p.xp, 100 + 15)
})

test("a wild piñata's level: the gardener's, plus one each 300 m from the garden, give or take up to 3, at least 1", () => {
  const mid = () => 0.5
  assert.equal(wildLevel(0, 1, mid), 1)
  assert.equal(wildLevel(650, 1, mid), 3)
  assert.equal(wildLevel(650, 4, mid), 6)
  assert.equal(wildLevel(0, 1, () => 0), 1)
  assert.equal(wildLevel(1200, 1, () => 0.999), 5 + 3)
  const r = rng(5)
  for (let i = 0; i < 200; i++) {
    const l = wildLevel(900, 2, r)
    assert.ok(l >= 1 && Math.abs(l - 5) <= WILD.spread)
  }
  assert.equal(areaLevel(620), 3)
})

test('the tuning changes the rule live', () => {
  const was = { ...WILD }
  WILD.perDistance = 600
  WILD.perGardener = 2
  assert.equal(wildLevel(650, 5, () => 0.5), 1 + 2 + 1)
  Object.assign(WILD, was)
})

test("a level's body grows a tenth, and its trust per bite shrinks 8%, never under a fifth", () => {
  assert.equal(bodyScale(1), 1)
  assert.ok(Math.abs(bodyScale(4) - 1.3) < 1e-9)
  assert.equal(trustScale(1), 1)
  assert.ok(Math.abs(trustScale(3) - 0.84) < 1e-9)
  assert.equal(trustScale(40), 0.2)
})
