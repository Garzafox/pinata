// PROTOTYPE — Cintermex's interior: what's on in the other halls and rooms (./plan.ts), drawn round their parts
// (./blueprint), lean (cheap fills: flat strips of mosaic, crowds near the doors): Sala B's card tournament, Sala C's
// set-up for tomorrow's expo (crates, forklifts, half-built booths), Sala D's concert, Sala E's giant piñatas, Sala F's
// volleyball, the south aisle, Sala H's bazaar and Sala G's graduation; on the convention centre's ground floor salas
// MTY 400 (a press conference) and VIP and salones 101–108 (workshops and meetings); upstairs the Magno Salón's gala
// dinner, the Gran Salón's congress, salones México (a talk), E.U.A. (a piñata workshop) and Canadá (a board meeting)
// and the Vestíbulo 3 foyer's coffee break. Each hall's ceiling (its space frame, its lights, what hangs from it) goes
// on its ceiling sheet, hidden from above.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V2, V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import type { Person } from '../../interior/people'
import { FACING, N } from '../info'
import {
  AISLE, ARC, BAZAR, CANCHA, CEIL_100, CEIL_2N, CEIL_AISLE, CEIL_BF, CEIL_GH, CEIL_MTY, CONCIERTO, CONV_E, FLOOR, FLOOR_CONV, GAL, GH, GIGANTES, GRADUACION,
  HALLS, HALLS_N, MONTAJE, MTY, N2, PISO2, S100, TORNEO,
} from './plan'
import { EU, EV, PROUD, UP, YAW, add, ball, block, flat, lathe, neg, picado, rightOf, rng, rod, upright } from './lay'
import { BOOTH_WALLS, PAINT, TISSUE } from './paint'
import type { Prints } from './prints'

export interface UseSheets {
  paper: Sheet
  trim: Sheet
  inlay: Sheet
  decal: Sheet
  /** the ceilings: halls B–F; the aisle, H and G; the convention centre's ground-floor rooms; the second level */
  bf: Sheet
  gh: Sheet
  rooms: Sheet
  n2: Sheet
}

const hall = (k: string) => HALLS.find((h) => h.key === k)!
const tissue = (k: number) => TISSUE[((Math.round(k) % TISSUE.length) + TISSUE.length) % TISSUE.length]!
/** people standing in a loose knot round (u, v), facing (fu, fv) */
function knot(people: Person[], r: () => number, y: number, cu: number, cv: number, k: number, su: number, sv: number, face: V2, seed: number, wave = 0.08) {
  for (let j = 0; j < k; j++) people.push({ at: N(cu + (r() - 0.5) * su, y, cv + (r() - 0.5) * sv), yaw: FACING(face[0] + (r() - 0.5) * 0.4, face[1]), seed: seed + j, pose: r() < 0.15 ? 'kid' : 'stand', wave: r() < wave })
}
/** people seated along a row of seats (a bench whose top is y), facing (fu, fv), some places empty */
function seated(people: Person[], r: () => number, y: number, u0: number, u1: number, v: number, face: V2, fill: number, seed: number, alongV = false) {
  for (let s = u0 + 0.35; s < u1 - 0.2; s += 0.62) if (r() < fill) people.push({ at: alongV ? N(v, y, s) : N(s, y, v), yaw: FACING(...face), seed: seed + Math.round(s * 3), pose: 'sit', wave: r() < 0.04 })
}
/** a hall's ceiling: the space frame's bottom chords both ways, a light panel in every other bay */
function frame(s: Sheet, u0: number, u1: number, v0: number, v1: number, y: number, step = 6) {
  for (let u = u0 + step; u < u1 - 0.5; u += step) rod(s, PAINT.frame, [u, y - 0.6, v0], [u, y - 0.6, v1], 0.14)
  for (let v = v0 + step; v < v1 - 0.5; v += step) rod(s, PAINT.frame, [u0, y - 0.6, v], [u1, y - 0.6, v], 0.14)
  for (let u = u0 + step; u < u1 - step; u += step * 2) for (let v = v0 + step; v < v1 - step; v += step * 2) flat(s, PAINT.lightPanel, u + 0.6, v + 0.6, u + step - 0.6, v + step - 0.6, y - 0.04, true)
}
/** a room's ceiling lights: square panels on a grid, just under it */
function lights(s: Sheet, u0: number, u1: number, v0: number, v1: number, y: number, step = 5) {
  for (let u = u0 + step / 2; u < u1; u += step) for (let v = v0 + step / 2; v < v1; v += step) flat(s, PAINT.lightPanel, u - 0.6, v - 0.6, u + 0.6, v + 0.6, y - 0.04, true)
}
/** a print on a wall facing (du, dv), its centre at (u, y, v) on the wall's face */
const onWall = (prints: Prints, p: Parameters<Prints['quad']>[0], u: number, y: number, v: number, du: number, dv: number) => {
  const n: V3 = du ? (du > 0 ? EU : neg(EU)) : dv > 0 ? EV : neg(EV)
  prints.quad(p, add(N(u, y, v), n, PROUD), rightOf(n))
}

