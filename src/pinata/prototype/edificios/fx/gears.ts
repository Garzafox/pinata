// PROTOTYPE — the rise's clockwork: a pair of paper gears lying on the map at the foot of every rising part (a big one
// and a small one meshing with it), all in one InstancedMesh. The shader reads the same schedule as the parts: a gear
// pops up out of the map just before its part starts, turns click by click with it, then sinks away when it's in place.
import * as THREE from 'three'
import type { Schedule } from './assemble'
import { ASSEMBLE_PARS } from './assemble'

const TEETH = 8

/** a flat card gear of radius 1 (teeth to the tip), 0.16 thick, lying in xz with its bottom at y = 0 (~150 triangles) */
function gearGeometry() {
  const s = new THREE.Shape()
  const w = (Math.PI * 2) / TEETH
  for (let k = 0; k < TEETH; k++) {
    const a = k * w
    const pts: [number, number][] = [[0.76, a], [0.78, a + w * 0.2], [1, a + w * 0.3], [1, a + w * 0.62], [0.78, a + w * 0.72]]
    pts.forEach(([r, t], j) => (k === 0 && j === 0 ? s.moveTo(r * Math.cos(t), r * Math.sin(t)) : s.lineTo(r * Math.cos(t), r * Math.sin(t))))
  }
  s.closePath()
  // the axle hole, a hexagon
  const hole = new THREE.Path()
  for (let k = 0; k <= 6; k++) {
    const a = (-k / 6) * Math.PI * 2
    k === 0 ? hole.moveTo(0.2 * Math.cos(a), 0.2 * Math.sin(a)) : hole.lineTo(0.2 * Math.cos(a), 0.2 * Math.sin(a))
  }
  s.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2)
  g.deleteAttribute('uv')
  return g
}

const BRASS = ['#d6ad5c', '#c4913f', '#e3c27a', '#b98038']

/** a gear's radius for a part's footprint (m) */
const gearR = (foot: number) => THREE.MathUtils.clamp(foot * 0.45, 2, 9)

/**
 * Which parts get gears: those standing on the ground (a walkway up on a stove has none lying under the stove), not
 * the tiny ones (a stone, a post), and not one whose gears would lie on another's that turns at the same time (a
 * planter's steps, a pit's kerbs): the bigger part keeps them.
 */
function gearedParts(s: Schedule) {
  const foot = (i: number) => {
    const b = s.bounds[i]!
    return Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2
  }
  const cand = s.bounds.map((_, i) => i).filter((i) => s.bounds[i]!.used && s.bounds[i]!.min.y < 3 && foot(i) >= 1.2)
  cand.sort((a, b) => foot(b) - foot(a))
  const kept: { i: number; x: number; z: number; r: number }[] = []
  for (const i of cand) {
    const b = s.bounds[i]!
    const x = (b.min.x + b.max.x) / 2
    const z = (b.min.z + b.max.z) / 2
    const r = gearR(foot(i))
    const crowded = kept.some((k) => Math.hypot(k.x - x, k.z - z) < (k.r + r) * 0.75 && Math.abs(s.rise.start[k.i]! - s.rise.start[i]!) < 1.2)
    if (!crowded) kept.push({ i, x, z, r })
  }
  return kept.map((k) => k.i).sort((a, b) => a - b)
}

/** two gears per geared part (./gearedParts): at its foot (the centre of its bounds on the ground), sized to its footprint */
export function gearMesh(s: Schedule, u: { uFxT: { value: number }; uFxMode: { value: number } }) {
  const parts = gearedParts(s)
  const count = parts.length * 2
  const geo = gearGeometry()
  const iPart = new Float32Array(count)
  const iSpin = new Float32Array(count)
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFxSched = { value: s.texture }
    shader.uniforms.uFxT = u.uFxT
    shader.uniforms.uFxMode = u.uFxMode
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ASSEMBLE_PARS}\nattribute float iPart;\nattribute float iSpin;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 g1 = fxTexel(1, int(iPart + 0.5));
          float e = fxRatchet(clamp((uFxT - g1.x) / g1.y, 0.0, 1.0), g1.w);
          float a = e * iSpin * 6.2831853;
          float c = cos(a), s = sin(a);
          transformed.xz = mat2(c, -s, s, c) * transformed.xz;
          float up = smoothstep(g1.x - 0.7, g1.x - 0.1, uFxT);
          float gone = smoothstep(g1.x + g1.y + 0.1, g1.x + g1.y + 0.9, uFxT);
          transformed *= max(0.001, 1.0 - gone);
          transformed.y += (up - 1.0) * 0.8;
        }`,
      )
  }
  mat.customProgramCacheKey = () => 'edificios-fx-gears'
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const col = new THREE.Color()
  parts.forEach((i, k) => {
    const b = s.bounds[i]!
    const cx = (b.min.x + b.max.x) / 2
    const cz = (b.min.z + b.max.z) / 2
    const foot = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2
    const r = gearR(foot)
    const turns = (0.6 + 0.6 * ((i * 0.618) % 1)) * (i % 2 ? 1 : -1)
    const y = 0.06 + (k % 7) * 0.035
    const a = i * 2.39996
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a)
    m.compose(new THREE.Vector3(cx, y, cz), q, new THREE.Vector3(r, r, r))
    mesh.setMatrixAt(2 * k, m)
    const r2 = r * 0.55
    const d = (r + r2) * 0.9
    m.compose(new THREE.Vector3(cx + Math.cos(a) * d, y + 0.02, cz + Math.sin(a) * d), q, new THREE.Vector3(r2, r2, r2))
    mesh.setMatrixAt(2 * k + 1, m)
    iPart[2 * k] = iPart[2 * k + 1] = i
    iSpin[2 * k] = turns
    iSpin[2 * k + 1] = -turns / 0.55
    mesh.setColorAt(2 * k, col.set(BRASS[i % BRASS.length]!))
    mesh.setColorAt(2 * k + 1, col.set(BRASS[(i + 2) % BRASS.length]!))
  })
  geo.setAttribute('iPart', new THREE.InstancedBufferAttribute(iPart, 1))
  geo.setAttribute('iSpin', new THREE.InstancedBufferAttribute(iSpin, 1))
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.visible = false
  mesh.userData.perf = 'fx'
  return mesh
}
