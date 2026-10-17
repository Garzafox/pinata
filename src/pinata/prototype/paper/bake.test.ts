import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { deserialize, serialize } from './bake.ts'

/** a quad of two triangles, with the coarser levels of paper/lods.ts */
function quad() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1))
  return g
}

test('a geometry with levels round-trips with them', () => {
  const g = quad()
  g.addGroup(0, 3, 1)
  g.addGroup(3, 3, 0)
  g.userData.lods = [new Uint16Array([0, 1, 2, 0, 2, 3]), new Uint32Array([0, 1, 2])]
  g.userData.lodErrors = [0.004, 0.0215]
  g.userData.lodGroups = [
    [
      { start: 0, count: 3, materialIndex: 1 },
      { start: 3, count: 3, materialIndex: 0 },
    ],
    [{ start: 0, count: 3, materialIndex: 1 }],
  ]
  const bytes = serialize({ body: g, name: 'x' })
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 4)), 'PNB3')
  const { body } = deserialize(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer) as { body: THREE.BufferGeometry }
  const lods = body.userData.lods as (Uint16Array | Uint32Array)[]
  assert.ok(lods[0] instanceof Uint16Array && lods[1] instanceof Uint32Array, 'each level keeps its index type')
  assert.deepEqual([...lods[0]!], [0, 1, 2, 0, 2, 3])
  assert.deepEqual([...lods[1]!], [0, 1, 2])
  assert.deepEqual(body.userData.lodErrors, [0.004, 0.0215])
  assert.deepEqual(body.userData.lodGroups, g.userData.lodGroups)
  assert.deepEqual([...(body.index!.array as Uint16Array)], [0, 1, 2, 0, 2, 3])
  assert.deepEqual(body.groups.map((r) => [r.start, r.count, r.materialIndex]), [[0, 3, 1], [3, 3, 0]])
})

test('a geometry without levels carries none', () => {
  const bytes = serialize(quad())
  const body = deserialize(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer) as THREE.BufferGeometry
  assert.equal(body.userData.lods, undefined)
  assert.equal(body.userData.lodErrors, undefined)
  assert.equal(body.userData.lodGroups, undefined)
})

test('PNB2 bytes, built by hand as the format was before the levels, still read', () => {
  const position = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const index = new Uint16Array([0, 1, 2])
  // arrays after the skeleton, each at a multiple of 8 bytes from the start of that section
  const skeleton = {
    mesh: {
      $geo: {
        attributes: { position: { $ta: 'Float32Array', at: 0, n: 9, itemSize: 3, normalized: false } },
        index: { $ta: 'Uint16Array', at: 40, n: 3, itemSize: 1, normalized: false },
        groups: [{ start: 0, count: 3, materialIndex: 0 }],
      },
    },
    scale: 2,
  }
  const json = new TextEncoder().encode(JSON.stringify(skeleton))
  const base = (8 + json.length + 7) & ~7
  const out = new Uint8Array(base + 48)
  const head = new DataView(out.buffer)
  out.set(new TextEncoder().encode('PNB2'), 0)
  head.setUint32(4, json.length, true)
  out.set(json, 8)
  out.set(new Uint8Array(position.buffer), base)
  out.set(new Uint8Array(index.buffer), base + 40)
  const { mesh, scale } = deserialize(out.buffer) as { mesh: THREE.BufferGeometry; scale: number }
  assert.equal(scale, 2)
  assert.deepEqual([...(mesh.attributes.position!.array as Float32Array)], [...position])
  assert.deepEqual([...(mesh.index!.array as Uint16Array)], [0, 1, 2])
  assert.equal(mesh.groups.length, 1)
  assert.equal(mesh.userData.lods, undefined, 'no levels in the old format')
})

test('anything else is refused', () => {
  const junk = new Uint8Array(16)
  junk.set(new TextEncoder().encode('PNB1'), 0)
  assert.throws(() => deserialize(junk.buffer), /not a baked/)
})
