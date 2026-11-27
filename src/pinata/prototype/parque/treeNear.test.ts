import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NEAR_DEPTH, NEAR_START, nearShare, withNear } from './treeNear.ts'

test('nearShare: a tree away from the camera is whole', () => {
  assert.equal(nearShare(10, 4), 1)
  assert.equal(nearShare(4 + NEAR_START, 4), 1)
})

test('nearShare: a camera deep in a crown sees none of it (the cream flash)', () => {
  // the flash frames: the camera 1.5 m inside a crown of radius 4.1
  assert.equal(nearShare(4.1 - 1.5, 4.1), 0)
  assert.equal(nearShare(0, 4.1), 0)
})

test('nearShare: it thins out on the way in, never jumping', () => {
  let last = 1
  for (let d = 4 + NEAR_START; d >= 4 - NEAR_DEPTH; d -= 0.05) {
    const s = nearShare(d, 4)
    assert.ok(s <= last + 1e-9 && last - s < 0.05, `at ${d.toFixed(2)}: ${s} after ${last}`)
    last = s
  }
})

test('withNear: a whole tree, or one coming in, shows no more than the camera allows', () => {
  assert.equal(withNear(1, 0.4), 0.4)
  assert.equal(withNear(0.2, 0.4), 0.2)
  assert.equal(withNear(1, 1), 1)
})

test('withNear: a tree going out to its impostor keeps its swap', () => {
  assert.equal(withNear(2.3, 0), 2.3)
})
