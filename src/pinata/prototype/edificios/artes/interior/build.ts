// PROTOTYPE — the Centro de las Artes's interiors, built (./index.ts): the blueprint's parts (./blueprint.ts) drawn in
// Horno 3 L's tile-mosaic paper in the naves' colours (./paint.ts) and furnished round them: the seats, the counters'
// stock, the projector, the photographs and the paintings, the posters and the signs (one atlas, ./prints.ts), the
// papel picado over the lobby, the easels, the textile sculptures, the people (../../interior/people.ts). The roofs
// (their undersides, the gables' tops, the clerestories, the trusses) and the cinemas' lids are ceilings, hidden from
// above. Five things turn: the projector's two reels, the lobby's star piñata, Galería 2's mobile and the Taller's model
// stand with the burro the class is drawing.
import * as THREE from 'three'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import type { Spin } from '../../types'
import { NAVES, UV, facing } from '../info'
import {
  BOOTH, COLS, DOOR1, DOOR2, FLOOR, GABLE_H, INNER1, INNER2, KINETIC, LONG_H, MID1, MODEL, PA, PARTS, ROWS, SALA, SALA1_H, SALA23_H, SALA_DOORS, SEAT_D, SEAT_V,
  STAGE_U, STAIR_PA, TALLER, TEATRO, TIER, WALL_T, checkInterior, tierOf,
} from './blueprint'
import { type Face, FRAME, type R4, W, bar, block, dirW, flat, pane, shape } from './draw'
import { BRIGHTS, PAINT } from './paint'
import { Atlas, POSTER_COUNT, Prints, type Rect, backdrop, canvasWip, loteria, menu, painting, photo, poster, rng, sign, still, strip } from './prints'

type Mesh = InteriorBuilt['meshes'][number]

interface Sheets {
  paper: Sheet
  metal: Sheet
  ground: Sheet
  inlay: Sheet
  glass: Sheet
  glow: Sheet
  roof: Sheet
  roofGlow: Sheet
  lid1: Sheet
  lid23: Sheet
  lidT: Sheet
}

const t = WALL_T / 2
const I1 = INNER1
const I2 = INNER2

/** a box part's plan rectangle in the frame, and its foot and top */
function rectOf(p: Extract<Part, { kind: 'box' }>): { r: R4; y0: number; y1: number } {
  const [cu, cv] = UV(p.at[0], p.at[2])
  return { r: [cu - p.size[2] / 2, cv - p.size[0] / 2, cu + p.size[2] / 2, cv + p.size[0] / 2], y0: p.at[1], y1: p.at[1] + p.size[1] }
}
/** a wall part's plan rectangle (they all run along u or along v) */
function wallRect(p: Extract<Part, { kind: 'wall' }>): R4 {
  const [a0, b0] = UV(...p.from)
  const [a1, b1] = UV(...p.to)
  const h = p.thick / 2
  return Math.abs(a1 - a0) > Math.abs(b1 - b0) ? [Math.min(a0, a1), b0 - h, Math.max(a0, a1), b0 + h] : [a0 - h, Math.min(b0, b1), a0 + h, Math.max(b0, b1)]
}
/** the faces of a block that look toward a point (inside a room) or away from it */
function sidesToward([u0, v0, u1, v1]: R4, [pu, pv]: [number, number]): Face[] {
  const out: Face[] = []
  if (pu < u0) out.push('-u')
  if (pu > u1) out.push('+u')
  if (pv < v0) out.push('-v')
  if (pv > v1) out.push('+v')
  return out
}
const papersFor = (r: R4, inside: [number, number][], inP: Paint, outP: Paint, top: Paint = outP) => {
  const ins = new Set(inside.flatMap((q) => sidesToward(r, q)))
  const pp: Partial<Record<Face | 'rest', Paint>> = { rest: outP, top }
  for (const f of ins) pp[f] = inP
  return pp
}

/** the rooms' middles, to paper their walls inside and out */
const SALA1_IN: [number, number] = [-27, 1.6]
const SALA2_IN: [number, number] = [-33.6, -15]
const SALA3_IN: [number, number] = [-20.6, -15]
const TEATRO_IN: [number, number] = [(TEATRO.w + TEATRO.e) / 2, 11]

// ── the parts ────────────────────────────────────────────────────────────────────────────────────────────────────

function drawWall(s: Sheets, p: Extract<Part, { kind: 'wall' }>) {
  const r = wallRect(p)
  const id = p.id
  if (/^ii?-(muro|hastial)/.test(id)) {
    // the naves' skins: brick, a darker plinth course along their foot inside
    block(s.paper, PAINT.brick, r, 0, p.height)
    return
  }
  if (id.startsWith('sala1')) {
    const pp = papersFor(r, [SALA1_IN], PAINT.acoustic, PAINT.plum)
    if (id === 'sala1-w') {
      // the projection port: a hole in the wall at the booth's projector, glazed
      const [pv0, pv1, py0, py1] = [5.0, 6.2, 5.6, 6.4]
      block(s.paper, pp, [r[0], r[1], r[2], pv0], 0, p.height)
      block(s.paper, pp, [r[0], pv1, r[2], r[3]], 0, p.height)
      block(s.paper, pp, [r[0], pv0, r[2], pv1], 0, py0, { skip: ['-v', '+v'] })
      block(s.paper, pp, [r[0], pv0, r[2], pv1], py1, p.height, { skip: ['-v', '+v'] })
      pane(s.glass, PAINT.window, 'u', SALA.west, pv0, pv1, py0, py1, -1)
      return
    }
    block(s.paper, pp, r, 0, p.height)
    return
  }
  if (id.startsWith('teatro')) {
    // the Teatro: black inside, indigo outside; its east wall white on the Taller's side
    block(s.paper, papersFor(r, [TEATRO_IN], PAINT.acoustic, id === 'teatro-e' ? PAINT.gallery : PAINT.indigo), r, 0, p.height)
    return
  }
  if (id.startsWith('sala2') || id.startsWith('sala23')) {
    block(s.paper, papersFor(r, [SALA2_IN, SALA3_IN], PAINT.acoustic, PAINT.plum), r, 0, p.height)
    return
  }
  // the galleries' and the Taller's partitions
  block(s.paper, PAINT.gallery, r, 0, p.height)
}

/** a row of seats facing +u (`dir` 1: the cinemas, their screens east) or −u (−1: the Teatro, its stage west), its front
 *  edge at `front`; the seats' middles (v) */
function seats(s: Sheets, paint: Paint, front: number, y: number, v0: number, v1: number, dir: 1 | -1 = 1, pitch = 0.6) {
  const n = Math.floor((v1 - v0) / pitch)
  const pad = (v1 - v0 - n * pitch) / 2
  const out: number[] = []
  const U = (a: number, b: number): [number, number] => (dir > 0 ? [front - b, front - a] : [front + a, front + b])
  for (let k = 0; k < n; k++) {
    const c = v0 + pad + pitch * (k + 0.5)
    out.push(c)
    // the back from the floor (its standard), the cushion on it
    const [b0, b1] = U(SEAT_D - 0.12, SEAT_D)
    const [c0, c1] = U(0.06, SEAT_D - 0.12)
    block(s.paper, paint, [b0, c - 0.27, b1, c + 0.27], y, y + 0.95)
    block(s.paper, paint, [c0, c - 0.26, c1, c + 0.26], y + 0.38, y + 0.48, { skip: [dir > 0 ? '-u' : '+u'] })
  }
  return out
}

