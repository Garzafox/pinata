// PROTOTYPE — Casa Rosa y Archivo Histórico, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler →
// papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic), after the Prieto pair's and the Centro de
// las Artes' L (copied, not imported). Nothing is laid over a wall: every face with openings is cut into cells along the
// openings' and the bands' edges (`layFace`), each cell in its own paper (the wall's band, a window's surround or its
// soldier-course lintel), and each window is set back into its reveals, its pane on the glass sheet in the glass role
// (so it glows at night), its sill a bar whose top is the reveal's floor. Nothing touching lies flush: the faces inside
// a neighbour aren't laid (`hidden`), a block's top is laid only where no roof deck lies over it (`topCells`), no deck's
// underside is laid.
//   boxes      the Casa Rosa's pink stucco blocks (white frieze, white-framed windows, the porch door, eave brackets)
//              and its plinths; the Archivo's brick range and wings over their dark basement (barred windows), its
//              corbelled bands, stone sills and lintels, the entrance bay on its piers with its balcony course, the
//              stepped clock gable (`clock`) and its crisp clock print, the iron-grille door, the skylight, the plant
//   canopies   the Casa Rosa's hips: each of the four sheets is laid on its own, its top in the barrel-tile paper (the
//              end sheets' 2 cm apex edge closed to the ridge's end, so the four tops meet edge to edge along the hips
//              and the ridge: no gap, no lap), its soffit, its eave's fascia; ridge and hip caps ride over the joints;
//              the wing's lean-to; the porch's flat roof with its ceiling
//   decks      the porch's terracotta floor, the landing, the flat roofs; the ground on two depth layers: the gravel
//              plaza, the walk and the patio, then the brick apron over the gravel
//   the rest   the porch posts (with caps and bases), real stepped stairs (`steps`), the cheek walls with stone caps,
//              the brick well with its stone coping
// Every face is tagged with its part's index and its role (a window in a wall is 'glass').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { piecesOf } from '../../../kit/massing'
import { hallW } from '../../../kit/geometry'
import { type Box, type Canopy, type Deck, type Hall, type Part, type Pipe, ROLES, type Role, type Stair, type V2, type V3, type Vessel } from '../../../kit/parts'
import { ENTRANCE } from '../../blueprint'
import { type Sheet, add, cross, dot, len, mul, norm, sub } from '../../../kit/sheet'
import { ARCHIVO, CASA, type Frame, yawZ } from '../../info'
import { CLOCK_INK, PAINT, type Paint } from './paint'

export interface Sheets {
  /** the walls, the trim, the soffits, the flat roofs, the steps, the posts, the well: the house mosaic */
  paper: Sheet
  /** the rooftop plant, on the kit's straight grid */
  metal: Sheet
  /** the barrel-tile roof sheets' tops (front faces only, with ribs: ../l.ts roofPaper) */
  roof: Sheet
  /** the windows, the doors' glass, the skylight: nothing modelled behind them, so the mirror paper */
  glass: Sheet
  /** the ground's two layers (../l.ts): the gravel plaza, the walk and the patio; the brick apron 6 cm over the gravel */
  ground: Sheet
  inlay: Sheet
  /** meshes with their own material (the clock's print) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const frameOf = (p: Part): Frame => (p.id.startsWith('casa') ? CASA : ARCHIVO)
/** a plan point in a building's frame (u, v) */
const toFrame = (f: Frame, [x, z]: V2): V2 => [(x - f.centre[0]) * f.u[0] + (z - f.centre[1]) * f.u[1], (x - f.centre[0]) * f.v[0] + (z - f.centre[1]) * f.v[1]]
/** n centres spread evenly over a…b */
const spread = (a: number, b: number, n: number) => Array.from({ length: n }, (_, k) => a + ((k + 0.5) * (b - a)) / n)

// ── laying helpers ────────────────────────────────────────────────────────────────────────────────────────────────

/** a geometry laid triangle by triangle, each in the paper `pick` chooses for it from its middle and its normal; with
 *  `skipDown`, without its downward faces (a slab's underside on the ground or on a wall's top) */
function routed(sheet: Sheet, g: THREE.BufferGeometry, role: Role, yaw: number, pick: (c: V3, n: V3) => Paint, skipDown = false) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3]
    const nn = cross(sub(b, a), sub(c, a))
    if (len(nn) < 1e-9) continue
    const nu = norm(nn)
    if (skipDown && nu[1] < -0.9) continue
    sheet.role(role).use(pick(mul(add(add(a, b), c), 1 / 3), nu), yaw).tri(a, b, c)
  }
  if (n !== g) n.dispose()
  g.dispose()
}
/** a part's massing pieces in one paper (without their undersides) */
function plain(sheet: Sheet, p: Part, paint: Paint, yaw: number, skipDown = true) {
  for (const piece of piecesOf(p)) routed(sheet, piece.geometry, piece.role, yaw, () => paint, skipDown)
  sheet.role(p.role)
}

// ── faces with openings ───────────────────────────────────────────────────────────────────────────────────────────

/** an opening set back into the wall (its s along the face in the building's frame, y over the box's foot): its pane's
 *  paper (on the glass sheet if `glass`), its reveals' paper, and a sill bar under it reaching `sill` past each side */
interface Pane { s0: number; s1: number; y0: number; y1: number; paint: Paint; glass: boolean; reveal: Paint; depth: number; sill?: { paint: Paint; over: number }
  /** a recess whose back is another part's face (the Archivo's doors): not laid */
  open?: boolean }
/** a flush cell of another paper in the wall's plane (a window's surround, a lintel's soldier course) */
interface Panel { s0: number; s1: number; y0: number; y1: number; paint: Paint }
interface FaceLook { panes?: Pane[]; panels?: Panel[] }
type Side = '+x' | '-x' | '+z' | '-z'
interface Look {
  /** the wall's papers by height (over the box's foot): [up to y, paper] */
  bands: [number, Paint][]
  /** where the faces start (over the box's foot): a plinth's top hides what's under it; per side where one differs (a
   *  face seen only over a neighbour's top) */
  base?: number
  bases?: Partial<Record<Side, number>>
  faces?: Partial<Record<Side, FaceLook>>
  /** faces never seen (inside a neighbour): not laid */
  hidden?: Side[]
  /** the top's paper; null: not laid (a roof covers all of it) */
  top: Paint | null
  /** the decks lying over the top: it's laid only where none of them does (no two tops flush or 6 cm apart) */
  covers?: string[]
  /** the underside's paper, for a block standing clear of the ground */
  under?: Paint
}
/** a face in the world: the middle of its foot, along it (t, toward the frame's + axis), out of it, half its length, its
 *  height, and its middle's coordinate along the frame's axis */
interface Face { o: V3; t: V3; n: V3; half: number; h: number; mid: number }