export function others(S: UseSheets, prints: Prints, people: Person[]) {
  const r = rng(271)
  const F = FLOOR + 0.04
  // ── halls B–F: their space-frame ceilings, the dock doors on their north wall, each one's banner ──
  for (const h of HALLS.slice(1)) {
    frame(S.bf, h.u0 + 0.15, h.u1 - 0.15, ARC.n + 0.15, HALLS_N - 0.15, CEIL_BF)
    const n = HALLS_N - 0.15
    for (const k of [0, 1]) {
      const u = h.u0 + 4 + k * ((h.u1 - h.u0) / 2)
      upright(S.trim, PAINT.dockDoor, [u, n - PROUD], [u + 5, n - PROUD], F, 4.8, neg(EV))
    }
  }
  const banner = (k: string, sub: string, board: string) => {
    const h = hall(k)
    onWall(prints, { text: `${h.name.toUpperCase()} · ${h.use.toUpperCase()}`, sub, size: [Math.min(22, h.u1 - h.u0 - 6), 2.6], board, line: '#f2c535', ppm: 46 }, (h.u0 + h.u1) / 2, 6.6, HALLS_N - 0.15, 0, -1)
  }

  // ── B · the card tournament ──
  const B = hall('B')
  flat(S.inlay, PAINT.aisle, B.u0 + 2, 8.5, B.u1 - 2, 70, F)
  banner('B', 'ronda 3 de 7 · el ganador pasa a la Arena', '#7b4fc4')
  TORNEO.rows.forEach((v, ri) =>
    TORNEO.cols.forEach((u, ci) => {
      for (let c = 0; c < 4; c++) flat(S.decal, tissue(c + ri + ci), u - 0.9 + c * 0.5, v - 0.15, u - 0.6 + c * 0.5, v + 0.15, FLOOR + 0.84)
      // players at the tables nearest the door, between rounds further in
      if (ri < 2) people.push({ at: N(u, F, v - 1.0), yaw: FACING(0, 1), seed: 6000 + ri * 10 + ci, pose: (ri + ci) % 3 === 0 ? 'kid' : 'stand' }, { at: N(u, F, v + 1.0), yaw: FACING(0, -1), seed: 6050 + ri * 10 + ci, wave: ri === 0 && ci === 2 })
    }),
  )
  knot(people, r, F, -11.5, 6.5, 8, 9, 3, [0, 1], 6100)
  people.push({ at: N(-22.2, F, 5.6), yaw: FACING(0, -1), seed: 6120 }, { at: N(-21, F, 5.7), yaw: FACING(0, -1), seed: 6121 })

  // ── C · the set-up ──
  const C = hall('C')
  banner('C', 'montaje · Expo Autos 2026 abre el viernes · cuidado con los montacargas', '#e86f2d')
  for (const u of [8, 15.5, 23, 30.5, 38]) flat(S.decal, PAINT.yellow, u - 0.06, 40, u + 0.06, 72, FLOOR + 0.08)
  flat(S.decal, PAINT.yellow, C.u0 + 3, 66.94, C.u1 - 2.5, 67.06, FLOOR + 0.08)
  for (let k = 0; k < 4; k++) {
    // a half-built booth round each counter: four uprights, its back rails
    const [u0, u1, v0, v1] = [7 + k * 7.5, 10.9 + k * 7.5, 69.6, 72.6]
    for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]] as V2[]) rod(S.paper, PAINT.steelGrey, [u, FLOOR, v], [u, 2.6, v], 0.07)
    rod(S.paper, PAINT.steelGrey, [u0, 2.6, v1], [u1, 2.6, v1], 0.07)
    if (k % 2) upright(S.paper, BOOTH_WALLS[k]!, [u0 + 0.05, v1 - 0.05], [u1 - 0.05, v1 - 0.05], FLOOR, 2.4, neg(EV))
  }
  for (const [k, u, v] of [[0, 12, 34], [1, 30, 60]] as const) {
    // the forklifts' masts, forks and wheels
    rod(S.paper, PAINT.black, [u - 0.5, FLOOR, v + 1.4], [u - 0.5, 3.4, v + 1.4], 0.12)
    rod(S.paper, PAINT.black, [u + 0.5, FLOOR, v + 1.4], [u + 0.5, 3.4, v + 1.4], 0.12)
    for (const s of [-0.35, 0.35]) block(S.paper, PAINT.steelGrey, u + s - 0.07, v + 1.5, u + s + 0.07, v + 2.7, FLOOR + 0.15, 0.06)
    for (const [du, dv] of [[-0.75, -0.8], [0.75, -0.8], [-0.75, 0.8], [0.75, 0.8]] as V2[]) block(S.paper, PAINT.black, u + du - 0.12, v + dv - 0.3, u + du + 0.12, v + dv + 0.3, FLOOR, 0.55)
    block(S.paper, PAINT.crate, u - 0.6, v + 1.6, u + 0.6, v + 2.6, FLOOR + 0.21, 0.9)
    people.push({ at: N(u, FLOOR + 1.0, v - 0.2), yaw: FACING(0, 1), seed: 6200 + k, pose: 'sit' })
  }
  for (const [k, u] of [[0, 9], [1, 13], [2, 17]] as V2[]) rod(S.paper, k === 1 ? PAINT.aisleRed : PAINT.aisle, [u, FLOOR + 0.3, 50], [u, FLOOR + 0.3, 54], 0.6, 0.6)
  knot(people, r, F, 22.3, 9, 8, 10, 6, [0, 1], 6210, 0.3)
  people.push({ at: N(9, F, 68.5), yaw: FACING(0, 1), seed: 6230, wave: true }, { at: N(24.5, F, 68.4), yaw: FACING(0.4, 1), seed: 6231 })

  // ── D · the concert ──
  const D = hall('D')
  const [s0, s1, s2, s3] = CONCIERTO.stage
  const Y = CONCIERTO.y
  onWall(prints, { text: 'CONCIERTO · LOS DE LA FUNDIDORA', sub: 'Sala D · esta noche', size: [24, 6], board: '#1d2833', ink: '#f2c535', line: '#d9479b', ppm: 40, picado: ['#d9479b', '#2f8fce', '#f2c535'] }, (s0 + s2) / 2, 5.2, HALLS_N - 0.15, 0, -1)
  flat(S.inlay, PAINT.danceB, D.u0 + 2, 44, D.u1 - 2, s1 - 0.5, F)
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) flat(S.decal, PAINT.danceA, 50 + i * 2, 50 + j * 2, 52 + i * 2, 52 + j * 2, FLOOR + 0.08)
  for (const u of [s0 + 1, s2 - 2.6]) block(S.paper, PAINT.black, u, s1 + 0.4, u + 1.6, s1 + 1.6, Y, 3.4)
  lathe(S.paper, PAINT.red, [(s0 + s2) / 2, Y, s1 + 5.5], [[0, 0], [0.8, 0], [0.8, 0.6], [0, 0.6]], 10)
  for (const [k, du] of [[0, -5], [1, -1.5], [2, 2], [3, 5.5]] as V2[]) {
    rod(S.paper, PAINT.steelGrey, [(s0 + s2) / 2 + du + 0.5, Y, s1 + 2.2], [(s0 + s2) / 2 + du + 0.5, Y + 1.5, s1 + 2.2], 0.04)
    people.push({ at: N((s0 + s2) / 2 + du, Y + 0.04, s1 + 2.8), yaw: FACING(0, -1), seed: 6300 + k, wave: k === 1 })
  }
  // the lights on the truss over the stage
  for (let k = 0; k < 7; k++) ball(S.paper, tissue(k + 3), [s0 + 1.5 + k * ((s2 - s0 - 3) / 6), 6.8, s1 + 0.6], 0.32, 0)
  // the crowd in front of the stage, the bar by the door, two at the mixing desk
  for (let k = 0; k < 22; k++) people.push({ at: N(47 + r() * 23, F, 46 + r() * 22), yaw: FACING((r() - 0.5) * 0.5, 1), seed: 6400 + k, pose: r() < 0.1 ? 'kid' : 'stand', wave: r() < 0.45 })
  people.push({ at: N(58, F, 39.2), yaw: FACING(0, 1), seed: 6450 }, { at: N(59.4, F, 39.3), yaw: FACING(0, 1), seed: 6451 })
  const [b0, b1, b2, b3] = CONCIERTO.bar
  for (let k = 0; k < 6; k++) block(S.paper, tissue(k), b0 + 0.6 + k * 1.3, b1 + 0.4, b0 + 0.8 + k * 1.3, b1 + 0.6, FLOOR + 1.05, 0.32)
  people.push({ at: N((b0 + b2) / 2, F, b1 - 0.7), yaw: FACING(0, 1), seed: 6460 })
  knot(people, r, F, (b0 + b2) / 2, b3 + 1.2, 4, 7, 1, [0, -1], 6470)

  // ── E · the giant piñatas ──
  const E = hall('E')
  banner('E', 'exposición · piñatas de 3 a 5 m hechas en Monterrey', '#d9479b')
  flat(S.inlay, PAINT.leafLight, E.u0 + 3, 8.5, E.u1 - 3, 75, F)
  GIGANTES.forEach(([u, v], k) => {
    giant(S.paper, k % 3, u, v, 0.92, k)
    onWall(prints, { text: ['LA ESTRELLA', 'EL BURRO', 'LA FLOR'][k % 3]!, sub: ['siete picos · 5 m', 'papel de china · 4 m', 'cempasúchil · 4 m'][k % 3], size: [3.4, 0.62], board: '#f3f1ea', ink: '#c9302a', line: null }, u, 0.5, v - 2.2, 0, -1)
    knot(people, r, F, u, v - 3.6, k < 2 ? 4 : 2, 3, 1, [0, 1], 6500 + k * 10, 0.3)
  })
  knot(people, r, F, 94.5, 7, 6, 7, 4, [0, 1], 6570)

  // ── F · volleyball ──
  const Fh = hall('F')
  banner('F', 'torneo de voleibol · polideportivo Cintermex', '#2f8a52')
  CANCHA.courts.forEach(([u, v], k) => {
    flat(S.inlay, PAINT.court, u - 4.5, v - 9, u + 4.5, v + 9, F)
    for (const [a, b, c, d] of [[u - 4.5, v - 9, u + 4.5, v - 8.9], [u - 4.5, v + 8.9, u + 4.5, v + 9], [u - 4.5, v - 9, u - 4.4, v + 9], [u + 4.4, v - 9, u + 4.5, v + 9], [u - 4.5, v - 3.05, u + 4.5, v - 2.95], [u - 4.5, v + 2.95, u + 4.5, v + 3.05]] as [number, number, number, number][]) flat(S.decal, PAINT.courtLine, a, b, c, d, FLOOR + 0.08)
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) people.push({ at: N(u - 3 + j * 3, F, v + s * (2.5 + (j % 2) * 3)), yaw: FACING(0, -s), seed: 6600 + k * 10 + j + (s > 0 ? 3 : 0), wave: j === 1 })
    ball(S.paper, PAINT.yellow, [u + 1, 4.2, v - 1.5], 0.22, 0)
  })
  const third = (CANCHA.bleachers.u1 - CANCHA.bleachers.u0) / 3
  for (let t = 0; t < 3; t++) seated(people, r, FLOOR + 0.45 * (t + 1), 16, 68, CANCHA.bleachers.u0 + third * (t + 0.5), [-1, 0], 0.12, 6700 + t * 100, true)
  void Fh

  // ── the aisle to H and G, and those two halls' ceilings ──
  flat(S.inlay, PAINT.arcadaGrey, AISLE.u0 + 0.15, AISLE.s + 0.15, AISLE.u1 - 0.15, ARC.s - 0.15, F)
  lights(S.gh, AISLE.u0, AISLE.u1, AISLE.s, ARC.s, CEIL_AISLE, 6.5)
  knot(people, r, F, 60, -26, 4, 14, 3, [1, 0], 6800)
  frame(S.gh, GH.H[0] + 0.15, GH.H[1] - 0.15, GH.s + 0.15, GH.n - 0.15, CEIL_GH)
  frame(S.gh, GH.G[0] + 0.15, GH.G[1] - 0.15, GH.s + 0.15, GH.n - 0.15, CEIL_GH)

  // ── H · the bazaar ──
  onWall(prints, { text: 'BAZAR NAVIDEÑO', sub: 'Sala H · artesanías · dulces · nacimientos', size: [16, 3.2], board: '#c9302a', line: '#f2c535', ppm: 50, picado: ['#3fae72', '#f2c535', '#f3f1ea'] }, GH.H[0] + 0.15, 5.4, -64, 1, 0)
  const len = (BAZAR.u1 - BAZAR.u0 - 2) / 3
  BAZAR.rows.forEach((v, ri) => {
    for (let k = 0; k < 3; k++) {
      const u0 = BAZAR.u0 + k * (len + 1)
      // its awning in red and white stripes on two posts, its goods along the counter
      for (const u of [u0 + 0.2, u0 + len - 0.2]) rod(S.paper, PAINT.steelGrey, [u, FLOOR, v + 0.9], [u, 2.6, v + 0.9], 0.06)
      for (let j = 0; j < 4; j++) flat(S.paper, j % 2 ? PAINT.awningB : PAINT.awningA, u0 + (j * len) / 4, v - 0.8, u0 + ((j + 1) * len) / 4, v + 0.95, 2.6)
      for (let j = 0; j < 5; j++) flat(S.trim, tissue(j + ri + k), u0 + 0.5 + j * (len / 5), v - 0.4, u0 + 0.5 + j * (len / 5) + len / 7, v + 0.4, FLOOR + 1.04)
      people.push({ at: N(u0 + len / 2, F, v + 1.3), yaw: FACING(0, -1), seed: 6900 + ri * 3 + k })
    }
  })
  knot(people, r, F, 89, -37, 8, 14, 6, [0, -1], 6950)
  for (const v of [-49, -59]) picado(S.gh, [GH.H[0] + 0.2, 8.2, v], [GH.H[1] - 0.2, 8.2, v], 0.7, Math.round(v))

  // ── G · the graduation ──
  const [g0, g1, g2, g3] = GRADUACION.stage
  onWall(prints, { text: 'GRADUACIÓN 2026', sub: 'Generación Fundidora · ¡felicidades!', size: [20, 4], board: '#2f5fa8', line: '#f2c535', ppm: 46 }, (g0 + g2) / 2, 4.2, g1 - 0.25, 0, 1)
  for (const u of [g0 + 0.8, g2 - 0.8]) {
    rod(S.paper, PAINT.steelGrey, [u, GRADUACION.y, g3 - 0.6], [u, GRADUACION.y + 3.2, g3 - 0.6], 0.06)
    for (let k = 0; k < 6; k++) ball(S.paper, k % 2 ? PAINT.gold : PAINT.white, [u + Math.cos(k) * 0.4, GRADUACION.y + 3.4 + (k % 3) * 0.35, g3 - 0.6 + Math.sin(k) * 0.4], 0.28, 0)
  }
  for (const [k, du] of [[0, -4], [1, 0], [2, 3.5]] as V2[]) people.push({ at: N((g0 + g2) / 2 + du, GRADUACION.y + 0.04, g3 - 2.6), yaw: FACING(0, 1), seed: 7000 + k, wave: k === 2 })
  GRADUACION.rows.forEach((v, ri) => GRADUACION.blocks.forEach(([u0, u1], bI) => seated(people, r, FLOOR + 0.45, u0, u1, v, [0, -1], ri < 4 ? 0.35 : 0.04, 7100 + ri * 50 + bI * 25)))
  knot(people, r, F, 128, -36, 7, 14, 6, [0, -1], 7300)

  // ── the convention centre's ground floor: MTY 400 (a press conference), VIP, salones 101–108 ──
  const y = FLOOR_CONV
  lights(S.rooms, MTY.u0, MTY.u2, MTY.v0, MTY.v1, CEIL_MTY, 3.6)
  lights(S.rooms, S100.u0, S100.u1, S100.v0, S100.v0 + S100.n * S100.step, CEIL_100, 4.3)
  onWall(prints, { text: 'MTY 400', sub: 'rueda de prensa · Expo Jardín Piñata', size: [2.6, 1.1], board: '#2f5fa8', line: null }, MTY.u1 - 0.15, y + 2.2, -128.6, -1, 0)
  for (const u of [-42.2, -40.9, -39.6]) seated(people, r, y + 0.45, -133.1, -128.5, u, [1, 0], 0.4, 7400 + Math.round(-u), true)
  people.push({ at: N(-37.3, y, -130.2), yaw: FACING(-1, 0), seed: 7450 }, { at: N(-37.6, y, -132.6), yaw: FACING(-1, 0.3), seed: 7451 })
  onWall(prints, { text: 'SALA VIP', size: [2.4, 0.6], board: '#1d2833', ink: '#e6b84a', line: null }, -32, y + 2.4, MTY.v1 - 0.15, 0, -1)
  for (const [du, dv] of [[-2.8, 0], [2.8, 0], [0, -2.4], [0, 2.4]] as V2[]) people.push({ at: N(-32 + du, y, -130.7 + dv), yaw: FACING(-du, -dv), seed: 7460 + du * 3 + dv })
  for (let i = 0; i < S100.n; i++) {
    const c = S100.v0 + S100.step * (i + 0.5)
    onWall(prints, { text: ['TALLER DE COMPOSTA', 'JUNTA', 'CURSO DE RIEGO', 'COMITÉ', 'CLASE DE PAPEL PICADO', 'ENTREVISTAS', 'TALLER DE CARTAS', 'REUNIÓN'][i]!, size: [3.2, 1.0], board: '#f3f1ea', ink: '#2f5fa8', line: '#2f5fa8' }, S100.u1, y + 2.3, c, -1, 0)
    if (i % 2 === 0) {
      if (i % 4 === 0) for (const u of [-57, -55.6, -54.2]) seated(people, r, y + 0.45, c - 2.5, c + 2.5, u, [1, 0], 0.5, 7500 + i * 30 + Math.round(-u), true)
      people.push({ at: N(-52.6, y, c + 1.2), yaw: FACING(-1, 0), seed: 7600 + i })
    } else if (i % 4 === 1) for (const [du, dv] of [[-1.9, -1], [-1.9, 1], [1.9, 0], [0, -2.6]] as V2[]) people.push({ at: N(-56 + du, y, c + dv), yaw: FACING(-du, -dv), seed: 7650 + i * 5 + du })
  }

  // ── the second level ──
  const P2 = PISO2 + 0.04
  const b = N2.band
  const m = N2.magno
  lights(S.n2, N2.foyer.u0, m.u0, m.v0, b.s, CEIL_2N, 6.5)
  lights(S.n2, m.u0, CONV_E, m.v1, b.s, CEIL_2N, 6.5)
  lights(S.n2, b.u[0]!, CONV_E, b.s, b.n, CEIL_2N, 6)
  // the Magno Salón: the gala's tables (their cloths, a centrepiece on each), the band's stage and dance floor, the
  // chandeliers, the guests near its doors, its name over them
  onWall(prints, { text: 'MAGNO SALÓN', sub: 'gala anual de la Fundidora', size: [9, 1.6], board: '#7a2d34', ink: '#f2d27a', line: '#e6b84a' }, 8.5, PISO2 + 4.2, m.v1 + 0.15, 0, 1)
  onWall(prints, { text: 'GALA CINTERMEX', sub: 'cena · baile · orquesta', size: [16, 3.6], board: '#7a2d34', ink: '#f2d27a', line: '#e6b84a', ppm: 50 }, 2, PISO2 + 4.6, m.v0 + 0.15, 0, 1)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) flat(S.decal, PAINT.gold, -6 + i * 4, m.v0 + 6.4 + j * 1.8, -2 + i * 4, m.v0 + 8.2 + j * 1.8, P2 + 0.04)
  for (const u of [-22, -12, -2, 8, 18, 28]) for (const v of [-120, -111, -102, -93, -84]) {
    ball(S.paper, tissue(Math.round(u + v)), [u, PISO2 + 0.95, v], 0.22, 0)
    if (v > -88) for (const a of [0.4, 2.5, 4.6]) people.push({ at: N(u + Math.cos(a) * 1.5, P2, v + Math.sin(a) * 1.5), yaw: FACING(-Math.cos(a), -Math.sin(a)), seed: 7700 + Math.round(u * 7 + v + a * 10) })
  }
  for (const [k, du] of [[0, -6], [1, -2], [2, 2], [3, 6]] as V2[]) people.push({ at: N(2 + du, PISO2 + 0.84, m.v0 + 3), yaw: FACING(0, 1), seed: 7800 + k, wave: k === 2 })
  for (const [u, v] of [[-14, -100], [2, -100], [18, -100], [-14, -86], [18, -86]] as V2[]) {
    rod(S.n2, PAINT.gold, [u, CEIL_2N - 2, v], [u, CEIL_2N, v], 0.04)
    ball(S.n2, PAINT.gold, [u, CEIL_2N - 2.5, v], 0.7, 1)
  }
  // the Gran Salón's congress: its screen, the speaker, an audience in the front rows
  onWall(prints, { text: 'CONGRESO NACIONAL DE JARDINERÍA', sub: 'Gran Salón 201–206 · ponencia: suelos de Monterrey', size: [18, 4.4], board: '#1f9e9a', line: '#f2c535', ppm: 46 }, -45.5, PISO2 + 4.6, b.n - 0.15, 0, -1)
  people.push({ at: N(-41, PISO2 + 0.74, b.n - 2.2), yaw: FACING(0, -1), seed: 7900, wave: true })
  for (let k = 0; k < 10; k++) for (const [u0, u1] of [[-56, -46.5], [-45, -35.5]] as V2[]) seated(people, r, PISO2 + 0.45, u0, u1, b.n - 7.5 - k * 1.3, [0, 1], k < 3 ? 0.35 : 0.04, 7950 + k * 40 + Math.round(-u0))
  // México's talk, E.U.A.'s workshop, Canadá's board meeting
  onWall(prints, { text: 'SALÓN MÉXICO', sub: 'conferencia: plantas del desierto', size: [10, 2.6], board: '#2f8a52', line: '#f3f1ea', ppm: 60 }, -18.75, PISO2 + 4.4, b.n - 0.15, 0, -1)
  for (let k = 0; k < 6; k++) for (const [u0, u1] of [[-29.5, -20], [-17.5, -8]] as V2[]) seated(people, r, PISO2 + 0.45, u0, u1, b.n - 6 - k * 1.4, [0, 1], k < 2 ? 0.35 : 0.03, 8100 + k * 40 + Math.round(-u0))
  onWall(prints, { text: 'SALÓN E.U.A.', sub: 'taller: arma tu piñata', size: [10, 2.6], board: '#d9479b', line: '#f3f1ea', ppm: 60 }, 5.5, PISO2 + 4.4, b.n - 0.15, 0, -1)
  for (const u of [-1, 6.5, 13]) for (const v of [-45, -35]) {
    ball(S.paper, tissue(u + v), [u, PISO2 + 1.15, v], 0.32, 0)
    for (const s of [-1, 1]) people.push({ at: N(u + s * 0.6, P2, v + s * 1.0), yaw: FACING(0, -s), seed: 8300 + Math.round(u * 3 + v + s), pose: (u + v + s) % 3 === 0 ? 'kid' : 'stand' })
  }
  onWall(prints, { text: 'SALÓN CANADÁ', sub: 'junta de organizadores', size: [9, 2.4], board: '#3a3c42', line: '#f3f1ea', ppm: 60 }, 26.5, PISO2 + 4.4, b.n - 0.15, 0, -1)
  for (const [du, dv] of [[-6, 0], [6, 0], [-2.5, -5], [2.5, -5], [-2.5, 5], [2.5, 5]] as V2[]) people.push({ at: N(26.5 + du * 0.95, P2, -42 + dv * 0.9), yaw: FACING(-du, -dv), seed: 8400 + du * 7 + dv })
  // the band's doors' names, from the foyer
  b.u.slice(0, -1).forEach((u0, i) => {
    const [d0, d1] = N2.bandDoors[i]!
    onWall(prints, { text: ['GRAN SALÓN 201–206', 'SALÓN MÉXICO', 'SALÓN E.U.A.', 'SALÓN CANADÁ'][i]!, size: [4.4, 0.8], board: '#7a2d34', ink: '#f2d27a', line: null }, (d0 + d1) / 2, PISO2 + 3.4, b.s - 0.15, 0, -1)
    void u0
  })
  // the foyer: the coffee break round its tables, the barista, its name
  onWall(prints, { text: 'VESTÍBULO 3 · CONVENCIONES', sub: 'Magno Salón · Gran Salón · salones México, E.U.A., Canadá', size: [12, 1.8], board: '#f3f1ea', ink: '#7a2d34', line: '#7a2d34', ppm: 60 }, -20, PISO2 + 4.6, m.v1 + 0.15, 0, 1)
  for (const [u, v] of [[-37.5, -96], [-37.5, -82], [-10, -66.5], [12, -66.5]] as V2[]) for (const a of [0, 2.1, 4.2]) people.push({ at: N(u + Math.cos(a) * 0.9, P2, v + Math.sin(a) * 0.9), yaw: FACING(-Math.cos(a), -Math.sin(a)), seed: 8500 + Math.round(u * 5 + v + a * 3) })
  people.push({ at: N(N2.foyer.u0 + 0.6, P2, -91), yaw: FACING(1, 0), seed: 8550 })
  knot(people, r, P2, -37.5, -110, 7, 6, 8, [1, 0], 8560)
  knot(people, r, P2, 0, -67, 6, 20, 3, [0, 1], 8580)
  for (let k = 0; k < 4; k++) lathe(S.paper, PAINT.steelGrey, [N2.foyer.u0 + 0.7, PISO2 + 1.05, -94 + k * 1.8], [[0, 0], [0.18, 0], [0.18, 0.45], [0, 0.45]], 8)
  void GAL
  void THREE
}

