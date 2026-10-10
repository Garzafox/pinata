// PROTOTYPE — Papalote's interior, built (./index.ts): the blueprint's parts (./blueprint.ts) in Horno 3 L's tile mosaic
// (../../kit/mosaic, sheet), in Papalote's colours (./paint.ts): the white museum underground round its atrium (the real
// one's white floors, white curving balconies and round white columns, u15–u20), each zone's colour on its rugs, boards
// and signs; the green roof over it and its two skylights (the heart's glass on a triangulated space frame, i01); the
// brick naves at ground. The exhibits are ./props.ts. What's ground level (the naves' floors and all on them) and the
// roof over the museum are ceilings (../../interior/types.ts): hidden from above, so the doll's house looks down into the
// levels and the theatre.
import * as THREE from 'three'
import { peopleGeometry, peopleMaterial, type Person } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import type { Spin } from '../../types'
import { HEART, HOLES, L1, L2, L3, LEAF, MA, MS, OUT1, OUT2, PARTS, RAMP, ROOF_T, SLAB, THEATRE, U, U2, VOID, WELL, rowBand } from './blueprint'
import { Nave, TILE_YAW } from './draw'
import { A3, FLOOR, NAVE, S3, faceTo } from './frame'
import { PAINT, ZONE } from './paint'
import { type Print, printAtlas, screenTexture } from './prints'
import { props } from './props'

export type Mesh = InteriorBuilt['meshes'][number]

/** the IMAX nave's frame is the plan's uv frame: everything is drawn in it (u along, y up, v across) */
export const W = new Nave('imax')
export const byId = new Map(PARTS.map((p, i) => [p.id, [p, i] as const]))
export const idx = (id: string) => byId.get(id)?.[1] ?? -1

/** the papers: underground (always drawn), and the ceilings: the green roof's level (0) and the ground's (the naves'
 *  floors and all on them, 0.17) */
export interface Sheets {
  paper: Sheet
  floor: Sheet
  mirror: Sheet
  clear: Sheet
  roof: Sheet
  roofGlass: Sheet
  ground: Sheet
}

export interface Extras {
  people: Person[]
  groundPeople: Person[]
  prints: Print[]
  groundPrints: Print[]
  spins: { sheet: Sheet; spin: Spin; riders?: Person[]; ceiling?: number }[]
  meshes: Mesh[]
}

export interface Ctx {
  s: Sheets
  x: Extras
}

let seed = 1
/** a figure at uv (u, v) standing on y, facing the uv direction `face` */
export const who = (u: number, v: number, y: number, face: [number, number], pose: Person['pose'] = 'stand', wave = false): Person => ({ at: U(u, y, v), yaw: faceTo(...face), seed: seed++, pose, wave })

/** a part's middle in the uv frame */
export function uvOf(q: [number, number]) {
  const c = NAVE.imax.c
  const dx = q[0] - c[0]
  const dz = q[1] - c[1]
  return [dx * A3[0] + dz * A3[2], dx * S3[0] + dz * S3[2]] as [number, number]
}

/** a box part drawn as a block (squared to the naves), in its sides' and top's papers */
export function block(sh: Sheet, id: string, sides: Paint, top: Paint = sides, skip = '') {
  const [p, i] = byId.get(id)!
  if (p.kind !== 'box') throw new Error(`${id} isn't a box`)
  sh.tag(i, p.role)
  const [u, v] = uvOf([p.at[0], p.at[2]])
  W.block(sh, sides, u, p.at[1], v, p.size, top, skip)
  return { u, v, y: p.at[1], size: p.size, top: p.at[1] + p.size[1] }
}

/** a part's kit pieces, laid in a paper (its railings in another) */
export function asIs(sh: Sheet, id: string, paint: Paint, rails: Paint = PAINT.rail) {
  const [p, i] = byId.get(id)!
  sh.tag(i, p.role)
  for (const pc of piecesOf(p as Part)) sh.role(pc.role).use(pc.role === p.role ? paint : rails, TILE_YAW).geometry(pc.geometry)
}

/** a flat polygon (uv) with holes, at height y, facing up or down */
function flatPoly(sh: Sheet, paint: Paint, outer: [number, number][], holes: [number, number][][], y: number, down = false) {
  const v2 = (p: [number, number][]) => p.map(([u, v]) => new THREE.Vector2(u, v))
  const all = [outer, ...holes].flat()
  const faces = THREE.ShapeUtils.triangulateShape(v2(outer), holes.map(v2))
  sh.use(paint, TILE_YAW)
  for (const f of faces) sh.face(f.map((k) => U(all[k]![0], y, all[k]![1])), [0, down ? -1 : 1, 0])
}

