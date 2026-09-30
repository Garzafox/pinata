// PROTOTYPE — Carlos y Adolfo Prieto, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler →
// papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic, sign, water). The walls with windows are laid
// face by face (`layFace`): each face is cut into bands and window rows, the piers between the windows in the wall's
// paper and each window set 8 cm back into its reveals, in the mirror paper on the glass sheet (role 'glass', so it
// glows at night): nothing is laid over a wall, so nothing sits coplanar. String courses stand 7 cm proud under the
// school's window rows. The gabled roofs (the auditorio's hall, the school's courtyard) are laid by hand with their eaves
// overhanging, the courtyard's gable ends open on dark truss paper. The rest take the massing's own geometry, each
// triangle choosing its paper by which way it faces (`routed`). The Explanada's terracotta bands are a second ground
// layer (`inlay`, more polygon offset), the garden's walks a third; the basins' water is the kit's paper water. The signs
// are crisp prints, letters alone 6 cm off the wall. Every face is tagged with its part's index and its role.
import type * as THREE from 'three'
import * as T from 'three'
import { tagPart } from '../../../fx/tag'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Part, ROLES, type Role, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, dot, mul, norm, sub } from '../../../kit/sheet'
import { signFace } from '../../../kit/sign'
import type { Water } from '../../../kit/water'
import { AUD, type Frame, SCHOOL } from '../../info'
import { INK, PAINT } from './paint'

export interface Sheets {
  /** the walls, the flat roofs, the portal, the steps, the rims, the plant, the sculpture: the house mosaic */
  paper: Sheet
  /** the corrugated sheet roofs, on the kit's straight grid */
  panels: Sheet
  /** the ground's three layers, each drawn with more polygon offset than the one under it (../l.ts): the Explanada's
   *  paving, its terracotta bands 4 cm over it, the garden's sett walks 6 cm over the paving */
  ground: Sheet
  inlay: Sheet
  walk: Sheet
  /** the windows and doors: nothing is modelled behind them, so the mirror paper (opaque, panes on a straight grid) */
  glass: Sheet
  water: Water
  /** meshes with their own material (the printed signs) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

const GRID = new Set<Paint>([PAINT.sheet, PAINT.hallRoof])
const sheetFor = (s: Sheets, paint: Paint) => (GRID.has(paint) ? s.panels : s.paper)

/** a face's direction and middle, as the router sees it */
interface Tri { c: V3; n: V3 }

/** lay a geometry triangle by triangle, each in the paper `pick` chooses for it, in `role` */
function routed(s: Sheets, g: THREE.BufferGeometry, role: Role, yaw: number, pick: (t: Tri) => Paint) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3]
    const nn = cross(sub(b, a), sub(c, a))
    if (Math.hypot(...nn) < 1e-9) continue
    const paint = pick({ c: mul(add(add(a, b), c), 1 / 3), n: norm(nn) })
    sheetFor(s, paint).role(role).use(paint, yaw).tri(a, b, c)
  }
  if (n !== g) n.dispose()
  g.dispose()
}
/** a part's massing pieces in one paper */
function plain(s: Sheets, p: Part, paint: Paint, yaw: number) {
  for (const piece of piecesOf(p)) sheetFor(s, paint).role(piece.role).use(paint, yaw).geometry(piece.geometry)
  sheetFor(s, paint).role(p.role)
}

// ── faces with windows ────────────────────────────────────────────────────────────────────────────────────────────

/** a row of openings on a face: from y0 to y1 over the face's base, w wide, at `at` (absolute: the building's u or v
 *  along the face) or every `pitch` metres; `skip` spans hold none. Windows by default; with `paint` a recessed panel
 *  in that paper on the wall's sheet (the pylons' reliefs) */
