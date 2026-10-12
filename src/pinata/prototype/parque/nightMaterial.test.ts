import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms.ts'
import { NOCHE, catchAll, clearNoche, nocheFragment, withNoche } from './night/material.ts'

const src = 'uniform float uNight;\nvoid main() {\n#include <lights_fragment_end>\n}'

test("nocheFragment: adds the light after three lights, under the patch's own uniform names", () => {
  const f = nocheFragment(src, false)!
  assert.equal(f.match(/uniform float uNocheNight;/g)!.length, 1)
  assert.equal(f.match(/uniform float uNocheLook;/g)!.length, 1)
  assert.equal(f.match(/uniform float uNight;/g)!.length, 1)
  assert.ok(f.lastIndexOf('nocheLight(') > f.indexOf('#include <lights_fragment_end>'))
  assert.ok(!f.includes('#define NOCHE_RIM'))
  assert.ok(nocheFragment(src, true)!.includes('#define NOCHE_RIM'))
})

test('nocheFragment: a shader with its own uLook of another type keeps exactly that one declaration', () => {
  const f = nocheFragment('uniform vec3 uLook;\nvoid main() {\n#include <lights_fragment_end>\n}', true)!
  assert.equal(f.match(/uniform\s+\w+\s+uLook\b/g)!.length, 1)
  assert.ok(f.includes('uniform vec3 uLook;'))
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

test("withNoche: binds its own uniform names and leaves the material's own uLook alone", () => {
  const m = withNoche(new THREE.MeshStandardMaterial())
  const shader = {
    fragmentShader: 'void main() {\n#include <lights_fragment_end>\n}',
    vertexShader: 'void main() {}',
    uniforms: { uLook: { value: 'mine' } },
  } as unknown as THREE.WebGLProgramParametersWithUniforms
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  assert.equal(shader.uniforms.uLook!.value, 'mine')
  assert.equal(shader.uniforms.uNocheLook!.value, CIELO.uniforms.uLook.value)
  assert.equal(shader.uniforms.uNocheLook, CIELO.uniforms.uLook)
  assert.equal(shader.uniforms.uNocheNight, CIELO.uniforms.uNight)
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

test('NOCHE: the real pool starts empty (weight 0), so nothing is handed over before ./LightPool.tsx says so', () => {
  // a pool slot of weight > 0 and radius 0 makes the GLSL nochePool 0/0 = NaN, and max(NaN, 0) wipes the whole night light
  const empty = () => NOCHE.uniforms.uNochePool.value.every((p) => p.x === 0 && p.y === 0 && p.z === 0 && p.w === 0)
  assert.ok(empty(), JSON.stringify(NOCHE.uniforms.uNochePool.value.map((p) => p.toArray())))
  NOCHE.uniforms.uNochePool.value[0]!.set(1, 2, 9, 1)
  clearNoche()
  assert.ok(empty())
})

test('nocheFragment: a pool slot of radius 0 is skipped (0/0 in nochePool would be a NaN that blanks the painted light)', () => {
  assert.ok(nocheFragment(src, false)!.includes('p.w > 0.0 && p.z > 0.0'))
})

test('nocheFragment: the string glow is its own term, gated up in the crowns, with the albedo mixed toward grey', () => {
  const f = nocheFragment(src, false)!
  assert.ok(f.includes('vec3 nocheString('))
  assert.ok(f.includes('smoothstep(1.5, 4.0'))
  assert.ok(f.includes('nocheString(nocheW)'))
  assert.ok(f.includes('vec3(0.299, 0.587, 0.114)'))
})

test("nocheFragment: fits three's own Lambert and Phong shaders (the real pool lights them too)", () => {
  assert.ok(nocheFragment(THREE.ShaderLib.lambert.fragmentShader, false))
  assert.ok(nocheFragment(THREE.ShaderLib.phong.fragmentShader, false))
})

test('catchAll: patches Lambert and Phong materials, not Basic ones', () => {
  const lam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial())
  const pho = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhongMaterial())
  const bas = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
  const scene = new THREE.Scene().add(lam, pho, bas)
  catchAll(scene, false, { light: null })
  assert.ok((lam.material as THREE.Material).userData.noche)
  assert.ok((pho.material as THREE.Material).userData.noche)
  assert.ok(!(bas.material as THREE.Material).userData.noche)
})

test("nocheFragment: the light's total is clamped at 0 where it's added to three's, not inside nocheLight", () => {
  const f = nocheFragment(src, false)!
  assert.ok(f.includes('reflectedLight.directDiffuse = max(reflectedLight.directDiffuse + diffuseColor.rgb * nocheLight(nocheW, nocheN), vec3(0.0));'))
  assert.ok(!f.includes('return max(light'))
})
