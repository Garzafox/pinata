// PROTOTYPE — the Prieto interiors' furniture, people and moving things (docs/reference/places/fundidora/
// prieto-interior.md), room by room, on the build's sheets (./build.ts Ctx). The auditorio: the foyer's taquilla and its
// queue, the café, the posters; the hall's chair rows with their audience, the balcony's benches, the recital on the
// stage (the grand piano, a string quartet, a soprano), its curtain, the ceiling fans turning (w05); the backstage, the
// dressing room, the aisle's costumes. The school: the vestíbulo's desk and notices, the exhibition, the gráfica's
// press with its star wheel turning and its prints on the line, the offices, the theatre room, the teachers' room;
// the courtyard's palms, picnic tables, papel picado and the piñata over the tarima (w06); upstairs the dance studio
// (mirrors, barres, a turntable spinning), the music room (piano, drums, stands, a fan), the circus room (silks), the
// art room (easels, a potter's wheel, a turning mobile), the photo studio, the library and the reading room.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V2, V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import { AUD, type Frame, SCHOOL } from '../info'
import { AP, A_BALC, A_FLOOR, A_STAGE, ROOMS, ROW_BLOCKS, ROWS, SP, S_CEIL, S_FLOOR, S_PATIO, S_UP, TABLES, TARIMA } from './blueprint'
import type { Ctx } from './build'
import { table } from './build'
import { D, W, ball, bar, box, cyl, drum, quad } from './draw'
import { BRIGHT, P } from './paint'
import type { PrintKey } from './prints'

const A = AUD
const S = SCHOOL
const TAU = Math.PI * 2

/** a seeded pseudo-random stream */
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 10000) / 10000
  }
}

// ── pieces ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a chair at (u, v) on a floor at y, facing an axis direction: its seat block and its back */
function chair(c: Ctx, f: Frame, u: number, v: number, y: number, [fu, fv]: V2, seat: Paint = P.seatRed, frame: Paint = P.frame) {
  const h = 0.21
  box(c.paper, frame, f, u - h, u + h, y, y + 0.45, v - h, v + h, { top: seat })
  const bu = u - fu * 0.19
  const bv = v - fv * 0.19
  const [du, dv] = fu ? [0.03, h] : [h, 0.03]
  box(c.paper, frame, f, bu - du, bu + du, y + 0.45, y + 0.92, bv - dv, bv + dv, { sides: fu > 0 ? [undefined, seat] : fu < 0 ? [seat] : fv > 0 ? [undefined, undefined, undefined, seat] : [undefined, undefined, seat] })
}

/** a window on a wall face of constant v (facing nv: ±1): its pane 5 cm proud (the mirror paper), a sill under it */
function winV(c: Ctx, f: Frame, v: number, nv: number, a: number, y0: number, y1: number, w: number) {
  const o = v + nv * 0.05
  quad(c.mirror, P.window, f, [[a - w / 2, y0, o], [a + w / 2, y0, o], [a + w / 2, y1, o], [a - w / 2, y1, o]], [0, 0, nv])
  bar(c.paper, P.terracotta, f, [a - w / 2 - 0.06, y0 - 0.04, v + nv * 0.07], [a + w / 2 + 0.06, y0 - 0.04, v + nv * 0.07], 0.14, 0.08)
}
/** the same on a face of constant u */
function winU(c: Ctx, f: Frame, u: number, nu: number, a: number, y0: number, y1: number, w: number) {
  const o = u + nu * 0.05
  quad(c.mirror, P.window, f, [[o, y0, a - w / 2], [o, y0, a + w / 2], [o, y1, a + w / 2], [o, y1, a - w / 2]], [nu, 0, 0])
  bar(c.paper, P.terracotta, f, [u + nu * 0.07, y0 - 0.04, a - w / 2 - 0.06], [u + nu * 0.07, y0 - 0.04, a + w / 2 + 0.06], 0.08, 0.14)
}

/** a cone from a base centre (frame point) along a frame direction, r at its base */
function cone(s: Sheet, p: Paint, f: Frame, base: V3, dir: V3, len: number, r: number, sides = 6) {
  const g = new THREE.ConeGeometry(r, len, sides, 1, true)
  g.translate(0, len / 2, 0)
  const d = new THREE.Vector3(...D(f, ...dir)).normalize()
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d))
  const w = W(f, ...base)
  g.translate(...w)
  const axis = d
  s.use(p, f.yaw).geometry(g, (q) => {
    const rel = new THREE.Vector3(q[0] - w[0], q[1] - w[1], q[2] - w[2])
    rel.addScaledVector(axis, -rel.dot(axis))
    return [rel.x, rel.y, rel.z]
  })
}

/** a potted plant: a terracotta pot and a clump of leaves */
function potPlant(c: Ctx, f: Frame, u: number, v: number, y: number, h = 1.2) {
  cyl(c.paper, P.terracotta, f, u, v, 0.28, y, y + 0.5, 8, P.soil, 0.34)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU
    bar(c.paper, P.leaf, f, [u, y + 0.45, v], [u + Math.cos(a) * 0.55, y + h, v + Math.sin(a) * 0.55], 0.22, 0.03)
  }
}

/** a palm (w06's courtyard palms): its ringed trunk and a crown of drooping fronds */
function palm(c: Ctx, f: Frame, u: number, v: number, y: number, h: number, seed: number) {
  const r = rng(seed)
  const lean = (r() - 0.5) * 0.5
  const top: V3 = [u + lean, y + h, v + (r() - 0.5) * 0.4]
  bar(c.paper, P.trunk, f, [u, y, v], top, 0.2, 0.2)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + r()
    const mid: V3 = [top[0] + Math.cos(a) * 0.8, top[1] + 0.35, top[2] + Math.sin(a) * 0.8]
    const tip: V3 = [top[0] + Math.cos(a) * 1.7, top[1] - 0.5, top[2] + Math.sin(a) * 1.7]
    bar(c.paper, P.leaf, f, top, mid, 0.42, 0.03)
    bar(c.paper, P.leaf, f, mid, tip, 0.34, 0.03)
  }
}
/** a small tree: its trunk and three leaf clumps */
function tree(c: Ctx, f: Frame, u: number, v: number, y: number, h: number, seed: number) {
  const r = rng(seed)
  bar(c.paper, P.trunk, f, [u, y, v], [u, y + h * 0.7, v], 0.14, 0.14)
  for (let k = 0; k < 3; k++) ball(c.paper, P.leaf, f, [u + (r() - 0.5) * 0.9, y + h * (0.65 + r() * 0.3), v + (r() - 0.5) * 0.9], 0.55 + r() * 0.25, 0)
}

/** an easel facing (fu, fv) with a painting on it */
function easel(c: Ctx, f: Frame, u: number, v: number, y: number, [fu, fv]: V2, key: PrintKey) {
  const su = -fv
  const sv = fu
  const top: V3 = [u, y + 1.75, v]
  bar(c.paper, P.wood, f, [u + su * 0.3 + fu * 0.12, y, v + sv * 0.3 + fv * 0.12], top, 0.04)
  bar(c.paper, P.wood, f, [u - su * 0.3 + fu * 0.12, y, v - sv * 0.3 + fv * 0.12], top, 0.04)
  bar(c.paper, P.wood, f, [u - fu * 0.45, y, v - fv * 0.45], top, 0.04)
  bar(c.paper, P.wood, f, [u - su * 0.32 + fu * 0.06, y + 0.95, v - sv * 0.32 + fv * 0.06], [u + su * 0.32 + fu * 0.06, y + 0.95, v + sv * 0.32 + fv * 0.06], 0.06, 0.05)
  c.prints.put(key, f, [u + fu * 0.03, y + 1.32, v + fv * 0.03], 0.6, 0.72, [fu, 0, fv], 0.04, 0.1)
}

/** a music stand facing (fu, fv) */
function stand(c: Ctx, f: Frame, u: number, v: number, y: number, [fu, fv]: V2) {
  bar(c.paper, P.steel, f, [u, y, v], [u, y + 1.05, v], 0.03)
  cyl(c.paper, P.steel, f, u, v, 0.2, y, y + 0.02, 5, false, 0.02)
  const su = -fv
  const sv = fu
  quad(c.paper, P.black, f, [[u - su * 0.25, y + 1.0, v - sv * 0.25], [u + su * 0.25, y + 1.0, v + sv * 0.25], [u + su * 0.25 - fu * 0.08, y + 1.32, v + sv * 0.25 - fv * 0.08], [u - su * 0.25 - fu * 0.08, y + 1.32, v - sv * 0.25 - fv * 0.08]], [fu, 0.3, fv])
}

