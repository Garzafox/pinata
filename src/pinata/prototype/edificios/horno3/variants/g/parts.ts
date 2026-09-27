// PROTOTYPE — variant G's building pieces, each made the piñata maker's way: a platform (its fascia wrapped in a row of
// fringe, a paper deck, a railing of wound sticks), a railing along any outline, a stair flight, a box truss (chords,
// posts and braces, all wound sticks), a hipped house and a banner. They draw into the shared Strips / Body / Members,
// so a whole building stays three meshes.
import * as THREE from 'three'
import { Body, type Col, Loft, Strips, type V3, circum, fringeRow, ring, rng, wrapLoft } from './loft'
import { Members } from './spiral'

export interface Kit {
  strips: Strips
  body: Body
  members: Members
}

export const newKit = (): Kit => ({ strips: new Strips(), body: new Body(), members: new Members() })

const vec = (v: V3 | THREE.Vector3) => (v instanceof THREE.Vector3 ? v.clone() : new THREE.Vector3(...v))

// ── railing ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RailLook {
  color: string
  height?: number
  /** most distance between posts */
  gap?: number
  r?: number
}

/** a railing along a polyline (closed: back to the start): posts, a top rail and a mid rail */
export function railing(kit: Kit, pts: THREE.Vector3[], closed: boolean, look: RailLook) {
  const h = look.height ?? 1.15
  const r = look.r ?? 0.075
  const gap = look.gap ?? 2.4
  const up = new THREE.Vector3(0, 1, 0)
  const edges = closed ? pts.length : pts.length - 1
  for (let k = 0; k < edges; k++) {
    const a = pts[k]!
    const b = pts[(k + 1) % pts.length]!
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / gap))
    for (let j = 0; j < n; j++) {
      const p = a.clone().lerp(b, j / n)
      kit.members.add(p, p.clone().addScaledVector(up, h), r, look.color, { sides: 5, width: 0.16 })
    }
    if (!closed && k === edges - 1) kit.members.add(b, b.clone().addScaledVector(up, h), r, look.color, { sides: 5, width: 0.16 })
    kit.members.add(a.clone().addScaledVector(up, h), b.clone().addScaledVector(up, h), r * 1.1, look.color, { sides: 5, width: 0.18 })
    kit.members.add(a.clone().addScaledVector(up, h * 0.5), b.clone().addScaledVector(up, h * 0.5), r * 0.8, look.color, { sides: 4, width: 0.16 })
  }
}

// ── platform ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface PlatformSpec {
  /** centre (x, z) and deck height */
  c: [number, number]
  y: number
  sides: number
  /** the flat sides' distance from the centre */
  apothem: number
  /** the hole round whatever it rings (apothem; 0: a solid deck) */
  hole: number
  thick?: number
  fascia: string[]
  deck: string
  rail: string
  seed: number
}

/** a platform: a fringed fascia, a paper deck (and underside), a railing round its edge */
export function platform(kit: Kit, s: PlatformSpec) {
  const thick = s.thick ?? 0.9
  const rot = s.sides === 4 ? Math.PI / 4 : Math.PI / s.sides
  const R = circum(s.apothem, s.sides)
  const outerTop = ring([s.c[0], s.y, s.c[1]], R, R, s.sides, rot)
  const outerBot = ring([s.c[0], s.y - thick, s.c[1]], R, R, s.sides, rot)
  // the fascia: one row, its fringe hanging a little below the deck
  wrapLoft(kit.strips, kit.body, new Loft([outerBot, outerTop], true), {
    pitch: thick,
    seg: 2.5,
    drop: thick * 1.55,
    cut: 0.58,
    flare: 0.3,
    hang: 0.6,
    lift: 0.05,
    vr: 3,
    sharp: true,
    palette: s.fascia,
    body: s.fascia[0]!,
    sink: 0.02,
    from: thick,
    seed: s.seed,
  })
  // the deck and its underside (paper, no rows)
  const hr = s.hole > 0 ? circum(s.hole, s.sides) : 0.01
  const innerTop = ring([s.c[0], s.y, s.c[1]], hr, hr, s.sides, rot)
  const innerBot = ring([s.c[0], s.y - thick, s.c[1]], hr, hr, s.sides, rot)
  const none = () => false
  const flat = { pitch: 1, seg: 9, drop: 1, cut: 0.5, flare: 0, hang: 0, lift: 0, palette: s.fascia, sink: 0, only: none, seed: 0 }
  wrapLoft(kit.strips, kit.body, new Loft([outerTop, innerTop], true), { ...flat, body: s.deck })
  wrapLoft(kit.strips, kit.body, new Loft([outerBot, innerBot], true), { ...flat, body: new THREE.Color(s.deck).multiplyScalar(0.6).getStyle() })
  // the railing, a little in from the edge
  const Ri = circum(s.apothem - 0.2, s.sides)
  railing(kit, ring([s.c[0], s.y, s.c[1]], Ri, Ri, s.sides, rot), true, { color: s.rail })
  return { R, rot }
}

// ── stair flight ──────────────────────────────────────────────────────────────────────────────────────────────────

