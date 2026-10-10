// PROTOTYPE — Papalote's interior, built (./index.ts): the blueprint's parts (./blueprint.ts) drawn in Horno 3 L's tile
// mosaic (../../kit/mosaic, sheet) in Papalote's colours (./paint.ts), and everything that makes the museum a museum
// round them: the zones' boards and signs, the hands-on exhibits (the giant gears, the water table and its boats, the
// wind turbine, Mi Súper's shelves and till, the giant-bubble hoop, the TV studio, the lab, SOY's heart, the easels),
// the kites hung under the trusses, the star piñata; the Megapantalla's seats, screen, speakers, booth and beam; the
// lobby's dulcería, shop and the Monstruo de Aramberri; and its people (../../interior/people.ts), kids and parents.
// What turns (the spin contract): the three giant gears, the turbine's rotor, the carousel and its riders, the kites'
// mobile in the vestíbulo, the bubbles round the bubble tub. One mesh a sheet; the ceilings their own meshes.
import * as THREE from 'three'
import { peopleGeometry, peopleMaterial, type Person } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import { piecesOf } from '../../kit/massing'
import type { Part, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import type { Spin } from '../../types'
import { BLOCKS, BLOCK_D, I_DOOR, MEZZ, M_DOOR, PARTS, SLIDE, THEATRE, TOWER, blockAt, rowBand } from './blueprint'
import { Nave, TILE_YAW, gearShape, kiteShape, starShape } from './draw'
import { A3, FLOOR, NAVE, S3, faceTo } from './frame'
import { PAINT, ZONE } from './paint'
import { type Print, printAtlas, screenTexture } from './prints'

type Mesh = InteriorBuilt['meshes'][number]

const M = new Nave('museo')
const I = new Nave('imax')
const byId = new Map(PARTS.map((p, i) => [p.id, [p, i] as const]))
const idx = (id: string) => byId.get(id)?.[1] ?? -1

/** the papers' sheets */
interface Sheets {
  paper: Sheet
  grid: Sheet
  floor: Sheet
  glass: Sheet
  ceilM: Sheet
  ceilI: Sheet
}

/** the people, the prints, the turning parts, as they're gathered */
interface Extras {
  people: Person[]
  prints: Print[]
  spins: { sheet: Sheet; spin: Spin; riders?: Person[] }[]
}

let seed = 1
const who = (n: Nave, a: number, s: number, face: [number, number], pose: Person['pose'] = 'stand', wave = false, y = FLOOR): Person => ({ at: n.p(a, y, s), yaw: faceTo(...face), seed: seed++, pose, wave })

// ── the walls ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a part's middle in its nave's local frame (a along, s across) */
function local(n: Nave, q: [number, number]) {
  const c = NAVE[n.n].c
  const dx = q[0] - c[0]
  const dz = q[1] - c[1]
  return [dx * A3[0] + dz * A3[2], dx * S3[0] + dz * S3[2]] as [number, number]
}

/** a long wall part (along a), drawn as a block: its outer face, top and ends in brick, its inner face (toward the
 *  nave's middle) cut at `splits` into the papers `inner` gives; windows on the inner face in glass, 5 cm proud, with
 *  white sills */
function wall(sh: Sheets, n: Nave, id: string, inner: (a: number) => Paint, windows: { at: number; w: number; y0: number; y1: number }[] = [], splits: number[] = []) {
  const [p, i] = byId.get(id)!
  if (p.kind !== 'wall') return
  const [fa, s] = local(n, p.from)
  const [ta] = local(n, p.to)
  const t = p.thick / 2
  const [a0, a1] = [Math.min(fa, ta), Math.max(fa, ta)]
  // the inner side: +s for the north wall (s < 0), −s for the south
  const k = s < 0 ? 1 : -1
  sh.paper.tag(i, 'rust')
  n.box(sh.paper, PAINT.brick, a0, a1, 0, p.height, s - t, s + t, PAINT.pier, k > 0 ? 's' : 'n')
  const si = s + k * t
  const cuts = [a0, ...splits.filter((q) => q > a0 && q < a1), a1]
  for (let j = 0; j + 1 < cuts.length; j++) {
    const [b0, b1] = [cuts[j]!, cuts[j + 1]!]
    sh.paper.use(inner((b0 + b1) / 2), TILE_YAW).face([n.p(b0, 0, si), n.p(b1, 0, si), n.p(b1, p.height, si), n.p(b0, p.height, si)], k > 0 ? S3 : [-S3[0], 0, -S3[2]])
  }
  for (const w of windows) {
    const sw = s + k * (t + 0.05)
    sh.glass.tag(i, 'glass').use(PAINT.window, TILE_YAW).face([n.p(w.at - w.w / 2, w.y0, sw), n.p(w.at + w.w / 2, w.y0, sw), n.p(w.at + w.w / 2, w.y1, sw), n.p(w.at - w.w / 2, w.y1, sw)], k > 0 ? S3 : [-S3[0], 0, -S3[2]])
    const [q0, q1] = k > 0 ? [si, si + 0.14] : [si - 0.14, si]
    n.box(sh.paper, PAINT.white, w.at - w.w / 2 - 0.08, w.at + w.w / 2 + 0.08, w.y0 - 0.1, w.y0, q0, q1)
  }
}

/** a wall across the nave (along s), or a lintel box: its +a face in `east`, its −a face in `west`, the rest in `rest` */
function endWall(sh: Sheet, n: Nave, id: string, east: Paint, west: Paint, rest: Paint = PAINT.pier) {
  const [p, i] = byId.get(id)!
  sh.tag(i, 'rust')
  let box: [number, number, number, number, number, number]
  if (p.kind === 'wall') {
    const [a, s0] = local(n, p.from)
    const [, s1] = local(n, p.to)
    box = [a - p.thick / 2, a + p.thick / 2, 0, p.height, Math.min(s0, s1), Math.max(s0, s1)]
  } else if (p.kind === 'box') {
    const [a, s] = local(n, [p.at[0], p.at[2]])
    box = [a - p.size[0] / 2, a + p.size[0] / 2, p.at[1], p.at[1] + p.size[1], s - p.size[2] / 2, s + p.size[2] / 2]
  } else return
  const [a0, a1, y0, y1, s0, s1] = box
  n.box(sh, rest, a0, a1, y0, y1, s0, s1, rest, 'we')
  sh.use(east, TILE_YAW).face([n.p(a1, y0, s0), n.p(a1, y0, s1), n.p(a1, y1, s1), n.p(a1, y1, s0)], A3)
  sh.use(west, TILE_YAW).face([n.p(a0, y0, s0), n.p(a0, y0, s1), n.p(a0, y1, s1), n.p(a0, y1, s0)], [-A3[0], 0, -A3[2]])
}

/** the long walls' windows: the exterior's bays (../variants/l/kinds.ts NAVE: bays of about 4.4 m, a 1.3 m window
 *  centred in each, sill and head per row) */
function bays(halfL: number, rows: [number, number][], keep: (a: number) => boolean) {
  const n = Math.max(1, Math.round((2 * halfL) / 4.4))
  const bw = (2 * halfL) / n
  const out: { at: number; w: number; y0: number; y1: number }[] = []
  for (let b = 0; b < n; b++) {
    const m = -halfL + bw * (b + 0.5)
    if (keep(m)) for (const [y0, y1] of rows) out.push({ at: m, w: 1.5, y0, y1 })
  }
  return out
}

function shells(sh: Sheets) {
  // the museum: brick inside and out, the windows of its one row (1.1–3.3 m)
  const mRows: [number, number][] = [[1.1, 3.3]]
  const mWin = bays(NAVE.museo.halfL, mRows, () => true)
  wall(sh, M, 'm-wall-n', () => PAINT.brick, mWin.filter((w) => w.at > MEZZ.a1 + 0.9 || w.at < MEZZ.a0 - 1))
  wall(sh, M, 'm-wall-s', () => PAINT.brick, mWin)
  for (const id of ['m-wall-w', 'm-wall-e-n', 'm-wall-e-s', 'm-lintel-e']) endWall(sh.paper, M, id, PAINT.brick, PAINT.brick, PAINT.brick)
  // the museum's gable windows (the exterior's: either side of the door, x ±3.3 and ±5.4) on the east wall's inner face
  for (const s of [-5.4, -3.3, 3.3, 5.4]) {
    const a = NAVE.museo.inL - 0.05
    sh.glass.tag(idx('m-wall-e-n'), 'glass').use(PAINT.window, TILE_YAW).face([M.p(a, 1.1, s - 0.65), M.p(a, 1.1, s + 0.65), M.p(a, 3.3, s + 0.65), M.p(a, 3.3, s - 0.65)], [-A3[0], 0, -A3[2]])
    M.box(sh.paper, PAINT.white, a - 0.14, a + 0.05, 1.0, 1.1, s - 0.73, s + 0.73)
  }
  // the IMAX nave: its two rows of windows over the lobby; the theatre's walls lined in dark panels
  const iRows: [number, number][] = [[1.1, 3.1], [4.6, 6.6]]
  const iWin = bays(NAVE.imax.halfL, iRows, (a) => a > THEATRE.wall + 1.2)
  const theatre = (a: number) => (a < THEATRE.wall ? PAINT.panel : PAINT.brick)
  wall(sh, I, 'i-wall-n', theatre, iWin, [THEATRE.wall])
  wall(sh, I, 'i-wall-s', theatre, iWin, [THEATRE.wall])
  endWall(sh.paper, I, 'i-wall-w', PAINT.panel, PAINT.brick, PAINT.brick)
  for (const id of ['i-wall-e-n', 'i-wall-e-s', 'i-lintel-e']) endWall(sh.paper, I, id, PAINT.brick, PAINT.brick, PAINT.brick)
  for (const id of ['i-pantalla', 'i-pantalla-n', 'i-pantalla-s', 'i-lintel-n', 'i-lintel-s']) endWall(sh.paper, I, id, PAINT.lime, PAINT.panel, PAINT.panel)
}

// ── the floors ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** the museum's zones on its floor (a ranges × s ranges), each its own rubber colour; the vestíbulo's wood */
const M_ZONES: [Paint, number, number, number, number][] = [
  [PAINT.wood, 12, 16.75, -6.25, 6.25],
  [PAINT.comprendoFloor, 5, 12, -6.25, 6.25],
  [PAINT.pertenezcoFloor, -2, 5, -6.25, 6.25],
  [PAINT.expresoFloor, -10, -2, MEZZ.s, 6.25],
  [PAINT.comunicoFloor, -16.75, -2, -6.25, MEZZ.s],
  [PAINT.pequenosFloor, -16.75, -10, MEZZ.s, 6.25],
]

function floors(sh: Sheets) {
  const f = sh.floor
  f.tag(idx('m-floor'), 'concrete')
  for (const [paint, a0, a1, s0, s1] of M_ZONES) M.flat(f, paint, a0, a1, s0, s1, FLOOR)
  M.flat(f, PAINT.wood, 16.75, 17.3, -M_DOOR.w / 2, M_DOOR.w / 2, FLOOR)
  // the doormat inside the door, and the floor's edge at the door
  M.box(sh.paper.tag(idx('m-floor'), 'concrete'), PAINT.black, 15.0, 16.7, FLOOR, FLOOR + 0.04, -1.2, 1.2, PAINT.black, 'b')
  M.box(sh.paper, PAINT.white, 16.75, 17.3, 0, FLOOR, -M_DOOR.w / 2, M_DOOR.w / 2, PAINT.wood, 't')
  // the IMAX: the lobby's wood, the theatre's front floor in navy carpet
  f.tag(idx('i-floor'), 'concrete')
  I.flat(f, PAINT.carpet, THEATRE.front, THEATRE.wall, -NAVE.imax.inW, NAVE.imax.inW, FLOOR)
  I.flat(f, PAINT.wood, THEATRE.wall, NAVE.imax.inL + 0.55, -NAVE.imax.inW, NAVE.imax.inW, FLOOR)
  I.box(sh.paper.tag(idx('i-floor'), 'concrete'), PAINT.white, NAVE.imax.inL, NAVE.imax.inL + 0.55, 0, FLOOR, -I_DOOR.w / 2, I_DOOR.w / 2, PAINT.wood, 't')
  // the raked rows: navy carpet on each step, its riser carpeted darker with a yellow step light at each aisle
  const W = NAVE.imax.inW
  for (let k = 0; k < THEATRE.rows; k++) {
    const r = rowBand(k)
    const back = k === THEATRE.rows - 1 ? -NAVE.imax.inL : r.a0
    const prev = k === 0 ? FLOOR : rowBand(k - 1).y
    f.tag(idx(`i-fila-${k + 1}`), 'concrete')
    I.flat(f, PAINT.carpet, back, r.a1, -W, W, r.y)
    sh.paper.tag(idx(`i-fila-${k + 1}`), 'concrete')
    I.box(sh.paper, PAINT.panel, r.a1 - 0.001, r.a1, prev, r.y, -W, W, PAINT.panel, 'tbwns')
    for (const s of [-THEATRE.seatHalf - 0.8, THEATRE.seatHalf + 0.8]) I.box(sh.paper, PAINT.stepLight, r.a1, r.a1 + 0.04, prev + 0.08, prev + 0.14, s - 0.3, s + 0.3)
  }
  // the plaza walk: the exterior's concrete squares
  const [walk, wi] = byId.get('x-paseo')!
  if (walk.kind === 'deck') {
    f.tag(wi, 'concrete').use(PAINT.paving, TILE_YAW)
    const ix = THREE.ShapeUtils.triangulateShape(walk.outline.map(([x, z]) => new THREE.Vector2(x, z)), [])
    for (const [a, b, c] of ix) f.face([walk.outline[a!]!, walk.outline[b!]!, walk.outline[c!]!].map(([x, z]): V3 => [x, walk.y, z]), [0, 1, 0])
    sh.paper.tag(wi, 'concrete').use(PAINT.white, TILE_YAW)
    const o = walk.outline
    for (let i = 0; i < o.length; i++) {
      const [x0, z0] = o[i]!
      const [x1, z1] = o[(i + 1) % o.length]!
      sh.paper.face([[x0, 0, z0], [x1, 0, z1], [x1, walk.y, z1], [x0, walk.y, z0]])
    }
  }
}

// ── the parts drawn as they are (the stair, the columns, the rails, the mezzanine, the boxes) ─────────────────────────

/** a part's kit pieces, laid in a paper (and its railings, if any, in another) */
function asIs(sh: Sheet, id: string, paint: Paint, rails: Paint = PAINT.rail) {
  const [p, i] = byId.get(id)!
  sh.tag(i, p.role)
  const pieces = piecesOf(p as Part)
  for (const pc of pieces) sh.role(pc.role).use(pc.role === p.role ? paint : rails, TILE_YAW).geometry(pc.geometry)
}

/** a box part drawn as a block, in its sides' and top's papers */
function block(sh: Sheet, n: Nave, id: string, sides: Paint, top: Paint = sides, skip = '') {
  const [p, i] = byId.get(id)!
  if (p.kind !== 'box') return
  sh.tag(i, p.role)
  const [a, s] = local(n, [p.at[0], p.at[2]])
  n.block(sh, sides, a, p.at[1], s, p.size, top, skip)
  return { a, s, y: p.at[1], size: p.size }
}

function mezzanine(sh: Sheets, x: Extras) {
  const { y, thick, s, a0, a1 } = MEZZ
  const W = NAVE.museo.inW
  const i = idx('m-mezz')
  // its slab: SOY's red and the lab's yellow on top, white underneath, a lime fascia along its edges
  sh.floor.tag(i, 'white')
  M.flat(sh.floor, PAINT.soyFloor, a0, -6, -W, s, y)
  M.flat(sh.floor, PAINT.labFloor, -6, a1, -W, s, y)
  sh.paper.tag(i, 'white')
  M.box(sh.paper, PAINT.lime, a0, a1, y - thick, y, -W, s, PAINT.lime, 'tnwb')
  M.flat(sh.paper, PAINT.white, a0, a1, -W, s, y - thick, true)
  // its railings (the kit's, white)
  const [p] = byId.get('m-mezz')!
  const rails = piecesOf(p as Part).slice(1)
  for (const r of rails) sh.paper.role('accent').use(PAINT.rail, TILE_YAW).geometry(r.geometry)
  for (let k = 1; k <= 5; k++) asIs(sh.paper, `m-col-${k}`, PAINT.white)
  asIs(sh.paper, 'm-stair', PAINT.yellow, PAINT.rail)
  void x
}

// ── the museum's exhibits ───────────────────────────────────────────────────────────────────────────────────────────

function vestibulo(sh: Sheets, x: Extras) {
  // the taquilla: a lime counter with a white top, a glass screen on posts, the sign over it
  const t = block(sh.paper, M, 'm-taquilla', PAINT.lime, PAINT.white)!
  M.box(sh.paper, PAINT.white, t.a - 1.5, t.a + 1.5, 0, 2.6, 5.95, 6.25 - 0.06, PAINT.white)
  for (const da of [-1.45, 0, 1.45]) M.bar(sh.paper, PAINT.steel, t.a + da, FLOOR + 1.1, t.s - 0.3, t.a + da, FLOOR + 1.75, t.s - 0.3, 0.04)
  sh.glass.tag(idx('m-taquilla'), 'glass').use(PAINT.window, TILE_YAW).face([M.p(t.a - 1.45, 1.3, t.s - 0.3), M.p(t.a + 1.45, 1.3, t.s - 0.3), M.p(t.a + 1.45, 1.92, t.s - 0.3), M.p(t.a - 1.45, 1.92, t.s - 0.3)])
  M.box(sh.paper, PAINT.white, t.a - 1.5, t.a + 1.5, 1.92, 1.98, t.s - 0.36, t.s - 0.24)
  x.prints.push({ text: 'TAQUILLA', size: [2.6, 0.6], board: ZONE.lime, ink: '#1f3a12', at: M.p(t.a, 2.975, 6.25 - 0.06 - 0.3 - 0.04), yaw: faceTo(0, -1) })
  M.box(sh.paper, PAINT.lime, t.a - 1.4, t.a + 1.4, 2.65, 3.3, 6.25 - 0.06 - 0.3, 6.25 - 0.08)
  // the staff behind it, the queue in front
  x.people.push(who(M, t.a - 0.8, 5.55, [0, -1]), who(M, t.a + 0.8, 5.55, [0, -1]))
  x.people.push(who(M, t.a - 0.7, 3.7, [0, 1]), who(M, t.a - 0.3, 3.55, [0, 1], 'kid'), who(M, t.a + 0.7, 3.2, [0, 1]), who(M, t.a + 1.0, 3.0, [0, 1], 'kid', true))
  // the bench by the north wall, a family on it
  const b = block(sh.paper, M, 'm-banca', PAINT.plywood, PAINT.plywood)!
  x.people.push(who(M, b.a - 0.6, b.s, [0, 1], 'sit', false, b.y + b.size[1]), who(M, b.a + 0.2, b.s, [0, 1], 'sit', false, b.y + b.size[1]))
  // the guide
  x.people.push(who(M, 13.4, -2.4, [1, 0.4], 'stand', true))
  // the welcome board over the door's inside: the museum's name in lime
  x.prints.push({ text: 'PAPALOTE MUSEO DEL NIÑO', size: [6.4, 0.9], board: '#ffffff', ink: '#5b8f1c', at: M.p(NAVE.museo.inL - 0.06 - 0.04, 4.6, 0), yaw: faceTo(-1, 0), scale: 0.6 })
  M.box(sh.paper, PAINT.white, NAVE.museo.inL - 0.06, NAVE.museo.inL, 4.1, 5.1, -3.3, 3.3)
  // a family coming in, and the kids running off toward the gears
  x.people.push(who(M, 15.6, 0.4, [-1, 0]), who(M, 15.2, -0.4, [-1, 0], 'kid'), who(M, 12.6, 1.4, [-1, 0.2], 'kid', true))
}

function comprendo(sh: Sheets, x: Extras) {
  // the giant gears' board: a plywood board in an orange frame on a low plinth, the gears turning on it
  const g = byId.get('m-engranes')!
  sh.paper.tag(g[1], 'concrete')
  const [a0, a1] = [6.1, 11.7]
  M.box(sh.paper, PAINT.comprendo, a0, a1, FLOOR, FLOOR + 0.5, 5.2, 6.2, PAINT.comprendo)
  M.box(sh.paper, PAINT.plywood, a0 + 0.15, a1 - 0.15, FLOOR + 0.5, FLOOR + 4.8, 5.75, 6.2, PAINT.comprendo)
  M.box(sh.paper, PAINT.comprendo, a0, a1, FLOOR + 4.8, FLOOR + 4.95, 5.7, 6.2)
  for (const a of [a0, a1 - 0.15]) M.box(sh.paper, PAINT.comprendo, a, a + 0.15, FLOOR + 0.5, FLOOR + 4.8, 5.7, 6.2)
  // the crank on the plinth's front, its handle
  M.cyl(sh.paper, PAINT.red, 7.0, FLOOR + 0.5, 5.4, 0.12, 0.6, 8)
  M.bar(sh.paper, PAINT.red, 7.0, FLOOR + 1.05, 5.4, 7.35, FLOOR + 1.05, 5.4, 0.06)
  // three gears meshing (pitch radii 1.4, 0.85, 0.55; teeth in proportion), their axles pinned to the board: the big one
  // low on the left, the middle one to its right, the small one up between them; each turns the next the other way
  const R = [1.4, 0.85, 0.55]
  const c0: [number, number] = [7.85, 2.25]
  const c1: [number, number] = [c0[0] + Math.cos(0.18) * (R[0]! + R[1]!), c0[1] + Math.sin(0.18) * (R[0]! + R[1]!)]
  const c2: [number, number] = [c1[0] + Math.cos(1.85) * (R[1]! + R[2]!), c1[1] + Math.sin(1.85) * (R[1]! + R[2]!)]
  const gears: [[number, number], number, number, Paint][] = [[c0, R[0]!, 18, PAINT.yellow], [c1, R[1]!, 11, PAINT.blue], [c2, R[2]!, 7, PAINT.red]]
  const w0 = 0.35
  const sz = 5.75 - 0.06 - 0.12
  gears.forEach(([[a, y], r, teeth, paint], k) => {
    const s = new Sheet().tag(g[1], 'accent')
    M.plate(s, paint, gearShape(r, teeth), 0.12, a, FLOOR + y, sz, 3)
    M.geo(s, PAINT.white, new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.04, 12).rotateX(Math.PI / 2), a, FLOOR + y, sz - 0.02)
    M.geo(sh.paper, PAINT.steel, new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateX(Math.PI / 2), a, FLOOR + y, sz + 0.03)
    x.spins.push({ sheet: s, spin: { pivot: M.p(a, FLOOR + y, sz), axis: S3, rate: (k % 2 ? -1 : 1) * w0 * (R[0]! / r) } })
  })
  x.prints.push({ text: 'ENGRANES', size: [2.2, 0.5], board: '#ffffff', ink: ZONE.comprendo, at: M.p(10.4, FLOOR + 0.75, 5.2 - 0.04), yaw: faceTo(0, -1) })
  // kids at the crank and watching
  x.people.push(who(M, 7.1, 4.75, [0, 1], 'kid', true), who(M, 7.8, 4.6, [0.2, 1], 'kid'), who(M, 9.3, 4.4, [0, 1]), who(M, 10.2, 4.7, [0, 1], 'kid', true))
  // the science bench: microscopes, a magnifier, a parent and kids round it
  const b = block(sh.paper, M, 'm-ciencia', PAINT.white, PAINT.comprendo)!
  for (const da of [-0.8, 0.1, 0.9]) {
    M.cyl(sh.paper, PAINT.black, b.a + da, FLOOR + 0.9, b.s, 0.14, 0.05, 8)
    M.bar(sh.paper, PAINT.black, b.a + da, FLOOR + 0.95, b.s + 0.1, b.a + da, FLOOR + 1.3, b.s + 0.02, 0.07)
    M.bar(sh.paper, PAINT.white, b.a + da, FLOOR + 1.3, b.s + 0.02, b.a + da, FLOOR + 1.2, b.s - 0.12, 0.08)
  }
  x.people.push(who(M, b.a - 0.8, b.s - 0.85, [0, 1], 'kid'), who(M, b.a + 0.4, b.s - 0.85, [0, 1], 'kid'), who(M, b.a + 1.6, b.s + 0.2, [-1, 0]), who(M, b.a - 0.3, b.s + 0.85, [0, -1], 'kid', true))
  // the zone's sign hung from the trusses
  hangSign(sh, x, M, 'COMPRENDO', ZONE.comprendo, 8.6, 4.7, 2.0)
}

