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
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 4)), 'PNB4')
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

/** `serialize`d and read back */
const roundTrip = <T>(v: unknown) => {
  const bytes = serialize(v)
  return deserialize(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer) as T
}

/** `n` vertices, a Uint32 index over them as the builders make it */
function strip(n: number, tris: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(tris), 1))
  return g
}

test('a Uint32 index whose values are under 65,535 comes back as Uint16, with the same values', () => {
  const g = roundTrip<THREE.BufferGeometry>(strip(65535, [0, 1, 2, 65534, 2, 1]))
  assert.ok(g.index!.array instanceof Uint16Array)
  assert.deepEqual([...g.index!.array], [0, 1, 2, 65534, 2, 1])
})

test('a Uint32 index that uses vertex 65,535 (the Uint16 restart index) stays Uint32', () => {
  const g = roundTrip<THREE.BufferGeometry>(strip(65536, [0, 1, 65535, 65535, 1, 2]))
  assert.ok(g.index!.array instanceof Uint32Array)
  assert.deepEqual([...g.index!.array], [0, 1, 65535, 65535, 1, 2])
})

const flap = (i: number, extra: { spin?: number; tilt?: number } = {}) => ({
  p: [i, i + 0.1, -0] as [number, number, number],
  n: [0, 1, 0] as [number, number, number],
  dir: [1 / 3, 0, 2 / 3] as [number, number, number],
  lift: 0.30000000000000004,
  color: [0.2, 0.4, 0.6] as [number, number, number],
  scale: 1 + i,
  ...extra,
})

test('flaps round-trip exactly, as typed arrays, with and without spin and tilt', () => {
  const some: ReturnType<typeof flap>[] = [flap(0, { spin: 0.5, tilt: -0.25 }), flap(1), flap(2, { tilt: 0.75 }), flap(3, { spin: 0 })]
  const none = [flap(4), flap(5)]
  const text = new TextDecoder().decode(serialize({ some, none }))
  assert.ok(text.includes('$flaps') && !text.includes('"dir":['), 'the flaps are typed arrays, not JSON')
  const back = roundTrip<{ some: typeof some; none: typeof none }>({ some, none })
  assert.equal(back.some.length, 4)
  back.some.forEach((f, i) => {
    const o = some[i]! as ReturnType<typeof flap> & { spin?: number; tilt?: number }
    for (const k of ['p', 'n', 'dir', 'color'] as const) o[k].forEach((x, j) => assert.ok(Object.is(f[k][j], x), `${k}[${j}] of flap ${i}`))
    assert.ok(Object.is(f.lift, o.lift) && Object.is(f.scale, o.scale))
    assert.equal('spin' in f, 'spin' in o, `spin of flap ${i}`)
    assert.equal('tilt' in f, 'tilt' in o, `tilt of flap ${i}`)
    assert.equal((f as { spin?: number }).spin, o.spin)
    assert.equal((f as { tilt?: number }).tilt, o.tilt)
  })
  back.none.forEach((f) => assert.deepEqual(Object.keys(f).sort(), ['color', 'dir', 'lift', 'n', 'p', 'scale']))
})

test('an array of other objects stays as it is', () => {
  const lookalike = [{ p: [0, 0, 0], n: [0, 1, 0], dir: [1, 0, 0], lift: 1, color: [1, 1, 1], scale: 1, extra: 'x' }]
  const short = [{ p: [0, 0], n: [0, 1, 0], dir: [1, 0, 0], lift: 1, color: [1, 1, 1], scale: 1 }]
  const mixed = [{ ...flap(0), p: [0, 0, 0] }, { name: 'not a flap' }]
  const v = { lookalike, short, mixed, empty: [], tags: ['a', 'b'] }
  assert.ok(!new TextDecoder().decode(serialize(v)).includes('$flaps'))
  assert.deepEqual(roundTrip(v), v)
  // a flap JSON would have changed (NaN, Infinity) stays on the JSON path too
  const bad = [{ ...flap(0), p: [NaN, 0, 0] }, { ...flap(1), lift: Infinity }]
  assert.ok(!new TextDecoder().decode(serialize(bad)).includes('$flaps'))
})

test('PNB3 bytes, built by hand as the format was before flaps and narrow indices, still read', () => {
  const position = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const index = new Uint32Array([0, 1, 2])
  const level = new Uint16Array([0, 1, 2])
  const skeleton = {
    mesh: {
      $geo: {
        attributes: { position: { $ta: 'Float32Array', at: 0, n: 9, itemSize: 3, normalized: false } },
        index: { $ta: 'Uint32Array', at: 40, n: 3, itemSize: 1, normalized: false },
        groups: [{ start: 0, count: 3, materialIndex: 0 }],
        lods: [{ $ta: 'Uint16Array', at: 56, n: 3 }],
        lodErrors: [0.01],
      },
    },
    flaps: [{ p: [0, 0, 0], n: [0, 1, 0], dir: [1, 0, 0], lift: 0.3, color: [1, 0, 0], scale: 1 }],
  }
  const json = new TextEncoder().encode(JSON.stringify(skeleton))
  const base = (8 + json.length + 7) & ~7
  const out = new Uint8Array(base + 64)
  const head = new DataView(out.buffer)
  out.set(new TextEncoder().encode('PNB3'), 0)
  head.setUint32(4, json.length, true)
  out.set(json, 8)
  out.set(new Uint8Array(position.buffer), base)
  out.set(new Uint8Array(index.buffer), base + 40)
  out.set(new Uint8Array(level.buffer), base + 56)
  const { mesh, flaps } = deserialize(out.buffer) as { mesh: THREE.BufferGeometry; flaps: unknown }
  assert.ok(mesh.index!.array instanceof Uint32Array, 'an old bake keeps the index it was baked with')
  assert.deepEqual([...mesh.index!.array], [0, 1, 2])
  assert.deepEqual([...(mesh.userData.lods as Uint16Array[])[0]!], [0, 1, 2])
  assert.deepEqual(mesh.userData.lodErrors, [0.01])
  assert.deepEqual(flaps, skeleton.flaps)
})