/** whether a plan point is inside a polygon */
function inside(poly: V2[], [x, z]: V2) {
  let k = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) k = !k
  }
  return k
}

/** a polygon's rim: its side faces from y0 to y1 */
function rim(sh: Sheet, paint: Paint, poly: [number, number][], y0: number, y1: number) {
  sh.use(paint, TILE_YAW)
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!
    sh.face([U(a[0], y0, a[1]), U(b[0], y0, b[1]), U(b[0], y1, b[1]), U(a[0], y1, a[1])])
  })
}

/** a slab: its top in one paper, its underside and rims in another */
function slab(sh: Sheet, top: Paint, under: Paint, outer: [number, number][], holes: [number, number][][], y: number, t: number, edge: Paint = under) {
  flatPoly(sh, top, outer, holes, y)
  flatPoly(sh, under, outer, holes, y - t, true)
  rim(sh, edge, outer, y - t, y)
  for (const h of holes) rim(sh, edge, h, y - t, y)
}

// ── the naves at ground: their brick walls, windows, gables ────────────────────────────────────────────────────

/** a long wall part (along u), drawn as a block in brick, its windows on its inner face 5 cm proud with white sills */
function longWall(sh: Sheet, glass: Sheet, id: string, windows: { at: number; y0: number; y1: number }[]) {
  const [p, i] = byId.get(id)!
  if (p.kind !== 'wall') return
  const [fa, s] = uvOf(p.from)
  const [ta] = uvOf(p.to)
  const t = p.thick / 2
  const nv = id.startsWith('m-') ? MS : 0
  const k = s < nv ? 1 : -1
  sh.tag(i, 'rust')
  W.box(sh, PAINT.brick, Math.min(fa, ta), Math.max(fa, ta), 0, p.height, s - t, s + t, PAINT.pier)
  for (const w of windows) {
    const sw = s + k * (t + 0.05)
    glass.tag(i, 'glass').use(PAINT.window, TILE_YAW).face([U(w.at - 0.75, w.y0, sw), U(w.at + 0.75, w.y0, sw), U(w.at + 0.75, w.y1, sw), U(w.at - 0.75, w.y1, sw)], k > 0 ? S3 : [-S3[0], 0, -S3[2]])
    const [q0, q1] = k > 0 ? [s + t, s + t + 0.14] : [s - t - 0.14, s - t]
    W.box(sh, PAINT.white, w.at - 0.83, w.at + 0.83, w.y0 - 0.1, w.y0, q0, q1)
  }
}

function crossWall(sh: Sheet, id: string, paint: Paint = PAINT.brick) {
  const [p, i] = byId.get(id)!
  sh.tag(i, 'rust')
  if (p.kind === 'wall') {
    const [a, s0] = uvOf(p.from)
    const [, s1] = uvOf(p.to)
    W.box(sh, paint, a - p.thick / 2, a + p.thick / 2, 0, p.height, Math.min(s0, s1), Math.max(s0, s1), PAINT.pier)
  } else if (p.kind === 'box') block(sh, id, paint, PAINT.pier)
}

/** the windows' bays (the exterior's: about 4.4 m bays, a 1.5 m window in each, per row), centred on a nave's u */
function bays(cu: number, halfL: number, rows: [number, number][], keep: (u: number) => boolean) {
  const n = Math.max(1, Math.round((2 * halfL) / 4.4))
  const bw = (2 * halfL) / n
  const out: { at: number; y0: number; y1: number }[] = []
  for (let b = 0; b < n; b++) {
    const m = cu - halfL + bw * (b + 0.5)
    if (keep(m)) for (const [y0, y1] of rows) out.push({ at: m, y0, y1 })
  }
  return out
}

function naves(c: Ctx) {
  const { s } = c
  // the walls stand whatever the view (the naves' brick frames the doll's house): on the underground sheet
  const mw = bays(MA, NAVE.museo.halfL, [[1.1, 3.3]], () => true)
  longWall(s.paper, s.mirror, 'm-wall-n', mw)
  longWall(s.paper, s.mirror, 'm-wall-s', mw)
  for (const id of ['m-wall-w', 'm-wall-e-n', 'm-wall-e-s', 'm-lintel-e']) crossWall(s.paper, id)
  const iw = bays(0, NAVE.imax.halfL, [[1.1, 3.1], [4.6, 6.6]], () => true)
  longWall(s.paper, s.mirror, 'i-wall-n', iw)
  longWall(s.paper, s.mirror, 'i-wall-s', iw)
  for (const id of ['i-wall-w', 'i-wall-e-n', 'i-wall-e-s', 'i-lintel-e']) crossWall(s.paper, id)
}

