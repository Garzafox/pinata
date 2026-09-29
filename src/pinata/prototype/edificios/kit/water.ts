// PROTOTYPE — the building kit's water, for pools, fountains and weirs: papercraft water in the photos' deep teal-green
// (Nave Lewis: domo-tubes-fountain.webp, fountain-pillars-disc.webp), style-independent.
//   - A pool's surface (`pool`) is its outline cut into cells of ~2.5 m (on a grid squared to the pool, through its own
//     corners, so a rectangular pool is whole cells), each vertex knowing how far it is from the rim: the water is
//     darker at the rims and lighter in the middle.
//   - Wavy cut-paper bands drift across it slowly (CIELO's uClock, in the shader: nothing to update), each band a flat
//     step of tone with a crisp edge, and a finer ripple up close that fades to nothing before it would shimmer.
//   - It mirrors the painted sky (./foil.ts PAINTED_SKY) faintly, more at a glance, with a little sheen on the ripples.
//   - A weir (`weir`) spills: a sheet over the crest and down its face (6 cm off the stone everywhere), white at the lip
//     and streaked as it falls, into a scalloped white foam lip on the water below (6 cm over it).
//   - At night it goes dark: the sky's reflection dims with uNight, and the landmark effects' glow on it (the pools are
//     role 'glass', which the default night plan lights like a window) is cut to a soft shimmer on the bands, the fx
//     lights reflected, not a glowing slab. (Night plans: leave the pools' parts on LIGHT.NONE; their glass tint, if any,
//     only tints that shimmer.)
// Keep a pool's surface 6 cm under its rims (the blueprints do) and never in the plane of anything else.
//
//   const water = new Water()
//   water.tag(index, part.role).pool(deck.outline, deck.y, { yaw })          // a deck's outline (world x, z), its top
//   water.tag(i, 'glass').weir({ from, to, crest, thick, upper, lower, toward })
//   meshes.push({ geometry: water.build(), material: waterMaterial() })
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { FX_PART, FX_ROLE } from '../fx/tag'
import { PAINTED_SKY } from './foil'
import { ROLES, type Role, type V2, type V3 } from './parts'

/** what the water attribute's y says: the surface, a falling sheet, foam */
export const WATER_KIND = { surface: 0, sheet: 1, foam: 2 } as const

export interface WeirSpec {
  /** the crest's centre line, end to end (world x, z): where the water spills */
  from: V2
  to: V2
  /** the crest's top (m) and the wall's thickness across it */
  crest: number
  thick: number
  /** the water's height on the upper side and on the lower */
  upper: number
  lower: number
  /** the side it falls to (a horizontal direction, x, z; default the left of from → to) */
  toward?: V2
}

type Tri = [V2, V2, V2]

const area2 = (p: V2[]) => {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!
    const b = p[(i + 1) % p.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/** a convex polygon clipped by a convex (counter-clockwise) one (Sutherland–Hodgman) */
function clip(subject: V2[], by: V2[]): V2[] {
  let out = subject
  for (let i = 0; i < by.length && out.length; i++) {
    const a = by[i]!
    const b = by[(i + 1) % by.length]!
    const side = (p: V2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    const inp = out
    out = []
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k]!
      const q = inp[(k + 1) % inp.length]!
      const sp = side(p)
      const sq = side(q)
      if (sp >= 0) out.push(p)
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq)
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
  }
  return out
}

/** the grid lines through [lo, hi]: the polygon's own coordinates, each gap split into steps of at most `cell` */
function lines(coords: number[], cell: number) {
  const c = [...new Set(coords.map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b)
  const out: number[] = [c[0]!]
  for (let i = 1; i < c.length; i++) {
    const n = Math.max(1, Math.ceil((c[i]! - c[i - 1]!) / cell - 1e-6))
    for (let k = 1; k <= n; k++) out.push(c[i - 1]! + ((c[i]! - c[i - 1]!) * k) / n)
  }
  return out
}

/** distance from p to the polygon's edges */
function rimDistance(p: V2, poly: V2[]) {
  let d = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    const ex = b[0] - a[0]
    const ez = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez || 1)))
    d = Math.min(d, Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t))
  }
  return d
}

export class Water {
  private pos: number[] = []
  private nrm: number[] = []
  private wat: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  private part = -1
  private roleIx = 0
  /** vertices laid before any `tag` (should stay 0) */
  untagged = 0

  /** the part (its index in PARTS) and role the next pieces belong to */
  tag(part: number, role: Role) {
    this.part = part
    return this.role(role)
  }

  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  get triangles() {
    return this.pos.length / 9
  }

