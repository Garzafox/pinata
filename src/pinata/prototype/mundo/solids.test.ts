import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ColliderSpec } from '../edificios/walk/colliders.ts'
import { solidAt, solidMap } from './solids.ts'

const flat = () => 0
const NO_ROT: [number, number, number, number] = [0, 0, 0, 1]
// a quarter turn about y
const QUARTER: [number, number, number, number] = [0, Math.SQRT1_2, 0, Math.SQRT1_2]

test('a wall standing on the ground is in a piñata’s way, with a body’s room round it; the open ground beside it is not', () => {
  // a wall 4 m long (x), 0.3 m thick, 2 m tall, its centre 1 m up at the landmark's (10, 0, 0) in a frame at (100, 0, 50)
  const wall: ColliderSpec = { id: 'wall', role: 'solid', shape: { k: 'cuboid', half: [2, 1, 0.15] }, at: [10, 1, 0], rot: NO_ROT }
  const m = solidMap([wall], [100, 0, 50], flat, [90, 30, 130, 70])
  assert.equal(solidAt(m, 110, 50), true)
  assert.equal(solidAt(m, 111.8, 50.2), true)
  assert.equal(solidAt(m, 110, 51.5), false)
  assert.equal(solidAt(m, 113, 50), false)
  // off the map: never in the way
  assert.equal(solidAt(m, 0, 0), false)
})

test('turned a quarter, the wall runs the other way', () => {
  const wall: ColliderSpec = { id: 'wall', role: 'solid', shape: { k: 'cuboid', half: [2, 1, 0.15] }, at: [0, 1, 0], rot: QUARTER }
  const m = solidMap([wall], [0, 0, 0], flat, [-10, -10, 10, 10])
  assert.equal(solidAt(m, 0, 1.8), true)
  assert.equal(solidAt(m, 1.8, 0), false)
})

test('what a piñata walks under or on is not in its way: a roof high up, a floor', () => {
  const roof: ColliderSpec = { id: 'roof', role: 'solid', shape: { k: 'cuboid', half: [3, 0.2, 3] }, at: [0, 3, 0], rot: NO_ROT }
  const deck: ColliderSpec = { id: 'deck', role: 'floor', shape: { k: 'cuboid', half: [3, 0.1, 3] }, at: [10, 0.1, 0], rot: NO_ROT }
  const m = solidMap([roof, deck], [0, 0, 0], flat, [-10, -10, 20, 10])
  assert.equal(solidAt(m, 0, 0), false)
  assert.equal(solidAt(m, 10, 0), false)
})

test('a post (a cylinder), a chain (a capsule laid along x) and a rock (a hull) are in the way; the ground follows the world’s height', () => {
  const post: ColliderSpec = { id: 'post', role: 'solid', shape: { k: 'cylinder', half: 1, r: 0.2 }, at: [0, 1, 0], rot: NO_ROT }
  // a capsule's segment runs along its local y: turned a quarter about z it lies along x
  const chain: ColliderSpec = { id: 'chain', role: 'rail', shape: { k: 'capsule', half: 2, r: 0.05 }, at: [5, 0.6, 0], rot: [0, 0, Math.SQRT1_2, Math.SQRT1_2] }
  const rock = new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 0, 1.2, 0])
  const hull: ColliderSpec = { id: 'rock', role: 'solid', shape: { k: 'hull', points: rock }, at: [0, 0, 6], rot: NO_ROT }
  // the ground rises 5 m by x 20: a post standing there on it
  const hill = (x: number) => (x > 15 ? 5 : 0)
  const high: ColliderSpec = { id: 'post2', role: 'solid', shape: { k: 'cylinder', half: 1, r: 0.2 }, at: [20, 6, 0], rot: NO_ROT }
  const m = solidMap([post, chain, hull, high], [0, 0, 0], hill, [-10, -10, 30, 10])
  assert.equal(solidAt(m, 0, 0), true)
  assert.equal(solidAt(m, 0, 1), false)
  assert.equal(solidAt(m, 6.5, 0), true)
  assert.equal(solidAt(m, 6.5, 1), false)
  assert.equal(solidAt(m, 0.5, 6.5), true)
  assert.equal(solidAt(m, 2, 8), false)
  assert.equal(solidAt(m, 20, 0), true)
})
