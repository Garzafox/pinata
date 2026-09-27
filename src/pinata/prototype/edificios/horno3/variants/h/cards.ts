// PROTOTYPE — variant H's card builder: everything in the layered-cut-paper Horno 3 is a flat card of some thickness.
// A card is a 2D outline (with holes cut out of it) laid in a plane and given a thickness: its two faces carry the
// sheet's colour, its cut edge a slightly paler, duller colour (the card's core showing where the knife went through).
// Horizontal contour sheets, vertical pipe profiles, truss cards, railings and stairs all come through here, into one
// vertex-coloured geometry per part. Winding is fixed per triangle against the wanted normal, so any frame works.
import * as THREE from 'three'

export type V3 = [number, number, number]
export type P2 = [number, number]

/** a plane to lay a card in: a 2D point (s, t) sits at o + s·u + t·v; the card's thickness runs along n */
export interface Frame {
  o: V3
  u: V3
  v: V3
  n: V3
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** a frame on the segment a→b: u along it, v the given `up` made square to it, n = u × v */
export function frameAlong(a: V3, b: V3, up: V3): Frame {
  const u = norm(sub(b, a))
  const v = norm(sub(up, mul(u, dot(up, u))))
  return { o: a, u, v, n: cross(u, v) }
}

/** the horizontal frame at height y: (s, t) = (x, z), thickness up */
export const flatAt = (y: number): Frame => ({ o: [0, y, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] })

const area2 = (p: P2[]) => {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]!
    a += p[i]![0] * q[1] - q[0] * p[i]![1]
  }
  return a / 2
}

/** sRGB hex → linear colour */
export const hex = (h: string) => new THREE.Color(h)
/** blend in sRGB between stops (t 0…1 through the list) */
export function ramp(stops: string[], t: number): THREE.Color {
  const cs = stops.map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16) / 255))
  const x = Math.max(0, Math.min(1, t)) * (cs.length - 1)
  const i = Math.min(cs.length - 2, Math.floor(x))
  const f = x - i
  const a = cs[i]!
  const b = cs[i + 1]!
  return new THREE.Color().setRGB(a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f, a[2]! + (b[2]! - a[2]!) * f, THREE.SRGBColorSpace)
}
/** a sheet cut from a slightly different paper: a touch of hue, saturation and value */
export const paperOf = (c: THREE.Color, rand: () => number, k = 1) =>
  c.clone().offsetHSL((rand() - 0.5) * 0.02 * k, (rand() - 0.5) * 0.08 * k, (rand() - 0.5) * 0.035 * k)
const CORE = new THREE.Color('#d9c7ae')
/** the colour of a card's cut edge: a little of the pale core shows through, a touch darker for the edge's angle */
export const edgeOf = (c: THREE.Color, core = 0.16) => c.clone().lerp(CORE, core).multiplyScalar(0.9)

export interface CardOpts {
  /** the cut edge's colour (default: edgeOf(face)) */
  edge?: THREE.Color
  /** the back face's colour (default: face × 0.8) */
  back?: THREE.Color
  /** draw the faces (false: only the cut edge, e.g. a spacer hidden between sheets) */
  faces?: boolean
}

/** Collects cards into one vertex-coloured geometry. */
export class Cards {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  idx: number[] = []

  vert(p: V3, n: V3, c: THREE.Color) {
    this.pos.push(p[0], p[1], p[2])
    this.nor.push(n[0], n[1], n[2])
    this.col.push(c.r, c.g, c.b)
    return this.pos.length / 3 - 1
  }

  /** a triangle facing n (flipped if its winding says otherwise) */
  tri(a: number, b: number, c: number, n: V3) {
    const P = this.pos
    const ab: V3 = [P[b * 3]! - P[a * 3]!, P[b * 3 + 1]! - P[a * 3 + 1]!, P[b * 3 + 2]! - P[a * 3 + 2]!]
    const ac: V3 = [P[c * 3]! - P[a * 3]!, P[c * 3 + 1]! - P[a * 3 + 1]!, P[c * 3 + 2]! - P[a * 3 + 2]!]
    if (dot(cross(ab, ac), n) >= 0) this.idx.push(a, b, c)
    else this.idx.push(a, c, b)
  }

