import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newBag } from '../mundo/items.ts'
import { type Card, LOTERIA, cardName, normalizeDeck, tryCatch } from './deck.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const sim = () => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })

test('each kind has its Lotería number, clear of the traditional 1–54, and a name by sex', () => {
  assert.ok(Object.values(LOTERIA).every((n) => n > 54))
  assert.equal(new Set(Object.values(LOTERIA)).size, 7)
  assert.deepEqual([LOTERIA.monarca, LOTERIA.cerdo, LOTERIA.ajolote, LOTERIA.tortuga], [58, 59, 60, 61])
  assert.equal(cardName('cerdo', 'hembra'), 'La Cerda')
  assert.equal(cardName('venado', 'hembra'), 'La Cierva')
  assert.equal(cardName('conejo', 'macho'), 'El Conejo')
})

test('a tame piñata in reach becomes a card, taking a blank one from the bag', () => {
  const f = sim()
  const w = f.population.add(KINDS.venado, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  w.trust = TAME
  const bag = newBag()
  const deck: Card[] = []
  const r = tryCatch(f, bag, deck, w.id, 7)
  assert.ok(r.ok)
  assert.equal(bag.carta, 4)
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.venado)
  assert.equal(deck[0]!.caught.day, 7)
  assert.equal(deck[0]!.genes, w.genes)
})

test('no card, or a piñata not ready, catches nothing and spends nothing', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  const bag = newBag()
  const deck: Card[] = []
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'not-ready' })
  assert.equal(bag.carta, 5)
  w.trust = TAME
  bag.carta = 0
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'no-card' })
  assert.ok(f.wilds.includes(w))
})

test('a saved deck is cleaned: unknown kinds and broken genes dropped, numbers and names from the kind', () => {
  const genes = KINDS.gallo.base
  const deck = normalizeDeck([
    { id: 3, kind: 'gallo', sex: 'macho', genes, number: 1, name: 'x', caught: { day: 2, x: 1, z: 2 } },
    { id: 4, kind: 'dragon', sex: 'macho', genes },
    { id: 5, kind: 'gallo', sex: 'macho', genes: { temperament: {}, body: {} } },
  ])
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.gallo)
  assert.equal(deck[0]!.name, 'El Gallo')
  assert.deepEqual(normalizeDeck('nope'), [])
})

test('a saved card keeps its portrait, and anything that isn\'t an image is dropped', () => {
  const genes = KINDS.conejo.base
  const deck = normalizeDeck([
    { id: 1, kind: 'conejo', sex: 'hembra', genes, portrait: 'data:image/png;base64,AAAA' },
    { id: 2, kind: 'conejo', sex: 'hembra', genes, portrait: 'javascript:alert(1)' },
  ])
  assert.equal(deck[0]!.portrait, 'data:image/png;base64,AAAA')
  assert.equal(deck[1]!.portrait, undefined)
})

test("a garden kind's card is kept from a save, with its number and name", () => {
  const [c] = normalizeDeck([{ id: 9, kind: 'tortuga', sex: 'hembra', genes: KINDS.gallo.base, caught: { day: 3, x: 1, z: 1 } }])
  assert.equal(c!.number, 61)
  assert.equal(c!.name, 'La Tortuga')
})

test('a card resting after a beating keeps its day of rest from a save', () => {
  const genes = KINDS.gallo.base
  const [c, d] = normalizeDeck([
    { id: 1, kind: 'gallo', sex: 'macho', genes, caught: { day: 0, x: 0, z: 0 }, rest: 4 },
    { id: 2, kind: 'gallo', sex: 'macho', genes, caught: { day: 0, x: 0, z: 0 }, rest: 'soon' },
  ])
  assert.equal(c!.rest, 4)
  assert.equal(d!.rest, undefined)
})
