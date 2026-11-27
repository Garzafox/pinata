// PROTOTYPE — Oficinas Generales y Parque Acero, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind
// styler → papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic). What each kind becomes:
//   boxes      the offices' wings laid face by face: a grey plinth, white render, two ribbon windows a storey (cut into
//              ~12 m runs by piers, set 8 cm back in their reveals, on the mirror paper, role 'glass'), the coping and
//              its shadow line under the rounded parapet; the glazed entrance on the west wing's E5 front. The dugouts
//              green with a dark opening 30 cm deep (role 'glass', lit at night); the lamp frames dark steel, their
//              field faces full of pale lamps (role 'glass', the field lights)
//   vessel     the offices' rounded corner, facet by facet in the wings' look; the light towers' red masts on their
//              concrete feet, on the straight grid apart from the buildings
//   deck       the roofs' pale membrane; the solar arrays cut into rows of panels (mirror paper in aluminium frames),
//              tilted a touch to the south, with walkways between; the stands' aisle in concrete
//   slope      the seats cut into twelve rows (tread and riser) straddling the blueprint's plane, the arms' open ends
//              stepped to the ground
//   wall       the field wall green under a concrete cap; the back wall concrete, its open runs carrying the white posts
//              and their flagpoles (w03)
//   canopy     the roof sheets: pale corrugated top, red underside, red fascia
//   beam       the red columns; each front-row column carries the rafter over it (front to back under the sheet, its
//              top 4 cm into it) and a knee brace to the cantilever
// Nothing is laid over a face (no decals): openings are cut, so nothing sits coplanar. Every face is tagged with its
// part's index and role.
import type * as THREE from 'three'
import { planeY } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import type { Beam, Box, Canopy, Deck, Part, Role, Slope, V2, V3, Vessel, Wall } from '../../../kit/parts'
import { type Sheet, add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { PARTS, ROOF_U, SEC } from '../../blueprint'
import { STANDS, park } from '../../info'
import { PAINT } from './paint'

export interface Sheets {
  /** the walls, the roofs' membrane, the stands' concrete, the feet: the house mosaic */
  paper: Sheet
  /** the steel (columns, rafters, masts, lamp frames, the arrays' frames) on the kit's straight grid */
  metal: Sheet
  /** the stands' roof sheets (../l.ts gives them the corrugation) */
  roof: Sheet
  /** the windows, the doors and the solar panels: nothing is modelled behind them, so the mirror paper */
  glass: Sheet
  /** meshes with their own material (none yet: there's no lettering in the photos) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const flat = (a: V3): V3 => norm([a[0], 0, a[2]])
/** the tile yaw that squares the grid to a horizontal direction */
const yawOf = (d: V3) => Math.atan2(-d[2], d[0])
const P3 = ([x, z]: V2, y: number): V3 => [x, y, z]

// ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a geometry's triangles (it's disposed) */
function trisOf(g: THREE.BufferGeometry): [V3, V3, V3][] {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  const out: [V3, V3, V3][] = []
  for (let i = 0; i + 2 < p.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3])
  if (n !== g) n.dispose()
  g.dispose()
  return out
}

/** a part's massing pieces, each triangle in the paper (and on the sheet) `pick` chooses for it; downward faces (a slab's
 *  underside) left out with `skipDown` */
function routed(s: Sheets, p: Part, yaw: number, pick: (c: V3, n: V3) => [Sheet, Paint], skipDown = false) {
  for (const piece of piecesOf(p))
    for (const [a, b, c] of trisOf(piece.geometry)) {
      const nn = cross(sub(b, a), sub(c, a))
      const l = len(nn)
      if (l < 1e-9) continue
      const n = mul(nn, 1 / l)
      if (skipDown && n[1] < -0.9) continue
      const [sheet, paint] = pick(mul(add(add(a, b), c), 1 / 3), n)
      sheet.role(piece.role).use(paint, yaw).tri(a, b, c)
    }
  for (const sh of [s.paper, s.metal, s.roof, s.glass]) sh.role(p.role)
}
const laid = (s: Sheets, p: Part, sheet: Sheet, paint: Paint, yaw: number, skipDown = false) => routed(s, p, yaw, () => [sheet, paint], skipDown)

// ── faces cut round their openings ────────────────────────────────────────────────────────────────────────────────

/** a vertical face: its foot's middle o, along it t, out of it n, half its length, its height */
interface Face { o: V3; t: V3; n: V3; half: number; h: number }
/** an opening in a face: a…b along it, y0…y1 up it, set `depth` back, in its paper and role, on the glass sheet or not */
interface Opening { a: number; b: number; y0: number; y1: number; paint: Paint; depth: number; glass: boolean; reveal: Paint; lit?: boolean }

/** a face laid as strips between its bands' and openings' heights, the wall in its band's paper round the openings;
 *  each opening a pane set back with its four reveals */
function cutFace(s: Sheets, f: Face, bands: [number, Paint][], openings: Opening[], role: Role) {
  const yaw = yawOf(f.t)
  const P = (u: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, u), UP, y), f.n, d)
  const bandAt = (y: number) => bands.find(([top]) => y < top)?.[1] ?? bands[bands.length - 1]![1]
  const ys = [...new Set([0, f.h, ...bands.map(([t]) => t), ...openings.flatMap((o) => [o.y0, o.y1])])].filter((y) => y >= 0 && y <= f.h).sort((a, b) => a - b)
  s.paper.role(role)
  for (let k = 0; k + 1 < ys.length; k++) {
    const [y0, y1] = [ys[k]!, ys[k + 1]!]
    if (y1 - y0 < 1e-3) continue
    const ym = (y0 + y1) / 2
    const cuts = openings.filter((o) => o.y0 <= y0 + 1e-6 && o.y1 >= y1 - 1e-6).sort((a, b) => a.a - b.a)
    let u = -f.half
    const paint = bandAt(ym)
    for (const o of [...cuts, null]) {
      const e = o ? o.a : f.half
      if (e - u > 1e-3) s.paper.use(paint, yaw).face([P(u, y0), P(e, y0), P(e, y1), P(u, y1)], f.n)
      if (o) u = o.b
    }
  }
  for (const o of openings) {
    const d = -o.depth
    const sheet = o.glass ? s.glass : s.paper
    sheet.role(o.glass || o.lit ? 'glass' : role).use(o.paint, yaw).face([P(o.a, o.y0, d), P(o.b, o.y0, d), P(o.b, o.y1, d), P(o.a, o.y1, d)], f.n)
    s.paper.role(role).use(o.reveal, yaw)
    s.paper.face([P(o.a, o.y0), P(o.a, o.y1), P(o.a, o.y1, d), P(o.a, o.y0, d)], f.t)
    s.paper.face([P(o.b, o.y0), P(o.b, o.y1), P(o.b, o.y1, d), P(o.b, o.y0, d)], mul(f.t, -1))
    s.paper.face([P(o.a, o.y1), P(o.b, o.y1), P(o.b, o.y1, d), P(o.a, o.y1, d)], DOWN)
    s.paper.face([P(o.a, o.y0), P(o.b, o.y0), P(o.b, o.y0, d), P(o.a, o.y0, d)], UP)
  }
}

