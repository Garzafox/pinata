import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { catchAll, nocheFragment, withNoche } from './night/material.ts'

const src = 'uniform float uNight;\nvoid main() {\n#include <lights_fragment_end>\n}'

test('nocheFragment: adds the light after three lights, declaring only what is missing', () => {
  const f = nocheFragment(src, false)!
  assert.equal(f.match(/uniform float uNight;/g)!.length, 1)
  assert.equal(f.match(/uniform float uLook;/g)!.length, 1)
  assert.ok(f.lastIndexOf('nocheLight(') > f.indexOf('#include <lights_fragment_end>'))
  assert.ok(!f.includes('#define NOCHE_RIM'))
  assert.ok(nocheFragment(src, true)!.includes('#define NOCHE_RIM'))
})

test("nocheFragment: fits three's own standard shader", () => {
  assert.ok(nocheFragment(THREE.ShaderLib.standard.fragmentShader, true))
})

test('nocheFragment: a shader without the anchor is left alone (null)', () => {
  assert.equal(nocheFragment('void main() { gl_FragColor = vec4(1.0); }', false), null)
})

test('withNoche: once only, never on a skipped material, and two different materials keep different programs', () => {
  const a = new THREE.MeshStandardMaterial()
  a.onBeforeCompile = (s) => void (s.fragmentShader += '// a')
  const b = new THREE.MeshStandardMaterial()
  b.onBeforeCompile = (s) => void (s.fragmentShader += '// b')
  withNoche(a)
  const once = a.onBeforeCompile
  withNoche(a)
  assert.equal(a.onBeforeCompile, once)
  withNoche(b)
  assert.notEqual(a.customProgramCacheKey(), b.customProgramCacheKey())
  const s = new THREE.MeshStandardMaterial()
  s.userData.nocheSkip = true
  const before = s.onBeforeCompile
  withNoche(s)
  assert.equal(s.onBeforeCompile, before)
})

test('withNoche: a shader that lost its anchor compiles as it was', () => {
  const m = withNoche(new THREE.MeshStandardMaterial())
  const shader = { fragmentShader: 'void main() {}', vertexShader: 'void main() {}', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  assert.equal(shader.fragmentShader, 'void main() {}')
})

test('catchAll: patches nested meshes and material arrays, the rim only under trees, and finds the key light', () => {
  const scene = new THREE.Scene()
  const trees = new THREE.Group()
  trees.userData.perf = 'trees'
  const leaf = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
  trees.add(new THREE.Group().add(leaf))
  const two = new THREE.Mesh(new THREE.BufferGeometry(), [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial()])
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  scene.add(trees, two, sun)
  const found = { light: null as THREE.DirectionalLight | null }
  catchAll(scene, false, found)
  const [std, basic] = two.material as THREE.Material[]
  assert.ok((leaf.material as THREE.Material).userData.noche && (leaf.material as THREE.Material).userData.nocheRim)
  assert.ok(std!.userData.noche && !std!.userData.nocheRim)
  assert.ok(!basic!.userData.noche)
  assert.equal(found.light, sun)
})
