// PROTOTYPE — Horno 3, variant J (Maqueta de cartulina): the kit of printed card pieces. A lean cousin of B's kit
// (../b/card.ts): every piece is a flat card polygon carrying its print coordinates in metres (cuv), its distances to its
// cut edges (so the shader draws the dark keyline and the thin white card edge), its ink and pattern, and an alpha-atlas
// coordinate (uv) for the die-cut pieces: lattice girders, railings, X-bracing and ladders are single flat panels whose
// openwork is cut by the atlas (./print.ts), so the steel costs two triangles a face and its shadows still have holes.
// One JKit is one merged, flat-shaded mesh. Every vertex also carries the landmark effects' tags (aPart / aRole,
// ../../../fx/tag.ts): the kit stamps each piece with the part and role set by `tag` / `as` (see ./kinds.ts's buildPart).
import * as THREE from 'three'
import { FX_PART, FX_ROLE } from '../../../fx/tag'

export type V3 = THREE.Vector3
export type P2 = [number, number]
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const UP = v3(0, 1, 0)
const X = v3(1, 0, 0)

/** the printed patterns (the shader's `pattern`) */
export const PR = {
  PLAIN: 0,
  PLATE: 1, // riveted charcoal plate: shell, stoves, stacks, dust catcher
  RUST: 2, // painted rusty steel: members, decks' rims
  LOUVRE: 3, // the hall's grey louvre cladding: wide courses in few greys, subtle slats, a glazed foot
  ROOF: 4, // standing-seam roof sheet
  PIPE: 5, // charcoal pipe with riveted ring seams
  PAVING: 6, // the plaza's square flags
  GLASS: 7, // glazing: dark frames, a printed reflection
  GRATE: 8, // deck grating
  EDGE: 9, // bare white card
  TREAD: 10, // stair treads printed on a sloped strip
  DISC: 11, // the sunflower skylight: white radial ribs over glass
  RAILS: 12, // the muro de riel: vertical rusty rails
  BANNER: 13, // a fiesta banner: its colour, a white border and a printed sun
  SOLAR: 14, // solar panels
  OFFICE: 15, // blue-grey wall with a window band
  DOOR: 16, // a red steel door
  GRASS: 17, // the planted roof
  CORR: 18, // corrugated sheet (the hoist house, the hut)
  TRACK: 19, // the skip track: two rails on sleepers
  ENTRY: 20, // the entrance pavilion: dark louvre panels over a glazed foot
  SAIL: 21, // the tensile sail: seams
  STONE: 22, // a boulder
} as const

/** the alpha atlas's rows (./print.ts): solid card, a Warren lattice, a railing, X-bracing, a ladder */
export const ROW = { SOLID: 0, WARREN: 1, RAIL: 2, XBRACE: 3, LADDER: 4 } as const
export const ROWS = 8
/** the atlas coordinate every solid piece uses */
const SOLID_UV: P2 = [0.5, 0.5 / ROWS]

/** how a piece is printed: its ink colour, its pattern, the width of the white card edge left round it (m) */
export interface Ink {
  color: string
  pattern: number
  margin?: number
  /** a pattern parameter (the shader's card.y): LOUVRE 1 = no glazed foot */
  param?: number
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
  /** the cut edges (card coords) to measure the white edge from; default the piece's own edges (≤ 4), null none */
  edges?: Line[] | null
  /** the side the face should face */
  facing?: V3
  /** print tint (× the ink colour) */
  tint?: number
  /** per vertex alpha-atlas coordinates (die-cut pieces); default solid */
  auv?: P2[]
}

/** a merged, flat-shaded mesh of printed card pieces */
export class JKit {
  private pos: number[] = []
  private nor: number[] = []
  private rgb: number[] = []
  private cuv: number[] = []
  private edge: number[] = []
  private card: number[] = []
  private auv: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  /** the landmark effects' tags (../../../fx/tag.ts) every piece added now carries: its part's index and its role's */
  part = -1
  role = 0

  /** sets the part and role the next pieces are tagged with */
  tag(part: number, role: number) {
    this.part = part
    this.role = role
  }

  /** runs `fn` with the pieces it adds tagged `role` (a rail on a rust deck is 'accent', glass is 'glass'…) */
  as(role: number, fn: () => void) {
    const was = this.role
    this.role = role
    fn()
    this.role = was
  }

  get triangles() {
    return this.pos.length / 9
  }