function layFace(s: Sheets, f: Face, look: Look, side: Side, role: Role, yaw: number) {
  const P = (u: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, u), UP, y), f.n, d)
  const fl = look.faces?.[side] ?? {}
  const y0 = look.bases?.[side] ?? look.base ?? 0
  const y1 = f.h
  const bandAt = (y: number) => look.bands.find(([t]) => y < t)?.[1] ?? look.bands[look.bands.length - 1]![1]
  const loc = <T extends { s0: number; s1: number }>(q: T): T => ({ ...q, s0: q.s0 - f.mid, s1: q.s1 - f.mid })
  const panes = (fl.panes ?? []).map(loc).filter((q) => q.s0 > -f.half + 0.05 && q.s1 < f.half - 0.05)
  const panels = (fl.panels ?? []).map(loc).map((q) => ({ ...q, s0: Math.max(q.s0, -f.half), s1: Math.min(q.s1, f.half) })).filter((q) => q.s1 > q.s0)
  const inR = (v: number, a: number, b: number) => v > a + 1e-6 && v < b - 1e-6
  const items = [...panes, ...panels]
  const xs = [...new Set([-f.half, f.half, ...items.flatMap((q) => [q.s0, q.s1]).filter((v) => inR(v, -f.half, f.half))])].sort((a, b) => a - b)
  const ys = [...new Set([y0, y1, ...look.bands.map(([t]) => t).filter((t) => inR(t, y0, y1)), ...items.flatMap((q) => [q.y0, q.y1]).filter((v) => inR(v, y0, y1))])].sort((a, b) => a - b)
  const inside = (q: { s0: number; s1: number; y0: number; y1: number }, x: number, y: number) => x > q.s0 && x < q.s1 && y > q.y0 && y < q.y1
  for (let j = 0; j + 1 < ys.length; j++) {
    const [ya, yb] = [ys[j]!, ys[j + 1]!]
    const cy = (ya + yb) / 2
    const cells: (Paint | null)[] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2
      if (panes.some((q) => inside(q, cx, cy))) cells.push(null)
      else cells.push(panels.find((q) => inside(q, cx, cy))?.paint ?? bandAt(cy))
    }
    // each row's runs of one paper laid as one face
    for (let i = 0; i < cells.length; ) {
      const c = cells[i]
      let k = i + 1
      while (k < cells.length && cells[k] === c) k++
      if (c) s.paper.role(role).use(c, yaw).face([P(xs[i]!, ya), P(xs[k]!, ya), P(xs[k]!, yb), P(xs[i]!, yb)], f.n)
      i = k
    }
  }
  for (const q of panes) {
    const [a, b, R] = [q.s0, q.s1, q.depth]
    const sheet = q.glass ? s.glass : s.paper
    if (!q.open) sheet.role(q.glass ? 'glass' : role).use(q.paint, yaw).face([P(a, q.y0, -R), P(b, q.y0, -R), P(b, q.y1, -R), P(a, q.y1, -R)], f.n)
    s.paper.role(role).use(q.reveal, yaw)
    s.paper.face([P(a, q.y0), P(a, q.y1), P(a, q.y1, -R), P(a, q.y0, -R)], f.t)
    s.paper.face([P(b, q.y0), P(b, q.y1), P(b, q.y1, -R), P(b, q.y0, -R)], mul(f.t, -1))
    s.paper.face([P(a, q.y1), P(b, q.y1), P(b, q.y1, -R), P(a, q.y1, -R)], DOWN)
    if (!q.sill) {
      s.paper.face([P(a, q.y0), P(b, q.y0), P(b, q.y0, -R), P(a, q.y0, -R)], UP)
      continue
    }
    // the sill: 8 cm tall, from the pane back in the reveal to 8 cm proud; its top is the reveal's floor
    const out = 0.08
    const o = q.sill.over
    s.paper.role(role).use(q.sill.paint, yaw).bar(P(a - o, q.y0 - 0.04, (out - R) / 2), P(b + o, q.y0 - 0.04, (out - R) / 2), out + R, 0.08, f.n)
  }
}

/** a box's faces (its local x and z), each with its middle's coordinate along the frame's axis */
function boxFaces(p: Box, fr: Frame): Record<Side, Face> {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const c: V3 = p.at
  const along = (q: V3, d: V2) => (q[0] - fr.centre[0]) * d[0] + (q[2] - fr.centre[1]) * d[1]
  const face = (n: V3, t: V3, off: number, half: number): Face => {
    const o = add(c, n, off)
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

/** a box's plan rectangle in its building's frame */
function rectOf(p: Box, fr: Frame): [number, number, number, number] {
  const [cu, cv] = toFrame(fr, [p.at[0], p.at[2]])
  return [cu - p.size[0] / 2, cu + p.size[0] / 2, cv - p.size[2] / 2, cv + p.size[2] / 2]
}

/** the cells of a rectangle (u0, u1, v0, v1) that none of the covers' rectangles lie over, merged along each row */
function topCells(r: [number, number, number, number], covers: [number, number, number, number][]): [number, number, number, number][] {
  const [u0, u1, v0, v1] = r
  const inR = (x: number, a: number, b: number) => x > a + 1e-6 && x < b - 1e-6
  const us = [...new Set([u0, u1, ...covers.flatMap((c) => [c[0], c[1]]).filter((x) => inR(x, u0, u1))])].sort((a, b) => a - b)
  const vs = [...new Set([v0, v1, ...covers.flatMap((c) => [c[2], c[3]]).filter((x) => inR(x, v0, v1))])].sort((a, b) => a - b)
  const out: [number, number, number, number][] = []
  for (let j = 0; j + 1 < vs.length; j++) {
    const cv = (vs[j]! + vs[j + 1]!) / 2
    let start: number | null = null
    for (let i = 0; i + 1 < us.length; i++) {
      const cu = (us[i]! + us[i + 1]!) / 2
      const open = !covers.some((c) => cu > c[0] && cu < c[1] && cv > c[2] && cv < c[3])
      if (open && start === null) start = us[i]!
      if (!open && start !== null) {
        out.push([start, us[i]!, vs[j]!, vs[j + 1]!])
        start = null
      }
    }
    if (start !== null) out.push([start, u1, vs[j]!, vs[j + 1]!])
  }
  return out
}

function facade(s: Sheets, parts: Part[], p: Box, look: Look) {
  const fr = frameOf(p)
  const yaw = p.yaw ?? 0
  const faces = boxFaces(p, fr)
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) {
    if (look.hidden?.includes(side)) continue
    layFace(s, faces[side], look, side, p.role, yaw)
  }
  const y = p.at[1] + p.size[1]
  const at = (u: number, v: number, yy: number): V3 => fr.at3(u, yy, v)
  if (look.top) {
    const covers = (look.covers ?? []).flatMap((id) => {
      const d = parts.find((q): q is Deck => q.id === id && q.kind === 'deck')
      if (!d) return []
      const pts = d.outline.map((q) => toFrame(fr, q))
      return [[Math.min(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[1]))] as [number, number, number, number]]
    })
    s.paper.role(p.role).use(look.top, yaw)
    for (const [u0, u1, v0, v1] of topCells(rectOf(p, fr), covers)) s.paper.face([at(u0, v0, y), at(u1, v0, y), at(u1, v1, y), at(u0, v1, y)], UP)
  }
  if (look.under) {
    const [u0, u1, v0, v1] = rectOf(p, fr)
    s.paper.role(p.role).use(look.under, yaw).face([at(u0, v0, p.at[1]), at(u1, v0, p.at[1]), at(u1, v1, p.at[1]), at(u0, v1, p.at[1])], DOWN)
  }
}

