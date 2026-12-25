// PROTOTYPE — builds the Prieto interiors (./index.ts) in Horno 3 L's tile-mosaic paper (the kit's Sheet and mosaic
// material), the blueprint's parts first (./blueprint.ts: walls in their rooms' colours, floors, flights, the balcony's
// white railing, the galleries' parapets), then the rooms' furniture and people (./rooms.ts), the ceilings (each its
// own mesh carrying `ceiling`, hidden from above: the doll's house) and the moving things (fans, a turntable, a
// mobile, a potter's wheel, the press's star wheel: meshes carrying `spin`). Sheets, one mesh each: the paper, the
// floors, the inlays over them, the mirror paper (windows, the dance studio's mirrors), the people, the prints.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Box, Deck, Part, Stair, V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import type { Spin } from '../../types'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { AUD, type Frame, SCHOOL } from '../info'
import { AP, A_BALC, A_CEIL, A_FLOOR, PARTS, ROOMS, SLAB, SP, S_CEIL, S_FLOOR, S_PATIO, S_UP, SKIN, checkInterior } from './blueprint'
import { D, W, bar, box, cyl, quad } from './draw'
import { P } from './paint'
import { Prints } from './prints'
import { furnish } from './rooms'

export interface Ctx {
  paper: Sheet
  floor: Sheet
  inlay: Sheet
  mirror: Sheet
  /** the ceiling sheet hidden while the camera is above y */
  ceil: (y: number, grid?: boolean) => Sheet
  /** a sheet that turns about pivot (a frame point) round a frame axis, `rate` rad/s */
  spin: (f: Frame, pivot: V3, axis: V3, rate: number) => Sheet
  people: Person[]
  /** adds a cut-out person at a frame point, facing a frame direction (du, dv) */
  person: (f: Frame, u: number, y: number, v: number, face: V2, seed: number, pose?: Person['pose'], wave?: boolean) => void
  prints: Prints
}

const frameOf = (p: Part): Frame => (p.id.startsWith('aud') ? AUD : SCHOOL)
/** a world plan point in a building's frame */
export const toLocal = (f: Frame, [x, z]: V2): V2 => {
  const d: V2 = [x - f.centre[0], z - f.centre[1]]
  return [d[0] * f.u[0] + d[1] * f.u[1], d[0] * f.v[0] + d[1] * f.v[1]]
}
/** a block's extents in its frame: u0, u1, y0, y1, v0, v1 */
function extents(f: Frame, p: Box): [number, number, number, number, number, number] {
  const [cu, cv] = toLocal(f, [p.at[0], p.at[2]])
  return [cu - p.size[0] / 2, cu + p.size[0] / 2, p.at[1], p.at[1] + p.size[1], cv - p.size[2] / 2, cv + p.size[2] / 2]
}

// ── the walls' colours, by the room each face looks into ──────────────────────────────────────────────────────────

type Bands = [number, Paint][]
const INF = 99

function audBands(u: number, v: number): Bands {
  if (u < AP.foyerHall) return [[A_FLOOR + 0.45, P.terrazzoDark], [2.7, P.cream], [2.85, P.gold], [INF, P.cream]]
  if (u > AP.stageBack) return v < AP.backSouth ? [[INF, P.black]] : [[A_FLOOR + 0.3 + 0.84, P.black], [INF, P.pale]]
  if (v < AP.arcade) return u > 6 ? [[6.0, P.black], [INF, P.magenta]] : [[A_BALC - SLAB, P.black], [INF, P.magenta]]
  return [[A_FLOOR + 0.3, P.black], [INF, P.pale]]
}
function schoolBands(u: number, v: number, y: number): Bands {
  const inCourt = v > SP.court.n && v < SP.court.s && u < SP.court.e
  const up = y > S_UP - 0.2
  let wall: Paint = P.beige
  if (!inCourt && up) {
    if (v < SP.court.n) wall = u < ROOMS.north[0]![1] ? P.danceWall : u < ROOMS.north[1]![1] ? P.musicWall : P.circusWall
    else if (v > SP.court.s) wall = u < ROOMS.south[0]![1] ? P.artWall : P.beige
  }
  return [[S_FLOOR + 0.25, P.terracotta], [S_UP - SLAB, P.beige], [S_UP + 0.25, P.terracotta], [INF, wall]]
}