/** a cello (or a guitar, smaller) standing at (u, v) on y: its body, its neck */
function cello(c: Ctx, f: Frame, u: number, v: number, y: number, k = 1, lean: V2 = [0, 0]) {
  ball(c.paper, P.wood, f, [u, y + 0.38 * k, v], 0.26 * k, 1, [1, 1.45, 0.55])
  bar(c.paper, P.woodDark, f, [u, y + 0.6 * k, v], [u + lean[0], y + 1.25 * k, v + lean[1]], 0.06 * k, 0.05 * k)
}

/** a book shelf against a wall: its carcass and rows of bright books */
function shelf(c: Ctx, f: Frame, u0: number, u1: number, v0: number, v1: number, y: number, h: number, seed: number, facing: V2) {
  box(c.paper, P.woodDark, f, u0, u1, y, y + h, v0, v1)
  const r = rng(seed)
  const levels = Math.floor(h / 0.45)
  const along = facing[1] !== 0
  const [a0, a1] = along ? [u0 + 0.05, u1 - 0.05] : [v0 + 0.05, v1 - 0.05]
  for (let l = 0; l < levels; l++) {
    const yy = y + 0.12 + l * 0.45
    let a = a0
    while (a < a1 - 0.1) {
      const w = Math.min(a1 - a, 0.18 + r() * 0.3)
      const hh = 0.22 + r() * 0.12
      const pnt = BRIGHT[Math.floor(r() * BRIGHT.length)]!
      if (along) {
        const out = facing[1] > 0 ? v1 : v0 - 0.02
        box(c.paper, pnt, f, a, a + w - 0.02, yy, yy + hh, out, out + 0.02 + 0.0)
      } else {
        const out = facing[0] > 0 ? u1 : u0 - 0.02
        box(c.paper, pnt, f, out, out + 0.02, yy, yy + hh, a, a + w - 0.02)
      }
      a += w
    }
  }
}

/** a picnic table (w06): A-frames, its bright top, its benches either side */
function picnic(c: Ctx, f: Frame, u: number, v: number, y: number, top: Paint) {
  box(c.paper, top, f, u - 0.9, u + 0.9, y + 0.7, y + 0.75, v - 0.38, v + 0.38, { bottom: true })
  for (const s of [-1, 1]) box(c.paper, P.wood, f, u - 0.9, u + 0.9, y + 0.4, y + 0.45, v + s * 0.62 - 0.15, v + s * 0.62 + 0.15, { bottom: true })
  for (const du of [-0.7, 0.7]) {
    for (const s of [-1, 1]) bar(c.paper, P.woodDark, f, [u + du, y, v + s * 0.75], [u + du, y + 0.72, v], 0.06, 0.06)
  }
}

/** a ceiling fan turning (w05's), its rod up to the ceiling at `ceil` */
function fan(c: Ctx, f: Frame, u: number, v: number, y: number, ceil: number, rate = TAU / 1.4) {
  const s = c.spin(f, [u, y, v], [0, 1, 0], rate)
  bar(s, P.steel, f, [u, y, v], [u, ceil, v], 0.04)
  cyl(s, P.steel, f, u, v, 0.14, y - 0.12, y + 0.05, 8, P.steel)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU
    bar(s, P.woodDark, f, [u + Math.cos(a) * 0.12, y - 0.04, v + Math.sin(a) * 0.12], [u + Math.cos(a) * 0.75, y - 0.06, v + Math.sin(a) * 0.75], 0.16, 0.02)
  }
}

/** a wall's room-name board over a door, on a face of constant v (facing nv) or constant u */
function sign(c: Ctx, f: Frame, key: PrintKey, at: V3, face: V3, w = 1.6, h = 0.4) {
  c.prints.put(key, f, at, w, h, face, 0.05)
}

// ── the auditorio ─────────────────────────────────────────────────────────────────────────────────────────────────

function foyer(c: Ctx) {
  const y = A_FLOOR
  // the taquilla booth on its counter: corner posts, glass on its two open sides, a roof, the board
  const [u0, u1, v0, v1] = [-23.9, -21.5, -4.6, -2.4]
  for (const [u, v] of [[u0 + 0.05, v0 + 0.05], [u1 - 0.05, v0 + 0.05], [u1 - 0.05, v1 - 0.05], [u0 + 0.05, v1 - 0.05]] as V2[]) box(c.paper, P.woodDark, A, u - 0.05, u + 0.05, y + 1.1, y + 2.35, v - 0.05, v + 0.05, { top: false })
  quad(c.mirror, P.window, A, [[u1 - 0.05, y + 1.2, v0 + 0.1], [u1 - 0.05, y + 1.2, v1 - 0.1], [u1 - 0.05, y + 2.3, v1 - 0.1], [u1 - 0.05, y + 2.3, v0 + 0.1]], [1, 0, 0])
  quad(c.mirror, P.window, A, [[u0 + 0.1, y + 1.2, v1 - 0.05], [u1 - 0.1, y + 1.2, v1 - 0.05], [u1 - 0.1, y + 2.3, v1 - 0.05], [u0 + 0.1, y + 2.3, v1 - 0.05]], [0, 0, 1])
  box(c.paper, P.woodDark, A, u0 - 0.1, u1 + 0.15, y + 2.35, y + 2.75, v0 - 0.1, v1 + 0.1, { bottom: true })
  sign(c, A, 'taquilla', [u1 + 0.15, y + 2.55, (v0 + v1) / 2], [1, 0, 0], 1.6, 0.36)
  c.person(A, -23.0, y, -3.5, [1, 0], 101)
  for (let k = 0; k < 4; k++) c.person(A, -20.7 + k * 0.75, y, -3.5 + (k % 2) * 0.15, [-1, 0], 110 + k, k === 3 ? 'kid' : 'stand')
  // the café: its back shelf of bottles and cups, the coffee machine, stools, the barista and two customers
  box(c.paper, P.woodDark, A, -23.4, -18.6, y + 0.9, y + 2.5, AP.s - 0.4, AP.s, { sides: [undefined, undefined, P.woodDark] })
  const r = rng(7)
  for (const yy of [y + 1.3, y + 1.85])
    for (let u = -23.2; u < -18.8; u += 0.22) cyl(c.paper, BRIGHT[Math.floor(r() * 8)]!, A, u, AP.s - 0.2, 0.06, yy, yy + 0.22 + r() * 0.1, 5)
  box(c.paper, P.steel, A, -22.6, -21.9, y + 1.1, y + 1.55, 8.9, 9.35)
  for (const u of [-22.8, -21.6, -20.4, -19.2]) {
    cyl(c.paper, P.steel, A, u, 8.3, 0.03, y, y + 0.7, 4, false)
    cyl(c.paper, P.seatRed, A, u, 8.3, 0.2, y + 0.7, y + 0.78, 8)
  }
  sign(c, A, 'cafe', [-21.0, y + 3.0, AP.s], [0, 0, -1], 1.2, 0.4)
  c.person(A, -21.2, y, 9.95, [0, -1], 120)
  c.person(A, -22.8, y, 8.2, [0, 1], 121)
  c.person(A, -20.4, y, 8.15, [0, 1], 122)
  // the red runner from the doors to the hall's door, the posters, the hall's name over its doors
  quad(c.inlay, P.carpetRed, A, [[-22.5, y + 0.04, 0.1], [-14.8, y + 0.04, 0.1], [-14.8, y + 0.04, 1.5], [-22.5, y + 0.04, 1.5]], [0, 1, 0])
  c.prints.put('recital', A, [AP.w, y + 1.9, -7.4], 1.0, 1.5, [1, 0, 0])
  c.prints.put('cuarteto', A, [AP.w, y + 1.9, -5.8], 1.0, 1.5, [1, 0, 0])
  c.prints.put('danzaPoster', A, [AP.w, y + 1.9, 8.2], 1.0, 1.5, [1, 0, 0])
  c.prints.put('auditorio', A, [AP.foyerHall - 0.125, y + 3.4, -2.6], 4.4, 0.55, [-1, 0, 0])
  // Déco benches, palms in pots by the doors, groups waiting, an usher at each hall door
  for (const v of [4.6, 6.6]) box(c.paper, P.woodDark, A, -19.4, -16.8, y, y + 0.45, v - 0.25, v + 0.25, { top: P.seatRed })
  potPlant(c, A, -22.0, -0.1, y, 1.5)
  potPlant(c, A, -22.0, 5.6, y, 1.5)
  potPlant(c, A, -15.4, 9.8, y, 1.4)
  c.person(A, -18.6, y + 0.45, 4.6, [0, 1], 130, 'sit')
  c.person(A, -17.6, y + 0.45, 4.6, [0, 1], 131, 'sit')
  c.person(A, -18.1, y + 0.45, 6.6, [0, -1], 132, 'sit')
  for (const [u, v, fu, fv, sd] of [[-17.2, -0.8, 1, 0, 133], [-16.6, -0.2, -1, 0, 134], [-17.0, -6.2, 0, 1, 135], [-16.3, -5.8, -1, 0, 136], [-19.8, 2.4, 1, 0, 137]] as [number, number, number, number, number][])
    c.person(A, u, y, v, [fu, fv], sd, sd === 137 ? 'kid' : 'stand', sd === 134)
  c.person(A, -15.1, y, -4.6, [-1, 0], 138)
  c.person(A, -15.1, y, 2.2, [-1, 0], 139)
  // the windows of the pylon (w04: two tall ones over the porch's north side) and the upper block's
  for (const v of [-4.0, -2.4]) winU(c, A, AP.w, 1, v, y + 1.4, y + 5.2, 1.1)
  for (const v of [-9.0, -7.5]) winU(c, A, AP.w, 1, v, 4.6, 6.2, 0.9)
}