function drawBox(s: Sheets, p: Extract<Part, { kind: 'box' }>, ctx: Ctx) {
  const { r, y0, y1 } = rectOf(p)
  const id = p.id
  const [u0, v0, u1, v1] = r
  if (id.includes('columna')) {
    block(s.metal, PAINT.steel, r, y0, y1)
    // a base plate
    block(s.metal, PAINT.steel, [u0 - 0.08, v0 - 0.08, u1 + 0.08, v1 + 0.08], y0, y0 + 0.08)
    return
  }
  if (id.startsWith('taquilla')) {
    if (id === 'taquilla-vidrio') return block(s.glass, PAINT.window, r, y0, y1)
    if (id === 'taquilla-mostrador') return block(s.paper, { rest: PAINT.teal, top: PAINT.wood }, r, y0, y1)
    return block(s.paper, PAINT.teal, r, y0, y1)
  }
  if (id === 'dulceria-mostrador') {
    block(s.paper, { rest: PAINT.candy, top: PAINT.wood }, r, y0, y1)
    // the glass case of candy on it, the popcorn machine
    block(s.glass, PAINT.window, [u0 + 0.3, v0 + 0.1, u0 + 2.4, v1 - 0.15], y1, y1 + 0.5)
    for (let k = 0; k < 6; k++) block(s.paper, BRIGHTS[k % BRIGHTS.length]!, [u0 + 0.4 + k * 0.32, v0 + 0.2, u0 + 0.62 + k * 0.32, v1 - 0.25], y1, y1 + 0.12 + (k % 3) * 0.05)
    const pu = u1 - 1.4
    block(s.paper, PAINT.red, [pu, v0 + 0.1, pu + 0.9, v1 - 0.1], y1, y1 + 0.25)
    block(s.glass, PAINT.window, [pu + 0.04, v0 + 0.14, pu + 0.86, v1 - 0.14], y1 + 0.25, y1 + 0.95)
    block(s.paper, PAINT.popcorn, [pu + 0.1, v0 + 0.2, pu + 0.8, v1 - 0.2], y1 + 0.25, y1 + 0.55)
    block(s.paper, PAINT.red, [pu - 0.04, v0 + 0.06, pu + 0.94, v1 - 0.06], y1 + 0.95, y1 + 1.1)
    block(s.glow, PAINT.lamp, [pu + 0.3, v0 + 0.3, pu + 0.6, v1 - 0.3], y1 + 0.9, y1 + 0.95, { bottom: true })
    return
  }
  if (id === 'dulceria-estante') {
    // shelves of candy jars and boxes
    block(s.paper, { rest: PAINT.wood, '-v': PAINT.candy }, r, y0, y0 + 0.05)
    block(s.paper, PAINT.wood, [u0, v1 - 0.12, u1, v1], y0, y1)
    for (const y of [0.9, 1.5, 2.25]) block(s.paper, PAINT.wood, [u0, v0, u1, v1 - 0.12], y0 + y - 0.05, y0 + y)
    block(s.paper, PAINT.candy, [u0, v0, u0 + 0.06, v1 - 0.12], y0, y1)
    block(s.paper, PAINT.candy, [u1 - 0.06, v0, u1, v1 - 0.12], y0, y1)
    block(s.paper, PAINT.candy, [u0 + 0.06, v0, u1 - 0.06, v1 - 0.12], y0, y0 + 0.6)
    for (const y of [0.9, 1.5]) for (let k = 0; k < 14; k++) {
      const c = u0 + 0.3 + k * 0.48
      block(s.paper, BRIGHTS[(k + Math.round(y * 3)) % BRIGHTS.length]!, [c - 0.16, v0 + 0.12, c + 0.16, v0 + 0.44], y0 + y, y0 + y + 0.3 + (k % 2) * 0.12)
    }
    return
  }
  if (id === 'dulceria-menu') {
    block(s.paper, PAINT.black, r, y0, y1)
    ctx.glow.quad(W((u0 + u1) / 2, (y0 + y1) / 2, v0), dirW(0, -1), u1 - u0 - 0.2, y1 - y0 - 0.16, ctx.rects.menu!)
    return
  }
  if (id === 'libreria-estante') {
    block(s.paper, PAINT.wood, [u0, v0, u0 + 0.08, v1], y0, y1)
    block(s.paper, PAINT.wood, [u0, v0, u1, v0 + 0.06], y0, y1)
    block(s.paper, PAINT.wood, [u0, v1 - 0.06, u1, v1], y0, y1)
    for (const y of [0, 0.55, 1.1, 1.65, 2.15]) block(s.paper, PAINT.wood, [u0 + 0.08, v0 + 0.06, u1, v1 - 0.06], y0 + y, y0 + y + 0.05)
    // the books, in bright runs
    for (const y of [0.05, 0.6, 1.15, 1.7]) {
      let v = v0 + 0.1
      let k = Math.round(y * 10)
      while (v < v1 - 0.6) {
        const w = 0.35 + ((k * 7) % 5) * 0.08
        block(s.paper, BRIGHTS[k % BRIGHTS.length]!, [u0 + 0.12, v, u1 - 0.06, v + w - 0.03], y0 + y, y0 + y + 0.3 + (k % 3) * 0.05)
        v += w
        k++
      }
    }
    return
  }
  if (id === 'libreria-mesa' || id.includes('banca') || id === 'informes-mostrador' || id.startsWith('taller-mesa')) {
    // a table or bench: its top and its legs (two end slabs); the desks solid
    const desk = id === 'informes-mostrador'
    if (desk) block(s.paper, { rest: PAINT.gallery, top: PAINT.wood }, r, y0, y1)
    else {
      block(s.paper, PAINT.wood, r, y1 - 0.07, y1, { bottom: true })
      for (const [a, b] of [[u0 + 0.1, u0 + 0.2], [u1 - 0.2, u1 - 0.1]]) block(s.paper, PAINT.frame, [a!, v0 + 0.08, b!, v1 - 0.08], y0, y1 - 0.07)
    }
    if (id === 'libreria-mesa') for (let k = 0; k < 8; k++) block(s.paper, BRIGHTS[k % 7]!, [u0 + 0.15 + (k % 4) * 0.45, v0 + 0.2 + Math.floor(k / 4) * 1.1, u0 + 0.5 + (k % 4) * 0.45, v0 + 0.65 + Math.floor(k / 4) * 1.1], y1, y1 + 0.06 + (k % 3) * 0.04)
    if (id === 'taller-mesa') {
      // paint pots and jars of brushes
      for (let k = 0; k < 12; k++) {
        const c = u0 + 0.3 + k * 0.48
        shape(s.paper, BRIGHTS[k % 7]!, new THREE.CylinderGeometry(0.1, 0.09, 0.16, 8), [c, y1 + 0.08, v0 + 0.4 + (k % 2) * 0.6])
      }
      for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) bar(s.paper, PAINT.easel, [u0 + 0.6 + k * 1.5 + j * 0.03, y1, v1 - 0.4], [u0 + 0.6 + k * 1.5 + j * 0.06 - 0.03, y1 + 0.32, v1 - 0.4 + (j - 1.5) * 0.04], 0.025)
    }
    if (id === 'taller-mesa-ninos') for (let k = 0; k < 6; k++) flat(s.paper, BRIGHTS[(k + 2) % 7]!, [u0 + 0.2 + k * 0.6, v0 + 0.3, u0 + 0.6 + k * 0.6, v0 + 0.85], y1 + 0.005)
    return
  }
  if (id === 'fotomaton') {
    // the booth: red, its curtain on the north (the way in), its sign, a flash lamp, the sample strip
    block(s.paper, { rest: PAINT.red, '+v': PAINT.red }, r, y0, y1)
    block(s.paper, PAINT.violet, [u0 + 0.35, v1, u1 - 0.35, v1 + 0.06], y0 + 0.3, y1 - 0.35)
    block(s.glow, PAINT.lamp, [u0 + 0.9, v1, u1 - 0.9, v1 + 0.08], y1 - 0.3, y1 - 0.1)
    ctx.lit.quad(W((u0 + u1) / 2, y1 + 0.32, v1 - 0.4), dirW(0, 1), 2.0, 0.55, ctx.rects.fotomaton!, 0)
    block(s.paper, PAINT.black, [u0 + 0.1, v1 - 0.5, u1 - 0.1, v1 - 0.4], y1, y1 + 0.62)
    ctx.lit.quad(W(u1, 1.3, (v0 + v1) / 2), dirW(1, 0), 0.2, 0.62, ctx.rects.strip!)
    return
  }
  if (id === 'cabina-proyector') {
    block(s.metal, PAINT.steel, r, y0, y1)
    // the projector: its body, the lamp house, the lens toward the port; the reel arms (the reels turn: ./spin)
    block(s.metal, PAINT.projector, [u0 + 0.1, v0 + 0.35, u1 - 0.15, v1 - 0.35], y1, y1 + 0.75)
    block(s.metal, PAINT.steel, [u0 + 0.25, v0 + 0.45, u0 + 0.75, v1 - 0.45], y1 + 0.75, y1 + 1.05)
    bar(s.metal, PAINT.steel, [u1 - 0.15, y1 + 0.45, (v0 + v1) / 2], [u1 + 0.25, y1 + 0.45, (v0 + v1) / 2], 0.22)
    for (const du of [0.35, 1.2]) bar(s.metal, PAINT.steel, [u0 + du, y1 + 0.75, (v0 + v1) / 2], [u0 + du, y1 + 1.25, (v0 + v1) / 2], 0.08)
    return
  }
  if (id.startsWith('cabina') || id === 'planta-alta-muro' || id === 'informes-panel' || id.startsWith('galeria2-pedestal') || id === 'galeria2-cinetica' || id === 'taller-estante') {
    block(s.paper, PAINT.gallery, r, y0, y1)
    if (id === 'taller-estante') for (let k = 0; k < 18; k++) shape(s.paper, BRIGHTS[k % 7]!, new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), [u0 - 0.12, y0 + 0.6 + Math.floor(k / 9) * 0.7, v0 + 0.4 + (k % 9) * 1.1])
    return
  }
  if (id === 'taller-tarima') {
    block(s.paper, PAINT.wood, r, y0, y1 - 0.08)
    return
  }
  if (id.startsWith('planta-alta-columna') || id === 'sala1-escenario') {
    block(id === 'sala1-escenario' ? s.paper : s.metal, id === 'sala1-escenario' ? PAINT.black : PAINT.steel, r, y0, y1)
    return
  }
  if (id === 'sala1-pantalla') {
    block(s.paper, PAINT.black, r, y0, y1)
    ctx.glow.quad(W(u0, 1.2 + 3.25, 1.65), dirW(-1, 0), 15.4, 6.45, ctx.rects.still1!)
    return
  }
  if (/^sala[123]-dintel/.test(id)) {
    block(s.paper, papersFor(r, id === 'sala1-dintel' ? [SALA1_IN] : [SALA2_IN, SALA3_IN], PAINT.acoustic, PAINT.plum), r, y0, y1)
    return
  }
  if (/^sala[123]-fila/.test(id)) {
    const paint = id.startsWith('sala1') ? PAINT.velvet : id.startsWith('sala2') ? PAINT.velvet2 : PAINT.velvet3
    const cs = seats(s, paint, u1, y0, v0, v1)
    ctx.rows.push({ id, front: u1, y: y0, seats: cs, dir: 1 })
    return
  }
  if (id.startsWith('teatro-fila')) {
    const cs = seats(s, PAINT.velvet, u0, y0, v0, v1, -1)
    ctx.rows.push({ id, front: u0, y: y0, seats: cs, dir: -1 })
    return
  }
  if (id === 'teatro-escenario' || id.startsWith('teatro-escalon')) {
    block(s.paper, { rest: PAINT.black, top: PAINT.oak }, r, y0, y1)
    return
  }
  if (id.startsWith('teatro-dintel')) {
    block(s.paper, papersFor(r, [TEATRO_IN], PAINT.acoustic, PAINT.indigo), r, y0, y1)
    return
  }
  if (/^ii?-dintel/.test(id)) {
    block(s.paper, PAINT.brick, r, y0, y1)
    return
  }
  block(s.paper, PAINT.gallery, r, y0, y1)
}

