// PROTOTYPE — Horno 3, variant B (card model kit): the kit's die-cut pieces. Every part is a flat piece of printed card,
// with its print coordinates in metres (u, v across the unfolded card), its distances to the piece's cut edges (so the
// shader can draw the thin white card edge and the printed keyline inside it), and, on folded pieces, where each scored
// fold runs. From those: panels, folded polygonal tubes with a seam, mitred pipe runs, box columns, flat strips,
// lattice girders folded from cut-out strips, railings, zig-zag folded stair strips, decks with a white card rim, glue
// tabs and die-cut discs. One Kit is one merged, flat-shaded mesh (see ./print.ts for the material).
import * as THREE from 'three'

export type V3 = THREE.Vector3
export type P2 = [number, number]
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const UP = v3(0, 1, 0)
const X = v3(1, 0, 0)

/** the printed patterns (the shader's `pattern`) */
export const PR = {
  PLAIN: 0,
  STEEL: 1,
  RUST: 2,
  LOUVRE: 3,
  ROOF: 4,
  PIPE: 5,
  PAVING: 6,
  GLASS: 7,
  TAB: 8,
  EDGE: 9,
  DECK: 10,
  WHEEL: 11,
  SIGN: 12,
  BANNER: 13,
} as const

/** how a piece is printed: its ink colour, its pattern, and the width of the white card edge left round it (m) */
export interface Ink {
  color: string
  pattern: number
  margin?: number
}

type Line = [P2, P2]

function distToLine(p: P2, [a, b]: Line) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy)
  if (l < 1e-6) return Math.hypot(p[0] - a[0], p[1] - a[1])
  return Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / l
}

function newell(p: V3[]) {
  const n = v3()
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!
    const b = p[(i + 1) % p.length]!
    n.x += (a.y - b.y) * (a.z + b.z)
    n.y += (a.z - b.z) * (a.x + b.x)
    n.z += (a.x - b.x) * (a.y + b.y)
  }
  return n.normalize()
}

const colorCache = new Map<string, THREE.Color>()
function col(hex: string) {
  let c = colorCache.get(hex)
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)))
  return c
}

export interface FaceOpts {
  /** the cut edges to measure the white card edge from (card coords); default the piece's own edges (≤ 4), null none */
  edges?: Line[] | null
  /** per vertex: [distance from the facet's left fold, the facet's width] — draws the scored folds */
  folds?: P2[]
  /** the side the face should face */
  facing?: V3
  /** print tint (× the ink colour) */
  tint?: number
}

/** a merged, flat-shaded mesh of printed card pieces */
export class Kit {
  private pos: number[] = []
  private nor: number[] = []
  private rgb: number[] = []
  private uv: number[] = []
  private edge: number[] = []
  private card: number[] = []
  private rand: () => number

  constructor(seed = 1) {
    let s = seed >>> 0 || 1
    this.rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  }

  get triangles() {
    return this.pos.length / 9
  }

  /** a flat convex piece: its corners in the world (p3) and on the unfolded card (p2, metres) */
  face(p3: V3[], p2: P2[], ink: Ink, o: FaceOpts = {}) {
    const n = newell(p3)
    if (o.facing && n.dot(o.facing) < 0) {
      p3 = [...p3].reverse()
      p2 = [...p2].reverse()
      if (o.folds) o = { ...o, folds: [...o.folds].reverse() }
      n.negate()
    }
    const lines: Line[] = o.edges === undefined ? (p3.length <= 4 ? p2.map((a, i) => [a, p2[(i + 1) % p2.length]!] as Line) : []) : (o.edges ?? [])
    const d = p2.map((p) => {
      const out = [1e3, 1e3, 1e3, 1e3]
      lines.slice(0, 4).forEach((l, k) => (out[k] = distToLine(p, l)))
      return out
    })
    const c = col(ink.color)
    const t = o.tint ?? 1
    const margin = ink.margin ?? 0.05
    const e1 = v3()
    const e2 = v3()
    for (let i = 1; i + 1 < p3.length; i++) {
      const ids = [0, i, i + 1]
      e1.subVectors(p3[i]!, p3[0]!)
      e2.subVectors(p3[i + 1]!, p3[0]!)
      if (e1.cross(e2).lengthSq() < 1e-10) continue
      for (const k of ids) {
        const p = p3[k]!
        this.pos.push(p.x, p.y, p.z)
        this.nor.push(n.x, n.y, n.z)
        this.rgb.push(c.r * t, c.g * t, c.b * t)
        this.uv.push(p2[k]![0], p2[k]![1])
        this.edge.push(...d[k]!)
        const f = o.folds?.[k] ?? [0, 0]
        this.card.push(ink.pattern, f[0], f[1], margin)
      }
    }
  }