/** a plain box's faces on one sheet in one paper, less the sides and ends it names */
function slab(sheet: Sheet, p: Box, paint: Paint, role: Role, skip: (Side | 'top' | 'bottom')[]) {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const C = (i: number, y: number, j: number) => add(add(add(p.at, ex, (i * sx) / 2), ez, (j * sz) / 2), UP, y)
  sheet.role(role).use(paint, yaw)
  const quads: [Side | 'top' | 'bottom', V3[], V3][] = [
    ['+x', [C(1, 0, -1), C(1, 0, 1), C(1, h, 1), C(1, h, -1)], ex],
    ['-x', [C(-1, 0, -1), C(-1, 0, 1), C(-1, h, 1), C(-1, h, -1)], mul(ex, -1)],
    ['+z', [C(-1, 0, 1), C(1, 0, 1), C(1, h, 1), C(-1, h, 1)], ez],
    ['-z', [C(-1, 0, -1), C(1, 0, -1), C(1, h, -1), C(-1, h, -1)], mul(ez, -1)],
    ['top', [C(-1, h, -1), C(1, h, -1), C(1, h, 1), C(-1, h, 1)], UP],
    ['bottom', [C(-1, 0, -1), C(1, 0, -1), C(1, 0, 1), C(-1, 0, 1)], DOWN],
  ]
  for (const [k, q, n] of quads) if (!skip.includes(k)) sheet.face(q, n)
}

// ── the looks ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a Casa Rosa window: its pane set 10 cm back in white reveals, a white surround 14 cm wide round its sides and head,
 *  a white sill */
function casaWin(c: number, w: number, y0: number, y1: number): FaceLook {
  return {
    panes: [{ s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.window, glass: true, reveal: PAINT.trim, depth: 0.1, sill: { paint: PAINT.trim, over: 0.2 } }],
    panels: [{ s0: c - w / 2 - 0.14, s1: c + w / 2 + 0.14, y0, y1: y1 + 0.14, paint: PAINT.trim }],
  }
}
/** a door's foot on the plinth: 2 cm over its top, so the reveal's floor is not in its plane */
const SILL = 0.72
/** its doors: dark timber set back in white reveals, a white surround, no sill */
function casaDoor(c: number, w: number, y0: number, y1: number): FaceLook {
  return {
    panes: [{ s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.door, glass: false, reveal: PAINT.trim, depth: 0.12 }],
    panels: [{ s0: c - w / 2 - 0.16, s1: c + w / 2 + 0.16, y0, y1: y1 + 0.16, paint: PAINT.trim }],
  }
}
/** an Archivo sash window: its pane set 12 cm back in brick reveals, a stone sill, a soldier-course lintel over it */
function archWin(c: number, y0: number, y1: number, w = 1.15): FaceLook {
  return {
    panes: [{ s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.sash, glass: true, reveal: PAINT.brick, depth: 0.12, sill: { paint: PAINT.stone, over: 0.1 } }],
    panels: [{ s0: c - w / 2 - 0.1, s1: c + w / 2 + 0.1, y0: y1, y1: y1 + 0.26, paint: PAINT.band }],
  }
}
/** a basement window in the plinth: dark bars set 8 cm back */
const barWin = (c: number, w = 0.9): FaceLook => ({ panes: [{ s0: c - w / 2, s1: c + w / 2, y0: 0.3, y1: 0.98, paint: PAINT.bars, glass: true, reveal: PAINT.basement, depth: 0.08 }] })
const merge = (...ls: FaceLook[]): FaceLook => ({ panes: ls.flatMap((l) => l.panes ?? []), panels: ls.flatMap((l) => l.panels ?? []) })

// the Casa Rosa (in its frame: the block u −9.95…12.5, v −11.1…12.25; the wing u −14.72…−9.95, v −11.1…0.4; the annex
// u −1.9…4.3, v −16.1…−11.0): two storeys of tall windows over the plinth, the ground floor's at 1.3–3.1 m, the upper
// floor's at 4.3–6.1 m, a white frieze under the eaves
const G: [number, number] = [1.3, 3.1]
const U: [number, number] = [4.3, 6.1]
const W = 1.1
const rows = (cs: number[], [y0, y1]: [number, number], w = W) => cs.map((c) => casaWin(c, w, y0, y1))
const CASA_LOOK: Look = {
  bands: [[6.7, PAINT.rosa], [99, PAINT.trim]],
  base: 0.7,
  top: null,
  faces: {
    // the south front behind the porch: the door in line with the steps, a window between each pair of posts and one
    // past each end of the porch; five over them
    '+z': merge(casaDoor(2.3, 1.5, SILL, 3.1), ...rows([-8.3, -4.05, 7.65, 11.35], G), ...rows([-8.3, -4.05, 2.3, 7.65, 11.35], U)),
    // the north side: none behind the annex on the ground floor
    '-z': merge(...rows([-7.7, -3.2, 5.8, 10.3], G), ...rows(spread(-9.95, 12.5, 5), U)),
    // the west front over the wing's roof (v > 0.4)
    '-x': merge(...rows([3.6, 8.8], G), ...rows([3.6, 8.8], U)),
    // the east side, a door onto the patio
    '+x': merge(...rows([-8.77, -4.1, 0.57, 9.9], G), casaDoor(5.24, 1.3, SILL, 3.1), ...rows(spread(-11.1, 12.25, 5), U)),
  },
}
const WING_LOOK: Look = {
  bands: [[5.35, PAINT.rosa], [99, PAINT.trim]],
  base: 0.7,
  top: null,
  hidden: ['+x'],
  faces: {
    '-x': merge(...rows(spread(-11.1, 0.4, 3), G, 1.0), ...rows(spread(-11.1, 0.4, 3), [3.8, 4.95], 1.0)),
    '-z': merge(...rows([-12.33], G, 1.0), ...rows([-12.33], [3.8, 4.95], 1.0)),
    '+z': merge(...rows([-12.33], G, 1.0), ...rows([-12.33], [3.8, 4.95], 1.0)),
  },
}
const ANNEX_LOOK: Look = {
  bands: [[0.5, PAINT.rosaPlinth], [3.0, PAINT.rosa], [99, PAINT.trim]],
  top: PAINT.trim,
  covers: ['casa-annex-roof'],
  hidden: ['+z'],
  faces: {
    '-z': merge(...rows([-0.2, 2.6], [0.9, 2.5], 1.0)),
    '-x': casaDoor(-13.6, 1.0, 0, 2.3),
    '+x': casaWin(-13.6, 1.0, 0.9, 2.5),
  },
}
const PLINTH_LOOK: Look = { bands: [[99, PAINT.rosaPlinth]], top: PAINT.rosaPlinth }