/** a box's four sides as faces, and its top's corners */
function boxFaces(p: Box): { faces: Face[]; top: V3[] } {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const c = p.at
  const face = (n: V3, t: V3, off: number, half: number): Face => ({ o: add(c, n, off), t, n, half, h })
  const corner = (i: number, j: number): V3 => add(add(add(c, ex, (i * sx) / 2), ez, (j * sz) / 2), UP, h)
  return {
    faces: [face(ex, ez, sx / 2, sz / 2), face(mul(ex, -1), mul(ez, -1), sx / 2, sz / 2), face(ez, mul(ex, -1), sz / 2, sx / 2), face(mul(ez, -1), ex, sz / 2, sx / 2)],
    top: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
  }
}

// ── the offices ───────────────────────────────────────────────────────────────────────────────────────────────────

/** the offices' bands by height (the plinth, the render, the shadow line and the coping under the parapet's round) */
const officeBands = (h: number): [number, Paint][] => [[0.45, PAINT.plinth], [h - 0.8, PAINT.render], [h - 0.68, PAINT.groove], [h + 1, PAINT.coping]]
/** the two storeys' ribbon windows (sill, head) */
const ROWS: V2[] = [[1.0, 2.7], [4.7, 6.4]]
const RUN = 12
const PIER = 0.9
const WINDOW = { depth: 0.08, glass: true, reveal: PAINT.reveal }

