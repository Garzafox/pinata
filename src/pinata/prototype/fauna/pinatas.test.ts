import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIETS } from './diet.ts'
import { KINDS } from './kinds.ts'
import { ATTRACTS, PINATAS, isPinata, rollPinata } from './pinatas.ts'
import { rng } from './rng.ts'
import { BODY, TEMPERAMENT, VARIANCE } from './stats.ts'

test('the wild kinds are as the park has them, their food their diet by preference', () => {
  for (const k of ['conejo', 'gallo', 'venado'] as const) {
    assert.equal(PINATAS[k].base, KINDS[k].base)
    assert.deepEqual(PINATAS[k].eats, [DIETS[k].favourite, ...DIETS[k].likes])
    assert.equal(PINATAS[k].labelAt, KINDS[k].labelAt)
  }
})

test('every kind has every stat, and the garden attracts its kinds and the gallo, the ajolote last', () => {
  for (const p of Object.values(PINATAS)) {
    assert.ok(TEMPERAMENT.every((k) => p.base.temperament[k] >= 0 && p.base.temperament[k] <= 1), p.key)
    assert.ok(BODY.every((k) => p.base.body[k] > 0), p.key)
  }
  assert.deepEqual([...ATTRACTS].sort(), ['ajolote', 'cerdo', 'gallo', 'monarca', 'tortuga'])
  assert.equal(ATTRACTS.at(-1), 'ajolote')
  assert.equal(isPinata('tortuga'), true)
  assert.equal(isPinata('dragon'), false)
  assert.equal(isPinata('constructor'), false)
  assert.equal(isPinata('__proto__'), false)
})

test('an attracted piñata is rolled round its kind, the same for the same seed', () => {
  const a = rollPinata('cerdo', rng(7))
  assert.deepEqual(rollPinata('cerdo', rng(7)), a)
  for (const k of BODY) {
    const ratio = a.genes.body[k] / PINATAS.cerdo.base.body[k]
    assert.ok(ratio >= 1 - VARIANCE - 1e-9 && ratio <= 1 + VARIANCE + 1e-9)
  }
  assert.ok(a.sex === 'macho' || a.sex === 'hembra')
})
