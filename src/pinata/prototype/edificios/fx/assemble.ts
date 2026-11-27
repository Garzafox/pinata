// PROTOTYPE — the landmark's assembly: from its parts (./plan FxSource) and its tagged geometry (./tag), a per-part
// schedule packed into a small float DataTexture (one row per part, indexed by aPart), and the vertex effect that plays
// it from one time uniform:
//   rise   the "landmark discovered" intro: each part springs up out of the paper map, ratcheting and twisting into
//          place like clockwork, in order (the ground, the buildings, the frame, the decks, the vessels, the pipes, then
//          the sign and flags), each by height and then outward
//   popup  a pop-up book: every part lies folded flat on the page (squashed to a card, face up, pointing away from the
//          reader), hinged along its back foot, and folds up crisply in one wave from front to back; a tall part stands
//          up folded to a third of its height and then pulls up to full height (so nothing sweeps a wide arc), and a
//          part up in the air unfolds from its own foot once the tier below it is up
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

/**
 * Each part's stage of the rise: its kind's (./plan stageOf), but a part up in the air never comes up before what
 * holds it: it waits for a vessel it sits on (one whose footprint takes in its middle: a stove's top walkway and its
 * posts, a stack's ring, the decks round the furnace), and otherwise for the earliest of the lower parts it touches.
 * Parts are taken from the ground up, so a support's stage is known before the parts on it.
 */
export function supportedStages(bounds: PartBounds[], source: FxSource): Int8Array {
  const n = bounds.length
  const out = new Int8Array(n).fill(-1)
  const order = bounds.map((_, i) => i).filter((i) => bounds[i]!.used)
  order.sort((a, b) => bounds[a]!.min.y - bounds[b]!.min.y)
  const m = 0.3
  const touch = (a: PartBounds, b: PartBounds) =>
    a.min.x <= b.max.x + m && b.min.x <= a.max.x + m && a.min.y <= b.max.y + m && b.min.y <= a.max.y + m && a.min.z <= b.max.z + m && b.min.z <= a.max.z + m
  for (const i of order) {
    const b = bounds[i]!
    const part = source.parts[i]!
    let st = stageOf(part.kind, b.min.y, b.max.y)
    if (b.min.y > 1.5 && st < 6) {
      const cx = (b.min.x + b.max.x) / 2
      const cz = (b.min.z + b.max.z) / 2
      let onVessel = -1
      let earliest = Infinity
      for (const j of order) {
        const c = bounds[j]!
        if (j === i || out[j]! < 0 || c.min.y >= b.min.y - 0.05 || !touch(b, c)) continue
        if (source.parts[j]!.kind === 'vessel' && cx >= c.min.x && cx <= c.max.x && cz >= c.min.z && cz <= c.max.z) onVessel = Math.max(onVessel, out[j]!)
        else earliest = Math.min(earliest, out[j]!)
      }
      if (onVessel >= 0) st = Math.max(st, onVessel)
      else if (earliest < Infinity) st = Math.max(st, earliest)
    }
    out[i] = st
  }
  return out
}

/** where each part meets the ground (or whatever it stands on): the mean (x, z) of its lowest vertices */
function feet(geometries: THREE.BufferGeometry[], bounds: PartBounds[]) {
  const sum = bounds.map(() => ({ x: 0, z: 0, k: 0 }))
  for (const g of geometries) {
    const tag = g.attributes[FX_PART] as THREE.BufferAttribute | undefined
    if (!tag) continue
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const b = bounds[Math.round(tag.getX(i))]
      if (!b) continue
      if (pos.getY(i) > b.min.y + Math.max(0.5, 0.12 * (b.max.y - b.min.y))) continue
      const f = sum[Math.round(tag.getX(i))]!
      f.x += pos.getX(i)
      f.z += pos.getZ(i)
      f.k += 1
    }
  }
  return sum.map((f) => (f.k ? new THREE.Vector2(f.x / f.k, f.z / f.k) : null))
}

