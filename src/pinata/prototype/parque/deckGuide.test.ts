import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rng } from '../fauna/rng.ts'
import { type Card, newCard, normalizeDeck } from '../fauna/deck.ts'
import { PINATAS, rollPinata } from '../fauna/pinatas.ts'
import { CAP, GardenLife } from '../mundo/dwellers.ts'
import { markInsets } from './cardMark.ts'
import { atGarden, cardAction, cardState, offered, pinMark, release } from './deckGuide.ts'

const card = (id: number, extra: Partial<Card> = {}): Card => {
  const { sex, genes } = rollPinata('conejo', rng(id))
  return { ...newCard(id, 'conejo', sex, genes, 0, 120, 0), ...extra }
}
const full = () => {
  const life = new GardenLife()
  for (let i = 100; i < 100 + CAP; i++) life.settle(card(i))
  return life
}

test('a card is in the deck, in the garden or resting until its day', () => {
  assert.equal(cardState(card(1), 3, false), 'deck')
  assert.equal(cardState(card(1), 3, true), 'garden')
  assert.equal(cardState(card(1, { rest: 4 }), 3, false), 'resting')
  assert.equal(cardState(card(1, { rest: 3 }), 3, false), 'deck')
})

test('the card button releases at the garden and guides from far away', () => {
  assert.equal(cardAction('deck', true, true), 'release')
  assert.equal(cardAction('deck', false, true), 'guide')
  assert.equal(cardAction('deck', true, false), 'full')
  assert.equal(cardAction('garden', false, true), 'garden')
  assert.equal(cardAction('resting', true, true), 'resting')
})

test('the garden is the plot and 5 m round it', () => {
  assert.ok(atGarden(0, 0) && atGarden(14.9, -14.9))
  assert.ok(!atGarden(15.1, 0) && !atGarden(0, 100))
})

test('the offer is the last card caught that can be released', () => {
  const life = new GardenLife()
  const deck = [card(1), card(2), card(3, { rest: 9 })]
  assert.equal(offered(deck, life, 0)?.id, 2)
  life.settle(deck[1]!)
  assert.equal(offered(deck, life, 0)?.id, 1)
  life.settle(deck[0]!)
  assert.equal(offered(deck, life, 0), null)
  assert.equal(offered([card(1)], full(), 0), null)
  assert.equal(offered([], new GardenLife(), 0), null)
})

test('a release puts the piñata in the garden at the gardener, and its card is not new', () => {
  const life = new GardenLife()
  const c = card(1, { fresh: true })
  assert.equal(release(c, life, 0), true)
  assert.ok(life.has(1))
  assert.equal(c.fresh, undefined)
  assert.equal(release(c, life, 0), false)
  assert.equal(release(card(2, { rest: 2 }), life, 0), false)
  assert.equal(release(card(3), full(), 0), false)
})

test('a card from a save keeps its new mark; an older card has none', () => {
  const [a, b] = normalizeDeck([card(1, { fresh: true }), card(2)])
  assert.equal(a!.fresh, true)
  assert.equal('fresh' in b!, false)
  assert.equal(PINATAS.conejo.key, a!.kind)
})

const TAN = Math.tan((45 * Math.PI) / 360)

test('the guide mark is on the edge toward an off-screen target and over one on the screen', () => {
  const i = markInsets(1280, 800, false)
  const right = pinMark({ x: 300, y: 0, z: -5 }, TAN, 1280, 800, i)
  assert.equal(right.x, 1280 - i.right)
  const behind = pinMark({ x: 0, y: -1, z: 100 }, TAN, 1280, 800, i)
  assert.equal(behind.y, 800 - i.bottom)
  const ahead = pinMark({ x: 0, y: 0, z: -100 }, TAN, 1280, 800, i)
  assert.equal(ahead.x, 640)
  assert.ok(ahead.y < 400 && ahead.angle === Math.PI / 2)
})

test('the guide mark stays in the free area of a phone', () => {
  for (const [w, h] of [[375, 812], [812, 375]] as const) {
    const i = markInsets(w, h, true)
    for (const z of [-40, 40])
      for (let a = 0; a < 6.28; a += 0.1) {
        const m = pinMark({ x: Math.cos(a) * 30, y: Math.sin(a) * 30, z }, TAN, w, h, i)
        assert.ok(m.x >= i.left && m.x <= w - i.right && m.y >= i.top && m.y <= h - i.bottom)
      }
  }
})
