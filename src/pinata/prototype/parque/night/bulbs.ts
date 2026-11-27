// PROTOTYPE — string lights in a tree's crown (the Santa Lucía arrival's trees, photos #8 and #9 in
// docs/reference/places/fundidora/images/night): bulbs scattered over the crown's outer surface (not the tile-mosaic
// wood), area-weighted, seeded, drawn as one Points layer of screen-sized sprites (depth-tested, so the crepe and the
// impostors hide the ones behind them), each switching on with the cascade (its `on`). The two looks kept from the round
// on /prototype/arboles?time=22&lights=C|B: C, the warm glowing crowns, is the pick and the park's default; B stays as
// the multicolour lanterns (?bulbs=B in the park).
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms.ts'
import { isTiled } from '../treePaper.ts'
import { CASCADE } from './noche.ts'

export type BulbKey = 'C' | 'B'
/** the look the park (and the stage) use unless asked for another */
export const DEFAULT_BULBS: BulbKey = 'C'
export interface BulbLook {
  name: string
  blurb: string
  /** bulbs a square metre of the crown's outer surface */
  perM2: number
  /** a bulb's size (m) */
  size: number
  colors: number[]
  sprite: 'bulb' | 'lantern'
  /** the crown's own warm glow (the light map's A channel strength) */
  glow: number
}

export const BULB_LOOKS: Record<BulbKey, BulbLook> = {
  C: { name: 'Copa encendida', blurb: 'fewer, bigger bulbs, and the crepe glowing warm from inside', perM2: 2.5, size: 0.28, colors: [0xffd29a], sprite: 'bulb', glow: 0.25 },
  B: { name: 'Farolitos', blurb: 'fewer, larger folded paper lanterns in the piñata palette', perM2: 0.6, size: 0.22, colors: [0xff5fa2, 0xffc23d, 0x3ec7c2, 0xff7a3d, 0x9b6bff], sprite: 'lantern', glow: 0.25 },
}

const MAX_PER_TREE = 1200
/** a sampled bulb is pushed this far (m) outward from the crown's centre, so it sits just outside the hanging strands */
const PUSH = 0.25
/** a triangle counts as the crown's outside when its middle is this far out (0–1 of the crown's half-size) */
const OUTER = 0.65

export interface Bulbs {
  positions: Float32Array
  colors: Float32Array
  count: number
}

const lcg = (seed: number) => {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

export function sampleBulbs(meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[], look: BulbLook, seed: number): Bulbs {
  const tris: number[] = []
  const box = new THREE.Box3()
  for (const m of meshes) {
    if (isTiled(m.material)) continue
    const g = m.geometry
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const n = idx ? idx.count : pos.count
    for (let k = 0; k < n; k++) {
      const v = idx ? idx.getX(k) : k
      tris.push(pos.getX(v), pos.getY(v), pos.getZ(v))
    }
    g.computeBoundingBox()
    box.union(g.boundingBox!)
  }
  const c = box.getCenter(new THREE.Vector3())
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(1e-3, 1e-3, 1e-3))
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const d = new THREE.Vector3()
  const T = tris.length / 9
  const cum = new Float64Array(T)
  let total = 0
  for (let t = 0; t < T; t++) {
    a.fromArray(tris, t * 9)
    b.fromArray(tris, t * 9 + 3)
    d.fromArray(tris, t * 9 + 6)
    const mid = a.clone().add(b).add(d).divideScalar(3).sub(c).divide(half)
    const area = b.clone().sub(a).cross(d.clone().sub(a)).length() / 2
    if (mid.length() >= OUTER) total += area
    cum[t] = total
  }
  const count = Math.min(MAX_PER_TREE, Math.round(total * look.perM2))
  const rand = lcg(seed)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const col = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const r = rand() * total
    let lo = 0
    let hi = T - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (cum[m]! < r) lo = m + 1
      else hi = m
    }
    a.fromArray(tris, lo * 9)
    b.fromArray(tris, lo * 9 + 3)
    d.fromArray(tris, lo * 9 + 6)
    const s = Math.sqrt(rand())
    const u = rand()
    const p = a.multiplyScalar(1 - s).add(b.multiplyScalar(s * (1 - u))).add(d.multiplyScalar(s * u))
    p.add(d.copy(p).sub(c).normalize().multiplyScalar(PUSH))
    p.toArray(positions, i * 3)
    col.set(look.colors[Math.floor(rand() * look.colors.length)]!).toArray(colors, i * 3)
  }
  return { positions, colors, count }
}

export function mergeBulbs(parts: readonly Bulbs[]): Bulbs {
  const count = parts.reduce((n, p) => n + p.count, 0)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  let at = 0
  for (const p of parts) {
    positions.set(p.positions.subarray(0, p.count * 3), at * 3)
    colors.set(p.colors.subarray(0, p.count * 3), at * 3)
    at += p.count
  }
  return { positions, colors, count }
}

