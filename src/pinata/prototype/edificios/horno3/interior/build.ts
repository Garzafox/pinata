// PROTOTYPE — Horno 3's interior, built (../../interior/types.ts InteriorBuilt), in Horno 3 L's house style: the kit's
// tile-mosaic paper laid through Sheets (../../kit/sheet, ../../kit/mosaic), its papers in ./paint. The parts (./blueprint)
// are drawn kind by kind here; the ceilings are meshes of their own (hidden from above: the doll's house, and kept
// while the gardener is under them); the dressing, the glows, the crowd and the prints are ./dress; what moves (the
// spin contract) is set up here: the sparks at the taphole and the spout, Reacción en Cadena's gears, Planeta Tierra.
import * as THREE from 'three'
import { hallWalls } from '../../kit/geometry'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import type { Spin } from '../../types'
import { CEIL, COLADA_Y, DECK, FLOOR, GALLERY, GALLERY_H, H, HALL, HALL_YAW, Hxz, LOBBY, OCT, PARTS, PASSAGE, TRACK_X, VEST, WELL, checkInterior, helix } from './blueprint'
import { backs, crowd, dressing, glows, prints } from './dress'
import { PAINT } from './paint'
import { boardMaterial, printsGeometry, screenMaterial } from './prints'
import { Glow, Hd, type Sheets, TAU, station } from './sheets'

type Mesh = InteriorBuilt['meshes'][number]

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

const PAINT_HINT: Record<string, Paint> = {
  counter: PAINT.counter, black: PAINT.black, wood: PAINT.wood, shelf: PAINT.shelf, lockers: PAINT.lockers, plinth: PAINT.plinth,
  cage: PAINT.cage, ore: PAINT.ore, panel: PAINT.panel, kiosk: PAINT.kiosk, bench: PAINT.bench, lego: PAINT.lego, coil: PAINT.coil,
  yellow: PAINT.yellow, column: PAINT.column, bleacher: PAINT.bleacher, clock: PAINT.clock, hearth: PAINT.hearth, torpedo: PAINT.torpedo,
  torpedoMouth: PAINT.torpedoMouth, bogie: PAINT.bogie, ladle: PAINT.ladle, machine: PAINT.machine, refractory: PAINT.refractory,
  crane: PAINT.crane, craneCab: PAINT.craneCab, loco: PAINT.loco, locoCab: PAINT.locoCab, castFloor: PAINT.castFloor,
  gallery: PAINT.gallery, galleryLow: PAINT.galleryLow, galleryLintel: PAINT.galleryLintel, below: PAINT.below, mine: PAINT.mine,
  station: PAINT.station, stage: PAINT.stage, arena: PAINT.arena, kitchen: PAINT.kitchen, car: PAINT.car, lingote: PAINT.lingote,
  woodFloor: PAINT.woodFloor, kitchenFloor: PAINT.kitchenFloor, woodDark: PAINT.woodDark, wine: PAINT.wine, steelBright: PAINT.steelBright,
  tablecloth: PAINT.tablecloth, bar: PAINT.bar, backbar: PAINT.backbar, galleryFloor: PAINT.galleryFloor, passageFloor: PAINT.passageFloor,
  hallFloor: PAINT.hallFloor,
}

const FLOOR_PAINT: Record<string, Paint> = {
  'acceso-floor': PAINT.lobbyFloor, 'acero-nivel-1': PAINT.galleryLowFloor, 'acero-pasaje-bajo': PAINT.passageFloor,
}

/** the tile grid squared to the hall for its parts, to the stove row for El Lingote's, to the world for the others */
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
    case 'lingote':
      return [[0.3, PAINT.woodDark, false], [Infinity, PAINT.lingote, false]]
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

/** a glazed room standing on a deck (the café, El Lingote's dining room): a dark sill, glass above with mullions, its
 *  roof a ceiling */