/** a wall block, each side's face cut at its room's bands; its top (seen from the doll's house) in the wall's paper */
function wallBlock(c: Ctx, p: Box) {
  const f = frameOf(p)
  const [u0, u1, y0, y1, v0, v1] = extents(f, p)
  const aud = f === AUD
  const sides: [[V3, V3], V3][] = [
    [[[u0, 0, v0], [u0, 0, v1]], [-1, 0, 0]],
    [[[u1, 0, v1], [u1, 0, v0]], [1, 0, 0]],
    [[[u1, 0, v0], [u0, 0, v0]], [0, 0, -1]],
    [[[u0, 0, v1], [u1, 0, v1]], [0, 0, 1]],
  ]
  for (const [[a, b], n] of sides) {
    // the room it looks into: 0.4 m out from its middle
    const mu = (a[0] + b[0]) / 2 + n[0] * 0.4
    const mv = (a[2] + b[2]) / 2 + n[2] * 0.4
    const bands = aud ? audBands(mu, mv) : schoolBands(mu, mv, (y0 + y1) / 2)
    let y = y0
    for (const [top, paint] of bands) {
      const t = Math.min(top, y1)
      if (t > y + 1e-3) quad(c.paper, paint, f, [[a[0], y, a[2]], [b[0], y, b[2]], [b[0], t, b[2]], [a[0], t, a[2]]], n)
      y = Math.max(y, t)
      if (y >= y1) break
    }
  }
  const topPaint = aud ? (y1 > 8 ? P.magenta : P.cream) : P.beige
  quad(c.paper, topPaint, f, [[u0, y1, v0], [u1, y1, v0], [u1, y1, v1], [u0, y1, v1]], [0, 1, 0])
  // a wall that ends on a floor's slab (the upper floor's bands) shows its underside over a doorway
  if (y0 > 0.5) quad(c.paper, aud ? P.cream : P.beige, f, [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], [0, -1, 0])
}

const WALLS = /wall|porch|foyer-hall|foyer-aisle|arcade|stage-back|back-aisle|back-south|aisle-back|court-|part-/