function hall(c: Ctx) {
  const y = A_FLOOR
  const r = rng(3)
  // the chairs and their audience (two in three seats taken), facing the stage
  let seed = 200
  for (const u of ROWS)
    for (const [v0, v1] of ROW_BLOCKS) {
      const n = Math.floor((v1 - v0) / 0.58)
      const step = (v1 - v0) / n
      for (let k = 0; k < n; k++) {
        const v = v0 + step * (k + 0.5)
        chair(c, A, u, v, y, [1, 0])
        if (r() < 0.68) c.person(A, u + 0.02, y + 0.45, v, [1, 0], seed++, 'sit', r() < 0.08)
      }
    }
  // the balcony's benches on its tiers, its audience, and a Lotería card left on the top tier
  const tiers: [number, number, number][] = [[-10.0, A_BALC, 0], [-11.35, A_BALC + 0.35, 1], [-12.55, A_BALC + 0.7, 2], [-13.75, A_BALC + 1.05, 3]]
  for (const [u, yy] of tiers) {
    box(c.paper, P.bench, A, u - 0.25, u + 0.2, yy, yy + 0.42, -7.3, AP.arcade - 0.4)
    box(c.paper, P.bench, A, u - 0.3, u - 0.25, yy + 0.42, yy + 0.85, -7.3, AP.arcade - 0.4)
    for (let v = -6.9; v < AP.arcade - 0.6; v += 0.62) if (r() < 0.45) c.person(A, u, yy + 0.42, v, [1, 0], seed++, 'sit')
  }
  c.prints.put('loteria', A, [-13.75, A_BALC + 1.05 + 0.42 + 0.22, -7.0], 0.3, 0.45, [1, 0, 0], 0.02, 0.15)
  // the black pilasters up the walls under the trusses, the clerestory windows between them (w05)
  for (let u = -12; u <= 12; u += 4) {
    box(c.paper, P.black, A, u - 0.25, u + 0.25, y, A_BALC - 0.3, AP.n, AP.n + 0.2, { skip: [false, false, true] })
    box(c.paper, P.magenta, A, u - 0.25, u + 0.25, A_BALC - 0.3, 7.0, AP.n, AP.n + 0.2, { skip: [false, false, true] })
    box(c.paper, P.magenta, A, u - 0.25, u + 0.25, 3.25, 7.0, AP.arcade - 0.325, AP.arcade - 0.125, { skip: [false, false, false, true] })
  }
  for (let u = -10; u <= 10; u += 4) {
    winV(c, A, AP.n, 1, u, 6.4, 8.6, 1.8)
    winV(c, A, AP.arcade - 0.125, -1, u, 6.4, 8.6, 1.8)
  }
  // the fans (w05: they hang from the gable)
  for (const u of [-6, 2])
    for (const v of [-7.4, 0.6]) {
      const roof = 9.2 + 3.1 * (1 - Math.abs(v + 3.35) / 6.8)
      fan(c, A, u, v, 7.4, roof)
    }
}

function stage(c: Ctx) {
  const y = A_STAGE
  // the grand piano: its curved case on three legs, the keys toward the pianist, its lid propped open to the hall
  const outline: V2[] = [[11.9, -5.6], [11.9, -7.1], [11.55, -7.3], [11.05, -7.25], [10.6, -6.95], [10.2, -6.45], [9.75, -6.0], [9.75, -5.6]]
  const yc = y + 0.62
  const yt = y + 0.95
  const n = outline.length
  for (let k = 0; k < n; k++) {
    const a = outline[k]!
    const b = outline[(k + 1) % n]!
    const mu = (a[0] + b[0]) / 2 - 10.9
    const mv = (a[1] + b[1]) / 2 + 6.35
    quad(c.paper, P.lacquer, A, [[a[0], yc, a[1]], [b[0], yc, b[1]], [b[0], yt, b[1]], [a[0], yt, a[1]]], [mu, 0, mv])
  }
  const tris = THREE.ShapeUtils.triangulateShape(outline.map(([u, v]) => new THREE.Vector2(u, v)), [])
  for (const t of tris) quad(c.paper, P.woodDark, A, t.map((i): V3 => [outline[i]![0], yt - 0.03, outline[i]![1]]), [0, 1, 0])
  for (const t of tris) quad(c.paper, P.lacquer, A, t.map((i): V3 => [outline[i]![0], yc, outline[i]![1]]), [0, -1, 0])
  // its brass frame inside, the keyboard
  box(c.paper, P.brass, A, 10.2, 11.7, yt - 0.03, yt - 0.01, -6.9, -5.8, { skip: [true, true, true, true] })
  box(c.paper, P.lacquer, A, 9.85, 11.8, yc - 0.05, yc + 0.12, -5.6, -5.3)
  box(c.paper, P.keys, A, 9.95, 11.7, yc + 0.12, yc + 0.15, -5.55, -5.32, { sides: [P.lacquer, P.lacquer, P.lacquer, P.white] })
  for (const [u, v] of [[11.75, -5.75], [11.75, -6.95], [10.1, -6.1]] as V2[]) box(c.paper, P.lacquer, A, u - 0.06, u + 0.06, y, yc, v - 0.06, v + 0.06, { top: false })
  // the lid, hinged on the straight side, propped up toward the hall
  const tilt = 0.6
  const lid = outline.map(([u, v]): V3 => {
    const d = 11.9 - u
    return [11.9 - d * Math.cos(tilt), yt + 0.02 + d * Math.sin(tilt), v]
  })
  const lt = THREE.ShapeUtils.triangulateShape(outline.map(([u, v]) => new THREE.Vector2(u, v)), [])
  for (const t of lt) quad(c.paper, P.lacquer, A, t.map((i) => lid[i]!), [-Math.sin(tilt), Math.cos(tilt), 0])
  bar(c.paper, P.lacquer, A, [10.5, yt, -6.6], [lid[5]![0] + 0.05, lid[5]![1] - 0.02, -6.5], 0.03)
  // its bench and pianist, the soprano beside it, the string quartet in an arc, their stands
  box(c.paper, P.lacquer, A, 10.4, 11.3, y, y + 0.5, -5.15, -4.8)
  c.person(A, 10.85, y + 0.5, -4.95, [0, -1], 301, 'sit')
  c.person(A, 8.3, y, -5.8, [-1, 0], 302, 'stand', true)
  const quartet: [number, number][] = [[9.6, -3.2], [9.1, -2.0], [9.1, -0.7], [9.6, 0.5]]
  for (const [k, [u, v]] of quartet.entries()) {
    chair(c, A, u, v, y, [-1, 0], P.black)
    c.person(A, u - 0.02, y + 0.45, v, [-1, 0], 310 + k, 'sit')
    stand(c, A, u - 0.95, v, y, [1, 0])
    if (k === 3) cello(c, A, u - 0.42, v + 0.1, y, 1, [0.12, 0])
    else ball(c.paper, P.wood, A, [u - 0.15, y + 1.32, v - 0.18], 0.1, 0, [0.6, 0.45, 1.5])
  }
  // the curtain on the stage's back wall: deep red pleats, a valance over them
  const cu = AP.stageBack - 0.125 - 0.02
  const v0 = AP.n + 0.1
  const v1 = AP.arcade - 0.2
  const pleats = Math.round((v1 - v0) / 0.4)
  for (let k = 0; k < pleats; k++) {
    const a = v0 + ((v1 - v0) * k) / pleats
    const b = v0 + ((v1 - v0) * (k + 0.5)) / pleats
    const e = v0 + ((v1 - v0) * (k + 1)) / pleats
    quad(c.paper, P.curtain, A, [[cu, y + 0.02, a], [cu - 0.18, y + 0.02, b], [cu - 0.18, 6.4, b], [cu, 6.4, a]], [-1, 0, -1])
    quad(c.paper, P.curtain, A, [[cu - 0.18, y + 0.02, b], [cu, y + 0.02, e], [cu, 6.4, e], [cu - 0.18, 6.4, b]], [-1, 0, 1])
  }
  box(c.paper, P.curtain, A, cu - 0.32, cu, 6.0, 6.8, v0, v1, { top: false, bottom: true })
  // two monitors on the stage's lip, a vase of flowers for the soprano
  for (const v of [-6.0, -0.5]) {
    const u = AP.stage.u - 1.8 * 0.7 + 0.6
    box(c.paper, P.black, A, u - 0.25, u + 0.25, y, y + 0.32, v - 0.3, v + 0.3)
  }
  potPlant(c, A, 8.6, -8.9, y, 1.0)
}