// ── the ground: the naves' floors and the plaza walk ─────────────────────────────────────────────────────────────

function ground(c: Ctx) {
  const g = c.s.ground
  // the logo nave's floor: pale wood, the grand stair's well cut out, its glass balustrade
  const [mf, mi] = byId.get('m-floor')!
  if (mf.kind === 'deck') {
    g.tag(mi, 'concrete')
    const out = mf.outline.map((q) => uvOf(q))
    flatPoly(g, PAINT.wood, out, [], FLOOR)
    rim(g, PAINT.white, out, 0, FLOOR)
    for (const r of piecesOf(mf).slice(1)) g.role('accent').use(PAINT.rail, TILE_YAW).geometry(r.geometry)
  }
  const [inf, ii] = byId.get('i-floor')!
  if (inf.kind === 'deck') {
    g.tag(ii, 'concrete')
    const out = inf.outline.map((q) => uvOf(q))
    flatPoly(g, PAINT.wood, out, [], FLOOR)
    rim(g, PAINT.white, out, 0, FLOOR)
    for (const r of piecesOf(inf).slice(1)) g.role('accent').use(PAINT.rail, TILE_YAW).geometry(r.geometry)
  }
  // the plaza walk (always drawn: it isn't over the museum)
  const [walk, wi] = byId.get('x-paseo')!
  if (walk.kind === 'deck') {
    const o = walk.outline.map((q) => uvOf(q))
    c.s.floor.tag(wi, 'concrete')
    flatPoly(c.s.floor, PAINT.paving, o, [], walk.y)
    c.s.paper.tag(wi, 'concrete')
    rim(c.s.paper, PAINT.white, o, 0, walk.y)
  }
}

// ── the green roof over the museum and the theatre, the skylights ───────────────────────────────────────────────

/** a triangulated space frame under a skylight's glass (i01: white tubes on a triangle grid), clipped to its outline */
function spaceFrame(sh: Sheet, poly: [number, number][], y: number, spacing: number) {
  const cx = poly.reduce((t, q) => t + q[0], 0) / poly.length
  const cz = poly.reduce((t, q) => t + q[1], 0) / poly.length
  sh.use(PAINT.white, TILE_YAW)
  for (let k = 0; k < 3; k++) {
    const ang = (k * Math.PI) / 3 + 0.1
    const d: V2 = [Math.cos(ang), Math.sin(ang)]
    const nrm: V2 = [-d[1], d[0]]
    const proj = poly.map(([x, z]) => (x - cx) * nrm[0] + (z - cz) * nrm[1])
    for (let m = Math.ceil(Math.min(...proj) / spacing); m * spacing <= Math.max(...proj); m++) {
      const o: V2 = [cx + nrm[0] * m * spacing, cz + nrm[1] * m * spacing]
      const ts: number[] = []
      for (let i = 0; i < poly.length; i++) {
        const [ax, az] = poly[i]!
        const [bx, bz] = poly[(i + 1) % poly.length]!
        const sa = (ax - o[0]) * nrm[0] + (az - o[1]) * nrm[1]
        const sb = (bx - o[0]) * nrm[0] + (bz - o[1]) * nrm[1]
        if (sa > 0 === sb > 0) continue
        const f = sa / (sa - sb)
        ts.push((ax + (bx - ax) * f - o[0]) * d[0] + (az + (bz - az) * f - o[1]) * d[1])
      }
      ts.sort((a, b) => a - b)
      for (let i = 0; i + 1 < ts.length; i += 2) {
        const [t0, t1] = [ts[i]! + 0.05, ts[i + 1]! - 0.05]
        if (t1 - t0 < 0.4) continue
        const yy = y - k * 0.12
        sh.bar(U(o[0] + d[0] * t0, yy, o[1] + d[1] * t0), U(o[0] + d[0] * t1, yy, o[1] + d[1] * t1), 0.1, 0.1)
      }
    }
  }
}

