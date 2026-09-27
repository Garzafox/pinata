// PROTOTYPE — the landmark's assembly: from its parts (./plan FxSource) and its tagged geometry (./tag), a per-part
// schedule packed into a small float DataTexture (one row per part, indexed by aPart), and the vertex effect that plays
// it from one time uniform:
//   rise   the "landmark discovered" intro: each part springs up out of the paper map, ratcheting and twisting into
//          place like clockwork, in order (the ground, the buildings, the frame, the decks, the vessels, the pipes, then
//          the sign and flags), each by height and then outward
//   popup  a pop-up book: every part lies folded flat on the page, hinged at its outer foot, and swings up in one quick
//          wave from the middle outward
// The part's bounds, pivot and hinge come from its own vertices, so any building works and nothing is Horno-3-specific.
import * as THREE from 'three'
import { FX_PART } from './tag'
import { type FxSource, GLASS, LIGHT, type LightSpec, defaultLight, stageOf } from './plan'

/** texels per part row: see `pack` */
export const FX_TEXELS = 5

export interface PartBounds {
  min: THREE.Vector3
  max: THREE.Vector3
  /** has any vertex */
  used: boolean
}

export interface Schedule {
  n: number
  texture: THREE.DataTexture
  bounds: PartBounds[]
  /** the site: centre (x, z), radius (xz), top */
  center: THREE.Vector2
  radius: number
  top: number
  rise: { start: Float32Array; dur: Float32Array; steps: Float32Array; end: number; total: number }
  popup: { start: Float32Array; dur: Float32Array; end: number; total: number }
  lights: LightSpec[]
}

const hash = (i: number, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** each part's bounds, from every tagged vertex of every mesh */
export function partBounds(geometries: THREE.BufferGeometry[], n: number): PartBounds[] {
  const out: PartBounds[] = Array.from({ length: n }, () => ({ min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), used: false }))
  for (const g of geometries) {
    const tag = g.attributes[FX_PART] as THREE.BufferAttribute | undefined
    if (!tag) continue
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const p = Math.round(tag.getX(i))
      const b = out[p]
      if (!b) continue
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      if (x < b.min.x) b.min.x = x
      if (y < b.min.y) b.min.y = y
      if (z < b.min.z) b.min.z = z
      if (x > b.max.x) b.max.x = x
      if (y > b.max.y) b.max.y = y
      if (z > b.max.z) b.max.z = z
      b.used = true
    }
  }
  return out
}

/** how long the rise and the pop-up take, seconds (the map fades and the gears sink after `end`) */
const RISE_TAIL = 1.8
const POP_TAIL = 1.1