function backstage(c: Ctx) {
  const y = A_STAGE
  // the costume rack: its frame and costumes in bright paper
  const [u0, u1, v0, v1] = [18.0, 22.0, -1.6, -1.0]
  for (const u of [u0 + 0.05, u1 - 0.05]) bar(c.paper, P.steel, A, [u, y, (v0 + v1) / 2], [u, y + 1.8, (v0 + v1) / 2], 0.05)
  bar(c.paper, P.steel, A, [u0, y + 1.8, (v0 + v1) / 2], [u1, y + 1.8, (v0 + v1) / 2], 0.04)
  for (let k = 0; k < 11; k++) {
    const u = u0 + 0.25 + k * 0.33
    box(c.paper, BRIGHT[k % BRIGHT.length]!, A, u - 0.13, u + 0.13, y + 0.55 + (k % 3) * 0.1, y + 1.72, v0 + 0.05, v1 - 0.05)
  }
  // the stage manager's desk by the north wing (its lamp, the cue light), a ladder, the props of the night's opera
  box(c.paper, P.black, A, 15.1, 16.3, y, y + 0.95, -8.0, -7.2, { top: P.woodDark })
  box(c.paper, P.steel, A, 15.3, 16.0, y + 0.95, y + 1.05, -7.9, -7.3)
  ball(c.paper, P.glow, A, [16.1, y + 1.25, -7.4], 0.08)
  c.person(A, 15.8, y, -6.7, [0, -1], 401)
  bar(c.paper, P.steel, A, [24.4, y, -5.0], [24.75, y + 3.5, -5.0], 0.05)
  bar(c.paper, P.steel, A, [24.4, y, -4.4], [24.75, y + 3.5, -4.4], 0.05)
  for (let k = 1; k < 10; k++) bar(c.paper, P.steel, A, [24.4 + 0.035 * k, y + 0.35 * k, -5.0], [24.4 + 0.035 * k, y + 0.35 * k, -4.4], 0.03)
  // a painted moon and a cardboard star leaning on the north wall
  const moon = c.paper
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * TAU
    const a1 = ((k + 1) / 10) * TAU
    quad(moon, P.yellow, A, [[20, y + 1.5, AP.n + 0.1], [20 + Math.cos(a0) * 1.1, y + 1.5 + Math.sin(a0) * 1.1, AP.n + 0.1], [20 + Math.cos(a1) * 1.1, y + 1.5 + Math.sin(a1) * 1.1, AP.n + 0.1]], [0, 0, 1])
  }
  c.person(A, 20.5, y, -4.6, [-1, 0], 402, 'stand', true)
  c.person(A, 21.4, y, -4.9, [-1, 0], 403)
  // the dressing room: mirrors ringed with bulbs over the counter, chairs, performers making up
  const dv = AP.s
  for (let k = 0; k < 4; k++) {
    const u = 16.4 + k * 2.2
    quad(c.mirror, P.mirror, A, [[u - 0.6, 2.0, dv - 0.05], [u + 0.6, 2.0, dv - 0.05], [u + 0.6, 3.0, dv - 0.05], [u - 0.6, 3.0, dv - 0.05]], [0, 0, -1])
    for (let b = 0; b < 5; b++) {
      ball(c.paper, P.glow, A, [u - 0.7, 2.1 + b * 0.22, dv - 0.08], 0.05)
      ball(c.paper, P.glow, A, [u + 0.7, 2.1 + b * 0.22, dv - 0.08], 0.05)
    }
    chair(c, A, u, 9.2, y, [0, 1], P.seatRed)
    if (k !== 2) c.person(A, u, y + 0.45, 9.25, [0, 1], 410 + k, 'sit')
  }
  sign(c, A, 'camerinos', [16.8, y + 2.9, AP.backSouth - 0.125], [0, 0, -1], 1.4, 0.35)
  // a second rack of costumes along the east wall
  bar(c.paper, P.steel, A, [24.3, y + 1.7, 4.0], [24.3, y + 1.7, 8.0], 0.04)
  for (const v of [4.0, 8.0]) bar(c.paper, P.steel, A, [24.3, y, v], [24.3, y + 1.7, v], 0.04)
  for (let k = 0; k < 10; k++) box(c.paper, BRIGHT[(k + 3) % BRIGHT.length]!, A, 24.0, 24.55, y + 0.6 + (k % 2) * 0.15, y + 1.62, 4.2 + k * 0.38, 4.5 + k * 0.38)
}

function aisle(c: Ctx) {
  const y = A_FLOOR
  const back = AP.aisleBack - 0.125
  // mannequins in the opera's costumes, posters, benches, visitors
  for (const [k, u] of [-11, -7.5, -1.5].entries()) {
    cyl(c.paper, P.black, A, u, back - 0.6, 0.25, y, y + 0.05, 8)
    bar(c.paper, P.steel, A, [u, y, back - 0.6], [u, y + 0.6, back - 0.6], 0.04)
    cyl(c.paper, BRIGHT[(k * 3 + 1) % 8]!, A, u, back - 0.6, 0.45, y + 0.6, y + 1.55, 8, BRIGHT[(k * 3 + 1) % 8]!, 0.18)
    ball(c.paper, P.white, A, [u, y + 1.75, back - 0.6], 0.13)
  }
  c.prints.put('recital', A, [-4.0, y + 1.9, back], 1.0, 1.5, [0, 0, -1])
  c.prints.put('cuarteto', A, [1.5, y + 1.9, back], 1.0, 1.5, [0, 0, -1])
  c.prints.put('danzaPoster', A, [8.0, y + 1.9, back], 1.0, 1.5, [0, 0, -1])
  sign(c, A, 'ensayo', [-5.2, y + 3.0, back], [0, 0, -1], 1.5, 0.36)
  sign(c, A, 'utileria', [4.8, y + 3.0, back], [0, 0, -1], 1.5, 0.36)
  box(c.paper, P.woodDark, A, 9.5, 11.5, y, y + 0.45, 6.4, 6.9, { top: P.seatRed })
  c.person(A, -9.4, y, 5.4, [0, 1], 420)
  c.person(A, -8.8, y, 5.5, [0, 1], 421, 'kid')
  c.person(A, 10.5, y + 0.45, 6.65, [0, -1], 422, 'sit')
  // the rehearsal room: an upright piano, a singer and her coach; the props store: crates, a throne, a cardboard tree
  const rv = AP.s
  box(c.paper, P.woodDark, A, -10.0, -8.4, y, y + 1.3, rv - 0.65, rv - 0.05)
  box(c.paper, P.keys, A, -9.9, -8.5, y + 0.72, y + 0.76, rv - 0.9, rv - 0.65, { sides: [P.woodDark, P.woodDark, P.white, P.woodDark] })
  c.person(A, -9.2, y + 0.45, rv - 1.3, [0, 1], 430, 'sit')
  box(c.paper, P.woodDark, A, -9.5, -8.9, y, y + 0.45, rv - 1.5, rv - 1.1)
  c.person(A, -6.0, y, 8.6, [-1, 0], 431, 'stand', true)
  for (let k = 0; k < 4; k++) chair(c, A, -12.8 + k * 0.6, 8.2, y, [0, 1], P.black)
  box(c.paper, P.ply, A, 11.0, 12.4, y, y + 0.9, 9.4, 10.4)
  box(c.paper, P.ply, A, 12.5, 13.6, y, y + 0.7, 9.6, 10.4)
  box(c.paper, P.gold, A, 6.0, 6.9, y, y + 0.5, 9.4, 10.2, { top: P.seatRed })
  box(c.paper, P.gold, A, 6.0, 6.9, y + 0.5, y + 1.8, 10.05, 10.2)
  tree(c, A, 2.5, 9.4, y, 2.8, 5)
}