  /** a flat convex piece whose card coordinates are its own shape (u along its first edge) */
  flat(p3: V3[], ink: Ink, o: FaceOpts = {}) {
    const n = newell(p3)
    if (o.facing && n.dot(o.facing) < 0) n.negate()
    const u = p3[1]!.clone().sub(p3[0]!).normalize()
    const v = n.clone().cross(u)
    const p2 = p3.map((p) => {
      const d = p.clone().sub(p3[0]!)
      return [d.dot(u), d.dot(v)] as P2
    })
    // keep v positive so prints read the same way up
    const minV = Math.min(...p2.map((p) => p[1]))
    if (minV < -1e-6) for (const p of p2) p[1] -= minV
    this.face(p3, p2, ink, o)
  }

  /** a slight random print tint for a piece (0.94…1.06) */
  jitter(spread = 0.06) {
    return 1 - spread + this.rand() * spread * 2
  }

  /** a random number 0…1 (seeded) */
  r() {
    return this.rand()
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('cuv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.edge, 4))
    g.setAttribute('card', new THREE.Float32BufferAttribute(this.card, 4))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }

  // ── primitives ─────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * A folded polygonal card tube round a vertical axis: each band of the profile ([y, r], bottom to top) is one piece
   * wrapped round with a seam at angle `phase`, scored at every facet. `ink(band)` says how each band is printed (null
   * leaves it out). A flat step in the profile makes an annulus (a flange's top or underside).
   */
  lathe(c: V3, prof: P2[], sides: number, ink: (band: number) => Ink | null, o: { phase?: number; cap?: Ink } = {}) {
    const phase = o.phase ?? 0
    const ang = (k: number) => phase + (k / sides) * Math.PI * 2
    const at = (r: number, y: number, k: number) => v3(c.x + Math.cos(ang(k)) * r, c.y + y, c.z + Math.sin(ang(k)) * r)
    const sinS = Math.sin(Math.PI / sides)
    for (let b = 0; b + 1 < prof.length; b++) {
      const [y0, r0] = prof[b]!
      const [y1, r1] = prof[b + 1]!
      const dy = y1 - y0
      const dr = r1 - r0
      if (Math.abs(dy) < 1e-6 && Math.abs(dr) < 1e-6) continue
      const style = ink(b)
      if (!style) continue
      const ch0 = 2 * r0 * sinS
      const ch1 = 2 * r1 * sinS
      const W0 = ch0 * sides
      const W1 = ch1 * sides
      const h = Math.hypot(dr, dy)
      const off = (W0 - W1) / 2
      const edges: Line[] = [
        [[0, 0], [W0, 0]],
        [[off, h], [off + W1, h]],
        [[0, 0], [off, h]],
        [[W0, 0], [off + W1, h]],
      ]
      const tint = this.jitter(0.05)
      for (let k = 0; k < sides; k++) {
        const am = ang(k + 0.5)
        const radial = v3(Math.cos(am), 0, Math.sin(am))
        const facing = radial.multiplyScalar(dy).addScaledVector(UP, -dr)
        this.face(
          [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)],
          [[k * ch0, 0], [(k + 1) * ch0, 0], [off + (k + 1) * ch1, h], [off + k * ch1, h]],
          style,
          { edges, folds: [[0, ch0], [ch0, ch0], [ch1, ch1], [0, ch1]], facing, tint },
        )
      }
    }
    if (o.cap) {
      const [y, r] = prof[prof.length - 1]!
      if (r > 1e-3) {
        const ring = Array.from({ length: sides }, (_, k) => at(r, y, k))
        this.face(
          ring,
          ring.map((p) => [p.x - c.x, p.z - c.z] as P2),
          o.cap,
          { edges: null, facing: UP },
        )
      }
    }
  }

  /**
   * A pipe run: a polygonal card tube swept along a polyline, one piece per straight run, the runs meeting in mitred
   * joints (fillet() the corners first for elbows made of short mitred segments, as card models make them). `tabs`
   * shows the glue tabs of each joint lying on the next piece.
   */
  pipe(pts: V3[], r: number, sides: number, ink: Ink, o: { tabs?: Ink; caps?: Ink; phase?: number } = {}) {
    const n = pts.length
    if (n < 2) return
    const t: V3[] = []
    for (let i = 0; i + 1 < n; i++) t.push(pts[i + 1]!.clone().sub(pts[i]!).normalize())
    // parallel-transported frames
    const e1s: V3[] = []
    let e1 = v3().crossVectors(t[0]!, Math.abs(t[0]!.y) > 0.9 ? X : UP).normalize()
    e1.applyAxisAngle(t[0]!, o.phase ?? 0)
    e1s.push(e1.clone())
    const q = new THREE.Quaternion()
    for (let i = 1; i < t.length; i++) {
      q.setFromUnitVectors(t[i - 1]!, t[i]!)
      e1 = e1.clone().applyQuaternion(q)
      e1.addScaledVector(t[i]!, -e1.dot(t[i]!)).normalize()
      e1s.push(e1.clone())
    }
    const mitre = (j: number) => {
      if (j === 0) return t[0]!
      if (j === n - 1) return t[n - 2]!
      return t[j - 1]!.clone().add(t[j]!).normalize()
    }
    const chord = 2 * r * Math.sin(Math.PI / sides)
    const W = chord * sides
    const ringOf = (seg: number, j: number) => {
      const tt = t[seg]!
      const a = e1s[seg]!
      const b = v3().crossVectors(tt, a)
      const m = mitre(j)
      const P = pts[j]!
      return Array.from({ length: sides + 1 }, (_, k) => {
        const th = (k / sides) * Math.PI * 2
        const off = a.clone().multiplyScalar(Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r)
        const s = -off.dot(m) / tt.dot(m)
        return { p: P.clone().add(off).addScaledVector(tt, s), s, out: off.normalize() }
      })
    }
    for (let seg = 0; seg + 1 < n; seg++) {
      const len = pts[seg + 1]!.distanceTo(pts[seg]!)
      const A = ringOf(seg, seg)
      const B = ringOf(seg, seg + 1)
      const tint = this.jitter(0.05)
      for (let k = 0; k < sides; k++) {
        const p2: P2[] = [
          [k * chord, A[k]!.s],
          [(k + 1) * chord, A[k + 1]!.s],
          [(k + 1) * chord, len + B[k + 1]!.s],
          [k * chord, len + B[k]!.s],
        ]
        this.face([A[k]!.p, A[k + 1]!.p, B[k + 1]!.p, B[k]!.p], p2, ink, {
          edges: [[p2[0]!, p2[1]!], [p2[3]!, p2[2]!], [[0, 0], [0, 1]], [[W, 0], [W, 1]]],
          folds: [[0, chord], [chord, chord], [chord, chord], [0, chord]],
          facing: A[k]!.out.clone().add(A[k + 1]!.out),
          tint,
        })
        // glue tabs of the joint, on every other facet, lying on this piece's start
        if (o.tabs && seg > 0 && k % 2 === 0) {
          const lift = 1.035
          const a0 = A[k]!.p.clone().sub(pts[seg]!).multiplyScalar(lift).add(pts[seg]!)
          const a1 = A[k + 1]!.p.clone().sub(pts[seg]!).multiplyScalar(lift).add(pts[seg]!)
          const along = t[seg]!.clone().multiplyScalar(Math.min(r * 0.55, len * 0.3))
          const inset = a1.clone().sub(a0).multiplyScalar(0.18)
          this.flat([a0, a1, a1.clone().add(along).sub(inset), a0.clone().add(along).add(inset)], o.tabs, { facing: A[k]!.out })
        }
      }
    }
    if (o.caps) {
      for (const [seg, j, dir] of [[0, 0, -1], [n - 2, n - 1, 1]] as const) {
        const ring = ringOf(seg, j).slice(0, sides).map((x) => x.p)
        this.face(ring, ring.map((_, k) => [Math.cos((k / sides) * Math.PI * 2) * r, Math.sin((k / sides) * Math.PI * 2) * r] as P2), o.caps, {
          edges: null,
          facing: t[seg]!.clone().multiplyScalar(dir),
        })
      }
    }
  }

  /** a box column or beam from a to b, w × d, each side its own card panel (so its corners show the white edge) */
  box(a: V3, b: V3, w: number, d: number, ink: Ink, o: { up?: V3; caps?: boolean; tint?: number } = {}) {
    const t = b.clone().sub(a).normalize()
    const e1 = v3().crossVectors(t, o.up ?? (Math.abs(t.y) > 0.9 ? X : UP)).normalize()
    const e2 = v3().crossVectors(e1, t).normalize()
    const cs = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([i, j]) => e1.clone().multiplyScalar((i! * w) / 2).addScaledVector(e2, (j! * d) / 2))
    const tint = o.tint ?? this.jitter(0.05)
    for (let k = 0; k < 4; k++) {
      const c0 = cs[k]!
      const c1 = cs[(k + 1) % 4]!
      const facing = c0.clone().add(c1)
      this.flat([a.clone().add(c0), a.clone().add(c1), b.clone().add(c1), b.clone().add(c0)], ink, { facing, tint })
    }
    if (o.caps !== false) {
      this.flat(cs.map((c) => b.clone().add(c)), ink, { facing: t, tint })
      this.flat(cs.map((c) => a.clone().add(c)), ink, { facing: t.clone().negate(), tint })
    }
  }

