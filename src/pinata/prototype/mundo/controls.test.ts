import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REACH, type ReachCtx, chooseE, cycleHand, handOf } from './controls.ts'
import { SEEDS, addItem, newBag } from './items.ts'

const ctx = (over: Partial<ReachCtx>): ReachCtx => ({ at: { x: 0, z: 0 }, hand: null, blankCards: 0, pickups: [], catchable: [], trees: [], comedero: null, ...over })

test('nothing in reach does nothing', () => {
  assert.equal(chooseE(ctx({ pickups: [{ id: 'a', x: 5, z: 0 }], trees: [{ t: 1, x: 3, z: 0 }] })), null)
})

test('E picks up the nearest pickup in reach', () => {
  const a = chooseE(ctx({ pickups: [{ id: 'far', x: 1.4, z: 0 }, { id: 'near', x: 0.5, z: 0 }] }))
  assert.deepEqual(a, { kind: 'pick', id: 'near' })
})

test('a pickup comes before the comedero, the comedero before a tree', () => {
  const tree = { t: 7, x: 1, z: 0 }
  const comedero = { x: 1, z: 0, left: 3 }
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'p', x: 1, z: 0 }], comedero, trees: [tree] })), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE(ctx({ comedero, trees: [tree] })), { kind: 'comedero' })
  assert.deepEqual(chooseE(ctx({ comedero: { ...comedero, left: 0 }, trees: [tree] })), { kind: 'shake', tree: 7 })
})

test('with a blank card in the bag, E throws it at a tame piñata in reach before anything else, whatever is in the hand', () => {
  const c = ctx({ hand: 'bate', blankCards: 1, catchable: [{ id: 4, x: 2.5, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'catch', id: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'catch', id: 4 })
  assert.deepEqual(chooseE({ ...c, blankCards: 0 }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, catchable: [{ id: 4, x: REACH.catch + 1, z: 0 }] }), { kind: 'pick', id: 'p' })
})

test('Q cycles through what the bag holds, round to the start', () => {
  const bag = newBag()
  assert.equal(cycleHand(bag, null), 'bate')
  bag.bate = 0
  for (const k of SEEDS) bag[k] = 0
  addItem(bag, 'maiz', 2)
  addItem(bag, 'bellota', 1)
  assert.equal(cycleHand(bag, null), 'maiz')
  assert.equal(cycleHand(bag, 'maiz'), 'bellota')
  assert.equal(cycleHand(bag, 'bellota'), 'carta')
  assert.equal(cycleHand(bag, 'carta'), 'maiz')
  bag.carta = 0
  bag.maiz = 0
  bag.bellota = 0
  assert.equal(cycleHand(bag, 'maiz'), null)
})

test('an emptied stack leaves the hand empty', () => {
  const bag = newBag()
  assert.equal(handOf(bag, 'tuna'), null)
  assert.equal(handOf(bag, 'carta'), 'carta')
  assert.equal(handOf(bag, null), null)
})

test('with seeds in hand, E sows the free tile ahead before picking anything up', () => {
  const c = ctx({ hand: 'semillaMaiz', sow: { tx: 3, tz: 4, x: 0.9, z: 0 }, pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'sow', tx: 3, tz: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, sow: null }), { kind: 'pick', id: 'p' })
})

test('a ripe crop that gives food comes after pickups and before the comedero; a flower in bloom after the comedero', () => {
  const comedero = { x: 1, z: 0, left: 3 }
  const carrot = { id: 5, x: 1.2, z: 0, food: true }
  const flower = { id: 6, x: 0.4, z: 0, food: false }
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'p', x: 1, z: 0 }], crops: [carrot], comedero })), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE(ctx({ crops: [flower, carrot], comedero })), { kind: 'harvest', id: 5 })
  assert.deepEqual(chooseE(ctx({ crops: [flower], comedero })), { kind: 'comedero' })
  assert.deepEqual(chooseE(ctx({ crops: [flower], comedero: { ...comedero, left: 0 } })), { kind: 'harvest', id: 6 })
  assert.equal(chooseE(ctx({ crops: [{ ...carrot, x: REACH.harvest + 0.5 }] })), null)
})

test('with nothing in hand, E folds the nearest piñata living in the garden back into its card', () => {
  // with a pickup in reach, E picks it up (fold comes after pickup)
  let c = ctx({ residents: [{ id: 8, x: 1.2, z: 0 }, { id: 9, x: 0.6, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'pick', id: 'p' })
  // with no pickup in reach, E folds the nearest resident
  c = ctx({ residents: [{ id: 8, x: 1.2, z: 0 }, { id: 9, x: 0.6, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'fold', id: 9 })
  // with an item in hand, E never folds
  c = ctx({ residents: [{ id: 8, x: 1.2, z: 0 }], hand: 'maiz' })
  assert.deepEqual(chooseE(c), null)
  // a resident beyond REACH.fold is not folded
  c = ctx({ residents: [{ id: 8, x: REACH.fold + 0.5, z: 0 }] })
  assert.deepEqual(chooseE(c), null)
})

test('a card is picked up from a little farther than the other pickups', () => {
  assert.ok(REACH.card > REACH.pick)
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'c', item: 'carta', x: 2.4, z: 0 }] })), { kind: 'pick', id: 'c' })
  assert.equal(chooseE(ctx({ pickups: [{ id: 'm', item: 'maiz', x: 2.4, z: 0 }] })), null)
})