// ── the school ────────────────────────────────────────────────────────────────────────────────────────────────────

function schoolWindows(c: Ctx) {
  for (let u = -30.4; u < 30.6; u += 2.3) {
    winV(c, S, SP.n, 1, u, 1.7, 3.8, 1.3)
    winV(c, S, SP.s, -1, u, 1.7, 3.8, 1.3)
    // (upstairs, not behind the dance studio's barre and mirror wall's opposite: the north windows over the barre)
    winV(c, S, SP.n, 1, u, 6.2, 8.4, 1.3)
    winV(c, S, SP.s, -1, u, 6.2, 8.4, 1.3)
  }
  for (let v = -10.4; v <= 10.6; v += 2.3) {
    winU(c, S, SP.w, 1, v, 1.7, 3.8, 1.3)
    winU(c, S, SP.w, 1, v, 6.2, 8.4, 1.3)
  }
  for (const v of [-16.7, -14.4, -6.6, 4.4, 6.7, 9.0, 11.3, 13.6, 15.9]) {
    winU(c, S, SP.e, -1, v, 1.7, 3.8, 1.3)
    winU(c, S, SP.e, -1, v, 6.2, 8.4, 1.3)
  }
  // the small windows high in the courtyard's walls (w06), and the ground floor's beside the doors
  for (let u = -29; u < 25; u += 2.6) {
    winV(c, S, SP.court.n, 1, u, 8.2, 8.9, 0.9)
    winV(c, S, SP.court.s, -1, u, 8.2, 8.9, 0.9)
  }
}

function vestibulo(c: Ctx) {
  const y = S_FLOOR
  sign(c, S, 'escuela', [29.3, y + 2.3, 3.4], [0, 0, -1], 3.2, 0.6)
  c.prints.put('talleres', S, [SP.e, y + 1.8, -2.75], 0.9, 1.2, [-1, 0, 0])
  c.prints.put('septentrional', S, [SP.court.e + 0.25, y + 1.8, 3.0], 0.8, 1.2, [1, 0, 0])
  box(c.paper, P.steel, S, 29.6, 30.3, y + 1.1, y + 1.5, 2.2, 2.6)
  c.person(S, 29.3, y, 3.1, [0, -1], 501)
  c.person(S, 28.8, y, 1.4, [0, 1], 502)
  c.person(S, 29.6, y, 1.3, [0, 1], 503, 'kid')
  potPlant(c, S, 31.2, -3.0, y, 1.6)
  potPlant(c, S, 31.2, 2.9, y, 1.6)
  // a bench in the stair hall, a kid racing to the flight
  box(c.paper, P.wood, S, 26.7, 27.2, y, y + 0.45, -9.5, -6.5)
  c.person(S, 26.95, y + 0.45, -8.0, [1, 0], 504, 'sit')
  c.person(S, 29.0, y, -6.0, [0, -1], 505, 'kid', true)
  // the exhibition: sculptures on the plinths, framed paintings on its walls, visitors
  for (const [k, v] of [6.5, 10.5].entries()) {
    const yy = y + 1.0
    if (k === 0) for (let b = 0; b < 4; b++) ball(c.paper, BRIGHT[b * 2]!, S, [28.9, yy + 0.14 + b * 0.24, v], 0.16 - b * 0.02, 0)
    else for (let b = 0; b < 5; b++) box(c.paper, BRIGHT[b + 1]!, S, 28.9 - 0.2 + b * 0.04, 28.9 + 0.2 - b * 0.04, yy + b * 0.2, yy + b * 0.2 + 0.18, v - 0.2 + b * 0.03, v + 0.2 - b * 0.03)
  }
  for (const [k, v] of [5.0, 8.0, 11.0].entries()) c.prints.put(`painting${k}` as PrintKey, S, [SP.e, y + 1.9, v], 0.9, 1.1, [-1, 0, 0])
  for (const [k, v] of [5.5, 11.0].entries()) c.prints.put(`painting${k + 3}` as PrintKey, S, [SP.court.e + 0.25, y + 1.9, v], 0.9, 1.1, [1, 0, 0])
  c.person(S, 30.3, y, 8.0, [1, 0], 506)
  c.person(S, 27.6, y, 9.6, [-1, 0], 507)
  sign(c, S, 'expo', [SP.court.e, y + 3.0, 7.8], [-1, 0, 0], 1.5, 0.36)
}

function groundRooms(c: Ctx) {
  const y = S_FLOOR
  const nv = SP.court.n
  // the gráfica: the press (its bed, frames and roller; its star wheel turning), the drying line of prints, the inking
  // table, the plan chest, the printmaker and her students
  const pu = -25.2
  // the press's stand: four legs, rails under the bed, and the two cheeks carrying the roller (an etching press)
  for (const u of [-26.1, -24.3]) for (const v of [-17.3, -15.7]) bar(c.paper, P.steel, S, [u, y, v], [u, y + 0.8, v], 0.08)
  for (const v of [-17.3, -15.7]) {
    bar(c.paper, P.steel, S, [-26.2, y + 0.78, v], [-24.2, y + 0.78, v], 0.08)
    for (const du of [-0.3, 0.3]) bar(c.paper, P.steel, S, [pu + du, y + 0.8, v], [pu + du * 0.4, y + 1.38, v], 0.09)
    bar(c.paper, P.steel, S, [pu - 0.2, y + 1.38, v], [pu + 0.2, y + 1.38, v], 0.1)
  }
  box(c.paper, P.steel, S, -26.2, -24.2, y + 0.78, y + 0.84, -17.2, -15.8)
  box(c.paper, P.woodDark, S, -26.4, -24.0, y + 0.85, y + 0.92, -17.0, -16.0)
  drum(c.paper, P.steel, S, [pu, y + 1.1, -16.5], [0, 0, 1], 0.85, 0.17)
  const wheel = c.spin(S, [pu, y + 1.1, -15.35], [0, 0, 1], TAU / 7)
  drum(wheel, P.steel, S, [pu, y + 1.1, -15.4], [0, 0, 1], 0.06, 0.09, 8)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI
    const d: V3 = [Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0]
    bar(wheel, P.steel, S, [pu - d[0], y + 1.1 - d[1], -15.35], [pu + d[0], y + 1.1 + d[1], -15.35], 0.05)
    for (const s of [-1, 1]) ball(wheel, P.red, S, [pu + d[0] * s, y + 1.1 + d[1] * s, -15.35], 0.06)
  }
  bar(c.paper, P.steel, S, [-31.6, y + 2.4, -14.0], [-20.0, y + 2.4, -14.0], 0.02)
  for (let k = 0; k < 12; k++) c.prints.put(`lino${k % 6}` as PrintKey, S, [-31.0 + k * 0.95, y + 2.05, -14.0], 0.5, 0.65, [0, 0, 1], 0.01)
  for (let k = 0; k < 8; k++) cyl(c.paper, BRIGHT[k]!, S, -17.6 + k * 0.7, -15.9, 0.07, y + 0.9, y + 1.0, 6)
  box(c.paper, P.steel, S, -31.6, -30.6, y, y + 1.0, -18.4, -15.4)
  c.prints.put('septentrional', S, [-6.125, y + 1.9, -16.0], 0.8, 1.2, [-1, 0, 0])
  c.person(S, -23.6, y, -16.5, [-1, 0], 601)
  c.person(S, -16.0, y, -14.6, [0, -1], 602)
  c.person(S, -14.2, y, -14.6, [0, -1], 603)
  c.person(S, -15.0, y, -17.2, [0, 1], 604)
  sign(c, S, 'grafica', [-19.1, y + 2.85, nv], [0, 0, 1], 1.7, 0.4)
  // the offices: desks with screens, chairs, filing cabinets
  for (let k = 0; k < 6; k++) {
    const u = -3 + k * 5.5
    table(c, S, u - 0.8, u + 0.8, y, y + 0.75, -17.6, -16.8, P.white)
    box(c.paper, P.black, S, u - 0.3, u + 0.3, y + 0.75, y + 1.15, -17.5, -17.4)
    chair(c, S, u, -16.2, y, [0, -1], P.blue)
    if (k % 2 === 0) c.person(S, u, y + 0.45, -16.15, [0, -1], 610 + k, 'sit')
  }
  for (let k = 0; k < 3; k++) box(c.paper, P.steel, S, 20 + k * 0.6, 20.55 + k * 0.6, y, y + 1.4, -18.6, -18.1)
  sign(c, S, 'oficinas', [8.9, y + 2.85, nv], [0, 0, 1], 1.5, 0.36)
  // the theatre room: a circle of chairs, a scene being read
  const sv = SP.court.s
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU
    const u = -16 + Math.cos(a) * 2.2
    const v = 16.0 + Math.sin(a) * 1.6
    const fu = -Math.cos(a)
    const fv = -Math.sin(a)
    const ax: V2 = Math.abs(fu) > Math.abs(fv) ? [Math.sign(fu), 0] : [0, Math.sign(fv)]
    chair(c, S, u, v, y, ax, P.yellow)
    if (k % 3 !== 1) c.person(S, u, y + 0.45, v, [fu, fv], 620 + k, 'sit')
  }
  c.person(S, -16, y, 16.0, [1, 0], 631, 'stand', true)
  sign(c, S, 'teatro', [-15.1, y + 2.85, sv], [0, 0, -1], 1.6, 0.4)
  // the teachers' room: two long tables, a coffee corner
  for (const u of [8, 18]) {
    table(c, S, u - 2.5, u + 2.5, y, y + 0.75, 15.2, 16.4)
    for (let k = 0; k < 4; k++) {
      chair(c, S, u - 1.8 + k * 1.2, 14.7, y, [0, 1], P.green)
      chair(c, S, u - 1.8 + k * 1.2, 16.9, y, [0, -1], P.green)
    }
  }
  c.person(S, 6.8, y + 0.45, 14.7, [0, 1], 640, 'sit')
  c.person(S, 19.2, y + 0.45, 16.9, [0, -1], 641, 'sit')
  c.person(S, 27.0, y, 17.6, [0, 1], 642)
  box(c.paper, P.wood, S, 26.0, 28.4, y, y + 0.9, 18.0, 18.6, { top: P.woodDark })
  sign(c, S, 'maestros', [12.9, y + 2.85, sv], [0, 0, -1], 1.6, 0.4)
}