function roof(c: Ctx) {
  const r = c.s.roof
  // the green roof's slab: lawn on top, white underneath (Nivel 1's ceiling), the skylights' openings in it
  r.tag(idx('u-techo'), 'green')
  const roofOut: [number, number][] = [[-24, MS + 6.25], [36, MS + 6.25], [36, 60], [30, 70], [22, 79], [2, 79], [-6, 66], [-6, 54], [-24, 54]]
  slab(r, PAINT.lawn, PAINT.ceiling, roofOut, [HEART, LEAF], 0, ROOF_T, PAINT.white)
  // the slabs under the naves' floors, and the green strips over the theatre outside the IMAX nave
  r.tag(idx('m-losa'), 'concrete')
  const nv = { u0: MA - 16.75, u1: MA + 16.75, v0: MS - 6.25, v1: MS + 6.25 }
  const well: [number, number][] = [[14.6, 34.45], [24.8, 34.45], [24.8, 37.25], [14.6, 37.25]]
  slab(r, PAINT.white, PAINT.ceiling, [[nv.u0, nv.v0], [nv.u1, nv.v0], [nv.u1, nv.v1], [nv.u0, nv.v1]], [well], 0, ROOF_T)
  r.tag(idx('i-losa'), 'concrete')
  const iw = NAVE.imax.inW
  slab(r, PAINT.white, PAINT.panel, [[THEATRE.u0, -iw], [WELL.u0, -iw], [WELL.u0, iw], [THEATRE.u0, iw]], [], 0, ROOF_T)
  slab(r, PAINT.white, PAINT.ceiling, [[WELL.top, -WELL.v], [WELL.u1, -WELL.v], [WELL.u1, WELL.v], [WELL.top, WELL.v]], [], 0, ROOF_T)
  for (const k of [-1, 1]) {
    r.tag(idx(k < 0 ? 'i-techo-n' : 'i-techo-s'), 'green')
    const [v0, v1] = k < 0 ? [-THEATRE.v, -iw] : [iw, THEATRE.v]
    slab(r, PAINT.lawn, PAINT.panel, [[THEATRE.u0, v0], [THEATRE.u1, v0], [THEATRE.u1, v1], [THEATRE.u0, v1]], [], 0, ROOF_T)
  }
  // the skylights: the glass on its white stone rim, railed; under the heart, the space frame, two layers
  for (const [id, poly, y] of [['u-tragaluz', HEART, 0.75], ['u-hoja', LEAF, 0.6]] as const) {
    const [p, i] = byId.get(id)!
    r.tag(i, 'white')
    rim(r, PAINT.white, poly, 0, y)
    for (const pc of piecesOf(p as Part).slice(1)) r.role('accent').use(PAINT.steel, TILE_YAW).geometry(pc.geometry)
    c.s.roofGlass.tag(i, 'glass')
    // the glass, faceted: a low tent over the opening's middle
    const cx = poly.reduce((t, q) => t + q[0], 0) / poly.length
    const cz = poly.reduce((t, q) => t + q[1], 0) / poly.length
    c.s.roofGlass.use(PAINT.skylight, TILE_YAW)
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length]!
      c.s.roofGlass.face([U(a[0], y, a[1]), U(b[0], y, b[1]), U(cx, y + 0.9, cz)], [0, 1, 0])
    })
    spaceFrame(r, poly, -0.15, id === 'u-tragaluz' ? 2.6 : 1.8)
  }
}

// ── the museum's structure underground ──────────────────────────────────────────────────────────────────────────

/** the levels' zone rugs: [paper, u0, u1, v0, v1, level], 5 cm over the white floor */
const RUGS: [Paint, number, number, number, number, number][] = [
  [PAINT.comunicoFloor, 5.2, 15.0, 26.0, 33.6, L1],
  [PAINT.expresoFloor, 25.6, 37.4, 26.0, 33.6, L1],
  [PAINT.soyFloor, -5.2, 5.0, 39.0, 50.0, L1],
  [PAINT.pequenosFloor, -23.4, -6.6, 38.4, 53.4, L1],
  [PAINT.pertenezcoFloor, 4.0, 22.0, 71.0, 77.8, L1],
  [PAINT.pertenezcoFloor, 8.0, 29.0, 38.6, 50.4, L1],
  [PAINT.labFloor, 28.8, 31.8, 52.0, 68.0, L1],
  [PAINT.comprendoFloor, 5.2, 31.4, 26.0, 47.0, L2],
  [PAINT.pertenezcoFloor, -5.4, 4.6, 39.0, 71.0, L2],
  [PAINT.pertenezcoFloor, 8.0, 22.0, 70.5, 78.0, L2],
  [PAINT.labFloor, 22.0, 37.4, 26.0, 33.0, L3],
  [PAINT.expresoFloor, 4.0, 20.0, 27.0, 44.0, L3],
  [PAINT.pequenosFloor, -5.4, -1.0, 46.0, 58.0, L3],
]