/** a part's pieces from the kit's massing, laid in one paper (or one per role) */
function laid(sh: Sheet, p: Part, paint: (role: string) => Paint) {
  for (const piece of piecesOf(p)) {
    sh.use(paint(piece.role), FRAME)
    const g = piece.geometry
    const n = g.index ? g.toNonIndexed() : g
    const pos = n.attributes.position as THREE.BufferAttribute
    for (let i = 0; i + 2 < pos.count; i += 3) sh.tri([pos.getX(i), pos.getY(i), pos.getZ(i)], [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)], [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)])
    if (n !== g) n.dispose()
    g.dispose()
  }
}

function drawDeck(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  if (p.id.endsWith('-piso')) {
    // the floor: its top and edges on the ground sheet (the stage's lawn round it)
    const pts = p.outline.map(([x, z]) => UV(x, z))
    const us = pts.map((q) => q[0])
    const vs = pts.map((q) => q[1])
    block(s.ground, PAINT.concrete, [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)], 0, p.y)
    return
  }
  if (p.id.startsWith('sala1-grada')) {
    // a tier: its carpeted top, its riser (with the aisles' step lights), its sides
    const k = Number(p.id.split('-').pop())
    const { u0, u1, y } = tierOf(k)
    const v0 = SALA.south + t + 0.05
    const v1 = SALA.north - t - 0.05
    // (its sides and back stand against Sala 1's walls: only its top and its riser show; the first tier's riser runs
    // down to the floor)
    block(s.paper, { rest: PAINT.black, top: PAINT.carpet }, [u0, v0, u1, v1], k === 1 ? FLOOR : y - TIER.rise, y, { skip: ['-u', '-v', '+v'] })
    for (const [a, b] of [[v0 + 0.15, SEAT_V[0] - 0.15], [SEAT_V[1] + 0.15, v1 - 0.15]]) block(s.glow, PAINT.lamp, [u1, a!, u1 + 0.03, b!], y - 0.06, y - 0.03)
    return
  }
  // the planta alta: its oak deck and its railings
  laid(s.paper, p, (role) => (role === 'accent' ? PAINT.rail : PAINT.oak))
}

// ── the furnishing ───────────────────────────────────────────────────────────────────────────────────────────────

interface Ctx {
  lit: Prints
  glow: Prints
  rects: Record<string, Rect>
  photos: Rect[]
  colour: Rect[]
  paintings: Rect[]
  posters: Rect[]
  canvases: Rect[]
  rows: { id: string; front: number; y: number; seats: number[]; dir: 1 | -1 }[]
  people: Person[]
}

/** a framed print on a face: the frame (3 cm out), the print 4 cm proud of it; on a plane u = at (facing ±u) or v = at */
function framed(s: Sheets, ctx: Ctx, plane: 'u' | 'v', at: number, dir: 1 | -1, a: number, y: number, w: number, h: number, r: Rect, { glow = false, frame = PAINT.frame } = {}) {
  const fw = w + 0.12
  const fh = h + 0.12
  const d = 0.04 * dir
  const R: R4 = plane === 'u' ? [Math.min(at, at + d), a - fw / 2, Math.max(at, at + d), a + fw / 2] : [a - fw / 2, Math.min(at, at + d), a + fw / 2, Math.max(at, at + d)]
  block(s.paper, frame, R, y - fh / 2, y + fh / 2, { bottom: true, skip: plane === 'u' ? (dir > 0 ? ['-u'] : ['+u']) : dir > 0 ? ['-v'] : ['+v'] })
  const c = plane === 'u' ? W(at + d, y, a) : W(a, y, at + d)
  ;(glow ? ctx.glow : ctx.lit).quad(c, plane === 'u' ? dirW(dir, 0) : dirW(0, dir), w, h, r)
}

/** a sign board flat on a face: its board 4 cm proud, the print on it */
function signOn(s: Sheets, ctx: Ctx, plane: 'u' | 'v', at: number, dir: 1 | -1, a: number, y: number, w: number, h: number, r: Rect) {
  framed(s, ctx, plane, at, dir, a, y, w, h, r, { frame: PAINT.black })
}

/** daylight windows on a skin wall's inner face (two storeys, the exterior's bays) at the bays' middles */
function windows(s: Sheets, plane: 'u' | 'v', at: number, dir: 1 | -1, centres: number[], rows: [number, number][] = [[1.0, 3.3], [5.0, 7.6]]) {
  for (const c of centres)
    for (const [y0, y1] of rows) {
      const d = 0.04 * dir
      pane(s.glow, PAINT.daylight, plane, at + d, c - 0.8, c + 0.8, y0, y1, dir)
      // the sill
      const R: R4 = plane === 'u' ? [Math.min(at, at + d * 3), c - 0.9, Math.max(at, at + d * 3), c + 0.9] : [c - 0.9, Math.min(at, at + d * 3), c + 0.9, Math.max(at, at + d * 3)]
      block(s.paper, PAINT.plinth, R, y0 - 0.12, y0, { bottom: true })
    }
}

/** papel picado on a cable between two columns (frame points at y): its cable, the flags under it */
function picado(s: Sheets, u: number, v0: number, v1: number, y: number, seed: number) {
  bar(s.metal, PAINT.rail, [u, y, v0], [u, y, v1], 0.03)
  const n = Math.floor((v1 - v0) / 0.55)
  for (let k = 0; k < n; k++) {
    const c = v0 + 0.3 + k * 0.55
    const sag = 0.25 * Math.sin((Math.PI * (c - v0)) / (v1 - v0))
    pane(s.paper, BRIGHTS[(k + seed) % BRIGHTS.length]!, 'u', u, c - 0.2, c + 0.2, y - 0.5 - sag, y - 0.02, 1)
  }
}

/** a planter's leaves: paper fronds round a stem */
function fronds(s: Sheets, [u, y, v]: V3, seed: number) {
  const r = rng(seed)
  bar(s.paper, PAINT.leaf, [u, y, v], [u, y + 0.9, v], 0.06)
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + r()
    const len = 0.6 + r() * 0.4
    const tip: V3 = [u + Math.cos(a) * len, y + 0.6 + r() * 0.8, v + Math.sin(a) * len]
    shape(s.paper, PAINT.leaf, new THREE.ConeGeometry(0.12, len * 1.2, 4).rotateZ(Math.PI / 2).translate(len * 0.6, 0, 0).rotateZ(0.5 + r() * 0.4), [u, y + 0.6 + r() * 0.5, v], -a)
    void tip
  }
}

/** an easel (three legs, the canvas on its ledge) at (u, v) facing `yaw` (frame radians, 0 → +u), the print on it */
function easel(s: Sheets, ctx: Ctx, u: number, v: number, toward: [number, number], r: Rect) {
  const du = toward[0] - u
  const dv = toward[1] - v
  const l = Math.hypot(du, dv)
  const f: [number, number] = [du / l, dv / l]
  const side: [number, number] = [-f[1], f[0]]
  const P = (a: number, b: number, y: number): V3 => [u + f[0] * a + side[0] * b, y, v + f[1] * a + side[1] * b]
  bar(s.paper, PAINT.easel, P(0.05, -0.35, FLOOR), P(0, -0.25, 1.75), 0.05)
  bar(s.paper, PAINT.easel, P(0.05, 0.35, FLOOR), P(0, 0.25, 1.75), 0.05)
  bar(s.paper, PAINT.easel, P(-0.6, 0, FLOOR), P(-0.02, 0, 1.6), 0.05)
  bar(s.paper, PAINT.easel, P(0.04, -0.4, 0.82), P(0.04, 0.4, 0.82), 0.06)
  // the canvas, facing the painter (away from the model)
  const c = P(-0.05, 0, 1.3)
  bar(s.paper, PAINT.cream, P(-0.02, -0.38, 1.3), P(-0.02, 0.38, 1.3), 0.95, 0.03)
  ctx.lit.quad(W(c[0], c[1], c[2]), dirW(-f[0], -f[1]), 0.72, 0.9, r, 0.02)
}