/** a zone's sign hung on two cords from the ceiling: its board, its prints both ways (facing ±a) */
function hangSign(sh: Sheets, x: Extras, n: Nave, text: string, color: string, a: number, y: number, s: number, w = 3.2, h = 0.75, alongS = true) {
  const t = 0.06
  if (alongS) {
    n.box(sh.paper, PAINT.white, a - t / 2, a + t / 2, y - h / 2 - 0.05, y + h / 2 + 0.05, s - w / 2 - 0.05, s + w / 2 + 0.05)
    for (const k of [-1, 1]) x.prints.push({ text, size: [w, h], board: color, ink: '#ffffff', at: n.p(a + k * (t / 2 + 0.04), y, s), yaw: faceTo(k, 0) })
  } else {
    n.box(sh.paper, PAINT.white, a - w / 2 - 0.05, a + w / 2 + 0.05, y - h / 2 - 0.05, y + h / 2 + 0.05, s - t / 2, s + t / 2)
    for (const k of [-1, 1]) x.prints.push({ text, size: [w, h], board: color, ink: '#ffffff', at: n.p(a, y, s + k * (t / 2 + 0.04)), yaw: faceTo(0, k) })
  }
  const top = NAVE[n.n].ceil
  for (const k of [-1, 1]) {
    const q = alongS ? [a, s + k * (w / 2 - 0.2)] : [a + k * (w / 2 - 0.2), s]
    n.bar(sh.paper, PAINT.steel, q[0]!, y + h / 2 + 0.05, q[1]!, q[0]!, top, q[1]!, 0.025)
  }
}