/** a face's ribbon windows: each storey's band cut into ~12 m runs by piers, 0.7 m short of the corners; the ground
 *  floor's runs stop short of the door, which goes down to the sill */
function ribbons(half: number, door?: V2): Opening[] {
  const lo = -half + 0.7
  const hi = half - 0.7
  if (hi - lo < 1.6) return []
  const n = Math.max(1, Math.round((hi - lo) / RUN))
  const w = (hi - lo - PIER * (n - 1)) / n
  const runs: V2[] = Array.from({ length: n }, (_, k) => [lo + k * (w + PIER), lo + k * (w + PIER) + w])
  const out: Opening[] = []
  ROWS.forEach(([y0, y1], i) => {
    for (const [a, b] of runs) {
      const pieces: V2[] = i === 0 && door ? [[a, Math.min(b, door[0] - PIER)], [Math.max(a, door[1] + PIER), b]] : [[a, b]]
      for (const [p, q] of pieces) if (q - p > 1.0) out.push({ a: p, b: q, y0, y1, paint: PAINT.window, ...WINDOW })
    }
  })
  if (door) out.push({ a: door[0], b: door[1], y0: 0.06, y1: 2.75, paint: PAINT.door, ...WINDOW, depth: 0.14 })
  return out
}

function officeBox(s: Sheets, p: Box) {
  const { faces, top } = boxFaces(p)
  const bands = officeBands(p.size[1])
  for (const f of faces) {
    // the entrance: on the west wing's front to E5 (the face looking west), at its middle
    const door: V2 | undefined = p.id === 'office-west' && f.n[0] < -0.9 ? [-1.8, 1.8] : undefined
    cutFace(s, f, bands, ribbons(f.half, door), p.role)
  }
  s.paper.role(p.role).use(PAINT.coping, p.yaw ?? 0).face(top, UP)
}

/** the rounded corner: each facet a face in the wings' look (one window a storey), the top a fan */
function officeCorner(s: Sheets, p: Vessel) {
  const [a0, a1] = p.sweep!
  const r = p.profile[0]![0]
  const h = p.profile[1]![1]
  const sides = p.sides ?? 6
  const pt = (a: number): V3 => [p.at[0] + r * Math.sin(a), 0, p.at[2] + r * Math.cos(a)]
  const pts = Array.from({ length: sides + 1 }, (_, k) => pt(a0 + ((a1 - a0) * k) / sides))
  const bands = officeBands(h)
  for (let k = 0; k < sides; k++) {
    const [A, B] = [pts[k]!, pts[k + 1]!]
    const half = len(sub(B, A)) / 2
    const t = norm(sub(B, A))
    const m = (a0 + ((a1 - a0) * (k + 0.5)) / sides)
    const n: V3 = [Math.sin(m), 0, Math.cos(m)]
    const opens: Opening[] = ROWS.map(([y0, y1]) => ({ a: -half + 0.18, b: half - 0.18, y0, y1, paint: PAINT.window, ...WINDOW }))
    cutFace(s, { o: lerp(A, B, 0.5), t, n, half, h }, bands, opens, p.role)
  }
  s.paper.role(p.role).use(PAINT.coping, 0).face([add(p.at, UP, h), ...pts.map((q) => add(q, UP, h))], UP)
}