function styleBox(c: Ctx, p: Box) {
  const f = frameOf(p)
  const [u0, u1, y0, y1, v0, v1] = extents(f, p)
  const id = p.id
  if (SKIN.test(id)) return
  if (WALLS.test(id) && !id.startsWith('patio')) return wallBlock(c, p)
  if (id.startsWith('aud-tier')) return box(c.paper, P.black, f, u0, u1, y0, y1, v0, v1, { top: P.bench })
  if (id.startsWith('aud-balcony-column')) return box(c.paper, P.black, f, u0, u1, y0, y1, v0, v1, { top: false })
  if (id === 'aud-taquilla' || id === 'aud-bar' || id === 'school-desk') return box(c.paper, P.wood, f, u0, u1, y0, y1, v0, v1, { top: P.woodDark })
  if (id === 'aud-crates') {
    box(c.paper, P.ply, f, u0, u0 + 1.15, y0, y1, v0, v1)
    box(c.paper, P.ply, f, u0 + 1.25, u1, y0, y0 + 0.8, v0, v1)
    return
  }
  if (id === 'aud-dressing') return box(c.paper, P.pale, f, u0, u1, y0, y1, v0, v1, { top: P.woodDark })
  if (id.startsWith('school-col')) return box(c.paper, P.terracotta, f, u0, u1, y0, y1, v0, v1, { top: false })
  if (id.startsWith('patio-step')) return box(c.paper, P.steps, f, u0, u1, y0, y1, v0, v1)
  if (id.startsWith('patio-planter')) {
    box(c.paper, P.terracotta, f, u0, u1, y0, y1, v0, v1, { top: false })
    quad(c.inlay, P.soil, f, [[u0 + 0.12, y1 - 0.06, v0 + 0.12], [u1 - 0.12, y1 - 0.06, v0 + 0.12], [u1 - 0.12, y1 - 0.06, v1 - 0.12], [u0 + 0.12, y1 - 0.06, v1 - 0.12]], [0, 1, 0])
    // the rim's top round the soil
    for (const [a0, a1, b0, b1] of [[u0, u1, v0, v0 + 0.12], [u0, u1, v1 - 0.12, v1], [u0, u0 + 0.12, v0 + 0.12, v1 - 0.12], [u1 - 0.12, u1, v0 + 0.12, v1 - 0.12]] as [number, number, number, number][])
      quad(c.paper, P.terracotta, f, [[a0, y1, b0], [a1, y1, b0], [a1, y1, b1], [a0, y1, b1]], [0, 1, 0])
    quad(c.paper, P.soil, f, [[u0 + 0.12, y1, v0 + 0.12], [u1 - 0.12, y1, v0 + 0.12], [u1 - 0.12, y1 - 0.06, v0 + 0.12], [u0 + 0.12, y1 - 0.06, v0 + 0.12]], [0, 0, 1])
    return
  }
  if (id.startsWith('expo-plinth')) return box(c.paper, P.white, f, u0, u1, y0, y1, v0, v1)
  if (id === 'grafica-table' || id === 'artes-mesa') return table(c, f, u0, u1, y0, y1, v0, v1)
  if (id === 'danza-tocadiscos') return box(c.paper, P.woodDark, f, u0, u1, y0, y1, v0, v1)
  // drawn by the rooms (the chairs, the pianos, the drums, the press, the shelves, the picnic tables, the wheel)
}

/** a table: its top and four legs */
export function table(c: Ctx, f: Frame, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, top: Paint = P.wood) {
  box(c.paper, top, f, u0, u1, y1 - 0.06, y1, v0, v1, { bottom: true })
  for (const [u, v] of [[u0 + 0.08, v0 + 0.08], [u1 - 0.08, v0 + 0.08], [u1 - 0.08, v1 - 0.08], [u0 + 0.08, v1 - 0.08]] as V2[]) box(c.paper, P.woodDark, f, u - 0.04, u + 0.04, y0, y1 - 0.06, v - 0.04, v + 0.04, { top: false })
}

// ── floors, flights, railings ─────────────────────────────────────────────────────────────────────────────────────

const FLOORS: [RegExp, Paint][] = [
  [/aud-floor-foyer/, P.terrazzo], [/aud-floor-hall|aud-floor-aisle/, P.concreteGrey], [/aud-stage/, P.boards], [/aud-floor-back/, P.boardsGrey],
  [/aud-balcony|aud-foyer-mezzanine/, P.boardsGrey], [/school-patio/, P.paving], [/school/, P.schoolFloor],
]

