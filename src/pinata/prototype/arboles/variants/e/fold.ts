// PROTOTYPE — variant E's folding kit: paper folded into pleats, fans, card tubes, flaps, lilies and stars. Every facet
// is flat (its own normal), so pleats read two-tone, light and shadow. Each vertex also carries `fold`, its distance to
// the creases of its facet (x, w: mountain folds; y: the valley fold; z: the paper's cut edge), so the shader can draw
// a crisp white hairline where coloured paper cracks over a mountain fold or shows its white core at a cut edge, and a
// dark line down each valley. The distances are exact per facet (a distance to a line is linear across a flat facet),
// so the lines keep an even width however long and thin the facet.
import * as THREE from 'three'
import { RELIEF, type TileLook, tileMaterial } from '../../../paper/tileMaterial'

export type V3 = [number, number, number]
export type Kind = 'ridge' | 'valley' | 'hem'
export interface Line {
  a: V3
  b: V3
  kind: Kind
}

// ── vectors ────────────────────────────────────────────────────────────────────────────────────────────────────────
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** a combination of vectors: Σ k·v */
export const comb = (...terms: [V3, number][]): V3 => {
  const o: V3 = [0, 0, 0]
  for (const [v, k] of terms) {
    o[0] += v[0] * k
    o[1] += v[1] * k
    o[2] += v[2] * k
  }
  return o
}
/** any unit vector perpendicular to n */
export const perp = (n: V3): V3 => norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]))

const BIG = 50
function distToLine(p: V3, l: Line) {
  const d = sub(l.b, l.a)
  const L = len(d)
  if (L < 1e-7) return BIG
  return len(cross(sub(p, l.a), d)) / L
}

export type Rgb = THREE.Color

/** A sheet of folded facets, grown triangle by triangle, then made into one flat-shaded geometry. */
export class Sheet {
  pos: number[] = []
  fold: number[] = []
  col: number[] = []

  /** a flat facet; `hint` is the way its front (coloured side) should face; `lines` are the creases near it */
  tri(a: V3, b: V3, c: V3, lines: Line[], colors: [Rgb, Rgb, Rgb], hint?: V3) {
    const n = cross(sub(b, a), sub(c, a))
    if (len(n) < 1e-9) return
    let vs: V3[] = [a, b, c]
    let cs = colors
    if (hint && dot(n, hint) < 0) {
      vs = [a, c, b]
      cs = [colors[0], colors[2], colors[1]]
    }
    // x: mountain fold, y: valley, z: cut edge, w: a second mountain fold (or cut edge)
    const ch: (Line | null)[] = [null, null, null, null]
    for (const l of lines) {
      if (l.kind === 'valley') ch[1] ??= l
      else if (l.kind === 'hem') {
        if (!ch[2]) ch[2] = l
        else ch[3] ??= l
      } else if (!ch[0]) ch[0] = l
      else ch[3] ??= l
    }
    vs.forEach((v, k) => {
      this.pos.push(...v)
      this.fold.push(...ch.map((l) => (l ? distToLine(v, l) : BIG)))
      const c = cs[k]!
      this.col.push(c.r, c.g, c.b)
    })
  }

  /**
   * A grid of facets: P[i][j], columns i across, rows j along. Column line i (P[i][*]) and row line j (P[*][j]) may be
   * creases or cut edges. Each quad hands both its triangles all of its edges' creases, so a line runs straight
   * through the quad's diagonal.
   */
  grid(
    P: V3[][],
    o: {
      col?: (i: number) => Kind | null
      row?: (j: number) => Kind | null
      color: (i: number, j: number) => Rgb
      hint: (centroid: V3, i: number, j: number) => V3
    },
  ) {
    for (let i = 0; i + 1 < P.length; i++)
      for (let j = 0; j + 1 < P[i]!.length; j++) {
        const A = P[i]![j]!
        const B = P[i + 1]![j]!
        const C = P[i + 1]![j + 1]!
        const D = P[i]![j + 1]!
        const lines: Line[] = []
        const k0 = o.col?.(i)
        const k1 = o.col?.(i + 1)
        const r0 = o.row?.(j)
        const r1 = o.row?.(j + 1)
        if (k0) lines.push({ a: A, b: D, kind: k0 })
        if (k1) lines.push({ a: B, b: C, kind: k1 })
        if (r0) lines.push({ a: A, b: B, kind: r0 })
        if (r1) lines.push({ a: D, b: C, kind: r1 })
        const hint = o.hint(mul(add(add(A, B), add(C, D)), 0.25), i, j)
        const cA = o.color(i, j)
        const cB = o.color(i + 1, j)
        const cC = o.color(i + 1, j + 1)
        const cD = o.color(i, j + 1)
        this.tri(A, B, C, lines, [cA, cB, cC], hint)
        this.tri(A, C, D, lines, [cA, cC, cD], hint)
      }
  }