  /** a flat convex piece: its corners in the world (p3) and on the unfolded card (p2, metres) */
  face(p3: V3[], p2: P2[], ink: Ink, o: FaceOpts = {}) {
    const n = newell(p3)
    let auv = o.auv
    if (o.facing && n.dot(o.facing) < 0) {
      p3 = [...p3].reverse()
      p2 = [...p2].reverse()
      if (auv) auv = [...auv].reverse()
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
      e1.subVectors(p3[i]!, p3[0]!)
      e2.subVectors(p3[i + 1]!, p3[0]!)
      if (e1.cross(e2).lengthSq() < 1e-10) continue
      for (const k of [0, i, i + 1]) {
        const p = p3[k]!
        this.pos.push(p.x, p.y, p.z)
        this.nor.push(n.x, n.y, n.z)
        this.rgb.push(c.r * t, c.g * t, c.b * t)
        this.cuv.push(p2[k]![0], p2[k]![1])
        this.edge.push(...d[k]!)
        this.card.push(ink.pattern, ink.param ?? 0, 0, margin)
        const a = auv?.[k] ?? SOLID_UV
        this.auv.push(a[0], a[1])
        this.parts.push(this.part)
        this.roles.push(this.role)
      }
    }
  }

  /** a flat convex piece whose card coordinates are its own shape (u along its first edge, v up from it) */
  flat(p3: V3[], ink: Ink, o: FaceOpts = {}) {
    const n = newell(p3)
    if (o.facing && n.dot(o.facing) < 0) n.negate()
    const u = p3[1]!.clone().sub(p3[0]!).normalize()
    const v = n.clone().cross(u)
    const p2 = p3.map((p) => {
      const d = p.clone().sub(p3[0]!)
      return [d.dot(u), d.dot(v)] as P2
    })
    const minV = Math.min(...p2.map((p) => p[1]))
    if (minV < -1e-6) for (const p of p2) p[1] -= minV
    this.face(p3, p2, ink, o)
  }

  /** a wall-like quad a→b along the bottom, up to height h: card coords u along, v = height above `v0` */
  wall(a: V3, b: V3, top0: V3, top1: V3, ink: Ink, facing: V3, v0 = 0, tint?: number) {
    const L = a.distanceTo(b)
    this.face([a, b, top1, top0], [[0, a.y - v0], [L, b.y - v0], [L, top1.y - v0], [0, top0.y - v0]], ink, { facing, tint })
  }

  /**
   * A die-cut panel: the quad p0 p1 q1 q0 (p0→p1 its length, p0→q0 its height), its openwork cut by atlas row `row`,
   * one pattern repeat every `bay` metres along its length. Printed in `ink`.
   */
  cut(p0: V3, p1: V3, q1: V3, q0: V3, row: number, bay: number, ink: Ink, facing?: V3) {
    const L = p0.distanceTo(p1)
    const H = p0.distanceTo(q0)
    const n = Math.max(1, Math.round(L / bay))
    const v0 = (row + 0.02) / ROWS
    const v1 = (row + 0.98) / ROWS
    this.face([p0, p1, q1, q0], [[0, 0], [L, 0], [L, H], [0, H]], ink, {
      edges: null,
      facing,
      auv: [[0, v0], [n, v0], [n, v1], [0, v1]],
    })
  }