interface Row { y0: number; y1: number; w: number; at?: number[]; pitch?: number; skip?: V2[]; paint?: Paint; glass?: Paint }
interface FaceSpec { rows?: Row[]; sills?: boolean }
type Side = '+x' | '-x' | '+z' | '-z'
interface Look {
  /** the wall's papers by height: [up to y, paper] */
  bands: [number, Paint][]
  faces?: Partial<Record<Side, FaceSpec>>
  /** faces never seen (inside a neighbour): not laid */
  hidden?: Side[]
  top: Paint
}
/** a face in the world: its origin (the middle of its foot), along it (t), out of it (n), half its length, its height,
 *  and the absolute coordinate of its middle along it (the building's u or v) */
interface Face { o: V3; t: V3; n: V3; half: number; h: number; mid: number }

const UP: V3 = [0, 1, 0]
const R = 0.08

function layFace(s: Sheets, f: Face, look: Look, spec: FaceSpec, role: Role, yaw: number) {
  const P = (u: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, u), UP, y), f.n, d)
  const bandAt = (y: number) => look.bands.find(([top]) => y < top)?.[1] ?? look.bands[look.bands.length - 1]![1]
  const quad = (u0: number, u1: number, y0: number, y1: number, paint: Paint, sheet = s.paper, r: Role = role) => {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return
    sheet.role(r).use(paint, yaw).face([P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1)], f.n)
  }
  // plain wall between y0 and y1, cut at the bands' heights
  const band = (y0: number, y1: number) => {
    const cuts = [y0, ...look.bands.map(([t]) => t).filter((t) => t > y0 && t < y1), y1]
    for (let k = 0; k + 1 < cuts.length; k++) quad(-f.half, f.half, cuts[k]!, cuts[k + 1]!, bandAt((cuts[k]! + cuts[k + 1]!) / 2))
  }
  const rows = [...(spec.rows ?? [])].sort((a, b) => a.y0 - b.y0)
  let y = 0
  for (const r of rows) {
    band(y, r.y0)
    const L = 2 * f.half
    const n = r.pitch ? Math.max(1, Math.round(L / r.pitch)) : 0
    const centres = r.at ? r.at.map((a) => a - f.mid) : Array.from({ length: n }, (_, k) => -f.half + ((k + 0.5) * L) / n)
    const wins = centres
      .map((c): V2 => [c - r.w / 2, c + r.w / 2])
      .filter(([a, b]) => a > -f.half + 0.25 && b < f.half - 0.25 && !(r.skip ?? []).some(([p, q]) => b > p - f.mid && a < q - f.mid))
      .sort((a, b) => a[0] - b[0])
    const pier = bandAt((r.y0 + r.y1) / 2)
    let u = -f.half
    for (const [a, b] of wins) {
      quad(u, a, r.y0, r.y1, pier)
      // the opening: its pane 8 cm back, its reveals
      const glass = !r.paint
      const paint = r.paint ?? r.glass ?? PAINT.window
      const sheet = glass ? s.glass : s.paper
      sheet.role(glass ? 'glass' : role).use(paint, yaw).face([P(a, r.y0, -R), P(b, r.y0, -R), P(b, r.y1, -R), P(a, r.y1, -R)], f.n)
      s.paper.role(role).use(PAINT.reveal, yaw)
      s.paper.face([P(a, r.y0), P(a, r.y1), P(a, r.y1, -R), P(a, r.y0, -R)], f.t)
      s.paper.face([P(b, r.y0), P(b, r.y1), P(b, r.y1, -R), P(b, r.y0, -R)], mul(f.t, -1))
      s.paper.face([P(a, r.y1), P(b, r.y1), P(b, r.y1, -R), P(a, r.y1, -R)], mul(UP, -1))
      s.paper.face([P(a, r.y0), P(b, r.y0), P(b, r.y0, -R), P(a, r.y0, -R)], UP)
      u = b
    }
    quad(u, f.half, r.y0, r.y1, pier)
    // a string course under the row, 7 cm proud (set 2 cm into the wall), stopping short of the corners
    if (spec.sills) s.paper.role(role).use(PAINT.reveal, yaw).bar(P(-f.half + 0.12, r.y0 - 0.07, 0.025), P(f.half - 0.12, r.y0 - 0.07, 0.025), 0.09, 0.12, f.n)
    y = r.y1
  }
  band(y, f.h)
}

