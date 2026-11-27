import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { castsShadow } from './shadow.ts'

const mat = new THREE.MeshBasicMaterial()
/** a quad of two triangles, `size` across: standing ('xy', a wall) or lying ('xz', a floor), its middle at height y */
const quad = (plane: 'xy' | 'xz', size: number, y: number) => new THREE.PlaneGeometry(size, size).rotateX(plane === 'xz' ? -Math.PI / 2 : 0).translate(0, y, 0)
/** a slab of many triangles `height` (m) thick, its underside at `y` */
const sheet = (height: number, y: number) => new THREE.BoxGeometry(10, height, 10, 4, 1, 4).translate(0, y + height / 2, 0)
const casts = (geometry: THREE.BufferGeometry, extra: object = {}) => castsShadow({ geometry, material: mat, ...extra })

test('a 2-triangle quad that stands (a sign) casts nothing, a horizontal one (a canopy) does', () => {
  assert.equal(casts(quad('xy', 3, 5)), false)
  assert.equal(casts(quad('xz', 3, 5)), true)
})

test('a double-sided standing quad (a banner hung off its wall) casts, a single-sided one does not', () => {
  const banner = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  assert.equal(casts(quad('xy', 3, 5), { material: banner }), true)
  assert.equal(casts(quad('xy', 3, 5), { material: mat }), false)
})

test('a sheet within 0.3 m of the ground, 0.3 m thick at most, casts nothing; a thicker or a higher one does', () => {
  assert.equal(casts(sheet(0.1, 0)), false)
  assert.equal(casts(sheet(0.3, 0)), false)
  assert.equal(casts(sheet(0.5, 0)), true)
  // a thin deck raised 0.49 m, and one at 4 m: they shade what is under them
  assert.equal(casts(sheet(0.05, 0.49)), true)
  assert.equal(casts(sheet(0.1, 4)), true)
})

test('what the builder says wins, and a mesh that spins always casts', () => {
  assert.equal(casts(sheet(2, 0), { shadow: false }), false)
  assert.equal(casts(quad('xy', 3, 5), { shadow: true }), true)
  assert.equal(casts(quad('xy', 3, 5), { spin: { pivot: [0, 0, 0], axis: [0, 1, 0], rate: 1 } }), true)
})