function pertenezco(sh: Sheets, x: Extras) {
  // the water table: a blue tub on white legs, water 5 cm under its rim, its channels' dams and locks, paper boats, balls
  const [, i] = byId.get('m-agua')!
  sh.paper.tag(i, 'glass')
  const a = 2.5
  const s = 2.4
  const top = FLOOR + 0.82
  for (const da of [-1.35, 1.35]) for (const ds of [-0.65, 0.65]) M.box(sh.paper, PAINT.white, a + da - 0.06, a + da + 0.06, FLOOR, top - 0.3, s + ds - 0.06, s + ds + 0.06)
  M.box(sh.paper, PAINT.pertenezco, a - 1.5, a + 1.5, top - 0.3, top, s - 0.8, s - 0.68, PAINT.white)
  M.box(sh.paper, PAINT.pertenezco, a - 1.5, a + 1.5, top - 0.3, top, s + 0.68, s + 0.8, PAINT.white)
  M.box(sh.paper, PAINT.pertenezco, a - 1.5, a - 1.38, top - 0.3, top, s - 0.68, s + 0.68, PAINT.white)
  M.box(sh.paper, PAINT.pertenezco, a + 1.38, a + 1.5, top - 0.3, top, s - 0.68, s + 0.68, PAINT.white)
  M.box(sh.paper, PAINT.pertenezco, a - 1.38, a + 1.38, top - 0.3, top - 0.24, s - 0.68, s + 0.68)
  M.flat(sh.paper, PAINT.water, a - 1.38, a + 1.38, s - 0.68, s + 0.68, top - 0.06)
  // dams and a lock gate, standing out of the water
  for (const [da, ds0, ds1] of [[-0.6, -0.68, 0.1], [0.3, -0.1, 0.68], [0.9, -0.68, -0.05]] as const) M.box(sh.paper, PAINT.yellow, a + da - 0.04, a + da + 0.04, top - 0.24, top + 0.05, s + ds0, s + ds1)
  M.cyl(sh.paper, PAINT.red, a - 1.1, top - 0.24, s + 0.45, 0.1, 0.45, 8)
  M.bar(sh.paper, PAINT.red, a - 1.1, top + 0.18, s + 0.45, a - 0.85, top + 0.1, s + 0.45, 0.05)
  // paper boats and floating balls
  for (const [da, ds, c] of [[-0.9, -0.3, PAINT.red], [0.0, 0.35, PAINT.yellow], [0.7, 0.3, PAINT.white], [1.15, -0.4, PAINT.expreso]] as const) {
    const hull = new THREE.Shape()
    hull.moveTo(-0.14, 0.05)
    hull.lineTo(0.14, 0.05)
    hull.lineTo(0.09, -0.02)
    hull.lineTo(-0.09, -0.02)
    hull.closePath()
    M.plate(sh.paper, c, hull, 0.09, a + da, top - 0.04, s + ds - 0.045, 1)
    M.geo(sh.paper, PAINT.white, new THREE.ConeGeometry(0.06, 0.13, 3).translate(0, 0.065, 0), a + da, top + 0.01, s + ds)
  }
  for (const [da, ds] of [[-0.3, 0.1], [0.55, -0.35], [-1.0, 0.2]] as const) M.ball(sh.paper, PAINT.comprendo, a + da, top - 0.05, s + ds, 0.06, 6, 4)
  // kids splashing round it, a dad watching
  x.people.push(who(M, a - 1.0, s - 1.05, [0, 1], 'kid', true), who(M, a + 0.2, s - 1.05, [0, 1], 'kid'), who(M, a + 1.1, s - 1.05, [0, 1], 'kid'), who(M, a - 0.4, s + 1.1, [0, -1], 'kid', true), who(M, a + 1.95, s + 0.3, [-1, 0]))
  x.prints.push({ text: 'MESA DE AGUA', size: [1.8, 0.32], board: '#ffffff', ink: ZONE.pertenezco, at: M.p(a, top - 0.15, s - 0.8 - 0.04), yaw: faceTo(0, -1) })
  // the wind turbine: the white mast (as is), its nacelle, the rotor turning (three blades)
  asIs(sh.paper, 'm-turbina', PAINT.white)
  const [ta, ts] = [4.6, 5.3]
  const hub = FLOOR + 4.0 + 0.18
  M.geo(sh.paper, PAINT.white, new THREE.CapsuleGeometry(0.2, 0.6, 3, 10).rotateX(Math.PI / 2), ta, hub, ts)
  const rotor = new Sheet().tag(idx('m-turbina'), 'white')
  M.geo(rotor, PAINT.pertenezco, new THREE.ConeGeometry(0.18, 0.35, 10).rotateX(-Math.PI / 2), ta, hub, ts - 0.55)
  for (let k = 0; k < 3; k++) {
    const blade = new THREE.Shape()
    blade.moveTo(-0.07, 0.12)
    blade.quadraticCurveTo(-0.2, 0.65, -0.05, 1.22)
    blade.lineTo(0.05, 1.22)
    blade.quadraticCurveTo(0.14, 0.6, 0.07, 0.12)
    blade.closePath()
    const g = new THREE.ExtrudeGeometry(blade, { depth: 0.04, bevelEnabled: false, curveSegments: 4 }).rotateZ((k * Math.PI * 2) / 3)
    M.geo(rotor, PAINT.white, g, ta, hub, ts - 0.5)
  }
  x.spins.push({ sheet: rotor, spin: { pivot: M.p(ta, hub, ts), axis: S3, rate: 1.6 } })
  // its pedal bike that drives the fan (a kid pedalling), a lamp board lit by it
  M.box(sh.paper, PAINT.pertenezco, ta - 1.4, ta - 0.6, FLOOR, FLOOR + 0.25, 4.4, 4.8)
  M.bar(sh.paper, PAINT.red, ta - 1.0, FLOOR + 0.25, 4.6, ta - 1.0, FLOOR + 0.75, 4.6, 0.08)
  M.box(sh.paper, PAINT.black, ta - 1.18, ta - 0.82, FLOOR + 0.75, FLOOR + 0.8, 4.45, 4.75)
  x.people.push(who(M, ta - 1.0, 4.3, [1, 0], 'kid', true))
  x.prints.push({ text: 'ENERGÍA DEL VIENTO', size: [2.4, 0.4], board: ZONE.pertenezco, ink: '#ffffff', at: M.p(ta - 0.4, 2.2, 6.25 - 0.04), yaw: faceTo(0, -1) })
  hangSign(sh, x, M, 'PERTENEZCO', ZONE.pertenezco, 1.5, 4.9, 2.4)
  // Mi Súper under the mezzanine: shelves of goods, the gondola, the till, a mini cart, crates of fruit
  const sh1 = block(sh.paper, M, 'm-super-estante', PAINT.white, PAINT.white)!
  const goods = [PAINT.red, PAINT.yellow, PAINT.blue, PAINT.pertenezco, PAINT.comprendo, PAINT.expreso, PAINT.cream]
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = FLOOR + 0.25 + shelf * 0.48
    M.box(sh.paper, PAINT.plywood, sh1.a - 2.95, sh1.a + 2.95, y, y + 0.04, sh1.s + 0.35, sh1.s + 0.42)
    for (let k = 0; k < 14; k++) {
      const ga = sh1.a - 2.75 + k * 0.42
      const hh = 0.18 + ((k * 7 + shelf * 3) % 5) * 0.04
      M.box(sh.paper, goods[(k + shelf * 2) % goods.length]!, ga - 0.14, ga + 0.14, y + 0.04, y + 0.04 + hh, sh1.s + 0.36, sh1.s + 0.58)
    }
  }
  const go = block(sh.paper, M, 'm-super-gondola', PAINT.white, PAINT.plywood)!
  for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {
    const ga = go.a - 1.45 + k * 0.42
    M.box(sh.paper, goods[(k + (side > 0 ? 3 : 0)) % goods.length]!, ga - 0.15, ga + 0.15, FLOOR + 0.55, FLOOR + 0.8 + (k % 3) * 0.05, go.s + side * 0.36 - 0.12, go.s + side * 0.36 + 0.12)
  }
  // fruit on the gondola's top: oranges, apples, a pineapple
  for (let k = 0; k < 7; k++) M.ball(sh.paper, k % 2 ? PAINT.comprendo : PAINT.red, go.a - 1.3 + k * 0.42, FLOOR + 1.38, go.s, 0.1, 6, 4)
  const ca = block(sh.paper, M, 'm-super-caja', PAINT.red, PAINT.black)!
  M.box(sh.paper, PAINT.cream, ca.a - 0.2, ca.a + 0.2, FLOOR + 0.9, FLOOR + 1.15, ca.s - 0.5, ca.s - 0.2)
  M.box(sh.paper, PAINT.black, ca.a - 0.15, ca.a + 0.15, FLOOR + 1.15, FLOOR + 1.35, ca.s - 0.5, ca.s - 0.45)
  // the mini cart
  const [ka, ks] = [2.2, -2.8]
  M.box(sh.paper, PAINT.steel, ka - 0.35, ka + 0.35, FLOOR + 0.25, FLOOR + 0.65, ks - 0.25, ks + 0.25)
  for (const da of [-0.28, 0.28]) for (const ds of [-0.2, 0.2]) M.cyl(sh.paper, PAINT.black, ka + da, FLOOR, ks + ds, 0.06, 0.1, 6)
  for (const da of [-0.28, 0.28]) M.bar(sh.paper, PAINT.steel, ka + da, FLOOR + 0.1, ks, ka + da, FLOOR + 0.25, ks, 0.03)
  M.bar(sh.paper, PAINT.red, ka + 0.35, FLOOR + 0.9, ks - 0.22, ka + 0.35, FLOOR + 0.9, ks + 0.22, 0.04)
  M.bar(sh.paper, PAINT.steel, ka + 0.35, FLOOR + 0.65, ks, ka + 0.35, FLOOR + 0.9, ks, 0.03)
  for (let k = 0; k < 4; k++) M.ball(sh.paper, goods[k]!, ka - 0.2 + k * 0.13, FLOOR + 0.7, ks + (k % 2 ? 0.08 : -0.08), 0.09, 6, 4)
  x.people.push(who(M, ka + 0.65, ks, [-1, 0], 'kid'), who(M, -0.9, -4.85, [0, -1], 'kid', true), who(M, ca.a + 0.0, ca.s - 1.0, [0, 1], 'kid'), who(M, ca.a + 0.6, -5.0, [-1, 0], 'kid'), who(M, 3.3, -4.9, [0, -1]))
  // its sign on the mezzanine's fascia
  x.prints.push({ text: 'MI SÚPER', size: [2.2, 0.26], board: ZONE.pertenezco, ink: '#ffffff', at: M.p(1.6, MEZZ.y - MEZZ.thick / 2, MEZZ.s + 0.04), yaw: faceTo(0, 1) })
}