function styleDeck(c: Ctx, p: Deck) {
  const f = frameOf(p)
  const top = FLOORS.find(([r]) => r.test(p.id))?.[1] ?? P.schoolFloor
  const tris = THREE.ShapeUtils.triangulateShape(p.outline.map(([x, z]) => new THREE.Vector2(x, z)), [])
  c.floor.use(top, f.yaw)
  for (const t of tris) c.floor.face(t.map((i): V3 => [p.outline[i]![0], p.y, p.outline[i]![1]]), [0, 1, 0])
  // the slab's underside, over a room (the upper floor, the balcony, the mezzanine): plaster
  const under = p.y - p.thick
  if (under > 0.5) {
    c.paper.use(p.id.startsWith('aud') ? P.black : P.plaster, f.yaw)
    for (const t of tris) c.paper.face(t.map((i): V3 => [p.outline[i]![0], under, p.outline[i]![1]]), [0, -1, 0])
  }
  // its edges, where they show (the stage's lip, a step, a slab's face)
  const side = p.id.startsWith('aud-stage') || p.id.startsWith('aud-floor-back') ? P.black : p.id.startsWith('aud') ? P.black : p.id === 'school-patio' ? P.steps : P.beige
  const n = p.outline.length
  const cx = p.outline.reduce((t, q) => t + q[0], 0) / n
  const cz = p.outline.reduce((t, q) => t + q[1], 0) / n
  for (let k = 0; k < n; k++) {
    const a = p.outline[k]!
    const b = p.outline[(k + 1) % n]!
    const mid: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    c.paper.use(side, f.yaw).face([[a[0], under, a[1]], [b[0], under, b[1]], [b[0], p.y, b[1]], [a[0], p.y, a[1]]], [mid[0] - cx, 0, mid[1] - cz])
    const rail = p.rails === true || (Array.isArray(p.rails) && p.rails[k])
    if (rail) railing(c, f, p, a, b)
  }
}

/** a railing along a deck's edge: the auditorio's white ornamental one (w05), the school's parapet with its red rail
 *  (w06) */
function railing(c: Ctx, f: Frame, p: Deck, a: V2, b: V2) {
  const [au, av] = toLocal(f, a)
  const [bu, bv] = toLocal(f, b)
  const len = Math.hypot(bu - au, bv - av)
  const y = p.y
  const P3 = (t: number, h: number): V3 => [au + ((bu - au) * t) / len, h, av + ((bv - av) * t) / len]
  if (f === AUD) {
    bar(c.paper, P.trussWhite, f, P3(0, y + 1.1), P3(len, y + 1.1), 0.08, 0.06)
    bar(c.paper, P.trussWhite, f, P3(0, y + 0.12), P3(len, y + 0.12), 0.06, 0.06)
    // balusters, and a lozenge between each pair (the ironwork's pattern)
    const n = Math.round(len / 0.5)
    for (let k = 0; k <= n; k++) {
      const t = (k * len) / n
      bar(c.paper, P.trussWhite, f, P3(t, y), P3(t, y + 1.1), 0.05, 0.05)
      if (k < n) {
        const m = t + len / n / 2
        bar(c.paper, P.trussWhite, f, P3(t, y + 0.6), P3(m, y + 0.95), 0.03, 0.03)
        bar(c.paper, P.trussWhite, f, P3(m, y + 0.95), P3(t + len / n, y + 0.6), 0.03, 0.03)
        bar(c.paper, P.trussWhite, f, P3(t, y + 0.6), P3(m, y + 0.25), 0.03, 0.03)
        bar(c.paper, P.trussWhite, f, P3(m, y + 0.25), P3(t + len / n, y + 0.6), 0.03, 0.03)
      }
    }
    return
  }
  // the school's: a white parapet 0.9 m, its red handrail on top
  const nu = -(bv - av) / len
  const nv = (bu - au) / len
  const o = 0.08
  const q = (t: number, h: number, s: number): V3 => [au + ((bu - au) * t) / len + nu * s, h, av + ((bv - av) * t) / len + nv * s]
  for (const s of [-1, 1]) quad(c.paper, P.beige, f, [q(0, y, s * o), q(len, y, s * o), q(len, y + 0.9, s * o), q(0, y + 0.9, s * o)], [nu * s, 0, nv * s])
  bar(c.paper, P.terracotta, f, q(0, y + 0.95, 0), q(len, y + 0.95, 0), 0.22, 0.1)
}