function patio(c: Ctx) {
  const y = S_PATIO
  // the planters' palms and trees, the west planter's ferns (w06)
  palm(c, S, -22, -9.5, y + 0.5, 4.2, 1)
  palm(c, S, -18, -9.5, y + 0.5, 3.6, 2)
  tree(c, S, 6, -9.5, y + 0.5, 3.4, 3)
  palm(c, S, 10, -9.5, y + 0.5, 4.0, 4)
  palm(c, S, -14, 9.5, y + 0.5, 4.4, 5)
  tree(c, S, 16, 9.5, y + 0.5, 3.6, 6)
  for (let k = 0; k < 5; k++) potPlant(c, S, -26.6, -4 + k * 2, y + 0.42, 1.2)
  // the picnic tables (their bright tops), students at them
  const tops = [P.green, P.yellow, P.blue, P.red, P.green, P.yellow]
  const sit = rng(11)
  for (const [k, [u, v]] of TABLES.entries()) {
    picnic(c, S, u, v, y, tops[k]!)
    for (const s of [-1, 1]) for (const du of [-0.5, 0.5]) if (sit() < 0.6) c.person(S, u + du, y + 0.45, v + s * 0.62, [0, -s], 700 + k * 4 + (s + 1) + (du > 0 ? 1 : 0), 'sit')
  }
  // the papel picado strung across the courtyard between the upper galleries' parapets
  const strings = [-20, -6, 4, 18]
  const g = SP.gallery
  for (const [si, u] of strings.entries()) {
    const n = 34
    let prev: V3 | null = null
    for (let k = 0; k <= n; k++) {
      const t = k / n
      const v = g.n + (g.s - g.n) * t
      const yy = S_UP + 0.95 - 0.7 * Math.sin(Math.PI * t)
      const pt: V3 = [u, yy, v]
      if (prev) bar(c.paper, P.white, S, prev, pt, 0.015)
      if (k > 0 && k < n) quad(c.paper, BRIGHT[(k + si * 3) % 8]!, S, [[u, yy - 0.5, v - 0.2], [u, yy - 0.5, v + 0.2], [u, yy - 0.02, v + 0.2], [u, yy - 0.02, v - 0.2]], [1, 0, 0])
      prev = pt
    }
  }
  // the piñata over the tarima: a seven-pointed star in crepe, hung from a rope across the courtyard; kids round it,
  // one blindfolded with the stick (the user's game: a piñata indoors)
  const [tu, tv] = TARIMA
  let prev: V3 | null = null
  for (let k = 0; k <= 20; k++) {
    const t = k / 20
    const v = g.n + (g.s - g.n) * t
    const sag = 1.1 * Math.sin(Math.PI * t)
    const pt: V3 = [tu, S_UP + 1.0 - sag, v]
    if (prev) bar(c.paper, P.woodDark, S, prev, pt, 0.025)
    prev = pt
  }
  const ropeY = S_UP + 1.0 - 1.1 * Math.sin(Math.PI * ((tv - g.n) / (g.s - g.n)))
  const py = 3.7
  bar(c.paper, P.woodDark, S, [tu, py + 0.45, tv], [tu, ropeY, tv], 0.02)
  ball(c.paper, P.crepe, S, [tu, py, tv], 0.45, 1)
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU
    const d: V3 = [Math.cos(a), Math.sin(a) * 0.55 - 0.1, Math.sin(a) * 0.35]
    const l = Math.hypot(...d)
    const dir: V3 = [d[0] / l, d[1] / l, d[2] / l]
    cone(c.paper, BRIGHT[k % 8]!, S, [tu + dir[0] * 0.35, py + dir[1] * 0.35, tv + dir[2] * 0.35], dir, 0.75, 0.16)
    const tip: V3 = [tu + dir[0] * 1.1, py + dir[1] * 1.1, tv + dir[2] * 1.1]
    bar(c.paper, BRIGHT[(k + 3) % 8]!, S, tip, [tip[0], tip[1] - 0.5, tip[2]], 0.05, 0.02)
  }
  c.person(S, tu - 0.4, y + 0.35, tv + 0.9, [0, -1], 750, 'kid', true)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.4
    c.person(S, tu + Math.cos(a) * 2.3, y + 0.35, tv + Math.sin(a) * 2.3, [-Math.cos(a), -Math.sin(a)], 751 + k, 'kid', k % 2 === 0)
  }
  c.person(S, tu + 3.6, y, tv - 2.4, [-1, 0.5], 760, 'stand', true)
  // more students crossing, at the steps, leaning on the parapets upstairs
  for (const [u, v, fu, fv, sd] of [[-20, 0, 1, 0, 770], [0, -6, 0, 1, 771], [2, 7, -1, 0, 772], [20, 4, 0, -1, 773], [-24, -2, 1, 0, 774]] as [number, number, number, number, number][]) c.person(S, u, y, v, [fu, fv], sd)
  for (const [u, sd] of [[-12, 780], [-2, 781], [14, 782]] as [number, number][]) {
    c.person(S, u, S_UP, g.n - 0.5, [0, 1], sd)
    c.person(S, u + 8, S_UP, g.s + 0.5, [0, -1], sd + 10)
  }
}

