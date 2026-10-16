import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { stepTo } from './step.ts'

const DEG = Math.PI / 180
/** a unit direction at an elevation and azimuth, in degrees */
const dir = (el: number, az = 30) => new THREE.Vector3(Math.cos(el * DEG) * Math.cos(az * DEG), Math.sin(el * DEG), Math.cos(el * DEG) * Math.sin(az * DEG))
/** the same sun, turned this many degrees in elevation */
const turned = (el: number, by: number) => dir(el + by)

test('high up the light waits for 0.15°: 0.1° holds, 0.2° steps', () => {
  const applied = dir(50)
  const held = applied.clone()
  assert.equal(stepTo(applied, turned(50, 0.1), false), false)
  assert.deepEqual(applied, held)
  const want = turned(50, 0.2)
  assert.equal(stepTo(applied, want, false), true)
  assert.deepEqual(applied, want)
})

test('between 12° and 20° the step is 0.05°: 0.06° steps, 0.04° holds', () => {
  const applied = dir(15)
  assert.equal(stepTo(applied, turned(15, 0.04), false), false)
  assert.equal(stepTo(applied, turned(15, 0.06), false), true)
})

test('below 12° the light follows every change', () => {
  const applied = dir(10)
  const want = turned(10, 0.001)
  assert.equal(stepTo(applied, want, false), true)
  assert.deepEqual(applied, want)
  const same = applied.clone()
  assert.equal(stepTo(applied, same, false), true)
})

test('force always steps, even for the same direction', () => {
  const applied = dir(50)
  const want = applied.clone()
  assert.equal(stepTo(applied, want, true), true)
  assert.deepEqual(applied, want)
  assert.equal(stepTo(applied, want, false), false)
})

test('the moon replacing the sun steps, whatever the heights', () => {
  const applied = dir(30, 10)
  const moon = dir(35, 200)
  assert.equal(stepTo(applied, moon, false), true)
  assert.deepEqual(applied, moon)
  // and back: the sun low in the east, the moon high in the west
  const low = dir(8, 100)
  assert.equal(stepTo(applied, low, false), true)
  assert.deepEqual(applied, low)
})