/** a box's faces (its local x and z), each with the absolute coordinate of its middle along it */
function boxFaces(p: Extract<Part, { kind: 'box' }>, fr: Frame): Record<Side, Face> {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const c: V3 = p.at
  const along = (q: V3, d: V2) => (q[0] - fr.centre[0]) * d[0] + (q[2] - fr.centre[1]) * d[1]
  const face = (n: V3, t: V3, off: number, half: number): Face => {
    const o = add(c, n, off)
    // t runs along the frame's u or v (the box turns with its building): its middle's coordinate on that axis
    const axis = Math.abs(dot(t, [fr.u[0], 0, fr.u[1]])) > 0.9 ? fr.u : fr.v
    const sign = dot(t, [axis[0], 0, axis[1]]) > 0 ? 1 : -1
    return { o, t: mul(t, sign), n, half, h, mid: along(o, axis) }
  }
  return {
    '+x': face(ex, ez, sx / 2, sz / 2),
    '-x': face(mul(ex, -1), ez, sx / 2, sz / 2),
    '+z': face(ez, ex, sz / 2, sx / 2),
    '-z': face(mul(ez, -1), ex, sz / 2, sx / 2),
  }
}

function facadeBox(s: Sheets, p: Extract<Part, { kind: 'box' }>, fr: Frame, look: Look) {
  const faces = boxFaces(p, fr)
  const yaw = p.yaw ?? 0
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) {
    if (look.hidden?.includes(side)) continue
    layFace(s, faces[side], look, look.faces?.[side] ?? {}, p.role, yaw)
  }
  // the top, and the underside of a block standing clear of the ground (the porch's lintel)
  const [sx, h, sz] = p.size
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const corner = (i: number, j: number, y: number) => add(add(add(p.at, ex, (i * sx) / 2), ez, (j * sz) / 2), UP, y)
  const ring = (y: number) => [corner(-1, -1, y), corner(1, -1, y), corner(1, 1, y), corner(-1, 1, y)]
  s.paper.role(p.role).use(look.top, yaw).face(ring(h), UP)
  if (p.at[1] > 0.3) s.paper.use(look.top, yaw).face(ring(0), mul(UP, -1))
}

// ── the looks, per block ──────────────────────────────────────────────────────────────────────────────────────────

/** the school: cream up to the ground floor's sills, white render over; two rows of steel windows every 2.4 m */
const SCHOOL_ROWS: Row[] = [
  { y0: 2.1, y1: 4.3, w: 1.5, pitch: 2.4 },
  { y0: 6.5, y1: 8.4, w: 1.5, pitch: 2.4 },
]
const SCHOOL_LOOK: Look = {
  bands: [[2.0, PAINT.cream], [99, PAINT.render]],
  faces: {
    // the east front: none behind the portal (|v| < 3.3)
    '+x': { rows: [{ ...SCHOOL_ROWS[0]!, skip: [[-3.7, 3.7]] }, SCHOOL_ROWS[1]!], sills: true },
    // the north side: none behind the little porch (u 24…28)
    '-z': { rows: [{ ...SCHOOL_ROWS[0]!, skip: [[23.6, 28.4]] }, SCHOOL_ROWS[1]!], sills: true },
    '+z': { rows: SCHOOL_ROWS, sills: true },
    '-x': { rows: SCHOOL_ROWS, sills: true },
  },
  top: PAINT.render,
}