/** how long the rise and the pop-up take, seconds (the map fades and the gears sink after `end`) */
const RISE_TAIL = 1.8
const POP_TAIL = 1.1
/** the pop-up: a part this tall (m) or more stands up folded and then pulls up (smoothly from the first) */
const POP_TALL = [10, 40] as const
/** the pop-up: a part whose foot is this high (m) unfolds from its own foot, after the tier below */
const POP_AIR = 2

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
  const riseStage = supportedStages(bounds, source)
  riseStage.forEach((s, i) => s >= 0 && (stages[s] ??= []).push(i))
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

  // ── the pop-up: one wave from the front to the back, the parts up in the air after the tier below them ──
  const popup = { start: new Float32Array(n), dur: new Float32Array(n), end: 0, total: 0 }
  const front = new THREE.Vector2(...(source.front ?? [0, 1])).normalize()
  // the page itself (paving, lawns) is already down; the rest pops, from the frontmost of them to the backmost
  const pops = (b: PartBounds) => b.used && b.max.y >= 1.2
  let near = -Infinity
  let farthest = Infinity
  for (const b of bounds) if (pops(b)) {
    const f = pc(b).dot(front)
    near = Math.max(near, f)
    farthest = Math.min(farthest, f)
  }
  const depth = Math.max(1, near - farthest)
  bounds.forEach((b, i) => {
    if (!b.used) return
    if (!pops(b)) {
      popup.start[i] = -1
      popup.dur[i] = 0.01
      return
    }
    // 0 at the front, 1 at the back
    const u = THREE.MathUtils.clamp((near - pc(b).dot(front)) / depth, 0, 1)
    const tall = THREE.MathUtils.smoothstep(b.max.y - b.min.y, POP_TALL[0], POP_TALL[1])
    const air = b.min.y > POP_AIR ? 0.75 + 0.45 * THREE.MathUtils.clamp(b.min.y / top, 0, 1) : 0
    popup.start[i] = 0.25 + 1.7 * u + air + 0.06 * hash(i, 2)
    popup.dur[i] = 0.55 + 0.4 * tall + 0.08 * hash(i, 3)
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
  const feetAt = feet(geometries, bounds)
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
    // the pop-up folds every part the same way: flat on the page behind its back foot, face up
    const dir = new THREE.Vector2(...(source.front ?? [0, 1])).normalize().negate()
    // the pop-up's hinge: the part's back foot edge, or its front one when it stands on its front (a leaning bridge
    // folds down about its real foot instead of sweeping through what's behind it)
    const reach = Math.abs(dir.x) * hx + Math.abs(dir.y) * hz
    const f = feetAt[i]
    const hinge = f && f.clone().sub(c).dot(dir) < -0.25 * reach ? -reach : reach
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
// a crisp fold: fast out, a slight (~2%) overshoot, settled
float fxSnap(float x) { float c = 0.55; x -= 1.0; return 1.0 + (c + 1.0) * x * x * x + c * x * x; }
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
    // pop-up: lying flat behind its back foot (squashed to a card), folding up about that hinge with a small snap; a
    // tall part stands up at a third of its height and then pulls up to full height; a part up in the air unfolds
    // from its own foot and only appears as it starts
    vec4 t2 = fxTexel(2, i);
    vec4 t3 = fxTexel(3, i);
    float l = clamp((uFxT - t2.x) / t2.y, 0.0, 1.0);
    float tall = smoothstep(10.0, 40.0, t0.w - t0.y);
    float up = t0.y > 2.0 ? t0.y : 0.0;
    float grow = t0.y > 2.0 ? smoothstep(t2.x - 0.04, t2.x + 0.12, uFxT) : 1.0;
    float lh = clamp(l / mix(1.0, 0.5, tall), 0.0, 1.0);
    float e = lh >= 1.0 ? 1.0 : fxSnap(lh);
    float lift = l >= 1.0 ? 1.0 : mix(1.0, mix(0.34, 1.0, fxSnap(clamp((l - 0.42) / 0.58, 0.0, 1.0))), tall);
    float phi = (1.0 - e) * 1.5707963;
    vec3 d = vec3(t2.z, 0.0, t2.w);
    vec3 A = vec3(d.z, 0.0, -d.x);
    float c = cos(phi), s = sin(phi);
    mat3 K = mat3(0.0, A.z, -A.y, -A.z, 0.0, A.x, A.y, -A.x, 0.0);
    mat3 R = mat3(c) + s * K + (1.0 - c) * outerProduct(A, A);
    float k = mix(0.05, 1.0, clamp(e, 0.0, 1.0));
    mat3 S = mat3(1.0) + (k - 1.0) * outerProduct(d, d);
    S[1][1] = lift;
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