export function schedule(geometries: THREE.BufferGeometry[], source: FxSource): Schedule {
  const n = source.parts.length
  const bounds = partBounds(geometries, n)
  // the site
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity)
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
  for (const b of bounds) if (b.used) {
    lo.min(b.min)
    hi.max(b.max)
  }
  if (!Number.isFinite(lo.x)) lo.set(-1, 0, -1), hi.set(1, 1, 1)
  const center = new THREE.Vector2((lo.x + hi.x) / 2, (lo.z + hi.z) / 2)
  const radius = Math.max(1, Math.hypot(hi.x - lo.x, hi.z - lo.z) / 2)
  const top = Math.max(1, hi.y)
  const pc = (b: PartBounds) => new THREE.Vector2((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)

  // ── the rise: stage by kind, then by height, then outward ──
  const rise = { start: new Float32Array(n), dur: new Float32Array(n), steps: new Float32Array(n), end: 0, total: 0 }
  const stages: number[][] = []
  source.parts.forEach((p, i) => {
    const b = bounds[i]!
    if (!b.used) return
    const s = stageOf(p.kind, b.min.y, b.max.y)
    ;(stages[s] ??= []).push(i)
  })
  let cursor = 0.5
  for (const list of stages) {
    if (!list?.length) continue
    list.sort((a, b) => bounds[a]!.min.y - bounds[b]!.min.y || pc(bounds[a]!).distanceTo(center) - pc(bounds[b]!).distanceTo(center))
    const W = THREE.MathUtils.clamp(0.28 * Math.sqrt(list.length), 0.4, 2.2)
    list.forEach((i, k) => {
      const b = bounds[i]!
      rise.start[i] = cursor + (list.length > 1 ? (W * k) / (list.length - 1) : 0) + 0.08 * hash(i, 1)
      rise.dur[i] = 1.0 + 1.4 * THREE.MathUtils.clamp(b.max.y / 60, 0, 1)
      rise.steps[i] = THREE.MathUtils.clamp(Math.round(3 + b.max.y / 10), 3, 9)
      rise.end = Math.max(rise.end, rise.start[i] + rise.dur[i])
    })
    cursor += W * 0.75 + 0.75
  }
  rise.total = rise.end + RISE_TAIL

  // ── the pop-up: one wave outward from the middle ──
  const popup = { start: new Float32Array(n), dur: new Float32Array(n), end: 0, total: 0 }
  bounds.forEach((b, i) => {
    if (!b.used) return
    // the page itself (paving, lawns) is already down; the rest pops outward, the upper tiers after their supports
    if (b.max.y < 1.2) {
      popup.start[i] = -1
      popup.dur[i] = 0.01
      return
    }
    const d = pc(b).distanceTo(center) / radius
    popup.start[i] = 0.35 + 1.5 * d + 0.6 * THREE.MathUtils.clamp(b.min.y / top, 0, 1) + 0.12 * hash(i, 2)
    popup.dur[i] = 0.75 + 0.15 * hash(i, 3)
    popup.end = Math.max(popup.end, popup.start[i] + popup.dur[i])
  })
  popup.total = popup.end + POP_TAIL

  // ── the night: each part's light and when it switches on as uNight rises (the cascade) ──
  const lights = source.parts.map((p, i) => source.light?.(p, i) ?? defaultLight(p))
  const tOn = (i: number, l: LightSpec) => {
    const b = bounds[i]!
    const up = b.used ? THREE.MathUtils.clamp(b.min.y / top, 0, 1) : 0
    switch (l.light) {
      case LIGHT.GROUND:
        return 0.26 + 0.05 * hash(i, 4)
      case LIGHT.WINDOWS:
        return 0.3 + 0.12 * hash(i, 4)
      case LIGHT.UPLIGHT:
        return 0.42 + 0.3 * up + 0.03 * hash(i, 4)
      case LIGHT.BRIDGE:
        return 0.5 + 0.22 * up
      case LIGHT.HOT:
        return 0.6 + 0.08 * hash(i, 4)
      case LIGHT.COOL:
        return 0.64 + 0.06 * hash(i, 4)
      case LIGHT.SIGN:
        return 0.8 + 0.05 * hash(i, 4)
      default:
        return 0.32 + 0.12 * hash(i, 4)
    }
  }

  // ── pack ──
  // T0 centre x, min y, centre z, max y · T1 rise start, duration, twist, ratchet steps
  // T2 pop start, duration, hinge dir x, z · T3 hinge offset, light, strength, switch-on
  // T4 glass tint, glass strength, half size x, z
  const data = new Float32Array(Math.max(1, n) * FX_TEXELS * 4)
  bounds.forEach((b, i) => {
    const o = i * FX_TEXELS * 4
    if (!b.used) {
      data[o + 4 + 1] = 1
      data[o + 8 + 1] = 1
      return
    }
    const c = pc(b)
    const hx = (b.max.x - b.min.x) / 2
    const hz = (b.max.z - b.min.z) / 2
    const h = b.max.y - b.min.y
    const foot = Math.hypot(hx, hz)
    const flat = b.max.y < 1.2
    const twist = flat ? 0 : (hash(i, 5) > 0.5 ? 1 : -1) * (0.5 + 0.5 * hash(i, 6)) * Math.PI * THREE.MathUtils.clamp(h / (foot * 1.2 + 0.1), 0.25, 1)
    const dir = c.clone().sub(center)
    if (dir.length() < 2) dir.set(source.front?.[0] ?? 0, source.front?.[1] ?? 1)
    dir.normalize()
    const hinge = Math.abs(dir.x) * hx + Math.abs(dir.y) * hz
    const l = lights[i]!
    data.set([c.x, b.min.y, c.y, b.max.y], o)
    data.set([rise.start[i]!, rise.dur[i]!, twist, rise.steps[i]!], o + 4)
    data.set([popup.start[i]!, popup.dur[i]!, dir.x, dir.y], o + 8)
    data.set([hinge, l.light, l.strength ?? 1, tOn(i, l)], o + 12)
    data.set([l.glass ?? GLASS.WARM, l.glassStrength ?? 1, hx, hz], o + 16)
  })
  const texture = new THREE.DataTexture(data, FX_TEXELS, Math.max(1, n), THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  return { n, texture, bounds, center, radius, top, rise, popup, lights }
}

// ── the vertex effect ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The pose of a part at the intro's time: p' = M (p − O) + O + T, normals by N. Mode 0 (or a part < 0) is the rest
 * pose. Needs `uFxSched`, `uFxT`, `uFxMode` (./patch fxUniforms).
 */
export const ASSEMBLE_PARS = /* glsl */ `
uniform sampler2D uFxSched;
uniform float uFxT;
uniform float uFxMode;
vec4 fxTexel(int k, int i) { return texelFetch(uFxSched, ivec2(k, i), 0); }
float fxBack(float x) { float c = 1.70158; x -= 1.0; return 1.0 + (c + 1.0) * x * x * x + c * x * x; }
// a clockwork ease: n clicks, each a quick overshooting jump then a hold
float fxRatchet(float l, float n) {
  if (l >= 1.0) return 1.0;
  float k = l * n;
  return (floor(k) + fxBack(clamp(fract(k) * 1.9, 0.0, 1.0))) / n;
}
void fxPose(float part, out mat3 M, out mat3 N, out vec3 O, out vec3 T) {
  M = mat3(1.0); N = mat3(1.0); O = vec3(0.0); T = vec3(0.0);
  if (uFxMode < 0.5 || part < -0.5) return;
  int i = int(part + 0.5);
  vec4 t0 = fxTexel(0, i);
  if (uFxMode < 1.5) {
    // rise: up out of the map, twisting round its own axis, in clicks
    vec4 t1 = fxTexel(1, i);
    float e = fxRatchet(clamp((uFxT - t1.x) / t1.y, 0.0, 1.0), t1.w);
    float a = t1.z * (1.0 - e);
    float c = cos(a), s = sin(a);
    M = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    N = M;
    O = vec3(t0.x, 0.0, t0.z);
    T = vec3(0.0, -(t0.w + 0.5) * (1.0 - clamp(e, 0.0, 1.0)), 0.0);
  } else {
    // pop-up: folded flat outward over a hinge at its outer foot, swinging up (squashed flat while it's down); a part
    // up in the air folds out of its own foot, and only appears as it starts (a flap of the tier below)
    vec4 t2 = fxTexel(2, i);
    vec4 t3 = fxTexel(3, i);
    float l = clamp((uFxT - t2.x) / t2.y, 0.0, 1.0);
    float up = t0.y > 2.0 ? t0.y : 0.0;
    float grow = t0.y > 2.0 ? smoothstep(t2.x - 0.05, t2.x + 0.2, uFxT) : 1.0;
    float e = l >= 1.0 ? 1.0 : fxBack(l);
    float phi = (1.0 - e) * 1.5707963;
    vec3 d = vec3(t2.z, 0.0, t2.w);
    vec3 A = vec3(d.z, 0.0, -d.x);
    float c = cos(phi), s = sin(phi);
    mat3 K = mat3(0.0, A.z, -A.y, -A.z, 0.0, A.x, A.y, -A.x, 0.0);
    mat3 R = mat3(c) + s * K + (1.0 - c) * outerProduct(A, A);
    float k = mix(0.05, 1.0, clamp(e, 0.0, 1.0));
    mat3 S = mat3(1.0) + (k - 1.0) * outerProduct(d, d);
    M = R * S * max(grow, 0.001);
    N = R;
    O = vec3(t0.x + d.x * t3.x, up, t0.z + d.z * t3.x);
  }
}
`

/** after <beginnormal_vertex>: turns objectNormal with the part */
export const ASSEMBLE_NORMAL = /* glsl */ `
{ mat3 fxM; mat3 fxN; vec3 fxO; vec3 fxT; fxPose(aPart, fxM, fxN, fxO, fxT); objectNormal = fxN * objectNormal; }
`

/** before <project_vertex>: moves `transformed` with the part */
export const ASSEMBLE_POSITION = /* glsl */ `
{ mat3 fxM; mat3 fxN; vec3 fxO; vec3 fxT; fxPose(aPart, fxM, fxN, fxO, fxT); transformed = fxM * (transformed - fxO) + fxO + fxT; }
`