  private vert(p: V3, n: V3, w: [number, number, number, number]) {
    if (this.part < 0) this.untagged++
    this.pos.push(p[0], p[1], p[2])
    this.nrm.push(n[0], n[1], n[2])
    this.wat.push(...w)
    this.parts.push(this.part)
    this.roles.push(this.roleIx)
  }

  /** a triangle facing `n` (rewound if it doesn't), each corner with its water values */
  private tri(p: [V3, V3, V3], n: V3, w: [number, number, number, number][]) {
    const [a, b, c] = p
    const f = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]
    const order = f[0]! * n[0] + f[1]! * n[1] + f[2]! * n[2] < 0 ? [0, 2, 1] : [0, 1, 2]
    for (const i of order) this.vert(p[i]!, n, w[i]!)
  }

  /**
   * A pool's surface: its outline (world x, z; any simple polygon, either winding) at height y, cut into cells of at most
   * `cell` metres on a grid turned by `yaw` (the pool's own frame: its sides then fall on grid lines).
   */
  pool(outline: V2[], y: number, { yaw = 0, cell = 2.5 }: { yaw?: number; cell?: number } = {}) {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const into = ([x, z]: V2): V2 => [c * x + s * z, -s * x + c * z]
    const out = ([a, b]: V2): V2 => [c * a - s * b, s * a + c * b]
    let poly = outline.map(into)
    if (area2(poly) < 0) poly = [...poly].reverse()
    const tris: Tri[] = THREE.ShapeUtils.triangulateShape(poly.map(([a, b]) => new THREE.Vector2(a, b)), []).map((f) => {
      const t = [poly[f[0]!]!, poly[f[1]!]!, poly[f[2]!]!] as Tri
      return area2(t) < 0 ? ([t[0], t[2], t[1]] as Tri) : t
    })
    const box = tris.map((t) => [Math.min(t[0][0], t[1][0], t[2][0]), Math.max(t[0][0], t[1][0], t[2][0]), Math.min(t[0][1], t[1][1], t[2][1]), Math.max(t[0][1], t[1][1], t[2][1])] as const)
    const xs = lines(poly.map((p) => p[0]), cell)
    const zs = lines(poly.map((p) => p[1]), cell)
    const up: V3 = [0, 1, 0]
    const emit = (piece: V2[]) => {
      const w = piece.map((q) => [rimDistance(q, poly), WATER_KIND.surface, 0, 0] as [number, number, number, number])
      const P = piece.map((q) => {
        const [x, z] = out(q)
        return [x, y, z] as V3
      })
      for (let i = 1; i < P.length - 1; i++) this.tri([P[0]!, P[i]!, P[i + 1]!], up, [w[0]!, w[i]!, w[i + 1]!])
    }
    for (let i = 1; i < xs.length; i++) {
      for (let j = 1; j < zs.length; j++) {
        const [a0, a1, b0, b1] = [xs[i - 1]!, xs[i]!, zs[j - 1]!, zs[j]!]
        const sq: V2[] = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]
        const full = (a1 - a0) * (b1 - b0)
        const pieces: V2[][] = []
        let got = 0
        tris.forEach((t, k) => {
          const bb = box[k]!
          if (bb[0] >= a1 || bb[1] <= a0 || bb[2] >= b1 || bb[3] <= b0) return
          const pc = clip(sq, t)
          const ar = pc.length >= 3 ? area2(pc) : 0
          if (ar > 1e-7) {
            pieces.push(pc)
            got += ar
          }
        })
        if (got < 1e-7) continue
        if (Math.abs(got - full) < 1e-6 * Math.max(1, full)) emit(sq)
        else for (const pc of pieces) emit(pc)
      }
    }
    return this
  }

  /**
   * A weir spilling: the water's sheet from the upper water up over the crest (6 cm clear of the stone), down its face
   * (6–10 cm off it) into the lower water, and a scalloped foam lip on the lower water at its foot, 6 cm over it.
   */
  weir({ from, to, crest, thick, upper, lower, toward }: WeirSpec) {
    const ex = to[0] - from[0]
    const ez = to[1] - from[1]
    const L = Math.hypot(ex, ez)
    if (L < 1e-3) return this
    const e: V2 = [ex / L, ez / L]
    let t: V2 = toward ? [...toward] : [-e[1], e[0]]
    const tl = Math.hypot(t[0], t[1]) || 1
    t = [t[0] / tl, t[1] / tl]
    const h = thick / 2
    // the sheet's section: [offset toward the fall from the crest's centre line, height, how far down it is (m)]
    const sec: [number, number][] = [
      [-h - 0.06, upper],
      [-h - 0.02, crest + 0.06],
      [h + 0.02, crest + 0.06],
      [h + 0.07, crest - 0.04],
      [h + 0.1, lower - 0.01],
    ]
    const down: number[] = [0]
    for (let k = 1; k < sec.length; k++) down.push(down[k - 1]! + Math.hypot(sec[k]![0] - sec[k - 1]![0], sec[k]![1] - sec[k - 1]![1]))
    const at = (s: number, off: number, y: number): V3 => [from[0] + e[0] * s + t[0] * off, y, from[1] + e[1] * s + t[1] * off]
    const steps = Math.max(1, Math.ceil(L / 1.5))
    for (let k = 1; k < sec.length; k++) {
      const [o0, y0] = sec[k - 1]!
      const [o1, y1] = sec[k]!
      // its normal: up and out of the section's run
      const dn = [o1 - o0, y1 - y0]
      const nl = Math.hypot(dn[0]!, dn[1]!) || 1
      const n: V3 = [(t[0] * -dn[1]!) / nl, dn[0]! / nl, (t[1] * -dn[1]!) / nl]
      for (let i = 0; i < steps; i++) {
        const [s0, s1] = [(L * i) / steps, (L * (i + 1)) / steps]
        const w = (s: number, d: number): [number, number, number, number] => [0, WATER_KIND.sheet, s, d]
        const [A, B, C, D] = [at(s0, o0, y0), at(s1, o0, y0), at(s1, o1, y1), at(s0, o1, y1)]
        this.tri([A, B, C], n, [w(s0, down[k - 1]!), w(s1, down[k - 1]!), w(s1, down[k]!)])
        this.tri([A, C, D], n, [w(s0, down[k - 1]!), w(s1, down[k]!), w(s0, down[k]!)])
      }
    }
    // the foam lip: from 2 cm off the face out to a scalloped edge 0.35–0.65 m out, 6 cm over the lower water
    const fy = lower + 0.06
    const n = Math.max(2, Math.round(L / 0.45))
    const reach = (i: number) => h + 0.34 + 0.2 * Math.abs(Math.sin((i * Math.PI) / 2 + 0.4))
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [(L * i) / n, (L * (i + 1)) / n]
      const sm = (s0 + s1) / 2
      const w = (s: number, q: number): [number, number, number, number] => [0, WATER_KIND.foam, s, q]
      const inner = h + 0.02
      const [A, B] = [at(s0, inner, fy), at(s1, inner, fy)]
      const [C, D, M] = [at(s1, reach(i + 1), fy), at(s0, reach(i), fy), at(sm, reach(i + 0.5) + 0.1, fy)]
      this.tri([A, B, M], [0, 1, 0], [w(s0, 0), w(s1, 0), w(sm, 1)])
      this.tri([B, C, M], [0, 1, 0], [w(s1, 0), w(s1, 1), w(sm, 1)])
      this.tri([A, M, D], [0, 1, 0], [w(s0, 0), w(sm, 1), w(s0, 1)])
    }
    return this
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('water', new THREE.Float32BufferAttribute(this.wat, 4))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeBoundingSphere()
    return g
  }
}