  /** a flat quad a b c d (in order round it) facing n, with its own vertices */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: THREE.Color, col2: THREE.Color = col) {
    const i = this.vert(a, n, col)
    const j = this.vert(b, n, col)
    const k = this.vert(c, n, col2)
    const l = this.vert(d, n, col2)
    this.tri(i, j, k, n)
    this.tri(i, k, l, n)
  }

  /**
   * A cut card: `outline` (and `holes`) in the frame's plane, thick from z0 to z1 along n. The front face (at z1) faces
   * +n, the back (at z0) −n, and the cut edge runs round the outline and every hole.
   */
  card(outline: P2[], holes: P2[][], f: Frame, z0: number, z1: number, face: THREE.Color, opts: CardOpts = {}) {
    const ol = area2(outline) < 0 ? [...outline].reverse() : outline
    const hs = holes.filter((h) => h.length >= 3 && Math.abs(area2(h)) > 1e-6).map((h) => (area2(h) > 0 ? [...h].reverse() : h))
    const at = (p: P2, z: number): V3 => [
      f.o[0] + p[0] * f.u[0] + p[1] * f.v[0] + z * f.n[0],
      f.o[1] + p[0] * f.u[1] + p[1] * f.v[1] + z * f.n[1],
      f.o[2] + p[0] * f.u[2] + p[1] * f.v[2] + z * f.n[2],
    ]
    if (opts.faces !== false) {
      const tris = THREE.ShapeUtils.triangulateShape(
        ol.map((p) => new THREE.Vector2(p[0], p[1])),
        hs.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1]))),
      )
      const all = [...ol, ...hs.flat()]
      const back = opts.back ?? face.clone().multiplyScalar(0.8)
      const nb = mul(f.n, -1)
      const f0 = this.pos.length / 3
      for (const p of all) this.vert(at(p, z1), f.n, face)
      const b0 = this.pos.length / 3
      for (const p of all) this.vert(at(p, z0), nb, back)
      for (const [a, b, c] of tris) {
        this.tri(f0 + a!, f0 + b!, f0 + c!, f.n)
        this.tri(b0 + a!, b0 + b!, b0 + c!, nb)
      }
    }
    const edge = opts.edge ?? edgeOf(face)
    for (const loop of [ol, ...hs]) this.edgeLoop(loop, at, z0, z1, f, edge)
  }

  private edgeLoop(loop: P2[], at: (p: P2, z: number) => V3, z0: number, z1: number, f: Frame, edge: THREE.Color) {
    const N = loop.length
    const lo = edge.clone().multiplyScalar(0.86)
    for (let i = 0; i < N; i++) {
      const p = loop[i]!
      const q = loop[(i + 1) % N]!
      // outward from the solid: right of the edge for a CCW outline, into the hole for a CW hole
      const ds = q[0] - p[0]
      const dt = q[1] - p[1]
      const n = norm(add(mul(f.u, dt), mul(f.v, -ds)))
      this.quad(at(p, z1), at(q, z1), at(q, z0), at(p, z0), n, edge, lo)
    }
  }

  /** a flat bar of card from a to b: w wide along `side` (made square to the bar), t thick */
  strip(a: V3, b: V3, side: V3, w: number, t: number, c: THREE.Color) {
    const f = frameAlong(a, b, side)
    const L = len(sub(b, a))
    this.card([[0, -w / 2], [L, -w / 2], [L, w / 2], [0, w / 2]], [], f, -t / 2, t / 2, c, { back: c.clone().multiplyScalar(0.85) })
  }

  /** a ribbon: two rails (left, right) of points on the front face, pushed back by `thick` along n; flat faces, cut edges, caps */
  ribbon(left: V3[], right: V3[], n: V3, thick: number, face: THREE.Color[], edge: THREE.Color[]) {
    const N = left.length
    const back = mul(n, -thick)
    const nb = mul(n, -1)
    const L0 = this.pos.length / 3
    for (let i = 0; i < N; i++) {
      this.vert(left[i]!, n, face[i]!)
      this.vert(right[i]!, n, face[i]!)
    }
    const B0 = this.pos.length / 3
    for (let i = 0; i < N; i++) {
      const k = face[i]!.clone().multiplyScalar(0.8)
      this.vert(add(left[i]!, back), nb, k)
      this.vert(add(right[i]!, back), nb, k)
    }
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2
      const b = a + 2
      this.tri(L0 + a, L0 + b, L0 + b + 1, n)
      this.tri(L0 + a, L0 + b + 1, L0 + a + 1, n)
      this.tri(B0 + a, B0 + b, B0 + b + 1, nb)
      this.tri(B0 + a, B0 + b + 1, B0 + a + 1, nb)
    }
    // the two long cut edges (smooth along the run) and the end caps
    for (const [rail, sgn] of [[left, 1], [right, -1]] as const) {
      const S = this.pos.length / 3
      for (let i = 0; i < N; i++) {
        const p = rail[Math.max(0, i - 1)]!
        const q = rail[Math.min(N - 1, i + 1)]!
        const across = sub(rail[i]!, (sgn === 1 ? right : left)[i]!)
        let out = norm(cross(n, sub(q, p)))
        if (dot(out, across) < 0) out = mul(out, -1)
        this.vert(rail[i]!, out, edge[i]!)
        this.vert(add(rail[i]!, back), out, edge[i]!.clone().multiplyScalar(0.86))
      }
      for (let i = 0; i < N - 1; i++) {
        const a = S + i * 2
        const nn: V3 = [this.nor[a * 3]!, this.nor[a * 3 + 1]!, this.nor[a * 3 + 2]!]
        this.tri(a, a + 2, a + 3, nn)
        this.tri(a, a + 3, a + 1, nn)
      }
    }
    for (const [i, j] of [[0, 1], [N - 1, N - 2]] as [number, number][]) {
      const out = norm(sub(left[i]!, left[j]!))
      this.quad(left[i]!, right[i]!, add(right[i]!, back), add(left[i]!, back), out, edge[i]!)
    }
  }

  get triangles() {
    return this.idx.length / 3
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

/** Matte card with vertex colours and a paper grain at building scale (a soft mottle and a finer tooth, in metres). */
export function cardMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGrain;
float gHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float gNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // the grain fades out with distance, so it never sparkles far away
  float fade = clamp(1.0 - length(vViewPosition) / 260.0, 0.0, 1.0);
  float g = 0.6 * gNoise(vGrain * 0.9) + 0.4 * gNoise(vGrain * 4.3);
  diffuseColor.rgb *= 1.0 + fade * (g - 0.5) * 0.16;
}`,
      )
  }
  m.customProgramCacheKey = () => 'edificios-horno3-h-card'
  return m
}