/** the auditorio: white Déco render over a grey base course */
const AUD_BANDS: [number, Paint][] = [[0.6, PAINT.base], [99, PAINT.deco]]
const low = (at: number[], w = 1.3): Row => ({ y0: 2.4, y1: 4.6, w, at, glass: PAINT.audWindow })
const LOOKS: Record<string, Look> = {
  'aud-foyer-n': { bands: AUD_BANDS, top: PAINT.deco, hidden: ['+x'], faces: { '-x': { rows: [low([-8.6])] }, '-z': { rows: [low([-23.3, -19.7, -16.1])] } } },
  'aud-foyer-s': { bands: AUD_BANDS, top: PAINT.deco, hidden: ['+x'], faces: { '-x': { rows: [low([10.1], 1.2)] }, '+z': { rows: [low([-23.2, -19.7, -16.2])] } } },
  'aud-foyer-upper': {
    bands: [[99, PAINT.deco]], top: PAINT.deco,
    faces: { '-x': { rows: [{ y0: 0.55, y1: 1.6, w: 0.9, at: [-9.4, -7.6, -5.8], glass: PAINT.audWindow }] }, '-z': { rows: [{ y0: 0.55, y1: 1.6, w: 0.9, at: [-23.5, -20.5], glass: PAINT.audWindow }] } },
  },
  'aud-south': { bands: AUD_BANDS, top: PAINT.deco, hidden: ['-z', '-x'], faces: { '+z': { rows: [{ y0: 2.0, y1: 3.9, w: 1.4, pitch: 3.3, glass: PAINT.audWindow }] }, '+x': { rows: [{ y0: 2.0, y1: 3.9, w: 1.4, at: [7.3], glass: PAINT.audWindow }] } } },
  'aud-east': { bands: AUD_BANDS, top: PAINT.deco, hidden: ['-x'], faces: { '+x': { rows: [{ y0: 2.2, y1: 4.3, w: 1.3, pitch: 3.4, glass: PAINT.audWindow }] }, '-z': { rows: [{ y0: 2.2, y1: 4.3, w: 1.3, pitch: 3.6, glass: PAINT.audWindow }] } } },
  // the pylons (w04): two tall steel windows side by side, a relief panel over them, a grooved crown
  'aud-pylon-n': {
    bands: [[0.6, PAINT.base], [9.0, PAINT.deco], [99, PAINT.grooves]], top: PAINT.deco, hidden: ['+x'],
    faces: { '-x': { rows: [{ y0: 1.0, y1: 5.6, w: 1.3, at: [-3.05, -1.35], glass: PAINT.audWindow }, { y0: 6.2, y1: 8.6, w: 3.4, at: [-2.2], paint: PAINT.relief }] } },
  },
  'aud-pylon-s': {
    bands: [[0.6, PAINT.base], [9.0, PAINT.deco], [99, PAINT.grooves]], top: PAINT.deco, hidden: ['+x'],
    faces: { '-x': { rows: [{ y0: 1.0, y1: 5.6, w: 1.0, at: [6.55, 7.85], glass: PAINT.audWindow }, { y0: 6.2, y1: 8.6, w: 2.4, at: [7.2], paint: PAINT.relief }] } },
  },
}

// ── gabled halls ──────────────────────────────────────────────────────────────────────────────────────────────────

/** eaves overhang (across) and verge overhang (along), metres */
const EAVES = 0.35
const VERGE = 0.25