function styleStair(c: Ctx, p: Stair) {
  const f = frameOf(p)
  const [fu, fv] = toLocal(f, [p.from[0], p.from[2]])
  const [tu, tv] = toLocal(f, [p.to[0], p.to[2]])
  const rise = p.to[1] - p.from[1]
  const n = Math.max(2, Math.round(rise / 0.17))
  const du = (tu - fu) / n
  const dv = (tv - fv) / n
  const run = Math.hypot(du, dv)
  const su = -dv / run
  const sv = du / run
  const hw = p.width / 2
  const tread = p.id.startsWith('aud-stage') ? P.boards : p.id.startsWith('aud') ? P.carpetRed : P.steps
  const riser = p.id.startsWith('aud') ? P.black : P.beige
  for (let k = 0; k < n; k++) {
    const y = p.from[1] + (rise * (k + 1)) / n
    const u = fu + du * k
    const v = fv + dv * k
    const c0: V3 = [u - su * hw, y, v - sv * hw]
    const c1: V3 = [u + su * hw, y, v + sv * hw]
    const c2: V3 = [u + du + su * hw, y, v + dv + sv * hw]
    const c3: V3 = [u + du - su * hw, y, v + dv - sv * hw]
    quad(c.paper, tread, f, [c0, c1, c2, c3], [0, 1, 0])
    const yl = y - rise / n
    quad(c.paper, riser, f, [[c0[0], yl, c0[2]], [c1[0], yl, c1[2]], c1, c0], [-du, 0, -dv])
    // the stringers' faces down to the soffit
    for (const [s, q0, q1] of [[-1, c0, c3], [1, c1, c2]] as const) {
      const lo = Math.max(p.from[1], y - rise / n - 0.35)
      quad(c.paper, riser, f, [[q0[0], lo, q0[2]], [q1[0], lo, q1[2]], q1, q0], [su * s, 0, sv * s])
    }
  }
  // the soffit under it
  const lo: V3[] = [[fu - su * hw, p.from[1], fv - sv * hw], [fu + su * hw, p.from[1], fv + sv * hw], [tu + su * hw, p.to[1] - 0.35, tv + sv * hw], [tu - su * hw, p.to[1] - 0.35, tv - sv * hw]]
  quad(c.paper, f === AUD ? P.black : P.plaster, f, lo, [0, -1, 0])
}

function styleBeam(c: Ctx, p: Extract<Part, { kind: 'beam' }>) {
  // the flights' balustrades: a white parapet, its rail on top
  const f = frameOf(p)
  c.paper.use(f === AUD ? P.cream : P.beige, f.yaw).bar(p.from, p.to, p.width, p.depth)
  const up: V3 = [0, 0.58, 0]
  const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  c.paper.use(f === AUD ? P.gold : P.terracotta, f.yaw).bar(add(p.from, up), add(p.to, up), 0.18, 0.08)
}

// ── the ceilings ──────────────────────────────────────────────────────────────────────────────────────────────────