function tower(sh: Sheets, x: Extras) {
  const colours = [PAINT.red, PAINT.comprendo, PAINT.yellow, PAINT.pertenezco, PAINT.pequenos, PAINT.blue, PAINT.comunico, PAINT.expreso]
  for (let k = 0; k < BLOCKS; k++) {
    const b = block(sh.paper, M, `m-trepa-${k + 1}`, colours[k % colours.length]!, colours[k % colours.length]!)!
    // a padded rim on each block's top, so the steps read
    M.box(sh.paper, PAINT.white, TOWER.a0, TOWER.a1, b.y + b.size[1] - 0.04, b.y + b.size[1] + 0.03, b.s + BLOCK_D / 2 - 0.06, b.s + BLOCK_D / 2)
  }
  // a rope net up the tower's west side, from the floor to the mezzanine's rail
  const n = 7
  for (let k = 0; k <= n; k++) {
    const s = blockAt(0).s + BLOCK_D / 2 - (k / n) * (blockAt(0).s - blockAt(BLOCKS - 1).s + BLOCK_D)
    M.bar(sh.paper, PAINT.cream, TOWER.a0 - 0.08, FLOOR, s, TOWER.a0 - 0.08, Math.min(MEZZ.y, FLOOR + 0.4 + ((blockAt(0).s + BLOCK_D / 2 - s) / BLOCK_D) * ((MEZZ.y - FLOOR) / BLOCKS)), s, 0.03)
  }
  x.people.push(who(M, TOWER.a0 + 0.6, blockAt(3).s, [0, -1], 'kid', true, blockAt(3).top), who(M, TOWER.a0 + 0.6, blockAt(7).s, [0, -1], 'kid', false, blockAt(7).top), who(M, TOWER.a0 + 0.5, 5.2, [0, -1], 'kid'))
  x.prints.push({ text: 'TREPA', size: [0.9, 0.3], board: '#ffffff', ink: ZONE.expreso, at: M.p(TOWER.a1 + 0.04, FLOOR + 0.3, blockAt(0).s), yaw: faceTo(1, 0) })
}

function expreso(sh: Sheets, x: Extras) {
  // the giant-bubble tub: a cream drum with a magenta band, soapy suds on top; its lime frame (as is), the hoop on its
  // rope over a pulley, and the bubble going up round a kid
  const [, bi] = byId.get('m-burbujas')!
  sh.paper.tag(bi, 'white')
  const [ba, bs] = [-5.6, 2.7]
  M.cyl(sh.paper, PAINT.cream, ba, FLOOR, bs, 1.35, 0.4, 24, 1.35, true)
  M.cyl(sh.paper, PAINT.expreso, ba, FLOOR + 0.12, bs, 1.37, 0.12, 24, 1.37, true)
  M.geo(sh.paper, PAINT.suds, new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2), ba, FLOOR + 0.4, bs)
  asIs(sh.paper, 'm-burbujas-marco', PAINT.lime)
  M.cyl(sh.paper, PAINT.steel, ba, FLOOR + 3.55, bs, 0.12, 0.12, 8)
  M.bar(sh.paper, PAINT.cream, ba, FLOOR + 3.55, bs, ba, FLOOR + 2.35, bs, 0.02)
  const hoop = new THREE.TorusGeometry(0.95, 0.035, 5, 28).rotateX(Math.PI / 2)
  M.geo(sh.paper, PAINT.red, hoop, ba, FLOOR + 2.25, bs)
  for (let k = 0; k < 3; k++) {
    const t = (k / 3) * Math.PI * 2
    M.bar(sh.paper, PAINT.cream, ba + Math.cos(t) * 0.95, FLOOR + 2.25, bs + Math.sin(t) * 0.95, ba, FLOOR + 2.35, bs, 0.015)
  }
  x.people.push(who(M, ba, bs, [1, 0], 'kid', true, FLOOR + 0.4), who(M, ba + 1.9, bs - 0.6, [-1, 0]), who(M, ba - 1.8, bs + 0.9, [1, 0], 'kid'), who(M, ba + 0.4, bs - 1.8, [0, 1], 'kid', true))
  x.prints.push({ text: 'BURBUJA GIGANTE', size: [2.0, 0.34], board: '#ffffff', ink: ZONE.expreso, at: M.p(ba - 1.55, 2.6, bs - 0.12), yaw: faceTo(0, -1) })
  M.box(sh.paper, PAINT.white, ba - 2.6, ba - 0.5, 2.38, 2.82, bs - 0.12, bs - 0.06)
  // the art table along the south wall, easels and the kids' paintings pinned on the wall above
  const t = block(sh.paper, M, 'm-arte', PAINT.white, PAINT.cream)!
  const paints = [PAINT.red, PAINT.yellow, PAINT.blue, PAINT.pertenezco, PAINT.expreso]
  for (let k = 0; k < 5; k++) M.cyl(sh.paper, paints[k]!, t.a - 1.0 + k * 0.5, FLOOR + 0.75, t.s - 0.15, 0.07, 0.1, 8)
  for (let k = 0; k < 6; k++) {
    const pa = -6.8 + k * 1.15
    M.box(sh.paper, paints[k % 5]!, pa - 0.45, pa + 0.45, 1.6 + (k % 2) * 0.35, 2.3 + (k % 2) * 0.35, 6.25 - 0.06, 6.25 - 0.02)
    M.box(sh.paper, PAINT.cream, pa - 0.33, pa + 0.33, 1.72 + (k % 2) * 0.35, 2.18 + (k % 2) * 0.35, 6.25 - 0.1, 6.25 - 0.06)
  }
  for (const [ea, es] of [[-2.0, 3.9], [-3.0, 4.2]] as const) {
    M.bar(sh.paper, PAINT.plywood, ea - 0.3, FLOOR, es + 0.25, ea, FLOOR + 1.6, es, 0.05)
    M.bar(sh.paper, PAINT.plywood, ea + 0.3, FLOOR, es + 0.25, ea, FLOOR + 1.6, es, 0.05)
    M.bar(sh.paper, PAINT.plywood, ea, FLOOR, es + 0.45, ea, FLOOR + 1.6, es, 0.05)
    M.box(sh.paper, PAINT.cream, ea - 0.4, ea + 0.4, FLOOR + 0.8, FLOOR + 1.45, es - 0.06, es - 0.01)
    M.box(sh.paper, ea < -2 ? PAINT.pequenos : PAINT.yellow, ea - 0.25, ea + 0.2, FLOOR + 0.95, FLOOR + 1.3, es - 0.09, es - 0.06)
  }
  x.people.push(who(M, -2.0, 3.2, [0, 1], 'kid'), who(M, -3.0, 3.5, [0, 1], 'kid', true), who(M, t.a - 0.6, t.s - 0.9, [0, 1], 'kid'), who(M, t.a + 0.6, t.s - 0.9, [0, 1], 'kid'), who(M, t.a + 1.7, t.s - 0.6, [-1, 0]))
  hangSign(sh, x, M, 'EXPRESO', ZONE.expreso, -5.6, 4.9, 2.6)
  // the slide: a yellow chute with red sides on the slope, its sides closed down to the floor in sky-blue panels with
  // white stars, a run-out at its foot
  const [, si] = byId.get('m-slide')!
  sh.paper.tag(si, 'accent')
  const y0 = MEZZ.y
  const y1 = FLOOR + 0.08
  const sy = (s: number) => y0 + ((y1 - y0) * (s - MEZZ.s)) / (SLIDE.s1 - MEZZ.s)
  sh.paper.use(PAINT.chute, TILE_YAW).face([M.p(SLIDE.a0, y0 + 0.02, MEZZ.s), M.p(SLIDE.a1, y0 + 0.02, MEZZ.s), M.p(SLIDE.a1, y1 + 0.02, SLIDE.s1), M.p(SLIDE.a0, y1 + 0.02, SLIDE.s1)], [0, 1, 0])
  for (const a of [SLIDE.a0, SLIDE.a1]) {
    const k = a === SLIDE.a0 ? -1 : 1
    sh.paper.use(PAINT.pequenos, TILE_YAW).face([M.p(a, 0, MEZZ.s), M.p(a, 0, SLIDE.s1), M.p(a, y1 + 0.02, SLIDE.s1), M.p(a, y0 + 0.02, MEZZ.s)], k > 0 ? A3 : [-A3[0], 0, -A3[2]])
    // the chute's lips: red bars along each edge
    M.bar(sh.paper, PAINT.red, a - k * 0.04, y0 + 0.2, MEZZ.s + 0.05, a - k * 0.04, y1 + 0.2, SLIDE.s1, 0.08, 0.36)
    // white stars on the side panel, 6 cm proud
    for (const s of [MEZZ.s + 1.2, MEZZ.s + 3.4]) {
      const sh2 = starShape(0.32, 0.14)
      M.plateS(sh.paper, PAINT.white, sh2, 0.02, a + (k > 0 ? 0.04 : -0.06), (sy(s) - 0.02) * 0.45, s, 1)
    }
  }
  sh.paper.use(PAINT.pequenos, TILE_YAW).face([M.p(SLIDE.a0, 0, SLIDE.s1), M.p(SLIDE.a1, 0, SLIDE.s1), M.p(SLIDE.a1, y1 + 0.02, SLIDE.s1), M.p(SLIDE.a0, y1 + 0.02, SLIDE.s1)], S3)
  x.people.push(who(M, (SLIDE.a0 + SLIDE.a1) / 2, MEZZ.s + 2.0, [0, 1], 'kid', true, sy(MEZZ.s + 2.0) + 0.02), who(M, (SLIDE.a0 + SLIDE.a1) / 2, MEZZ.s - 0.6, [0, 1], 'kid', false, MEZZ.y))
  // the star piñata, hung from the trusses over EXPRESO's floor on a rope: a paper star with seven cones in bright
  // tissue, streamers from its points
  const [pa, py, ps] = [-4.4, 3.3, -0.4]
  M.ball(sh.paper, PAINT.yellow, pa, py, ps, 0.42, 10, 8)
  const cone = [PAINT.expreso, PAINT.comprendo, PAINT.pequenos, PAINT.pertenezco, PAINT.red, PAINT.comunico, PAINT.yellow]
  for (let k = 0; k < 7; k++) {
    const t = (k / 7) * Math.PI * 2
    const d = new THREE.Vector3(Math.cos(t), Math.sin(t) * 0.9 - 0.1, Math.sin(t) * 0.35).normalize()
    const g = new THREE.ConeGeometry(0.17, 0.75, 8).translate(0, 0.37 + 0.38, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d))
    M.geo(sh.paper, cone[k]!, g, pa, py, ps)
    const tip = d.clone().multiplyScalar(1.15)
    M.bar(sh.paper, cone[(k + 3) % 7]!, pa + tip.x, py + tip.y, ps + tip.z, pa + tip.x * 1.05, py + tip.y - 0.45, ps + tip.z, 0.05, 0.01)
  }
  M.bar(sh.paper, PAINT.cream, pa, py + 0.4, ps, pa, NAVE.museo.ceil, ps, 0.025)
  x.people.push(who(M, pa + 0.2, ps + 0.9, [0, -1], 'kid', true), who(M, pa - 0.9, ps + 0.4, [1, -0.3], 'kid', true), who(M, pa + 1.2, ps + 0.3, [-1, -0.2]))
}

