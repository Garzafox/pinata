// PROTOTYPE — the Papalote Museo del Niño, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler →
// papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic). Faces choose their papers themselves, so
// nothing is a decal laid flush on a wall:
//   halls (the naves)   drawn here wall by wall: each long wall and gable cut into cells at its openings, a cell brick or
//                       a window (glass) or a door; brick pilasters standing 12 cm proud at the bays (sunk 2 cm into the
//                       wall); the gables' upper brick; the monitors' glazed sides. The hall's own roof planes aren't
//                       drawn: the roof sheets cover them
//   canopies            the terracotta roof sheets as closed slabs, long strips down the slope, drawn front faces only
//   slopes              the lawn and the banks, their kerbs; the ramp in pale concrete
//   decks               the ground in layers (the plazas, the round, its ring, each its own sheet with more polygon
//                       offset than the one under it, ../l.ts); the skylights' white stone rims and steel railings; the
//                       big skylight's flat mirror glass and the leaf's faceted hump, under white space-frame members
//                       laid on a triangle grid, each of the grid's three directions at its own height (the kit's grid
//                       is square; the triangles are geometry)
//   walls, boxes        white concrete on the straight grid; the rills' dark water between concrete lips
//   vessels, pipes      the red drum and its planted oculus, the planter; the red rails and hoops
//   signs               the logo, a crisp print 6 cm off the brick (./logo)
// Every face is tagged with its part's index and its role (a window in a brick nave is 'glass', a railing 'accent').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Deck, type Hall, type Part, ROLES, type Role, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, mul, norm, sub } from '../../../kit/sheet'
import { ALONG, yawX, yawZ } from '../../info'
import { logoFace } from './logo'
import { PAINT } from './paint'

export interface Sheets {
  /** the house mosaic: brick, doors, the drum, the planter, the beds, the rails and railings */
  paper: Sheet
  /** the straight grid: white concrete (parapets, fin, vents, the ramp's walls), the rims, the space frame */
  panels: Sheet
  /** the roof sheets (front faces only: from far above a slab's underside z-fought its top) */
  roof: Sheet
  /** the lawn plateau and its banks with their kerbs */
  lawn: Sheet
  /** the ground's layers: 1 the plaza paving; 2 the round's plaza, the ramp, the roof path and the yard; 3 the round's
   *  blue ring; 4 the rills */
  ground1: Sheet
  ground2: Sheet
  ground3: Sheet
  rill: Sheet
  /** mirror glass: the windows, the monitors' glazing, the skylights */
  glass: Sheet
  /** meshes with their own material (the printed logos) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the naves' yaw: the tile grid squared to them (x across, z along) */
const NAVE_YAW = yawZ(ALONG)

/** a face's direction and middle, as the router sees it */
interface Tri { c: V3; n: V3 }

/** lay a geometry triangle by triangle, each on the sheet and in the paper `pick` chooses for it */
function routed(g: THREE.BufferGeometry, role: Role, pick: (t: Tri) => [Sheet, Paint, number]) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3]
    const nn = cross(sub(b, a), sub(c, a))
    if (Math.hypot(...nn) < 1e-9) continue
    const [sheet, paint, yaw] = pick({ c: mul(add(add(a, b), c), 1 / 3), n: norm(nn) })
    sheet.role(role).use(paint, yaw).tri(a, b, c)
  }
  if (n !== g) n.dispose()
  g.dispose()
}

/** a whole geometry in one paper */
const lay = (sheet: Sheet, g: THREE.BufferGeometry, role: Role, paint: Paint, yaw = NAVE_YAW, lock = -1) => sheet.role(role).use(paint, yaw, lock).geometry(g)

/** a flat polygon (any shape) at height y, its triangles facing up */
function flatPoly(sheet: Sheet, poly: V2[], y: number) {
  const ix = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), [])
  for (const [a, b, c] of ix) sheet.face([poly[a!]!, poly[b!]!, poly[c!]!].map(([x, z]): V3 => [x, y, z]), [0, 1, 0])
}

// ── the naves ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** an opening in a wall: its span along the wall (a) and up it (y), and what it is */
interface Opening { a0: number; a1: number; y0: number; y1: number; kind: 'window' | 'door' }

/** the naves' openings (u06, u07, u08, the drone): the long walls' window rows (sill, head) in bays of about 4.4 m, one
 *  row on the museum nave, two on the IMAX nave; the gables' doors and windows (x from the gable's middle) */