  /** a flat bar of card from a to b, `w` wide, facing n */
  strip(a: V3, b: V3, w: number, n: V3, ink: Ink, tint?: number) {
    const t = b.clone().sub(a).normalize()
    const side = v3().crossVectors(t, n).normalize().multiplyScalar(w / 2)
    this.flat([a.clone().sub(side), a.clone().add(side), b.clone().add(side), b.clone().sub(side)], ink, { facing: n, tint })
  }

  /**
   * A lattice girder folded from cut-out card strips: four chords (box strips) along a → b (the girder's top-centre
   * line), and on the two sides and the bottom a Warren lattice of flat strips, bay by bay; the top is either a plate
   * (a deck, printed) or lattice too. `side` is the girder's width direction; it hangs `depth` below the line.
   */
  girder(
    a: V3,
    b: V3,
    side: V3,
    width: number,
    depth: number,
    bay: number,
    ink: Ink,
    o: { top?: Ink | 'lattice' | 'none'; chord?: number; bar?: number } = {},
  ) {
    const t = b.clone().sub(a)
    const len = t.length()
    t.normalize()
    const s = side.clone().addScaledVector(t, -side.dot(t)).normalize()
    let nUp = v3().crossVectors(s, t).normalize()
    if (nUp.y < 0) nUp.negate()
    const ch = o.chord ?? 0.4
    const bar = o.bar ?? 0.28
    const corner = (i: number, j: number) =>
      s.clone().multiplyScalar(i * (width / 2 - ch / 2)).addScaledVector(nUp, j === 0 ? -ch / 2 : -depth + ch / 2)
    const tint = this.jitter(0.05)
    for (const [i, j] of [[1, 0], [-1, 0], [1, 1], [-1, 1]] as const) {
      const c = corner(i, j)
      this.box(a.clone().add(c), b.clone().add(c), ch, ch, ink, { up: nUp, tint })
    }
    const bays = Math.max(1, Math.round(len / bay))
    const P = (f: number, i: number, j: number) => a.clone().addScaledVector(t, (f / bays) * len).add(corner(i, j))
    const lattice = (p: (f: number, k: 0 | 1) => V3, n: V3) => {
      for (let f = 0; f <= bays; f++) this.strip(p(f, 0), p(f, 1), bar, n, ink, tint)
      for (let f = 0; f < bays; f++) this.strip(f % 2 ? p(f, 0) : p(f, 1), f % 2 ? p(f + 1, 1) : p(f + 1, 0), bar, n, ink, tint)
    }
    // the sides
    lattice((f, k) => P(f, 1, k), s)
    lattice((f, k) => P(f, -1, k), s.clone().negate())
    // the bottom
    lattice((f, k) => P(f, k ? -1 : 1, 1), nUp.clone().negate())
    if (o.top === 'lattice') lattice((f, k) => P(f, k ? -1 : 1, 0), nUp)
    else if (o.top && o.top !== 'none') {
      const hw = s.clone().multiplyScalar(width / 2)
      this.flat([a.clone().sub(hw), a.clone().add(hw), b.clone().add(hw), b.clone().sub(hw)], o.top, { facing: nUp })
    }
  }

