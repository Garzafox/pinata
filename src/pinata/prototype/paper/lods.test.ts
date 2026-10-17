import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { addLods, LODS } from './lods.ts'

/** a smooth ball (indexed, with normals) for the simplifier to chew on: ~12k triangles */
const ball = () => new THREE.SphereGeometry(0.5, 96, 64)

const triangles = (a: ArrayLike<number>, start = 0, count = a.length) => {
  const out: [number, number, number][] = []
  for (let i = start; i < start + count; i += 3) out.push([a[i]!, a[i + 1]!, a[i + 2]!])
  return out
}

test('every level indexes LOD0\'s own vertices and has fewer triangles, within its error', () => {
  const g = ball()
  const n = g.attributes.position!.count
  addLods(g, LODS)
  const lods = g.userData.lods as Uint16Array[]
  const errors = g.userData.lodErrors as number[]
  assert.equal(lods.length, 2)
  assert.equal(errors.length, 2)
  assert.ok(lods[0] instanceof Uint16Array, 'Uint16 while the vertices fit')
  let prev = g.index!.count
  lods.forEach((index, i) => {
    assert.equal(index.length % 3, 0)
    assert.ok(index.length < prev, `level ${i} is lighter than the one before`)
    prev = index.length
    for (const v of index) assert.ok(v < n, 'only vertices LOD0 has')
    assert.ok(errors[i]! <= LODS[i]!.error + 1e-9, `level ${i} error ${errors[i]} within ${LODS[i]!.error}`)
  })
  assert.equal(g.userData.lodGroups, undefined, 'no groups, no lodGroups')
})

test('LOD0 is left as it was', () => {
  const g = ball()
  const before = {
    position: g.attributes.position!.array.slice(),
    normal: g.attributes.normal!.array.slice(),
    index: g.index!.array.slice(),
    groups: JSON.stringify(g.groups),
  }
  addLods(g, LODS)
  assert.deepEqual(g.attributes.position!.array, before.position)
  assert.deepEqual(g.attributes.normal!.array, before.normal)
  assert.deepEqual(g.index!.array, before.index)
  assert.equal(JSON.stringify(g.groups), before.groups)
})

test('a locked vertex survives the first level, and the second is free of the lock', () => {
  const g = ball()
  const n = g.attributes.position!.count
  const lock = new Uint8Array(n)
  const pos = g.attributes.position!
  for (let v = 0; v < n; v++) if (pos.getY(v) > 0.3 && pos.getX(v) > 0) lock[v] = 1
  addLods(g, LODS, lock)
  const [mid] = g.userData.lods as Uint16Array[]
  const used = new Set(mid)
  const before = new Set(g.index!.array)
  for (let v = 0; v < n; v++) if (lock[v] && before.has(v)) assert.ok(used.has(v), `locked vertex ${v} kept`)
  const far = new Set((g.userData.lods as Uint16Array[])[1])
  assert.ok([...Array(n).keys()].some((v) => lock[v] && before.has(v) && !far.has(v)), 'the far level drops some locked vertices')
})

test('with material groups, each level has its own groups, covering its index, drawn from the same group', () => {
  const g = ball()
  const all = g.index!.count
  // three groups cut along the ball's rows, their materials out of order
  const third = Math.floor(all / 9) * 3
  const cuts = [0, third, 2 * third, all]
  g.addGroup(cuts[0]!, cuts[1]! - cuts[0]!, 0)
  g.addGroup(cuts[1]!, cuts[2]! - cuts[1]!, 2)
  g.addGroup(cuts[2]!, cuts[3]! - cuts[2]!, 1)
  const source = g.groups.map((r) => new Set(triangles(g.index!.array, r.start, r.count).flat()))
  addLods(g, LODS)
  const lods = g.userData.lods as Uint16Array[]
  const lodGroups = g.userData.lodGroups as { start: number; count: number; materialIndex: number }[][]
  assert.equal(lodGroups.length, 2)
  lodGroups.forEach((groups, level) => {
    const index = lods[level]!
    let at = 0
    for (const r of groups) {
      assert.equal(r.start, at, 'the runs follow one another with no gap')
      assert.ok(r.count > 0 && r.count % 3 === 0)
      assert.ok(r.start + r.count <= index.length, 'no run past the end')
      const from = g.groups.findIndex((s) => s.materialIndex === r.materialIndex)
      assert.ok(from >= 0, 'a material LOD0 has')
      for (const v of index.subarray(r.start, r.start + r.count)) assert.ok(source[from]!.has(v), `vertex ${v} of material ${r.materialIndex} is from that group's own range`)
      at += r.count
    }
    assert.equal(at, index.length, 'the runs cover the whole level')
    assert.ok(groups.some((r) => r.materialIndex === 2) && groups.some((r) => r.materialIndex === 1), 'every material still has a run')
  })
  assert.deepEqual(g.groups.map((r) => r.materialIndex), [0, 2, 1], 'LOD0 groups untouched')
})

test('a geometry of 65536 vertices or more gets Uint32 indices', () => {
  const g = new THREE.SphereGeometry(0.5, 300, 220)
  assert.ok(g.attributes.position!.count >= 65536)
  addLods(g, [LODS[1]])
  assert.ok((g.userData.lods as unknown[])[0] instanceof Uint32Array)
})