  get triangles() {
    return this.pos.length / 9
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('fold', new THREE.Float32BufferAttribute(this.fold, 4))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

// ── materials ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const WHITE = new THREE.Color('#f7f2e6')

/**
 * Draws the folds on a paper material: white hairlines on the mountain folds (`ridge` wide, m), a white cut edge
 * (`hem`), a dark valley line (`valley`); with `back`, the paper's other side is that colour (white card).
 */
export function withFolds(m: THREE.MeshStandardMaterial, o: { ridge: number; valley: number; hem: number; back: THREE.Color | null; ridgeMix?: number }) {
  const prev = m.onBeforeCompile
  const back = o.back
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer)
    shader.uniforms.uFoldW = { value: new THREE.Vector3(o.ridge, o.valley, o.hem) }
    shader.uniforms.uFoldWhite = { value: WHITE }
    shader.uniforms.uFoldBack = { value: back ?? WHITE }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute vec4 fold;\n        varying vec4 vFold;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vFold = fold;`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vFold;
        uniform vec3 uFoldW;
        uniform vec3 uFoldWhite;
        uniform vec3 uFoldBack;
        // a line of half-width w at distance d, anti-aliased, fading to its coverage once it's thinner than a pixel
        float foldLine(float d, float w) {
          float fw = fwidth(d) + 1e-5;
          return (1.0 - smoothstep(w - fw, w + fw, d)) * clamp(1.5 * w / fw, 0.0, 1.0);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `{
          ${back ? 'if (!gl_FrontFacing) diffuseColor.rgb = uFoldBack * (0.94 + 0.06 * diffuseColor.g);' : ''}
          float ridge = max(foldLine(vFold.x, uFoldW.x), foldLine(vFold.w, uFoldW.x));
          float hem = foldLine(vFold.z, uFoldW.z);
          float valley = foldLine(vFold.y, uFoldW.y);
          diffuseColor.rgb *= 1.0 - 0.4 * valley;
          diffuseColor.rgb = mix(diffuseColor.rgb, uFoldWhite, max(ridge * ${(o.ridgeMix ?? 0.8).toFixed(2)}, hem));
        }
        #include <emissivemap_fragment>`,
      )
  }
  const key = `fold-${back ? 'back' : 'front'}-${o.ridge}-${o.valley}-${o.hem}-${o.ridgeMix ?? 0.8}`
  const prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => `${prevKey()}-${key}`
  if (back) m.side = THREE.DoubleSide
  return m
}

/** plain coloured paper (vertex colours), both sides; `back` gives the underside its own colour */
export function plainPaper(o: { ridge: number; valley: number; hem: number; back: THREE.Color | null; ridgeMix?: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
  return withFolds(m, o)
}

const LOOK: TileLook = { shingle: 0.82, value: 0.1, tilt: 0.1, roughness: 1, ...RELIEF, relief: 0.3 }
const cellHash = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

/**
 * The tile-mosaic paper for a big folded panel: `colors` in sRGB hex, `pick(p, r)` names each region cell's colour (r
 * is a stable random per cell of `patch` metres), over the geometry's bounds.
 */
export function mosaic(
  geometry: THREE.BufferGeometry,
  colors: string[],
  o: { tileW: number; tileH: number; vox: number; patch: number; pick: (p: V3, r: number) => number },
) {
  const bb = geometry.boundingBox!
  const vox = o.vox
  const min: V3 = [bb.min.x - vox * 2, bb.min.y - vox * 2, bb.min.z - vox * 2]
  const dims: V3 = [
    Math.ceil((bb.max.x - bb.min.x) / vox) + 5,
    Math.ceil((bb.max.y - bb.min.y) / vox) + 5,
    Math.ceil((bb.max.z - bb.min.z) / vox) + 5,
  ]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox]
        const r = cellHash(Math.floor(p[0] / o.patch), Math.floor(p[1] / o.patch), Math.floor(p[2] / o.patch))
        data[i + dims[0] * (j + dims[1] * k)] = o.pick(p, r)
      }
  const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  return tileMaterial({ data, min, dims }, LOOK, { colors: colors.map(hex), tileW: o.tileW, tileH: o.tileH, vox }).material
}

