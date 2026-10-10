// PROTOTYPE — Horno 3's interior, built (../../interior/types.ts InteriorBuilt), in Horno 3 L's house style: the kit's
// tile-mosaic paper laid through Sheets (../../kit/sheet, ../../kit/mosaic), its papers in ./paint. The parts (./blueprint)
// are drawn kind by kind; the ceilings are meshes of their own (hidden from above: the doll's house); then what isn't a
// collider: the props and dressing (counters' tops, the shop's goods, the track, the crane's hook, café tables, the
// show's machines), the molten steel and the glows (one unlit mesh), the printed signs and screens (./prints, one atlas),
// the paper cut-out crowd (../../interior/people), and what moves (the spin contract): the sparks at the taphole and
// the spout, Reacción en Cadena's gears, Planeta Tierra's globe.
import * as THREE from 'three'
import { hallWalls } from '../../kit/geometry'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import type { Spin } from '../../types'
import { CEIL, COLADA_Y, DECK, FLOOR, GALLERY, GALLERY_H, H, HALL, HALL_YAW, Hxz, LOBBY, MAQUETA, OCT, PARTS, PASSAGE, SPIRAL, TORPEDO_Z, TRACK_X, VEST, checkInterior } from './blueprint'
import { BRIGHT, PAINT } from './paint'
import { BACKED, type Placed, boardMaterial, panel, photos, printsGeometry, screenMaterial, showScreen, timeline } from './prints'

type Mesh = InteriorBuilt['meshes'][number]
const C = Math.cos(HALL_YAW)
const S = Math.sin(HALL_YAW)
const TAU = Math.PI * 2
/** yaws (0 faces +z) for facing along the hall frame's axes */
export const FACE = { hx: Math.atan2(C, -S), hmx: Math.atan2(-C, S), hz: HALL_YAW, hmz: HALL_YAW + Math.PI } as const
/** a hall-frame direction → world */
const Hd = (x: number, y: number, z: number): V3 => [x * C + z * S, y, -x * S + z * C]

// ── the sheets ────────────────────────────────────────────────────────────────────────────────────────────────────

interface Sheets {
  paper: Sheet
  glass: Sheet
  ceil: Record<keyof typeof CEIL | 'trusses', Sheet>
}

const PAINT_HINT: Record<string, Paint> = {
  counter: PAINT.counter, black: PAINT.black, wood: PAINT.wood, shelf: PAINT.shelf, lockers: PAINT.lockers, plinth: PAINT.plinth,
  cage: PAINT.cage, ore: PAINT.ore, panel: PAINT.panel, kiosk: PAINT.kiosk, bench: PAINT.bench, lego: PAINT.lego, coil: PAINT.coil,
  yellow: PAINT.yellow, column: PAINT.column, bleacher: PAINT.bleacher, clock: PAINT.clock, hearth: PAINT.hearth, torpedo: PAINT.torpedo,
  torpedoMouth: PAINT.torpedoMouth, bogie: PAINT.bogie, ladle: PAINT.ladle, machine: PAINT.machine, refractory: PAINT.refractory,
  crane: PAINT.crane, craneCab: PAINT.craneCab, loco: PAINT.loco, locoCab: PAINT.locoCab, castFloor: PAINT.castFloor,
}

const FLOOR_PAINT: Record<string, Paint> = {
  'acceso-floor': PAINT.lobbyFloor, 'acero-floor': PAINT.galleryFloor, 'acero-passage-floor': PAINT.passageFloor,
  'acero-vestibule-floor': PAINT.passageFloor, 'historia-floor': PAINT.hallFloor,
}

/** the tile grid squared to the hall for its parts, to the world for the lobby's and the gallery's */
const yawOf = (p: Part) => (p.group === 'historia' || p.group === 'colada' ? HALL_YAW : 0)

function paintOf(p: Part): Paint {
  if (p.kind === 'deck' && FLOOR_PAINT[p.id]) return FLOOR_PAINT[p.id]!
  if (p.paint && PAINT_HINT[p.paint]) return PAINT_HINT[p.paint]!
  if (p.role === 'glass') return PAINT.glass
  if (p.role === 'accent') return PAINT.orange
  if (p.role === 'concrete') return PAINT.plinth
  if (p.role === 'white') return PAINT.bench
  return PAINT.steel
}

/** a wall's courses, up from the floor: [top, paper, glass] */
function courses(p: Extract<Part, { kind: 'wall' }>): [number, Paint, boolean][] {
  switch (p.paint) {
    case 'front':
      return [[0.35, PAINT.black, false], [3.2, PAINT.glass, true], [Infinity, PAINT.lobbyWall, false]]
    case 'gallery':
      return [[0.45, PAINT.galleryBand, false], [Infinity, PAINT.gallery, false]]
    case 'hall':
      return [[1.4, PAINT.hallLow, false], [Infinity, PAINT.hall, false]]
    case 'octagon':
      return [[1.2, PAINT.hallLow, false], [Infinity, PAINT.octagon, false]]
    case 'photos':
      return [[Infinity, PAINT.photos, false]]
    case 'map':
      return [[Infinity, PAINT.black, false]]
    default:
      return [[0.35, PAINT.black, false], [Infinity, PAINT.lobbyWall, false]]
  }
}

function wall(s: Sheets, p: Extract<Part, { kind: 'wall' }>) {
  const [fx, fz] = p.from
  const [tx, tz] = p.to
  const L = Math.hypot(tx - fx, tz - fz)
  if (L < 1e-3) return
  const side: V3 = [-(tz - fz) / L, 0, (tx - fx) / L]
  const yaw = Math.atan2(tx - fx, tz - fz) - Math.PI / 2
  let y = 0
  for (const [top, paint, glass] of courses(p)) {
    const y1 = Math.min(top, p.height)
    if (y1 <= y) continue
    const m = (y + y1) / 2
    ;(glass ? s.glass : s.paper).use(paint, yaw).bar([fx, m, fz], [tx, m, tz], p.thick, y1 - y, side)
    y = y1
  }
}

/** a lathe from the kit's massing, in one paper; hoops at its bands */
function vessel(s: Sheets, p: Extract<Part, { kind: 'vessel' }>) {
  for (const piece of piecesOf(p)) s.paper.use(paintOf(p)).geometry(piece.geometry)
  if (!p.bands || p.axis) return
  const n = p.sides ?? 16
  const yaw = p.yaw ?? 0
  const rAt = (y: number) => {
    for (let i = 1; i < p.profile.length; i++) {
      const [r0, y0] = p.profile[i - 1]!
      const [r1, y1] = p.profile[i]!
      if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
    }
    return p.profile[0]![0]
  }
  s.paper.use(p.id === 'crisol' ? PAINT.hearthBand : PAINT.torpedoMouth)
  for (const b of p.bands) {
    const r = rAt(b) + 0.12
    const at = (k: number, y: number): V3 => {
      const a = (k / n) * TAU + yaw
      return [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]
    }
    for (let k = 0; k < n; k++) {
      const am = ((k + 0.5) / n) * TAU + yaw
      s.paper.face([at(k, b - 0.22), at(k + 1, b - 0.22), at(k + 1, b + 0.22), at(k, b + 0.22)], [Math.sin(am), 0, Math.cos(am)])
    }
  }
}

/** the café: a glazed room on the cast floor, a dark sill, glass above, its roof a ceiling */
function cafe(s: Sheets, p: Extract<Part, { kind: 'hall' }>) {
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const base = p.base ?? 0
  const h = p.width / 2
  const L = p.length / 2
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, base + y, p.at[1] - x * sn + z * c]
  for (const wl of hallWalls(p)) {
    const k = wl.side[0] === '+' ? 1 : -1
    const onX = wl.side[1] === 'x'
    const P = (u: number, y: number) => (onX ? W(k * h, y, u) : W(u, y, k * L))
    const along = onX ? Hd(0, 0, 1) : Hd(1, 0, 0)
    const sill = 1.0
    for (const [y0, y1, glass] of [[wl.y0, Math.min(sill, wl.y1), false], [Math.max(sill, wl.y0), wl.y1, true]] as const) {
      if (y1 <= y0 + 1e-3) continue
      const m = (y0 + y1) / 2
      ;(glass ? s.glass.use(PAINT.glass, p.yaw) : s.paper.use(PAINT.black, p.yaw)).bar(P(wl.u0, m), P(wl.u1, m), 0.12, y1 - y0, onX ? Hd(1, 0, 0) : Hd(0, 0, 1))
      void along
    }
    // the mullions every 1.6 m
    for (let u = wl.u0; u <= wl.u1 + 1e-3; u += Math.max(0.8, (wl.u1 - wl.u0) / Math.max(1, Math.round((wl.u1 - wl.u0) / 1.6)))) {
      s.paper.use(PAINT.black, p.yaw).bar(P(u, Math.max(wl.y0, 1)), P(u, wl.y1), 0.1, 0.18, along)
    }
  }
  // the roof, a dark slab under its eaves (a ceiling)
  const e = p.eaves
  const roof = s.ceil.cafe.use(PAINT.ceilDark, p.yaw)
  roof.face([W(-h - 0.1, e, -L - 0.1), W(h + 0.1, e, -L - 0.1), W(h + 0.1, e, L + 0.1), W(-h - 0.1, e, L + 0.1)], [0, -1, 0])
  roof.face([W(-h - 0.1, e + 0.18, -L - 0.1), W(h + 0.1, e + 0.18, -L - 0.1), W(h + 0.1, e + 0.18, L + 0.1), W(-h - 0.1, e + 0.18, L + 0.1)], [0, 1, 0])
  roof.use(PAINT.lightStrip, p.yaw).face([W(-0.5, e - 0.04, -L + 1), W(0.5, e - 0.04, -L + 1), W(0.5, e - 0.04, L - 1), W(-0.5, e - 0.04, L - 1)], [0, -1, 0])
}

