import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Slot, assignSlots, nearestLamps, stepSlot } from './night/pool.ts'

const fresh = (n = 3): Slot[] => Array.from({ length: n }, () => ({ lamp: -1, want: -1, weight: 0 }))

test('nearestLamps: within reach, nearest first, at most n', () => {
  const lamps = [{ x: 10, z: 0 }, { x: 2, z: 0 }, { x: 50, z: 0 }, { x: 5, z: 0 }]
  assert.deepEqual(nearestLamps(lamps, 0, 0, 30, 2), [1, 3])
})

test('a lamp joining fades in over the fade time', () => {
  const s = fresh(1)
  assignSlots(s, [7])
  stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 7)
  for (let k = 0; k < 4; k++) stepSlot(s[0]!, 0.1, 0.5)
  assert.ok(s[0]!.weight > 0.75 && s[0]!.weight <= 1)
})

test('a lamp leaving fades out before its slot takes another', () => {
  const s = fresh(1)
  assignSlots(s, [7])
  for (let k = 0; k < 10; k++) stepSlot(s[0]!, 0.1, 0.5)
  assignSlots(s, [9])
  stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 7)
  for (let k = 0; k < 10; k++) stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 9)
})

test('a lamp still near keeps its slot; weights never jump', () => {
  const s = fresh(3)
  assignSlots(s, [1, 2])
  for (let k = 0; k < 10; k++) for (const x of s) stepSlot(x, 0.1, 0.5)
  const was = s.map((x) => x.lamp)
  assignSlots(s, [2, 1, 3])
  assert.deepEqual(s.map((x) => x.lamp).slice(0, 2), was.slice(0, 2))
  for (let k = 0; k < 20; k++)
    for (const x of s) {
      const w = x.weight
      stepSlot(x, 0.05, 0.5)
      assert.ok(Math.abs(x.weight - w) <= 0.05 / 0.5 + 1e-9)
    }
})