  // ── primitives ─────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * A folded polygonal card tube round a vertical axis at c: the profile is [r, y] bottom to top (the blueprint's);
   * each band is one piece wrapped round, printed `ink(band, wall)` (wall: steeper than 45°; null leaves it out);
   * `cap` closes the top if the profile ends open.
   */
  lathe(c: V3, prof: P2[], sides: number, ink: (band: number, wall: boolean) => Ink | null, o: { yaw?: number; cap?: Ink; tint?: number } = {}) {
    const phase = o.yaw ?? 0
    const ang = (k: number) => phase + (k / sides) * Math.PI * 2
    const at = (r: number, y: number, k: number) => v3(c.x + Math.cos(ang(k)) * r, c.y + y, c.z - Math.sin(ang(k)) * r)
    const sinS = Math.sin(Math.PI / sides)
    let vAcc = 0
    for (let b = 0; b + 1 < prof.length; b++) {
      const [r0, y0] = prof[b]!
      const [r1, y1] = prof[b + 1]!
      const dy = y1 - y0
      const dr = r1 - r0
      const h = Math.hypot(dr, dy)
      if (h < 1e-6) continue
      const style = ink(b, Math.abs(dy) > Math.abs(dr))
      const v = vAcc
      vAcc += h
      if (!style) continue
      const ch0 = 2 * r0 * sinS
      const ch1 = 2 * r1 * sinS
      const W0 = ch0 * sides
      const W1 = ch1 * sides
      const off = (W0 - W1) / 2
      const edges: Line[] = [
        [[0, v], [W0, v]],
        [[off, v + h], [off + W1, v + h]],
      ]
      const tint = o.tint ?? 1
      for (let k = 0; k < sides; k++) {
        const am = ang(k + 0.5)
        const radial = v3(Math.cos(am), 0, -Math.sin(am))
        const facing = radial.multiplyScalar(dy).addScaledVector(UP, -dr)
        const p3 = [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]
        const p2: P2[] = [[k * ch0, v], [(k + 1) * ch0, v], [off + (k + 1) * ch1, v + h], [off + k * ch1, v + h]]
        if (r1 < 1e-3) this.face([p3[0]!, p3[1]!, p3[2]!], [p2[0]!, p2[1]!, p2[2]!], style, { edges, facing, tint })
        else if (r0 < 1e-3) this.face([p3[0]!, p3[2]!, p3[3]!], [p2[0]!, p2[2]!, p2[3]!], style, { edges, facing, tint })
        else this.face(p3, p2, style, { edges, facing, tint })
      }
    }
    const [r, y] = prof[prof.length - 1]!
    if (o.cap && r > 1e-3) {
      const ring = Array.from({ length: sides }, (_, k) => at(r, y, k))
      this.face(ring, ring.map((p) => [p.x - c.x, p.z - c.z] as P2), o.cap, { edges: null, facing: UP })
    }
  }

  /**
   * A pipe: a polygonal card tube swept along a polyline, one piece per straight run, the runs meeting in mitred
   * joints (a closed one runs round and meets itself). `caps` closes the open ends.
   */
  pipe(pts: V3[], r: number, sides: number, ink: Ink, o: { closed?: boolean; caps?: Ink } = {}) {
    const closed = !!o.closed
    const P = closed ? [...pts, pts[0]!] : pts
    const n = P.length
    if (n < 2) return
    const t: V3[] = []
    for (let i = 0; i + 1 < n; i++) t.push(P[i + 1]!.clone().sub(P[i]!).normalize())
    // parallel-transported frames
    const e1s: V3[] = []
    let e1 = v3().crossVectors(t[0]!, Math.abs(t[0]!.y) > 0.9 ? X : UP).normalize()
    e1s.push(e1.clone())
    const q = new THREE.Quaternion()
    for (let i = 1; i < t.length; i++) {
      q.setFromUnitVectors(t[i - 1]!, t[i]!)
      e1 = e1.clone().applyQuaternion(q)
      e1.addScaledVector(t[i]!, -e1.dot(t[i]!)).normalize()
      e1s.push(e1.clone())
    }
    const mitre = (j: number) => {
      if (closed && (j === 0 || j === n - 1)) return t[t.length - 1]!.clone().add(t[0]!).normalize()
      if (j === 0) return t[0]!
      if (j === n - 1) return t[n - 2]!
      return t[j - 1]!.clone().add(t[j]!).normalize()
    }
    const chord = 2 * r * Math.sin(Math.PI / sides)
    const ringOf = (seg: number, j: number) => {
      const tt = t[seg]!
      const a = e1s[seg]!
      const b = v3().crossVectors(tt, a)
      const m = mitre(j)
      const p = P[j]!
      return Array.from({ length: sides + 1 }, (_, k) => {
        const th = (k / sides) * Math.PI * 2
        const off = a.clone().multiplyScalar(Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r)
        const s = -off.dot(m) / tt.dot(m)
        return { p: p.clone().add(off).addScaledVector(tt, s), s, out: off.normalize() }
      })
    }
    let vAcc = 0
    for (let seg = 0; seg + 1 < n; seg++) {
      const len = P[seg + 1]!.distanceTo(P[seg]!)
      const A = ringOf(seg, seg)
      const B = ringOf(seg, seg + 1)
      for (let k = 0; k < sides; k++) {
        const p2: P2[] = [
          [k * chord, vAcc + A[k]!.s],
          [(k + 1) * chord, vAcc + A[k + 1]!.s],
          [(k + 1) * chord, vAcc + len + B[k + 1]!.s],
          [k * chord, vAcc + len + B[k]!.s],
        ]
        this.face([A[k]!.p, A[k + 1]!.p, B[k + 1]!.p, B[k]!.p], p2, ink, {
          edges: [[p2[0]!, p2[1]!], [p2[3]!, p2[2]!]],
          facing: A[k]!.out.clone().add(A[k + 1]!.out),
        })
      }
      vAcc += len
    }
    if (o.caps && !closed) {
      for (const [seg, j, dir] of [[0, 0, -1], [n - 2, n - 1, 1]] as const) {
        const ring = ringOf(seg, j).slice(0, sides).map((x) => x.p)
        this.face(ring, ring.map((_, k) => [Math.cos((k / sides) * Math.PI * 2) * r, Math.sin((k / sides) * Math.PI * 2) * r] as P2), o.caps, {
          edges: null,
          facing: t[seg]!.clone().multiplyScalar(dir),
        })
      }
    }
  }

