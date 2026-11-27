import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appeal } from './diet.ts'
import { KINDS } from './kinds.ts'
import { TAME, biteTrust, clampTrust, handTrust } from './trust.ts'

test('each kind has one favourite, some it likes, and ignores the rest', () => {
  assert.equal(appeal('venado', 'bellota'), 2)
  assert.equal(appeal('venado', 'tuna'), 1)
  assert.equal(appeal('venado', 'maiz'), 0)
  assert.equal(appeal('gallo', null), 0)
})

test('a favourite bite is worth twice a liked one, from the hand twice again', () => {
  const t = KINDS.conejo.base.temperament
  const liked = biteTrust('conejo', t, 1, false)
  assert.ok(Math.abs(biteTrust('conejo', t, 2, false) - 2 * liked) < 1e-9)
  assert.ok(Math.abs(biteTrust('conejo', t, 2, true) - 4 * liked) < 1e-9)
})

test('a hungrier piñata warms up faster', () => {
  const t = KINDS.gallo.base.temperament
  assert.ok(biteTrust('gallo', { ...t, appetite: 0.9 }, 1, false) > biteTrust('gallo', { ...t, appetite: 0.3 }, 1, false))
})

test('the timid conejo takes from the hand only near 50 trust, the bold gallo at once', () => {
  const c = handTrust(KINDS.conejo.base.temperament)
  assert.ok(c > 40 && c < 55, `${c}`)
  assert.equal(handTrust(KINDS.gallo.base.temperament), 0)
})

test('trust stays within 0…TAME', () => {
  assert.equal(clampTrust(-5), 0)
  assert.equal(clampTrust(130), TAME)
})

test('a timid conejo needs several visits, a curious venado one patient one', () => {
  // bites of its favourite to go from 0 to TAME: from the ground until handTrust, then from the hand
  const bites = (kind: 'conejo' | 'venado') => {
    const t = KINDS[kind].base.temperament
    let trust = 0
    let n = 0
    while (trust < TAME) {
      trust += biteTrust(kind, t, 2, trust >= handTrust(t))
      n++
    }
    return n
  }
  assert.ok(bites('conejo') > bites('venado'))
  assert.ok(bites('venado') <= 8)
})