// ── folded shapes ──────────────────────────────────────────────────────────────────────────────────────────────────

const same = (c: Rgb) => () => c

/**
 * A pleated lantern: a surface of revolution round `axis` through `c`, folded into `pleats` accordion pleats that run
 * pole to pole (the valleys sink by `depth`, easing to nothing at the poles). `shape(t)` gives [radius, height along
 * the axis] for t = 0 (top pole) … 1 (bottom); `bump(φ, t)` swells it (a lumpy crown). Closed, unless tEnd < 1, when
 * the open rim is a cut edge.
 */
export function lantern(
  s: Sheet,
  o: {
    c: V3
    axis: V3
    shape: (t: number) => [number, number]
    pleats: number
    rings: number
    depth: number
    twist?: number
    phase?: number
    bump?: (phi: number, t: number) => number
    tEnd?: number
    color: (i: number, j: number) => Rgb
  },
) {
  const w = norm(o.axis)
  const u = perp(w)
  const v = cross(w, u)
  const cols = o.pleats * 2
  const tEnd = o.tEnd ?? 1
  const P: V3[][] = []
  for (let i = 0; i <= cols; i++) {
    const col: V3[] = []
    for (let j = 0; j <= o.rings; j++) {
      const t = (j / o.rings) * tEnd
      const [r, h] = o.shape(t)
      const phi = (i / cols) * Math.PI * 2 + (o.twist ?? 0) * t + (o.phase ?? 0)
      const taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.6)
      const k = (i % 2 ? 1 - o.depth * taper : 1) * (o.bump ? o.bump(phi, t) : 1)
      col.push(comb([o.c, 1], [w, h], [u, Math.cos(phi) * r * k], [v, Math.sin(phi) * r * k]))
    }
    P.push(col)
  }
  s.grid(P, {
    col: (i) => (i % 2 ? 'valley' : 'ridge'),
    row: (j) => (j === o.rings && tEnd < 1 ? 'hem' : null),
    color: o.color,
    hint: (m) => {
      const q = sub(m, o.c)
      return sub(q, mul(w, dot(q, w)))
    },
  })
}

/**
 * A paper lantern folded in the diamond (Yoshimura) pattern, the origami "magic ball": rings of mountain folds running
 * round it, each ring's vertices half a step round from the last, with a valley ring (sunk by `depth`) between each
 * two, so the facets are triangles that zig-zag into diamonds. Same `shape` as lantern(): t = 0 top … 1 bottom.
 */
export function diamondLantern(
  s: Sheet,
  o: {
    c: V3
    axis: V3
    shape: (t: number) => [number, number]
    around: number
    rings: number
    depth: number
    twist?: number
    phase?: number
    bump?: (phi: number, t: number) => number
    color: (i: number, j: number) => Rgb
  },
) {
  const w = norm(o.axis)
  const u = perp(w)
  const v = cross(w, u)
  const N = o.around
  const R: V3[][] = []
  for (let j = 0; j <= o.rings; j++) {
    const t = j / o.rings
    const [r, h] = o.shape(t)
    const taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.5)
    const ring: V3[] = []
    for (let k = 0; k < N; k++) {
      const phi = ((k + (j % 2) * 0.5) / N) * Math.PI * 2 + (o.twist ?? 0) * t + (o.phase ?? 0)
      const f = (j % 2 ? 1 - o.depth * taper : 1) * (o.bump ? o.bump(phi, t) : 1)
      ring.push(comb([o.c, 1], [w, h], [u, Math.cos(phi) * r * f], [v, Math.sin(phi) * r * f]))
    }
    R.push(ring)
  }
  const hint = (a: V3, b: V3, c: V3) => {
    const m = mul(add(add(a, b), c), 1 / 3)
    const q = sub(m, o.c)
    return sub(q, mul(w, dot(q, w)))
  }
  const ringKind = (j: number): Kind => (j % 2 ? 'valley' : 'ridge')
  for (let j = 0; j < o.rings; j++) {
    const A = R[j]!
    const B = R[j + 1]!
    const cA = o.color(0, j)
    const cB = o.color(0, j + 1)
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N
      if (j % 2 === 0) {
        // B[k] sits between A[k] and A[k+1]
        const t1: [V3, V3, V3] = [A[k]!, A[k1]!, B[k]!]
        s.tri(...t1, [{ a: A[k]!, b: A[k1]!, kind: ringKind(j) }], [cA, cA, cB], hint(...t1))
        const t2: [V3, V3, V3] = [B[k]!, A[k1]!, B[k1]!]
        s.tri(...t2, [{ a: B[k]!, b: B[k1]!, kind: ringKind(j + 1) }], [cB, cA, cB], hint(...t2))
      } else {
        // A[k] sits between B[k] and B[k+1]
        const t1: [V3, V3, V3] = [B[k]!, B[k1]!, A[k]!]
        s.tri(...t1, [{ a: B[k]!, b: B[k1]!, kind: ringKind(j + 1) }], [cB, cB, cA], hint(...t1))
        const t2: [V3, V3, V3] = [A[k]!, B[k1]!, A[k1]!]
        s.tri(...t2, [{ a: A[k]!, b: A[k1]!, kind: ringKind(j) }], [cA, cB, cA], hint(...t2))
      }
    }
  }
}

