import assert from 'node:assert/strict'
import { test } from 'node:test'
import { easeBoom } from './boom.ts'

test('an open view ends at the full distance, so that the next zoom is kept', () => {
  assert.equal(easeBoom(7.121999999999999, 7.122, 7.122, 1 / 60), 7.122)
  let shown = 3
  for (let i = 0; i < 600; i++) shown = easeBoom(shown, 7, 7, 1 / 60)
  assert.equal(shown, 7)
})

test('a wall pulls the camera in at once, and it goes out gently', () => {
  assert.equal(easeBoom(7, 7, 2, 1 / 60), 2)
  const out = easeBoom(2, 7, 7, 1 / 60)
  assert.ok(out > 2 && out < 3)
})
