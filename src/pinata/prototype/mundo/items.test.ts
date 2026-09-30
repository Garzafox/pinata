import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SEEDS, STACK, STARTING_CARDS, STARTING_SEEDS, addItem, isFood, isSeed, newBag, normalizeBag, takeItem } from './items.ts'

test('a new bag is empty but for the starting cards and seeds', () => {
  const bag = newBag()
  assert.equal(bag.carta, STARTING_CARDS)
  assert.equal(bag.bellota, 0)
  assert.deepEqual([bag.semillaZanahoria, bag.semillaMaiz, bag.semillaCempasuchil], [5, 5, 3])
})

test('adding stops at the stack, and says how many went in', () => {
  const bag = newBag()
  assert.equal(addItem(bag, 'bellota', 15), 15)
  assert.equal(addItem(bag, 'bellota', 10), STACK - 15)
  assert.equal(bag.bellota, STACK)
  assert.equal(addItem(bag, 'bellota'), 0)
})

test('taking needs enough in the bag', () => {
  const bag = newBag()
  addItem(bag, 'maiz', 2)
  assert.equal(takeItem(bag, 'maiz', 3), false)
  assert.equal(bag.maiz, 2)
  assert.equal(takeItem(bag, 'maiz', 2), true)
  assert.equal(bag.maiz, 0)
})

test('a saved bag is cleaned: unknown items dropped, counts kept whole and in range', () => {
  const bag = normalizeBag({ bellota: 7.8, maiz: -3, tuna: 99, piedra: 4, carta: 'x' })
  assert.equal(bag.bellota, 7)
  assert.equal(bag.maiz, 0)
  assert.equal(bag.tuna, STACK)
  assert.equal(bag.carta, STARTING_CARDS)
  assert.equal((bag as Record<string, number>).piedra, undefined)
  assert.deepEqual(normalizeBag(null), newBag())
})

test('seeds are not food, and a save from before the garden gets the starting seeds', () => {
  for (const k of SEEDS) {
    assert.equal(isSeed(k), true)
    assert.equal(isFood(k), false)
  }
  assert.equal(isFood('semillas'), true)
  assert.equal(isSeed('semillas'), false)
  assert.equal(isFood('carta'), false)
  const bag = normalizeBag({ bellota: 2, carta: 1 })
  for (const k of SEEDS) assert.equal(bag[k], STARTING_SEEDS[k])
  assert.equal(normalizeBag({ semillaMaiz: 0 }).semillaMaiz, 0)
})