function stylePart(s: Sheets, p: Part, i: number) {
  for (const sh of [s.paper, s.glass, ...Object.values(s.ceil)]) sh.tag(i, p.role)
  const yaw = yawOf(p)
  switch (p.kind) {
    case 'wall':
      return wall(s, p)
    case 'vessel':
      return vessel(s, p)
    case 'hall':
      return cafe(s, p)
    case 'deck': {
      const [slab, rails] = piecesOf(p)
      s.paper.use(paintOf(p), yaw).geometry(slab!.geometry)
      if (rails) s.paper.use(p.paint === 'yellow' ? PAINT.yellow : PAINT.rail, yaw).geometry(rails.geometry)
      return
    }
    case 'stair': {
      const [flight, rails] = piecesOf(p)
      s.paper.use(p.paint === 'yellow' ? PAINT.yellow : PAINT.column, yaw).geometry(flight!.geometry)
      if (rails) s.paper.use(p.paint === 'yellow' ? PAINT.column : PAINT.rail, yaw).geometry(rails.geometry)
      return
    }
    case 'box': {
      const sheet = p.role === 'glass' ? s.glass : s.paper
      for (const piece of piecesOf(p)) sheet.use(paintOf(p), p.yaw ?? 0).geometry(piece.geometry)
      return
    }
    default:
      for (const piece of piecesOf(p)) s.paper.use(paintOf(p), yaw).geometry(piece.geometry)
  }
}

// ── small helpers for the dressing ────────────────────────────────────────────────────────────────────────────────

/** a block (centre of its foot, size across / up / along, yaw) */
function block(sh: Sheet, paint: Paint, at: V3, size: V3, yaw = 0) {
  const g = new THREE.BoxGeometry(...size).translate(0, size[1] / 2, 0).rotateY(yaw).translate(...at)
  sh.use(paint, yaw).geometry(g)
}
/** a block in the hall frame */
const hblock = (sh: Sheet, paint: Paint, x: number, y: number, z: number, size: V3) => block(sh, paint, H(x, y, z), size, HALL_YAW)
/** an upright cylinder */
function drum(sh: Sheet, paint: Paint, at: V3, r: number, h: number, n = 10) {
  sh.use(paint).geometry(new THREE.CylinderGeometry(r, r, h, n).translate(at[0], at[1] + h / 2, at[2]))
}

// ── the ceilings (hidden from above) ──────────────────────────────────────────────────────────────────────────────

/** a flat slab's underside (and its top, a hand above), over a convex outline */
function slab(sh: Sheet, paint: Paint, outline: V2[], y: number, yaw = 0, thick = 0.18) {
  sh.use(paint, yaw)
  sh.face(outline.map(([x, z]) => [x, y, z] as V3), [0, -1, 0])
  sh.face(outline.map(([x, z]) => [x, y + thick, z] as V3), [0, 1, 0])
}

function ceilings(s: Sheets) {
  // the lobby: a dark ceiling, three long light strips
  const { x0, x1, z0, z1 } = LOBBY
  slab(s.ceil.acceso, PAINT.ceilDark, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], CEIL.acceso)
  for (const z of [23.5, 28, 32.5]) {
    const y = CEIL.acceso - 0.05
    s.ceil.acceso.use(PAINT.lightStrip).face([[x0 + 2, y, z - 0.3], [x1 - 2, y, z - 0.3], [x1 - 2, y, z + 0.3], [x0 + 2, y, z + 0.3]], [0, -1, 0])
  }
  // the Galería del Acero: the folded-plate ceiling (Grimshaw's tessellated steel roof), ridges and valleys round the
  // centre, its edge at the walls' tops; the passage and the vestibule flat at its height
  const [cx, cz] = GALLERY.c
  const n = GALLERY.sides
  const rings: [number, number, number][] = [[0, CEIL.acero - 0.1, CEIL.acero - 0.1], [4.6, CEIL.acero - 0.15, CEIL.acero], [9.6, CEIL.acero, CEIL.acero - 0.15], [GALLERY.r + 0.1, CEIL.acero, CEIL.acero]]
  const pt = (ri: number, k: number): V3 => {
    const [r, ya, yb] = rings[ri]!
    const a = (k / n) * TAU
    return [cx + r * Math.cos(a), k % 2 ? yb : ya, cz + r * Math.sin(a)]
  }
  const sh = s.ceil.acero
  for (let ri = 0; ri < rings.length - 1; ri++)
    for (let k = 0; k < n; k++) {
      sh.use(k % 2 ? PAINT.ceilPlate : PAINT.ceilLight)
      if (ri === 0) sh.face([pt(0, 0), pt(1, k), pt(1, k + 1)], [0, -1, 0])
      else {
        sh.face([pt(ri, k), pt(ri + 1, k), pt(ri + 1, k + 1)], [0, -1, 0])
        sh.face([pt(ri, k), pt(ri + 1, k + 1), pt(ri, k + 1)], [0, -1, 0])
      }
    }
  const zs = GALLERY.c[1] + Math.sqrt(GALLERY.r ** 2 - (PASSAGE.x0 - GALLERY.c[0]) ** 2)
  slab(sh, PAINT.ceilLight, [[PASSAGE.x0, LOBBY.z0], [PASSAGE.x1, LOBBY.z0], [PASSAGE.x1, zs - 1], [PASSAGE.x0, zs - 1]], CEIL.acero)
  const gx = GALLERY_H.x + GALLERY.r - 1
  slab(sh, PAINT.ceilLight, [Hxz(gx, VEST.z - VEST.half - 0.1), Hxz(-HALL.x, VEST.z - VEST.half - 0.1), Hxz(-HALL.x, VEST.z + VEST.half + 0.1), Hxz(gx, VEST.z + VEST.half + 0.1)], CEIL.acero, HALL_YAW)
  // the hall: its ceiling under the eaves, the roof trusses across it, light strips; the bulkhead over the octagon
  const hs = s.ceil.hall
  slab(hs, PAINT.ceilHall, [Hxz(-HALL.x, HALL.n), Hxz(HALL.x, HALL.n), Hxz(HALL.x, HALL.s), Hxz(-HALL.x, HALL.s)], CEIL.hall, HALL_YAW)
  hs.use(PAINT.ceilHall, HALL_YAW).face([H(-HALL.x, CEIL.octagon, HALL.s - 0.12), H(HALL.x, CEIL.octagon, HALL.s - 0.12), H(HALL.x, CEIL.hall, HALL.s - 0.12), H(-HALL.x, CEIL.hall, HALL.s - 0.12)], Hd(0, 0, -1))
  const ts = s.ceil.trusses
  for (let z = HALL.n + 7; z < HALL.s - 2; z += 7.2) {
    ts.use(PAINT.column, HALL_YAW).bar(H(-HALL.x + 0.1, CEIL.hall - 0.2, z), H(HALL.x - 0.1, CEIL.hall - 0.2, z), 0.35, 0.4, Hd(0, 0, 1))
    ts.bar(H(-HALL.x + 0.1, CEIL.hall - 1.6, z), H(HALL.x - 0.1, CEIL.hall - 1.6, z), 0.3, 0.3, Hd(0, 0, 1))
    for (let x = -HALL.x + 1; x < HALL.x - 0.5; x += 2.4) ts.bar(H(x, CEIL.hall - 1.6, z), H(x + 1.2, CEIL.hall - 0.2, z), 0.12, 0.12, Hd(0, 0, 1))
  }
  for (const x of [-6, 0, 6]) ts.use(PAINT.lightStrip, HALL_YAW).face([H(x - 0.3, CEIL.hall - 0.05, HALL.n + 2), H(x + 0.3, CEIL.hall - 0.05, HALL.n + 2), H(x + 0.3, CEIL.hall - 0.05, HALL.s - 2), H(x - 0.3, CEIL.hall - 0.05, HALL.s - 2)], [0, -1, 0])
  // the octagon's ceiling: a ring from its walls to the hearth
  const a = OCT + 0.1
  const v = a * Math.tan(Math.PI / 8)
  const shape = new THREE.Shape(([[-v, -a], [v, -a], [a, -v], [a, v], [v, a], [-v, a], [-a, v], [-a, -v]] as [number, number][]).map(([x, z]) => new THREE.Vector2(x, -z)))
  shape.holes.push(new THREE.Path().absarc(0, 0, 7.3, 0, TAU, true))
  for (const [y, up] of [[CEIL.octagon, -1], [CEIL.octagon + 0.18, 1]] as const) {
    const g = new THREE.ShapeGeometry(shape, 10).rotateX(-Math.PI / 2)
    const f = H(0, 0, 0)
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(HALL_YAW)).translate(f[0], y, f[2])
    s.ceil.octagon.use(PAINT.ceilHall, HALL_YAW).geometry(g, () => [0, up, 0])
  }
}