// the Archivo (in its frame: the range u −22.75…22.75, v −11.07…0.5; the west wing u −22.75…−14.5 and the east wing
// u 10.5…22.75, v 0.5…11.07; the bay u −2.2…4.2): two storeys of sash windows over the raised basement (1.3 m), the
// ground floor's at 2.0–4.1 m, the upper floor's at 5.5–7.7 m (w01, w02); a corbelled band at the first floor and under
// the parapet; 7 bays west of the entrance and 8 east (w02)
const AG: [number, number] = [2.0, 4.1]
const AU: [number, number] = [5.5, 7.7]
const NORTH = [...spread(-22.75, -2.2, 7), ...spread(4.2, 22.75, 8)]
const ENDS_RANGE = spread(-11.07, 0.5, 3)
const ENDS_WING = spread(0.5, 11.07, 3)
const COURT = spread(-14.5, 10.5, 8)
const WEST_S = spread(-22.75, -14.5, 3)
const EAST_S = spread(10.5, 22.75, 4)
/** the bay's flank windows' middles (the bay u −2.2…4.2 round 1.0, the porch's pilasters −0.65…2.65) */
const BAY_FLANKS = [-1.45, 3.45]
const arch = (cs: number[]) => merge(...cs.flatMap((c) => [archWin(c, ...AG), archWin(c, ...AU)]))
const bars = (cs: number[]) => merge(...cs.map((c) => barWin(c)))
const BRICK_BANDS: [number, Paint][] = [[4.55, PAINT.brick], [4.85, PAINT.band], [8.35, PAINT.brick], [8.65, PAINT.band], [99, PAINT.brick]]
const PIER_BANDS: [number, Paint][] = [[1.18, PAINT.basement], [1.3, PAINT.stone], [99, PAINT.brick]]
const SHADE_BANDS: [number, Paint][] = [[1.18, PAINT.basement], [99, PAINT.shade]]
const ROOFS = ['archivo-roof', 'archivo-roof-w', 'archivo-roof-e', 'archivo-roof-end-w', 'archivo-roof-end-e']
const LOOKS: Record<string, Look> = {
  'casa': CASA_LOOK,
  'casa-wing': WING_LOOK,
  'casa-annex': ANNEX_LOOK,
  'casa-plinth': PLINTH_LOOK,
  'casa-wing-plinth': { ...PLINTH_LOOK, hidden: ['+x'] },
  'archivo': { bands: BRICK_BANDS, base: 1.3, top: PAINT.stone, covers: ROOFS, faces: { '-z': arch(NORTH), '-x': arch(ENDS_RANGE), '+x': arch(ENDS_RANGE), '+z': arch(COURT) } },
  'archivo-wing-w': { bands: BRICK_BANDS, base: 1.3, top: PAINT.stone, covers: ROOFS, hidden: ['-z'], faces: { '-x': arch(ENDS_WING), '+x': arch(ENDS_WING), '+z': arch(WEST_S) } },
  'archivo-wing-e': { bands: BRICK_BANDS, base: 1.3, top: PAINT.stone, covers: ROOFS, hidden: ['-z'], faces: { '-x': arch(ENDS_WING), '+x': arch(ENDS_WING), '+z': arch(EAST_S) } },
  // the raised basement: its barred windows under the windows above, a stone water table on its ledge
  'archivo-plinth': { bands: [[1.18, PAINT.basement], [99, PAINT.stone]], top: PAINT.stone, faces: { '-z': bars(NORTH), '-x': bars(ENDS_RANGE), '+x': bars(ENDS_RANGE), '+z': bars(COURT) } },
  'archivo-wing-w-plinth': { bands: [[1.18, PAINT.basement], [99, PAINT.stone]], top: PAINT.stone, hidden: ['-z'], faces: { '-x': bars(ENDS_WING), '+x': bars(ENDS_WING), '+z': bars(WEST_S) } },
  'archivo-wing-e-plinth': { bands: [[1.18, PAINT.basement], [99, PAINT.stone]], top: PAINT.stone, hidden: ['-z'], faces: { '-x': bars(ENDS_WING), '+x': bars(ENDS_WING), '+z': bars(EAST_S) } },
  // the entrance bay, from the ground (w01): the wall's bands, the stair hall's window over the balcony (w01, w02: 1.15 ×
  // 1.3 m, its head in line with the upper windows'), a sash window in each flank beside the porch on both storeys over
  // a barred basement window (w01, w02: the flank's 1.55 m takes 0.85 m, centred clear of the balcony's end block), the
  // doors' deep recess behind the porch (its back the doors' own face); its back seen only over the range's wall top
  // (9.3 m)
  'archivo-bay': {
    bands: [[1.18, PAINT.basement], [1.3, PAINT.stone], ...BRICK_BANDS], top: PAINT.stone, bases: { '+z': 9.3 },
    faces: {
      '-z': merge(archWin(1.0, 6.4, 7.7), ...BAY_FLANKS.flatMap((c) => [archWin(c, ...AG, 0.85), archWin(c, ...AU, 0.85), barWin(c, 0.85)]), {
        panes: [{ s0: ENTRANCE.door.u0, s1: ENTRANCE.door.u1, y0: ENTRANCE.door.y0, y1: ENTRANCE.door.y1, paint: PAINT.grille, glass: true, reveal: PAINT.shade, depth: 0.3, open: true }],
        // the porch's back wall, in its shadow
        panels: [{ s0: ENTRANCE.porch.u0, s1: ENTRANCE.porch.u1, y0: ENTRANCE.porch.y0, y1: ENTRANCE.porch.y1, paint: PAINT.shade }],
      }),
    },
  },
  // the porch (w01): its square piers and the pilasters on the bay's face, plain brick (their stepped capitals:
  // `capital`); the lintel slab, a soldier course over the opening under the deeper band brick's cornice, its underside
  // the porch's shaded ceiling, its top the balcony's stone floor; the balcony's brick parapet under a stone coping, its
  // corner blocks over the piers and its end blocks at the bay (their stepped caps: `cap`)
  'archivo-pier-w': { bands: PIER_BANDS, top: null },
  'archivo-pier-e': { bands: PIER_BANDS, top: null },
  'archivo-pilaster-w': { bands: SHADE_BANDS, top: null, hidden: ['+z'] },
  'archivo-pilaster-e': { bands: SHADE_BANDS, top: null, hidden: ['+z'] },
  'archivo-lintel': { bands: [[0.36, PAINT.soldier], [99, PAINT.band]], top: PAINT.stone, under: PAINT.shade, hidden: ['+z'] },
  'archivo-balcony-n': { bands: [[0.78, PAINT.brick], [99, PAINT.band]], top: PAINT.stone },
  'archivo-balcony-w': { bands: [[0.78, PAINT.brick], [99, PAINT.band]], top: PAINT.stone, hidden: ['+z'] },
  'archivo-balcony-e': { bands: [[0.78, PAINT.brick], [99, PAINT.band]], top: PAINT.stone, hidden: ['+z'] },
  'archivo-balcony-post-w': { bands: [[0.78, PAINT.brick], [0.9, PAINT.band], [99, PAINT.brick]], top: null, under: PAINT.band },
  'archivo-balcony-post-e': { bands: [[0.78, PAINT.brick], [0.9, PAINT.band], [99, PAINT.brick]], top: null, under: PAINT.band },
  'archivo-balcony-end-w': { bands: [[0.78, PAINT.brick], [99, PAINT.band]], top: null, under: PAINT.band, hidden: ['+z'] },
  'archivo-balcony-end-e': { bands: [[0.78, PAINT.brick], [99, PAINT.band]], top: null, under: PAINT.band, hidden: ['+z'] },
}

// ── the eave brackets under the Casa Rosa's hips (w03, w04) ───────────────────────────────────────────────────────

/** struts from 4 cm inside the wall up into the eaves' soffit (bedded 3 cm into it), about every 2.2 m along the main block's walls (none over
 *  the wing's lean-to) */