function pequenos(sh: Sheets, x: Extras) {
  // the carousel: the turntable, the centre pole, a striped canopy, six alebrije horses on poles, riders: it all turns
  const [, ci] = byId.get('m-carrusel')!
  const [ca, cs] = [-13.0, 2.2]
  const car = new Sheet().tag(ci, 'accent')
  M.cyl(car, PAINT.pequenos, ca, FLOOR, cs, 2.3, 0.3, 24)
  M.cyl(car, PAINT.yellow, ca, FLOOR + 0.3, cs, 2.05, 0.02, 24)
  M.cyl(car, PAINT.white, ca, FLOOR + 0.3, cs, 0.25, 2.6, 10)
  const stripes = [PAINT.expreso, PAINT.white, PAINT.yellow, PAINT.white]
  for (let k = 0; k < 12; k++) {
    const g = new THREE.ConeGeometry(2.5, 0.9, 12, 1, true, (k / 12) * Math.PI * 2, Math.PI / 6).translate(0, 0.45, 0)
    M.geo(car, stripes[k % 4]!, g, ca, FLOOR + 2.9, cs)
  }
  M.cyl(car, PAINT.red, ca, FLOOR + 2.68, cs, 2.5, 0.22, 24, 2.5, true)
  M.ball(car, PAINT.yellow, ca, FLOOR + 3.85, cs, 0.18, 8, 6)
  const horse = [PAINT.expreso, PAINT.comprendo, PAINT.pertenezco, PAINT.comunico, PAINT.red, PAINT.blue]
  const riders: Person[] = []
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2
    const ha = ca + Math.cos(t) * 1.6
    const hs = cs + Math.sin(t) * 1.6
    M.bar(car, PAINT.steel, ha, FLOOR + 0.3, hs, ha, FLOOR + 2.68, hs, 0.05)
    const y = FLOOR + 0.85 + (k % 2) * 0.2
    // the horse: a body, a neck and head, legs, facing round the ride
    const fx = -Math.sin(t)
    const fz = Math.cos(t)
    M.bar(car, horse[k]!, ha - fx * 0.35, y, hs - fz * 0.35, ha + fx * 0.3, y, hs + fz * 0.3, 0.26, 0.3)
    M.bar(car, horse[k]!, ha + fx * 0.25, y + 0.1, hs + fz * 0.25, ha + fx * 0.45, y + 0.45, hs + fz * 0.45, 0.14, 0.16)
    M.bar(car, horse[k]!, ha + fx * 0.42, y + 0.45, hs + fz * 0.42, ha + fx * 0.65, y + 0.38, hs + fz * 0.65, 0.12, 0.14)
    M.bar(car, PAINT.yellow, ha - fx * 0.4, y + 0.05, hs - fz * 0.4, ha - fx * 0.55, y - 0.3, hs - fz * 0.55, 0.05, 0.05)
    for (const d of [-0.25, 0.22]) M.bar(car, horse[k]!, ha + fx * d, y - 0.1, hs + fz * d, ha + fx * (d * 1.3), y - 0.45, hs + fz * (d * 1.3), 0.06, 0.06)
    if (k % 2 === 0) riders.push({ at: [...M.p(ha - fx * 0.05, y + 0.12, hs - fz * 0.05)] as V3, yaw: Math.atan2(fx * A3[0] + fz * S3[0], fx * A3[2] + fz * S3[2]), seed: seed++, pose: 'sit', wave: k === 2 })
  }
  // (the riders sit astride, their legs forward: the seated pose; they're small, so scaled as kids are: their own
  // figures, placed lower)
  x.spins.push({ sheet: car, spin: { pivot: M.p(ca, FLOOR, cs), axis: [0, 1, 0], rate: 0.55 }, riders })
  x.people.push(who(M, ca + 2.8, cs - 0.6, [-1, 0]), who(M, ca + 2.7, cs + 0.6, [-1, 0], 'kid', true), who(M, ca - 0.2, cs - 2.8, [0, 1]))
  // the ball pit: a padded sky-blue pen, the balls heaped in it, kids in it
  const p = block(sh.paper, M, 'm-pelotas', PAINT.pequenos, PAINT.pequenos, 't')!
  const top = p.y + p.size[1]
  M.box(sh.paper, PAINT.white, p.a - p.size[0] / 2, p.a + p.size[0] / 2, top - 0.02, top + 0.06, p.s - p.size[2] / 2, p.s - p.size[2] / 2 + 0.12)
  M.flat(sh.paper, PAINT.white, p.a - p.size[0] / 2 + 0.05, p.a + p.size[0] / 2 - 0.05, p.s - p.size[2] / 2 + 0.05, p.s + p.size[2] / 2 - 0.05, top - 0.12)
  const balls = [PAINT.red, PAINT.yellow, PAINT.blue, PAINT.pertenezco, PAINT.expreso]
  let k = 0
  for (let ia = 0; ia < 13; ia++) for (let is = 0; is < 4; is++) {
    const ba = p.a - p.size[0] / 2 + 0.2 + ia * 0.3 + (is % 2) * 0.12
    const bs = p.s - p.size[2] / 2 + 0.22 + is * 0.26
    M.geo(sh.paper, balls[k++ % 5]!, new THREE.OctahedronGeometry(0.11, 0), ba, top - 0.04 + ((ia * 3 + is) % 3) * 0.04, bs)
  }
  x.people.push(who(M, p.a - 1.0, p.s - 0.1, [0, -1], 'kid', true, top - 0.25), who(M, p.a + 0.7, p.s + 0.1, [0, -1], 'kid', false, top - 0.25), who(M, p.a, p.s - 1.1, [0, 1]))
  // soft blocks: big foam shapes on the floor
  const foam: [number, number, Paint][] = [[-15.9, -0.8, PAINT.yellow], [-15.3, -1.3, PAINT.red], [-10.6, -0.9, PAINT.pertenezco]]
  for (const [fa, fs, c] of foam) M.box(sh.paper, c, fa - 0.25, fa + 0.25, FLOOR, FLOOR + 0.4, fs - 0.25, fs + 0.25)
  M.geo(sh.paper, PAINT.blue, new THREE.CylinderGeometry(0.3, 0.3, 0.5, 3).rotateZ(Math.PI / 2).translate(0, 0.26, 0), -15.4, FLOOR, -0.2)
  x.people.push(who(M, -15.6, -0.3, [1, 0], 'kid', true), who(M, -14.8, -1.0, [-1, 0], 'kid'))
  hangSign(sh, x, M, 'PEQUEÑOS', ZONE.pequenos, -13.0, 5.2, 2.2)
}

function comunico(sh: Sheets, x: Extras) {
  // the TV studio under the mezzanine: a green wall, the news desk with the logo, a camera on its tripod, a monitor
  const d = block(sh.paper, M, 'm-noticias', PAINT.comunico, PAINT.white)!
  M.box(sh.paper, PAINT.pertenezco, d.a - 2.2, d.a + 2.2, FLOOR, 2.9, -6.25 + 0.06, -6.25 + 0.14)
  x.prints.push({ text: 'NOTICIAS PAPALOTE', size: [2.2, 0.3], board: ZONE.comunico, ink: '#ffffff', at: M.p(d.a, FLOOR + 0.45, d.s + 0.4 + 0.04), yaw: faceTo(0, 1) })
  x.people.push(who(M, d.a - 0.5, d.s - 0.65, [0, 1], 'kid'), who(M, d.a + 0.5, d.s - 0.65, [0, 1], 'kid', true))
  const [ca, cs] = [d.a + 0.2, -2.6]
  for (const t of [0, 2.1, 4.2]) M.bar(sh.paper, PAINT.black, ca, FLOOR + 1.2, cs, ca + Math.cos(t) * 0.35, FLOOR, cs + Math.sin(t) * 0.35, 0.03)
  M.box(sh.paper, PAINT.black, ca - 0.18, ca + 0.18, FLOOR + 1.2, FLOOR + 1.5, cs - 0.3, cs + 0.1)
  M.geo(sh.paper, PAINT.black, new THREE.CylinderGeometry(0.08, 0.1, 0.2, 8).rotateX(Math.PI / 2), ca, FLOOR + 1.35, cs - 0.4)
  x.people.push(who(M, ca + 0.1, cs + 0.55, [0, -1], 'kid'))
  // the monitor on the wall showing the broadcast, a light bar overhead
  sh.glass.tag(idx('m-noticias'), 'glass').use(PAINT.blue, TILE_YAW).face([M.p(d.a + 1.4, 1.6, -6.25 + 0.23), M.p(d.a + 2.1, 1.6, -6.25 + 0.23), M.p(d.a + 2.1, 2.1, -6.25 + 0.23), M.p(d.a + 1.4, 2.1, -6.25 + 0.23)], S3)
  M.box(sh.paper, PAINT.black, d.a + 1.35, d.a + 2.15, 1.55, 2.15, -6.25 + 0.14, -6.25 + 0.19)
  // the radio desk: its microphones, the ON AIR lamp
  const r = block(sh.paper, M, 'm-radio', PAINT.comunico, PAINT.black)!
  for (const da of [-0.45, 0.45]) {
    M.bar(sh.paper, PAINT.steel, r.a + da, FLOOR + 0.8, r.s, r.a + da, FLOOR + 1.15, r.s + 0.15, 0.025)
    M.ball(sh.paper, PAINT.black, r.a + da, FLOOR + 1.18, r.s + 0.17, 0.06, 6, 4)
  }
  x.prints.push({ text: 'AL AIRE', size: [1.0, 0.3], board: '#e2423b', ink: '#ffffff', at: M.p(r.a, 2.3, -6.25 + 0.1 + 0.04), yaw: faceTo(0, 1) })
  M.box(sh.paper, PAINT.white, r.a - 0.55, r.a + 0.55, 2.1, 2.5, -6.25 + 0.04, -6.25 + 0.1)
  x.people.push(who(M, r.a - 0.45, r.s + 0.75, [0, -1], 'kid', true), who(M, r.a + 0.45, r.s + 0.75, [0, -1], 'kid'))
  // a tin-can telephone between two posts
  M.cyl(sh.paper, PAINT.yellow, -6.4, FLOOR, -3.0, 0.08, 1.0, 6)
  M.cyl(sh.paper, PAINT.yellow, -3.0, FLOOR, -3.0, 0.08, 1.0, 6)
  M.bar(sh.paper, PAINT.cream, -6.4, FLOOR + 0.95, -3.0, -3.0, FLOOR + 0.95, -3.0, 0.012)
  x.people.push(who(M, -6.8, -3.2, [1, 0], 'kid', true), who(M, -2.6, -3.2, [-1, 0], 'kid'))
  x.prints.push({ text: 'COMUNICO', size: [2.4, 0.26], board: ZONE.comunico, ink: '#ffffff', at: M.p(-9.6, MEZZ.y - MEZZ.thick / 2, MEZZ.s + 0.04), yaw: faceTo(0, 1) })
}