// ── the dressing: what isn't a collider ───────────────────────────────────────────────────────────────────────────

function dressing(s: Sheets) {
  const p = s.paper
  const g = s.glass
  const yA = FLOOR.acceso
  // the lobby: counter tops, the taquilla's stanchions and rope, the clerks' screens, the sculpture (a steel star),
  // the shop's goods on its shelves and tables
  block(p, PAINT.counterTop, [-44, yA + 1.1, 30.2], [5.6, 0.06, 1.05])
  block(p, PAINT.counterTop, [-28, yA + 1.05, 28], [2.8, 0.06, 1.35])
  block(p, PAINT.counterTop, [-23.5, yA + 1.05, 33.2], [3.6, 0.06, 1.05])
  for (const x of [-46, -43]) block(p, PAINT.black, [x, yA + 1.16, 30.0], [0.6, 0.4, 0.06])
  for (const [x, z] of [[-46.5, 31.2], [-46.5, 35.4], [-41.5, 31.2], [-41.5, 35.4]] as const) drum(p, PAINT.steel, [x, yA, z], 0.05, 1.0, 6)
  for (const x of [-46.5, -41.5]) p.use(PAINT.red).bar([x, yA + 0.9, 31.2], [x, yA + 0.9, 35.4], 0.05, 0.05)
  {
    // the star: five arms cut from a steel plate, standing on its plinth
    const sh = new THREE.Shape()
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + Math.PI / 2
      const r = k % 2 ? 0.55 : 1.4
      if (k === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    const star = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.125).rotateY(0.5).translate(-34, yA + 0.7 + 1.13, 26.5)
    p.use(PAINT.coil).geometry(star)
    block(p, PAINT.black, [-34, yA + 0.7, 26.5], [0.5, 0.35, 0.3], 0.5)
  }
  for (let k = 0; k < 4; k++)
    for (let row = 0; row < 3; row++)
      for (let j = 0; j < 4; j++) block(p, [PAINT.orange, PAINT.teal, PAINT.red, PAINT.lego][(k + row + j) % 4]!, [-20.25, yA + 0.5 + row * 0.6, 22 + k * 3.3 - 1.1 + j * 0.72], [0.35, 0.32, 0.5])
  for (const z of [27.5, 23.6])
    for (let j = 0; j < 5; j++) block(p, [PAINT.lego, PAINT.red, PAINT.teal, PAINT.coil, PAINT.orange][j]!, [-25.4 + j * 0.45, yA + 0.85, z + (j % 2 ? 0.25 : -0.25)], [0.3, 0.12 + (j % 3) * 0.08, 0.3])
  // the lobby's hanging banners (H's fiesta colours), from the ceiling
  for (let k = 0; k < 5; k++) {
    const x = -52 + k * 2.2
    p.use({ tile: [0.5, 0.4], color: BRIGHT[k]!, spread: 0.04, gap: 0.9 }).face([[x, CEIL.acceso - 0.4, 34.8], [x + 1.2, CEIL.acceso - 0.4, 34.8], [x + 1.2, CEIL.acceso - 3.6, 34.8], [x + 0.6, CEIL.acceso - 3.2, 34.8], [x, CEIL.acceso - 3.6, 34.8]])
    p.use(PAINT.black).bar([x - 0.1, CEIL.acceso - 0.4, 34.8], [x + 1.3, CEIL.acceso - 0.4, 34.8], 0.06, 0.06)
    p.bar([x + 0.6, CEIL.acceso - 0.4, 34.8], [x + 0.6, CEIL.acceso, 34.8], 0.03, 0.03, [1, 0, 0])
  }
  // the Galería del Acero: the open-pit mine's terraces and its dump truck, the cage's bars, the gear wall's pulleys,
  // the globe's stand, lab flasks, LEGO bricks, stools
  const [cx, cz] = GALLERY.c
  const yG = FLOOR.acero
  {
    const yaw = 0.5
    const at: V3 = [cx - 6.5, yG + 0.85, cz + 7.5]
    for (let k = 0; k < 3; k++) block(p, k % 2 ? PAINT.ore : PAINT.oreTerrace, [at[0], at[1] + k * 0.12, at[2]], [4.8 - k * 1.3, 0.12, 3.2 - k * 0.9], yaw)
    block(p, PAINT.lego, [at[0] + 1.4, at[1], at[2] - 0.6], [0.7, 0.35, 0.45], yaw)
    block(p, PAINT.red, [at[0] - 1.2, at[1] + 0.12, at[2] + 0.5], [0.5, 0.3, 0.35], yaw)
  }
  for (let k = 0; k < 6; k++) block(p, PAINT.yellow, [cx - 8.66, yG + 0.3, cz - 3.4 + k * 0.56], [0.06, 1.8, 0.06])
  block(p, PAINT.black, [cx - 8.66, yG + 2.1, cz - 2], [0.08, 0.1, 3.2])
  for (const [dx, r] of [[2.6, 0.35], [3.2, 0.25]] as const) {
    const c: V3 = [cx + 1 + dx, yG + 1.9, cz - 13.2 + 0.32]
    p.use(PAINT.white).geometry(new THREE.CylinderGeometry(r, r, 0.08, 14).rotateX(Math.PI / 2).translate(...c))
  }
  p.use(PAINT.red).bar([cx + 1 - 3.2, yG + 0.5, cz - 13.2 + 0.4], [cx + 1 - 1.9, yG + 1.0, cz - 13.2 + 0.4], 0.08, 0.08)
  drum(p, PAINT.black, [cx, yG + 0.85, cz], 0.08, 0.25, 8)
  for (let k = 0; k < 5; k++) drum(g, PAINT.glass, [cx + 6.3 + (k % 2) * 0.35, yG + 0.95, cz - 10.8 + k * 0.6], 0.09, 0.22, 7)
  for (let k = 0; k < 8; k++) block(p, [PAINT.red, PAINT.teal, PAINT.lego, PAINT.orange][k % 4]!, [cx - 6.6 + (k % 4) * 0.4, yG + 0.75, cz - 8.8 + Math.floor(k / 4) * 0.5], [0.3, 0.12, 0.2], 0.4)
  for (const [dx, dz] of [[-4.2, -7.4], [-7.6, -10], [-4.6, -10.2], [8, -7.4], [7.6, -11.6]] as const) drum(p, PAINT.orange, [cx + dx, yG, cz + dz], 0.22, 0.6, 8)
  // the hall: the track (two rails on sleepers, under the locomotive and the torpedo), yellow safety lines along it,
  // the crane's hook over the ladle, the plant's model on its table, the vitrines' helmets and tools
  const yH = FLOOR.historia
  for (let z = HALL.n + 1; z < HALL.s - 1.2; z += 0.9) hblock(p, PAINT.wood, TRACK_X, yH, z, [2.3, 0.07, 0.25])
  for (const dx of [-0.72, 0.72]) hblock(p, PAINT.steel, TRACK_X + dx, yH + 0.07, (HALL.n + HALL.s) / 2 - 0.2, [0.1, 0.1, HALL.s - HALL.n - 2.4])
  for (const dx of [-1.9, 1.9]) hblock(p, PAINT.safety, TRACK_X + dx, yH, (HALL.n + HALL.s) / 2 - 0.2, [0.14, 0.05, HALL.s - HALL.n - 2.4])
  {
    const top = H(-3, 13.65, -53)
    const hook = H(-3, 6.2, -53)
    for (const dx of [-0.35, 0.35]) p.use(PAINT.black).bar(H(-3 + dx, 13.65, -53), H(-3 + dx, 6.6, -53), 0.05, 0.05, Hd(1, 0, 0))
    block(p, PAINT.crane, [hook[0], hook[1], hook[2]], [1.0, 0.5, 0.5], HALL_YAW)
    void top
  }
  for (let i = 0; i < 9; i++) {
    const x = MAQUETA[0] - 2 + (i % 3) * 1.6
    const z = MAQUETA[1] - 1.5 + Math.floor(i / 3) * 1.3
    hblock(p, i === 4 ? PAINT.ladle : i % 2 ? PAINT.hall : PAINT.steel, x, yH + 0.9, z, [0.9, 0.3 + ((i * 7) % 5) * 0.18, 0.7])
  }
  hblock(p, PAINT.hearth, MAQUETA[0] + 1.3, yH + 0.9, MAQUETA[1] + 0.5, [0.5, 1.2, 0.5])
  more(s)
  for (const [k, z] of [-66, -62, -58].entries()) {
    hblock(p, [PAINT.lego, PAINT.white, PAINT.orange][k]!, -9.5, yH + 0.9, z - 0.4, [0.45, 0.28, 0.5])
    hblock(p, PAINT.steel, -9.5, yH + 0.9, z + 0.5, [0.2, 0.5, 0.2])
  }
  // under the cast floor: a punch-card rack by the time clock
  hblock(p, PAINT.wood, -HALL.x + 0.25, yH + 1.0, -29.6, [0.15, 0.9, 1.4])
  // the cast floor: the show's speakers and lamps on stands, the taphole's clay ring, café tables and stools
  const y = COLADA_Y
  for (const x of [-6.2, 6.2]) {
    hblock(p, PAINT.black, x, y, -13.6, [0.12, 2.4, 0.12])
    hblock(p, PAINT.black, x, y + 2.4, -13.6, [0.8, 1.0, 0.6])
  }
  for (const [x, z] of [[-9.6, -15.4], [-7.5, -15.4], [-7.5, -21.6]] as const) {
    drum(p, PAINT.black, H(x, y, z), 0.07, 0.75, 6)
    drum(p, PAINT.wood, H(x, y + 0.75, z), 0.42, 0.05, 10)
    for (const a of [0, Math.PI]) drum(p, PAINT.orange, H(x + Math.cos(a) * 0.7, y, z + Math.sin(a) * 0.7), 0.2, 0.45, 8)
  }
}

