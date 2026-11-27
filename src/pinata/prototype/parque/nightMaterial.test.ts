import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms.ts'
// the unpatched chunk: its own module, which gatePointLights never touches (it patches THREE.ShaderChunk's copy)
// @ts-expect-error three ships no types for its src/ chunks
import original from 'three/src/renderers/shaders/ShaderChunk/lights_fragment_begin.glsl.js'
import { CASCADE } from './night/noche.ts'
import { NOCHE, catchAll, catchNoche, clearNoche, gatePointLights, nocheCatcher, nocheFragment, withNoche } from './night/material.ts'

const src = 'uniform float uNight;\nvoid main() {\n#include <lights_fragment_end>\n}'

test("nocheFragment: adds the light after three lights, under the patch's own uniform names", () => {
  const f = nocheFragment(src, false)!
  assert.equal(f.match(/uniform float uNocheNight;/g)!.length, 1)
  assert.equal(f.match(/uniform float uNocheLook;/g)!.length, 1)
  assert.equal(f.match(/uniform float uNight;/g)!.length, 1)
  assert.ok(f.lastIndexOf('noche(nocheW') > f.indexOf('#include <lights_fragment_end>'))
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

test('catchAll: puts the night patch back on a material whose chain a later re-patch rebuilt without it', () => {
  const m = new THREE.MeshStandardMaterial()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m)
  const found = { light: null }
  catchAll(mesh, false, found)
  assert.match(m.customProgramCacheKey(), /-noche/)
  // edificios/fx/patch.ts re-patching for another rig: the chain rebuilt from the onBeforeCompile it saw first
  const first = () => {}
  m.onBeforeCompile = first
  m.customProgramCacheKey = () => 'fx-5-9'
  m.needsUpdate = true
  assert.equal(m.userData.noche, true)
  catchAll(mesh, false, found)
  assert.match(m.customProgramCacheKey(), /^fx-5-9-noche$/)
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  assert.ok(shader.fragmentShader.length > THREE.ShaderLib.standard.fragmentShader.length, 'the night light is in the shader again')
})

test('catchAll: a wrapper put on after the night patch keeps it, and it is not put on twice', () => {
  const m = new THREE.MeshStandardMaterial()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m)
  const found = { light: null }
  catchAll(mesh, false, found)
  const inner = m.customProgramCacheKey.bind(m)
  const patched = m.onBeforeCompile
  m.customProgramCacheKey = () => `${inner()}|fx-4-8`
  m.needsUpdate = true
  catchAll(mesh, false, found)
  catchAll(mesh, false, found)
  assert.equal(m.customProgramCacheKey().split('-noche').length - 1, 1)
  assert.equal(m.onBeforeCompile, patched)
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

test('nocheFragment: nothing is lit below the cascade start (so the shader returns there), and a lamp is tested for reach before nochePool', () => {
  const f = nocheFragment(src, false)!
  assert.ok(f.includes(`uNocheNight <= ${CASCADE.start.toFixed(4)} ||`))
  assert.ok(f.includes('d < p.z) white -= p.w * nochePool(d,'))
  // one fetch of each texture for both terms
  assert.equal(f.match(/texture2D\(uNocheMap/g)!.length, 1)
  assert.equal(f.match(/textureLod\(uNocheHeight/g)!.length, 1)
  assert.equal(f.match(/\bnoche\(nocheW/g)!.length, 1)
})

test('nocheFragment: the string glow is its own term, gated up in the crowns, with the albedo mixed toward grey', () => {
  const f = nocheFragment(src, false)!
  assert.ok(f.includes('out vec3 str'))
  assert.ok(f.includes('smoothstep(1.5, 4.0'))
  assert.ok(f.includes('* nocheGlow;'))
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

test("nocheFragment: the light's total is clamped at 0 where it's added to three's, not inside noche", () => {
  const f = nocheFragment(src, false)!
  assert.ok(f.includes('reflectedLight.directDiffuse = max(reflectedLight.directDiffuse + diffuseColor.rgb * nocheLit, vec3(0.0));'))
  assert.ok(!f.includes('return max(light'))
})

const render = (scene: THREE.Scene) =>
  scene.onBeforeRender({} as THREE.WebGLRenderer, scene, new THREE.PerspectiveCamera(), new THREE.BufferGeometry(), new THREE.Material(), null as never)
const lit = () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())

test('catchNoche: does nothing in a scene without a catcher', () => {
  const scene = new THREE.Scene()
  const m = lit()
  scene.add(m)
  catchNoche(m, scene)
  assert.ok(!(m.material as THREE.Material).userData.noche)
})

test('nocheCatcher: patches what is added after it, before the render, and points the moon at the key light', () => {
  const scene = new THREE.Scene()
  const release = nocheCatcher(scene)
  const m = lit()
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  sun.position.set(0, 3, 4)
  scene.add(m, sun, sun.target)
  render(scene)
  assert.ok((m.material as THREE.Material).userData.noche)
  assert.ok((m.material as THREE.Material).customProgramCacheKey().endsWith('-noche'))
  assert.ok(NOCHE.uniforms.uNocheMoon.value.distanceTo(new THREE.Vector3(0, 0.6, 0.8)) < 1e-6)
  release()
})

test('catchNoche: the rim only under a perf: trees group', () => {
  const scene = new THREE.Scene()
  const release = nocheCatcher(scene)
  const trees = new THREE.Group()
  trees.userData.perf = 'trees'
  const a = lit()
  trees.add(a)
  const b = lit()
  scene.add(trees, b)
  catchNoche(trees, scene)
  catchNoche(b, scene)
  assert.ok((a.material as THREE.Material).customProgramCacheKey().endsWith('-noche-rim'))
  assert.ok((b.material as THREE.Material).customProgramCacheKey().endsWith('-noche'))
  release()
})

test('nocheCatcher: after the release nothing is patched, an earlier onBeforeRender still runs, and a second use works again', () => {
  const scene = new THREE.Scene()
  let called = 0
  scene.onBeforeRender = () => void called++
  const release = nocheCatcher(scene)
  render(scene)
  assert.equal(called, 1)
  release()
  const m = lit()
  scene.add(m)
  render(scene)
  assert.equal(called, 2)
  assert.ok(!(m.material as THREE.Material).userData.noche)
  catchNoche(m, scene)
  assert.ok(!(m.material as THREE.Material).userData.noche)
  const again = nocheCatcher(scene)
  render(scene)
  assert.equal(called, 3)
  assert.ok((m.material as THREE.Material).userData.noche)
  again()
})

const POINTS = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'
const SPOTS = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'
const DIRS = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'
const GATE = 'if ( directLight.visible ) RE_Direct('
// three's build strips the source chunk's comments and blank lines: compare what is left
const squash = (glsl: string) => glsl.replace(/\/\*[^]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\s+/g, '')

test('gatePointLights: RE_Direct is gated once, in the point block, and the blocks from the spot lights on are three\'s own', () => {
  const c = THREE.ShaderChunk.lights_fragment_begin
  assert.equal(c.split(GATE).length, 2)
  const gate = c.indexOf(GATE)
  assert.ok(gate > c.indexOf(POINTS) && gate < c.indexOf(SPOTS))
  assert.ok(gate < c.indexOf(DIRS))
  // keyLight (../groundMaterial.ts) and keyLoop (../sunShade.ts) rewrite the directional block: it must be three's own (compared without comments and whitespace, which three's build strips)
  assert.equal(squash(c.slice(c.indexOf(SPOTS))), squash(original.slice(original.indexOf(SPOTS))))
  assert.equal(squash(c.replace(GATE, 'RE_Direct(')), squash(original))
})

test('gatePointLights: a second call leaves the chunk as it is', () => {
  const before = THREE.ShaderChunk.lights_fragment_begin
  gatePointLights()
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, before)
})
