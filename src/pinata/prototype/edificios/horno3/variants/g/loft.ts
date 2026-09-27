// PROTOTYPE — variant G's wrapping: how a piñata maker covers a building's papier-mâché body in rows of fringed tissue.
// Every big part is a loft: a stack of rings (a lathe's circles, a pavilion's polygon, a pipe's cross-sections, a
// roof's eave-to-ridge outlines) from its base (ring 0) to its top. The body is the skin between the rings, sunk a
// little; then rows of strips are glued on from the base up, one every `pitch` of the loft's height, each strip's top
// edge glued to the body, the rest cut into a fringe that falls toward the base and lifts off at the free edge, so each
// row covers the glued edge of the one below. The same row maker makes banners and tassels.
import * as THREE from 'three'

export type V3 = [number, number, number]
const DOWN = new THREE.Vector3(0, -1, 0)

export const rng = (seed: number) => {
  let s = (Math.floor(seed * 7919) + 13) % 2147483647
  if (s <= 0) s += 2147483646
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

// ── the paper (fringed strips) and the body (the papier-mâché underneath) ───────────────────────────────────────────

export class Strips {
  pos: number[] = []
  col: number[] = []
  fr: number[] = []
  idx: number[] = []
  rows = 0

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('fr', new THREE.Float32BufferAttribute(this.fr, 4))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export class Body {
  pos: number[] = []
  col: number[] = []
  idx: number[] = []

  vert(p: THREE.Vector3, c: THREE.Color) {
    this.pos.push(p.x, p.y, p.z)
    this.col.push(c.r, c.g, c.b)
    return this.pos.length / 3 - 1
  }

  /** a flat quad a b c d (either winding: the body is drawn double-sided) */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color | string) {
    const k = typeof color === 'string' ? new THREE.Color(color) : color
    const i = this.vert(a, k)
    this.vert(b, k)
    this.vert(c, k)
    this.vert(d, k)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** a box: centre, and its three half-axes (any orientation) */
  box(c: THREE.Vector3 | V3, hx: THREE.Vector3 | V3, hy: THREE.Vector3 | V3, hz: THREE.Vector3 | V3, color: THREE.Color | string) {
    const V = (v: THREE.Vector3 | V3) => (v instanceof THREE.Vector3 ? v : new THREE.Vector3(...v))
    const C = V(c)
    const X = V(hx)
    const Y = V(hy)
    const Z = V(hz)
    const k = typeof color === 'string' ? new THREE.Color(color) : color
    const p = (sx: number, sy: number, sz: number) => C.clone().addScaledVector(X, sx).addScaledVector(Y, sy).addScaledVector(Z, sz)
    const top = k.clone().multiplyScalar(1.05)
    const side = k
    const under = k.clone().multiplyScalar(0.7)
    this.quad(p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1), top)
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(1, -1, 1), p(1, -1, -1), under)
    this.quad(p(-1, -1, 1), p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1), side)
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), side)
    this.quad(p(1, -1, -1), p(1, -1, 1), p(1, 1, 1), p(1, 1, -1), side)
    this.quad(p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1), side)
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

// ── one row of fringed strip ──────────────────────────────────────────────────────────────────────────────────────

export interface Col {
  /** the glued top edge, on the body */
  p: THREE.Vector3
  /** where the cuts start (the glued band's bottom), on the body */
  q: THREE.Vector3
  /** the body's outward normals at p and q */
  n: THREE.Vector3
  nq: THREE.Vector3
  /** metres along the row */
  u: number
}

export interface RowLook {
  /** strip length, glued band + fringe (m) */
  drop: number
  /** the fringed part (0..1) */
  cut: number
  /** how far the free edge lifts off the body (rad) */
  flare: number
  /** 0: the fringe follows the body down; 1: it hangs straight down */
  hang: number
  /** how far off the body the strip is glued (m): each row a hair outside the one below */
  lift: number
  /** vertex rows across the strip: 3 (flat, cheap) or 4 (curled) */
  vr?: 3 | 4
  /** evenly lit (a banner), not shaded darker under the row above */
  even?: boolean
}

const _d = new THREE.Vector3()
const _h = new THREE.Vector3()
const _f = new THREE.Vector3()