/** a textile sculpture on a plinth (Galería 2): soft stacked forms in bright stripes */
function textile(s: Sheets, u: number, v: number, y: number, seed: number) {
  const r = rng(seed)
  let h = y
  for (let k = 0; k < 4; k++) {
    const rad = 0.45 - k * 0.07 + r() * 0.08
    shape(s.paper, BRIGHTS[(seed + k) % 7]!, new THREE.SphereGeometry(rad, 8, 5).scale(1, 0.62, 1), [u + (r() - 0.5) * 0.15, h + rad * 0.55, v + (r() - 0.5) * 0.15])
    h += rad * 1.1
  }
  shape(s.paper, BRIGHTS[(seed + 5) % 7]!, new THREE.ConeGeometry(0.18, 0.6, 6), [u, h + 0.25, v])
}

// ── the roofs (ceilings) ─────────────────────────────────────────────────────────────────────────────────────────

/** the section's heights and each nave's aisles (as ../blueprint.ts) */
const SEC = { sEave: 10, sTop: 13, naveEave: 16, ridge: 19.8, nTop: 13.8, nEave: 12 }
const AISLES = { cda1: { s: 10.5, n: 6.5 }, cda2: { s: 10.7, n: 4.25 } }
const DROP = 0.4
const SHY = 0.02

function roof(s: Sheets, key: 'cda1' | 'cda2', cols: number[]) {
  const n = NAVES[key]
  const inner = key === 'cda1' ? I1 : I2
  const [u0, u1] = [inner.w, inner.e]
  const a = n.v - n.width / 2
  const e = n.v + n.width / 2
  const b = a + AISLES[key].s
  const c = e - AISLES[key].n
  const r = (b + c) / 2
  const vS = inner.s
  const vN = inner.n
  const yN = SEC.nTop - DROP - ((SEC.nTop - SEC.nEave) * (vN - c)) / (e - c)
  // the undersides: the south aisle, the nave's two slopes, the north aisle
  const under = (p: [number, number], q: [number, number]) => {
    s.roof.use(PAINT.roofUnder, FRAME).face([W(u0, p[1], p[0]), W(u1, p[1], p[0]), W(u1, q[1], q[0]), W(u0, q[1], q[0])], [0, -1, 0])
  }
  under([vS, LONG_H], [b, SEC.sTop - DROP])
  under([b, SEC.naveEave - DROP], [r, SEC.ridge - DROP])
  under([r, SEC.ridge - DROP], [c, SEC.naveEave - DROP])
  under([c, SEC.nTop - DROP], [vN, yN])
  // the clerestories: brick strips round the glass
  for (const [v, lo, g0, dir] of [[b, SEC.sTop - DROP, 13.25 - DROP, 1], [c, SEC.nTop - DROP, 14.1 - DROP, -1]] as const) {
    const hi = SEC.naveEave - DROP
    pane(s.roof, PAINT.brick, 'v', v, u0, u1, lo, g0, dir)
    pane(s.roof, PAINT.brick, 'v', v, u0, u1, 15.85 - DROP, hi, dir)
    pane(s.roofGlow, PAINT.daylight, 'v', v, u0, u1, g0, 15.85 - DROP, dir)
  }
  // the north wall's band over the cut, and the gables' tops over theirs
  pane(s.roof, PAINT.brick, 'v', vN, u0, u1, LONG_H, yN, -1)
  const gable: [number, number][] = [[vS, GABLE_H], [vN, GABLE_H], [vN, yN], [c, SEC.nTop - DROP], [c, SEC.naveEave - DROP], [r, SEC.ridge - DROP], [b, SEC.naveEave - DROP], [b, SEC.sTop - DROP], [vS, LONG_H]]
  const tris = THREE.ShapeUtils.triangulateShape(gable.map(([x, y]) => new THREE.Vector2(x, y)), [])
  for (const [u, dir] of [[u0, 1], [u1, -1]] as const) {
    s.roof.use(PAINT.brick, FRAME)
    for (const [i, j, k] of tris) s.roof.face([gable[i!]!, gable[j!]!, gable[k!]!].map(([v, y]) => W(u, y, v)), dirW(dir, 0))
  }
  // the arcades' girders, the columns up to them, the nave's trusses at the columns, two purlins a slope
  const steel = PAINT.steel
  const gb = SEC.sTop - DROP
  const gc = SEC.nTop - DROP
  block(s.roof, steel, [u0, b - 0.15, u1, b + 0.15], gb - 0.4, gb, { bottom: true })
  block(s.roof, steel, [u0, c - 0.15, u1, c + 0.15], gc - 0.4, gc, { bottom: true })
  const id = key === 'cda1' ? 'i' : 'ii'
  for (const p of PARTS) {
    const m = p.id.match(new RegExp(`^${id}-columna-([bc])-`))
    if (!m || p.kind !== 'box') continue
    const { r: R } = rectOf(p)
    block(s.roof, steel, R, LONG_H, (m[1] === 'b' ? gb : gc) - 0.4)
  }
  const yb = SEC.naveEave - DROP - 0.1
  const yr = SEC.ridge - DROP - 0.12
  for (const u of cols) {
    const top = (v: number) => (v < r ? yb + ((yr - yb) * (v - b)) / (r - b) : yb + ((yr - yb) * (c - v)) / (c - r))
    bar(s.roof, steel, [u, yb, b + SHY], [u, yb, c - SHY], 0.16)
    bar(s.roof, steel, [u, yb, b + SHY], [u, yr, r], 0.16)
    bar(s.roof, steel, [u, yr, r], [u, yb, c - SHY], 0.16)
    for (const f of [1 / 3, 2 / 3]) {
      for (const v of [b + (r - b) * f, c - (c - r) * f]) bar(s.roof, steel, [u, yb, v], [u, top(v), v], 0.1)
    }
    bar(s.roof, steel, [u, yb, b + (r - b) / 3], [u, top(b + ((r - b) * 2) / 3), b + ((r - b) * 2) / 3], 0.08)
    bar(s.roof, steel, [u, yb, c - (c - r) / 3], [u, top(c - ((c - r) * 2) / 3), c - ((c - r) * 2) / 3], 0.08)
    bar(s.roof, steel, [u, yb, r], [u, yr, r], 0.1)
  }
  for (const f of [0.35, 0.7]) {
    for (const v of [b + (r - b) * f, c - (c - r) * f]) {
      const y = (v < r ? SEC.naveEave + ((SEC.ridge - SEC.naveEave) * (v - b)) / (r - b) : SEC.naveEave + ((SEC.ridge - SEC.naveEave) * (c - v)) / (c - r)) - DROP - 0.12
      bar(s.roof, steel, [u0, y, v], [u1, y, v], 0.12)
    }
  }
}

// ── the turning things ───────────────────────────────────────────────────────────────────────────────────────────

/** a film reel: a disc in the u–y plane (its axis along v), spokes and a band of film */
function reel(sh: Sheet, [u, y, v]: V3, rad: number) {
  shape(sh, PAINT.grey, new THREE.CylinderGeometry(rad, rad, 0.05, 14).rotateX(Math.PI / 2), [u, y, v])
  shape(sh, PAINT.black, new THREE.CylinderGeometry(rad * 0.7, rad * 0.7, 0.07, 14).rotateX(Math.PI / 2), [u, y, v])
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    bar(sh, PAINT.cream, [u, y, v - 0.05], [u + Math.cos(a) * rad * 0.9, y + Math.sin(a) * rad * 0.9, v - 0.05], 0.06, 0.02)
    bar(sh, PAINT.cream, [u, y, v + 0.05], [u + Math.cos(a) * rad * 0.9, y + Math.sin(a) * rad * 0.9, v + 0.05], 0.06, 0.02)
  }
}

/** the lobby's seven-point star piñata (and its rope up to the papel picado's cable) */
function starPinata(sh: Sheet, [u, y, v]: V3, cable: number) {
  bar(sh, PAINT.rope, [u, y + 0.4, v], [u, cable, v], 0.03)
  shape(sh, PAINT.pink, new THREE.IcosahedronGeometry(0.48, 0), [u, y, v])
  const dirs: [number, number][] = []
  for (let k = 0; k < 6; k++) dirs.push([(k / 6) * Math.PI * 2, 0.15 * (k % 2 ? 1 : -1)])
  dirs.push([0, -Math.PI / 2])
  dirs.forEach(([az, el], k) => {
    const len = 0.75
    const g = new THREE.ConeGeometry(0.17, len, 6).translate(0, 0.45 + len / 2, 0)
    // tilt the cone (it points up) to its direction: down by (π/2 − el) toward +x, then about up by az
    g.rotateZ(-(Math.PI / 2 - el))
    shape(sh, BRIGHTS[k % BRIGHTS.length]!, g, [u, y, v], az)
    // the tassel at its tip
    // (the frame's yaw turns +u toward −v: shape's rotateY)
    const tip: V3 = [u + Math.cos(az) * Math.cos(el) * 1.2, y + Math.sin(el) * 1.2, v - Math.sin(az) * Math.cos(el) * 1.2]
    bar(sh, BRIGHTS[(k + 3) % 7]!, tip, [tip[0], tip[1] - 0.35, tip[2]], 0.05, 0.05)
  })
}