/** more dressing: the doorways' lintels, the lobby's planters, the furnace model in its case and the brochure rack, the
 *  gallery's floor ring, the rolling mill's rollers and the magnet crane, the hall's train wheels, rails and ingots */
function more(s: Sheets) {
  const p = s.paper
  const yA = FLOOR.acceso
  // lintels over the doorways that rise into taller rooms
  block(p, PAINT.lobbyWall, [LOBBY.door, 2.9, LOBBY.z1], [3.4, CEIL.acceso + 0.1 - 2.9, 0.2])
  block(p, PAINT.lobbyWall, [LOBBY.back, CEIL.acero + 0.06, LOBBY.z0], [3.6, CEIL.acceso + 0.04 - CEIL.acero, 0.2])
  hblock(p, PAINT.hall, -HALL.x, CEIL.acero + 0.06, VEST.z, [0.2, CEIL.hall + 0.04 - CEIL.acero, 2 * VEST.half + 0.2])
  // planters with paper shrubs
  for (const x of [-50, -38, -28]) {
    block(p, PAINT.ore, [x, yA + 0.6, 35.6], [2.4, 0.05, 0.8])
    for (const dx of [-0.8, 0, 0.8]) p.use({ ...PAINT.lego, color: '#5f9e45', alt: '#4f8a3a', share: 0.4 }).geometry(new THREE.IcosahedronGeometry(0.42 + Math.abs(dx) * 0.1, 0).scale(1, 1.3, 1).translate(x + dx, yA + 1.05, 35.6))
  }
  // the furnace's model in its glass case: the hearth, the frame, the skip bridge, three stoves
  const m: V3 = [-50.5, yA + 0.9, 22.6]
  drum(p, PAINT.hearth, m, 0.3, 1.4, 10)
  for (const [dx, dz] of [[-0.35, -0.3], [0.35, -0.3], [0.35, 0.3], [-0.35, 0.3]] as const) block(p, PAINT.machine, [m[0] + dx, m[1], m[2] + dz], [0.06, 1.7, 0.06])
  p.use(PAINT.machine).bar([m[0] - 0.1, m[1] + 1.6, m[2] + 0.1], [m[0] - 0.7, m[1] + 0.05, m[2] + 0.75], 0.12, 0.1)
  for (const k of [0, 1, 2]) drum(p, PAINT.steel, [m[0] + 0.5 + k * 0.0, m[1], m[2] - 0.55 + k * 0.4], 0.14, 0.9, 8)
  // the brochure rack by the info desk
  block(p, PAINT.black, [-30.2, yA, 28.2], [0.6, 1.4, 0.4])
  for (let k = 0; k < 3; k++) block(p, [PAINT.orange, PAINT.teal, PAINT.lego][k]!, [-30.2, yA + 0.5 + k * 0.32, 28.42], [0.5, 0.25, 0.05])
  // the gallery: a ring of coloured tiles on the floor round the globe
  const [cx, cz] = GALLERY.c
  const yG = FLOOR.acero
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * TAU
    block(p, { tile: [0.5, 0.5], color: BRIGHT[k % BRIGHT.length]!, spread: 0.03, gap: 0.9 }, [cx + Math.cos(a) * 4.2, yG, cz + Math.sin(a) * 4.2], [0.7, 0.05, 0.45], -a + Math.PI / 2)
  }
  // the rolling mill: two cheeks, three rollers, a strip of hot-coloured steel fed through
  const L: V3 = [cx - 11, yG + 0.95, cz + 3.5]
  for (const dz of [-1.1, 1.1]) block(p, PAINT.steel, [L[0], L[1], L[2] + dz], [1.2, 0.9, 0.18])
  for (const [dx, dy] of [[-0.35, 0.25], [0.35, 0.25], [0, 0.62]] as const) p.use(PAINT.coil).geometry(new THREE.CylinderGeometry(0.2, 0.2, 2.0, 12).rotateX(Math.PI / 2).translate(L[0] + dx, L[1] + dy, L[2]))
  block(p, PAINT.orange, [L[0], L[1] + 0.44, L[2]], [2.4, 0.04, 0.9])
  // the magnet crane: a post, its arm, the magnet over a pile of scrap
  const G: V3 = [cx + 3.5, yG + 0.8, cz - 6]
  block(p, PAINT.lego, [G[0] - 0.8, G[1], G[2]], [0.15, 1.5, 0.15], 0.2)
  p.use(PAINT.lego).bar([G[0] - 0.8, G[1] + 1.45, G[2]], [G[0] + 0.5, G[1] + 1.45, G[2] - 0.25], 0.12, 0.12)
  p.use(PAINT.black).bar([G[0] + 0.5, G[1] + 1.45, G[2] - 0.25], [G[0] + 0.5, G[1] + 0.55, G[2] - 0.25], 0.02, 0.02, [1, 0, 0])
  drum(p, PAINT.red, [G[0] + 0.5, G[1] + 0.4, G[2] - 0.25], 0.18, 0.15, 10)
  for (let k = 0; k < 6; k++) block(p, PAINT.coil, [G[0] + 0.2 + (k % 3) * 0.25, G[1], G[2] + (k < 3 ? -0.4 : 0.1)], [0.2, 0.1, 0.18], k)
  // the hall: Fundidora's train wheels on a length of track, rail sections fanned on their base, ingots stacked
  const yH = FLOOR.historia
  for (const dx of [-0.72, 0.72]) hblock(p, PAINT.steel, 3.6 + dx, yH + 0.3, -66.6, [0.1, 0.1, 4.2])
  for (const z of [-68, -65.2]) {
    const c = H(3.6, yH + 0.3 + 0.5, z)
    p.use(PAINT.steel).geometry(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8).rotateZ(Math.PI / 2).rotateY(HALL_YAW).translate(...c))
    for (const dx of [-0.72, 0.72]) {
      const w = H(3.6 + dx, yH + 0.3 + 0.5, z)
      p.use(PAINT.machine).geometry(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 16).rotateZ(Math.PI / 2).rotateY(HALL_YAW).translate(...w))
    }
  }
  for (let k = 0; k < 5; k++) {
    const x = -6 + k * 0.7
    hblock(p, PAINT.steel, x, yH + 0.5, -67.4, [0.14, 1.2 + (k % 3) * 0.3, 0.12])
    hblock(p, PAINT.steel, x, yH + 0.5 + 1.2 + (k % 3) * 0.3, -67.4, [0.32, 0.1, 0.14])
  }
  // round the hearth: two tuyere nozzles on their stand aimed at the hearth, refractory bricks, and the star piñata
  // hanging from an arm off the south wall
  for (const dz of [-0.5, 0.5]) {
    const c = H(-10.5, yH + 1.25, 2.6 + dz)
    p.use(PAINT.ladle).geometry(new THREE.CylinderGeometry(0.12, 0.25, 1.1, 10).rotateZ(-Math.PI / 2).rotateY(HALL_YAW).translate(...c))
  }
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 3; k++) hblock(p, row % 2 ? PAINT.refractory : PAINT.clock, 10.4 - 0.5 + k * 0.5, yH + 0.8 + row * 0.13, -2.4 + (row % 2 ? 0.25 : -0.25), [0.45, 0.12, 0.9])
  {
    const wall = OCT - 0.1
    const arm = H(0, 4.3, wall)
    const tip = H(0, 4.3, 10.3)
    p.use(PAINT.black).bar(arm, tip, 0.12, 0.12, Hd(1, 0, 0))
    hblock(p, PAINT.black, 0, 3.7, wall - 0.12, [0.3, 0.8, 0.12])
    const star = H(0, 2.95, 10.3)
    p.use(PAINT.white).bar(tip, [star[0], star[1] + 0.4, star[2]], 0.02, 0.02, [1, 0, 0])
    p.use({ tile: [0.25, 0.25], color: '#e2457e', alt: '#f2c230', share: 0.35, spread: 0.04, gap: 0.85 }).geometry(new THREE.IcosahedronGeometry(0.42, 1).translate(...star))
    const dirs: V3[] = [[0, 1, 0], [0, -1, 0], [1, 0.2, 0], [-1, 0.2, 0], [0.5, -0.5, 0.7], [-0.5, -0.5, 0.7], [0, -0.3, -1]]
    dirs.forEach((d, k) => {
      const l = Math.hypot(...d)
      const u = new THREE.Vector3(d[0] / l, d[1] / l, d[2] / l)
      const cone = new THREE.ConeGeometry(0.17, 0.8, 8).translate(0, 0.38 + 0.4, 0)
      cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u))
      p.use({ tile: [0.2, 0.2], color: BRIGHT[k % BRIGHT.length]!, spread: 0.03, gap: 0.9 }).geometry(cone.rotateY(HALL_YAW).translate(...star))
      // its streamers
      const e = [star[0] + (u.x * C + u.z * S) * 1.15, star[1] + u.y * 1.15, star[2] + (-u.x * S + u.z * C) * 1.15] as V3
      p.use({ tile: [0.2, 0.2], color: BRIGHT[(k + 3) % BRIGHT.length]!, spread: 0.02, gap: 0.95 }).face([e, [e[0] + 0.05, e[1] - 0.6, e[2]], [e[0] - 0.05, e[1] - 0.6, e[2]]])
    })
  }
  // the lobby's rug round the sculpture
  block(p, PAINT.black, [-35, yA, 27.6], [7.2, 0.05, 5.6])
  block(p, PAINT.counter, [-35, yA, 27.6], [6.6, 0.1, 5.0])
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 3 - row; k++) hblock(p, PAINT.torpedo, 5.2 - 0.7 + k * 0.7 + row * 0.35, yH + 0.8 + row * 0.32, -51.5, [0.6, 0.3, 1.4])
}