/** glues one row of strip along `cols`: its top edge glued, the rest a fringe falling from q and lifting off */
export function fringeRow(out: Strips, cols: Col[], look: RowLook, color: THREE.Color, rand: () => number) {
  const vr = look.vr ?? 4
  const cut = look.cut
  const fl = look.drop * cut
  const rowSeed = rand()
  const vs = vr === 4 ? [0, 1 - cut, 1 - cut / 2, 1] : [0, 1 - cut, 1]
  const shade = look.even ? [1, 1, 1, 1.04] : vr === 4 ? [0.62, 0.84, 0.98, 1.08] : [0.62, 0.86, 1.06]
  const wob = rand() * 10
  const idx0: number[] = []
  for (const c of cols) {
    _d.copy(c.q).sub(c.p)
    if (_d.lengthSq() < 1e-6) _d.copy(DOWN).addScaledVector(c.nq, -DOWN.dot(c.nq))
    if (_d.lengthSq() < 1e-6) _d.set(1, 0, 0)
    _d.normalize()
    _h.copy(_d).lerp(DOWN, look.hang)
    if (_h.lengthSq() < 1e-6) _h.copy(_d)
    _h.normalize()
    const lifted = (lift: number) => {
      _f.copy(_h).multiplyScalar(Math.cos(lift)).addScaledVector(c.nq, Math.sin(lift)).normalize()
      const min = Math.sin(lift * 0.6)
      const k = _f.dot(c.nq)
      if (k < min) _f.addScaledVector(c.nq, min - k).normalize()
      return _f
    }
    // a hand-cut strip: its length and lift wander a little along the row
    const w = 1 + 0.08 * Math.sin(c.u * 0.7 + wob) + 0.05 * Math.sin(c.u * 2.3 + wob * 2)
    const flare = look.flare * w
    const pts: THREE.Vector3[] = [c.p.clone().addScaledVector(c.n, look.lift), c.q.clone().addScaledVector(c.nq, look.lift * 1.3)]
    if (vr === 4) {
      const v2 = pts[1]!.clone().addScaledVector(lifted(flare * 0.45), fl * 0.5 * w)
      const v3 = v2.clone().addScaledVector(lifted(flare), fl * 0.5 * w)
      pts.push(v2, v3)
    } else {
      pts.push(pts[1]!.clone().addScaledVector(lifted(flare * 0.7), fl * w))
    }
    const base = out.pos.length / 3
    pts.forEach((q, i) => {
      out.pos.push(q.x, q.y, q.z)
      out.col.push(color.r * shade[i]!, color.g * shade[i]!, color.b * shade[i]!)
      out.fr.push(c.u, vs[i]!, 1 - cut, rowSeed)
    })
    idx0.push(base)
  }
  // quads between neighbouring columns, wound to face outward
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const m = new THREE.Vector3()
  for (let k = 0; k < cols.length - 1; k++) {
    const c0 = idx0[k]!
    const c1 = idx0[k + 1]!
    for (let i = 0; i < vr - 1; i++) {
      const a = c0 + i
      const b = c1 + i
      const c = c1 + i + 1
      const d = c0 + i + 1
      A.fromArray(out.pos, c * 3).sub(B.fromArray(out.pos, a * 3))
      m.fromArray(out.pos, b * 3).sub(B.fromArray(out.pos, d * 3))
      m.cross(A)
      if (m.dot(cols[k]!.n) <= 0) out.idx.push(a, b, c, a, c, d)
      else out.idx.push(a, c, b, a, d, c)
    }
  }
  out.rows++
}

// ── lofts ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a surface through a stack of rings (each the same number of points), ring 0 at the base */
export class Loft {
  readonly N: number
  readonly M: number
  /** arc length up the loft at each ring (the mean of the points' paths) */
  readonly cum: number[]
  constructor(
    readonly rings: THREE.Vector3[][],
    readonly closed: boolean,
    readonly flip = false,
  ) {
    this.N = rings[0]!.length
    this.M = rings.length
    this.cum = [0]
    for (let i = 1; i < this.M; i++) {
      let s = 0
      for (let k = 0; k < this.N; k++) s += rings[i]![k]!.distanceTo(rings[i - 1]![k]!)
      this.cum.push(this.cum[i - 1]! + s / this.N)
    }
  }
  get length() {
    return this.cum[this.M - 1]!
  }
  /** the ring index (fractional) at arc length s */
  vAt(s: number) {
    const c = this.cum
    if (s <= 0) return 0
    for (let i = 1; i < this.M; i++) if (s <= c[i]! || i === this.M - 1) return i - 1 + Math.min(1, (s - c[i - 1]!) / Math.max(1e-6, c[i]! - c[i - 1]!))
    return this.M - 1
  }
  P(u: number, v: number, out = new THREE.Vector3()) {
    const N = this.N
    let k: number
    let fu: number
    if (this.closed) {
      const uu = ((u % N) + N) % N
      k = Math.min(N - 1, Math.floor(uu))
      fu = uu - k
    } else {
      const uu = Math.max(0, Math.min(N - 1, u))
      k = Math.min(N - 2, Math.floor(uu))
      fu = uu - k
    }
    const k1 = (k + 1) % N
    const vv = Math.max(0, Math.min(this.M - 1, v))
    const i = Math.min(this.M - 2, Math.floor(vv))
    const fv = vv - i
    const a = this.rings[i]!
    const b = this.rings[i + 1]!
    const x0 = a[k]!.x + (a[k1]!.x - a[k]!.x) * fu
    const y0 = a[k]!.y + (a[k1]!.y - a[k]!.y) * fu
    const z0 = a[k]!.z + (a[k1]!.z - a[k]!.z) * fu
    const x1 = b[k]!.x + (b[k1]!.x - b[k]!.x) * fu
    const y1 = b[k]!.y + (b[k1]!.y - b[k]!.y) * fu
    const z1 = b[k]!.z + (b[k1]!.z - b[k]!.z) * fu
    return out.set(x0 + (x1 - x0) * fv, y0 + (y1 - y0) * fv, z0 + (z1 - z0) * fv)
  }
  /** the outward normal (rings wound so that up × round points out; `flip` for the other way) */
  normal(u: number, v: number, out = new THREE.Vector3()) {
    const e = 0.004
    const u0 = this.closed ? u - e : Math.max(0, u - e)
    const u1 = this.closed ? u + e : Math.min(this.N - 1, u + e)
    const v0 = Math.max(0, v - e)
    const v1 = Math.min(this.M - 1, v + e)
    const du = this.P(u1, v).sub(this.P(u0, v))
    const dv = this.P(u, v1).sub(this.P(u, v0))
    out.crossVectors(dv, du)
    if (out.lengthSq() < 1e-10) out.set(0, 1, 0)
    out.normalize()
    return this.flip ? out.negate() : out
  }
}