/** Galería 2's mobile: a mast on the plinth, three arms at three heights, bright shapes at their ends */
function mobile(sh: Sheet, [u, y, v]: V3) {
  bar(sh, PAINT.steel, [u, y, v], [u, y + 3.6, v], 0.08)
  const arms: [number, number, number][] = [[1.1, 1.6, 0], [2.4, 1.2, 2.1], [3.4, 0.9, 4.2]]
  arms.forEach(([h, len, az], k) => {
    const a: V3 = [u + Math.cos(az) * len, y + h, v + Math.sin(az) * len]
    const b: V3 = [u - Math.cos(az) * len, y + h, v - Math.sin(az) * len]
    bar(sh, PAINT.steel, a, b, 0.05)
    for (const [q, j] of [[a, 0], [b, 1]] as const) {
      bar(sh, PAINT.steel, q, [q[0], q[1] - 0.35, q[2]], 0.02)
      const geo = j ? new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12).rotateX(Math.PI / 2) : new THREE.ConeGeometry(0.34, 0.6, 3).rotateX(Math.PI / 2).scale(1, 1, 0.12)
      shape(sh, BRIGHTS[(k * 2 + j) % 7]!, geo, [q[0], q[1] - 0.68, q[2]], az + j)
    }
  })
}

/** the Taller's model stand: its turntable and the burro piñata on it */
function burroModel(sh: Sheet, [u, y, v]: V3) {
  shape(sh, PAINT.cream, new THREE.CylinderGeometry(0.85, 0.85, 0.08, 16), [u, y + 0.04, v])
  const b = y + 0.08
  // legs, body in fringed stripes, neck, head, ears, tail
  for (const [du, dv] of [[-0.35, -0.16], [-0.35, 0.16], [0.3, -0.16], [0.3, 0.16]]) block(sh, PAINT.orange, [u + du! - 0.06, v + dv! - 0.06, u + du! + 0.06, v + dv! + 0.06], b, b + 0.42)
  const bands = [PAINT.pink, PAINT.yellow, PAINT.blue, PAINT.green, PAINT.violet]
  bands.forEach((p, k) => block(sh, p, [u - 0.5, v - 0.24, u + 0.45, v + 0.24], b + 0.42 + k * 0.07, b + 0.49 + k * 0.07, { bottom: k === 0 }))
  bar(sh, PAINT.pink, [u + 0.32, b + 0.7, v], [u + 0.55, b + 1.1, v], 0.2)
  block(sh, PAINT.yellow, [u + 0.48, v - 0.13, u + 0.82, v + 0.13], b + 1.02, b + 1.24, { bottom: true })
  for (const dv of [-0.08, 0.08]) bar(sh, PAINT.blue, [u + 0.55, b + 1.22, v + dv], [u + 0.5, b + 1.55, v + dv * 1.6], 0.05, 0.09)
  bar(sh, PAINT.green, [u - 0.5, b + 0.68, v], [u - 0.72, b + 0.4, v], 0.06)
}

// ── people ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a person at a frame point, facing a frame direction */
const at = (u: number, v: number, y = FLOOR): V3 => W(u, y, v)
const yawTo = (du: number, dv: number) => facing(du, dv)

function crowd(ctx: Ctx) {
  const P = ctx.people
  let seed = 1
  const add = (u: number, v: number, du: number, dv: number, pose: Person['pose'] = 'stand', y = FLOOR, wave = false) => P.push({ at: at(u, v, y), yaw: yawTo(du, dv), seed: seed++, pose, wave })
  // the lobby: the taquilla's clerk and its queue, the dulcería's two and their customers, the bookseller, wanderers
  add(-76.75, -6.8, 0, 1)
  for (let k = 0; k < 5; k++) add(-76.75 + (k ? 0.3 * (k % 2) : 0), -4.4 + k * 0.85, 0, -1, k === 3 ? 'kid' : 'stand')
  add(-76.0, 8.4, 0, -1)
  add(-73.2, 8.4, 0, -1, 'stand', FLOOR, true)
  for (const [u, kid] of [[-76.5, false], [-75.6, true], [-72.8, false]] as const) add(u, 5.6, 0, 1, kid ? 'kid' : 'stand')
  add(-82.6, -13.0, 1, 0)
  add(-79.5, -11.5, 0, -1)
  for (const [u, v, du, dv, pose] of [[-67.5, 7.5, -1, -0.4, 'stand'], [-66.8, 8.2, -1, -1, 'kid'], [-71.2, -1.95, 0, 1, 'sit'], [-70.2, -1.95, 0, 1, 'sit'], [-70.6, 3.15, 0, -1, 'sit'], [-65.0, -6.0, 1, 0.3, 'stand'], [-64.2, -5.4, -1, 0, 'stand'], [-80.0, 11.0, 0, 1, 'stand'], [-69.0, 14.6, 0, 1, 'stand']] as const) {
    if (pose === 'sit') add(u, v, du, dv, 'sit', FLOOR + 0.45)
    else add(u, v, du, dv, pose)
  }
  add(-69.4, 0.6, 0, 1, 'kid', FLOOR, true)
  // the Fototeca: the guide, visitors at the partitions and the walls, upstairs
  add(-50.5, -12.6, 0, 1, 'stand', FLOOR, true)
  for (const [u, v, du, dv] of [[-57.5, -13.0, 0, -1], [-55.0, -12.8, 0, -1], [-48.0, -16.0, 0, 1], [-44.6, -6.0, -1, 0], [-59.8, -4.0, -1, 0], [-52.0, 15.6, 0, 1], [-47.5, 15.4, 0, 1], [-49.0, -10.6, 0, -1]] as const) add(u, v, du, dv)
  add(-56.2, -13.2, 0, -1, 'kid')
  for (const [u, v, du, dv] of [[-55.5, 11.2, 0, 1], [-52.0, 12.9, 0, -1], [-60.0, 15.7, 0, 1], [-48.0, 6.0, -1, -1]] as const) add(u, v, du, dv, 'stand', PA.y)
  add(-55.5, 7.25, 0, -1, 'sit', PA.y + 0.45)
  // the projectionist, at the projector
  add(-43.2, 5.6, 1, 0, 'stand', PA.y)
  // the corridors: the usher at Sala 1's door, people going in, a couple at the lightboxes
  add(-20.6, 12.6, 0, -1)
  for (const [u, v, du, dv, kid] of [[-24.0, 14.0, 1, 0, false], [-25.0, 14.6, 1, 0, true], [-33.0, 16.2, 0, 1, false], [-32.2, 16.3, 0, 1, false], [-36.0, -9.1, 1, 0, false]] as const) add(u, v, du, dv, kid ? 'kid' : 'stand')
  // the audiences: Sala 1 two-thirds full, Sala 2 and 3 a third
  const fill = { sala1: 0.55, sala2: 0.35, sala3: 0.3, teatr: 0.22 } as const
  const r = rng(7)
  for (const row of ctx.rows) {
    const key = row.id.slice(0, 5) as keyof typeof fill
    for (const c of row.seats) if (r() < fill[key]) P.push({ at: at(row.front - row.dir * 0.36, c, row.y + 0.48), yaw: yawTo(row.dir, 0), seed: seed++, pose: 'sit', wave: r() < 0.03 })
  }
  // the Teatro's rehearsal: dancers on the stage, the director in the front row's aisle
  for (const [u, v, wave] of [[42.2, 8.5, true], [43.4, 10.4, false], [42.0, 12.6, true], [43.6, 14.2, true], [41.6, 10.9, false]] as const) add(u, v, 1, 0, 'stand', FLOOR + TEATRO.stageH, wave)
  add(46.8, 3.8, -1, 0.4)
  // CdA II: the desk's clerk, visitors at the paintings and the sculptures, the class at its easels, the children's table
  add(61.0, -9.2, 0, -1)
  for (const [u, v, du, dv, kid] of [[61.5, -12.0, 0, 1, false], [62.4, -12.6, 0, 1, true], [24.0, 3.4, 0, -1, false], [28.0, 3.5, 0, -1, false], [29.0, 3.3, 0, -1, true], [22.0, 0.8, 0, 1, false], [27.8, -8.0, -1, 0, false], [32.4, 10.5, -1, 0, false], [20.8, 11.0, -1, 0, false], [34.0, -11.2, 0, 1, false], [42.6, -12.0, -1, 0, false], [51.5, -12.5, 1, 0, true], [45.2, -9.8, 1, 1, false], [48.6, -10.0, -1, 1, true], [42.0, 0.0, 0, -1, false], [52.0, 0.4, 0, -1, false], [55.0, -4.0, 0, 1, false], [56.4, -3.6, -1, 1, true], [35.0, 15.0, 0, 1, false], [24.0, -14.0, 0, -1, false]] as const) add(u, v, du, dv, kid ? 'kid' : 'stand')
  add(23.7, -1.35, 0, 1, 'sit', FLOOR + 0.45)
  add(33.3, -7.35, 0, -1, 'sit', FLOOR + 0.45)
  for (const [u, v, kid] of [[71.6, -9.6, true], [72.8, -9.6, true], [74.0, -9.6, true], [72.2, -12.0, true], [73.6, -12.0, false]] as const) add(u, v, 0, v > -11 ? -1 : 1, kid ? 'kid' : 'stand')
  add(75.0, 10.3, 0, -1)
  add(77.0, 7.3, 0, 1, 'stand', FLOOR, true)
  add(73.5, 7.3, 0, 1, 'kid')
}