/** a giant piñata on its plinth at (u, v): 0 the seven-pointed star, 1 the burro, 2 the flower */
function giant(s: Sheet, kind: number, u: number, v: number, top: number, k: number) {
  const c = (j: number) => tissue(j + k * 2)
  const cone = (base: V3, d: V3, len: number, rr: number, p: Paint) => {
    const g = new THREE.ConeGeometry(rr, len, 8, 1, true).translate(0, len / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()))
    const w = N(...base)
    s.use(p, YAW).geometry(g.translate(...w), (q) => [q[0] - w[0], q[1] - w[1], q[2] - w[2]])
  }
  if (kind === 0) {
    rod(s, PAINT.red, [u, top, v], [u, 2.6, v], 0.18)
    const cy = 3.8
    ball(s, PAINT.muralOchre, [u, cy, v], 1.3, 1)
    const tips: V3[] = [[0, 1, 0], [0.95, 0.31, 0], [0.59, -0.81, 0], [-0.59, -0.81, 0], [-0.95, 0.31, 0], [0, 0.2, 0.98], [0, 0.2, -0.98]]
    tips.forEach((d, j) => cone([u + d[0] * 1.1, cy + d[1] * 1.1, v + d[2] * 1.1], d, 2.4, 0.6, c(j)))
  } else if (kind === 1) {
    // the burro: a body, a neck and head, four legs, two ears, a fringe tail
    for (const [du, dv] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]] as V2[]) rod(s, c(1), [u + du, top, v + dv], [u + du, top + 1.6, v + dv], 0.42)
    block(s, c(0), u - 1.5, v - 0.8, u + 1.5, v + 0.8, top + 1.5, 1.4)
    rod(s, c(2), [u + 1.2, top + 2.6, v], [u + 1.9, top + 3.6, v], 0.6)
    block(s, c(3), u + 1.6, v - 0.45, u + 2.7, v + 0.45, top + 3.4, 0.8)
    for (const dv of [-0.3, 0.3]) cone([u + 1.9, top + 4.1, v + dv], [0, 1, dv], 0.8, 0.18, c(4))
    for (let j = 0; j < 4; j++) rod(s, c(j + 5), [u - 1.5, top + 2.6, v - 0.3 + j * 0.2], [u - 1.9, top + 1.4, v - 0.3 + j * 0.2], 0.08)
  } else {
    // the flower: a stem, a ring of petals round a yellow heart, two leaves
    rod(s, PAINT.leaf, [u, top, v], [u, top + 2.6, v], 0.24)
    ball(s, PAINT.yellow, [u, top + 3.6, v], 0.8, 1)
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * Math.PI * 2
      cone([u + Math.cos(a) * 0.6, top + 3.6 + Math.sin(a) * 0.6, v], [Math.cos(a), Math.sin(a), 0.15], 1.6, 0.5, c(j % 2 ? 7 : 0))
    }
    for (const sg of [-1, 1]) cone([u, top + 1.2, v], [sg, 0.7, 0], 1.2, 0.3, PAINT.leafLight)
  }
  void UP
}