function upstairs(c: Ctx) {
  const y = S_UP
  const nv = SP.court.n - 0.25
  const sv = SP.court.s + 0.25
  const top = S_CEIL.rooms
  // ── the dance studio: its honey floor, the mirror wall and barres, the turntable spinning, the class in two rows
  const [d0, d1] = ROOMS.north[0]!
  quad(c.inlay, P.danceFloor, S, [[d0 + 0.2, y + 0.04, SP.n + 0.2], [d1 - 0.3, y + 0.04, SP.n + 0.2], [d1 - 0.3, y + 0.04, nv - 0.2], [d0 + 0.2, y + 0.04, nv - 0.2]], [0, 1, 0])
  for (const [a, b] of [[d0 + 0.3, -11.6], [-9.4, d1 - 0.3]] as V2[]) quad(c.mirror, P.mirror, S, [[a, y + 0.3, nv - 0.05], [b, y + 0.3, nv - 0.05], [b, y + 2.4, nv - 0.05], [a, y + 2.4, nv - 0.05]], [0, 0, -1])
  bar(c.paper, P.wood, S, [d0 + 0.4, y + 1.0, nv - 0.32], [-11.8, y + 1.0, nv - 0.32], 0.05)
  bar(c.paper, P.wood, S, [d0 + 0.4, y + 1.0, SP.n + 0.3], [d1 - 0.4, y + 1.0, SP.n + 0.3], 0.05)
  for (let u = d0 + 1; u < d1 - 0.5; u += 2.5) {
    if (u < -11.8) bar(c.paper, P.steel, S, [u, y + 1.0, nv - 0.32], [u, y + 1.0, nv - 0.02], 0.03)
    bar(c.paper, P.steel, S, [u, y + 1.0, SP.n + 0.3], [u, y + 1.0, SP.n], 0.03)
  }
  // the turntable and its speakers on the cabinet
  box(c.paper, P.black, S, -30.9, -30.1, y + 0.8, y + 0.88, -17.9, -17.1)
  const plat = c.spin(S, [-30.5, y + 0.9, -17.5], [0, 1, 0], TAU * 0.55)
  cyl(plat, P.black, S, -30.5, -17.5, 0.3, y + 0.88, y + 0.91, 12, P.black)
  cyl(plat, P.red, S, -30.5, -17.5, 0.1, y + 0.91, y + 0.92, 8, P.red)
  bar(c.paper, P.steel, S, [-30.2, y + 0.95, -17.15], [-30.45, y + 0.93, -17.45], 0.02)
  for (const v of [-18.4, -16.6]) box(c.paper, P.black, S, -31.0, -30.4, y, y + 1.1, v - 0.25, v + 0.25)
  // the class in three staggered rows facing the mirror, each turned a little (a pose, a port de bras)
  for (let k = 0; k < 13; k++) {
    const row = k % 3
    const u = -29.2 + Math.floor(k / 3) * 2.6 + row * 0.9
    const v = -17.6 + row * 1.25
    const turn = ((k * 37) % 7) / 7 - 0.5
    c.person(S, u, y, v, [turn, 1], 801 + k, k % 5 === 2 ? 'kid' : 'stand', k % 2 === 0)
  }
  c.person(S, -16.5, y, -14.1, [0, -1], 810, 'stand', true)
  sign(c, S, 'danza', [-10.5, y + 2.85, SP.court.n], [0, 0, 1], 1.4, 0.36)
  // ── the music room: its rug, the upright piano with its metronome, the drum kit, the stands in an arc, the cellos and
  // guitars, the chalkboard of staves, the fan turning
  const [m0, m1] = ROOMS.north[1]!
  quad(c.inlay, P.rug, S, [[m0 + 2, y + 0.04, -17.6], [m1 - 2, y + 0.04, -17.6], [m1 - 2, y + 0.04, -14.2], [m0 + 2, y + 0.04, -14.2]], [0, 1, 0])
  box(c.paper, P.lacquer, S, -6.6, -4.9, y, y + 1.25, -18.65, -18.0)
  box(c.paper, P.keys, S, -6.5, -5.0, y + 0.72, y + 0.76, -18.0, -17.78, { sides: [P.lacquer, P.lacquer, P.lacquer, P.white] })
  cone(c.paper, P.woodDark, S, [-5.3, y + 1.25, -18.3], [0, 1, 0], 0.25, 0.08, 4)
  box(c.paper, P.lacquer, S, -6.2, -5.3, y, y + 0.48, -17.4, -17.05)
  c.person(S, -5.75, y + 0.48, -17.2, [0, -1], 820, 'sit')
  // the drums
  drum(c.paper, P.white, S, [9.3, y + 0.32, -17.6], [0, 0, 1], 0.2, 0.3, 10, P.red)
  for (const [u, v, h] of [[8.6, -16.9, 0.62], [9.9, -16.9, 0.62], [9.0, -17.2, 0.75], [9.7, -17.3, 0.75]] as [number, number, number][]) {
    bar(c.paper, P.steel, S, [u, y, v], [u, y + h, v], 0.03)
    cyl(c.paper, P.red, S, u, v, 0.18, y + h, y + h + 0.16, 8, P.white)
  }
  for (const [u, v] of [[8.3, -17.7], [10.3, -17.6]] as V2[]) {
    bar(c.paper, P.steel, S, [u, y, v], [u, y + 1.1, v], 0.03)
    cyl(c.paper, P.brass, S, u, v, 0.3, y + 1.1, y + 1.12, 10, P.brass)
  }
  c.person(S, 9.3, y + 0.5, -16.5, [0, -1], 821, 'sit')
  cyl(c.paper, P.black, S, 9.3, -16.5, 0.18, y, y + 0.5, 8)
  // the ensemble: chairs and stands in an arc facing the teacher, a cello and a guitar among them
  for (let k = 0; k < 6; k++) {
    const a = Math.PI * (0.15 + (0.7 * k) / 5)
    const u = 1.5 + Math.cos(a) * 3.0
    const v = -14.2 - Math.sin(a) * 2.6
    chair(c, S, u, v, y, [0, 1], P.blue)
    c.person(S, u, y + 0.45, v, [0, 1], 830 + k, 'sit')
    stand(c, S, u, v + 0.8, y, [0, -1])
    if (k === 1) cello(c, S, u + 0.3, v + 0.35, y, 1, [0, -0.1])
    if (k === 4) cello(c, S, u - 0.3, v + 0.3, y + 0.25, 0.6, [0.15, 0])
  }
  c.person(S, 1.5, y, -13.8, [0, -1], 840, 'stand', true)
  for (const [k, v] of [-17.8, -16.6, -15.4].entries()) cello(c, S, m1 - 0.5, v, y, k === 0 ? 1 : 0.62, [0, 0])
  c.prints.put('staves', S, [m0 + 0.125, y + 1.9, -16.0], 2.6, 1.3, [1, 0, 0])
  // the xylophone in the corner
  for (let k = 0; k < 8; k++) box(c.paper, BRIGHT[k]!, S, m0 + 0.6, m0 + 1.2, y + 0.75, y + 0.8, -18.4 + k * 0.12, -18.32 + k * 0.12)
  box(c.paper, P.woodDark, S, m0 + 0.55, m0 + 1.25, y, y + 0.74, -18.45, -17.4, { sides: [P.woodDark] })
  fan(c, S, 2, -16.0, 8.4, top, TAU / 1.6)
  sign(c, S, 'musica', [10.3, y + 2.85, SP.court.n], [0, 0, 1], 1.4, 0.36)
  // ── the circus and theatre room: two aerial silks from a rigging bar, their mats, a juggler, a big ball
  const [k0, k1] = ROOMS.north[2]!
  bar(c.paper, P.steel, S, [k0 + 0.2, top - 0.15, -16.0], [k1 - 0.2, top - 0.15, -16.0], 0.12)
  for (const [u, pn] of [[18, P.red], [23, P.purple]] as [number, Paint][]) {
    quad(c.paper, pn, S, [[u - 0.12, y + 0.2, -16.0], [u + 0.12, y + 0.2, -16.0], [u + 0.08, top - 0.2, -16.0], [u - 0.08, top - 0.2, -16.0]], [0, 0, 1])
    quad(c.paper, pn, S, [[u + 0.12, y + 0.2, -15.95], [u + 0.36, y + 0.15, -15.7], [u + 0.08, top - 0.2, -15.98], [u, top - 0.2, -15.98]], [0, 0, 1])
    box(c.paper, P.mat, S, u - 1.2, u + 1.2, y, y + 0.12, -17.4, -14.6)
  }
  c.person(S, 23.2, y + 1.4, -15.9, [0, 1], 850, 'stand', true)
  c.person(S, 15.0, y, -15.0, [0, -1], 851, 'kid', true)
  c.person(S, 27.0, y, -16.0, [-1, 0], 852, 'stand', true)
  ball(c.paper, P.crepe, S, [29.0, y + 0.45, -17.2], 0.45, 1)
  for (let k = 0; k < 3; k++) ball(c.paper, BRIGHT[k * 2]!, S, [15.0 + (k - 1) * 0.25, y + 2.0 + (k % 2) * 0.3, -14.8], 0.07)
  sign(c, S, 'circo', [20.9, y + 2.85, SP.court.n], [0, 0, 1], 1.5, 0.36)
  // ── the art room: its drop cloth, the easels round a still life, the big table of paints, the potter's wheel and the
  // paper mobile turning, paintings hung to dry
  const [a0, a1] = ROOMS.south[0]!
  quad(c.inlay, P.dropCloth, S, [[a0 + 0.3, y + 0.04, sv + 0.3], [a1 - 0.3, y + 0.04, sv + 0.3], [a1 - 0.3, y + 0.04, SP.s - 0.3], [a0 + 0.3, y + 0.04, SP.s - 0.3]], [0, 1, 0])
  const still: V2 = [-9.0, 16.0]
  table(c, S, still[0] - 0.4, still[0] + 0.4, y, y + 0.8, still[1] - 0.4, still[1] + 0.4, P.white)
  ball(c.paper, P.red, S, [still[0] - 0.1, y + 0.9, still[1]], 0.1)
  ball(c.paper, P.yellow, S, [still[0] + 0.12, y + 0.88, still[1] + 0.1], 0.08)
  cyl(c.paper, P.blue, S, still[0] + 0.05, still[1] - 0.2, 0.09, y + 0.8, y + 1.15, 8, P.blue, 0.05)
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * (0.1 + k * 0.2)
    const u = still[0] + Math.cos(a) * 2.3
    const v = still[1] - Math.sin(a) * 2.0 + 0.3
    const fu = still[0] - u
    const fv = still[1] - v
    const ax: V2 = Math.abs(fu) > Math.abs(fv) ? [-Math.sign(fu), 0] : [0, -Math.sign(fv)]
    easel(c, S, u, v, y, ax, `painting${(k + 5) % 12}` as PrintKey)
    c.person(S, u - ax[0] * 0.75, y, v - ax[1] * 0.75, [ax[0], ax[1]], 860 + k, k === 3 ? 'kid' : 'stand')
  }
  for (let k = 0; k < 4; k++) {
    const u = -30.0 + k * 1.6
    easel(c, S, u, 14.3, y, [0, -1], `painting${(k + 1) % 12}` as PrintKey)
    if (k !== 2) c.person(S, u, y, 15.1, [0, -1], 870 + k)
  }
  for (let k = 0; k < 14; k++) cyl(c.paper, BRIGHT[k % 8]!, S, -23.6 + k * 0.45, 16.2, 0.07, y + 0.85, y + 0.98, 6)
  c.person(S, -20.0, y, 17.3, [0, -1], 880, 'stand', true)
  // the potter's wheel: its base, the wheel head with a pot on it turning, the potter on her stool
  box(c.paper, P.steel, S, -13.0, -12.0, y, y + 0.55, 17.0, 18.0)
  const pot = c.spin(S, [-12.5, y + 0.6, 17.5], [0, 1, 0], TAU * 0.8)
  cyl(pot, P.steel, S, -12.5, 17.5, 0.24, y + 0.55, y + 0.6, 12, P.steel)
  cyl(pot, P.clay, S, -12.5, 17.5, 0.12, y + 0.6, y + 0.8, 8, P.clay, 0.09)
  cyl(c.paper, P.wood, S, -12.5, 16.6, 0.18, y, y + 0.45, 8)
  c.person(S, -12.5, y + 0.45, 16.6, [0, 1], 881, 'sit')
  // the mobile: paper birds round two crossed rods, hung from the ceiling
  const mob = c.spin(S, [-18.0, top, 15.8], [0, 1, 0], TAU / 12)
  bar(mob, P.white, S, [-18.0, top, 15.8], [-18.0, top - 0.8, 15.8], 0.012)
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI
    bar(mob, P.woodDark, S, [-18.0 - Math.cos(a) * 0.9, top - 0.8, 15.8 - Math.sin(a) * 0.9], [-18.0 + Math.cos(a) * 0.9, top - 0.8, 15.8 + Math.sin(a) * 0.9], 0.02)
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU
    const bu = -18.0 + Math.cos(a) * 0.9
    const bv = 15.8 + Math.sin(a) * 0.9
    bar(mob, P.white, S, [bu, top - 0.8, bv], [bu, top - 1.25, bv], 0.01)
    const pn = BRIGHT[k * 2]!
    quad(mob, pn, S, [[bu - 0.28, top - 1.3, bv], [bu, top - 1.25, bv - 0.15], [bu, top - 1.25, bv + 0.15]], [0, 1, 0])
    quad(mob, pn, S, [[bu + 0.28, top - 1.28, bv], [bu, top - 1.25, bv - 0.15], [bu, top - 1.25, bv + 0.15]], [0, 1, 0])
  }
  for (let k = 0; k < 6; k++) c.prints.put(`painting${(k + 6) % 12}` as PrintKey, S, [-29.5 + k * 1.3, y + 2.4, SP.s], 0.8, 1.0, [0, 0, -1])
  sign(c, S, 'artes', [-6.3, y + 2.85, SP.court.s], [0, 0, -1], 1.5, 0.36)
  // ── the photo and film studio: a paper sweep, two softboxes, a camera on its tripod, a kid posing
  const [f0, f1] = ROOMS.south[1]!
  const sweepU: V2 = [f0 + 4, f0 + 10]
  quad(c.paper, P.yellow, S, [[sweepU[0], y + 0.6, SP.s - 0.1], [sweepU[1], y + 0.6, SP.s - 0.1], [sweepU[1], y + 3.0, SP.s - 0.1], [sweepU[0], y + 3.0, SP.s - 0.1]], [0, 0, -1])
  quad(c.paper, P.yellow, S, [[sweepU[0], y + 0.06, SP.s - 0.7], [sweepU[1], y + 0.06, SP.s - 0.7], [sweepU[1], y + 0.6, SP.s - 0.1], [sweepU[0], y + 0.6, SP.s - 0.1]], [0, 1, -1])
  quad(c.inlay, P.yellow, S, [[sweepU[0], y + 0.06, SP.s - 2.8], [sweepU[1], y + 0.06, SP.s - 2.8], [sweepU[1], y + 0.06, SP.s - 0.7], [sweepU[0], y + 0.06, SP.s - 0.7]], [0, 1, 0])
  for (const u of [sweepU[0] - 0.6, sweepU[1] + 0.6]) {
    bar(c.paper, P.steel, S, [u, y, 15.6], [u, y + 1.8, 15.6], 0.03)
    box(c.paper, P.white, S, u - 0.35, u + 0.35, y + 1.6, y + 2.2, 15.6, 15.9)
  }
  const cam: V2 = [f0 + 7, 14.4]
  for (let k = 0; k < 3; k++) bar(c.paper, P.steel, S, [cam[0] + Math.cos(k * 2.1) * 0.35, y, cam[1] + Math.sin(k * 2.1) * 0.35], [cam[0], y + 1.4, cam[1]], 0.025)
  box(c.paper, P.black, S, cam[0] - 0.15, cam[0] + 0.15, y + 1.4, y + 1.62, cam[1] - 0.1, cam[1] + 0.15)
  c.person(S, f0 + 7, y + 0.06, 17.2, [0, -1], 890, 'kid', true)
  c.person(S, cam[0] + 0.2, y, cam[1] - 0.5, [0, 1], 891)
  sign(c, S, 'foto', [12.3, y + 2.85, SP.court.s], [0, 0, -1], 1.4, 0.36)
  void f1
  // ── the library: book shelves along the south wall, reading tables, readers
  const [l0] = ROOMS.south[2]!
  for (let k = 0; k < 4; k++) shelf(c, S, 15 + 4 * k, 17.6 + 4 * k, 18.0, 18.6, y, 2.2, 900 + k, [0, -1])
  for (const u of [l0 + 4, l0 + 11]) {
    table(c, S, u - 1.2, u + 1.2, y, y + 0.75, 15.0, 16.0)
    chair(c, S, u - 0.6, 14.5, y, [0, 1], P.orange)
    chair(c, S, u + 0.6, 16.5, y, [0, -1], P.orange)
    c.person(S, u - 0.6, y + 0.45, 14.5, [0, 1], 910 + u, 'sit')
  }
  sign(c, S, 'biblioteca', [21.9, y + 2.85, SP.court.s], [0, 0, -1], 1.5, 0.36)
  // ── the reading room over the exhibition: low shelves, beanbags, kids reading
  shelf(c, S, 31.1, SP.e, -2.8, 12.4, y, 1.3, 920, [-1, 0])
  for (const [k, [u, v]] of ([[28.0, 1.0], [29.0, 4.0], [27.8, 7.0], [29.2, 10.0]] as V2[]).entries()) {
    ball(c.paper, BRIGHT[k * 2 + 1]!, S, [u, y + 0.25, v], 0.45, 1, [1, 0.6, 1])
    if (k % 2 === 0) c.person(S, u, y + 0.4, v, [-1, 0], 930 + k, 'sit')
  }
  sign(c, S, 'lectura', [SP.court.e, y + 2.85, 4.8], [-1, 0, 0], 1.5, 0.36)
}

export function furnish(c: Ctx) {
  foyer(c)
  hall(c)
  stage(c)
  backstage(c)
  aisle(c)
  schoolWindows(c)
  vestibulo(c)
  groundRooms(c)
  patio(c)
  upstairs(c)
}