// ── the glows: molten steel, the taphole, the hearth's peepholes (one unlit mesh) ─────────────────────────────────

class Glow {
  pos: number[] = []
  col: number[] = []
  private c = new THREE.Color()
  tri(a: V3, b: V3, d: V3, hex: string, hex2 = hex, hex3 = hex2) {
    for (const [p, h] of [[a, hex], [b, hex2], [d, hex3]] as const) {
      this.pos.push(...p)
      this.c.set(h)
      this.col.push(this.c.r, this.c.g, this.c.b)
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, hex: string, hex2 = hex) {
    this.tri(a, b, c, hex, hex, hex2)
    this.tri(a, c, d, hex, hex2, hex2)
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  get triangles() {
    return this.pos.length / 9
  }
}

const MOLTEN = '#ffb43a'
const HOT = '#fff1a8'
const EMBER = '#ff6a1f'

function glows(gl: Glow) {
  const y = COLADA_Y + 0.5 + 0.04
  // the main runner, the east runner (a ribbon of molten steel down each trough), hottest at the taphole
  gl.quad(H(-0.35, y, -8.4), H(0.35, y, -8.4), H(0.35, y, DECK.pour), H(-0.35, y, DECK.pour), HOT, MOLTEN)
  gl.quad(H(0.35, y, DECK.pour - 0.35), H(TRACK_X - 0.55, y, DECK.pour - 0.35), H(TRACK_X - 0.55, y, DECK.pour + 0.35), H(0.35, y, DECK.pour + 0.35), MOLTEN, MOLTEN)
  // the stream from the spout into the torpedo car's mouth: two crossed ribbons, tapering
  const top = COLADA_Y + 0.45
  const bot = 2.3 + 1.45 + 0.75
  const sx = TRACK_X - 0.5
  for (const [ax, az] of [[1, 0], [0, 1]] as const) {
    const w0 = 0.22
    const w1 = 0.12
    gl.quad(H(sx - ax * w0, top, DECK.pour - az * w0), H(sx + ax * w0, top, DECK.pour + az * w0), H(sx + ax * w1, bot, DECK.pour + az * w1), H(sx - ax * w1, bot, DECK.pour - az * w1), MOLTEN, HOT)
  }
  // a pool of light in the car's mouth
  const m = H(sx, bot + 0.04, TORPEDO_Z)
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * TAU
    const a1 = ((k + 1) / 10) * TAU
    gl.tri(m, [m[0] + Math.cos(a0) * 0.5, m[1], m[2] + Math.sin(a0) * 0.5], [m[0] + Math.cos(a1) * 0.5, m[1], m[2] + Math.sin(a1) * 0.5], HOT, EMBER, EMBER)
  }
  // the taphole's glowing mouth on the piquera's face
  const t = H(0, COLADA_Y + 0.75, -8.34)
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * TAU
    const a1 = ((k + 1) / 10) * TAU
    const P = (a: number, r: number): V3 => {
      const d = Hd(Math.cos(a) * r, Math.sin(a) * r, 0)
      return [t[0] + d[0], t[1] + d[1], t[2] + d[2]]
    }
    gl.tri(t, P(a1, 0.38), P(a0, 0.38), HOT, EMBER, EMBER)
  }
  // the sleeping giant's peepholes round the hearth, glowing at ground level
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * TAU
    const r = 7.24
    const P = (da: number, yy: number): V3 => {
      const d = Hd(Math.sin(a + da) * r, 0, Math.cos(a + da) * r)
      const f = H(0, 0, 0)
      return [f[0] + d[0], yy, f[2] + d[2]]
    }
    gl.quad(P(-0.04, 1.3), P(0.04, 1.3), P(0.04, 1.75), P(-0.04, 1.75), EMBER, MOLTEN)
  }
}

/** the sparks: thin glowing shards in a fan, a mesh of their own that turns (the spin contract) */
function sparks(centre: V3, u: V3, v: V3, r0: number, r1: number, count: number, seed: number) {
  const gl = new Glow()
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  for (let k = 0; k < count; k++) {
    const a = rnd() * TAU
    const ra = r0 + rnd() * (r1 - r0) * 0.6
    const rb = ra + 0.2 + rnd() * (r1 - r0) * 0.4
    const w = 0.025 + rnd() * 0.03
    const dir = (r: number, da = 0): V3 => {
      const c = Math.cos(a + da) * r
      const sn = Math.sin(a + da) * r
      return [centre[0] + u[0] * c + v[0] * sn + n[0] * (rnd() - 0.5) * 0.3, centre[1] + u[1] * c + v[1] * sn, centre[2] + u[2] * c + v[2] * sn]
    }
    const hex = rnd() < 0.3 ? '#ffffff' : rnd() < 0.6 ? HOT : MOLTEN
    gl.tri(dir(ra, -w / ra), dir(ra, w / ra), dir(rb), hex, hex, EMBER)
  }
  return gl
}

// ── the gears and the globe (they turn) ───────────────────────────────────────────────────────────────────────────

function gear(r: number, teeth: number, depth: number, paint: Paint, at: V3) {
  const sh = new THREE.Shape()
  const tooth = 0.13
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * TAU
    const da = TAU / teeth
    const pts: [number, number][] = [[a, r], [a + da * 0.15, r + tooth], [a + da * 0.45, r + tooth], [a + da * 0.6, r]]
    for (const [aa, rr] of pts) {
      const x = Math.cos(aa) * rr
      const y = Math.sin(aa) * rr
      if (k === 0 && aa === a) sh.moveTo(x, y)
      else sh.lineTo(x, y)
    }
  }
  sh.holes.push(new THREE.Path().absarc(0, 0, r * 0.25, 0, TAU, true))
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 4 }).translate(at[0], at[1], at[2])
  const sheet = new Sheet()
  sheet.tag(0, 'accent')
  sheet.use(paint).geometry(g)
  return sheet
}