export interface WaterColors {
  /** the middle of a pool, the water at its rims, the foam (sRGB) */
  shallow?: string
  deep?: string
  foam?: string
}

const lin = (hex: string) => new THREE.Color(hex)
const vec = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`

/** the paper water material every Water is drawn with */
export function waterMaterial({ shallow = '#467f6c', deep = '#18392f', foam = '#eef2ea' }: WaterColors = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide })
  m.onBeforeCompile = (shader) => {
    // (the sky's uniforms under the water's own names: the landmark effects declare uNight and uClock themselves)
    shader.uniforms.wNight = CIELO.uniforms.uNight
    shader.uniforms.wClock = CIELO.uniforms.uClock
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 water;\nvarying vec3 wObj;\nvarying vec4 wW;')
      // the rest pose, so the bands ride with the water through the landmark effects' intros
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nwObj = position; wW = water;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float wNight;
uniform float wClock;
varying vec3 wObj;
varying vec4 wW;
float wKind;
/** the bands' value (−1…1) and how much of the fine ripple survives here */
float wBand = 0.0;
float wKeep = 1.0;
float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** a crisp step at e across x, anti-aliased over its own pixel width */
float wStep(float e, float x) { float a = max(fwidth(x), 1e-4); return smoothstep(e - a, e + a, x); }
${PAINTED_SKY}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  wKind = floor(wW.y + 0.5);
  float t = wClock;
  float px = max(length(fwidth(wObj)), 1e-4);
  vec3 c;
  if (wKind < 0.5) {
    vec2 q = wObj.xz;
    // darker at the rims, lighter in the middle
    c = mix(${vec(lin(deep))}, ${vec(lin(shallow))}, smoothstep(0.0, 3.5, wW.x));
    // wavy cut-paper bands, 4.4 m apart, their lines wandering, drifting slowly across the pool
    float f = dot(q, vec2(0.92, 0.38)) + 1.5 * sin(dot(q, vec2(-0.38, 0.92)) * 0.31 + t * 0.07) + 0.55 * sin(dot(q, vec2(0.6, 0.8)) * 0.83 - t * 0.05) - t * 0.16;
    float ph = fract(f / 4.4);
    float aa = max(fwidth(f) / 4.4, 1e-4);
    float lite = smoothstep(0.0, aa, ph) * (1.0 - smoothstep(0.26 - aa, 0.26 + aa, ph));
    float dark = smoothstep(0.58 - aa, 0.58 + aa, ph) * (1.0 - smoothstep(0.66 - aa, 0.66 + aa, ph));
    // (once the bands are only a few pixels apart, their average)
    float keepB = 1.0 - smoothstep(0.06, 0.16, aa);
    lite = mix(0.26, lite, keepB);
    dark = mix(0.08, dark, keepB);
    wBand = lite;
    c *= 1.0 + 0.18 * lite - 0.12 * dark;
    // a fine ripple up close, gone before it would be under a few pixels
    wKeep = 1.0 - smoothstep(0.03, 0.09, px);
    float r = sin(q.x * 5.7 + 0.8 * sin(q.y * 1.9 + t * 0.6) + t * 0.9) * sin(q.y * 4.9 - t * 0.7);
    c *= 1.0 + 0.06 * wKeep * (wStep(0.55, r) - 0.6 * (1.0 - wStep(-0.6, r)));
  } else if (wKind < 1.5) {
    // the spilling sheet: white at the lip, then thin white streaks sliding down it (fading with distance)
    float lip = 1.0 - smoothstep(0.1, 0.32, wW.w);
    float lane = wH(vec2(floor(wW.z / 0.16), 3.1));
    float across = abs(fract(wW.z / 0.16) - 0.5);
    float ph = fract(wW.w * 0.9 - t * 1.1 + lane * 7.0);
    float streak = step(0.5, lane) * (1.0 - wStep(0.12, across)) * wStep(0.45, ph);
    float k = 1.0 - smoothstep(0.015, 0.05, px);
    c = mix(${vec(lin(shallow))} * 0.95, ${vec(lin(foam))}, max(lip * 0.9, 0.5 * streak * k + 0.1));
  } else {
    // the foam lip: white paper, a few soft grey patches churning
    float churn = sin(wW.z * 3.3 + t * 1.3) * sin(wW.z * 1.7 - t * 0.8 + wW.w * 2.0);
    c = ${vec(lin(foam))} * (1.0 - 0.07 * wStep(0.3, churn) * (1.0 - smoothstep(0.02, 0.06, px)));
    c = mix(c, ${vec(lin(shallow))} * 1.4, smoothstep(0.75, 1.0, wW.w) * 0.35);
  }
  diffuseColor.rgb *= c;
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (wKind > 1.5) roughnessFactor = 0.9;')
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 wE0 = totalEmissiveRadiance;
#include <emissivemap_fragment>
{
  // the landmark effects' glow (spliced in just above) cut to a soft shimmer on the light bands: the lights reflected,
  // never a glowing slab
  vec3 fx = totalEmissiveRadiance - wE0;
  float shimmer = wKind < 0.5 ? 0.002 + 0.009 * wBand : 0.01;
  totalEmissiveRadiance = wE0 + fx * shimmer;
  // the painted sky, faintly, more at a glance, dimming into the night
  vec3 wV = normalize(vViewPosition);
  vec3 wR = inverseTransformDirection(reflect(-wV, normal), viewMatrix);
  float fr = pow(1.0 - clamp(dot(wV, normal), 0.0, 1.0), 4.0);
  // (a sheen along the light bands)
  float refl = wKind < 0.5 ? (0.04 + 0.22 * fr) * (1.0 + 0.8 * wBand) : 0.04;
  totalEmissiveRadiance += paintedSky(wR) * refl * (1.0 - 0.92 * wNight) * ${vec(lin('#9fc3bb'))};
}`,
      )
  }
  m.customProgramCacheKey = () => 'edificios-kit-water'
  return m
}