function structure(c: Ctx) {
  const { s } = c
  // the floors: white terrazzo, their slabs' undersides white, the balconies' edges lime
  const n1Out: [number, number][] = [...OUT1.slice(0, 4), [36, RAMP.v0], [RAMP.slotU, RAMP.v0], [RAMP.slotU, RAMP.slot], [36, RAMP.slot], ...OUT1.slice(4)]
  const levels: [string, [number, number][], [number, number][][], number][] = [
    ['u-n1', n1Out, [VOID], L1],
    ['u-n2', OUT2, [VOID], L2],
    ['u-n3', OUT2, [], L3],
  ]
  for (const [id, out, holes, y] of levels) {
    s.floor.tag(idx(id), 'white')
    flatPoly(s.floor, PAINT.terrazzo, out, holes, y)
    s.paper.tag(idx(id), 'white')
    flatPoly(s.paper, PAINT.ceiling, out, holes, y - SLAB, true)
    for (const h of holes) rim(s.paper, PAINT.white, h, y - SLAB, y)
    if (id === 'u-n1') rim(s.paper, PAINT.lime, [[RAMP.slotU, RAMP.v0], [RAMP.slotU, RAMP.slot], [36, RAMP.slot]], y - SLAB, y)
    // the balconies' railings: the kit's white posts and rails, and glass between them
    const [p] = byId.get(id)!
    if (p.kind === 'deck' && p.rails !== false) {
      for (const r of piecesOf(p).slice(1)) s.paper.role('accent').use(PAINT.rail, TILE_YAW).geometry(r.geometry)
      s.clear.tag(idx(id), 'glass').use(PAINT.balustrade, TILE_YAW)
      p.outline.forEach((a, i) => {
        if (!Array.isArray(p.rails) || !p.rails[i]) return
        const b = p.outline[(i + 1) % p.outline.length]!
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) return
        s.clear.face([[a[0], y + 0.08, a[1]], [b[0], y + 0.08, b[1]], [b[0], y + 1.0, b[1]], [a[0], y + 1.0, a[1]]])
      })
    }
  }
  for (const [paint, u0, u1, v0, v1, y] of RUGS) {
    s.paper.tag(idx(y === L1 ? 'u-n1' : y === L2 ? 'u-n2' : 'u-n3'), 'white')
    W.box(s.paper, paint, u0, u1, y, y + 0.05, v0, v1, paint, 'b')
  }
  // the retaining walls: white concrete, a zone-coloured band at the skirting; the cut's rim in soil at ground
  for (const p of PARTS) {
    if (p.kind !== 'box' || !/^(u-muro|i-pozo-\d|i-cubo|i-pozo-e)/.test(p.id)) continue
    const i = idx(p.id)
    s.paper.tag(i, 'white')
    const theatre = p.id.startsWith('i-pozo')
    const g = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]).translate(0, p.size[1] / 2, 0).rotateY(p.yaw ?? 0).translate(p.at[0], p.at[1], p.at[2])
    s.paper.use(theatre ? PAINT.panel : PAINT.wallWhite, TILE_YAW).geometry(g)
  }
  // the murals: a band of zone colour along every retaining wall, 1.3 m tall, 4 cm off its face (the real museum's
  // painted landscapes, u15)
  const ZC = [PAINT.pertenezco, PAINT.pequenos, PAINT.expreso, PAINT.comprendo, PAINT.yellow, PAINT.comunico, PAINT.soy]
  for (const [lvl, out, y] of [[1, OUT1, L1], [2, OUT2, L2], [3, OUT2, L3]] as const) {
    const poly = out.map(([u, v]) => U2(u, v))
    out.forEach((a, i) => {
      const b = out[(i + 1) % out.length]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 3) return
      const d: [number, number] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      let n: [number, number] = [-d[1], d[0]]
      const mid = U2((a[0] + b[0]) / 2 + n[0] * 0.1, (a[1] + b[1]) / 2 + n[1] * 0.1)
      if (!inside(poly, mid)) n = [-n[0], -n[1]]
      const o = 0.44
      const q = (t: number, yy: number) => U(a[0] + d[0] * t + n[0] * o, yy, a[1] + d[1] * t + n[1] * o)
      s.paper.tag(idx(`u-muro-${lvl}-${i + 1}`), 'white').use(ZC[(i + lvl * 2) % ZC.length]!, TILE_YAW).face([q(0.6, y + 0.15), q(len - 0.6, y + 0.15), q(len - 0.6, y + 1.45), q(0.6, y + 1.45)], [n[0] * A3[0] + n[1] * S3[0], 0, n[0] * A3[2] + n[1] * S3[2]])
    })
  }
  s.paper.tag(idx('u-techo'), 'concrete')
  for (const h of HOLES) rim(s.paper, PAINT.soil, h.map((q) => uvOf(q)), -ROOF_T, -0.01)
  // the columns: round, white, a lime collar at the top
  for (const p of PARTS) {
    if (p.kind !== 'beam' || !p.id.startsWith('u-col')) continue
    const [u, v] = uvOf([p.from[0], p.from[2]])
    s.paper.tag(idx(p.id), 'white')
    W.cyl(s.paper, PAINT.white, u, p.from[1], v, 0.3, p.to[1] - p.from[1], 12)
    W.cyl(s.paper, PAINT.lime, u, p.to[1] - 0.3, v, 0.32, 0.12, 12)
  }
  // the grand stair (white treads on yellow stringers), the ramp (a smooth white slab with lime edges), the atrium's stair,
  // the slide (a yellow chute, red sides), their handrails (white tubes)
  asIs(s.paper, 'm-escalera', PAINT.yellow)
  asIs(s.paper, 'u-escalera-atrio', PAINT.yellow)
  asIs(s.paper, 'i-escalera', PAINT.panel)
  for (const id of ['i-pasillo-escalera-n', 'i-pasillo-escalera-s']) asIs(s.paper, id, PAINT.carpet)
  const [rp, ri] = byId.get('u-rampa')!
  if (rp.kind === 'stair') {
    s.paper.tag(ri, 'steel')
    const hw = (RAMP.u1 - RAMP.u0) / 2
    const rc = (RAMP.u0 + RAMP.u1) / 2
    const q = (du: number, y: number, v: number) => U(rc + du, y, v)
    s.paper.use(PAINT.white, TILE_YAW).face([q(-hw, L2 + 0.02, RAMP.v1), q(hw, L2 + 0.02, RAMP.v1), q(hw, L1 + 0.02, RAMP.v0), q(-hw, L1 + 0.02, RAMP.v0)], [0, 1, 0])
    s.paper.use(PAINT.ceiling, TILE_YAW).face([q(-hw, L2 - 0.35, RAMP.v1), q(hw, L2 - 0.35, RAMP.v1), q(hw, L1 - 0.35, RAMP.v0), q(-hw, L1 - 0.35, RAMP.v0)], [0, -1, 0])
    for (const k of [-1, 1]) s.paper.use(PAINT.lime, TILE_YAW).face([q(k * hw, L2 - 0.35, RAMP.v1), q(k * hw, L2 + 0.02, RAMP.v1), q(k * hw, L1 + 0.02, RAMP.v0), q(k * hw, L1 - 0.35, RAMP.v0)])
  }
  for (const p of PARTS) {
    if (p.kind !== 'pipe' || !/baranda/.test(p.id)) continue
    s.paper.tag(idx(p.id), 'white').use(PAINT.rail, TILE_YAW)
    for (let k = 1; k < p.points.length; k++) s.paper.bar(p.points[k - 1]!, p.points[k]!, 0.07, 0.07)
    // glass under the sloping rail
    const [a, b, c2, d] = p.points as [V3, V3, V3, V3]
    s.clear.tag(idx(p.id), 'glass').use(PAINT.balustrade, TILE_YAW).face([[a[0], a[1] + 0.08, a[2]], [d[0], d[1] + 0.08, d[2]], [c2[0], c2[1] - 0.06, c2[2]], [b[0], b[1] - 0.06, b[2]]])
  }
  // the slide
  const [sl, si] = byId.get('u-tobogan')!
  if (sl.kind === 'stair') {
    s.paper.tag(si, 'accent')
    const [fu, fv] = uvOf([sl.from[0], sl.from[2]])
    const [tu, tv] = uvOf([sl.to[0], sl.to[2]])
    const hw = sl.width / 2
    const q = (du: number, y: number, v: number, u0: number) => U(u0 + du, y, v)
    s.paper.use(PAINT.chute, TILE_YAW).face([q(-hw, sl.from[1] + 0.03, fv, fu), q(hw, sl.from[1] + 0.03, fv, fu), q(hw, sl.to[1] + 0.03, tv, tu), q(-hw, sl.to[1] + 0.03, tv, tu)], [0, 1, 0])
    s.paper.use(PAINT.pequenos, TILE_YAW).face([q(-hw, sl.from[1] - 0.3, fv, fu), q(hw, sl.from[1] - 0.3, fv, fu), q(hw, sl.to[1] - 0.3, tv, tu), q(-hw, sl.to[1] - 0.3, tv, tu)], [0, -1, 0])
    for (const k of [-1, 1]) {
      W.bar(s.paper, PAINT.red, fu + k * hw, sl.from[1] + 0.2, fv, tu + k * hw, sl.to[1] + 0.2, tv, 0.08, 0.4)
      s.paper.use(PAINT.pequenos, TILE_YAW).face([q(k * hw, sl.from[1] - 0.3, fv, fu), q(k * hw, sl.from[1] + 0.03, fv, fu), q(k * hw, sl.to[1] + 0.03, tv, tu), q(k * hw, sl.to[1] - 0.3, tv, tu)])
    }
  }
  // the kerbs under the stair and the ramp: low white blocks
  for (const id of ['u-escalera-bordo', 'u-rampa-bordo-1', 'u-rampa-bordo-2']) block(s.paper, id, PAINT.lime, PAINT.white)
}