  /**
   * A railing die-cut from one strip of card: top rail, mid rail, toe board and posts, standing on the polyline `pts`
   * (at deck level; may slope, for stairs).
   */
  railing(pts: V3[], ink: Ink, o: { closed?: boolean; h?: number; gap?: number } = {}) {
    const h = o.h ?? 1.1
    const gap = o.gap ?? 1.8
    const segs = pts.length - (o.closed ? 0 : 1)
    const tint = this.jitter(0.04)
    for (let i = 0; i < segs; i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % pts.length]!
      const d = b.clone().sub(a)
      const horiz = v3(d.x, 0, d.z)
      if (horiz.lengthSq() < 1e-6) continue
      const n = v3(-horiz.z, 0, horiz.x).normalize()
      for (const [y, w] of [[h - 0.06, 0.12], [h * 0.52, 0.08], [0.09, 0.16]] as const) {
        this.strip(a.clone().setY(a.y + y), b.clone().setY(b.y + y), w, n, ink, tint)
      }
      const len = horiz.length()
      const posts = Math.max(1, Math.round(len / gap))
      const last = !o.closed && i === segs - 1 ? posts : posts - 1
      for (let k = 0; k <= last; k++) {
        const p = a.clone().lerp(b, k / posts)
        this.strip(p, p.clone().setY(p.y + h), 0.08, n, ink, tint)
      }
    }
  }

  /**
   * A stair flight folded from one zig-zag strip of card (treads and risers, scored at every fold), with its two
   * stringers and handrails: from a (bottom, centre) to b (top, centre).
   */
  flight(a: V3, b: V3, width: number, ink: Ink, steel: Ink, rail: Ink) {
    const dh = v3(b.x - a.x, 0, b.z - a.z)
    const run = dh.length()
    dh.normalize()
    const rise = b.y - a.y
    const n = Math.max(2, Math.round(rise / 0.26))
    const td = run / n
    const rh = rise / n
    const side = v3().crossVectors(dh, UP).normalize().multiplyScalar(width / 2)
    const W = width
    let v = 0
    const edges = (v0: number, v1: number): Line[] => [[[0, v0], [0, v1]], [[W, v0], [W, v1]]]
    for (let k = 0; k < n; k++) {
      const p = a.clone().addScaledVector(dh, k * td).setY(a.y + k * rh)
      const q = p.clone().setY(p.y + rh)
      this.face([p.clone().sub(side), p.clone().add(side), q.clone().add(side), q.clone().sub(side)], [[0, v], [W, v], [W, v + rh], [0, v + rh]], ink, {
        edges: edges(v, v + rh),
        folds: [[0, rh], [0, rh], [rh, rh], [rh, rh]].map(([f, w]) => [f, w] as P2),
        facing: dh.clone().negate(),
      })
      v += rh
      const r2 = q.clone().addScaledVector(dh, td)
      this.face([q.clone().sub(side), q.clone().add(side), r2.clone().add(side), r2.clone().sub(side)], [[0, v], [W, v], [W, v + td], [0, v + td]], ink, {
        edges: edges(v, v + td),
        folds: [[0, td], [0, td], [td, td], [td, td]].map(([f, w]) => [f, w] as P2),
        facing: UP,
      })
      v += td
    }
    for (const sgn of [1, -1]) {
      const sd = side.clone().multiplyScalar(sgn * 1.04)
      const a0 = a.clone().add(sd)
      const b0 = b.clone().add(sd)
      this.flat(
        [a0.clone().setY(a0.y - 0.35), b0.clone().setY(b0.y - 0.35), b0.clone().setY(b0.y + 0.2), a0.clone().setY(a0.y + 0.2)],
        steel,
        { facing: sd },
      )
      this.railing([a0.clone().setY(a0.y + rh * 0.5), b0], rail, { h: 1.0, gap: 2.2 })
    }
  }

  /**
   * A deck: a flat card polygon (x, z) at height y, `thick` deep, with holes, its top printed and its cut rim white.
   * Convex outlines and holes.
   */
  deck(outline: P2[], holes: P2[][], y: number, thick: number, top: Ink, rim: Ink) {
    const tri = THREE.ShapeUtils.triangulateShape(
      outline.map(([x, z]) => new THREE.Vector2(x, z)),
      holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
    )
    const all = [...outline, ...holes.flat()]
    const tint = this.jitter(0.05)
    for (const t of tri) {
      const ps = t.map((i) => all[i]!)
      this.face(ps.map(([x, z]) => v3(x, y, z)), ps, top, { edges: null, facing: UP, tint })
      this.face(ps.map(([x, z]) => v3(x, y - thick, z)), ps, top, { edges: null, facing: UP.clone().negate(), tint: tint * 0.8 })
    }
    const rimOf = (ps: P2[], outward: boolean) => {
      let area = 0
      ps.forEach((p, i) => {
        const q = ps[(i + 1) % ps.length]!
        area += p[0] * q[1] - q[0] * p[1]
      })
      const sgn = (area > 0 ? 1 : -1) * (outward ? 1 : -1)
      ps.forEach((p, i) => {
        const q = ps[(i + 1) % ps.length]!
        const out = v3((q[1] - p[1]) * sgn, 0, -(q[0] - p[0]) * sgn)
        this.flat([v3(p[0], y - thick, p[1]), v3(q[0], y - thick, q[1]), v3(q[0], y, q[1]), v3(p[0], y, p[1])], rim, { facing: out })
      })
    }
    rimOf(outline, true)
    for (const h of holes) rimOf(h, false)
  }

  /** a glue tab: a trapezoid of unprinted card folded out from the root a–b, `len` long in direction `out` */
  tab(a: V3, b: V3, out: V3, len: number, ink: Ink, facing: V3) {
    const o = out.clone().normalize().multiplyScalar(len)
    const inset = b.clone().sub(a).multiplyScalar(0.2)
    this.flat([a, b, b.clone().add(o).sub(inset), a.clone().add(o).add(inset)], ink, { facing })
  }

  /** a ring of glue tabs splayed out from a tube's foot (radius r at c), drooping `droop` over their length */
  tabRing(c: V3, r: number, sides: number, len: number, ink: Ink, o: { phase?: number; droop?: number; every?: number } = {}) {
    const every = o.every ?? 1
    for (let k = 0; k < sides; k += every) {
      const a0 = (o.phase ?? 0) + (k / sides) * Math.PI * 2
      const a1 = (o.phase ?? 0) + ((k + 1) / sides) * Math.PI * 2
      const p = v3(c.x + Math.cos(a0) * r, c.y, c.z + Math.sin(a0) * r)
      const q = v3(c.x + Math.cos(a1) * r, c.y, c.z + Math.sin(a1) * r)
      const am = (a0 + a1) / 2
      const out = v3(Math.cos(am), -(o.droop ?? 0), Math.sin(am))
      this.tab(p, q, out, len, ink, UP)
    }
  }

  /** four glue tabs splayed from a w × d column foot at p, on the surface at p.y */
  footTabs(p: V3, w: number, d: number, len: number, ink: Ink) {
    const y = p.y + 0.02
    const c = [
      v3(p.x - w / 2, y, p.z - d / 2),
      v3(p.x + w / 2, y, p.z - d / 2),
      v3(p.x + w / 2, y, p.z + d / 2),
      v3(p.x - w / 2, y, p.z + d / 2),
    ]
    for (let k = 0; k < 4; k++) {
      const a = c[k]!
      const b = c[(k + 1) % 4]!
      const mid = a.clone().add(b).multiplyScalar(0.5)
      this.tab(a, b, mid.sub(p).setY(0), len, ink, UP)
    }
  }

  /** a die-cut disc (a sheave, a valve wheel), facing n; its card coords are unit (for the WHEEL print) */
  disc(c: V3, n: V3, r: number, sides: number, ink: Ink) {
    const a = v3().crossVectors(n, Math.abs(n.y) > 0.9 ? X : UP).normalize()
    const b = v3().crossVectors(n, a).normalize()
    const ring = Array.from({ length: sides }, (_, k) => {
      const th = (k / sides) * Math.PI * 2
      return c.clone().addScaledVector(a, Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r)
    })
    this.face(ring, ring.map((_, k) => [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)] as P2), ink, { edges: null, facing: n })
  }

  /**
   * A loft through rings of equal count (each ring a closed loop): every facet between two rings is its own panel of
   * card (a wall panel, a roof panel), so the hips and corners show the white card edge.
   */
  loft(rings: V3[][], ink: (band: number, facet: number) => Ink | null, facing: (band: number, facet: number) => V3) {
    for (let b = 0; b + 1 < rings.length; b++) {
      const R0 = rings[b]!
      const R1 = rings[b + 1]!
      for (let k = 0; k < R0.length; k++) {
        const style = ink(b, k)
        if (!style) continue
        const p0 = R0[k]!
        const p1 = R0[(k + 1) % R0.length]!
        const q1 = R1[(k + 1) % R1.length]!
        const q0 = R1[k]!
        this.flat([p0, p1, q1, q0], style, { facing: facing(b, k) })
      }
    }
  }
}