export interface WrapLook extends RowLook {
  /** row spacing up the loft (m) */
  pitch: number
  /** column spacing along a row (m) */
  seg: number
  palette: string[]
  /** the body's colour under the paper (seen through the cuts); null: no body */
  body: string | null
  /** how far the body sits under the paper */
  sink?: number
  /** the rows: first and last position up the loft (m); default the first row's fringe just reaches the base */
  from?: number
  to?: number
  /** the rings are polygons with crisp corners: a column close either side of each corner, so the row folds tight round it */
  sharp?: boolean
  /** fewer rows than the loft needs: only these (0-based, from the base) */
  only?: (r: number) => boolean
  seed: number
}

/** a loft's body and its rows of fringe */
export function wrapLoft(strips: Strips, body: Body, L: Loft, look: WrapLook) {
  const rand = rng(look.seed)
  const pal = look.palette.map((c) => new THREE.Color(c))
  // the body: the loft's skin, sunk under the paper
  if (look.body) {
    const bc = new THREE.Color(look.body)
    const sink = look.sink ?? 0.12
    const base = body.pos.length / 3
    const cols = L.closed ? L.N + 1 : L.N
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    for (let i = 0; i < L.M; i++)
      for (let k = 0; k < cols; k++) {
        L.P(k, i, p)
        L.normal(k, i, n)
        body.vert(p.addScaledVector(n, -sink), bc)
      }
    for (let i = 0; i < L.M - 1; i++)
      for (let k = 0; k < cols - 1; k++) {
        const a = base + i * cols + k
        const b = a + 1
        const c = a + cols + 1
        const d = a + cols
        body.idx.push(a, b, c, a, c, d)
      }
  }
  // the rows, evenly spaced so the last one's glued edge is the loft's top
  const len = L.length
  const g0 = look.drop * (1 - look.cut)
  const from = look.from ?? Math.min(len, look.drop * 0.92)
  const to = Math.min(len, look.to ?? len)
  const count = Math.max(0, Math.ceil((to - from) / look.pitch - 0.25))
  const step = count > 0 ? (to - from) / count : 0
  for (let r = 0; r <= count; r++) {
    if (look.only && !look.only(r)) continue
    const s = from + r * step + (r > 0 && r < count ? (rand() - 0.5) * step * 0.12 : 0)
    const v = L.vAt(s)
    const vq = L.vAt(Math.max(0, s - g0))
    // columns: every ring point, and between them every `seg`
    const us: number[] = []
    const edges = L.closed ? L.N : L.N - 1
    const phase = L.closed && !look.sharp ? rand() : 0
    for (let k = 0; k < edges; k++) {
      const a = L.P(k + phase, v)
      const b = L.P(k + 1 + phase, v)
      const d = a.distanceTo(b)
      const m = Math.max(1, Math.ceil(d / look.seg))
      const c = look.sharp ? Math.min(0.3 / Math.max(d, 1e-3), 0.2) : 0
      for (let j = 0; j < m; j++) {
        us.push(k + phase + j / m)
        if (c && j === 0) us.push(k + phase + c)
      }
      if (c) us.push(k + 1 + phase - c)
    }
    us.push(edges + phase)
    let u = 0
    let prev: THREE.Vector3 | null = null
    const cols: Col[] = us.map((uu) => {
      const p = L.P(uu, v)
      if (prev) u += p.distanceTo(prev)
      prev = p
      return { p, q: L.P(uu, vq), n: L.normal(uu, v), nq: L.normal(uu, vq), u }
    })
    const color = pal[r % pal.length]!.clone().multiplyScalar(0.94 + rand() * 0.12)
    fringeRow(strips, cols, { ...look, lift: look.lift + (r % 2) * 0.012 }, color, rand)
  }
}