const NAVE = {
  imax: { rows: [[1.1, 3.1], [4.6, 6.6]], gables: { '+': { door: [2.4, 3.3], windows: [-3.8, 3.8] }, '-': { door: [2.4, 3.3], windows: [-3.8, 3.8] } } },
  museo: { rows: [[1.1, 3.3]], gables: { '+': { door: [2.6, 3.5], windows: [-5.4, -3.3, 3.3, 5.4] }, '-': { door: [2.4, 3.3], windows: [-3.8, 3.8] } } },
} as const
const WIN_W = 1.3
const BAY = 4.4
const PIER_W = 0.5
const PIER_OUT = 0.12

/** a wall cut into cells at its openings: each cell brick, a window or a door, facing `out` */
function cells(s: Sheets, F: (a: number, y: number) => V3, out: V3, span: [number, number], top: number, openings: Opening[], role: Role) {
  const as = [...new Set([span[0], span[1], ...openings.flatMap((o) => [o.a0, o.a1])])].sort((a, b) => a - b)
  const ys = [...new Set([0, top, ...openings.flatMap((o) => [o.y0, o.y1])])].sort((a, b) => a - b)
  for (let i = 0; i + 1 < as.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const [a0, a1, y0, y1] = [as[i]!, as[i + 1]!, ys[j]!, ys[j + 1]!]
      const am = (a0 + a1) / 2
      const ym = (y0 + y1) / 2
      const o = openings.find((q) => am > q.a0 && am < q.a1 && ym > q.y0 && ym < q.y1)
      const q = [F(a0, y0), F(a1, y0), F(a1, y1), F(a0, y1)]
      if (o?.kind === 'window') s.glass.role('glass').use(PAINT.window, NAVE_YAW).face(q, out)
      else s.paper.role(role).use(o ? PAINT.door : PAINT.brick, NAVE_YAW).face(q, out)
    }
}

/** a corner pilaster's centre from the corner: its end stands inside the other wall, not in its plane */
const CORNER_PIER = PIER_W / 2 + 0.03

function nave(s: Sheets, p: Hall) {
  const look = NAVE[p.id as keyof typeof NAVE]
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, y, p.at[1] - x * sn + z * c]
  const X: V3 = [c, 0, -sn]
  const Z: V3 = [sn, 0, c]
  const h = p.width / 2
  const L = p.length / 2
  const cl = p.clerestory!
  const E = p.eaves
  // the long walls: bays of about BAY, a window centred in each, per row; a pilaster at every bay's edge
  const bays = Math.max(1, Math.round((2 * L) / BAY))
  const bw = (2 * L) / bays
  for (const k of [1, -1]) {
    const openings: Opening[] = []
    for (let b = 0; b < bays; b++) {
      const m = -L + bw * (b + 0.5)
      for (const [y0, y1] of look.rows) openings.push({ a0: m - WIN_W / 2 - 0.1, a1: m + WIN_W / 2 + 0.1, y0, y1, kind: 'window' })
    }
    cells(s, (a, y) => W(k * h, y, a), mul(X, k), [-L, L], E, openings, p.role)
    for (let b = 0; b <= bays; b++) {
      const a = Math.max(-L + CORNER_PIER, Math.min(L - CORNER_PIER, -L + bw * b))
      const o = k * (h + PIER_OUT / 2 - 0.02)
      s.paper.role(p.role).use(PAINT.pier, NAVE_YAW).bar(W(o, 0, a), W(o, E - 0.25, a), PIER_W, PIER_OUT + 0.02, Z)
    }
    // the monitor's glazed side
    s.glass.role('glass').use(PAINT.clerestory, NAVE_YAW).face([W(k * cl.half, cl.base, -L), W(k * cl.half, cl.base, L), W(k * cl.half, cl.top, L), W(k * cl.half, cl.top, -L)], mul(X, k))
  }
  // the gables: a door in the middle and windows either side (both rows on the IMAX nave), then the upper brick
  for (const k of [1, -1] as const) {
    const gl = look.gables[k > 0 ? '+' : '-']
    const openings: Opening[] = [{ a0: -gl.door[0] / 2, a1: gl.door[0] / 2, y0: 0, y1: gl.door[1], kind: 'door' }]
    for (const [i, [y0, y1]] of look.rows.entries()) {
      for (const x of gl.windows) openings.push({ a0: x - WIN_W / 2, a1: x + WIN_W / 2, y0, y1, kind: 'window' })
      if (i > 0) openings.push({ a0: -WIN_W / 2, a1: WIN_W / 2, y0, y1, kind: 'window' })
    }
    const F = (a: number, y: number) => W(a, y, k * L)
    const out = mul(Z, k)
    cells(s, F, out, [-h, h], E, openings, p.role)
    const sheet = s.paper.role(p.role).use(PAINT.pier, NAVE_YAW)
    sheet.face([F(-h, E), F(h, E), F(cl.half, cl.base), F(-cl.half, cl.base)], out)
    sheet.face([F(-cl.half, cl.base), F(cl.half, cl.base), F(cl.half, cl.top), F(-cl.half, cl.top)], out)
    sheet.face([F(-cl.ridgeHalf, cl.top), F(cl.ridgeHalf, cl.top), F(0, p.ridge)], out)
    // the pilasters: at the corners and either side of the door
    for (const a of [-(h - CORNER_PIER), -2.1, 2.1, h - CORNER_PIER]) {
      const o = k * (L + PIER_OUT / 2 - 0.02)
      s.paper.bar(W(a, 0, o), W(a, E - 0.25, o), PIER_W, PIER_OUT + 0.02, X)
    }
  }
}