function globe(at: V3, r: number) {
  const sheet = new Sheet()
  sheet.tag(0, 'accent')
  const g = new THREE.IcosahedronGeometry(r, 2)
  const p = g.attributes.position as THREE.BufferAttribute
  // continents: a few lumps of land by a cheap noise on the direction
  const land = (x: number, y: number, z: number) => Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7 - 0.5) + Math.sin(y * 4.2 + x * 1.3) * 0.6 > 0.35
  for (let i = 0; i < p.count; i += 3) {
    const c = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3)
    const m: V3 = [(c[0]![0] + c[1]![0] + c[2]![0]) / 3 / r, (c[0]![1] + c[1]![1] + c[2]![1]) / 3 / r, (c[0]![2] + c[1]![2] + c[2]![2]) / 3 / r]
    sheet.use(Math.abs(m[1]) > 0.86 ? PAINT.white : land(...m) ? PAINT.land : PAINT.ocean)
    sheet.face(c.map((q) => [q[0] + at[0], q[1] + at[1], q[2] + at[2]] as V3), m)
  }
  g.dispose()
  return sheet
}

// ── the crowd ─────────────────────────────────────────────────────────────────────────────────────────────────────

function crowd(): Person[] {
  const out: Person[] = []
  let seed = 1
  const add = (at: V3, yaw: number, pose?: Person['pose'], wave = false) => out.push({ at, yaw, seed: seed++, pose, wave })
  const hp = (x: number, y: number, z: number) => H(x, y, z)
  const yA = FLOOR.acceso
  // the lobby: a queue at the taquilla, two clerks, the guide, shoppers, a family coming in
  for (let k = 0; k < 5; k++) add([-44 + (k % 2) * 0.3, yA, 31.4 + k * 0.85], Math.PI, k === 3 ? 'kid' : undefined)
  for (const x of [-45.5, -42.5]) add([x, yA, 28.9], 0)
  add([-28, yA, 27.0], 0, undefined, true)
  for (const [x, z, yw] of [[-22.2, 24.5, -Math.PI / 2], [-22.4, 30, -Math.PI / 2], [-26, 25.6, 0.4], [-23.5, 32.2, 0]] as const) add([x, yA, z], yw)
  add([-25.9, yA, 25.4], 0.6, 'kid')
  for (const [x, z, k] of [[-34.5, 33.8, 0], [-33.6, 34.1, 1], [-34.1, 33.3, 2]] as const) add([x, yA, z], Math.PI, k === 2 ? 'kid' : undefined)
  add([-36.8, yA, 23.0], Math.PI / 2, 'sit')
  add([-35.2, yA, 23.0], Math.PI / 2, 'sit')
  add([-31.5, yA, 25.4], -2.2, undefined, true)
  // the Galería del Acero: kids at every exhibit, parents behind them, a docent
  const [cx, cz] = GALLERY.c
  const yG = FLOOR.acero
  const at = (dx: number, dz: number): V3 => [cx + dx, yG, cz + dz]
  for (const [dx, dz, yw, pose] of [
    [-8.2, -2.8, -Math.PI / 2, 'kid'], [-8.0, -1.2, -Math.PI / 2, 'kid'], [-7.0, -2.0, -Math.PI / 2, undefined],
    [-3.4, 6.4, -2.2, 'kid'], [-3.0, 8.2, -2.4, 'kid'], [-2.4, 7.2, -2.3, undefined], [-6.5, 10.4, Math.PI, 'kid'],
    [0.2, -12.1, Math.PI, 'kid'], [1.6, -12.0, Math.PI, 'kid'], [2.8, -11.4, Math.PI, undefined], [-1.4, -11.6, Math.PI, 'kid'],
    [1.6, 1.0, Math.PI, 'kid'], [-1.5, 0.9, 2.3, 'kid'], [0, -1.9, 0, undefined],
    [8.6, 4.6, 2.04, 'kid'], [8.9, 5.8, 2.1, undefined],
    [5.5, -9.3, Math.PI / 2, 'kid'], [7.6, -7.5, Math.PI, 'kid'], [9.6, -7.4, Math.PI, undefined],
    [-4.5, -7.8, -2.7, 'kid'], [-5.2, -10.6, -0.2, 'kid'], [-3.8, -9.6, -1.6, 'kid'],
    [3.0, 4.0, 2.3, undefined], [4.2, 9.5, Math.PI, 'kid'],
  ] as const)
    add(at(dx, dz), yw, pose as Person['pose'], pose === 'kid' && dx > 0)
  add(at(-10.6, -6.2), 0.4)
  // the hall: visitors at the locomotive, the ladle, the vitrines, the model, the frieze; the old worker by the ladle
  const yH = FLOOR.historia
  for (const [x, z, yw, pose] of [
    [6.2, -63, FACE.hx, undefined], [6.0, -65.5, FACE.hx, 'kid'], [6.4, -60.5, FACE.hx, 'kid'],
    [-3, -49.6, FACE.hmz, undefined], [-1.6, -49.9, FACE.hmz, 'kid'], [-4.6, -50, FACE.hmz, 'kid'],
    [-7.8, -66, FACE.hmx, undefined], [-7.9, -61.5, FACE.hmx, 'kid'], [-7.6, -58.4, FACE.hmx, undefined],
    [2.5, -41.9, FACE.hmz, 'kid'], [4.6, -42.2, FACE.hmz, undefined], [0.6, -48.1, FACE.hz, 'kid'],
    [-1.5, -60.3, FACE.hmz, undefined], [5.0, -59.2, FACE.hmx, undefined], [-10.0, -52, FACE.hmx, undefined], [-9.8, -55, FACE.hmx, 'kid'],
  ] as const)
    add(hp(x, yH, z), yw, pose as Person['pose'])
  add(hp(-6.5, yH + 0.45, -48), FACE.hz, 'sit')
  // under the cast floor: at the torpedo car, the time clock, the lockers
  for (const [x, z, yw, pose] of [[6.0, -16.5, FACE.hx, 'kid'], [6.3, -19.5, FACE.hx, undefined], [-10.4, -27.0, FACE.hmx, undefined], [-10.6, -32.4, FACE.hmx, 'kid']] as const)
    add(hp(x, yH, z), yw, pose as Person['pose'])
  // round the hearth: kids touching the sleeping giant
  for (const [x, z, pose] of [[-9.0, 0.4, undefined], [-9.4, 4.4, 'kid'], [1.4, 9.0, 'kid'], [-1.2, 9.3, 'kid'], [9.1, -1.0, undefined], [11.3, -0.4, 'kid']] as const)
    add(hp(x, yH, z), Math.atan2(-x, -z) + HALL_YAW, pose as Person["pose"])
  for (const [x, z] of [[-8.3, 2.2], [-8.0, -2.5], [2.8, 8.6], [8.2, 3.6]] as const) {
    const a = Math.atan2(-x, -z)
    add(hp(x, yH, z), a + HALL_YAW, 'kid', true)
  }
  // the cast floor: the audience on the bleachers, two workers in silver suits at the taphole, people at the slot's
  // railing watching the pour, the café's customers and its barista
  const y = COLADA_Y
  for (let k = 1; k <= 4; k++)
    for (let j = 0; j < 7; j++) {
      if ((j * 3 + k) % 5 === 0) continue
      add(hp(-3.6 + j * 1.6 + (k % 2) * 0.4, y + 0.4 * k, -22.4 - 0.9 * (k - 1) - 0.1), FACE.hz, j % 3 === 1 ? 'kid' : 'sit', (j + k) % 4 === 0)
    }
  for (const k of [0, 1, 2]) add(hp(-1.6 + k * 0.5, y, -23.6 - 0.2 * k), FACE.hz, k === 1 ? 'kid' : undefined)
  add(hp(-2.0, y, -10.4), FACE.hx)
  add(hp(2.0, y, -12.5), FACE.hmx, undefined, true)
  for (const z of [-21, -24, -26.5, -14.2]) add(hp(6.3, y, z), FACE.hx, z === -24 ? 'kid' : undefined)
  add(hp(-10.9, y, -19.6), FACE.hx)
  for (const [x, z, yw] of [[-8.8, -15.4, FACE.hmx], [-6.6, -21.6, FACE.hx], [-8.4, -21.6, FACE.hx], [-6.6, -15.4, FACE.hx]] as const) add(hp(x, y + 0.45, z), yw, 'sit')
  add(hp(-9.2, y, -20.5), FACE.hmx)
  // a school group at the lobby's map, its teacher pointing
  for (let k = 0; k < 8; k++) add([-39.4 + (k % 4) * 0.8, yA, 33.3 + Math.floor(k / 4) * 0.8], Math.PI + (k % 3) * 0.15 - 0.15, 'kid', k === 5)
  add([-35.7, yA, 33.0], -2.6, undefined, true)
  // more in the gallery: at the rolling mill, the magnet crane, the wall panels
  for (const [dx, dz, yw] of [[-9.6, 2.4, -Math.PI / 2], [-9.5, 4.6, -Math.PI / 2], [4.9, -5.2, 2.6], [2.2, -5.1, -2.4], [3.4, -4.6, Math.PI], [9.4, 7.3, -2.6], [-11.6, 7.4, 2.4]] as const)
    add(at(dx, dz), yw, 'kid', dx > 4)
  add(at(-8.4, 3.4), -Math.PI / 2)
  // the hall: the film's audience on its benches, visitors at the wheels and the ingots
  for (const [z, pose] of [[-44.4, 'sit'], [-43.4, 'kid'], [-42.5, 'sit'], [-40.4, 'sit'], [-39.0, 'sit']] as const)
    add(hp(pose === 'sit' ? 6.1 : 6.7, pose === 'sit' ? yH + 0.45 : yH, z), FACE.hx, pose)
  for (const [x, z, yw, pose] of [[1.4, -65.4, FACE.hx, 'kid'], [1.6, -67.2, FACE.hx, undefined], [3.6, -50.2, FACE.hmz, 'kid'], [-4.6, -65.9, FACE.hmz, undefined]] as const)
    add(hp(x, yH, z), yw, pose as Person['pose'])
  // on the stairs
  add(hp(SPIRAL.e, 3.75, -41.4), FACE.hz)
  add(hp(-10.4, 3.4, -42.2), FACE.hz, 'kid')
  return out
}