const VERTEX = /* glsl */ `
uniform float uSize;
uniform float uScale;
uniform float uNight;
attribute float aOn;
varying vec3 vBulb;
varying float vLit;
varying float vFar;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vLit = smoothstep(aOn, aOn + 0.04, uNight);
  vBulb = color;
  float dist = -mvPosition.z;
  #ifdef LANTERN
    float floorPx = 2.0;
    vFar = 1.0;
  #else
    // far off a bulb shrinks toward 1.5 px and dims, so a cluster seen from the sky glows instead of saturating
    float floorPx = mix(4.0, 1.5, smoothstep(60.0, 300.0, dist));
    vFar = mix(1.0, 0.35, smoothstep(80.0, 400.0, dist));
  #endif
  gl_PointSize = clamp(uSize * uScale / dist, floorPx, 48.0) * step(0.001, vLit);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const FRAGMENT = /* glsl */ `
varying vec3 vBulb;
varying float vLit;
varying float vFar;
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float alpha = 1.0;
  #ifdef LANTERN
    // a folded paper lantern: a barrel, its pleats, dark caps top and bottom
    if (abs(q.x) > 0.62 - 0.18 * q.y * q.y || abs(q.y) > 0.82) discard;
    float pleat = 0.75 + 0.25 * smoothstep(0.0, 0.25, abs(fract(q.x * 2.5) - 0.5));
    vec3 c = mix(vBulb * pleat * 1.6, vec3(0.06), step(0.7, abs(q.y)));
  #else
    // a bright core and a soft halo falling off to the sprite's edge
    float r = length(q);
    float core = 1.0 - smoothstep(0.0, 0.4, r);
    float halo = exp(-4.0 * r * r);
    alpha = clamp(core + 0.6 * halo, 0.0, 1.0);
    if (r > 1.0 || alpha < 0.04) discard;
    // the core clips toward gold, the halo keeps the bulb's own colour
    vec3 c = vBulb * mix(1.0, 1.5, core) * mix(vec3(1.0), vec3(1.0, 0.82, 0.5), core) * vFar;
  #endif
  gl_FragColor = vec4(c * vLit, alpha);
  #include <colorspace_fragment>
  #ifdef LANTERN
    #include <fog_fragment>
  #else
    // the bulbs add light, so fog takes light away (1 - fog) instead of mixing toward the fog colour
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      gl_FragColor.rgb *= 1.0 - fogFactor;
    #endif
  #endif
}
`

/** the bulbs as one Points layer; `on` a bulb (its light's cascade point); uScale is kept by useBulbScale */
export function bulbPoints(b: Bulbs, look: BulbLook, on: Float32Array): THREE.Points {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(b.positions.subarray(0, b.count * 3), 3))
  g.setAttribute('color', new THREE.BufferAttribute(b.colors.subarray(0, b.count * 3), 3))
  g.setAttribute('aOn', new THREE.BufferAttribute(on, 1))
  g.computeBoundingSphere()
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: look.size }, uScale: { value: 800 } }]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    vertexColors: true,
    fog: true,
    defines: look.sprite === 'lantern' ? { LANTERN: '' } : {},
    // the bulbs add their light (core and soft halo; depth-tested, no depth write); the lanterns are solid
    transparent: look.sprite !== 'lantern',
    depthWrite: look.sprite === 'lantern',
    blending: look.sprite === 'lantern' ? THREE.NormalBlending : THREE.AdditiveBlending,
  })
  // the sky's own (merge clones, so after it)
  m.uniforms.uNight = CIELO.uniforms.uNight
  const p = new THREE.Points(g, m)
  p.raycast = () => {}
  p.userData.perf = 'night'
  return p
}

/** layers that have been drawn once (kept outside gateByDay's closure: a component's useMemo may run its factory twice,
 *  and the second call's onAfterRender must set what the first call's update reads) */
const DRAWN = new WeakSet<THREE.Object3D>()

/** a layer of lights that all switch on at CASCADE.start or later (size 0 before: nothing to see) stops being drawn by
 *  day. Only once it has been drawn, though: compileAsync skips what isn't visible, and a layer first drawn at dusk
 *  would compile its program in the middle of the cascade. Returns the per-frame update (run it in a useFrame). */
export function gateByDay(layer: THREE.Object3D): () => void {
  layer.onAfterRender = () => {
    DRAWN.add(layer)
  }
  return () => {
    layer.visible = !DRAWN.has(layer) || CIELO.uniforms.uNight.value >= CASCADE.start - 0.01
  }
}