  /** a box member from a to b, w (along e1) × d (along e2), each side its own card panel; `sideInk` per side 0–3 */
  member(a: V3, b: V3, e1: V3, e2: V3, w: number, d: number, ink: Ink | ((side: number) => Ink), o: { caps?: boolean | Ink; tint?: number } = {}) {
    const t = b.clone().sub(a).normalize()
    const cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => e1.clone().multiplyScalar((i! * w) / 2).addScaledVector(e2, (j! * d) / 2))
    const inkOf = typeof ink === 'function' ? ink : () => ink
    for (let k = 0; k < 4; k++) {
      const c0 = cs[k]!
      const c1 = cs[(k + 1) % 4]!
      const facing = c0.clone().add(c1)
      this.flat([a.clone().add(c0), a.clone().add(c1), b.clone().add(c1), b.clone().add(c0)], inkOf(k), { facing, tint: o.tint })
    }
    if (o.caps !== false) {
      const capInk = typeof o.caps === 'object' ? o.caps : inkOf(0)
      this.flat(cs.map((c) => b.clone().add(c)), capInk, { facing: t, tint: o.tint })
      this.flat(cs.map((c) => a.clone().add(c)), capInk, { facing: t.clone().negate(), tint: o.tint })
    }
  }

  /** a flat bar of card from a to b, `w` wide, facing n */
  strip(a: V3, b: V3, w: number, n: V3, ink: Ink) {
    const t = b.clone().sub(a).normalize()
    const side = v3().crossVectors(t, n).normalize().multiplyScalar(w / 2)
    this.flat([a.clone().sub(side), a.clone().add(side), b.clone().add(side), b.clone().sub(side)], ink, { facing: n })
  }

  /**
   * A slab: a card polygon (x, z) whose top is at y, `thick` deep, its top printed in world coordinates (so paving and
   * grating line up across pieces), its underside in the same ink a shade darker, its cut rim printed `rim`.
   */
  slab(outline: P2[], y: number, thick: number, top: Ink, rim: Ink, o: { holes?: P2[][]; bottom?: boolean } = {}) {
    const holes = o.holes ?? []
    const tri = THREE.ShapeUtils.triangulateShape(
      outline.map(([x, z]) => new THREE.Vector2(x, z)),
      holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
    )
    const all = [...outline, ...holes.flat()]
    for (const t of tri) {
      const ps = t.map((i) => all[i]!)
      this.face(ps.map(([x, z]) => v3(x, y, z)), ps, top, { edges: null, facing: UP })
      if (o.bottom !== false) this.face(ps.map(([x, z]) => v3(x, y - thick, z)), ps, top, { edges: null, facing: UP.clone().negate(), tint: 0.7 })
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
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-4) return
        const out = v3((q[1] - p[1]) * sgn, 0, -(q[0] - p[0]) * sgn)
        this.flat([v3(p[0], y - thick, p[1]), v3(q[0], y - thick, q[1]), v3(q[0], y, q[1]), v3(p[0], y, p[1])], rim, { facing: out })
      })
    }
    rimOf(outline, true)
    for (const h of holes) rimOf(h, false)
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('cuv', new THREE.Float32BufferAttribute(this.cuv, 2))
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.edge, 4))
    g.setAttribute('card', new THREE.Float32BufferAttribute(this.card, 4))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.auv, 2))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}