/** a roof sheet: a closed slab under its four top corners, its top in long strips down the slope, the rest dark */
function roofSheet(s: Sheets, p: Extract<Part, { kind: 'canopy' }>) {
  const top = p.corners
  const down = (q: V3): V3 => [q[0], q[1] - p.thick, q[2]]
  const bot = top.map(down) as [V3, V3, V3, V3]
  s.roof.role(p.role).use(PAINT.roof, NAVE_YAW, 1).face([...top], [0, 1, 0])
  s.roof.use(PAINT.roofUnder, NAVE_YAW, 1).face([...bot], [0, -1, 0])
  const mid = mul(add(add(top[0], top[1]), add(top[2], top[3])), 0.25)
  s.roof.use(PAINT.roofUnder, NAVE_YAW)
  for (let i = 0; i < 4; i++) {
    const a = top[i]!
    const b = top[(i + 1) % 4]!
    const q = [a, b, down(b), down(a)]
    s.roof.face(q, sub(mul(add(a, b), 0.5), mid))
  }
}

// ── the skylights ─────────────────────────────────────────────────────────────────────────────────────────────────

/** the space frame's members: bars laid on a triangle grid over the glass, clipped to its outline, each direction at its
 *  own height (so no two tops lie in one plane where they cross) */
const MEMBER_W = 0.12
function spaceFrame(s: Sheets, poly: V2[], y: number, spacing: number, role: Role) {
  const cx = poly.reduce((t, q) => t + q[0], 0) / poly.length
  const cz = poly.reduce((t, q) => t + q[1], 0) / poly.length
  s.panels.role(role).use(PAINT.frame, NAVE_YAW)
  for (let k = 0; k < 3; k++) {
    const ang = NAVE_YAW + (k * Math.PI) / 3
    const d: V2 = [Math.sin(ang), Math.cos(ang)]
    const nrm: V2 = [-d[1], d[0]]
    const proj = poly.map(([x, z]) => (x - cx) * nrm[0] + (z - cz) * nrm[1])
    const top = 0.06 + 0.05 * k
    for (let m = Math.ceil(Math.min(...proj) / spacing); m * spacing <= Math.max(...proj); m++) {
      const o: V2 = [cx + nrm[0] * m * spacing, cz + nrm[1] * m * spacing]
      // where the line crosses the outline
      const ts: number[] = []
      for (let i = 0; i < poly.length; i++) {
        const [ax, az] = poly[i]!
        const [bx, bz] = poly[(i + 1) % poly.length]!
        const sa = (ax - o[0]) * nrm[0] + (az - o[1]) * nrm[1]
        const sb = (bx - o[0]) * nrm[0] + (bz - o[1]) * nrm[1]
        if ((sa > 0) === (sb > 0)) continue
        const f = sa / (sa - sb)
        ts.push((ax + (bx - ax) * f - o[0]) * d[0] + (az + (bz - az) * f - o[1]) * d[1])
      }
      ts.sort((a, b) => a - b)
      for (let i = 0; i + 1 < ts.length; i += 2) {
        const [t0, t1] = [ts[i]! + 0.1, ts[i + 1]! - 0.1]
        if (t1 - t0 < 0.4) continue
        const yc = y + (top - 0.02) / 2
        const at = (t: number): V3 => [o[0] + d[0] * t, yc, o[1] + d[1] * t]
        s.panels.bar(at(t0), at(t1), MEMBER_W, top + 0.02)
      }
    }
  }
}