/** a solar array: rows of panels across the wing (3.5 m deep, 0.5 m apart: the satellite), two columns either side of a 0.8 m walkway
 *  where the array is wider than 7 m; each panel tilted a touch to the south (from 5 cm over the roof to the array's
 *  top), its top the mirror paper, its edges the aluminium frame */
const ROW = 4.0
const GAP = 0.5
function solar(s: Sheets, p: Deck) {
  const [q0, q1, , q3] = p.outline.map((q) => P3(q, 0)) as [V3, V3, V3, V3]
  const U = sub(q1, q0)
  const V = sub(q3, q0)
  const [Lu, Lv] = [len(U), len(V)]
  const [u, v] = [mul(U, 1 / Lu), mul(V, 1 / Lv)]
  const yTop = p.y
  const yLow = p.y - p.thick + 0.05
  // the low edge on the southern side (south is +z)
  const southU = u[2] > 0
  const rows = Math.max(1, Math.floor((Lu + GAP) / ROW))
  const u0 = (Lu - (rows * ROW - GAP)) / 2
  const cols: V2[] = Lv > 7 ? [[0.2, (Lv - 0.8) / 2], [(Lv + 0.8) / 2, Lv - 0.2]] : [[0.2, Lv - 0.2]]
  const yaw = yawOf(v)
  const at = (a: number, b: number, y: number): V3 => {
    const q = add(add(q0, u, a), v, b)
    return [q[0], y, q[2]]
  }
  for (let r = 0; r < rows; r++) {
    const a = u0 + r * ROW
    const b = a + ROW - GAP
    const [ya, yb] = southU ? [yTop, yLow] : [yLow, yTop]
    for (const [c, d] of cols) {
      const top = [at(a, c, ya), at(b, c, yb), at(b, d, yb), at(a, d, ya)]
      const foot = [at(a, c, yLow - 0.05), at(b, c, yLow - 0.05), at(b, d, yLow - 0.05), at(a, d, yLow - 0.05)]
      s.glass.role(p.role).use(PAINT.solar, yaw).face(top, UP)
      s.metal.role(p.role).use(PAINT.frame, yaw)
      for (let k = 0; k < 4; k++) {
        const e = sub(top[(k + 1) % 4]!, top[k]!)
        s.metal.face([foot[k]!, foot[(k + 1) % 4]!, top[(k + 1) % 4]!, top[k]!], flat(cross(e, UP)))
      }
    }
  }
}

// ── the grandstand ────────────────────────────────────────────────────────────────────────────────────────────────

const { west: W, east: E } = STANDS
type Arm = typeof W
/** the stands' arms in the landmark's frame: their direction and outward normal (park and frame axes agree) */
const ARMS: { arm: Arm; side: 'w' | 'e'; spacing: number }[] = [
  { arm: W, side: 'w', spacing: 9.8 },
  { arm: E, side: 'e', spacing: 9.9 },
]

/** the seats cut into twelve rows: each tread level at the plane's height at its middle (the walker's plane straddles
 *  them), a riser at its front from the row below (the first from the aisle's top); the arms' open ends stepped down
 *  to the ground */