// ── the prints ────────────────────────────────────────────────────────────────────────────────────────────────────

function prints(): { boards: Placed[]; screens: Placed[]; high: Placed[] } {
  const yA = FLOOR.acceso
  const [cx, cz] = GALLERY.c
  const yG = FLOOR.acero
  const sign = (text: string, w: number, h: number, board = '#f08a24', logo = false, ink = '#231c19') => ({ w, h, sign: { text, size: [w, h] as [number, number], board, logo, ink } })
  const boards: Placed[] = [
    { print: { w: 4.6, h: 1.25, sign: { text: 'horno³', size: [4.6, 1.25] } }, at: [-44, yA + 2.15, 27.6 + 0.175], yaw: 0 },
    { print: sign('Taquilla · Boletos', 4.4, 0.55, '#231c19', false, '#f7e9d2'), at: [-44, yA + 0.62, 30.2 + 0.45], yaw: 0, out: 0.04 },
    { print: sign('Tienda horno³', 6.5, 1.1), at: [-19.6, 3.6, 28], yaw: -Math.PI / 2 },
    { print: sign('Galería del Acero', 5.4, 0.9, '#1f9e9a'), at: [-41, 4.2, LOBBY.z0 + 0.1], yaw: 0 },
    { print: sign('Información', 2.4, 0.42, '#231c19', false, '#f7e9d2'), at: [-28, yA + 0.6, 28.6], yaw: 0, out: 0.04 },
    { print: sign('Reacción en Cadena', 5.2, 0.5, '#f2c230'), at: [cx + 1, yG + 2.5, cz - 13.2 + 0.25], yaw: 0 },
    { print: sign('Mina de carbón · −200 m', 2.7, 0.5, '#231c19', false, '#f2c230'), at: [cx - 10.2 + 1.5, yG + 2.25, cz - 2], yaw: Math.PI / 2 },
    (() => {
      const a = (217.5 * Math.PI) / 180
      const r = GALLERY.r * Math.cos(Math.PI / GALLERY.sides) - 0.1
      return { print: sign('Laboratorio de Innovación', 3.4, 0.5, '#f2c230'), at: [cx + r * Math.cos(a), yG + 2.45, cz + r * Math.sin(a)] as [number, number, number], yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }
    })(),
    { print: { w: 5, h: 2.1, draw: timelineA }, at: H(-HALL.x + 0.1, 4.3, -64.5), yaw: FACE.hx },
    { print: { w: 5, h: 2.1, draw: timelineB }, at: H(-HALL.x + 0.1, 4.3, -59.3), yaw: FACE.hx },
    { print: { w: 5.6, h: 2.4, draw: photos(0, 'Fundidora 1900–1986') }, at: H(-1.5, 1.75, -61.9), yaw: FACE.hz },
    { print: { w: 5.6, h: 2.4, draw: photos(2) }, at: H(-1.5, 1.75, -62.1), yaw: FACE.hmz },
    { print: { w: 3.6, h: 2.4, draw: photos(1, 'Los obreros') }, at: H(3.6, 1.75, -59), yaw: FACE.hx },
    { print: { w: 3.6, h: 2.4, draw: photos(3) }, at: H(3.4, 1.75, -59), yaw: FACE.hmx },
    { print: { w: 14, h: 2.6, draw: panel('Galería de Historia', ['Fundidora de Fierro y Acero de Monterrey, 1900–1986']) }, at: H(0, 9.5, HALL.n + 0.1), yaw: FACE.hz },
    ...GALLERY_PANELS.map(([a, title, l1, l2, col]) => {
      const r = GALLERY.r * Math.cos(Math.PI / GALLERY.sides) - 0.1
      return { print: { w: 3.6, h: 1.6, draw: panel(title, [l1, l2], col) }, at: [cx + r * Math.cos(a), yG + 1.75, cz + r * Math.sin(a)] as [number, number, number], yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }
    }),
    { print: { w: 3.0, h: 2.2, draw: museumMap }, at: [-38, yA + 1.35, 32.3], yaw: 0 },
    { print: sign('¡Bienvenidos!', 2.9, 0.6, '#f2c230'), at: [-38, yA + 1.9, 32.1], yaw: Math.PI },
    { print: sign('Checador', 0.9, 0.3, '#231c19', false, '#f7e9d2'), at: H(-HALL.x + 0.85, 1.5, -27.5), yaw: FACE.hx, out: 0.04 },
    { print: { w: 5.4, h: 2.2, draw: panel('El Gigante Durmiente', ['Horno Alto No. 3: encendido en 1968,', 'apagado en 1986. Toca su crisol.']) }, at: H(-OCT + 0.1, 2.6, 0), yaw: FACE.hx },
    { print: { w: 5.4, h: 2.2, draw: panel('¿Cómo respira el gigante?', ['El aire caliente entra por las toberas', 'y el arrabio sale por la piquera.'], '#1f9e9a') }, at: H(OCT - 0.1, 2.6, 0), yaw: FACE.hmx },
    { print: sign('Café · El Cuarto de Control', 3.2, 0.45, '#231c19', false, '#f2c230'), at: H(-8.75 + 2.8 + 0.06, COLADA_Y + 2.7, -18.4 + 1.5), yaw: FACE.hx, out: 0.04 },
    { print: sign('¡Peligro! Acero fundido', 2.0, 0.4, '#f2c230'), at: H(DECK.east, COLADA_Y + 0.82, DECK.pour - 2.2), yaw: FACE.hmx, out: 0.03 },
  ]
  const screens: Placed[] = [
    { print: { w: 6, h: 3.2, draw: showScreen }, at: H(0, COLADA_Y + 3.4, -7.65), yaw: FACE.hmz },
    { print: { w: 6, h: 3.4, draw: photos(1, 'Fundidora en película · 1903–1986') }, at: H(HALL.x - 0.1, 4.6, -41.5), yaw: FACE.hmx },
    { print: { w: 1.0, h: 0.62, draw: panel('Trivia', ['¿Cuánto pesa', 'una viga?'], '#d9479b') }, at: [cx + 10 - Math.sin(-1.1) * -0.41, yG + 1.2, cz + 5 - Math.cos(-1.1) * -0.41], yaw: -1.1, out: 0.04 },
    { print: { w: 1.6, h: 0.5, draw: panel('Planeta Tierra', ['NASA · NOAA en vivo'], '#3b7fd0') }, at: [cx, yG + 0.5, cz + 1.32], yaw: 0, out: 0.04 },
  ]
  const high: Placed[] = [
    { print: { w: 14, h: 2.6, draw: panel('Casa de Vaciados', ['Show del Horno · la colada']) }, at: H(0, 14.8, HALL.s - 0.12), yaw: FACE.hmz },
  ]
  return { boards, screens, high }
}