/** a straight flight from a (bottom) to b (top): two stringers, treads, handrails on both sides */
export function stair(kit: Kit, a: V3, b: V3, { width = 1.3, color = '#c9642c', tread = '#8c4a28' } = {}) {
  const A = vec(a)
  const B = vec(b)
  const up = new THREE.Vector3(0, 1, 0)
  const d = B.clone().sub(A).setY(0).normalize()
  const side = new THREE.Vector3().crossVectors(d, up).normalize()
  const rise = B.y - A.y
  const n = Math.max(2, Math.round(rise / 0.3))
  const run = A.clone().setY(0).distanceTo(B.clone().setY(0))
  for (const sgn of [-1, 1]) {
    const o = side.clone().multiplyScalar((sgn * width) / 2)
    kit.members.add(A.clone().add(o), B.clone().add(o), 0.1, color, { sides: 4, width: 0.2 })
    kit.members.add(A.clone().add(o).addScaledVector(up, 1.05), B.clone().add(o).addScaledVector(up, 1.05), 0.065, color, { sides: 5, width: 0.16 })
    for (const t of [0, 0.5, 1]) {
      const p = A.clone().lerp(B, t).add(o)
      kit.members.add(p, p.clone().addScaledVector(up, 1.05), 0.06, color, { sides: 4, width: 0.16 })
    }
  }
  const hd = d.clone().multiplyScalar(Math.min(0.2, run / n / 2))
  const hs = side.clone().multiplyScalar(width / 2)
  for (let i = 1; i < n; i++) {
    const p = A.clone().lerp(B, i / n)
    kit.body.box(p, hd, [0, 0.04, 0], hs, tread)
  }
}

// ── box truss ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface TrussSpec {
  /** the bottom chords' mid-line, from its base to its top */
  a: V3
  b: V3
  width: number
  depth: number
  panel: number
  chordR: number
  webR: number
  color: string
}

/** a box truss: four chords, and at every panel point posts, cross beams and alternating diagonals */
export function truss(kit: Kit, s: TrussSpec) {
  const A = vec(s.a)
  const B = vec(s.b)
  const e = B.clone().sub(A)
  const len = e.length()
  e.normalize()
  const w = new THREE.Vector3().crossVectors(e, new THREE.Vector3(0, 1, 0)).normalize()
  const n = new THREE.Vector3().crossVectors(w, e).normalize()
  const at = (t: number, sw: number, top: number) => A.clone().addScaledVector(e, t * len).addScaledVector(w, (sw * s.width) / 2).addScaledVector(n, top * s.depth)
  const m = kit.members
  const c = s.color
  for (const sw of [-1, 1]) for (const top of [0, 1]) m.add(at(0, sw, top), at(1, sw, top), s.chordR, c, { width: 0.45 })
  const panels = Math.max(1, Math.round(len / s.panel))
  for (let i = 0; i <= panels; i++) {
    const t = i / panels
    for (const sw of [-1, 1]) m.add(at(t, sw, 0), at(t, sw, 1), s.webR, c)
    m.add(at(t, -1, 0), at(t, 1, 0), s.webR, c)
    m.add(at(t, -1, 1), at(t, 1, 1), s.webR, c)
    if (i < panels) {
      const t1 = (i + 1) / panels
      const flip = i % 2 === 0
      for (const sw of [-1, 1]) m.add(at(flip ? t : t1, sw, 0), at(flip ? t1 : t, sw, 1), s.webR * 0.85, c)
      m.add(at(t, flip ? -1 : 1, 1), at(t1, flip ? 1 : -1, 1), s.webR * 0.8, c)
    }
  }
  return { e, w, n, len, at }
}

// ── a hipped house (walls in rows, a hipped roof in rows) ─────────────────────────────────────────────────────────

export function house(kit: Kit, c: V3, hx: number, hz: number, wallH: number, roofH: number, look: { walls: string[]; roof: string[]; seed: number }) {
  const rect = (y: number, ax: number, az: number) => {
    const r = [
      [ax, az],
      [-ax, az],
      [-ax, -az],
      [ax, -az],
    ]
    return r.map(([x, z]) => new THREE.Vector3(c[0] + x!, c[1] + y, c[2] + z!))
  }
  const base = { cut: 0.6, flare: 0.32, hang: 0.4, lift: 0.04, vr: 3 as const, seg: 2.5, sharp: true }
  wrapLoft(kit.strips, kit.body, new Loft([rect(0, hx, hz), rect(wallH, hx, hz)], true), { ...base, pitch: 0.9, drop: 1.4, palette: look.walls, body: look.walls[0]!, seed: look.seed })
  const ridge = Math.max(0.01, hx - hz)
  wrapLoft(kit.strips, kit.body, new Loft([rect(wallH, hx + 0.5, hz + 0.5), rect(wallH + roofH, ridge, 0.01)], true), {
    ...base,
    pitch: 0.9,
    drop: 1.4,
    palette: look.roof,
    body: look.roof[0]!,
    seed: look.seed + 1,
  })
}

// ── a banner: a sheet of tissue hung flat on a wall, fringed at its foot ──────────────────────────────────────────

export function banner(kit: Kit, top: THREE.Vector3, along: THREE.Vector3, normal: THREE.Vector3, width: number, height: number, color: string, seed: number) {
  const cols: Col[] = []
  const n = 4
  for (let k = 0; k <= n; k++) {
    const p = top.clone().addScaledVector(along, (k / n - 0.5) * width)
    cols.push({ p, q: p.clone().add(new THREE.Vector3(0, -height * 0.8, 0)), n: normal, nq: normal, u: (k / n) * width })
  }
  fringeRow(kit.strips, cols, { drop: height, cut: 0.2, flare: 0.25, hang: 0.3, lift: 0, vr: 3, even: true }, new THREE.Color(color), rng(seed))
}
