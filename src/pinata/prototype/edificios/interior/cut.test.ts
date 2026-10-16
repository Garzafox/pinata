import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { MAX_CUTS, addCuts, interiorCuts } from './cut.ts'
import type { InteriorBox } from './types.ts'

const box = (k: number, yaw = 0): InteriorBox => ({ at: [k, 0.12, -k], size: [2 + k, 3, 4], yaw }) as InteriorBox
const boxes = (n: number) => Array.from({ length: n }, (_, k) => box(k, k * 0.1))

/** a material with the cuts added, its shader as three would hand it to onBeforeCompile (the hook only needs a main) */
function patched(cuts: ReturnType<typeof interiorCuts>) {
  const m = new THREE.MeshBasicMaterial()
  addCuts(m, cuts)
  const shader = { vertexShader: 'void main() {\n}', fragmentShader: 'void main() {\n}', uniforms: {} as Record<string, { value: unknown }> }
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer)
  return { key: m.customProgramCacheKey(), shader }
}

test('two buildings with different counts share one program: the same key tail and the same shader text', () => {
  const a = patched(interiorCuts(boxes(2), boxes(4)))
  const b = patched(interiorCuts(boxes(7), boxes(20)))
  assert.ok(a.key.endsWith('|cut'))
  assert.equal(a.key, b.key)
  assert.equal(a.shader.vertexShader, b.shader.vertexShader)
  assert.equal(a.shader.fragmentShader, b.shader.fragmentShader)
  assert.ok(a.shader.fragmentShader.includes(`uCutA[${MAX_CUTS}]`))
  // (what differs is in the uniforms)
  assert.equal(a.shader.uniforms.uCutDoors!.value, 2)
  assert.equal(a.shader.uniforms.uCutN!.value, 6)
  assert.equal(b.shader.uniforms.uCutDoors!.value, 7)
  assert.equal(b.shader.uniforms.uCutN!.value, 27)
})

test('the arrays are padded to MAX_CUTS; count and doors are the real ones', () => {
  const c = interiorCuts(boxes(2), boxes(4))
  assert.equal(c.a.length, MAX_CUTS)
  assert.equal(c.b.length, MAX_CUTS)
  assert.equal(c.count, 6)
  assert.equal(c.doors, 2)
  assert.deepEqual(c.a[6]!.toArray(), [0, 0, 0, 0])
  assert.deepEqual(c.b[MAX_CUTS - 1]!.toArray(), [0, 0, 0, 0])
  // (doors first, then the rooms)
  assert.equal(c.a[1]!.x, 1)
  assert.equal(c.a[2]!.x, 0)
})

test('more than MAX_CUTS boxes warns and keeps the first ones, the doors among them', () => {
  const warn = console.warn
  const said: string[] = []
  console.warn = (m: string) => void said.push(m)
  let c
  try {
    c = interiorCuts(boxes(3), boxes(MAX_CUTS + 5))
  } finally {
    console.warn = warn
  }
  assert.equal(said.length, 1)
  assert.match(said[0]!, new RegExp(`3 doors and ${MAX_CUTS + 5} rooms`))
  assert.equal(c.count, MAX_CUTS)
  assert.equal(c.doors, 3)
  assert.equal(c.a.length, MAX_CUTS)
  // (no warning at the limit)
  console.warn = () => assert.fail('warned at MAX_CUTS')
  try {
    assert.equal(interiorCuts(boxes(2), boxes(MAX_CUTS - 2)).count, MAX_CUTS)
  } finally {
    console.warn = warn
  }
})

test('the yaw is precomputed: cos in a.w, sin in b.w', () => {
  const c = interiorCuts([box(1, 0.7)], [box(2, -1.9)])
  assert.ok(Math.abs(c.a[0]!.w - Math.cos(0.7)) < 1e-12)
  assert.ok(Math.abs(c.b[0]!.w - Math.sin(0.7)) < 1e-12)
  assert.ok(Math.abs(c.a[1]!.w - Math.cos(-1.9)) < 1e-12)
  assert.ok(Math.abs(c.b[1]!.w - Math.sin(-1.9)) < 1e-12)
  assert.deepEqual([c.b[0]!.x, c.b[0]!.y, c.b[0]!.z], [3, 3, 4])
})

test('no boxes: the material stays as it was', () => {
  const m = new THREE.MeshBasicMaterial()
  const key = m.customProgramCacheKey()
  const hook = m.onBeforeCompile
  addCuts(m, interiorCuts([], []))
  assert.equal(m.customProgramCacheKey(), key)
  assert.equal(m.onBeforeCompile, hook)
})