// ── ring makers ───────────────────────────────────────────────────────────────────────────────────────────────────

/** a polygon (or circle) ring round a vertical axis: x = cx + rx cos θ, z = cz + rz sin θ */
export function ring(c: V3, rx: number, rz: number, sides: number, rot = 0) {
  const out: THREE.Vector3[] = []
  for (let k = 0; k < sides; k++) {
    const th = rot + (k / sides) * Math.PI * 2
    out.push(new THREE.Vector3(c[0] + rx * Math.cos(th), c[1], c[2] + rz * Math.sin(th)))
  }
  return out
}

/** rings of a lathe: a profile of (radius, height) points round a vertical axis at (cx, cz) */
export function lathe(cx: number, cz: number, profile: [number, number][], sides: number, rot = 0) {
  return profile.map(([r, y]) => ring([cx, y, cz], r, r, sides, rot))
}

/** a polygon's circumradius so its flat sides sit at `apothem` */
export const circum = (apothem: number, sides: number) => apothem / Math.cos(Math.PI / sides)

/** rings of a tube along a path (first point = the base, where the rows start), parallel-transported frames */
export function tube(path: THREE.Vector3[], radius: number | ((t: number) => number), sides: number, rot = 0) {
  const rad = typeof radius === 'number' ? () => radius : radius
  const rings: THREE.Vector3[][] = []
  const tan = (i: number) => {
    const a = path[Math.max(0, i - 1)]!
    const b = path[Math.min(path.length - 1, i + 1)]!
    return b.clone().sub(a).normalize()
  }
  let t = tan(0)
  const up = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  let a = up.clone().addScaledVector(t, -up.dot(t)).normalize()
  const q = new THREE.Quaternion()
  let total = 0
  for (let i = 1; i < path.length; i++) total += path[i]!.distanceTo(path[i - 1]!)
  let acc = 0
  for (let i = 0; i < path.length; i++) {
    if (i > 0) {
      acc += path[i]!.distanceTo(path[i - 1]!)
      const t1 = tan(i)
      q.setFromUnitVectors(t, t1)
      a.applyQuaternion(q)
      a.addScaledVector(t1, -a.dot(t1)).normalize()
      t = t1
    }
    const b = new THREE.Vector3().crossVectors(a, t)
    const r = rad(total > 0 ? acc / total : 0)
    const rr: THREE.Vector3[] = []
    for (let k = 0; k < sides; k++) {
      const th = rot + (k / sides) * Math.PI * 2
      rr.push(path[i]!.clone().addScaledVector(a, Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r))
    }
    rings.push(rr)
  }
  return rings
}

/** a smooth path through control points, `n` evenly spaced samples */
export function smooth(pts: V3[], n: number, tension = 0.5) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(...p)),
    false,
    'catmullrom',
    tension,
  )
  return curve.getSpacedPoints(n)
}

/**
 * a tassel, the piñata's pompom of streamers on a cone's tip: rings of long fringe, each glued round the tip and rising
 * a little before it falls, the outer ring lowest and the inner ones higher, so they fountain out over each other
 */
export function tassel(strips: Strips, top: V3, r: number, length: number, colors: string[], seed: number) {
  const rand = rng(seed)
  const T = new THREE.Vector3(...top)
  colors.forEach((c, i) => {
    const rr = r * (1 - i * 0.28)
    const rise = r * (0.2 + i * 0.22)
    const cols: Col[] = []
    const n = 12
    for (let k = 0; k <= n; k++) {
      const th = (k / n) * Math.PI * 2 + i * 0.7
      const out = new THREE.Vector3(Math.cos(th), 0, Math.sin(th))
      const nn = out.clone().add(new THREE.Vector3(0, 0.4, 0)).normalize()
      cols.push({ p: T.clone().addScaledVector(out, rr * 0.25), q: T.clone().addScaledVector(out, rr).add(new THREE.Vector3(0, rise, 0)), n: nn, nq: nn, u: (k / n) * Math.PI * 2 * rr })
    }
    fringeRow(strips, cols, { drop: length * (0.75 + i * 0.12), cut: 0.92, flare: 0.22, hang: 0.9, lift: 0.01 }, new THREE.Color(c), rand)
  })
}