/** the big skylight: flat mirror glass at its deck's top over the atrium, its sides white down to the rim, the space
 *  frame over it */
function bigSkylight(s: Sheets, p: Deck, rimTop: number) {
  s.glass.role('glass').use(PAINT.skyGlass, NAVE_YAW, 1)
  flatPoly(s.glass, p.outline, p.y)
  skirt(s, p.outline, rimTop, p.y, 'white')
  spaceFrame(s, p.outline, p.y, 3.2, 'white')
}

/** the sides of a raised glass, white, from the rim up to its edge */
function skirt(s: Sheets, poly: V2[], y0: number, y1: number, role: Role) {
  s.panels.role(role).use(PAINT.white, NAVE_YAW)
  const cx = poly.reduce((t, q) => t + q[0], 0) / poly.length
  const cz = poly.reduce((t, q) => t + q[1], 0) / poly.length
  poly.forEach(([x, z], i) => {
    const [x1, z1] = poly[(i + 1) % poly.length]!
    const outDir: V3 = [(x + x1) / 2 - cx, 0, (z + z1) / 2 - cz]
    s.panels.face([[x, y0, z], [x1, y0, z1], [x1, y1, z1], [x, y1, z]], outDir)
  })
}

/** the leaf: a faceted hump of glass, its facets fanned from a peak over its middle to its edge (6 cm over its rim's
 *  top at the edge), white members along every facet's edge */
function leafSkylight(s: Sheets, p: Deck, rimTop: number) {
  const poly = p.outline
  const edge = rimTop + 0.1
  // the peak: the outline's area centroid, at the deck's top
  let A = 0
  let px = 0
  let pz = 0
  poly.forEach(([x0, z0], i) => {
    const [x1, z1] = poly[(i + 1) % poly.length]!
    const w = x0 * z1 - x1 * z0
    A += w
    px += (x0 + x1) * w
    pz += (z0 + z1) * w
  })
  const peak: V3 = [px / (3 * A), p.y, pz / (3 * A)]
  s.glass.role('glass').use(PAINT.skyGlass, NAVE_YAW, 1)
  poly.forEach(([x, z], i) => {
    const [x1, z1] = poly[(i + 1) % poly.length]!
    s.glass.face([[x, edge, z], [x1, edge, z1], peak], [0, 1, 0])
  })
  skirt(s, poly, rimTop, edge, 'white')
  s.panels.role('white').use(PAINT.frame, NAVE_YAW)
  poly.forEach(([x, z], i) => {
    const [x1, z1] = poly[(i + 1) % poly.length]!
    const lift: V3 = [0, 0.05, 0]
    s.panels.bar(add([x, edge, z], lift), add(peak, lift), MEMBER_W, 0.1)
    s.panels.bar(add([x, edge, z], [0, 0.04, 0]), add([x1, edge, z1], [0, 0.04, 0]), MEMBER_W, 0.1)
  })
}

// ── the ground ────────────────────────────────────────────────────────────────────────────────────────────────────

const GROUND: Record<string, [keyof Sheets, Paint]> = {
  plaza: ['ground1', PAINT.paving],
  'juegos-plaza': ['ground2', PAINT.round],
  'juegos-ring': ['ground3', PAINT.ring],
  'path-roof': ['ground2', PAINT.path],
  yard: ['ground2', PAINT.gravel],
}

