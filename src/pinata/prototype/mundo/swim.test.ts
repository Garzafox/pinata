import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WATER } from '../jardin/terrain.ts'
import { FLOAT_SINK, SWIM_AT, SWIM_BACK, SWIM_SINK, WADE_SINK, sinkAt, waterAt } from './swim.ts'

test('the gardener wades in from the shore, swims from SWIM_AT, and walks out the same way', () => {
  assert.equal(waterAt(0, WATER, 'dry'), 'dry')
  assert.equal(waterAt(0.2, WATER, 'dry'), 'wade')
  assert.equal(waterAt(SWIM_AT, WATER, 'wade'), 'swim')
  assert.equal(waterAt(SWIM_BACK + 0.05, WATER, 'swim'), 'swim')
  assert.equal(waterAt(SWIM_BACK - 0.05, WATER, 'swim'), 'wade')
  assert.equal(waterAt(SWIM_BACK + 0.05, WATER, 'wade'), 'wade')
  assert.equal(waterAt(0, WATER, 'wade'), 'dry')
})

test('over the water on a deck or a bridge the gardener is dry', () => {
  assert.equal(waterAt(8, 0.1, 'swim'), 'dry')
})

test('the body goes down as the water gets deeper, further to swim, furthest to float', () => {
  assert.equal(sinkAt('dry', 0, true), 0)
  assert.ok(sinkAt('wade', 0.3, true) < sinkAt('wade', 1, true))
  assert.equal(sinkAt('wade', SWIM_AT, true), WADE_SINK)
  assert.equal(sinkAt('swim', 8, true), SWIM_SINK)
  assert.equal(sinkAt('swim', 8, false), FLOAT_SINK)
})