function ceilings(c: Ctx) {
  const A = AUD
  const S = SCHOOL
  // the auditorio's foyer (round the porch's recess), with its Déco cornice and globe pendants
  const fo = c.ceil(A_CEIL.foyer)
  const y = A_CEIL.foyer
  const { w, n, s, porch, foyerHall: fh } = AP
  for (const [u0, u1, v0, v1] of [[w - 0.25, fh, n, porch.cheeks[0]], [w - 0.25, fh, porch.cheeks[1], s], [porch.back - 0.25, fh, porch.cheeks[0], porch.cheeks[1]]] as [number, number, number, number][])
    quad(fo, P.plaster, A, [[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]], [0, -1, 0])
  for (const [u, v] of [[-20, -5], [-20, 4.5], [-17, 0], [-21, 8], [-17, -8.5]] as V2[]) {
    bar(fo, P.brass, A, [u, y - 1.2, v], [u, y, v], 0.03)
    cyl(fo, P.glow, A, u, v, 0.35, y - 1.6, y - 1.2, 8, P.glow)
  }
  // the hall's timber gable on its white arched trusses (w05), its gable ends magenta, the stage's lighting bar
  const ha = c.ceil(A_CEIL.eaves)
  const e = A_CEIL.eaves
  const r = A_CEIL.ridge
  const v0 = n
  const v1 = AP.arcade - 0.125
  const vc = (v0 + v1) / 2
  const u0 = fh
  const u1 = AP.stageBack
  quad(ha, P.timber, A, [[u0, e, v0], [u1, e, v0], [u1, r, vc], [u0, r, vc]], [0, -1, 0.3])
  quad(ha, P.timber, A, [[u0, e, v1], [u1, e, v1], [u1, r, vc], [u0, r, vc]], [0, -1, -0.3])
  quad(ha, P.magenta, A, [[u0, e, v0], [u0, e, v1], [u0, r, vc]], [1, 0, 0])
  quad(ha, P.black, A, [[u1, e, v0], [u1, e, v1], [u1, r, vc]], [-1, 0, 0])
  // clerestory panes in the west gable, over the balcony (w05)
  for (let k = 0; k < 5; k++) {
    const vv = vc - 4 + k * 2
    const hh = e + (r - e) * (1 - Math.abs(vv - vc) / (vc - v0)) - 0.6
    quad(ha, P.glow, A, [[u0 + 0.05, e + 0.4, vv - 0.7], [u0 + 0.05, e + 0.4, vv + 0.7], [u0 + 0.05, Math.max(e + 0.8, hh), vv + 0.7], [u0 + 0.05, Math.max(e + 0.8, hh), vv - 0.7]], [1, 0, 0])
  }
  for (let u = -12; u <= 12; u += 4) {
    // each truss: an arch from the north wall's pilaster to the ridge and down to the south one
    const pts: V3[] = []
    for (let k = 0; k <= 12; k++) {
      const t = k / 12
      const vv = v0 + 0.2 + (v1 - v0 - 0.4) * t
      const yy = 7.0 + (r - 0.35 - 7.0) * Math.sin(Math.PI * t) ** 0.6
      pts.push([u, yy, vv])
    }
    for (let k = 0; k < 12; k++) bar(ha, P.trussWhite, A, pts[k]!, pts[k + 1]!, 0.16, 0.22)
    // its ties up to the timber
    for (const t of [0.25, 0.75]) {
      const vv = v0 + 0.2 + (v1 - v0 - 0.4) * t
      const yy = 7.0 + (r - 0.35 - 7.0) * Math.sin(Math.PI * t) ** 0.6
      const roofY = e + (r - e) * (1 - Math.abs(vv - vc) / (vc - v0))
      bar(ha, P.trussWhite, A, [u, yy, vv], [u, roofY, vv], 0.08)
    }
  }
  // the lighting bar over the stage's front, its cans
  bar(ha, P.steel, A, [7.6, 6.6, v0 + 0.3], [7.6, 6.6, v1 - 0.3], 0.1)
  for (const vv of [-9, -6.5, -4, -2.5, 0, 2.5]) {
    bar(ha, P.steel, A, [7.6, 6.6, vv], [7.6, e + 0.6, vv], 0.03)
    cyl(ha, P.black, A, 7.75, vv, 0.16, 6.15, 6.5, 6, P.glow, 0.13)
  }
  // the south range's flat ceiling (the aisle, its rooms, the dressing room) with lamp panels
  const so = c.ceil(A_CEIL.south)
  const ys = A_CEIL.south
  for (const [a0, a1, b0, b1] of [[fh, AP.stageBack, AP.arcade + 0.125, s], [AP.stageBack, AP.e, AP.backSouth + 0.125, s]] as [number, number, number, number][]) {
    quad(so, P.plaster, A, [[a0, ys, b0], [a1, ys, b0], [a1, ys, b1], [a0, ys, b1]], [0, -1, 0])
    for (let u = a0 + 2; u < a1 - 1; u += 4) box(so, P.glow, A, u - 0.6, u + 0.6, ys - 0.06, ys - 0.02, (b0 + b1) / 2 - 0.3, (b0 + b1) / 2 + 0.3, { top: false, bottom: true })
  }
  // the backstage's, with a pipe grid
  const ba = c.ceil(A_CEIL.back)
  quad(ba, P.black, A, [[AP.stageBack, A_CEIL.back, n], [AP.e, A_CEIL.back, n], [AP.e, A_CEIL.back, AP.backSouth - 0.125], [AP.stageBack, A_CEIL.back, AP.backSouth - 0.125]], [0, -1, 0])
  for (const u of [17, 21]) bar(ba, P.steel, A, [u, A_CEIL.back - 0.6, n + 0.2], [u, A_CEIL.back - 0.6, AP.backSouth - 0.4], 0.06)

  // the school's upper rooms (and the strip west of the courtyard's gable), with their lamp panels
  const ro = c.ceil(S_CEIL.rooms)
  const yr = S_CEIL.rooms
  const { court } = SP
  const W0 = -30.1
  for (const [a0, a1, b0, b1] of [[SP.w, SP.e, SP.n, court.n - 0.25], [SP.w, SP.e, court.s + 0.25, SP.s], [court.e + 0.25, SP.e, court.n, court.s], [SP.w, W0, court.n, court.s]] as [number, number, number, number][]) {
    quad(ro, P.plaster, S, [[a0, yr, b0], [a1, yr, b0], [a1, yr, b1], [a0, yr, b1]], [0, -1, 0])
    const long = a1 - a0 > b1 - b0
    if (long && b1 - b0 > 3) for (let u = a0 + 2.5; u < a1 - 1.5; u += 5) box(ro, P.glow, S, u - 0.6, u + 0.6, yr - 0.06, yr - 0.02, (b0 + b1) / 2 - 0.3, (b0 + b1) / 2 + 0.3, { top: false, bottom: true })
  }
  // the courtyard's pale gable (w06): its sheets, its gable ends, the space-frame trusses, the banners hanging from them
  const co = c.ceil(S_CEIL.eaves - 0.05, true)
  const ce = S_CEIL.eaves
  const cr = S_CEIL.ridge
  const b0 = court.n
  const b1 = court.s
  const bc = (b0 + b1) / 2
  const a1 = court.e
  quad(co, P.roof, S, [[W0, ce, b0], [a1, ce, b0], [a1, cr, bc], [W0, cr, bc]], [0, -1, 0.3])
  quad(co, P.roof, S, [[W0, ce, b1], [a1, ce, b1], [a1, cr, bc], [W0, cr, bc]], [0, -1, -0.3])
  quad(co, P.roofSteel, S, [[W0, ce, b0], [W0, ce, b1], [W0, cr, bc]], [1, 0, 0])
  quad(co, P.roofSteel, S, [[a1, ce, b0], [a1, ce, b1], [a1, cr, bc]], [-1, 0, 0])
  // the fascia from the west strip's ceiling up to the gable's eaves
  quad(co, P.beige, S, [[W0, yr, b0], [W0, yr, b1], [W0, ce, b1], [W0, ce, b0]], [1, 0, 0])
  const roofAt = (v: number) => ce + (cr - ce) * (1 - Math.abs(v - bc) / (bc - b0))
  for (let u = -28; u < a1 - 0.5; u += 4.4) {
    bar(co, P.roofSteel, S, [u, ce, b0 + 0.1], [u, ce, b1 - 0.1], 0.12)
    for (let k = 0; k < 8; k++) {
      const va = b0 + ((b1 - b0) * k) / 8
      const vb = b0 + ((b1 - b0) * (k + 1)) / 8
      bar(co, P.roofSteel, S, [u, ce, k % 2 ? vb : va], [u, roofAt(k % 2 ? va : vb) - 0.08, k % 2 ? va : vb], 0.06)
    }
  }
  for (const v of [b0 + 4, bc - 4, bc, bc + 4, b1 - 4]) bar(co, P.roofSteel, S, [W0, roofAt(v) - 0.12, v], [a1, roofAt(v) - 0.12, v], 0.08)
  // the banners (w06): long paper strips in the four colours, in staggered rows under the trusses
  const COL = [P.red, P.yellow, P.blue, P.green]
  let k = 0
  for (let u = -25.8; u < 22; u += 4.4) {
    for (let v = -9; v <= 9; v += 2.25) {
      const uu = u + ((k * 7) % 5) * 0.35 - 0.7
      const top = ce - 0.02
      const len = 1.8 + ((k * 5) % 4) * 0.3
      quad(co, COL[k % 4]!, S, [[uu - 0.45, top - len, v], [uu + 0.45, top - len, v], [uu + 0.45, top, v], [uu - 0.45, top, v]], [0, 0, 1])
      k++
    }
  }
}

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function build(): InteriorBuilt {
  for (const p of checkInterior(PARTS)) console.warn(`[prieto interior] blueprint: ${p}`)
  const ceils = new Map<string, { sheet: Sheet; y: number; grid: boolean }>()
  const spins: { sheet: Sheet; spin: Spin }[] = []
  const tagged = (s: Sheet) => s.tag(0, 'white')
  const c: Ctx = {
    paper: tagged(new Sheet()),
    floor: tagged(new Sheet()),
    inlay: tagged(new Sheet()),
    mirror: tagged(new Sheet()),
    ceil: (y, grid = false) => {
      const k = `${y}${grid ? 'g' : ''}`
      if (!ceils.has(k)) ceils.set(k, { sheet: tagged(new Sheet()), y, grid })
      return ceils.get(k)!.sheet
    },
    spin: (f, pivot, axis, rate) => {
      const sheet = tagged(new Sheet())
      const ax = D(f, ...axis)
      const l = Math.hypot(...ax)
      spins.push({ sheet, spin: { pivot: W(f, ...pivot), axis: [ax[0] / l, ax[1] / l, ax[2] / l], rate } })
      return sheet
    },
    people: [],
    person: (f, u, y, v, [du, dv], seed, pose, wave) => {
      const [dx, , dz] = D(f, du, 0, dv)
      c.people.push({ at: W(f, u, y, v), yaw: Math.atan2(dx, dz), seed, pose, wave })
    },
    prints: new Prints(),
  }
  for (const p of PARTS) {
    if (p.kind === 'box') styleBox(c, p)
    else if (p.kind === 'deck') styleDeck(c, p)
    else if (p.kind === 'stair') styleStair(c, p)
    else if (p.kind === 'beam') styleBeam(c, p)
    else if (p.kind === 'vessel') {
      const [u, v] = toLocal(SCHOOL, [p.at[0], p.at[2]])
      cyl(c.paper, P.terracotta, SCHOOL, u, v, 3.0, S_PATIO, S_PATIO + 0.35, 24, P.steps)
    }
  }
  ceilings(c)
  furnish(c)
  // the sheets, into meshes: the floors and the inlays pulled toward the camera a step each (they lie over the stage's
  // lawn and each other)
  const layer = <M extends THREE.Material>(m: M, k: number) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: InteriorBuilt['meshes'] = []
  let triangles = 0
  const push = (sheet: Sheet, material: THREE.Material, extra: Partial<InteriorBuilt['meshes'][number]> = {}) => {
    if (!sheet.triangles) return
    meshes.push({ geometry: sheet.build(), material, ...extra })
    triangles += sheet.triangles
  }
  const paper = mosaicMaterial()
  push(c.paper, paper)
  push(c.floor, layer(mosaicMaterial(), 1))
  push(c.inlay, layer(mosaicMaterial(), 2))
  push(c.mirror, mosaicMaterial({ mirror: true }))
  const grid = mosaicMaterial({ grid: true })
  for (const { sheet, y, grid: g } of ceils.values()) push(sheet, g ? grid : paper, { ceiling: y })
  for (const { sheet, spin } of spins) push(sheet, paper, { spin })
  const people = peopleGeometry(c.people)
  meshes.push({ geometry: people, material: peopleMaterial() })
  triangles += people.attributes.position!.count / 3
  const prints = c.prints.mesh()
  meshes.push(prints)
  triangles += c.prints.triangles
  return { meshes, triangles }
}