const STEPS = 12
function seats(s: Sheets, p: Slope) {
  const [f0, f1, b1, b0] = p.outline.map((q) => P3(q, 0)) as [V3, V3, V3, V3]
  const yA = planeY(p.plane, f0[0], f0[2])
  const yB = planeY(p.plane, b0[0], b0[2])
  const y = (t: number) => yA + (yB - yA) * t
  const at = (t: number, side: 0 | 1, h: number): V3 => {
    const q = side ? lerp(f1, b1, t) : lerp(f0, b0, t)
    return [q[0], h, q[2]]
  }
  const yaw = yawOf(sub(f1, f0))
  const front = flat(sub(lerp(f0, f1, 0.5), lerp(b0, b1, 0.5)))
  for (let k = 0; k < STEPS; k++) {
    const [t0, t1] = [k / STEPS, (k + 1) / STEPS]
    const yt = y((k + 0.5) / STEPS)
    const yr = k === 0 ? SEC.aisleY : y((k - 0.5) / STEPS)
    s.paper.role(p.role).use(PAINT.tread, yaw).face([at(t0, 0, yt), at(t0, 1, yt), at(t1, 1, yt), at(t1, 0, yt)], UP)
    s.paper.use(PAINT.riser, yaw).face([at(t0, 0, yr), at(t0, 1, yr), at(t0, 1, yt), at(t0, 0, yt)], front)
  }
  // the open ends: the west arm's outer edge is its outline's f0–b0, the east arm's f1–b1
  const end: 0 | 1 | null = p.id === 'stands-seats-w' ? 0 : p.id === 'stands-seats-e' ? 1 : null
  if (end === null) return
  const out = flat(end === 0 ? sub(f0, f1) : sub(f1, f0))
  s.paper.role('concrete').use(PAINT.concrete, yawOf(front))
  for (let k = 0; k < STEPS; k++) {
    const [t0, t1] = [k / STEPS, (k + 1) / STEPS]
    const yt = y((k + 0.5) / STEPS)
    s.paper.face([at(t0, end, 0), at(t1, end, 0), at(t1, end, yt), at(t0, end, yt)], out)
  }
  s.paper.role(p.role)
}

/** the back wall; on the arms' open runs, the white posts every ~9.9 m from the arm's end (w03: two on the first-base
 *  arm past its roof, four on the third-base arm), 0.5 m square, rising 2.2 m from 0.3 m down in the wall, each with a
 *  thin flagpole 2.6 m over it */
function backWall(s: Sheets, p: Wall) {
  const along = norm(P3([p.to[0] - p.from[0], p.to[1] - p.from[1]], 0))
  laid(s, p, s.paper, PAINT.concrete, yawOf(along))
  const length = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
  if (length < 30) return
  const own = ARMS.find(({ arm }) => Math.abs(dot(along, [arm.d[0], 0, arm.d[1]])) > 0.99)
  if (!own) return
  const { arm, side, spacing } = own
  const mid: V2 = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2]
  // the wall's offset out from the front line, from its middle (park coordinates: the frame is only shifted)
  const T = park(arm.T)
  const vOut = (mid[0] - T[0]) * arm.out[0] + (mid[1] - T[1]) * arm.out[1]
  s.paper.use(PAINT.post, yawOf(along))
  for (let u = arm.len - 0.6; u > ROOF_U[side] + 1; u -= spacing) {
    const q = park(arm.at(u, vOut))
    s.paper.bar(P3(q, p.height - 0.3), P3(q, p.height + 2.2), 0.5, 0.5, [arm.d[0], 0, arm.d[1]])
    s.metal.role(p.role).use(PAINT.post, 0).bar(P3(q, p.height + 2.1), P3(q, p.height + 4.8), 0.07, 0.07)
  }
  s.metal.role(p.role)
}

/** a dugout: green, its field face cut by a dark opening 30 cm deep (role 'glass': lit at night); the face against the
 *  field wall is never seen */
function dugout(s: Sheets, p: Box) {
  const { arm } = ARMS.find(({ side }) => p.id.endsWith(`-${side}`))!
  const out: V3 = [arm.out[0], 0, arm.out[1]]
  const { faces, top } = boxFaces(p)
  for (const f of faces) {
    if (dot(f.n, out) > 0.9) continue
    const field = dot(f.n, out) < -0.9
    const opens: Opening[] = field ? [{ a: -f.half + 0.5, b: f.half - 0.5, y0: 0.18, y1: f.h - 0.2, paint: PAINT.dugout, depth: 0.3, glass: false, reveal: PAINT.dugout, lit: true }] : []
    cutFace(s, f, [[99, PAINT.green]], opens, p.role)
  }
  s.paper.role(p.role).use(PAINT.green, p.yaw ?? 0).face(top, UP)
}