function gable(s: Sheets, p: Extract<Part, { kind: 'hall' }>, fr: Frame) {
  const court = p.id === 'school-court-canopy'
  const base = p.base ?? 0
  const ex: V3 = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)]
  const ez: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + ex[0] * x + ez[0] * z, base + y, p.at[1] + ex[2] * x + ez[2] * z]
  const w = p.width / 2
  const L = p.length / 2
  const tile = fr.yaw
  const wall = court ? PAINT.render : PAINT.deco
  const look: Look = { bands: court ? [[99, PAINT.render]] : AUD_BANDS, top: wall }
  const mid = (o: V3, t: V3) => {
    const axis = Math.abs(dot(t, [fr.u[0], 0, fr.u[1]])) > 0.9 ? fr.u : fr.v
    return { mid: (o[0] - fr.centre[0]) * axis[0] + (o[2] - fr.centre[1]) * axis[1], sign: dot(t, [axis[0], 0, axis[1]]) > 0 ? 1 : -1 }
  }
  const face = (o: V3, t: V3, n: V3, half: number): Face => {
    const m = mid(o, t)
    return { o, t: mul(t, m.sign), n, half, h: p.eaves, mid: m.mid }
  }
  // the long walls: the hall's high windows (w05) on both
  const high: FaceSpec = court ? {} : { rows: [{ y0: 6.3, y1: 8.8, w: 1.5, pitch: 4.1, glass: PAINT.audWindow }] }
  for (const k of [1, -1]) layFace(s, face(W(k * w, 0, 0), ez, mul(ex, k), L), look, high, p.role, tile)
  // the gable ends: the wall to the eaves, the triangle over it (the courtyard's open on its truss)
  for (const k of [1, -1]) {
    layFace(s, face(W(0, 0, k * L), ex, mul(ez, k), w), look, {}, p.role, tile)
    if (!court) {
      s.paper.role(p.role).use(wall, tile).face([W(-w, p.eaves, k * L), W(w, p.eaves, k * L), W(0, p.ridge, k * L)], mul(ez, k))
      continue
    }
    // the courtyard's open gable (w03): the dark courtyard seen 0.6 m in, its floor, and the steel truss in the opening
    const zi = k * (L - 0.6)
    s.paper.role(p.role).use(PAINT.shadow, tile)
    s.paper.face([W(-w, p.eaves, zi), W(w, p.eaves, zi), W(0, p.ridge, zi)], mul(ez, k))
    s.paper.face([W(-w, p.eaves, zi), W(w, p.eaves, zi), W(w, p.eaves, k * L), W(-w, p.eaves, k * L)], UP)
    truss(s, (x, y) => W(x, y, k * (L - 0.14)), w, p.eaves, p.ridge, ex)
  }
  // the roof: two sheets from the ridge down past the walls, the verges past the ends
  const roof = court ? PAINT.sheet : PAINT.hallRoof
  const drop = ((p.ridge - p.eaves) / w) * EAVES
  for (const k of [1, -1]) {
    const q = [W(k * (w + EAVES), p.eaves - drop, -L - VERGE), W(k * (w + EAVES), p.eaves - drop, L + VERGE), W(0, p.ridge, L + VERGE), W(0, p.ridge, -L - VERGE)]
    const n = norm(add(mul(ex, k * (p.ridge - p.eaves)), mul(UP, w)))
    s.panels.role(p.role).use(roof, p.yaw, 1).face(q, n)
  }
}

/** a king-post truss in a gable's opening: its chords (the top ones 15 cm under the roof), its post, its struts and
 *  its hangers, 0.2 m steel, pale; `at` places a point (across, up) in the opening's plane */