// ── the theatre ─────────────────────────────────────────────────────────────────────────────────────────────────

function theatre(c: Ctx) {
  const { s, x } = c
  const T = THEATRE
  // the floors: navy carpet on the cross-aisle, the rows and the front; the risers carpeted darker, step lights
  for (const id of ['i-pasillo', 'i-pozo-piso']) {
    const [p, i] = byId.get(id)!
    if (p.kind !== 'deck') continue
    s.floor.tag(i, 'concrete')
    flatPoly(s.floor, PAINT.carpet, p.outline.map((q) => uvOf(q)), [], p.y)
  }
  for (let k = 0; k < T.rows; k++) {
    const r = rowBand(k)
    const prev = k === 0 ? T.aisle : rowBand(k - 1).y
    s.floor.tag(idx(`i-fila-${k + 1}`), 'concrete')
    W.flat(s.floor, PAINT.carpet, r.a0, r.a1, -T.tier, T.tier, r.y)
    s.paper.tag(idx(`i-fila-${k + 1}`), 'concrete')
    // the riser in front of the row (down to the next, or the floor), facing the screen (−u); the first's up to the aisle
    const next = k + 1 < T.rows ? rowBand(k + 1).y : T.floor
    s.paper.use(PAINT.panel, TILE_YAW).face([U(r.a0, next, -T.tier), U(r.a0, next, T.tier), U(r.a0, r.y, T.tier), U(r.a0, r.y, -T.tier)])
    if (k === 0) s.paper.face([U(r.a1, r.y, -T.tier), U(r.a1, r.y, T.tier), U(r.a1, prev, T.tier), U(r.a1, prev, -T.tier)])
    for (const sv of [-T.tier + 0.1, T.tier - 0.1]) W.box(s.paper, PAINT.stepLight, r.a0 - 0.03, r.a0, r.y - 0.2, r.y - 0.12, sv - 0.08, sv + 0.08)
    // the seats: blue, 24 a row, facing the screen; an audience in most
    const sa = r.a1 - 0.3
    W.box(s.paper, PAINT.seatBack, r.a1 - 0.55, r.a1 - 0.05, r.y, r.y + 0.12, -T.seatHalf, T.seatHalf)
    for (let j = 0; j < 24; j++) {
      const sv = -T.seatHalf + 0.275 + j * 0.55
      W.box(s.paper, PAINT.seat, sa - 0.22, sa + 0.25, r.y + 0.12, r.y + 0.45, sv - 0.24, sv + 0.24)
      W.box(s.paper, PAINT.seatBack, sa + 0.12, sa + 0.25, r.y + 0.45, r.y + 1.05, sv - 0.24, sv + 0.24)
      if ((j * 7 + k * 3) % 10 < 7) x.people.push({ at: U(sa - 0.02, r.y + 0.45, sv), yaw: faceTo(-1, 0), seed: seed++, pose: 'sit', wave: (j + k) % 13 === 0 })
    }
    for (const sv of [-T.seatHalf - 0.05, T.seatHalf + 0.05]) W.box(s.paper, PAINT.lime, sa - 0.15, sa + 0.25, r.y, r.y + 0.75, sv - 0.05, sv + 0.05)
  }
  // the screen on the west wall (the pit's inner face at u −20.6), its black frame, the speakers high either side
  const a = T.u0 + 0.4
  const [s0, s1, y0, y1] = [-6.7, 6.7, T.floor + 0.2, -0.95]
  W.box(s.paper.tag(idx('i-pozo-1'), 'steel'), PAINT.frame, a, a + 0.08, y0 - 0.12, y1 + 0.12, s0 - 0.12, s1 + 0.12)
  for (const sv of [s0 - 0.75, s1 + 0.75]) W.box(s.paper, PAINT.black, a, a + 0.5, -6.0, -3.0, sv - 0.4, sv + 0.4)
  const pos: number[] = []
  const uv: number[] = []
  const P4 = [U(a + 0.12, y0, s1), U(a + 0.12, y0, s0), U(a + 0.12, y1, s0), U(a + 0.12, y1, s1)]
  const UV4 = [[0, 0], [1, 0], [1, 1], [0, 1]]
  for (const k of [0, 1, 2, 0, 2, 3]) {
    pos.push(...P4[k]!)
    uv.push(...UV4[k]!)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  x.meshes.push({ geometry: g, material: screenMaterial() })
  // the projector's ports high in the back wall, its beam to the screen
  const lens = U(T.u1 - 0.45, -1.4, 0)
  W.box(s.paper.tag(idx('i-pozo-e-n'), 'steel'), PAINT.black, T.u1 - 0.46, T.u1 - 0.4, -1.8, -1.0, -3.4, -2.6)
  const beam: number[] = []
  for (let k = 0; k < 4; k++) beam.push(...lens, ...P4[k]!, ...P4[(k + 1) % 4]!)
  const bg = new THREE.BufferGeometry()
  bg.setAttribute('position', new THREE.Float32BufferAttribute(beam, 3))
  bg.computeVertexNormals()
  x.meshes.push({ geometry: bg, material: new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }) })
  // the theatre's wall lights: lime strips along the long walls
  for (const k of [-1, 1]) W.box(s.paper, PAINT.lime, T.u0 + 0.4, T.u1 - 0.4, -2.2, -2.1, k * (T.v - 0.46) - 0.03, k * (T.v - 0.46) + 0.03)
  // a family finding their seats, the usher with a torch at the front
  x.people.push(who(2.0, 7.7, rowBand(1).y + 0.2, [-1, 0]), who(1.4, 7.6, rowBand(2).y + 0.2, [-1, 0], 'kid'), who(-15.5, -7.6, T.floor, [1, 0]))
}