function deck(s: Sheets, p: Deck, parts: Part[]) {
  const rim = parts.find((q): q is Deck => q.kind === 'deck' && q.id === `${p.id}-rim`)
  if (p.id === 'skylight' && rim) return bigSkylight(s, p, rim.y)
  if (p.id === 'skylight-leaf' && rim) return leafSkylight(s, p, rim.y)
  const [slab, rails] = piecesOf(p)
  if (p.id.endsWith('-rim')) {
    // the pale stone rim, its sides white; the steel railing round it
    routed(slab!.geometry, p.role, ({ n }) => (n[1] > 0.5 ? [s.panels, PAINT.rimStone, NAVE_YAW] : [s.panels, PAINT.white, NAVE_YAW]))
    if (rails) lay(s.paper, rails.geometry, 'accent', PAINT.railing)
    return
  }
  if (p.id === 'court-bed') return routed(slab!.geometry, p.role, ({ n }) => (n[1] > 0.5 ? [s.paper, PAINT.bed, NAVE_YAW] : [s.paper, PAINT.kerb, NAVE_YAW]))
  const [sheet, paint] = GROUND[p.id] ?? ['ground1', PAINT.paving]
  lay(s[sheet] as Sheet, slab!.geometry, p.role, paint, NAVE_YAW, 1)
  if (rails) lay(s.paper, rails.geometry, 'accent', PAINT.railing)
}

function slope(s: Sheets, p: Extract<Part, { kind: 'slope' }>) {
  const [top, walls] = piecesOf(p)
  if (/ramp/.test(p.id)) {
    lay(s.ground2, top!.geometry, p.role, PAINT.path, NAVE_YAW)
    lay(s.ground2, walls!.geometry, 'concrete', PAINT.kerb, NAVE_YAW)
    return
  }
  lay(s.lawn, top!.geometry, p.role, p.id === 'roof' ? PAINT.lawn : PAINT.bank, NAVE_YAW, 1)
  lay(s.lawn, walls!.geometry, 'concrete', PAINT.kerb, NAVE_YAW)
}

// ── the rest ──────────────────────────────────────────────────────────────────────────────────────────────────────

function vessel(s: Sheets, p: Extract<Part, { kind: 'vessel' }>) {
  const [side, top] = p.id === 'juegos' ? [PAINT.drum, PAINT.drumTop] : p.id === 'juegos-oculus' ? [PAINT.drum, PAINT.bed] : [PAINT.concrete, PAINT.bed]
  for (const piece of piecesOf(p)) routed(piece.geometry, piece.role, ({ n }) => [s.paper, n[1] > 0.5 ? top : side, NAVE_YAW])
}

function box(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const [piece] = piecesOf(p)
  if (p.id.startsWith('channel-')) return routed(piece!.geometry, p.role, ({ n }) => [s.rill, n[1] > 0.5 ? PAINT.water : PAINT.kerb, p.yaw ?? 0])
  lay(s.panels, piece!.geometry, piece!.role, PAINT.white, p.yaw ?? 0)
}

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  // the museum nave's logo, the whole mark; the fin's, the butterfly alone
  s.extra.push(logoFace({ at: p.at, yaw: p.yaw, size: p.size, out: 0.06, words: p.id === 'logo' }))
}

function style(s: Sheets, p: Part, parts: Part[]) {
  switch (p.kind) {
    case 'hall':
      if (p.id === 'imax' || p.id === 'museo') return nave(s, p)
      // the ramp's walls, rising with it
      for (const piece of piecesOf(p)) lay(s.panels, piece.geometry, piece.role, PAINT.white, p.yaw)
      return
    case 'canopy':
      return roofSheet(s, p)
    case 'deck':
      return deck(s, p, parts)
    case 'slope':
      return slope(s, p)
    case 'wall': {
      const [piece] = piecesOf(p)
      return lay(s.panels, piece!.geometry, piece!.role, PAINT.white, yawX(norm2([p.to[0] - p.from[0], p.to[1] - p.from[1]])))
    }
    case 'box':
      return box(s, p)
    case 'vessel':
      return vessel(s, p)
    case 'pipe':
      for (const piece of piecesOf(p)) lay(s.paper, piece.geometry, 'accent', PAINT.red)
      return
    case 'sign':
      return sign(s, p)
    default:
      for (const piece of piecesOf(p)) lay(s.paper, piece.geometry, piece.role, PAINT.white)
  }
}

const norm2 = ([x, z]: V2): V2 => {
  const l = Math.hypot(x, z) || 1
  return [x / l, z / l]
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, parts: Part[], p: Part, index: number) {
  for (const sh of [s.paper, s.panels, s.roof, s.lawn, s.ground1, s.ground2, s.ground3, s.rill, s.glass]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p, parts)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}