/** an ellipsoid's [radius, height] profile, for lantern(): `a` round the equator, `b` pole to pole */
export const ball =
  (a: number, b: number, flatBottom = 0) =>
  (t: number): [number, number] => {
    const th = Math.PI * t
    const h = Math.cos(th) * b
    return [Math.sin(th) * a, h < 0 ? h * (1 - flatBottom) : h]
  }

/**
 * A folding fan, rooted at `root`, opening along `dir` with `side` across it and `up` its coloured face: `blades`
 * accordion folds spread over ±`spread` rad, `length` long, drooping by `droop` (m at the tip, growing with the
 * square of the distance). The two outer blades and the rim are cut edges; the rim is pinked (the ridges reach out
 * further, `pink`), so a fan reads as a feathery spray.
 */
export function fan(
  s: Sheet,
  o: {
    root: V3
    dir: V3
    side: V3
    up: V3
    length: number
    spread: number
    blades: number
    rows: number
    pleat: number
    droop: number
    pink: number
    inner?: number
    curl?: number
    /** the way the fan droops (default straight down) */
    sag?: V3
    color: (i: number, j: number) => Rgb
  },
) {
  const sag = o.sag ?? [0, 1, 0]
  const d = norm(o.dir)
  const t = norm(o.side)
  const n = norm(o.up)
  const P: V3[][] = []
  const inner = o.inner ?? 0.12
  for (let i = 0; i <= o.blades; i++) {
    const a = -o.spread + (2 * o.spread * i) / o.blades
    const ridge = i % 2 === 0
    const col: V3[] = []
    for (let j = 0; j <= o.rows; j++) {
      let f = inner + ((1 - inner) * j) / o.rows
      if (j === o.rows && ridge) f += o.pink
      const rho = f * o.length
      // the blades bunch up where they meet the root (a fan's rivet), opening outward
      const aa = a * (0.35 + 0.65 * Math.min(1, f * 1.4))
      const z = (ridge ? 1 : -1) * o.pleat * 0.5 * Math.min(1, f * 1.2)
      const drop = o.droop * f * f
      // the rim curls under a little
      const curl = (o.curl ?? 0) * Math.pow(f, 3)
      col.push(comb([o.root, 1], [d, rho * Math.cos(aa)], [t, rho * Math.sin(aa)], [n, z - curl], [sag, -drop]))
    }
    P.push(col)
  }
  s.grid(P, {
    col: (i) => (i === 0 || i === o.blades ? 'hem' : i % 2 ? 'valley' : 'ridge'),
    row: (j) => (j === o.rows ? 'hem' : null),
    color: o.color,
    hint: () => n,
  })
}

/**
 * A folded-card tube along `path`: `sides` flat faces (hexagonal by default), the corners mountain folds; with
 * `flute`, each face folds inward into a flute (a valley), deepest where flute[k] is. A glue flap runs up the first
 * face (the card's seam), and with `tip` the end folds shut to a point.
 */