function truss(s: Sheets, at: (x: number, y: number) => V3, w: number, eaves: number, ridge: number, across: V3) {
  const b = eaves + 0.12
  const top = (x: number) => ridge - ((ridge - eaves) * Math.abs(x)) / w - 0.15
  const bars: [number, number, number, number][] = [
    [-w + 0.3, b, w - 0.3, b],
    [-w + 0.3, top(w - 0.3), 0, top(0)],
    [0, top(0), w - 0.3, top(w - 0.3)],
    [0, b, 0, top(0)],
    [-w / 2, b, -w / 2, top(w / 2)],
    [w / 2, b, w / 2, top(w / 2)],
    [0, b, -w / 2, top(w / 2)],
    [0, b, w / 2, top(w / 2)],
  ]
  s.paper.use(PAINT.truss, 0)
  for (const [x0, y0, x1, y1] of bars) s.paper.bar(at(x0, y0), at(x1, y1), 0.2, 0.2, Math.abs(x1 - x0) < 1e-6 ? across : undefined)
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

const frameOf = (p: Part): Frame => (p.id.startsWith('aud') ? AUD : SCHOOL)

function box(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const fr = frameOf(p)
  const yaw = p.yaw ?? 0
  if (p.id === 'school') return facadeBox(s, p, fr, SCHOOL_LOOK)
  const look = LOOKS[p.id]
  if (look) return facadeBox(s, p, fr, look)
  const [piece] = piecesOf(p)
  const g = piece!.geometry
  if (p.id === 'school-doors' || p.id === 'aud-doors') {
    s.glass.role('glass').use(PAINT.doors, yaw).geometry(g)
    return void s.glass.role(p.role)
  }
  if (p.id === 'school-plinth') return routed(s, g, p.role, yaw, () => PAINT.plinth)
  if (p.id === 'school-portal') return routed(s, g, p.role, yaw, ({ n }) => (n[1] > 0.5 ? PAINT.render : PAINT.fret))
  if (p.id === 'school-porch-n') return routed(s, g, p.role, yaw, ({ n }) => (n[1] > 0.5 ? PAINT.roofRed : PAINT.render))
  if (p.id === 'aud-porch-lintel') return routed(s, g, p.role, yaw, ({ n }) => (n[1] < -0.5 ? PAINT.porch : dot(n, [-fr.u[0], 0, -fr.u[1]]) > 0.7 ? PAINT.grooves : PAINT.deco))
  if (p.id === 'aud-porch-back') return routed(s, g, p.role, yaw, () => PAINT.porch)
  if (p.id.includes('plant')) return routed(s, g, p.role, yaw, () => PAINT.plant)
  routed(s, g, p.role, yaw, () => (p.id.startsWith('aud') ? PAINT.deco : PAINT.render))
}

/** the basins' sides run at bearing 129.5° (the blueprint): their water's grid squared to them */
const BASIN_YAW = ((90 - 129.5) * Math.PI) / 180

function deck(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  const yaw = frameOf(p).yaw
  if (p.id.startsWith('water-')) {
    s.water.role('glass').pool(p.outline, p.y, { yaw: BASIN_YAW, cell: 2.5 })
    return void s.water.role(p.role)
  }
  if (p.id === 'plaza') {
    for (const piece of piecesOf(p)) s.ground.role(piece.role).use(PAINT.paving, yaw).geometry(piece.geometry)
    s.ground.role(p.role)
    return bands(s, p.outline, p.y)
  }
  if (p.id === 'garden-walks') {
    for (const piece of piecesOf(p)) s.walk.role(piece.role).use(PAINT.sett, BASIN_YAW).geometry(piece.geometry)
    return void s.walk.role(p.role)
  }
  if (p.id === 'school-landing') return plain(s, p, PAINT.steps, yaw)
  // the red flat roofs
  plain(s, p, PAINT.roofRed, yaw)
}

// ── the Explanada's bands ─────────────────────────────────────────────────────────────────────────────────────────

/** the grid: squares every 6 m on the school's axes, from a band 1 m off its east face and one 1 m off its north face;
 *  the bands 0.5 m wide, 4 cm over the paving */
const PITCH = 6
const BAND = 0.5
const LIFT = 0.04

/** a convex polygon clipped to a triangle (both in plan) */
function clipTri(poly: V2[], tri: V2[]): V2[] {
  let out = poly
  // the triangle's winding: its edges' inside is to the left if it winds counter-clockwise
  const ccw = (tri[1]![0] - tri[0]![0]) * (tri[2]![1] - tri[0]![1]) - (tri[1]![1] - tri[0]![1]) * (tri[2]![0] - tri[0]![0]) > 0 ? 1 : -1
  for (let k = 0; k < 3 && out.length; k++) {
    const a = tri[k]!
    const b = tri[(k + 1) % 3]!
    const side = (q: V2) => ccw * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]))
    const next: V2[] = []
    for (let i = 0; i < out.length; i++) {
      const p = out[i]!
      const q = out[(i + 1) % out.length]!
      const sp = side(p)
      const sq = side(q)
      if (sp >= 0) next.push(p)
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq)
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
    out = next
  }
  return out
}