function upstairs(sh: Sheets, x: Extras) {
  const y = MEZZ.y
  // the lab: a white bench with flasks in the zones' colours, a microscope; a telescope at the rail; a globe
  const b = block(sh.paper, M, 'm-lab', PAINT.white, PAINT.cream)!
  const flask = [PAINT.pertenezco, PAINT.expreso, PAINT.comprendo, PAINT.pequenos, PAINT.yellow]
  for (let k = 0; k < 7; k++) {
    const fa = b.a - 1.7 + k * 0.55
    M.geo(sh.paper, flask[k % 5]!, new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0.11, 0.06), new THREE.Vector2(0.04, 0.2), new THREE.Vector2(0.04, 0.3), new THREE.Vector2(0, 0.3)], 8), fa, y + 0.9, b.s + 0.05)
  }
  M.cyl(sh.paper, PAINT.black, -3.4, y, -2.8, 0.05, 1.2, 6)
  M.geo(sh.paper, PAINT.white, new THREE.CylinderGeometry(0.08, 0.13, 1.0, 10).rotateZ(1.0), -3.4, y + 1.35, -2.8)
  M.cyl(sh.paper, PAINT.steel, 4.6, y, -5.6, 0.05, 0.7, 6)
  M.ball(sh.paper, PAINT.blue, 4.6, y + 1.05, -5.6, 0.35, 12, 8)
  M.geo(sh.paper, PAINT.pertenezco, new THREE.SphereGeometry(0.352, 12, 8, 0, 2.2, 0.6, 1.4), 4.6, y + 1.05, -5.6)
  x.people.push(who(M, b.a - 1.0, b.s + 0.9, [0, -1], 'kid', true, y), who(M, b.a + 0.3, b.s + 0.9, [0, -1], 'kid', false, y), who(M, b.a + 1.4, b.s + 1.0, [0, -1], 'stand', false, y), who(M, -3.4, -3.4, [0.4, 1], 'kid', false, y))
  x.prints.push({ text: 'LABORATORIO', size: [2.6, 0.5], board: ZONE.yellow, ink: '#3a2a00', at: M.p(1.0, y + 2.2, -6.25 + 0.06 + 0.04), yaw: faceTo(0, 1) })
  M.box(sh.paper, PAINT.white, -0.4, 2.4, y + 1.9, y + 2.5, -6.25 + 0.02, -6.25 + 0.06)
  // SOY: the giant heart on its plinth (two lobes and a point, its arteries), the mirror wall, the height giraffe
  const h = block(sh.paper, M, 'm-corazon', PAINT.soy, PAINT.white)!
  const hy = h.y + h.size[1]
  for (const ds of [-0.28, 0.28]) M.ball(sh.paper, PAINT.red, h.a, hy + 0.85, h.s + ds, 0.42, 12, 8)
  M.geo(sh.paper, PAINT.red, new THREE.ConeGeometry(0.62, 0.95, 12).rotateZ(Math.PI).translate(0, 0.48, 0), h.a, hy, h.s)
  M.bar(sh.paper, PAINT.blue, h.a, hy + 1.1, h.s - 0.1, h.a, hy + 1.6, h.s - 0.3, 0.16)
  M.bar(sh.paper, PAINT.red, h.a, hy + 1.1, h.s + 0.15, h.a + 0.1, hy + 1.65, h.s + 0.35, 0.18)
  x.people.push(who(M, h.a + 1.2, h.s + 0.4, [-1, 0], 'kid', true, y), who(M, h.a - 1.2, h.s + 0.6, [1, 0], 'stand', false, y), who(M, h.a + 0.5, h.s + 1.3, [0, -1], 'kid', false, y))
  sh.glass.tag(idx('m-mezz'), 'glass').use(PAINT.window, TILE_YAW).face([M.p(-9.6, y + 0.2, -6.25 + 0.06), M.p(-7.0, y + 0.2, -6.25 + 0.06), M.p(-7.0, y + 2.3, -6.25 + 0.06), M.p(-9.6, y + 2.3, -6.25 + 0.06)], S3)
  M.box(sh.paper, PAINT.soy, -9.7, -6.9, y, y + 0.2, -6.25 + 0.02, -6.25 + 0.12)
  x.people.push(who(M, -8.6, -5.4, [0, -1], 'kid', true, y), who(M, -7.8, -5.0, [0, -1], 'kid', false, y))
  M.box(sh.paper, PAINT.yellow, -15.6, -15.0, y, y + 2.4, -6.25 + 0.02, -6.25 + 0.08)
  for (let k = 0; k < 5; k++) M.box(sh.paper, PAINT.comprendo, -15.5 + (k % 2) * 0.25, -15.3 + (k % 2) * 0.25, y + 0.3 + k * 0.42, y + 0.45 + k * 0.42, -6.25 + 0.08, -6.25 + 0.11)
  x.prints.push({ text: 'SOY', size: [1.4, 0.5], board: ZONE.soy, ink: '#ffffff', at: M.p(-12.5, y + 2.2, -6.25 + 0.06 + 0.04), yaw: faceTo(0, 1) })
  M.box(sh.paper, PAINT.white, -13.3, -11.7, y + 1.9, y + 2.5, -6.25 + 0.02, -6.25 + 0.06)
  // a parent at the stair's head
  x.people.push(who(M, 5.2, -4.0, [-1, 0.3], 'stand', false, y))
}

// ── the museum's ceiling: the trusses, the skylight strip, the kites ────────────────────────────────────────────────

function museoCeiling(sh: Sheets, x: Extras) {
  const c = sh.ceilM.tag(idx('m-wall-n'), 'white')
  const { inL, inW, ceil } = NAVE.museo
  // the slab between the walls: white, the monitor's skylight strip down its middle
  M.flat(c, PAINT.ceiling, -inL, inL, -inW, -2.4, ceil, true)
  M.flat(c, PAINT.ceiling, -inL, inL, 2.4, inW, ceil, true)
  M.flat(c, PAINT.skylight, -inL, inL, -2.4, 2.4, ceil, true)
  M.flat(c, PAINT.white, -inL, inL, -inW, inW, ceil + 0.1)
  // the steel trusses under it, white, every bay
  for (let k = 0; k <= 8; k++) {
    const a = -inL + 0.3 + k * ((2 * inL - 0.6) / 8)
    M.box(c, PAINT.white, a - 0.08, a + 0.08, ceil - 0.08, ceil, -inW, inW)
    M.box(c, PAINT.white, a - 0.06, a + 0.06, ceil - 0.5, ceil - 0.42, -inW, inW)
    for (let j = 0; j < 8; j++) {
      const s0 = -inW + (j * 2 * inW) / 8
      const s1 = -inW + ((j + 1) * 2 * inW) / 8
      M.bar(c, PAINT.white, a, ceil - (j % 2 ? 0.44 : 0.06), s0 + 0.05, a, ceil - (j % 2 ? 0.06 : 0.44), s1 - 0.05, 0.05)
    }
  }
  // the kites' mobile over the vestíbulo: a ring of papalotes on strings from a turning hub
  const mob = new Sheet().tag(idx('m-floor'), 'accent')
  const [ka, ks] = [14.0, 0]
  const kc = [PAINT.lime, PAINT.expreso, PAINT.comprendo, PAINT.pequenos, PAINT.yellow, PAINT.comunico]
  M.cyl(mob, PAINT.white, ka, ceil - 0.65, ks, 0.06, 0.65, 6)
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2
    const r = k % 2 ? 1.95 : 1.3
    const qa = ka + Math.cos(t) * r
    const qs = ks + Math.sin(t) * r
    const y = ceil - 1.6 - (k % 3) * 0.35
    M.bar(mob, PAINT.white, ka, ceil - 0.65, ks, qa, ceil - 0.65, qs, 0.03)
    M.bar(mob, PAINT.cream, qa, ceil - 0.65, qs, qa, y + 0.35, qs, 0.012)
    const g = new THREE.ExtrudeGeometry(kiteShape(0.9, 1.1), { depth: 0.02, bevelEnabled: false }).rotateY(t)
    M.geo(mob, kc[k]!, g, qa, y, qs)
    // the tail: bows down a string
    M.bar(mob, PAINT.cream, qa, y - 0.7, qs, qa, y - 1.4, qs, 0.012)
    for (let j = 0; j < 3; j++) M.geo(mob, kc[(k + j + 1) % 6]!, new THREE.OctahedronGeometry(0.07, 0).scale(1.6, 0.6, 0.3), qa, y - 0.85 - j * 0.22, qs)
  }
  x.spins.push({ sheet: mob, spin: { pivot: M.p(ka, ceil, ks), axis: [0, 1, 0], rate: 0.25 } })
  // more kites hung still over the floor (on strings from the trusses' bottom chords)
  const still: [number, number, number, number][] = [[2.0, -0.5, 4.0, 0.4], [-2.0, 4.2, 4.4, -0.6], [-6.2, 0.3, 4.4, 0.9], [-14.4, -0.6, 4.6, 0.2], [10.3, -1.2, 4.6, -0.3]]
  still.forEach(([a, s, y, t], k) => {
    M.bar(sh.paper, PAINT.cream, a, y + 0.38, s, a, ceil, s, 0.012)
    M.geo(sh.paper, kc[(k + 2) % 6]!, new THREE.ExtrudeGeometry(kiteShape(1.1, 1.4), { depth: 0.02, bevelEnabled: false }).rotateY(t), a, y, s)
    for (let j = 0; j < 3; j++) M.geo(sh.paper, kc[(k + j) % 6]!, new THREE.OctahedronGeometry(0.08, 0).scale(1.6, 0.6, 0.3), a, y - 1.0 - j * 0.25, s)
    M.bar(sh.paper, PAINT.cream, a, y - 0.9, s, a, y - 1.6, s, 0.012)
  })
}