export function cardTube(
  s: Sheet,
  o: { path: V3[]; radius: number[]; sides?: number; flute?: number[]; seam?: boolean; tip?: number; twist?: number; color: (i: number, j: number) => Rgb },
) {
  const sides = o.sides ?? 6
  const fluted = !!o.flute
  const S = fluted ? sides * 2 : sides
  const path = [...o.path]
  const radius = [...o.radius]
  const n = path.length
  // frames by parallel transport
  const T: V3[] = path.map((_, k) => norm(sub(path[Math.min(n - 1, k + 1)]!, path[Math.max(0, k - 1)]!)))
  const N: V3[] = []
  let prevN = perp(T[0]!)
  for (let k = 0; k < n; k++) {
    const nk = norm(sub(prevN, mul(T[k]!, dot(prevN, T[k]!))))
    N.push(nk)
    prevN = nk
  }
  const ring = (k: number, fr = 1): V3[] => {
    const B = cross(T[k]!, N[k]!)
    const out: V3[] = []
    for (let q = 0; q <= S; q++) {
      const a = (q / S) * Math.PI * 2 + (o.twist ?? 0) * k
      const r = radius[k]! * fr * (fluted && q % 2 ? 1 - o.flute![k]! : 1)
      out.push(comb([path[k]!, 1], [N[k]!, Math.cos(a) * r], [B, Math.sin(a) * r]))
    }
    return out
  }
  const rings = path.map((_, k) => ring(k))
  if (o.tip) {
    const k = n - 1
    const p = add(path[k]!, mul(T[k]!, o.tip))
    rings.push(rings[k]!.map(() => p))
  }
  const P: V3[][] = []
  for (let q = 0; q <= S; q++) P.push(rings.map((r) => r[q]!))
  const axisHint = (m: V3) => {
    // the nearest path point, outward from it
    let best = 0
    let bd = Infinity
    path.forEach((p, k) => {
      const dd = len(sub(m, p))
      if (dd < bd) {
        bd = dd
        best = k
      }
    })
    const q = sub(m, path[best]!)
    return sub(q, mul(T[best]!, dot(q, T[best]!)))
  }
  s.grid(P, {
    col: (q) => (fluted && q % 2 ? 'valley' : 'ridge'),
    color: o.color,
    hint: axisHint,
  })
  if (o.seam) {
    // the glue flap: a strip over the first face, a hair proud of it, its free edge cut
    const Q: V3[][] = [[], []]
    for (let k = 0; k < n; k++) {
      const a = rings[k]![0]!
      const b = rings[k]![1]!
      const out = norm(sub(lerp(a, b, 0.2), path[k]!))
      const lift = radius[k]! * 0.035
      Q[0]!.push(add(lerp(a, b, 0.02), mul(out, lift)))
      Q[1]!.push(add(lerp(a, b, 0.32), mul(out, lift)))
    }
    s.grid(Q, { col: (i) => (i === 1 ? 'hem' : null), color: o.color, hint: axisHint })
  }
}

/**
 * A leaf folded along its midrib: a pointed oval from `base` along `dir`, its coloured face toward `up`, the halves
 * lifted by `fold` (a V), the tip dropping by `droop`. Six facets.
 */
export function leaf(s: Sheet, o: { base: V3; dir: V3; up: V3; length: number; width: number; fold: number; droop: number; color: Rgb; tipColor?: Rgb }) {
  const up0 = norm(o.up)
  const d = norm(sub(o.dir, mul(up0, dot(o.dir, up0))))
  const side = cross(up0, d)
  const at = (f: number, w: number, lift: number): V3 => comb([o.base, 1], [d, f * o.length], [side, w * o.width * 0.5], [up0, lift * o.width * 0.5 - o.droop * f * f])
  const B = o.base
  const M = at(0.5, 0, 0)
  const T = at(1, 0, 0)
  const L1 = at(0.3, -0.95, o.fold)
  const L2 = at(0.68, -0.8, o.fold)
  const R1 = at(0.3, 0.95, o.fold)
  const R2 = at(0.68, 0.8, o.fold)
  const c = o.color
  const ct = o.tipColor ?? c
  const rib: Line[] = [
    { a: B, b: M, kind: 'valley' },
    { a: M, b: T, kind: 'valley' },
  ]
  const half = (P1: V3, P2: V3) => {
    s.tri(B, P1, M, [rib[0]!, { a: B, b: P1, kind: 'hem' }], [c, c, c], up0)
    s.tri(P1, P2, M, [{ a: P1, b: P2, kind: 'hem' }, { a: B, b: M, kind: 'valley' }], [c, ct, c], up0)
    s.tri(M, P2, T, [rib[1]!, { a: P2, b: T, kind: 'hem' }], [c, ct, ct], up0)
  }
  half(L1, L2)
  half(R1, R2)
}

