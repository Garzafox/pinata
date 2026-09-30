import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rng } from './rng.ts'
import { BODY, type Genes, TEMPERAMENT, vary } from './stats.ts'

const base: Genes = {
  temperament: { boldness: 0.5, curiosity: 0.95, aggression: 0.1, sociability: 0.5, vigilance: 0.5, appetite: 0.5 },
  body: { health: 20, speed: 5, strength: 1, toughness: 1 },
}

test('each stat varies within ±15% of its kind', () => {
  const r = rng(3)
  for (let i = 0; i < 200; i++) {
    const g = vary(base, r)
    for (const k of TEMPERAMENT) {
      const lo = base.temperament[k] * 0.85
      const hi = Math.min(1, base.temperament[k] * 1.15)
      assert.ok(g.temperament[k] >= lo - 1e-9 && g.temperament[k] <= hi + 1e-9, `${k} ${g.temperament[k]}`)
    }
    for (const k of BODY) assert.ok(Math.abs(g.body[k] / base.body[k] - 1) <= 0.15 + 1e-9, k)
  }
})

test('temperament never passes 1', () => {
  const r = rng(4)
  for (let i = 0; i < 200; i++) assert.ok(vary(base, r).temperament.curiosity <= 1)
})

test('the same seed makes the same individual', () => {
  assert.deepEqual(vary(base, rng(9)), vary(base, rng(9)))
})