/** rounds a polyline's corners into elbows of `steps` short straight runs (a card model's mitred elbow) */
export function fillet(pts: V3[], radius: number, steps = 3) {
  if (pts.length < 3) return pts.map((p) => p.clone())
  const out: V3[] = [pts[0]!.clone()]
  for (let i = 1; i + 1 < pts.length; i++) {
    const A = pts[i - 1]!
    const B = pts[i]!
    const C = pts[i + 1]!
    const u = A.clone().sub(B)
    const w = C.clone().sub(B)
    const lu = u.length()
    const lw = w.length()
    u.normalize()
    w.normalize()
    const phi = Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1))
    if (phi > Math.PI - 1e-3) {
      out.push(B.clone())
      continue
    }
    const d = Math.min(radius / Math.tan(phi / 2), lu * 0.45, lw * 0.45)
    const P1 = B.clone().addScaledVector(u, d)
    const P2 = B.clone().addScaledVector(w, d)
    for (let j = 0; j <= steps; j++) {
      const s = j / steps
      // quadratic Bézier P1 → B → P2
      out.push(
        P1.clone()
          .multiplyScalar((1 - s) * (1 - s))
          .addScaledVector(B, 2 * s * (1 - s))
          .addScaledVector(P2, s * s),
      )
    }
  }
  out.push(pts[pts.length - 1]!.clone())
  return out
}