/**
 * An origami lily (a trumpet flower) at `base`, opening along `axis`: `petals` pleated petals whose ridges run out to
 * pointed tips that curl back. `throat` colours the inside of the tube's base.
 */
export function lily(s: Sheet, o: { base: V3; axis: V3; length: number; mouth: number; petals: number; spin: number; petal: Rgb; throat: Rgb; calyx: Rgb }) {
  const w = norm(o.axis)
  const u = perp(w)
  const v = cross(w, u)
  const cols = o.petals * 2
  // rows: base, waist, mouth, petal tips (ridges only; the valleys stop at the mouth)
  const prof: [number, number][] = [
    [0.12, 0],
    [0.32, 0.45],
    [0.8, 0.82],
    [1.45, 0.9],
  ]
  const P: V3[][] = []
  for (let i = 0; i <= cols; i++) {
    const ridge = i % 2 === 0
    const phi = (i / cols) * Math.PI * 2 + o.spin
    const col: V3[] = []
    prof.forEach(([r, h], j) => {
      let rr = r * o.mouth
      let hh = h * o.length
      if (!ridge) {
        rr *= 0.72
        if (j === 3) {
          rr = prof[2]![0] * o.mouth * 0.72
          hh = prof[2]![1] * o.length
        }
      }
      col.push(comb([o.base, 1], [w, hh], [u, Math.cos(phi) * rr], [v, Math.sin(phi) * rr]))
    })
    P.push(col)
  }
  s.grid(P, {
    col: (i) => (i % 2 ? 'valley' : 'ridge'),
    color: (_i, j) => (j === 0 ? o.calyx : j === 1 ? o.throat : o.petal),
    hint: (m) => {
      const q = sub(m, o.base)
      return sub(q, mul(w, dot(q, w)))
    },
  })
}

/** A pop-up paper star: `points` tips round `c`, facing `n`, its centre popped up by `pop` (with `both`, underneath too). */
export function star(s: Sheet, o: { c: V3; n: V3; r: number; inner: number; pop: number; points: number; spin: number; color: Rgb; center: Rgb; both?: boolean }) {
  const n = norm(o.n)
  const u = perp(n)
  const v = cross(n, u)
  const K = o.points * 2
  const rim: V3[] = []
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2 + o.spin
    const r = k % 2 ? o.inner * o.r : o.r
    rim.push(comb([o.c, 1], [u, Math.cos(a) * r], [v, Math.sin(a) * r]))
  }
  for (const side of o.both ? [1, -1] : [1]) {
    const top = add(o.c, mul(n, o.pop * o.r * side))
    for (let k = 0; k < K; k++) {
      const a = rim[k]!
      const b = rim[(k + 1) % K]!
      const tipA = k % 2 === 0
      s.tri(
        top,
        a,
        b,
        [
          { a: top, b: tipA ? a : b, kind: 'ridge' },
          { a: top, b: tipA ? b : a, kind: 'valley' },
          { a, b, kind: 'hem' },
        ],
        [o.center, o.color, o.color],
        mul(n, side),
      )
    }
  }
}

/** An accordion-folded ribbon (a pinnate leaf): from `base` along `dir`, `folds` pleats across it. */
export function ribbon(s: Sheet, o: { base: V3; dir: V3; up: V3; length: number; width: number; folds: number; pleat: number; droop: number; color: Rgb }) {
  const d = norm(o.dir)
  const n0 = norm(sub(o.up, mul(d, dot(o.up, d))))
  const side = cross(d, n0)
  const P: V3[][] = []
  for (let i = 0; i <= o.folds; i++) {
    const f = i / o.folds
    const z = (i % 2 ? 1 : -1) * o.pleat * 0.5
    const w = o.width * (1 - 0.55 * f)
    const c = comb([o.base, 1], [d, f * o.length], [n0, z], [[0, 1, 0], -o.droop * f * f])
    P.push([add(c, mul(side, -w / 2)), add(c, mul(side, w / 2))])
  }
  s.grid(P, {
    col: (i) => (i === 0 || i === o.folds ? 'hem' : i % 2 ? 'ridge' : 'valley'),
    row: () => 'hem',
    color: same(o.color),
    hint: () => n0,
  })
}
