import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CROPS, CROP_OF, type Crop, growth, harvestOf, ripe } from './crops.ts'

const crop = (kind: Crop['kind'], at = 10, id = 1): Crop => ({ id, kind, tx: 3, tz: 4, at })

test('a crop grows over its game days, and is ripe at the end', () => {
  const z = crop('zanahoria')
  assert.equal(growth(z, 10), 0)
  assert.equal(growth(z, 10 + 24), 0.5)
  assert.equal(ripe(z, 10 + 47), false)
  assert.equal(ripe(z, 10 + 48), true)
  assert.equal(growth(z, 1000), 1)
  assert.equal(growth(z, 0), 0)
  assert.equal(ripe(crop('maiz'), 10 + 71), false)
  assert.equal(ripe(crop('maiz'), 10 + 72), true)
  assert.equal(ripe(crop('cempasuchil'), 10 + 24), true)
})

test('a harvest gives the food and one or two seeds back, the same every time for the same crop', () => {
  const h = harvestOf(crop('zanahoria'))
  assert.deepEqual([h.food, h.n, h.seed], ['zanahoria', 3, 'semillaZanahoria'])
  assert.ok(h.seeds === 1 || h.seeds === 2)
  assert.deepEqual(harvestOf(crop('zanahoria')), h)
  const counts = new Set(Array.from({ length: 40 }, (_, i) => harvestOf(crop('maiz', i, i + 1)).seeds))
  assert.deepEqual([...counts].sort(), [1, 2])
  assert.equal(harvestOf(crop('maiz')).n, 4)
})

test('the cempasúchil gives only seeds, and each seed grows its own crop', () => {
  const h = harvestOf(crop('cempasuchil'))
  assert.equal(h.food, null)
  assert.equal(h.n, 0)
  for (const [seed, kind] of Object.entries(CROP_OF)) assert.equal(CROPS[kind].seed, seed)
})