/** where the first-base arm's cream sheet gives way to the grey extension (m from the corner's tangent point) */
export const CREAM_U = 16
/** a roof sheet: its pale corrugated top and red underside on the roof sheet, its edges the red fascia */
function roofSheet(s: Sheets, p: Canopy) {
  const cs: [V3, V3, V3, V3] = [...p.corners]
  // the level edge (the front's), for the tile frame: the corrugation's ribs run down the slope, across it
  const yaw = yawOf(flat(sub(cs[1], cs[0])))
  const down: V3 = [0, -p.thick, 0]
  const bot = cs.map((c) => add(c, down))
  const mid = mul(cs.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 0.25)
  if (p.id === 'roof-w') {
    // the first-base arm's sheet: the cream top over its first 16 m from the corner, then the extension's grey
    // galvanised top (w01, the satellite; w02 and w03 show the same roof from below to u ≈ 38)
    const k = CREAM_U / ROOF_U.w
    const m1 = lerp(cs[1], cs[0], k)
    const m2 = lerp(cs[2], cs[3], k)
    s.roof.use(PAINT.roofTop, yaw, 1).face([m1, cs[1], cs[2], m2], UP)
    s.roof.use(PAINT.roofGrey, yaw, 1).face([cs[0], m1, m2, cs[3]], UP)
  } else s.roof.use(PAINT.roofTop, yaw, 1).face(cs, UP)
  s.roof.use(PAINT.roofUnder, yaw, 1).face(bot, DOWN)
  // the front and back edges the red fascia; the side edges, where the sheets lap, the top's pale (no red seam across
  // the roof)
  for (let k = 0; k < 4; k++) {
    const e = mul(add(cs[k]!, cs[(k + 1) % 4]!), 0.5)
    const sheet = k % 2 === 0 ? s.metal : s.paper
    sheet.role(p.role).use(k % 2 === 0 ? PAINT.red : PAINT.roofTop, yaw).face([cs[k]!, cs[(k + 1) % 4]!, bot[(k + 1) % 4]!, bot[k]!], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
}

/** the parts by id (a front column finds its back partner) */
const BY_ID = new Map(PARTS.map((p) => [p.id, p]))

/** a red column; a front-row one (v 8.5) carries the rafter over its line, from 1.2 to 18.2 m out (inside the sheet's
 *  front and back edges, the corner's chords too), its top 4 cm up into the sheet, and a knee brace from 2.6 m down the
 *  column to the rafter 3.5 m forward */
function column(s: Sheets, p: Beam) {
  laid(s, p, s.metal, PAINT.red, 0)
  if (!p.id.endsWith('-8.5')) return
  const back = BY_ID.get(p.id.replace(/-8\.5$/, '-16.5'))
  if (!back || back.kind !== 'beam') return
  const dir = flat(sub(back.from, p.from))
  const yA = p.to[1]
  const slope = (back.to[1] - yA) / 8
  const D = 0.45
  const on = (v: number): V3 => add([p.from[0], yA + slope * (v - 8.5) + 0.04 - D / 2, p.from[2]], dir, v - 8.5)
  s.metal.role(p.role).use(PAINT.red, yawOf(dir))
  s.metal.bar(on(1.2), on(18.2), 0.22, D)
  s.metal.bar([p.from[0], yA - 2.6, p.from[2]], on(5.0), 0.16, 0.16)
}

// ── the light towers ──────────────────────────────────────────────────────────────────────────────────────────────

/** the field's middle in the frame (the blueprint's FIELD) */
const FIELD = park([417, -37])

function mast(s: Sheets, p: Vessel) {
  routed(s, p, 0, (c) => (c[1] < p.at[1] + 0.85 ? [s.paper, PAINT.foot] : [s.metal, PAINT.mast]))
}

/** a lamp frame: dark steel; on its face toward the field, 4 × 3 lamps standing 0.3 m out of it (0.05 m into it),
 *  their fronts pale (role 'glass': lit at night), their sides the frame's steel */
const LAMPS = { cols: 4, rows: 3, w: 0.78, h: 0.6, out: 0.3, into: 0.05 }
function lamps(s: Sheets, p: Box) {
  const { faces, top } = boxFaces(p)
  const toField = flat([FIELD[0] - p.at[0], 0, FIELD[1] - p.at[2]])
  const yaw = p.yaw ?? 0
  s.metal.role(p.role).use(PAINT.lampFrame, yaw)
  for (const f of faces) {
    const P = (u: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, u), UP, y), f.n, d)
    s.metal.role(p.role).use(PAINT.lampFrame, yaw).face([P(-f.half, 0), P(f.half, 0), P(f.half, f.h), P(-f.half, f.h)], f.n)
    if (dot(f.n, toField) < 0.7) continue
    for (let i = 0; i < LAMPS.cols; i++)
      for (let j = 0; j < LAMPS.rows; j++) {
        const u = -f.half + ((i + 0.5) * 2 * f.half) / LAMPS.cols
        const y = ((j + 0.5) * f.h) / LAMPS.rows
        const [u0, u1, y0, y1] = [u - LAMPS.w / 2, u + LAMPS.w / 2, y - LAMPS.h / 2, y + LAMPS.h / 2]
        const [d0, d1] = [-LAMPS.into, LAMPS.out]
        s.metal.role(p.role).use(PAINT.lampFrame, yaw)
        s.metal.face([P(u0, y0, d0), P(u0, y1, d0), P(u0, y1, d1), P(u0, y0, d1)], mul(f.t, -1))
        s.metal.face([P(u1, y0, d0), P(u1, y1, d0), P(u1, y1, d1), P(u1, y0, d1)], f.t)
        s.metal.face([P(u0, y1, d0), P(u1, y1, d0), P(u1, y1, d1), P(u0, y1, d1)], UP)
        s.metal.face([P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1)], DOWN)
        s.metal.role('glass').use(PAINT.lamps, yaw).face([P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1)], f.n)
      }
  }
  s.metal.role(p.role).use(PAINT.lampFrame, yaw)
  s.metal.face(top, UP)
  s.metal.face(top.map((c) => add(c, DOWN, p.size[1])), DOWN)
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  const id = p.id
  switch (p.kind) {
    case 'box':
      if (id.startsWith('office-')) return officeBox(s, p)
      if (id.startsWith('stands-dugout')) return dugout(s, p)
      if (id.endsWith('-lamps')) return lamps(s, p)
      return laid(s, p, s.paper, PAINT.concrete, p.yaw ?? 0)
    case 'vessel':
      return id === 'office-corner' ? officeCorner(s, p) : mast(s, p)
    case 'deck': {
      const e = p.outline[1] && p.outline[0] ? flat(P3([p.outline[1][0] - p.outline[0][0], p.outline[1][1] - p.outline[0][1]], 0)) : ([1, 0, 0] as V3)
      if (id.endsWith('-solar')) return solar(s, p)
      if (id.endsWith('-roof')) return laid(s, p, s.paper, PAINT.membrane, yawOf(e), true)
      return laid(s, p, s.paper, PAINT.concrete, yawOf(e), true)
    }
    case 'slope':
      return seats(s, p)
    case 'wall': {
      if (id.startsWith('stands-back-wall')) return backWall(s, p)
      const along = norm(P3([p.to[0] - p.from[0], p.to[1] - p.from[1]], 0))
      return routed(s, p, yawOf(along), (_, n) => [s.paper, n[1] > 0.5 ? PAINT.concrete : PAINT.green])
    }
    case 'canopy':
      return roofSheet(s, p)
    case 'beam':
      return column(s, p)
    default:
      return laid(s, p, s.paper, PAINT.concrete, 0)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.metal, s.roof, s.glass]) sh.tag(index, p.role)
  style(s, p)
}