function glazed(s: Sheets, p: Extract<Part, { kind: 'hall' }>) {
  const lingote = p.id.startsWith('lingote')
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const base = p.base ?? 0
  const h = p.width / 2
  const L = p.length / 2
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, base + y, p.at[1] - x * sn + z * c]
  const dirX: V3 = [c, 0, -sn]
  const dirZ: V3 = [sn, 0, c]
  const sill = lingote ? 0.45 : 1.0
  const frame = lingote ? PAINT.woodDark : PAINT.black
  for (const wl of hallWalls(p)) {
    const k = wl.side[0] === '+' ? 1 : -1
    const onX = wl.side[1] === 'x'
    const P = (u: number, y: number) => (onX ? W(k * h, y, u) : W(u, y, k * L))
    const along = onX ? dirZ : dirX
    for (const [y0, y1, glass] of [[wl.y0, Math.min(sill, wl.y1), false], [Math.max(sill, wl.y0), wl.y1, true]] as const) {
      if (y1 <= y0 + 1e-3) continue
      const m = (y0 + y1) / 2
      ;(glass ? s.glass.use(PAINT.glass, p.yaw) : s.paper.use(frame, p.yaw)).bar(P(wl.u0, m), P(wl.u1, m), 0.12, y1 - y0, onX ? dirX : dirZ)
    }
    const n = Math.max(1, Math.round((wl.u1 - wl.u0) / 1.6))
    for (let i = 0; i <= n; i++) {
      const u = wl.u0 + ((wl.u1 - wl.u0) * i) / n
      s.paper.use(frame, p.yaw).bar(P(u, Math.max(wl.y0, sill)), P(u, wl.y1), 0.1, 0.18, along)
    }
  }
  // the roof, a dark slab under its eaves (a ceiling), a light strip down it
  const e = p.eaves
  const roof = (lingote ? s.ceil.lingote : s.ceil.cafe).use(lingote ? PAINT.woodDark : PAINT.ceilDark, p.yaw)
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
      return glazed(s, p)
    case 'deck': {
      const [slab, rails] = piecesOf(p)
      s.paper.use(paintOf(p), yaw).geometry(slab!.geometry)
      if (rails) s.paper.use(p.paint === 'yellow' ? PAINT.yellow : p.paint === 'black' ? PAINT.column : PAINT.rail, yaw).geometry(rails.geometry)
      return
    }
    case 'stair': {
      const [flight, rails] = piecesOf(p)
      s.paper.use(p.paint === 'yellow' ? PAINT.yellow : PAINT.column, yaw).geometry(flight!.geometry)
      if (rails) s.paper.use(p.paint === 'yellow' ? PAINT.column : p.paint === 'black' ? PAINT.column : PAINT.rail, yaw).geometry(rails.geometry)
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
  // the Galería del Acero: the folded-plate roof (Grimshaw's tessellated steel, its sedum on top), ridges and valleys
  // round the middle, its edge at the walls' tops; the passage at grade and the vestibule flat at its height; the
  // helix's cables up to it (Ronstan's: the stair hangs from the roof)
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
  const hx = helix()
  for (let k = 1; k < 8; k++) {
    const q = hx.A(k).outer
    const r = hx.B(k).outer
    for (const c of [q, r]) sh.use(PAINT.white).bar([c[0], hx.h(k) + 0.05, c[1]], [c[0], CEIL.acero - 0.05, c[1]], 0.025, 0.025, [1, 0, 0])
  }
  // the passage below grade: its ceiling over the grand stair's foot, out to the gallery
  const lz = GALLERY.c[1] + Math.sqrt(GALLERY.r ** 2 - (WELL.x0 - GALLERY.c[0]) ** 2)
  slab(s.ceil.low, PAINT.ceilLight, [[WELL.x0 - 0.2, lz - 1], [WELL.x1 + 0.2, lz - 2.4], [WELL.x1 + 0.2, WELL.z0], [WELL.x0 - 0.2, WELL.z0]], CEIL.low)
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
  // the octagonal house's roof inside: its faces sloping up from the walls' tops toward the hearth (the shell's roof,
  // 0.4 m under it), then flat round the hearth; the tuyeres' blowpipes come down through it to the hearth
  const os = s.ceil.octagon
  const a0 = OCT + 0.1
  const a1 = 8.3
  const yTop = 17.3
  const corner = (a: number, k: number): V3 => {
    const ang = ((k + 0.5) / 8) * TAU
    const r = a / Math.cos(Math.PI / 8)
    return H(r * Math.sin(ang), 0, r * Math.cos(ang))
  }
  for (let k = 0; k < 8; k++) {
    const p0 = corner(a0, k)
    const p1 = corner(a0, k + 1)
    const q0 = corner(a1, k)
    const q1 = corner(a1, k + 1)
    os.use(PAINT.ceilHall, HALL_YAW).face([[p0[0], CEIL.octagon, p0[2]], [p1[0], CEIL.octagon, p1[2]], [q1[0], yTop, q1[2]], [q0[0], yTop, q0[2]]], [0, -1, 0])
  }
  const v = a1 * Math.tan(Math.PI / 8)
  const shape = new THREE.Shape(([[-v, -a1], [v, -a1], [a1, -v], [a1, v], [v, a1], [-v, a1], [-a1, v], [-a1, -v]] as [number, number][]).map(([x, z]) => new THREE.Vector2(x, -z)))
  shape.holes.push(new THREE.Path().absarc(0, 0, 7.85, 0, TAU, true))
  const g = new THREE.ShapeGeometry(shape, 10).rotateX(-Math.PI / 2)
  const f = H(0, 0, 0)
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(HALL_YAW)).translate(f[0], yTop, f[2])
  os.use(PAINT.ceilHall, HALL_YAW).geometry(g, () => [0, -1, 0])
  for (const ang of [-0.55, -0.27, 0, 0.27, 0.55]) {
    // a blowpipe: from the roof down to its tuyere in the hearth's face, a hand over the platform
    const at = (r: number, y: number) => H(-Math.sin(ang) * r, y, -Math.cos(ang) * r)
    os.use(PAINT.steel).bar(at(10.2, 15.6), at(8.6, 13.2), 0.32, 0.32)
    os.use(PAINT.ladle).bar(at(8.6, 13.2), at(7.75, 12.4), 0.24, 0.24)
  }
  // El Lingote's office block: the kitchen's ceiling (the café's height)
  slab(s.ceil.cafe, PAINT.ceilLight, [[-5.5, 19.5], [5.5, 19.5], [5.5, 29.5], [-5.5, 29.5]], CEIL.cafe)
  s.ceil.cafe.use(PAINT.steelBright)
  for (const [x, z, w, d] of [[1.5, 20.2, 7, 1.2], [1.6, 23.6, 3.4, 1.6]] as const) {
    // the hoods over the ranges and the island
    s.ceil.cafe.bar([x - w / 2, CEIL.cafe - 1.6, z], [x + w / 2, CEIL.cafe - 1.6, z], d, 0.5, [0, 0, 1])
    s.ceil.cafe.bar([x, CEIL.cafe - 1.35, z], [x, CEIL.cafe, z], 0.5, 0.4, [1, 0, 0])
  }
}

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function buildInterior(): InteriorBuilt {
  for (const p of checkInterior()) console.warn(`[horno3 interior] blueprint: ${p}`)
  const s: Sheets = {
    paper: new Sheet(),
    glass: new Sheet(),
    ceil: { acceso: new Sheet(), acero: new Sheet(), hall: new Sheet(), octagon: new Sheet(), cafe: new Sheet(), lingote: new Sheet(), low: new Sheet(), trusses: new Sheet() },
  }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const sh of [s.paper, s.glass, ...Object.values(s.ceil)]) sh.tag(0, 'grey')
  ceilings(s)
  const gl = new Glow()
  const glHigh = new Glow()
  dressing(s, gl, glHigh)
  glows(gl)
  const pr = prints()
  backs(s.paper, pr.boards)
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
  const ceilY: Record<keyof Sheets['ceil'], number> = { ...CEIL, acero: CEIL.acero - 0.15, trusses: CEIL.hall - 1.75, octagon: 15.5 }
  for (const [k, sh] of Object.entries(s.ceil) as [keyof Sheets['ceil'], Sheet][])
    if (sh.triangles) push({ geometry: sh.build(), material: paper, ceiling: ceilY[k], ...(k === 'trusses' || k === 'octagon' ? { shadow: false } : {}) })
  // the glows (the restaurant's lamps hang from its ceiling: hidden with it), and the sparks that turn: at the taphole
  // (about the runner's line) and over the spout (about the plumb)
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  push({ geometry: gl.build(), material: glowMat, shadow: false })
  push({ geometry: glHigh.build(), material: glowMat, ceiling: CEIL.lingote, shadow: false })
  const spin = (pivot: V3, axis: V3, rate: number): Spin => ({ pivot, axis, rate })
  const tap = H(0, COLADA_Y + 0.75, -8.6)
  const spout = H(TRACK_X - 0.5, COLADA_Y + 0.9, DECK.pour)
  const along = Hd(0, 0, 1)
  push({ geometry: sparkFan(tap, Hd(1, 0, 0), [0, 1, 0], 0.35, 1.9, 70, 7).build(), material: glowMat, spin: spin(tap, [-along[0], -along[1], -along[2]], 1.6), shadow: false })
  push({ geometry: sparkFan(spout, Hd(1, 0, 0), Hd(0, 0, 1), 0.2, 1.3, 50, 31).build(), material: glowMat, spin: spin(spout, [0, 1, 0], -2.2), shadow: false })
  // Reacción en Cadena's gears, meshing, on its long wall's face (level −1); Planeta Tierra's globe in the atrium
  const rx = station('reaccion')
  const face = rx.size[2] / 2 + 0.04
  const gears: [number, number, number, number, Paint][] = [[-2.6, 1.3, 0.75, 14, PAINT.orange], [-1.2, 1.3, 0.52, 10, PAINT.teal], [-0.325, 1.805, 0.36, 7, PAINT.red]]
  const fwd: V3 = [Math.sin(rx.yaw), 0, Math.cos(rx.yaw)]
  gears.forEach(([u, v, r, teeth, paint], k) => {
    const at = rx.P(u, v, face)
    const rate = ((k % 2 ? -1 : 1) * (0.9 * 0.75)) / r
    push({ geometry: gear(r, teeth, 0.12, paint, at, rx.yaw).build(), material: paper, spin: spin(at, fwd, rate) })
  })
  const [cx, cz] = GALLERY.c
  const gAt: V3 = [cx, FLOOR.low + 0.95 + 1.65, cz]
  push({ geometry: globe(gAt, 1.6).build(), material: paper, spin: spin(gAt, [Math.sin(0.41), Math.cos(0.41), 0], 0.3) })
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

// ── what turns ────────────────────────────────────────────────────────────────────────────────────────────────────

const HOT = '#fff1a8'
const MOLTEN = '#ffb43a'
const EMBER = '#ff6a1f'

/** the sparks: thin glowing shards in a fan, a mesh of their own that turns (the spin contract) */
function sparkFan(centre: V3, u: V3, v: V3, r0: number, r1: number, count: number, seed: number) {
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

/** a gear cut from card, standing on a wall facing `yaw`, its teeth round r */
function gear(r: number, teeth: number, depth: number, paint: Paint, at: V3, yaw: number) {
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
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 4 }).rotateY(yaw).translate(at[0], at[1], at[2])
  const sheet = new Sheet()
  sheet.tag(0, 'accent')
  sheet.use(paint).geometry(g)
  return sheet
}

/** Planeta Tierra: a globe of card tiles, its continents by a cheap noise */
function globe(at: V3, r: number) {
  const sheet = new Sheet()
  sheet.tag(0, 'accent')
  const g = new THREE.IcosahedronGeometry(r, 3)
  const p = g.attributes.position as THREE.BufferAttribute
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