function brackets(s: Sheets, p: Box) {
  const f = CASA
  const top = p.at[1] + p.size[1]
  const t = Math.tan((26 * Math.PI) / 180)
  // the soffit's height a distance d out from the wall (the sheets hang 15 cm under their eave line)
  const soffit = (d: number) => top - d * t - 0.15
  const [u0, u1, v0, v1] = rectOf(p, f)
  const runs: [V2, V2, V2][] = [
    // [from, to, out] in (u, v)
    [[u0, v1], [u1, v1], [0, 1]],
    [[u0, v0], [u1, v0], [0, -1]],
    [[u1, v0], [u1, v1], [1, 0]],
    [[u0, 0.9], [u0, v1], [-1, 0]],
  ]
  s.paper.role(p.role).use(PAINT.trim, f.yaw)
  for (const [a, b, o] of runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(2, Math.round(L / 2.2))
    for (let k = 0; k < n; k++) {
      const q = (k + 0.5) / n
      const [u, v] = [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
      const foot = f.at3(u - o[0] * 0.04, 6.45, v - o[1] * 0.04)
      const head = f.at3(u + o[0] * 0.38, soffit(0.38) - 0.03, v + o[1] * 0.38)
      s.paper.bar(foot, head, 0.13, 0.13)
    }
  }
}

// ── the clock gable ───────────────────────────────────────────────────────────────────────────────────────────────

/** the clock gable over the entrance bay (w01): stepped down twice to each side of the clock's block, in brick with
 *  stone on the steps' tops, inside the part's box; the clock a crisp print 6 cm proud of its face */
function clock(s: Sheets, p: Box) {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const Wp = (u: number, y: number, z: number) => add(add(add(p.at, ex, u), UP, y), ez, z)
  const cols: [number, number, number][] = [[-sx / 2, -1.15, 0.42], [-1.15, -0.75, 0.82], [-0.75, 0.75, h], [0.75, 1.15, 0.82], [1.15, sx / 2, 0.42]]
  const [f0, f1] = [-sz / 2, sz / 2]
  for (let k = 0; k < cols.length; k++) {
    const [a, b, hh] = cols[k]!
    s.paper.role(p.role).use(PAINT.brick, yaw)
    s.paper.face([Wp(a, 0, f0), Wp(b, 0, f0), Wp(b, hh, f0), Wp(a, hh, f0)], mul(ez, -1))
    s.paper.face([Wp(a, 0, f1), Wp(b, 0, f1), Wp(b, hh, f1), Wp(a, hh, f1)], ez)
    // the step to the next column (or the end)
    const next = k + 1 < cols.length ? cols[k + 1]![2] : 0
    if (k === 0) s.paper.face([Wp(a, 0, f0), Wp(a, 0, f1), Wp(a, hh, f1), Wp(a, hh, f0)], mul(ex, -1))
    if (next !== hh) {
      const [lo, hi] = [Math.min(next, hh), Math.max(next, hh)]
      s.paper.face([Wp(b, lo, f0), Wp(b, lo, f1), Wp(b, hi, f1), Wp(b, hi, f0)], mul(ex, hh > next ? 1 : -1))
    }
    s.paper.use(PAINT.stone, yaw).face([Wp(a, hh, f0), Wp(b, hh, f0), Wp(b, hh, f1), Wp(a, hh, f1)], UP)
  }
  // the print, on the clock's block, facing out of the gable's front (the bay's north)
  const size = 0.95
  const out = mul(ez, -1)
  const c = add(Wp(0, 0.62, f0), out, 0.06)
  const geometry = new THREE.PlaneGeometry(size, size).rotateY(yawZ([out[0], out[2]])).translate(...c)
  const material = new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  s.extra.push({ geometry, material })
}

/** the clock's face as a crisp canvas print (mipmapped, so it stays clean across the plaza): the bronze frame, the stone
 *  surround, the white dial with its ring, minute ticks, hour bars, 12 · 3 · 6 · 9, the hands at ten past ten */
function clockTexture(px = 512) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = px
  const g = cv.getContext('2d')!
  const m = px / 2
  g.fillStyle = CLOCK_INK.frame
  g.fillRect(0, 0, px, px)
  g.fillStyle = CLOCK_INK.surround
  g.fillRect(px * 0.06, px * 0.06, px * 0.88, px * 0.88)
  g.fillStyle = CLOCK_INK.frame
  g.beginPath()
  g.arc(m, m, px * 0.42, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = CLOCK_INK.dial
  g.beginPath()
  g.arc(m, m, px * 0.39, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = CLOCK_INK.ink
  g.lineCap = 'butt'
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2
    const hour = k % 5 === 0
    const [r0, r1] = [px * (hour ? 0.3 : 0.34), px * 0.37]
    g.lineWidth = px * (hour ? 0.022 : 0.007)
    g.beginPath()
    g.moveTo(m + Math.sin(a) * r0, m - Math.cos(a) * r0)
    g.lineTo(m + Math.sin(a) * r1, m - Math.cos(a) * r1)
    g.stroke()
  }
  g.fillStyle = CLOCK_INK.ink
  g.font = `700 ${Math.round(px * 0.085)}px Georgia, "Times New Roman", serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [t, k] of [['12', 0], ['3', 3], ['6', 6], ['9', 9]] as const) {
    const a = (k / 12) * Math.PI * 2
    g.fillText(t, m + Math.sin(a) * px * 0.235, m - Math.cos(a) * px * 0.235 + px * 0.004)
  }
  const hand = (turn: number, r: number, w: number) => {
    const a = turn * Math.PI * 2
    g.lineWidth = w
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(m - Math.sin(a) * px * 0.04, m + Math.cos(a) * px * 0.04)
    g.lineTo(m + Math.sin(a) * r, m - Math.cos(a) * r)
    g.stroke()
  }
  hand((10 + 10 / 60) / 12, px * 0.19, px * 0.03)
  hand(10 / 60, px * 0.3, px * 0.018)
  g.beginPath()
  g.arc(m, m, px * 0.025, 0, Math.PI * 2)
  g.fill()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** corbelled courses round a block's head (w01): each course [how far proud of the block's faces, its height] from
 *  `y0` up, each prouder than the one under it, so only its underside's ring and its sides show (the last its top too,
 *  in `topPaint`, or none); a face in `back` (against a wall) isn't stepped out or laid */
function corbel(s: Sheets, p: Box, y0: number, courses: [number, number][], paint: Paint, topPaint: Paint | null, back: Side[] = []) {
  const f = ARCHIVO
  const [u0, u1, v0, v1] = rectOf(p, f)
  let y = y0
  for (const [k, [o, h]] of courses.entries()) {
    const [a0, a1] = [u0 - o, u1 + o]
    const [b0, b1] = [v0 - o, back.includes('+z') ? v1 : v1 + o]
    const box: Box = { ...p, at: f.at3((a0 + a1) / 2, y, (b0 + b1) / 2), size: [a1 - a0, h, b1 - b0] }
    const last = k === courses.length - 1
    slab(s.paper, box, paint, p.role, [...back, 'top'])
    if (last && topPaint) slab(s.paper, box, topPaint, p.role, ['+x', '-x', '+z', '-z', 'bottom'])
    y += h
  }
}
/** a pier's capital (w01): two corbelled band-brick courses, 4 then 9 cm proud (a pilaster's only proud of its face),
 *  their top 3 cm into the lintel over it (so it never lies flush with the lintel's underside) */
function capital(s: Sheets, p: Box) {
  const y = p.at[1] + p.size[1] + 0.03
  corbel(s, p, y - 0.3, [[0.04, 0.12], [0.09, 0.18]], PAINT.band, null, p.id.includes('pilaster') ? ['+z'] : [])
}
/** the balcony's corner and end blocks' caps (w01): two corbelled courses, 3 then 6 cm proud, the stone coping on the
 *  top one 3 cm over the block's own top (not laid), so no two tops lie flush */
function cap(s: Sheets, p: Box) {
  const y = p.at[1] + p.size[1] + 0.03
  corbel(s, p, y - 0.21, [[0.03, 0.09], [0.06, 0.12]], PAINT.band, PAINT.stone, p.id.includes('-end-') ? ['+z'] : [])
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function box(s: Sheets, parts: Part[], p: Box) {
  const yaw = p.yaw ?? 0
  const look = LOOKS[p.id]
  if (look) {
    facade(s, parts, p, look)
    if (p.id === 'casa') brackets(s, p)
    if (/^archivo-pi(er|laster)-/.test(p.id)) capital(s, p)
    if (/^archivo-balcony-(post|end)-/.test(p.id)) cap(s, p)
    return
  }
  if (p.id === 'archivo-clock') return clock(s, p)
  // the bottom step under the cheek walls, in the steps' tiles
  if (p.id === 'archivo-steps-foot') return void slab(s.paper, p, PAINT.steps, p.role, ['bottom'])
  // the entrance's iron-grille doors (6 cm proud of the wall, standing on the landing)
  // the entrance's iron-grille doors: only their face, the back of the bay's recess
  if (p.id === 'archivo-doors') return void slab(s.glass, p, PAINT.grille, 'glass', ['+z', '+x', '-x', 'top', 'bottom'])
  if (p.id === 'archivo-skylight') return void slab(s.glass, p, PAINT.skylight, 'glass', ['bottom'])
  if (p.id.startsWith('archivo-plant')) return void slab(s.metal, p, PAINT.plant, p.role, ['bottom'])
  slab(s.paper, p, PAINT.brick, p.role, ['bottom'])
}

// ── canopies: the hips, the lean-to, the porch roof ───────────────────────────────────────────────────────────────

/** the tile frame of a sheet: x along its level edge (the eave), so the barrel tiles' ribs run down the slope */
function levelYaw(cs: V3[]) {
  let best = Infinity
  let d: V3 = [CASA.u[0], 0, CASA.u[1]]
  for (let k = 0; k < cs.length; k++) {
    const e = sub(cs[(k + 1) % cs.length]!, cs[k]!)
    const l = Math.hypot(e[0], e[2])
    if (l < 0.5) continue
    const slope = Math.abs(e[1]) / l
    if (slope < best) (best = slope), (d = e)
  }
  return Math.atan2(-d[2], d[0])
}

/** the outward horizontal of a sheet's edge k (away from the sheet's middle) */
function edgeOut(cs: V3[], k: number): V3 {
  const mid = mul(cs.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / cs.length)
  const e = mul(add(cs[k]!, cs[(k + 1) % cs.length]!), 0.5)
  return [e[0] - mid[0], 0, e[2] - mid[2]]
}

/** a sheet's corners with its corners closer than 5 cm merged (the blueprint's hip ends keep a 2 cm apex edge: a canopy
 *  is a quad; closed here to its middle, the ridge's end) */
function closed(cs: V3[]): V3[] {
  const out: V3[] = []
  for (let k = 0; k < cs.length; k++) {
    const a = cs[k]!
    const b = cs[(k + 1) % cs.length]!
    if (len(sub(b, a)) < 0.05) {
      out.push(mul(add(a, b), 0.5))
      k++
    } else out.push(a)
  }
  // (a merge across the wrap: the first corner was the second of a short pair)
  if (out.length > 3 && len(sub(out[0]!, out[out.length - 1]!)) < 0.05) out.splice(0, 1, mul(add(out[0]!, out.pop()!), 0.5))
  return out
}

/** a half-plane in the Casa Rosa's frame: keep the points with keep × (their u or v − at) ≥ 0 */
interface Clip { axis: 0 | 1; at: number; keep: 1 | -1 }
const side = (q: V3, c: Clip) => c.keep * (toFrame(CASA, [q[0], q[2]])[c.axis] - c.at)

/** a flat polygon cut to a half-plane (Sutherland–Hodgman; heights interpolated along the cut edges) */
function clipPoly(ps: V3[], c: Clip): V3[] {
  const out: V3[] = []
  for (let k = 0; k < ps.length; k++) {
    const a = ps[k]!
    const b = ps[(k + 1) % ps.length]!
    const [da, db] = [side(a, c), side(b, c)]
    if (da >= -1e-9) out.push(a)
    if (da >= -1e-9 !== db >= -1e-9) out.push(add(a, sub(b, a), da / (da - db)))
  }
  return out
}
/** a segment cut to half-planes, or null if nothing's left */
function clipSeg(a: V3, b: V3, clips: Clip[]): [V3, V3] | null {
  let [t0, t1] = [0, 1]
  for (const c of clips) {
    const [da, db] = [side(a, c), side(b, c)]
    if (da < 0 && db < 0) return null
    if (da < 0) t0 = Math.max(t0, da / (da - db))
    else if (db < 0) t1 = Math.min(t1, da / (da - db))
  }
  if (t1 - t0 < 1e-6) return null
  const d = sub(b, a)
  return [add(a, d, t0), add(a, d, t1)]
}

/**
 * Where the Casa Rosa's hips run into each other (the blueprint runs each a little past the joint, so their eaves and
 * soffits overlap there, and where two sheets of one pitch face the same way, the north hip's west end and the south-west
 * hip's west slope, they're one plane: flush, a flicker from afar), each hip is cut at the middle of the overlap: the
 * north hip and the south pair at the valley along v, the south pair at theirs along u. Cut there the sheets meet edge to
 * edge: in the valleys (both slopes at one height on the line) and where two sheets share a plane. The hips' groups and
 * the cuts come from the parts' own corners.
 */
const CLIPS = new WeakMap<Part[], Map<string, Clip[]>>()
const hipOf = (id: string) => (/^casa-roof-(?!wing).*-[a-d]$/.test(id) ? id.slice(0, -2) : null)
function hipClips(parts: Part[]): Map<string, Clip[]> {
  let out = CLIPS.get(parts)
  if (out) return out
  out = new Map()
  const boxes = new Map<string, [number, number, number, number]>()
  for (const p of parts) {
    const g = p.kind === 'canopy' ? hipOf(p.id) : null
    if (!g || p.kind !== 'canopy') continue
    const b = boxes.get(g) ?? [Infinity, -Infinity, Infinity, -Infinity]
    for (const c of p.corners) {
      const [u, v] = toFrame(CASA, [c[0], c[2]])
      boxes.set(g, (b[0] = Math.min(b[0], u), b[1] = Math.max(b[1], u), b[2] = Math.min(b[2], v), b[3] = Math.max(b[3], v), b))
    }
  }
  const gs = [...boxes.keys()]
  for (const g of gs) out.set(g, [])
  for (let i = 0; i < gs.length; i++)
    for (let j = i + 1; j < gs.length; j++) {
      const [A, B] = [boxes.get(gs[i]!)!, boxes.get(gs[j]!)!]
      const ou = Math.min(A[1], B[1]) - Math.max(A[0], B[0])
      const ov = Math.min(A[3], B[3]) - Math.max(A[2], B[2])
      if (ou <= 0 || ov <= 0) continue
      // cut across the narrower overlap, at its middle
      const axis: 0 | 1 = ou < ov ? 0 : 1
      const at = axis ? (Math.max(A[2], B[2]) + Math.min(A[3], B[3])) / 2 : (Math.max(A[0], B[0]) + Math.min(A[1], B[1])) / 2
      const aLow = axis ? A[2] + A[3] < B[2] + B[3] : A[0] + A[1] < B[0] + B[1]
      out.get(gs[i]!)!.push({ axis, at, keep: aLow ? -1 : 1 })
      out.get(gs[j]!)!.push({ axis, at, keep: aLow ? 1 : -1 })
    }
  CLIPS.set(parts, out)
  return out
}

function canopy(s: Sheets, parts: Part[], p: Canopy) {
  const whole = closed([...p.corners])
  const clips = hipClips(parts).get(hipOf(p.id) ?? '') ?? []
  const cs = clips.reduce(clipPoly, whole)
  if (cs.length < 3) return
  const down: V3 = [0, -p.thick, 0]
  const yaw = levelYaw(whole)
  const ys = whole.map((c) => c[1])
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)]
  const edges = cs.map((c, k) => [c, cs[(k + 1) % cs.length]!] as const)
  const level = (y: number) => edges.map(([a, b], k) => (Math.abs(a[1] - y) < 1e-3 && Math.abs(b[1] - y) < 1e-3 ? k : -1)).filter((k) => k >= 0)
  if (p.id === 'casa-porch-roof') {
    // the porch's flat roof: its top, its white ceiling, its fascias (not along the wall it's tucked into)
    s.paper.role(p.role).use(PAINT.porchRoof, CASA.yaw).face(cs, UP)
    s.paper.use(PAINT.soffit, CASA.yaw).face(cs.map((c) => add(c, down)), DOWN)
    const back = level(hi)
    s.paper.use(PAINT.trim, CASA.yaw)
    for (const [k, [a, b]] of edges.entries()) if (!back.includes(k)) s.paper.face([a, b, add(b, down), add(a, down)], edgeOut(cs, k))
    return
  }
  // a tile sheet: its top in the barrel tiles, its soffit, the fascia along what's left of its eave (a cut edge is a
  // valley or a seam in one plane: no fascia)
  s.roof.role(p.role).use(PAINT.roof, yaw, 1).face(cs, UP)
  s.paper.role(p.role).use(PAINT.soffit, yaw, 1).face(cs.map((c) => add(c, down)), DOWN)
  const eaves = level(lo)
  for (const k of eaves) {
    const [a, b] = edges[k]!
    s.paper.face([a, b, add(b, down), add(a, down)], edgeOut(cs, k))
  }
  if (p.id === 'casa-roof-wing') {
    // the lean-to's verges (its high edge is in the block's wall)
    const top = level(hi)
    for (const [k, [a, b]] of edges.entries()) if (!eaves.includes(k) && !top.includes(k)) s.paper.face([a, b, add(b, down), add(a, down)], edgeOut(cs, k))
    return
  }
  // the caps over the joints: the ridge on each hip's first sheet; the two hips on each end sheet (from its eave corners
  // to its apex), riding 3 cm over the line, deep enough to bed into both slopes; cut where the sheets are
  s.paper.use(PAINT.ridge, yaw)
  const cap = (a: V3, b: V3) => {
    const seg = clipSeg(a, b, clips)
    if (seg) s.paper.bar(add(seg[0], UP, 0.03), add(seg[1], UP, 0.03), 0.26, 0.2)
  }
  if (whole.length === 3) {
    const apex = whole.find((c) => Math.abs(c[1] - hi) < 1e-3)!
    for (const c of whole) if (c !== apex) cap(c, apex)
  } else if (p.id.endsWith('-a')) {
    const k = whole.findIndex((c, i) => Math.abs(c[1] - hi) < 1e-3 && Math.abs(whole[(i + 1) % whole.length]![1] - hi) < 1e-3)
    if (k >= 0) cap(whole[k]!, whole[(k + 1) % whole.length]!)
  }
}

// ── stairs ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a flight as solid steps (risers of ≤ 18 cm), from the ground up: treads, risers, its two stepped sides; the last
 *  riser is the landing's own face (not laid twice) */
function steps(s: Sheets, p: Stair, tread: Paint, side: Paint, yaw: number) {
  const lo = p.from
  const hi = p.to
  const run: V3 = [hi[0] - lo[0], 0, hi[2] - lo[2]]
  const L = len(run)
  const d = mul(run, 1 / L)
  const w = norm(cross(d, UP))
  const half = p.width / 2
  const n = Math.max(2, Math.ceil((hi[1] - lo[1]) / 0.18))
  const r = (hi[1] - lo[1]) / n
  const t = L / (n - 1)
  const at = (dist: number, y: number, across: number): V3 => [lo[0] + d[0] * dist + w[0] * across, y, lo[2] + d[2] * dist + w[2] * across]
  s.paper.role(p.role)
  for (let k = 0; k + 1 < n; k++) {
    const h = lo[1] + (k + 1) * r
    const [a, b] = [k * t, (k + 1) * t]
    s.paper.use(tread, yaw).face([at(a, h, -half), at(b, h, -half), at(b, h, half), at(a, h, half)], UP)
    s.paper.face([at(a, k ? h - r : 0, -half), at(a, k ? h - r : 0, half), at(a, h, half), at(a, h, -half)], mul(d, -1))
    s.paper.use(side, yaw)
    for (const sg of [-1, 1]) s.paper.face([at(a, 0, sg * half), at(b, 0, sg * half), at(b, h, sg * half), at(a, h, sg * half)], mul(w, sg))
  }
}

// ── the cheek walls, the downpipes ────────────────────────────────────────────────────────────────────────────────

/** a cheek wall (w01): a brick wedge, its sloping top in brick pavers turned 45° (the photo's herringbone), bordered
 *  along both long edges by a brick-on-edge rowlock standing on the top (its outer face in the wall's face, 6 cm tall:
 *  nothing laid flush on the top, no face overlapping another in one plane) */
function cheek(s: Sheets, p: Hall) {
  const yaw = ARCHIVO.yaw
  // the sides in courses square to the building, the top's pavers turned 45°
  for (const piece of piecesOf(p)) {
    const g = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry
    const q = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i + 2 < q.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [q.getX(i + k), q.getY(i + k), q.getZ(i + k)] as V3) as [V3, V3, V3]
      const nn = cross(sub(b, a), sub(c, a))
      if (len(nn) < 1e-9) continue
      const n = norm(nn)
      if (n[1] < -0.9) continue
      const top = n[1] > 0.5
      s.paper.role(piece.role).use(top ? PAINT.cheekTop : PAINT.brick, top ? yaw + Math.PI / 4 : yaw).tri(a, b, c)
    }
    if (g !== piece.geometry) g.dispose()
    piece.geometry.dispose()
  }
  s.paper.role(p.role)
  // the top's run: the section's corners past its foot, in order from the high end down
  const sec = p.section!
  const run = sec.filter(([, y]) => y > 0.01).sort((a, b) => b[0] - a[0])
  const [w, h] = [0.11, 0.06]
  s.paper.use(PAINT.band, yaw)
  for (const z of [-1, 1]) {
    const zz = z * (p.length / 2 - w / 2)
    for (let k = 0; k + 1 < run.length; k++) {
      const [a, b] = [run[k]!, run[k + 1]!]
      if (Math.abs(a[0] - b[0]) < 0.01) continue
      // the rowlock's axis rides h/2 over the top along its normal
      const d = [b[0] - a[0], b[1] - a[1]]
      const l = Math.hypot(d[0]!, d[1]!)
      const nx = -d[1]! / l
      const ny = d[0]! / l
      const sgn = ny < 0 ? -1 : 1
      const off = (q: [number, number]) => hallW(p, q[0] + sgn * nx * (h / 2), q[1] + sgn * ny * (h / 2), zz)
      s.paper.bar(off(a as [number, number]), off(b as [number, number]), w, h, sub(hallW(p, 0, 0, 1), hallW(p, 0, 0, 0)))
    }
  }
}

/** a downpipe (w01): the iron pipe (its massing tube), and every ~2 m a bracket: a clamp round its front and back into
 *  the wall or the pier it's fixed to, 2 cm into it */
function downpipe(s: Sheets, parts: Part[], p: Pipe) {
  plain(s.paper, p, PAINT.iron, ARCHIVO.yaw)
  const [a, b] = [p.points[0]!, p.points[p.points.length - 1]!]
  const [head, foot] = a[1] > b[1] ? [a, b] : [b, a]
  // the nearest block's face, along the frame's axes: the strap's way
  const f = ARCHIVO
  const dirs: V3[] = [[f.u[0], 0, f.u[1]], [-f.u[0], 0, -f.u[1]], [f.v[0], 0, f.v[1]], [-f.v[0], 0, -f.v[1]]]
  const mid: V3 = [(head[0] + foot[0]) / 2, (head[1] + foot[1]) / 2, (head[2] + foot[2]) / 2]
  const boxes = parts.filter((q): q is Box => q.kind === 'box')
  const reach = (from: V3, d: V3) => {
    for (let t = 0; t < 0.4; t += 0.01) {
      const q = add(from, d, t)
      if (boxes.some((o) => inBox(o, q))) return t
    }
    return Infinity
  }
  let best = { d: dirs[0]!, t: Infinity }
  for (const d of dirs) {
    const t = reach(mid, d)
    if (t < best.t) best = { d, t }
  }
  if (!Number.isFinite(best.t)) return
  s.paper.use(PAINT.iron, ARCHIVO.yaw)
  const span = head[1] - foot[1]
  const n = Math.max(2, Math.round(span / 2))
  for (let k = 0; k < n; k++) {
    const y = foot[1] + (span * (k + 0.5)) / n
    const c: V3 = [foot[0], y, foot[2]]
    const t = reach(c, best.d)
    if (!Number.isFinite(t) || t > 0.3) continue
    // one clamp: a band round the pipe's front running back into the wall
    s.paper.bar(add(c, best.d, -(p.r + 0.025)), add(c, best.d, t + 0.02), p.r * 2 + 0.05, 0.05, cross(best.d, UP))
  }
}
/** is q inside a box part */
function inBox(o: Box, q: V3) {
  const yaw = o.yaw ?? 0
  const d = sub(q, o.at)
  const x = d[0] * Math.cos(yaw) - d[2] * Math.sin(yaw)
  const z = d[0] * Math.sin(yaw) + d[2] * Math.cos(yaw)
  return Math.abs(x) < o.size[0] / 2 && Math.abs(z) < o.size[2] / 2 && d[1] > 0 && d[1] < o.size[1]
}

// ── decks ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function deck(s: Sheets, p: Deck) {
  const yaw = frameOf(p).yaw
  const id = p.id
  const top = (sheet: Sheet, paint: Paint, side: Paint) => {
    for (const piece of piecesOf(p)) routed(sheet, piece.geometry, piece.role, yaw, (_, n) => (n[1] > 0.5 ? paint : side), true)
    sheet.role(p.role)
  }
  if (id === 'archivo-plaza') return top(s.ground, PAINT.gravel, PAINT.gravel)
  if (id === 'casa-walk' || id === 'casa-patio') return top(s.ground, PAINT.walk, PAINT.walk)
  if (id === 'archivo-apron') return top(s.inlay, PAINT.apron, PAINT.apron)
  if (id === 'casa-porch') return top(s.paper, PAINT.terracotta, PAINT.rosaPlinth)
  if (id === 'archivo-landing') return top(s.paper, PAINT.steps, PAINT.brick)
  if (id === 'casa-annex-roof') return top(s.paper, PAINT.porchRoof, PAINT.trim)
  if (id.startsWith('archivo-roof-end')) return top(s.paper, PAINT.redRoof, PAINT.redRoof)
  top(s.paper, PAINT.flat, PAINT.flat)
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, parts: Part[], p: Part) {
  const yaw = frameOf(p).yaw
  switch (p.kind) {
    case 'box':
      return box(s, parts, p)
    case 'canopy':
      return canopy(s, parts, p)
    case 'deck':
      return deck(s, p)
    case 'stair':
      return p.id === 'casa-steps' ? steps(s, p, PAINT.terracotta, PAINT.rosaPlinth, yaw) : steps(s, p, PAINT.steps, PAINT.steps, yaw)
    case 'beam': {
      // a porch post, white, with a cap under the roof and a base on the floor
      plain(s.paper, p, PAINT.trim, yaw)
      const [a, b] = [p.from, p.to]
      s.paper.role(p.role).use(PAINT.trim, yaw)
      s.paper.bar(add(b, UP, -0.22), b, 0.42, 0.42, [CASA.u[0], 0, CASA.u[1]])
      s.paper.bar(add(a, UP, -0.02), add(a, UP, 0.16), 0.4, 0.4, [CASA.u[0], 0, CASA.u[1]])
      return
    }
    case 'hall':
      return cheek(s, p)
    case 'pipe':
      return downpipe(s, parts, p)
    case 'vessel': {
      if (p.id === 'archivo-bin') {
        // the litter bin: its slatted green body, the domed lid a shade darker (over the rim)
        const lid = p.at[1] + 0.79
        for (const piece of piecesOf(p)) routed(s.paper, piece.geometry, piece.role, 0, (c) => (c[1] > lid ? PAINT.binLid : PAINT.bin), true)
        return void s.paper.role(p.role)
      }
      // the hoppers and the shoes: dark iron
      if (/(hopper|shoe)$/.test(p.id)) return plain(s.paper, p, PAINT.iron, ARCHIVO.yaw)
      // the well: its brick curb, a stone coping, the dark floor inside
      const top = p.at[1] + 0.8
      for (const piece of piecesOf(p)) routed(s.paper, piece.geometry, piece.role, 0, (c, n) => (n[1] > 0.5 ? (c[1] > top ? PAINT.stone : PAINT.wellFloor) : PAINT.brick), true)
      return void s.paper.role(p.role)
    }
    default:
      return plain(s.paper, p, PAINT.brick, yaw)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, parts: Part[], p: Part, index: number) {
  for (const sh of [s.paper, s.metal, s.roof, s.glass, s.ground, s.inlay]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, parts, p)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