/** the Megapantalla's picture (./prints.ts), glowing */
function screenMaterial() {
  const tex = screenTexture()
  return new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
}

// ── the build ──────────────────────────────────────────────────────────────────────────────────────────────────

export function build(): InteriorBuilt {
  seed = 1
  const s: Sheets = { paper: new Sheet(), floor: new Sheet(), mirror: new Sheet(), clear: new Sheet(), roof: new Sheet(), roofGlass: new Sheet(), ground: new Sheet() }
  const x: Extras = { people: [], groundPeople: [], prints: [], groundPrints: [], spins: [], meshes: [] }
  const c: Ctx = { s, x }
  naves(c)
  ground(c)
  roof(c)
  structure(c)
  theatre(c)
  props(c)

  const meshes: Mesh[] = []
  let triangles = 0
  const add = (m: Mesh) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  const paper = mosaicMaterial()
  const GROUND = FLOOR
  const sheets: [Sheet, THREE.Material, number?][] = [
    [s.paper, paper],
    [s.floor, mosaicMaterial()],
    [s.mirror, mosaicMaterial({ mirror: true })],
    [s.clear, mosaicMaterial({ glass: true })],
    [s.roof, mosaicMaterial(), 0],
    [s.roofGlass, mosaicMaterial({ glass: true }), 0],
    [s.ground, paper, GROUND],
  ]
  for (const [sh, material, ceiling] of sheets) if (sh.triangles) add({ geometry: sh.build(), material, ...(ceiling !== undefined ? { ceiling } : {}) })
  const people = peopleMaterial()
  add({ geometry: peopleGeometry(x.people), material: people })
  add({ geometry: peopleGeometry(x.groundPeople), material: people, ceiling: GROUND })
  for (const sp of x.spins) {
    add({ geometry: sp.sheet.build(), material: paper, spin: sp.spin, ...(sp.ceiling !== undefined ? { ceiling: sp.ceiling } : {}) })
    if (sp.riders?.length) add({ geometry: peopleGeometry(sp.riders), material: people, spin: sp.spin })
  }
  for (const m of x.meshes) add(m)
  add(printAtlas(x.prints))
  add({ ...printAtlas(x.groundPrints), ceiling: GROUND })
  return { meshes, triangles: Math.round(triangles) }
}

export { L1, L2, L3, U, U2, ZONE }