/** the gallery's wall panels: [angle on the ring (rad), title, two lines, colour] */
const GALLERY_PANELS: [number, string, string, string, string][] = [
  [(37.5 * Math.PI) / 180, '¿Qué es el acero?', 'Hierro con un poquito de carbono:', 'menos del 2 %.', '#f08a24'],
  [(97.5 * Math.PI) / 180, 'Del mineral al acero', 'Mineral de hierro, coque y caliza', 'entran por arriba del horno.', '#27b0b3'],
  [(127.5 * Math.PI) / 180, 'Minas de Nuevo León', 'Carbón de Coahuila, hierro de', 'Cerro de Mercado y La Perla.', '#6cbf4a'],
  [(157.5 * Math.PI) / 180, 'El acero en tu casa', 'Cucharas, varillas, clavos,', 'bicicletas y el refrigerador.', '#e2457e'],
  [(202.5 * Math.PI) / 180, 'Fuerte y flexible', 'Una viga se dobla antes', 'de romperse.', '#9a5ccf'],
  [(232.5 * Math.PI) / 180, 'Robots de acero', 'Programa uno y mira', 'cómo levanta la carga.', '#f2c230'],
  [(292.5 * Math.PI) / 180, 'Engranes y poleas', 'Una rueda pequeña gira', 'más rápido que la grande.', '#3b7fd0'],
  [(322.5 * Math.PI) / 180, 'Reciclar acero', 'El acero se funde y se usa', 'otra vez, sin fin.', '#27b0b3'],
]

/** the museum's map: its rooms as coloured blocks, a "you are here" dot */
const museumMap: Placed['print']['draw'] = (g, W, H) => {
  g.fillStyle = '#f7f1e3'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#231c19'
  g.font = `800 ${Math.round(H * 0.09)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.textBaseline = 'top'
  g.fillText('Mapa del museo', W * 0.06, H * 0.05)
  const room = (x: number, y: number, w: number, h: number, c: string, t: string, round = false) => {
    g.fillStyle = c
    if (round) {
      g.beginPath()
      g.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2)
      g.fill()
    } else g.fillRect(x, y, w, h)
    g.fillStyle = '#231c19'
    g.font = `700 ${Math.round(H * 0.05)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    g.fillText(t, x + w * 0.08, y + h * 0.4)
  }
  room(W * 0.06, H * 0.62, W * 0.4, H * 0.3, '#f08a24', 'Acceso')
  room(W * 0.06, H * 0.24, W * 0.36, H * 0.36, '#27b0b3', 'Galería del Acero', true)
  room(W * 0.55, H * 0.18, W * 0.2, H * 0.52, '#a3a7ad', 'Historia')
  room(W * 0.62, H * 0.66, W * 0.3, H * 0.26, '#c2421c', 'Show del Horno')
  g.fillStyle = '#e2457e'
  g.beginPath()
  g.arc(W * 0.26, H * 0.86, H * 0.035, 0, Math.PI * 2)
  g.fill()
}

const timelineA = timeline([['1900', 'Nace la Fundidora de Fierro y Acero de Monterrey'], ['1903', 'Primera colada del Horno Alto No. 1']])
const timelineB = timeline([['1968', 'Se enciende el Horno Alto No. 3'], ['1986', 'Cierra la Fundidora'], ['2007', 'Abre el Museo del Acero horno³']])

/** the boards the prints hang on (dark backing, a hand thick), into the paper */
function backs(p: Sheet, items: Placed[]) {
  for (const it of items) {
    if (it.out !== undefined && it.out < BACKED) continue
    const { w, h } = it.print
    const n: V3 = [Math.sin(it.yaw), 0, Math.cos(it.yaw)]
    const side: V3 = [Math.cos(it.yaw), 0, -Math.sin(it.yaw)]
    const mid: V3 = [it.at[0] + n[0] * 0.025, it.at[1], it.at[2] + n[2] * 0.025]
    p.use(PAINT.black).bar([mid[0] - side[0] * (w / 2 + 0.08), mid[1], mid[2] - side[2] * (w / 2 + 0.08)], [mid[0] + side[0] * (w / 2 + 0.08), mid[1], mid[2] + side[2] * (w / 2 + 0.08)], 0.05, h + 0.16, n)
  }
}

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function buildInterior(): InteriorBuilt {
  for (const p of checkInterior()) console.warn(`[horno3 interior] blueprint: ${p}`)
  const s: Sheets = {
    paper: new Sheet(),
    glass: new Sheet(),
    ceil: { acceso: new Sheet(), acero: new Sheet(), hall: new Sheet(), octagon: new Sheet(), cafe: new Sheet(), trusses: new Sheet() },
  }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const sh of [s.paper, s.glass, ...Object.values(s.ceil)]) sh.tag(0, 'grey')
  ceilings(s)
  dressing(s)
  const pr = prints()
  backs(s.paper, pr.boards)
  // the screen's frame and its brackets back to the hearth
  {
    const c = H(0, COLADA_Y + 3.4, -7.55)
    s.paper.use(PAINT.black).bar(H(-3.15, COLADA_Y + 3.4, -7.55), H(3.15, COLADA_Y + 3.4, -7.55), 0.1, 3.4, Hd(0, 0, 1))
    for (const x of [-2.4, 2.4]) s.paper.bar(H(x, COLADA_Y + 4.6, -7.5), H(x, COLADA_Y + 4.6, -6.6), 0.12, 0.12, Hd(1, 0, 0))
    void c
  }
  const paper = mosaicMaterial()
  const glass = mosaicMaterial({ glass: true })
  const meshes: Mesh[] = []
  let triangles = 0
  const push = (m: Mesh) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  push({ geometry: s.paper.build(), material: paper })
  if (s.glass.triangles) push({ geometry: s.glass.build(), material: glass })
  const ceilY: Record<keyof Sheets['ceil'], number> = { ...CEIL, acero: CEIL.acero - 0.15, trusses: CEIL.hall - 1.75 }
  for (const [k, sh] of Object.entries(s.ceil) as [keyof Sheets['ceil'], Sheet][]) if (sh.triangles) push({ geometry: sh.build(), material: paper, ceiling: ceilY[k] })
  // the glows, and the sparks that turn: at the taphole (about the runner's line) and over the spout (about the plumb)
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  const gl = new Glow()
  glows(gl)
  push({ geometry: gl.build(), material: glowMat })
  const tap = H(0, COLADA_Y + 0.75, -8.6)
  const spout = H(TRACK_X - 0.5, COLADA_Y + 0.9, DECK.pour)
  const along = Hd(0, 0, 1)
  const spin = (pivot: V3, axis: V3, rate: number): Spin => ({ pivot, axis, rate })
  push({ geometry: sparks(tap, Hd(1, 0, 0), [0, 1, 0], 0.35, 1.9, 70, 7).build(), material: glowMat, spin: spin(tap, [-along[0], -along[1], -along[2]], 1.6) })
  push({ geometry: sparks(spout, Hd(1, 0, 0), Hd(0, 0, 1), 0.2, 1.3, 50, 31).build(), material: glowMat, spin: spin(spout, [0, 1, 0], -2.2) })
  // Reacción en Cadena's gears, meshing, on the gear wall's face; Planeta Tierra's globe, tilted on its stand
  const [cx, cz] = GALLERY.c
  const yG = FLOOR.acero
  const face = cz - 13.2 + 0.25 + 0.04
  const gears: [number, number, number, number, Paint][] = [[-1.4, 1.2, 0.75, 14, PAINT.orange], [0, 1.2, 0.52, 10, PAINT.teal], [0.875, 1.705, 0.36, 7, PAINT.red]]
  gears.forEach(([dx, dy, r, teeth, paint], k) => {
    const at: V3 = [cx + 1 + dx, yG + dy, face]
    const rate = (k % 2 ? -1 : 1) * (0.9 * 0.75) / r
    push({ geometry: gear(r, teeth, 0.12, paint, at).build(), material: paper, spin: spin([at[0], at[1], at[2]], [0, 0, 1], rate) })
  })
  const gAt: V3 = [cx, yG + 0.85 + 0.95, cz]
  push({ geometry: globe(gAt, 0.92).build(), material: paper, spin: spin(gAt, [Math.sin(0.41), Math.cos(0.41), 0], 0.35) })
  // the crowd
  push({ geometry: peopleGeometry(crowd()), material: peopleMaterial() })
  // the prints: boards, screens, the high bulkhead's
  {
    const b = printsGeometry(pr.boards)
    push({ geometry: b.geometry, material: boardMaterial(b.tex) })
    const sc = printsGeometry(pr.screens)
    push({ geometry: sc.geometry, material: screenMaterial(sc.tex) })
    const hi = printsGeometry(pr.high)
    push({ geometry: hi.geometry, material: boardMaterial(hi.tex), ceiling: CEIL.hall })
  }
  return { meshes, triangles }
}