// ── the Megapantalla ──────────────────────────────────────────────────────────────────────────────────────────────

function megapantalla(sh: Sheets, x: Extras, meshes: Mesh[]) {
  const W = NAVE.imax.inW
  // the screen: the picture on a black frame, standing 8 cm off the screen wall; speakers either side
  const a = THEATRE.wall - 0.15 - 0.08
  const [s0, s1, y0, y1] = [-4.5, 4.5, 0.8, 7.45]
  const frame = sh.paper.tag(idx('i-pantalla'), 'steel')
  I.box(frame, PAINT.frame, a - 0.02, THEATRE.wall - 0.15, y0 - 0.15, y1 + 0.15, s0 - 0.15, s1 + 0.15)
  const tex = screenTexture()
  const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0).rotateY(-Math.PI / 2).translate(0, (y0 + y1) / 2, 0)
  // (the plane faces −a after the turn: its x runs along +s? it runs along −s: mirror it so the picture reads)
  g.scale(1, 1, -1)
  g.translate(a - 0.03, 0, 0)
  const screen = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.55, side: THREE.DoubleSide })
  meshes.push({ geometry: (() => {
    const c = NAVE.imax.c
    return g.rotateY(Math.atan2(-A3[2], A3[0])).translate(c[0], 0, c[1])
  })(), material: screen })
  for (const s of [s0 - 0.75, s1 + 0.75]) {
    I.box(frame, PAINT.black, a - 0.5, a, 4.0, 5.8, s - 0.4, s + 0.4)
    for (const yy of [4.4, 5.2]) I.geo(frame, PAINT.panel, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12).rotateZ(Math.PI / 2), a - 0.52, yy, s)
  }
  // the seats: a blue seat and back for each place along every row, cup holders in lime; an audience in most of them
  for (let k = 0; k < THEATRE.rows; k++) {
    const r = rowBand(k)
    const p = sh.paper.tag(idx(`i-butacas-${k + 1}`), 'bluegrey')
    const sa = r.a0 + 0.3
    I.box(p, PAINT.seatBack, r.a0 + 0.05, r.a0 + 0.55, r.y, r.y + 0.12, -THEATRE.seatHalf, THEATRE.seatHalf)
    for (let j = 0; j < 17; j++) {
      const s = -THEATRE.seatHalf + 0.27 + j * 0.54
      I.box(p, PAINT.seat, sa - 0.25, sa + 0.22, r.y + 0.12, r.y + 0.45, s - 0.24, s + 0.24, PAINT.seat)
      I.box(p, PAINT.seatBack, sa - 0.25, sa - 0.12, r.y + 0.45, r.y + 1.05, s - 0.24, s + 0.24, PAINT.seatBack)
      if ((j * 7 + k * 3) % 10 < 7) x.people.push({ at: I.p(sa - 0.05, r.y + 0.45, s), yaw: faceTo(1, 0), seed: seed++, pose: 'sit', wave: (j + k) % 13 === 0 })
    }
    for (const s of [-THEATRE.seatHalf - 0.05, THEATRE.seatHalf + 0.05]) I.box(p, PAINT.lime, sa - 0.25, sa + 0.15, r.y, r.y + 0.75, s - 0.05, s + 0.05)
  }
  // the booth: white, its dark window and the projector's lens; the beam from it to the screen
  const bo = block(sh.paper, I, 'i-cabina', PAINT.panel, PAINT.panel)!
  const by = bo.y + 1.7
  sh.glass.tag(idx('i-cabina'), 'glass').use(PAINT.black, TILE_YAW).face([I.p(bo.a + 2.55 + 0.04, bo.y + 1.2, -1.6), I.p(bo.a + 2.55 + 0.04, bo.y + 1.2, 1.6), I.p(bo.a + 2.55 + 0.04, bo.y + 2.2, 1.6), I.p(bo.a + 2.55 + 0.04, bo.y + 2.2, -1.6)], A3)
  I.geo(sh.paper, PAINT.steel, new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10).rotateZ(-Math.PI / 2), bo.a + 2.55 + 0.15, by, 0)
  const lens = I.p(bo.a + 2.55 + 0.3, by, 0)
  const pos: number[] = []
  const corners = [I.p(a - 0.05, y0, s0), I.p(a - 0.05, y0, s1), I.p(a - 0.05, y1, s1), I.p(a - 0.05, y1, s0)]
  for (let k = 0; k < 4; k++) pos.push(...lens, ...corners[k]!, ...corners[(k + 1) % 4]!)
  const beam = new THREE.BufferGeometry()
  beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  beam.computeVertexNormals()
  meshes.push({ geometry: beam, material: new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }) })
  // the projectionist
  x.people.push(who(I, bo.a + 2.55 + 0.55, 2.2, [1, 0], 'stand', false, bo.y))
  // the theatre's wall lights: lime strips along the side walls at the aisles
  for (const k of [-1, 1]) I.box(sh.paper, PAINT.lime, -NAVE.imax.inL, THEATRE.wall - 0.15, 5.6, 5.7, k * W - (k > 0 ? 0.06 : -0.02), k * W + (k > 0 ? -0.02 : 0.06))
  // a family on the steps finding their seats, and the usher at the front
  x.people.push(who(I, 0.0, 5.3, [-1, 0], 'stand', false, rowBand(1).y), who(I, -0.5, 5.6, [-1, 0], 'kid', false, rowBand(1).y), who(I, 5.8, -5.3, [-1, 0.3]))
}

function lobby(sh: Sheets, x: Extras) {
  // the dulcería: a red counter with a white top, its back shelf of sweets and drinks, the popcorn machine, the
  // menu board over it
  const d = block(sh.paper, I, 'i-dulceria', PAINT.red, PAINT.white)!
  const f = block(sh.paper, I, 'i-dulceria-fondo', PAINT.white, PAINT.white)!
  const sweets = [PAINT.yellow, PAINT.expreso, PAINT.pertenezco, PAINT.comprendo, PAINT.pequenos, PAINT.red]
  for (let shelf = 0; shelf < 3; shelf++) for (let k = 0; k < 10; k++) {
    const sa = f.a - 2.05 + k * 0.45
    const y = FLOOR + 0.6 + shelf * 0.45
    I.box(sh.paper, sweets[(k + shelf) % 6]!, sa - 0.12, sa + 0.12, y, y + 0.22 + (k % 3) * 0.04, f.s + 0.22, f.s + 0.28)
  }
  const [pa, ps] = [d.a - 1.5, d.s]
  I.box(sh.paper, PAINT.red, pa - 0.35, pa + 0.35, FLOOR + 1.05, FLOOR + 1.25, ps - 0.3, ps + 0.3)
  sh.glass.tag(idx('i-dulceria'), 'glass')
  I.box(sh.glass, PAINT.window, pa - 0.32, pa + 0.32, FLOOR + 1.25, FLOOR + 1.85, ps - 0.27, ps + 0.27)
  I.box(sh.paper, PAINT.red, pa - 0.36, pa + 0.36, FLOOR + 1.85, FLOOR + 2.0, ps - 0.31, ps + 0.31)
  I.box(sh.paper, PAINT.yellow, pa - 0.28, pa + 0.28, FLOOR + 1.25, FLOOR + 1.45, ps - 0.24, ps + 0.24)
  for (let k = 0; k < 4; k++) I.geo(sh.paper, k % 2 ? PAINT.red : PAINT.white, new THREE.CylinderGeometry(0.09, 0.07, 0.22, 8, 1, true), d.a - 0.4 + k * 0.3, FLOOR + 1.16, d.s)
  x.prints.push({ text: 'DULCERÍA', size: [3.0, 0.7], board: '#e2423b', ink: '#ffffff', at: I.p(d.a, 3.1, -NAVE.imax.inW + 0.08 + 0.04), yaw: faceTo(0, 1) })
  I.box(sh.paper, PAINT.white, d.a - 1.6, d.a + 1.6, 2.7, 3.5, -NAVE.imax.inW + 0.02, -NAVE.imax.inW + 0.08)
  x.people.push(who(I, d.a - 0.6, -5.35, [0, 1]), who(I, d.a + 0.9, -5.35, [0, 1]))
  x.people.push(who(I, d.a - 0.5, -3.6, [0, -1]), who(I, d.a - 0.1, -3.3, [0, -1], 'kid'), who(I, d.a + 1.1, -3.6, [0, -1], 'kid', true), who(I, d.a + 1.5, -3.0, [0, -1]))
  // the shop: shelves of plush toys, kites on the wall, a table of Lotería decks and books, the till
  const t = block(sh.paper, I, 'i-tienda-estante', PAINT.white, PAINT.white)!
  const plush = [PAINT.pequenos, PAINT.expreso, PAINT.yellow, PAINT.pertenezco, PAINT.comprendo, PAINT.comunico]
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = FLOOR + 0.5 + shelf * 0.5
    I.box(sh.paper, PAINT.plywood, t.a - 2.95, t.a + 2.95, y - 0.03, y, t.s - 0.36, t.s - 0.3)
    for (let k = 0; k < 11; k++) {
      const pa2 = t.a - 2.6 + k * 0.52
      I.ball(sh.paper, plush[(k + shelf) % 6]!, pa2, y + 0.14, t.s - 0.42, 0.14, 8, 6)
      I.ball(sh.paper, plush[(k + shelf) % 6]!, pa2, y + 0.33, t.s - 0.45, 0.1, 8, 6)
    }
  }
  for (let k = 0; k < 4; k++) I.geo(sh.paper, plush[k]!, new THREE.ExtrudeGeometry(kiteShape(0.9, 1.1), { depth: 0.02, bevelEnabled: false }).rotateY(Math.PI), t.a - 2.2 + k * 1.45, 2.95, NAVE.imax.inW - 0.08)
  const m = block(sh.paper, I, 'i-tienda-mesa', PAINT.comunico, PAINT.plywood)!
  for (let k = 0; k < 8; k++) I.box(sh.paper, k % 2 ? PAINT.red : PAINT.cream, m.a - 1.0 + (k % 4) * 0.55, m.a - 0.7 + (k % 4) * 0.55, FLOOR + 0.8, FLOOR + 0.86 + (k % 3) * 0.03, m.s - 0.4 + (k > 3 ? 0.5 : 0), m.s - 0.05 + (k > 3 ? 0.5 : 0))
  const c = block(sh.paper, I, 'i-tienda-caja', PAINT.lime, PAINT.white)!
  I.box(sh.paper, PAINT.black, c.a - 0.2, c.a + 0.2, FLOOR + 1.0, FLOOR + 1.25, c.s - 0.1, c.s + 0.15)
  x.prints.push({ text: 'TIENDA PAPALOTE', size: [3.6, 0.6], board: ZONE.lime, ink: '#1f3a12', at: I.p(t.a, 3.95, NAVE.imax.inW - 0.08 - 0.04), yaw: faceTo(0, -1) })
  I.box(sh.paper, PAINT.white, t.a - 1.9, t.a + 1.9, 3.6, 4.3, NAVE.imax.inW - 0.08, NAVE.imax.inW - 0.02)
  x.people.push(who(I, c.a, c.s + 0.75, [0, -1]), who(I, m.a - 0.6, m.s - 0.95, [0, 1], 'kid'), who(I, m.a + 0.4, m.s - 1.0, [0, 1]), who(I, t.a + 1.5, t.s - 1.0, [0, 1], 'kid', true), who(I, c.a - 1.2, c.s - 0.7, [1, 0.2]))
  // the benches, people waiting on them
  for (const id of ['i-banca-1', 'i-banca-2']) {
    const b = block(sh.paper, I, id, PAINT.plywood, PAINT.plywood)!
    x.people.push(who(I, b.a - 0.6, b.s, [0, -Math.sign(b.s)], 'sit', false, b.y + b.size[1]), who(I, b.a + 0.5, b.s, [0, -Math.sign(b.s)], 'sit', id.endsWith('1'), b.y + b.size[1]))
  }
  // the queue rails (as is, chrome) and the queue along them; the usher at the north door
  asIs(sh.paper, 'i-fila-tubo-n', PAINT.steel)
  asIs(sh.paper, 'i-fila-tubo-s', PAINT.steel)
  for (const k of [-1, 1]) for (let j = 0; j < 4; j++) x.people.push(who(I, 10.0 + j * 0.75, k * 4.5 + (j % 2) * 0.15, [-1, 0], j % 2 ? 'kid' : 'stand', j === 3))
  x.people.push(who(I, 9.4, -3.3, [1, 0]))
  // the screen wall's lobby side: the MEGAPANTALLA board, posters either side of the doors
  x.prints.push({ text: 'MEGAPANTALLA IMAX', size: [6.0, 1.0], board: '#1d2147', ink: '#ffffff', at: I.p(THEATRE.wall + 0.15 + 0.06 + 0.04, 5.0, 0), yaw: faceTo(1, 0), scale: 0.55 })
  I.box(sh.paper, PAINT.panel, THEATRE.wall + 0.15, THEATRE.wall + 0.21, 4.35, 5.65, -3.15, 3.15)
  for (const [s, c2] of [[-2.6, ZONE.pequenos], [2.6, ZONE.comprendo]] as const) {
    x.prints.push({ text: s < 0 ? 'OCÉANOS' : 'DINOSAURIOS', size: [1.8, 0.5], board: c2, ink: '#ffffff', at: I.p(THEATRE.wall + 0.15 + 0.06 + 0.04, 1.4, s), yaw: faceTo(1, 0) })
    I.box(sh.paper, PAINT.white, THEATRE.wall + 0.15, THEATRE.wall + 0.21, 1.0, 3.4, s - 1.0, s + 1.0)
    I.box(sh.paper, s < 0 ? PAINT.blue : PAINT.comprendo, THEATRE.wall + 0.21, THEATRE.wall + 0.25, 1.85, 3.25, s - 0.85, s + 0.85)
  }
  // the Monstruo de Aramberri: the pliosaur hung over the lobby on cables, swimming toward the door
  pliosaur(sh, x)
}