// ── the build ────────────────────────────────────────────────────────────────────────────────────────────────────

export function build(): InteriorBuilt {
  for (const p of checkInterior(PARTS)) console.warn(`[artes interior] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), ground: new Sheet(), inlay: new Sheet(), glass: new Sheet(), glow: new Sheet(), roof: new Sheet(), roofGlow: new Sheet(), lid1: new Sheet(), lid23: new Sheet(), lidT: new Sheet() }
  for (const sh of Object.values(s)) sh.tag(0, 'white')

  // the prints, tallest first (the atlas packs them in shelves)
  const atlas = new Atlas(2048, 3072)
  const rects: Record<string, Rect> = {}
  rects.still1 = atlas.add(1280, 536, still('burro'))
  rects.still2 = atlas.add(640, 268, still('zorro'))
  rects.still3 = atlas.add(640, 268, still('colibri'))
  rects.telon = atlas.add(768, 320, backdrop)
  const posters = Array.from({ length: POSTER_COUNT }, (_, i) => atlas.add(224, 336, poster(i)))
  rects.menu = atlas.add(384, 256, menu)
  rects.loteria = atlas.add(128, 192, loteria)
  rects.strip = atlas.add(64, 192, strip)
  const paintings = Array.from({ length: 12 }, (_, i) => atlas.add(224, 168, painting(i)))
  const canvases = Array.from({ length: 7 }, (_, i) => atlas.add(128, 160, canvasWip(i)))
  const photos = Array.from({ length: 30 }, (_, i) => atlas.add(150, 118, photo(i + 1, i % 3 === 0 ? 'bw' : 'sepia')))
  const colour = Array.from({ length: 10 }, (_, i) => atlas.add(150, 118, photo(i, 'color')))
  const SIGNS: [string, string, number, number, Parameters<typeof sign>[1]?][] = [
    ['cineteca', 'CINETECA NUEVO LEÓN', 640, 96, { sub: '“ALEJANDRA RANGEL HINOJOSA” · CONARTE', board: '#b3304f' }],
    ['fototeca', 'FOTOTECA NUEVO LEÓN', 448, 80, { board: '#2e3034' }],
    ['taquilla', 'TAQUILLA', 448, 64, { board: '#1a6f6b' }],
    ['libreria', 'LIBRERÍA', 256, 64, { board: '#2e3034' }],
    ['sala1', 'SALA 1', 256, 80, { board: '#6d3550' }],
    ['sala2', 'SALA 2', 192, 64, { board: '#6d3550' }],
    ['sala3', 'SALA 3', 192, 64, { board: '#6d3550' }],
    ['plantaAlta', 'PLANTA ALTA ↑', 288, 64, { board: '#2e3034' }],
    ['proyectos', 'SALA DE PROYECTOS', 384, 64, { board: '#f1ede4', ink: '#2e3034' }],
    ['concurso', 'CONCURSO DE FOTOGRAFÍA NUEVO LEÓN', 512, 64, { board: '#f1ede4', ink: '#2e3034' }],
    ['fotomaton', 'FOTOMATÓN', 320, 88, { board: '#e2423b', ink: '#fff6dc', line: false }],
    ['cabina', 'CABINA · 35 mm', 288, 64, { board: '#2e3034' }],
    ['nave2', 'CENTRO DE LAS ARTES', 512, 112, { sub: 'NAVE II · GALERÍAS · TALLERES · CONARTE', board: '#e0622b' }],
    ['informes', 'INFORMES', 256, 56, { board: '#2e3034' }],
    ['galeria1', 'GALERÍA 1 · PAISAJES DEL NORESTE', 512, 64, { board: '#f1ede4', ink: '#2e3034' }],
    ['galeria2', 'GALERÍA 2 · ESCULTURA TEXTIL', 512, 64, { board: '#f1ede4', ink: '#2e3034' }],
    ['taller', 'TALLER', 256, 72, { board: '#3fb56a', ink: '#fff' }],
    ['teatro', 'TEATRO DE LAS ARTES', 512, 88, { sub: 'CONARTE · 348 BUTACAS', board: '#2a2a5a' }],
    ['salida', 'SALIDA', 160, 48, { board: '#1f8f4a', ink: '#fff' }],
  ]
  for (const [k, text, w, h, o] of SIGNS) rects[k] = atlas.add(w, h, sign(text, o))
  const ctx: Ctx = { lit: new Prints(), glow: new Prints(), rects, photos, colour, paintings, posters, canvases, rows: [], people: [] }

  // ── the parts ──
  for (const p of PARTS) {
    if (p.kind === 'wall') drawWall(s, p)
    else if (p.kind === 'box') drawBox(s, p, ctx)
    else if (p.kind === 'deck') drawDeck(s, p)
    else if (p.kind === 'stair') laid(s.metal, p, (role) => (role === 'accent' ? PAINT.rail : PAINT.steel))
    else if (p.kind === 'vessel') {
      if (p.id === 'taller-chimenea') laid(s.paper, p, () => PAINT.chimney)
      else {
        laid(s.paper, p, () => PAINT.pot)
        const [u, v] = UV(p.at[0], p.at[2])
        fronds(s, [u, FLOOR + 0.62, v], u * 3 + v)
      }
    }
  }

  // ── the floors' inlays (4 cm proud, their own depth layer): the lobby's terracotta bands, the Fototeca's oak, the
  // cinemas' and corridors' carpet, the Taller's splashed concrete, Galería 2's bands ──
  const y4 = FLOOR + 0.04
  const lobby: R4 = [I1.w, I1.s, -62, I1.n]
  for (let u = lobby[0] + 3.4; u < lobby[2] - 0.5; u += 3.6) flat(s.inlay, PAINT.band, [u, lobby[1], u + 0.25, lobby[3]], y4)
  for (let v = lobby[1] + 3.2; v < lobby[3] - 0.5; v += 3.6) {
    let u = lobby[0]
    for (let x = lobby[0] + 3.4; x <= lobby[2]; x += 3.6) {
      if (x > lobby[2] - 0.5) break
      flat(s.inlay, PAINT.band, [u, v, x, v + 0.25], y4)
      u = x + 0.25
    }
    flat(s.inlay, PAINT.band, [u, v, lobby[2], v + 0.25], y4)
  }
  flat(s.inlay, PAINT.oak, [-62, I1.s, SALA.west - t, I1.n], y4)
  flat(s.inlay, PAINT.carpet, [SALA.west - t, SALA.north + t, I1.e, I1.n], y4)
  flat(s.inlay, PAINT.carpet, [SALA.west - t, SALA.aisle + t, I1.e, SALA.south - t], y4)
  flat(s.inlay, PAINT.carpet, [TIER.front, SALA.south + t, STAGE_U, SALA.north - t], y4)
  flat(s.inlay, PAINT.carpet, [SALA.west + t, I1.s, SALA.mid - t, SALA.aisle - t], y4)
  flat(s.inlay, PAINT.carpet, [SALA.mid + t, I1.s, I1.e, SALA.aisle - t], y4)
  flat(s.inlay, PAINT.splash, [TALLER.u + 0.125, I2.s, I2.e, I2.n], y4)
  for (let v = I2.s + 3; v < I2.n - 1; v += 4) flat(s.inlay, PAINT.band, [42, v, TALLER.u - 0.125, v + 0.25], y4)

  // ── the lobby ──
  // the doors' glass leaves, swung open into the lobby
  for (const [v, k] of [[DOOR1.v0, 1], [DOOR1.v1, -1]] as const) block(s.glass, PAINT.window, [I1.w + 0.05, v + (k > 0 ? 0.15 : -0.2), I1.w + 1.25, v + (k > 0 ? 0.2 : -0.15)], FLOOR, 3.5)
  signOn(s, ctx, 'u', I1.w, 1, MID1, 4.4, 1.5, 0.45, rects.salida!)
  // the signs: the taquilla's, the bookshop's, the Cineteca's over the way through, the Fototeca's
  ctx.lit.quad(W(-76.75, 2.75, -5.0), dirW(0, 1), 3.2, 0.45, rects.taquilla!)
  signOn(s, ctx, 'u', I1.w, 1, -13.0, 2.75, 2.6, 0.65, rects.libreria!)
  signOn(s, ctx, 'u', SALA.west - t, -1, -2.5, 7.4, 9.0, 1.35, rects.cineteca!)
  signOn(s, ctx, 'u', -61.1, -1, -5.0, 2.65, 4.4, 0.78, rects.fototeca!)
  // the lightbox posters on the north wall and the south wall
  for (const [k, u] of [-79.0, -71.0, -66.0].entries()) framed(s, ctx, 'v', I1.n, -1, u, 2.4, 1.4, 2.1, posters[k]!, { glow: true })
  for (const [k, u] of [-70.4, -63.4].entries()) framed(s, ctx, 'v', I1.s, 1, u, 2.4, 1.4, 2.1, posters[k + 3]!, { glow: true })
  windows(s, 'v', I1.s, 1, [-73.9, -66.9, -59.9, -52.9])
  windows(s, 'v', I1.n, -1, [-80.9, -73.9, -59.9, -52.9, -45.9])
  windows(s, 'v', I1.n, -1, [-66.9], [[5.0, 7.6]])
  windows(s, 'v', I2.s, 1, [17.9, 24.9, 31.9, 38.9, 45.9, 52.9, 70.4, 77.4])
  windows(s, 'v', I2.n, -1, [17.9, 24.9, 31.9, 38.9, 73.9, 80.9])
  // the papel picado across the lobby, column to column, and the star piñata on the middle cable
  for (const [k, u] of [-77.4, -70.4, -63.4].entries()) picado(s, u, COLS.cda1.b + 0.2, COLS.cda1.c - 0.2, 8.0, k * 2)
  // pendant globes on the columns
  for (const u of [-77.4, -70.4, -63.4]) for (const v of [COLS.cda1.b, COLS.cda1.c]) {
    const d = v < 0 ? 1 : -1
    bar(s.metal, PAINT.steel, [u, 3.4, v + d * 0.2], [u, 3.4, v + d * 0.55], 0.05)
    shape(s.glow, PAINT.lamp, new THREE.IcosahedronGeometry(0.22, 1), [u, 3.4, v + d * 0.7])
  }

  // ── the Fototeca ──
  const ph = (r: Rect[], k: number) => r[k % r.length]!
  let pk = 0
  const partition = (u0: number, u1: number, v: number, list: Rect[]) => {
    const n = Math.max(1, Math.floor((u1 - u0) / 2.1))
    for (let k = 0; k < n; k++) {
      const u = u0 + ((u1 - u0) * (k + 0.5)) / n
      framed(s, ctx, 'v', v + 0.1, 1, u, 1.65, 0.9, 0.7, ph(list, pk++))
      framed(s, ctx, 'v', v - 0.1, -1, u, 1.65, 0.9, 0.7, ph(list, pk++))
    }
  }
  const partitionV = (v0: number, v1: number, u: number, list: Rect[], skip: (v: number) => boolean = () => false) => {
    const n = Math.max(1, Math.floor((v1 - v0) / 2.1))
    for (let k = 0; k < n; k++) {
      const v = v0 + ((v1 - v0) * (k + 0.5)) / n
      if (!skip(v)) framed(s, ctx, 'u', u - 0.1, -1, v, 1.65, 0.9, 0.7, ph(list, pk++))
      framed(s, ctx, 'u', u + 0.1, 1, v, 1.65, 0.9, 0.7, ph(list, pk++))
    }
  }
  partition(-60.5, -51.5, -14.5, photos)
  partition(-49.5, -42.0, -14.5, photos)
  partitionV(-9.5, -1.5, -46.0, photos)
  partitionV(-9.0, -1.0, -61.0, photos, (v) => v < -2.5 && v > -7.5)
  for (const u of [-56.4, -49.4]) framed(s, ctx, 'v', I1.s, 1, u, 1.8, 0.9, 0.7, ph(photos, pk++))
  for (const u of [-56.4, -49.4, -42.9]) framed(s, ctx, 'v', I1.n, -1, u, 1.9, 0.9, 0.7, ph(colour, pk++))
  signOn(s, ctx, 'v', I1.n, -1, -52.9, 3.75, 3.6, 0.6, rects.proyectos!)
  // upstairs: the contest's colour prints on the partition and the north wall
  let ck = 0
  for (const u of [-56.6, -54.0, -51.4]) {
    framed(s, ctx, 'v', 12.2, 1, u, PA.y + 1.6, 0.9, 0.7, ph(colour, ck++))
    framed(s, ctx, 'v', 12.0, -1, u, PA.y + 1.6, 0.9, 0.7, ph(colour, ck++))
  }
  for (const u of [-56.4, -49.4]) framed(s, ctx, 'v', I1.n, -1, u, PA.y + 1.6, 0.9, 0.7, ph(colour, ck++))
  signOn(s, ctx, 'v', 12.2, 1, -54.0, PA.y + 2.55, 4.6, 0.4, rects.concurso!)
  // (hung under the planta alta's edge, west of the stair's head)
  signOn(s, ctx, 'v', PA.v0, -1, STAIR_PA.u - 3.0, PA.y - PA.thick - 0.24, 1.8, 0.4, rects.plantaAlta!)
  // the Lotería card on the bench, and the booth's sign over its door
  ctx.lit.quad(W(-54.0, FLOOR + 0.452, -8.35), [0, 1, 0], 0.3, 0.45, rects.loteria!, 0.004, dirW(-1, 0))
  signOn(s, ctx, 'u', BOOTH.u0, -1, 7.6, PA.y + 2.2, 1.6, 0.36, rects.cabina!)

  // ── the cinemas ──
  // Sala 1's door sign, the lightboxes of the north corridor, Sala 2 and 3's door signs, their screens
  signOn(s, ctx, 'v', SALA.north + t, 1, (SALA_DOORS.s1[0] + SALA_DOORS.s1[1]) / 2, 3.3, 1.8, 0.56, rects.sala1!)
  for (const [k, u] of [-36.9, -31.9, -26.9, -16.9].entries()) framed(s, ctx, 'v', I1.n, -1, u, 2.3, 1.4, 2.1, posters[(k + 1) % posters.length]!, { glow: true })
  signOn(s, ctx, 'v', SALA.aisle + t, 1, (SALA_DOORS.s2[0] + SALA_DOORS.s2[1]) / 2, 3.2, 1.4, 0.46, rects.sala2!)
  signOn(s, ctx, 'v', SALA.aisle + t, 1, (SALA_DOORS.s3[0] + SALA_DOORS.s3[1]) / 2, 3.2, 1.4, 0.46, rects.sala3!)
  framed(s, ctx, 'u', SALA.mid - t, -1, -15.9, 3.3, 6.8, 2.85, rects.still2!, { glow: true, frame: PAINT.black })
  framed(s, ctx, 'u', I1.e - 0.04, -1, -15.9, 3.3, 6.8, 2.85, rects.still3!, { glow: true, frame: PAINT.black })
  // the skin's brick behind the cinemas' rooms, faced in their acoustic panels (4 cm proud)
  pane(s.paper, PAINT.acoustic, 'u', I1.e - 0.04, SALA.south + t, SALA.north - t, 0, SALA1_H, -1)
  pane(s.paper, PAINT.acoustic, 'u', I1.e - 0.04, I1.s, SALA.aisle - t, 0, SALA23_H, -1)
  pane(s.paper, PAINT.acoustic, 'v', I1.s + 0.04, SALA.west + t, SALA.mid - t, 0, SALA23_H, 1)
  pane(s.paper, PAINT.acoustic, 'v', I1.s + 0.04, SALA.mid + t, I1.e, 0, SALA23_H, 1)
  // the lids
  block(s.lid1, PAINT.lid, [SALA.west - t, SALA.south - t, I1.e, SALA.north + t], SALA1_H, SALA1_H + 0.2, { bottom: true })
  block(s.lid23, PAINT.lid, [SALA.west - t, I1.s, I1.e, SALA.aisle + t], SALA23_H, SALA23_H + 0.15, { bottom: true })
  // the house lights under them, dimmed
  for (let u = -37; u < -16; u += 5) for (const v of [-4, 2, 8]) block(s.glow, PAINT.lamp, [u, v, u + 0.5, v + 0.5], SALA1_H - 0.06, SALA1_H, { bottom: true })

  // ── CdA II ──
  const T = TEATRO
  signOn(s, ctx, 'v', -8.4, -1, 61.0, 2.4, 6.4, 1.4, rects.nave2!)
  ctx.lit.quad(W(61.0, 0.75, -10.6), dirW(0, -1), 2.2, 0.48, rects.informes!)
  signOn(s, ctx, 'v', 2.0 - 0.125, -1, 28.0, 3.25, 6.0, 0.6, rects.galeria1!)
  signOn(s, ctx, 'v', T.s - t, -1, 45.5, 4.6, 6.0, 0.6, rects.galeria2!)
  signOn(s, ctx, 'v', T.s - t, -1, 56.5, 4.6, 6.0, 1.0, rects.teatro!)
  signOn(s, ctx, 'u', TALLER.u - 0.125, -1, TALLER.door[0] - 1.0, 3.0, 1.6, 0.45, rects.taller!)
  // Galería 1's paintings on its partitions and the west gable
  let gk = 0
  const paint = () => paintings[gk++ % paintings.length]!
  const alongU = (u0: number, u1: number, v: number, th: number) => {
    const n = Math.floor((u1 - u0) / 3.6)
    for (let k = 0; k < n; k++) for (const d of [-1, 1] as const) framed(s, ctx, 'v', v + (d * th) / 2, d, u0 + ((u1 - u0) * (k + 0.5)) / n, 1.75, 1.6, 1.2, paint())
  }
  const alongV = (v0: number, v1: number, u: number, th: number) => {
    const n = Math.floor((v1 - v0) / 3.4)
    for (let k = 0; k < n; k++) for (const d of [-1, 1] as const) framed(s, ctx, 'u', u + (d * th) / 2, d, v0 + ((v1 - v0) * (k + 0.5)) / n, 1.75, 1.6, 1.2, paint())
  }
  alongU(19.0, 37.0, 2.0, 0.25)
  alongU(31.0, 37.0, -10.0, 0.25)
  alongV(-12.5, -4.0, 27.0, 0.25)
  alongV(7.0, 14.0, 31.0, 0.25)
  alongV(8.0, 15.0, 19.5, 0.25)
  for (const v of [-9.0, 1.65, 12.0]) framed(s, ctx, 'u', I2.w, 1, v, 2.6, 3.2, 2.4, paint())
  // the Teatro: its backdrop, the proscenium's header and red curtains, the lighting bar and its lamps, the lid
  const tw = T.w + t
  ctx.lit.quad(W(tw, 4.4, 10.9), dirW(1, 0), 12.6, 5.25, rects.telon!)
  block(s.paper, PAINT.black, [T.stage - 0.5, T.s + t, T.stage - 0.1, I2.n], 6.3, T.h)
  for (const [a0, a1] of [[4.0, 5.8], [16.0, 17.8]]) for (let k = 0; k < 6; k++) {
    const v = a0! + (k * (a1! - a0!)) / 6
    block(s.paper, PAINT.velvet, [T.stage - 0.45 + (k % 2) * 0.08, v, T.stage - 0.25 + (k % 2) * 0.08, v + (a1! - a0!) / 6 + 0.02], FLOOR + T.stageH, 6.3)
  }
  block(s.paper, PAINT.velvet, [T.stage - 0.14, T.s + t, T.stage - 0.04, I2.n], 5.7, 6.4, { bottom: true })
  bar(s.metal, PAINT.steel, [T.stage + 2.0, 7.0, T.s + t], [T.stage + 2.0, 7.0, I2.n], 0.12)
  for (let v = 5.0; v < 17.5; v += 2.0) {
    bar(s.metal, PAINT.steel, [T.stage + 2.0, 7.0, v], [T.stage + 2.0, 6.65, v], 0.04)
    block(s.glow, PAINT.lamp, [T.stage + 1.85, v - 0.15, T.stage + 2.15, v + 0.15], 6.35, 6.65, { bottom: true })
  }
  pane(s.paper, PAINT.acoustic, 'v', I2.n - 0.04, T.w + t, T.e - t, 0, T.h, -1)
  block(s.lidT, PAINT.lid, [T.w - t, T.s - t, T.e + t, I2.n], T.h, T.h + 0.15, { bottom: true })
  // the children's drawings pinned on the Taller's side of the Teatro's wall
  for (let k = 0; k < 6; k++) ctx.lit.quad(W(T.e + t, 1.5 + (k % 2) * 0.7, 5.0 + k * 2.2), dirW(1, 0), 0.5, 0.62, canvases[k % canvases.length]!, 0.02)
  // Galería 2's textile sculptures on their plinths
  for (const [k, [u, v]] of ([[41.0, -12.0], [53.0, -12.5], [41.0, -1.5], [53.5, -1.5]] as [number, number][]).entries()) textile(s, u, v, FLOOR + 0.6, k * 3 + 1)
  // the Taller's easels round the model stand, the canvases on them
  const easels: [number, number][] = [[76.04, 1.0], [75.5, -1.0], [76.04, -3.0], [78.13, 2.76], [80.87, 2.76], [78.13, -4.76], [80.87, -4.76]]
  easels.forEach(([u, v], k) => {
    easel(s, ctx, u, v, MODEL, canvases[k]!)
    const du = u - MODEL[0]
    const dv = v - MODEL[1]
    const l = Math.hypot(du, dv)
    ctx.people.push({ at: at(u + (du / l) * 0.9, v + (dv / l) * 0.9), yaw: yawTo(-du, -dv), seed: 200 + k, pose: k % 3 === 2 ? 'kid' : 'stand', wave: k === 4 })
  })

  // ── the roofs ──
  roof(s, 'cda1', [-77.4, -70.4, -63.4, -56.4, -49.4, -42.4, -35.4, -28.4, -21.4])
  roof(s, 'cda2', [21.4, 28.4, 35.4, 42.4, 49.4, 56.4, 63.4, 70.4, 77.4])

  // ── the turning things ──
  const spins: Mesh[] = []
  const turning = (draw: (sh: Sheet) => void, spin: Spin, mat: THREE.Material = mosaicMaterial()) => {
    const sh = new Sheet()
    sh.tag(0, 'accent')
    draw(sh)
    spins.push({ geometry: sh.build(), material: mat, spin })
  }
  const pr = rectOf(PARTS.find((p) => p.id === 'cabina-proyector') as Extract<Part, { kind: 'box' }>)
  const pv = (pr.r[1] + pr.r[3]) / 2
  const vAxis = dirW(0, 1)
  for (const du of [0.35, 1.2]) {
    const c: V3 = [pr.r[0] + du, pr.y1 + 1.6, pv]
    turning((sh) => reel(sh, c, 0.4), { pivot: W(...c), axis: vAxis, rate: du < 1 ? -2.2 : -2.2 })
  }
  const star: V3 = [-70.4, 3.4, MID1]
  turning((sh) => starPinata(sh, star, 8.0), { pivot: W(star[0], 0, star[2]), axis: [0, 1, 0], rate: (Math.PI * 2) / 14 })
  const kin: V3 = [KINETIC[0], FLOOR + 0.5, KINETIC[1]]
  turning((sh) => mobile(sh, kin), { pivot: W(kin[0], 0, kin[2]), axis: [0, 1, 0], rate: (Math.PI * 2) / 22 })
  const mod: V3 = [MODEL[0], FLOOR + 0.32, MODEL[1]]
  turning((sh) => burroModel(sh, mod), { pivot: W(mod[0], 0, mod[2]), axis: [0, 1, 0], rate: (Math.PI * 2) / 30 })

  // the projector's beam, from the lens through the port to the screen
  const lens = W(SALA.west - 0.75, pr.y1 + 0.45, pv)
  const sc = [[-6.05, 1.25], [9.35, 1.25], [9.35, 7.7], [-6.05, 7.7]].map(([v, y]) => W(I1.e - 0.55, y!, v!))
  const beamPos: number[] = []
  for (let k = 0; k < 4; k++) beamPos.push(...lens, ...sc[k]!, ...sc[(k + 1) % 4]!)
  const beam = new THREE.BufferGeometry()
  beam.setAttribute('position', new THREE.Float32BufferAttribute(beamPos, 3))
  beam.computeVertexNormals()

  // ── the people ──
  crowd(ctx)

  // ── the meshes ──
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const glowMat = () => Object.assign(mosaicMaterial({ grid: true }), { emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.55 })
  const tex = atlas.texture()
  const meshes: Mesh[] = []
  let triangles = 0
  const push = (m: Mesh) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  for (const [sheet, material, ceiling] of [
    [s.paper, mosaicMaterial(), undefined],
    [s.metal, mosaicMaterial({ grid: true }), undefined],
    [s.ground, layer(1), undefined],
    [s.inlay, layer(2), undefined],
    [s.glass, mosaicMaterial({ glass: true }), undefined],
    [s.glow, glowMat(), undefined],
    [s.roof, mosaicMaterial(), LONG_H],
    [s.roofGlow, glowMat(), LONG_H],
    [s.lid1, mosaicMaterial(), SALA1_H],
    [s.lid23, mosaicMaterial(), SALA23_H],
    [s.lidT, mosaicMaterial(), TEATRO.h],
  ] as const) {
    if (!sheet.triangles) continue
    push({ geometry: sheet.build(), material, ...(ceiling !== undefined ? { ceiling } : {}) })
  }
  push({ geometry: ctx.lit.build(), material: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) })
  push({ geometry: ctx.glow.build(), material: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) })
  push({ geometry: peopleGeometry(ctx.people), material: peopleMaterial() })
  push({ geometry: beam, material: new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) })
  for (const m of spins) push(m)
  return { meshes, triangles: Math.round(triangles) }
}