function bands(s: Sheets, outline: V2[], y: number) {
  const f = SCHOOL
  // the plaza in the school's frame, and its triangles
  const toF = ([x, z]: V2): V2 => [(x - f.centre[0]) * f.u[0] + (z - f.centre[1]) * f.u[1], (x - f.centre[0]) * f.v[0] + (z - f.centre[1]) * f.v[1]]
  const poly = outline.map(toF)
  const tris = T.ShapeUtils.triangulateShape(poly.map(([a, b]) => new T.Vector2(a, b)), []).map((t) => t.map((i) => poly[i]!))
  const us = poly.map((q) => q[0])
  const vs = poly.map((q) => q[1])
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const eastBand = 32.4 + 1 + BAND / 2
  const northBand = -19.35 - 1 - BAND / 2
  const lines = (from: number, lo: number, hi: number) => {
    const out: number[] = []
    for (let k = Math.ceil((lo - from) / PITCH); from + k * PITCH <= hi; k++) out.push(from + k * PITCH)
    return out
  }
  const uLines = lines(eastBand, u0, u1)
  const vLines = lines(northBand, v0, v1)
  const rects: V2[][] = []
  // the bands along v (at each u line) run through; the bands along u stop at them (no two overlap)
  for (const u of uLines) rects.push([[u - BAND / 2, v0], [u + BAND / 2, v0], [u + BAND / 2, v1], [u - BAND / 2, v1]])
  const cuts = [u0 - 1, ...uLines, u1 + 1]
  for (const v of vLines)
    for (let k = 0; k + 1 < cuts.length; k++) {
      const a = cuts[k]! + (k ? BAND / 2 : 0)
      const b = cuts[k + 1]! - (k + 2 < cuts.length ? BAND / 2 : 0)
      if (b > a) rects.push([[a, v - BAND / 2], [b, v - BAND / 2], [b, v + BAND / 2], [a, v + BAND / 2]])
    }
  const back = ([a, b]: V2): V3 => [f.centre[0] + f.u[0] * a + f.v[0] * b, y + LIFT, f.centre[1] + f.u[1] * a + f.v[1] * b]
  s.inlay.use(PAINT.band, f.yaw)
  for (const r of rects)
    for (const t of tris) {
      const piece = clipTri(r, t)
      if (piece.length >= 3) s.inlay.face(piece.map(back), UP)
    }
}

// ── the rest ──────────────────────────────────────────────────────────────────────────────────────────────────────

function vessel(s: Sheets, p: Extract<Part, { kind: 'vessel' }>) {
  // the Obreros del Acero: bronze over a stone pedestal; the garden's jet bowl stone
  const top = p.at[1] + 2.4
  for (const piece of piecesOf(p)) routed(s, piece.geometry, piece.role, 0, ({ c }) => (p.id === 'obreros-statue' && c[1] > top ? PAINT.bronze : PAINT.stone))
}

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  s.extra.push(signFace({ text: p.text, size: p.size, at: p.at, yaw: p.yaw, out: 0.06, board: null, ink: INK.school, line: null, logo: false, scale: 0.9 }))
}

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'box':
      return box(s, p)
    case 'hall':
      return gable(s, p, frameOf(p))
    case 'deck':
      return deck(s, p)
    case 'stair':
      return plain(s, p, PAINT.steps, SCHOOL.yaw)
    case 'slope':
      return plain(s, p, PAINT.ramp, SCHOOL.yaw)
    case 'wall':
      return plain(s, p, PAINT.rim, BASIN_YAW)
    case 'vessel':
      return vessel(s, p)
    case 'sign':
      return sign(s, p)
    default:
      return plain(s, p, PAINT.render, 0)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.panels, s.ground, s.inlay, s.walk, s.glass, s.water]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p)
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
