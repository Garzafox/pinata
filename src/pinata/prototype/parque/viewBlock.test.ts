import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import type { ParkBuilding } from './data/types.ts'
import { buildingsView } from './viewBlock.ts'

const square = (x0: number, z0: number, s: number, o: Partial<ParkBuilding> = {}): ParkBuilding => ({
  id: 1,
  name: null,
  ring: [
    [x0, z0],
    [x0 + s, z0],
    [x0 + s, z0 + s],
    [x0, z0 + s],
  ],
  height: 10,
  kind: 'extruded',
  hero: null,
  city: false,
  ...o,
})
const flat = () => 0
const from = new THREE.Vector3(0, 1.1, 0)

test('buildingsView: stops the camera short of a wall between it and the gardener', () => {
  const view = buildingsView([square(5, -5, 10)], flat)
  const r = view(from, new THREE.Vector3(1, 0, 0), 18)
  assert.ok(r < 5 && r > 4, `stopped at ${r}`)
})

test('buildingsView: leaves the camera where it is with nothing in the way', () => {
  const view = buildingsView([square(5, -5, 10)], flat)
  assert.equal(view(from, new THREE.Vector3(-1, 0, 0), 18), 18)
})

test('buildingsView: looks over a roof lower than the camera', () => {
  const view = buildingsView([square(5, -5, 10, { height: 0.2 })], flat)
  assert.equal(view(new THREE.Vector3(0, 3, 0), new THREE.Vector3(1, 0, 0), 18), 18)
})

test('buildingsView: looks under a canopy', () => {
  const view = buildingsView([square(5, -5, 10, { kind: 'canopy' })], flat)
  assert.equal(view(from, new THREE.Vector3(1, 0, 0), 18), 18)
})

test('buildingsView: leaves out the landmarks the park draws itself', () => {
  const view = buildingsView([square(5, -5, 10, { kind: 'hero', hero: 'arena' as ParkBuilding['hero'] })], flat, ['arena' as NonNullable<ParkBuilding['hero']>])
  assert.equal(view(from, new THREE.Vector3(1, 0, 0), 18), 18)
})
