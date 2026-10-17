import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { drawSites, layOutBySite, siteOfParts } from './sites.ts'

/** a non-indexed mesh of one triangle a part, `parts` in the order given (a vertex's x says which triangle it is) */
const mesh = (parts: number[]) => {
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(parts.length * 9)
  parts.forEach((_, t) => pos.fill(t, t * 9, t * 9 + 9))
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(parts.flatMap((p) => [p, p, p]), 1))
  return g
}
const order = (g: THREE.BufferGeometry) => Array.from({ length: g.attributes.position!.count / 3 }, (_, t) => g.attributes.position!.getX(t * 3))

// parts 0, 1 are site 0; 2 is site 1; 3, 4 are site 2; 5 is no site's
const siteOf = siteOfParts(
  [0, 1, 2, 3, 4, 5].map((i) => ({ group: ['A', 'A', 'B', 'C', 'C', 'Z'][i] })) as never,
  [['A'], ['B'], ['C']],
)

test('a part is its group\'s site, and a part of no site goes in the slot after them', () => {
  assert.deepEqual(Array.from(siteOf), [0, 0, 1, 2, 2, 3])
})

test('the triangles are laid out site by site, in their order within a site, with their site on every vertex', () => {
  const g = mesh([3, 0, 2, 5, 1, 4, 0])
  const runs = layOutBySite(g, siteOf, 3)
  // (triangles 1, 4, 6 are site 0; 2 is 1; 0, 5 are 2; 3 is the rest)
  assert.deepEqual(order(g), [1, 4, 6, 2, 0, 5, 3])
  assert.deepEqual(runs, [{ start: 0, count: 9 }, { start: 9, count: 3 }, { start: 12, count: 6 }, { start: 18, count: 3 }])
  assert.deepEqual(Array.from(g.attributes.aSite!.array).filter((_, v) => v % 3 === 0), [0, 0, 0, 1, 2, 2, 3])
  // (the parts went along with their triangles)
  assert.deepEqual(Array.from(g.attributes.aPart!.array).filter((_, v) => v % 3 === 0), [0, 1, 0, 2, 3, 4, 5])
})

test('laid out once: a second time, from the cache, moves nothing and returns the same runs', () => {
  const g = mesh([2, 0, 3])
  const runs = layOutBySite(g, siteOf, 3)
  const after = order(g)
  assert.equal(layOutBySite(g, siteOf, 3), runs)
  assert.deepEqual(order(g), after)
})

test('a mesh already in order is not moved, and a site it lacks has no run', () => {
  const g = mesh([0, 1, 3, 4])
  const was = Array.from(g.attributes.position!.array)
  assert.deepEqual(layOutBySite(g, siteOf, 3), [{ start: 0, count: 6 }, null, { start: 6, count: 6 }, null])
  assert.deepEqual(Array.from(g.attributes.position!.array), was)
})

test('an indexed mesh moves its indices, not its vertices', () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3))
  g.setAttribute('aPart', new THREE.Float32BufferAttribute([2, 2, 0, 0], 1))
  g.setIndex([0, 1, 1, 2, 3, 3])
  const runs = layOutBySite(g, siteOf, 3)
  assert.deepEqual(Array.from(g.index!.array), [2, 3, 3, 0, 1, 1])
  assert.deepEqual(runs, [{ start: 0, count: 3 }, { start: 3, count: 3 }, null, null])
})

test('the draws: one group for each stretch of neighbouring near sites, and what belongs to no site always', () => {
  const g = mesh([0, 1, 2, 3, 4, 5])
  layOutBySite(g, siteOf, 3)
  drawSites(g, 0b011)
  assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[0, 9], [15, 3]])
  drawSites(g, 0b101)
  assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[0, 6], [9, 9]])
  drawSites(g, 0)
  assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[15, 3]])
  drawSites(g, 0b111)
  assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[0, 18]])
})