/** the pliosaur (the Monstruo de Aramberri, the museum's 18 m marine reptile, here at about half scale): a spindle body
 *  along a, a long head with its jaw, four flippers, a tail; four cables to the ceiling */
function pliosaur(sh: Sheets, x: Extras) {
  const [ca, cy, cs] = [17.5, 4.7, 0.3]
  const p = sh.paper.tag(idx('i-floor'), 'accent')
  const body = new THREE.LatheGeometry(
    [[0, -4.2], [0.18, -3.8], [0.4, -2.8], [0.72, -1.4], [0.85, 0], [0.78, 1.1], [0.55, 2.0], [0.42, 2.6], [0.38, 3.1], [0.3, 3.9], [0.12, 4.5], [0, 4.6]].map(([r, y]) => new THREE.Vector2(r, y)),
    12,
  ).rotateZ(-Math.PI / 2).scale(1, 0.85, 1)
  I.geo(p, PAINT.hide, body, ca, cy, cs)
  // the lower jaw and its teeth
  I.bar(p, PAINT.belly, ca + 2.7, cy - 0.28, cs, ca + 4.4, cy - 0.12, cs, 0.4, 0.1)
  for (let k = 0; k < 8; k++) for (const ds of [-0.16, 0.16]) I.geo(p, PAINT.white, new THREE.ConeGeometry(0.03, 0.12, 4), ca + 2.9 + k * 0.18, cy - 0.17, cs + ds)
  I.ball(p, PAINT.yellow, ca + 3.0, cy + 0.1, cs - 0.36, 0.08, 6, 4)
  I.ball(p, PAINT.yellow, ca + 3.0, cy + 0.1, cs + 0.36, 0.08, 6, 4)
  // flippers: flat paddles, two forward, two aft
  for (const [fa, ds, l] of [[1.0, -1, 1.9], [1.0, 1, 1.9], [-1.6, -1, 1.6], [-1.6, 1, 1.6]] as const) {
    const sh2 = new THREE.Shape()
    sh2.moveTo(0, 0)
    sh2.quadraticCurveTo(-0.25, l * 0.5, -0.5, l)
    sh2.quadraticCurveTo(0.1, l * 0.6, 0.35, 0)
    sh2.closePath()
    const g = new THREE.ExtrudeGeometry(sh2, { depth: 0.06, bevelEnabled: false, curveSegments: 4 }).rotateX(ds * (Math.PI / 2 + 0.25))
    I.geo(p, PAINT.hide, g, ca + fa, cy - 0.2, cs + ds * 0.5)
  }
  // the cables
  for (const da of [-2.6, -0.4, 1.8, 3.4]) for (const ds of [-0.25, 0.25]) I.bar(p, PAINT.steel, ca + da, cy + 0.3, cs + ds * 0.6, ca + da, NAVE.imax.ceil, cs + ds * 2, 0.02)
  x.prints.push({ text: 'MONSTRUO DE ARAMBERRI', size: [3.4, 0.4], board: '#1d2147', ink: '#ffffff', at: I.p(17.5, 1.25, -1.61 - 0.04), yaw: faceTo(0, -1) })
  block(sh.paper, I, 'i-placa', PAINT.panel, PAINT.panel)
  x.people.push(who(I, 17.0, -2.4, [0.3, 1], 'kid', true), who(I, 17.8, -2.6, [0, 1]), who(I, 19.5, 1.6, [-0.5, -1], 'kid', true), who(I, 14.6, 0.9, [1, 0.3], 'kid'))
}

function imaxCeiling(sh: Sheets) {
  const c = sh.ceilI.tag(idx('i-wall-n'), 'white')
  const { inL, inW, ceil } = NAVE.imax
  I.flat(c, PAINT.panel, -inL, THEATRE.wall, -inW, inW, ceil, true)
  I.flat(c, PAINT.ceiling, THEATRE.wall, inL, -inW, -2.4, ceil, true)
  I.flat(c, PAINT.ceiling, THEATRE.wall, inL, 2.4, inW, ceil, true)
  I.flat(c, PAINT.skylight, THEATRE.wall, inL, -2.4, 2.4, ceil, true)
  I.flat(c, PAINT.white, -inL, inL, -inW, inW, ceil + 0.1)
  // the lobby's trusses
  for (let k = 0; k <= 4; k++) {
    const a = THEATRE.wall + 0.6 + k * ((inL - THEATRE.wall - 1.0) / 4)
    I.box(c, PAINT.white, a - 0.08, a + 0.08, ceil - 0.5, ceil, -inW, inW, PAINT.white, 'b')
    I.box(c, PAINT.white, a - 0.08, a + 0.08, ceil - 0.58, ceil - 0.5, -inW, inW)
  }
  // the theatre's acoustic baffles: dark slats hung across it
  for (let k = 0; k < 8; k++) {
    const a = -inL + 2 + k * 3.5
    I.box(c, PAINT.panel, a - 0.6, a + 0.6, ceil - 0.25, ceil, -inW, inW, PAINT.panel, 't')
  }
}

// ── the outdoor walk ────────────────────────────────────────────────────────────────────────────────────────────────

function plaza(_sh: Sheets, x: Extras) {
  // families crossing between the naves
  x.people.push(who(I, 31.0, 8.0, [-0.4, -1]), who(I, 31.5, 8.4, [-0.4, -1], 'kid', true), who(I, 37.0, 20.0, [0.4, 1], 'kid'), who(I, 36.4, 19.6, [0.4, 1]))
}

// ── the build ───────────────────────────────────────────────────────────────────────────────────────────────────────

export function build(): InteriorBuilt {
  seed = 1
  const sh: Sheets = { paper: new Sheet(), grid: new Sheet(), floor: new Sheet(), glass: new Sheet(), ceilM: new Sheet(), ceilI: new Sheet() }
  const x: Extras = { people: [], prints: [], spins: [] }
  const extra: Mesh[] = []
  shells(sh)
  floors(sh)
  mezzanine(sh, x)
  vestibulo(sh, x)
  comprendo(sh, x)
  pertenezco(sh, x)
  tower(sh, x)
  expreso(sh, x)
  pequenos(sh, x)
  comunico(sh, x)
  upstairs(sh, x)
  museoCeiling(sh, x)
  megapantalla(sh, x, extra)
  lobby(sh, x)
  imaxCeiling(sh)
  plaza(sh, x)

  const meshes: Mesh[] = []
  let triangles = 0
  const add = (m: Mesh) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  const paper = mosaicMaterial()
  const sheets: [Sheet, THREE.Material, number?][] = [
    [sh.paper, paper],
    [sh.grid, mosaicMaterial({ grid: true })],
    [sh.floor, Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })],
    [sh.glass, mosaicMaterial({ mirror: true })],
    [sh.ceilM, mosaicMaterial(), NAVE.museo.ceil],
    [sh.ceilI, mosaicMaterial(), NAVE.imax.ceil],
  ]
  for (const [s, material, ceiling] of sheets) if (s.triangles) add({ geometry: s.build(), material, ...(ceiling !== undefined ? { ceiling } : {}) })
  const people = peopleMaterial()
  add({ geometry: peopleGeometry(x.people), material: people })
  for (const sp of x.spins) {
    add({ geometry: sp.sheet.build(), material: paper, spin: sp.spin })
    if (sp.riders?.length) add({ geometry: peopleGeometry(sp.riders), material: people, spin: sp.spin })
  }
  // the bubbles: the giant one rising round the kid in the tub, and small ones drifting round the station (turning)
  const soap = new THREE.MeshStandardMaterial({ color: '#d8f1ff', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color('#9fd8ff'), emissiveIntensity: 0.15 })
  const big = new THREE.SphereGeometry(1.0, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(0.95, 1.25, 0.95)
  add({ geometry: big.translate(...M.p(-5.6, FLOOR + 0.4 + 1.0, 2.7)), material: soap })
  const drift: THREE.BufferGeometry[] = []
  for (let k = 0; k < 14; k++) {
    const t = (k / 14) * Math.PI * 2
    const r = 1.8 + (k % 3) * 0.5
    drift.push(new THREE.SphereGeometry(0.1 + (k % 4) * 0.05, 8, 6).translate(...M.p(-5.6 + Math.cos(t) * r, 1.8 + ((k * 5) % 7) * 0.35, 2.7 + Math.sin(t) * r * 0.8)))
  }
  const driftG = mergeAll(drift)
  add({ geometry: driftG, material: soap, spin: { pivot: M.p(-5.6, 0, 2.7), axis: [0, 1, 0], rate: 0.3 } })
  for (const m of extra) add(m)
  add(printAtlas(x.prints))
  return { meshes, triangles: Math.round(triangles) }
}

/** merges plain geometries (position and normal) */
function mergeAll(gs: THREE.BufferGeometry[]) {
  const pos: number[] = []
  const nrm: number[] = []
  for (const g of gs) {
    const n = g.index ? g.toNonIndexed() : g
    pos.push(...(n.attributes.position!.array as Float32Array))
    nrm.push(...(n.attributes.normal!.array as Float32Array))
    if (n !== g) n.dispose()
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  return out
}

