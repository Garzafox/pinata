import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { type CacheOwner, NearCache, builtBytes } from './nearCache.ts'

const owner = (key: string): CacheOwner => ({ key })
/** a built version of about `bytes`: one geometry with a position array (and a material that tracks its disposal) */
const built = (bytes: number) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes / 4), 3))
  const material = new THREE.MeshBasicMaterial()
  const gone = { geometry: false, material: false }
  geometry.addEventListener('dispose', () => (gone.geometry = true))
  material.addEventListener('dispose', () => (gone.material = true))
  return { meshes: [{ geometry, material }], triangles: 0, gone }
}

test('the bytes: distinct textures once (a third more with mipmaps), a data texture by its data, geometry arrays', () => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)) // 120 B
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(12), 1)) // 24 B
  const map = new THREE.Texture({ width: 16, height: 16 } as unknown as HTMLCanvasElement) // 1024 B, mipmapped
  const data = new THREE.DataTexture(new Uint8Array(64), 4, 4) // 64 B
  const a = new THREE.MeshBasicMaterial({ map })
  const b = new THREE.MeshBasicMaterial({ map, alphaMap: data })
  const bytes = builtBytes({ meshes: [{ geometry, material: a }, { geometry, material: b }], triangles: 0 })
  assert.equal(bytes, 120 + 24 + Math.round((1024 * 4) / 3) + 64)
})

test('over the budget the least recently kept goes first, and is disposed', () => {
  const c = new NearCache(300)
  const [x, y, z] = [built(120), built(120), built(120)]
  const k = {}
  c.keep(owner('a'), 'near', k, x)
  c.keep(owner('b'), 'near', k, y)
  assert.equal(c.stats().entries, 2)
  c.keep(owner('c'), 'near', k, z)
  assert.equal(c.stats().entries, 2)
  assert.ok(x.gone.geometry && x.gone.material, 'the oldest is disposed')
  assert.ok(!y.gone.geometry && !z.gone.geometry)
  assert.equal(c.stats().evictions, 1)
  assert.ok(c.stats().bytes <= 300)
})

test('take hands back what was kept, once; keep and take agree on the bytes', () => {
  const c = new NearCache(1000)
  const o = owner('a')
  const k = {}
  const x = built(120)
  c.keep(o, 'near', k, x)
  assert.equal(c.stats().bytes, 120)
  assert.equal(c.take(o, 'near', k), x)
  assert.equal(c.stats().bytes, 0)
  assert.equal(c.take(o, 'near', k), null)
  assert.ok(!x.gone.geometry, 'a hit is not disposed')
  assert.deepEqual([c.stats().hits, c.stats().misses], [1, 1])
})

test('near and interior are kept apart, per owner', () => {
  const c = new NearCache(1000)
  const [a, b] = [owner('a'), owner('b')]
  const k = {}
  const [n, i, other] = [built(40), built(40), built(40)]
  c.keep(a, 'near', k, n)
  c.keep(a, 'interior', k, i)
  c.keep(b, 'near', k, other)
  assert.equal(c.take(a, 'interior', k), i)
  assert.equal(c.take(b, 'interior', k), null)
  assert.equal(c.take(a, 'near', k), n)
  assert.equal(c.take(b, 'near', k), other)
})

test('forget evicts everything the owner kept, and only that', () => {
  const c = new NearCache(1000)
  const [a, b] = [owner('a'), owner('b')]
  const k = {}
  const [n, i, other] = [built(40), built(40), built(40)]
  c.keep(a, 'near', k, n)
  c.keep(a, 'interior', k, i)
  c.keep(b, 'near', k, other)
  c.forget(a)
  assert.ok(n.gone.geometry && i.gone.geometry && !other.gone.geometry)
  assert.equal(c.stats().entries, 1)
  assert.equal(c.stats().bytes, 40)
})

test('a take with another variant evicts the stale one (an edited building is never served stale)', () => {
  const c = new NearCache(1000)
  const o = owner('a')
  const old = built(40)
  c.keep(o, 'near', { v: 1 }, old)
  assert.equal(c.take(o, 'near', { v: 2 }), null)
  assert.ok(old.gone.geometry && old.gone.material)
  assert.equal(c.stats().entries, 0)
  assert.equal(c.stats().bytes, 0)
})

test('a version bigger than the whole budget is disposed at once, never kept', () => {
  const logged: string[] = []
  const c = new NearCache(100, (m) => logged.push(m))
  const o = owner('arena')
  const big = built(400)
  c.keep(o, 'interior', {}, big)
  assert.ok(big.gone.geometry && big.gone.material)
  assert.equal(c.stats().entries, 0)
  assert.equal(c.stats().tooBig, 1)
  assert.equal(logged.length, 1)
  assert.match(logged.join(), /\[landmark arena\] interior: .* MB, over the cache's budget/)
})

test('keeping again over the same owner and kind replaces (and disposes) the earlier one', () => {
  const c = new NearCache(1000)
  const o = owner('a')
  const [x, y] = [built(40), built(40)]
  c.keep(o, 'near', {}, x)
  c.keep(o, 'near', {}, y)
  assert.ok(x.gone.geometry)
  assert.equal(c.stats().entries, 1)
})
