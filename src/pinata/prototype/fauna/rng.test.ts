import assert from 'node:assert/strict'
import { test } from 'node:test'
import { between, rng, spread } from './rng.ts'

test('the same seed gives the same numbers', () => {
  const a = rng(7)
  const b = rng(7)
  for (let i = 0; i < 5; i++) assert.equal(a(), b())
})

test('numbers stay in [0, 1), spreads and whole numbers in their ranges', () => {
  const r = rng(1)
  for (let i = 0; i < 1000; i++) {
    const x = r()
    assert.ok(x >= 0 && x < 1)
    const f = spread(r, 0.15)
    assert.ok(f >= 0.85 && f <= 1.15)
    const n = between(r, 2, 4)
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 4)
  }
})
