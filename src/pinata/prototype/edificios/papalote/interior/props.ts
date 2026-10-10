// PROTOTYPE — Papalote's interior: the exhibits and everything on the floors (./build.ts draws the structure). By level:
//   ground   the vestíbulo (the taquilla, the guide, the Tienda Papalote, the lift, the kites' mobile turning); the IMAX
//            lobby (the dulcería, the queue to the stair down) and Dinosaurios entre nosotros (a tyrannosaur on a
//            turntable, a triceratops, a feathered bird-dinosaur)
//   Nivel 1  COMUNICO (the TV studio, the radio desk, the telepresence wall), EXPRESO (the art workshop), SOY (the giant
//            heart, the mirrors, the height giraffe), the biodiversity tree with its monarchs circling, PEQUEÑOS under
//            the leaf (the carousel and its riders turning, the ball pit, foam blocks)
//   Nivel 2  COMPRENDO (the giant gears, the wind turbine, the robot cars racing round their table, the microscopes),
//            PERTENEZCO (the water table, the round aquarium with its fish circling, the hydroponic racks, Mi Súper)
//   Nivel 3  the dinosaur court (Einstein the apatosaurus, the fossil sandpits) under the Monstruo de Aramberri turning
//            in the atrium, the cafetería, the giant bubble with bubbles drifting round it, the star piñata, the
//            climbing sculpture, the giant Lotería
// and the people: kids and parents everywhere.
import * as THREE from 'three'
import type { Person } from '../../interior/people'
import type { Paint } from '../../kit/paint'
import { Sheet } from '../../kit/sheet'
import { type Ctx, W, asIs, block, byId, idx, uvOf, who } from './build'
import { L1, L2, L3, MA, MS, U } from './blueprint'
import { TILE_YAW, gearShape, kiteShape } from './draw'
import { FLOOR, NAVE, S3, faceTo } from './frame'
import { PAINT, ZONE } from './paint'

const C = [PAINT.red, PAINT.comprendo, PAINT.yellow, PAINT.pertenezco, PAINT.pequenos, PAINT.blue, PAINT.comunico, PAINT.expreso]
const pick = (k: number) => C[((k % C.length) + C.length) % C.length]!

/** a zone's sign hung on two cords from the slab over it (`top`): a white board, its print both ways, facing ±u (or ±v) */
function hang(c: Ctx, text: string, color: string, u: number, y: number, v: number, top: number, w = 3.2, h = 0.7, facesU = true, ground = false) {
  const sh = ground ? c.s.ground : c.s.paper
  const t = 0.06
  const prints = ground ? c.x.groundPrints : c.x.prints
  if (facesU) {
    W.box(sh, PAINT.white, u - t / 2, u + t / 2, y - h / 2 - 0.05, y + h / 2 + 0.05, v - w / 2 - 0.05, v + w / 2 + 0.05)
    for (const k of [-1, 1]) prints.push({ text, size: [w, h], board: color, ink: '#ffffff', at: U(u + k * (t / 2 + 0.04), y, v), yaw: faceTo(k, 0) })
  } else {
    W.box(sh, PAINT.white, u - w / 2 - 0.05, u + w / 2 + 0.05, y - h / 2 - 0.05, y + h / 2 + 0.05, v - t / 2, v + t / 2)
    for (const k of [-1, 1]) prints.push({ text, size: [w, h], board: color, ink: '#ffffff', at: U(u, y, v + k * (t / 2 + 0.04)), yaw: faceTo(0, k) })
  }
  for (const k of [-1, 1]) {
    const [qu, qv] = facesU ? [u, v + k * (w / 2 - 0.2)] : [u + k * (w / 2 - 0.2), v]
    W.bar(sh, PAINT.steel, qu, y + h / 2 + 0.05, qv, qu, top, qv, 0.025)
  }
}

/** a print on a wall's face: its board 6 cm off the wall, the print 4 cm proud of the board; `n` the board's facing
 *  (uv: [1,0] faces +u…), the wall at (u, v) */
function plaque(c: Ctx, text: string, color: string, ink: string, u: number, y: number, v: number, n: [number, number], w: number, h: number, ground = false) {
  const sh = ground ? c.s.ground : c.s.paper
  const [a0, a1] = n[0] ? [u + n[0] * 0.02, u + n[0] * 0.08] : [u - w / 2 - 0.08, u + w / 2 + 0.08]
  const [v0, v1] = n[1] ? [v + n[1] * 0.02, v + n[1] * 0.08] : [v - w / 2 - 0.08, v + w / 2 + 0.08]
  W.box(sh, PAINT.white, Math.min(a0, a1), Math.max(a0, a1), y - h / 2 - 0.08, y + h / 2 + 0.08, Math.min(v0, v1), Math.max(v0, v1))
  ;(ground ? c.x.groundPrints : c.x.prints).push({ text, size: [w, h], board: color, ink, at: U(u + n[0] * 0.12, y, v + n[1] * 0.12), yaw: faceTo(n[0], n[1]) })
}

// ── ground: the vestíbulo ────────────────────────────────────────────────────────────────────────────────────────

function vestibulo(c: Ctx) {
  const g = c.s.ground
  const P = c.x.groundPeople
  // the taquilla: a lime counter, a glass screen on posts, its sign on the wall behind; staff, the queue
  const t = block(g, 'm-taquilla', PAINT.lime, PAINT.white)
  const back = MS + 6.25
  W.box(g, PAINT.white, t.u - 1.5, t.u + 1.5, FLOOR, 2.6, back - 0.3, back - 0.06)
  for (const du of [-1.45, 0, 1.45]) W.bar(g, PAINT.steel, t.u + du, t.top, t.v - 0.3, t.u + du, t.top + 0.65, t.v - 0.3, 0.04)
  W.box(g, PAINT.skylight, t.u - 1.45, t.u + 1.45, t.top + 0.1, t.top + 0.8, t.v - 0.32, t.v - 0.28)
  plaque(c, 'TAQUILLA', ZONE.lime, '#1f3a12', t.u, 3.0, back - 0.3, [0, -1], 2.6, 0.6, true)
  P.push(who(t.u - 0.8, back - 0.75, FLOOR, [0, -1]), who(t.u + 0.8, back - 0.75, FLOOR, [0, -1]))
  P.push(who(t.u - 0.7, t.v - 1.1, FLOOR, [0, 1]), who(t.u - 0.3, t.v - 1.3, FLOOR, [0, 1], 'kid'), who(t.u + 0.7, t.v - 1.6, FLOOR, [0, 1]), who(t.u + 1.0, t.v - 1.8, FLOOR, [0, 1], 'kid', true))
  const b = block(g, 'm-banca', PAINT.plywood)
  P.push(who(b.u - 0.6, b.v, b.top, [0, 1], 'sit'), who(b.u + 0.2, b.v, b.top, [0, 1], 'sit'))
  // the guide by the stair's head, welcoming
  P.push(who(MA + 4.8, MS + 2.2, FLOOR, [1, 0.3], 'stand', true))
  // the shop: shelves of plush toys, kites on the wall, the till
  const sh = block(g, 'm-tienda', PAINT.white)
  for (let row = 0; row < 3; row++) {
    const y = FLOOR + 0.5 + row * 0.5
    W.box(g, PAINT.plywood, sh.u - 2.95, sh.u + 2.95, y - 0.03, y, sh.v + 0.3, sh.v + 0.36)
    for (let k = 0; k < 11; k++) {
      W.ball(g, pick(k + row), sh.u - 2.6 + k * 0.52, y + 0.14, sh.v + 0.42, 0.14, 8, 6)
      W.ball(g, pick(k + row), sh.u - 2.6 + k * 0.52, y + 0.33, sh.v + 0.45, 0.1, 8, 6)
    }
  }
  for (let k = 0; k < 4; k++) W.geo(g, pick(k + 3), new THREE.ExtrudeGeometry(kiteShape(0.9, 1.1), { depth: 0.02, bevelEnabled: false }), sh.u - 2.2 + k * 1.45, 2.9, MS - 6.25 + 0.08)
  const tc = block(g, 'm-tienda-caja', PAINT.comunico, PAINT.white)
  W.box(g, PAINT.black, tc.u - 0.2, tc.u + 0.2, tc.top, tc.top + 0.25, tc.v - 0.1, tc.v + 0.15)
  plaque(c, 'TIENDA PAPALOTE', ZONE.lime, '#1f3a12', sh.u, 3.95, MS - 6.25, [0, 1], 3.4, 0.55, true)
  P.push(who(tc.u, tc.v - 0.75, FLOOR, [0, 1]), who(sh.u - 1, sh.v + 1.1, FLOOR, [0, -1], 'kid', true), who(sh.u + 1.4, sh.v + 1.2, FLOOR, [0, -1]))
  // the lift's glass shaft, its car inside
  const lf = byId.get('m-elevador')!
  const [lu, lv] = uvOf([(lf[0] as { at: number[] }).at[0]!, (lf[0] as { at: number[] }).at[2]!])
  c.s.ground.tag(lf[1], 'glass')
  W.box(g, PAINT.steel, lu - 1.0, lu + 1.0, 3.2, 3.35, lv - 1.0, lv + 1.0)
  W.box(g, PAINT.balustrade, lu - 0.95, lu + 0.95, FLOOR, 3.2, lv - 0.95, lv + 0.95)
  // the welcome board over the door's inside
  plaque(c, 'PAPALOTE MUSEO DEL NIÑO', '#ffffff', '#5b8f1c', MA + 16.75, 4.6, MS, [-1, 0], 6.4, 0.9, true)
  // the kites' mobile, turning under the roof
  const mob = new Sheet().tag(idx('m-floor'), 'accent')
  const [ka, ks, top] = [MA + 9.5, MS - 0.5, 6.4]
  W.cyl(mob, PAINT.white, ka, top - 0.6, ks, 0.06, 0.6, 6)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    const r = k % 2 ? 1.9 : 1.3
    const qa = ka + Math.cos(a) * r
    const qs = ks + Math.sin(a) * r
    const y = top - 1.6 - (k % 3) * 0.35
    W.bar(mob, PAINT.white, ka, top - 0.6, ks, qa, top - 0.6, qs, 0.03)
    W.bar(mob, PAINT.cream, qa, top - 0.6, qs, qa, y + 0.35, qs, 0.012)
    W.geo(mob, pick(k + 2), new THREE.ExtrudeGeometry(kiteShape(0.9, 1.1), { depth: 0.02, bevelEnabled: false }).rotateY(a), qa, y, qs)
    W.bar(mob, PAINT.cream, qa, y - 0.7, qs, qa, y - 1.4, qs, 0.012)
  }
  c.x.spins.push({ sheet: mob, spin: { pivot: U(ka, top, ks), axis: [0, 1, 0], rate: 0.25 }, ceiling: FLOOR })
  // a family coming in
  P.push(who(MA + 15.4, MS + 0.6, FLOOR, [-1, 0]), who(MA + 15.0, MS + 1.0, FLOOR, [-1, 0], 'kid'), who(MA + 11.8, MS - 0.8, FLOOR, [-1, 0.2], 'kid', true))
  // the stair's sign
  hang(c, 'BAJA AL MUSEO', ZONE.lime, MA - 3.5, 3.3, MS + 4.25, 6.4, 3.0, 0.6, true, true)
}

// ── ground: the IMAX nave ───────────────────────────────────────────────────────────────────────────────────────

function imaxNave(c: Ctx) {
  const g = c.s.ground
  const P = c.x.groundPeople
  const inW = NAVE.imax.inW
  // the dulcería: a red counter, the popcorn machine, the back shelf of sweets, its board
  const d = block(g, 'i-dulceria', PAINT.red, PAINT.white)
  const f = block(g, 'i-dulceria-fondo', PAINT.white)
  for (let row = 0; row < 3; row++) for (let k = 0; k < 10; k++) {
    const su = f.u - 2.05 + k * 0.45
    const y = FLOOR + 0.6 + row * 0.45
    W.box(g, pick(k + row), su - 0.12, su + 0.12, y, y + 0.22 + (k % 3) * 0.04, f.v + 0.22, f.v + 0.28)
  }
  W.box(g, PAINT.red, d.u - 1.85, d.u - 1.15, d.top, d.top + 0.2, d.v - 0.3, d.v + 0.3)
  W.box(g, PAINT.skylight, d.u - 1.82, d.u - 1.18, d.top + 0.2, d.top + 0.8, d.v - 0.27, d.v + 0.27)
  W.box(g, PAINT.yellow, d.u - 1.78, d.u - 1.22, d.top + 0.2, d.top + 0.4, d.v - 0.24, d.v + 0.24)
  W.box(g, PAINT.red, d.u - 1.86, d.u - 1.14, d.top + 0.8, d.top + 0.95, d.v - 0.31, d.v + 0.31)
  plaque(c, 'DULCERÍA', '#e2423b', '#ffffff', d.u, 3.1, -inW, [0, 1], 3.0, 0.7, true)
  P.push(who(d.u - 0.6, -5.35, FLOOR, [0, 1]), who(d.u + 0.9, -5.35, FLOOR, [0, 1]))
  P.push(who(d.u - 0.5, -3.6, FLOOR, [0, -1]), who(d.u - 0.1, -3.3, FLOOR, [0, -1], 'kid'), who(d.u + 1.1, -3.6, FLOOR, [0, -1], 'kid', true), who(d.u + 1.5, -3.0, FLOOR, [0, -1]))
  const b = block(g, 'i-banca-1', PAINT.plywood)
  P.push(who(b.u - 0.6, b.v, b.top, [0, -1], 'sit'), who(b.u + 0.5, b.v, b.top, [0, -1], 'sit', true))
  // the queue rails to the stair down, the queue, the usher; the MEGAPANTALLA board over the stair's well
  asIs(g, 'i-fila-tubo-n', PAINT.steel)
  asIs(g, 'i-fila-tubo-s', PAINT.steel)
  for (const k of [-1, 1]) for (let j = 0; j < 4; j++) P.push(who(15.0 + j * 0.75, k * 0.9 + (j % 2) * 0.1, FLOOR, [-1, 0], j % 2 ? 'kid' : 'stand', j === 3))
  P.push(who(14.6, -2.2, FLOOR, [1, 0.5]))
  hang(c, 'MEGAPANTALLA IMAX', '#1d2147', 11.0, 4.2, 0, 7.8, 5.6, 0.9, true, true)
  // Dinosaurios entre nosotros: the tyrannosaur turning on its turntable, a triceratops, a feathered bird-dinosaur
  const [, ti] = byId.get('i-dino-giro')!
  g.tag(ti, 'concrete')
  W.cyl(g, PAINT.panel, -15, FLOOR, 0, 2.6, 0.38, 28)
  const rex = new Sheet().tag(ti, 'accent')
  W.cyl(rex, PAINT.yellow, -15, FLOOR + 0.38, 0, 2.5, 0.04, 28)
  dino(rex, -15, FLOOR + 0.42, 0, 1.0, PAINT.pertenezco, 'rex')
  c.x.spins.push({ sheet: rex, spin: { pivot: U(-15, 0, 0), axis: [0, 1, 0], rate: 0.18 }, ceiling: FLOOR })
  const tr = block(g, 'i-dino-2', PAINT.panel)
  dino(g, tr.u, tr.top, tr.v, 0.8, PAINT.comprendo, 'tri')
  const bd = block(g, 'i-dino-3', PAINT.panel)
  dino(g, bd.u, bd.top, bd.v, 0.55, PAINT.expreso, 'bird')
  plaque(c, 'DINOSAURIOS ENTRE NOSOTROS', '#1d2147', '#ffffff', -NAVE.imax.inL, 3.6, 0, [1, 0], 6.2, 0.8, true)
  P.push(who(-11.8, 1.6, FLOOR, [-1, 0], 'kid', true), who(-11.6, -1.2, FLOOR, [-1, 0]), who(-12.2, -2.4, FLOOR, [-1, 0.4], 'kid'), who(-4.0, -0.7, FLOOR, [0, -1], 'kid', true), who(-3.2, -0.9, FLOOR, [0, -1]), who(2.5, 1.4, FLOOR, [0, 1], 'kid'), who(3.6, 1.6, FLOOR, [0, 1]))
}

/** a dinosaur in card and paper: a body, a neck and head, a tail, legs; `kind` sets its build */
function dino(sh: Sheet, u: number, y: number, v: number, k: number, skin: Paint, kind: 'rex' | 'tri' | 'bird') {
  const hip = y + (kind === 'rex' ? 2.2 : kind === 'tri' ? 1.3 : 1.2) * k
  const L = (kind === 'tri' ? 3.0 : 3.6) * k
  // body (along u), head toward +u
  W.geo(sh, skin, new THREE.SphereGeometry(1, 12, 8).scale(L * 0.32, (kind === 'tri' ? 0.75 : 0.55) * k, 0.5 * k), u, hip, v)
  if (kind === 'rex') {
    W.bar(sh, skin, u + L * 0.25, hip + 0.2 * k, v, u + L * 0.42, hip + 1.1 * k, v, 0.55 * k, 0.5 * k)
    W.geo(sh, skin, new THREE.BoxGeometry(1.3 * k, 0.6 * k, 0.55 * k), u + L * 0.55, hip + 1.25 * k, v)
    W.box(sh, PAINT.white, u + L * 0.5, u + L * 0.72, hip + 0.98 * k, hip + 1.0 * k, v - 0.2 * k, v + 0.2 * k)
    for (const dv of [-0.3, 0.3]) W.bar(sh, skin, u + L * 0.2, hip, v + dv * k, u + L * 0.3, hip + 0.3 * k, v + dv * k * 1.1, 0.1 * k)
  } else if (kind === 'tri') {
    W.geo(sh, skin, new THREE.ConeGeometry(0.75 * k, 0.5 * k, 10).rotateZ(-Math.PI / 2 + 0.3), u + L * 0.4, hip + 0.3 * k, v)
    W.geo(sh, skin, new THREE.BoxGeometry(0.9 * k, 0.55 * k, 0.6 * k), u + L * 0.52, hip - 0.05 * k, v)
    for (const [dy, dv] of [[0.3, -0.25], [0.3, 0.25], [0.05, 0]] as const) W.geo(sh, PAINT.cream, new THREE.ConeGeometry(0.07 * k, 0.6 * k, 6).rotateZ(-Math.PI / 2 + 0.4), u + L * 0.6, hip + dy * k, v + dv * k)
  } else {
    W.bar(sh, skin, u + L * 0.25, hip + 0.1 * k, v, u + L * 0.38, hip + 0.9 * k, v, 0.25 * k, 0.25 * k)
    W.geo(sh, skin, new THREE.ConeGeometry(0.16 * k, 0.6 * k, 6).rotateZ(-Math.PI / 2), u + L * 0.5, hip + 0.95 * k, v)
    for (const dv of [-1, 1]) W.geo(sh, PAINT.yellow, new THREE.ConeGeometry(0.35 * k, 1.2 * k, 3).rotateX(dv * (Math.PI / 2 - 0.2)), u, hip + 0.1 * k, v + dv * 0.6 * k)
  }
  // the tail, tapering back
  W.geo(sh, skin, new THREE.ConeGeometry(0.42 * k, L * 0.9, 8).rotateZ(Math.PI / 2 - 0.12), u - L * 0.6, hip + 0.05 * k, v)
  // legs
  const legs = kind === 'tri' ? [[0.22, -0.32], [0.22, 0.32], [-0.18, -0.32], [-0.18, 0.32]] : [[0, -0.28], [0, 0.28]]
  for (const [du, dv] of legs) W.bar(sh, skin, u + du! * L, hip - 0.1 * k, v + dv! * k, u + du! * L + 0.05, y, v + dv! * k, 0.22 * k, 0.26 * k)
  // eyes
  const head = kind === 'rex' ? [u + L * 0.62, hip + 1.38 * k] : kind === 'tri' ? [u + L * 0.55, hip + 0.1 * k] : [u + L * 0.42, hip + 0.98 * k]
  for (const dv of [-1, 1]) W.ball(sh, PAINT.black, head[0]!, head[1]!, v + dv * (kind === 'rex' ? 0.29 : kind === 'tri' ? 0.31 : 0.14) * k, 0.06 * k, 6, 4)
}

// ── Nivel 1 ─────────────────────────────────────────────────────────────────────────────────────────────────────

function nivel1(c: Ctx) {
  const p = c.s.paper
  const P = c.x.people
  const y = L1
  const top = -0.6
  // COMUNICO: the TV studio (green wall, the news desk, a camera, a monitor), the radio desk (its microphones, AL AIRE),
  // the telepresence wall (screens of children far away)
  const nd = block(p, 'n1-noticias', PAINT.comunico, PAINT.white)
  W.box(p, PAINT.pertenezco, nd.u - 2.2, nd.u + 2.2, y, y + 2.9, 25.86, 25.94)
  c.x.prints.push({ text: 'NOTICIAS PAPALOTE', size: [2.2, 0.3], board: ZONE.comunico, ink: '#ffffff', at: U(nd.u, y + 0.45, nd.v + 0.44), yaw: faceTo(0, 1) })
  P.push(who(nd.u - 0.5, nd.v - 0.65, y, [0, 1], 'kid'), who(nd.u + 0.5, nd.v - 0.65, y, [0, 1], 'kid', true))
  const [ca, cs] = [nd.u + 0.2, 29.8]
  for (const a of [0, 2.1, 4.2]) W.bar(p, PAINT.black, ca, y + 1.2, cs, ca + Math.cos(a) * 0.35, y, cs + Math.sin(a) * 0.35, 0.03)
  W.box(p, PAINT.black, ca - 0.18, ca + 0.18, y + 1.2, y + 1.5, cs - 0.3, cs + 0.1)
  P.push(who(ca + 0.1, cs + 0.55, y, [0, -1], 'kid'))
  const r = block(p, 'n1-radio', PAINT.comunico, PAINT.black)
  for (const du of [-0.45, 0.45]) {
    W.bar(p, PAINT.steel, r.u + du, r.top, r.v, r.u + du, r.top + 0.35, r.v + 0.15, 0.025)
    W.ball(p, PAINT.black, r.u + du, r.top + 0.38, r.v + 0.17, 0.06, 6, 4)
  }
  plaque(c, 'AL AIRE', '#e2423b', '#ffffff', r.u, y + 2.3, 25.8, [0, 1], 1.0, 0.3)
  P.push(who(r.u - 0.45, r.v + 0.75, y, [0, -1], 'kid', true), who(r.u + 0.45, r.v + 0.75, y, [0, -1], 'kid'))
  const tp = block(p, 'n1-telepresencia', PAINT.comunico)
  for (let k = 0; k < 3; k++) {
    const v = tp.v - 1.6 + k * 1.6
    c.s.mirror.tag(idx('n1-telepresencia'), 'glass').use(PAINT.blue, TILE_YAW).face([U(5.12, y + 1.0, v - 0.65), U(5.12, y + 1.0, v + 0.65), U(5.12, y + 2.0, v + 0.65), U(5.12, y + 2.0, v - 0.65)], [1, 0, 0])
    W.box(p, PAINT.black, 5.0, 5.08, y + 0.95, y + 2.05, v - 0.7, v + 0.7)
  }
  plaque(c, 'TELEPRESENCIA', ZONE.comunico, '#ffffff', 5.0, y + 2.6, tp.v, [1, 0], 2.6, 0.4)
  P.push(who(tp.u, tp.v - 0.8, tp.top, [-1, 0], 'sit'), who(tp.u, tp.v + 0.2, tp.top, [-1, 0], 'sit', true), who(tp.u + 0.9, tp.v + 1.0, y, [-1, 0], 'kid', true))
  hang(c, 'COMUNICO', ZONE.comunico, 10.0, y + 3.3, 30.2, top, 3.0, 0.65)
  // EXPRESO: the art workshop: paint pots on the tables, easels, the kids' pictures on the walls
  for (const id of ['n1-arte-1', 'n1-arte-2']) {
    const t = block(p, id, PAINT.white, PAINT.cream)
    for (let k = 0; k < 5; k++) W.cyl(p, pick(k), t.u - 1.0 + k * 0.5, t.top, t.v - 0.15, 0.07, 0.1, 8)
    P.push(who(t.u - 0.6, t.v + 0.9, y, [0, -1], 'kid'), who(t.u + 0.6, t.v + 0.9, y, [0, -1], 'kid', true), who(t.u + 1.6, t.v + 0.4, y, [-1, 0]))
  }
  for (let k = 0; k < 8; k++) {
    const pu = 26.2 + k * 1.45
    W.box(p, pick(k), pu - 0.5, pu + 0.5, y + 1.6 + (k % 2) * 0.4, y + 2.4 + (k % 2) * 0.4, 25.82, 25.86)
    W.box(p, PAINT.cream, pu - 0.36, pu + 0.36, y + 1.72 + (k % 2) * 0.4, y + 2.28 + (k % 2) * 0.4, 25.86, 25.9)
  }
  for (const [eu, ev] of [[28.4, 32.4], [31.0, 32.8], [34.5, 32.4]] as const) {
    for (const [du, dv] of [[-0.3, 0.25], [0.3, 0.25], [0, 0.45]] as const) W.bar(p, PAINT.plywood, eu + du, y, ev + dv, eu, y + 1.6, ev, 0.05)
    W.box(p, PAINT.cream, eu - 0.4, eu + 0.4, y + 0.8, y + 1.45, ev - 0.06, ev - 0.01)
    W.box(p, pick(Math.round(eu)), eu - 0.25, eu + 0.2, y + 0.95, y + 1.3, ev - 0.09, ev - 0.06)
    P.push(who(eu, ev - 0.7, y, [0, 1], 'kid'))
  }
  hang(c, 'EXPRESO', ZONE.expreso, 31.5, y + 3.3, 30.5, top, 3.0, 0.65)
  // SOY: the giant heart, the mirrors on the west wall, the height giraffe
  const h = block(p, 'n1-corazon', PAINT.soy, PAINT.white)
  for (const dv of [-0.28, 0.28]) W.ball(p, PAINT.red, h.u, h.top + 0.85, h.v + dv, 0.42, 12, 8)
  W.geo(p, PAINT.red, new THREE.ConeGeometry(0.62, 0.95, 12).rotateZ(Math.PI).translate(0, 0.48, 0), h.u, h.top, h.v)
  W.bar(p, PAINT.blue, h.u, h.top + 1.1, h.v - 0.1, h.u, h.top + 1.6, h.v - 0.3, 0.16)
  W.bar(p, PAINT.red, h.u, h.top + 1.1, h.v + 0.15, h.u + 0.1, h.top + 1.65, h.v + 0.35, 0.18)
  P.push(who(h.u + 1.2, h.v + 0.4, y, [-1, 0], 'kid', true), who(h.u - 1.2, h.v + 0.6, y, [1, 0]), who(h.u + 0.5, h.v + 1.3, y, [0, -1], 'kid'))
  for (let k = 0; k < 3; k++) {
    const v = 55.5 + k * 3.2
    c.s.mirror.tag(idx('n1-corazon'), 'glass').use(PAINT.window, TILE_YAW).face([U(-5.48, y + 0.2, v - 1.2), U(-5.48, y + 0.2, v + 1.2), U(-5.48, y + 2.4, v + 1.2), U(-5.48, y + 2.4, v - 1.2)], [1, 0, 0])
    W.box(p, PAINT.soy, -5.6, -5.52, y, y + 0.2, v - 1.3, v + 1.3)
    P.push(who(-4.6, v, y, [-1, 0], k === 1 ? 'kid' : 'kid', k !== 1))
  }
  W.box(p, PAINT.yellow, -5.58, -5.52, y, y + 2.4, 51.0, 51.6)
  for (let k = 0; k < 5; k++) W.box(p, PAINT.comprendo, -5.52, -5.48, y + 0.3 + k * 0.42, y + 0.45 + k * 0.42, 51.1 + (k % 2) * 0.25, 51.3 + (k % 2) * 0.25)
  hang(c, 'SOY', ZONE.soy, 0.0, y + 3.3, 48.5, top, 2.0, 0.65)
  // the biodiversity tree: a trunk (as is), a crown of green balls, monarchs circling it
  asIs(p, 'n1-arbol', PAINT.plywood)
  for (const [du, dy, dv, r2] of [[0, 3.6, 0, 1.4], [-1.0, 3.2, 0.6, 0.9], [1.0, 3.3, -0.5, 1.0], [0.3, 3.1, 1.1, 0.8]] as const) W.ball(p, PAINT.pertenezco, 12 + du, y + dy, 75 + dv, r2, 10, 7)
  const mon = new Sheet().tag(idx('n1-arbol'), 'accent')
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2
    const rr = 2.2 + (k % 3) * 0.4
    const wing = new THREE.Shape()
    wing.moveTo(0, 0)
    wing.lineTo(0.22, 0.14)
    wing.lineTo(0.2, -0.1)
    wing.closePath()
    for (const s of [-1, 1]) W.geo(mon, PAINT.comprendo, new THREE.ShapeGeometry(wing).scale(s, 1, 1).rotateY(-a + Math.PI / 2).rotateX(0.2), 12 + Math.cos(a) * rr, y + 1.6 + (k % 4) * 0.45, 75 + Math.sin(a) * rr)
  }
  c.x.spins.push({ sheet: mon, spin: { pivot: U(12, y, 75), axis: [0, 1, 0], rate: 0.5 } })
  plaque(c, 'BIODIVERSIDAD', ZONE.pertenezco, '#ffffff', 12, y + 3.0, 78.6, [0, -1], 3.0, 0.5)
  P.push(who(10.2, 73.8, y, [1, 0.5], 'kid', true), who(13.8, 73.6, y, [-1, 0.5], 'kid'), who(14.4, 76.4, y, [-1, -0.2]))
  // PERTENEZCO's corner: the recycling bins (four colours, their lids and arrows), the sustainable city's model (houses,
  // solar roofs, little wind turbines, trees, a river), the Twister of the zones on the floor, the tunnel of colours
  const rc = block(p, 'n1-reciclaje', PAINT.white)
  const bins = [PAINT.pertenezco, PAINT.blue, PAINT.yellow, PAINT.red]
  bins.forEach((bp, k) => {
    const bu = rc.u - 1.85 + k * 1.23
    W.box(p, bp, bu - 0.5, bu + 0.5, rc.top, rc.top + 0.06, rc.v - 0.38, rc.v + 0.38)
    W.box(p, bp, bu - 0.48, bu + 0.48, rc.y + 0.05, rc.top - 0.02, rc.v + 0.4, rc.v + 0.44)
  })
  plaque(c, 'RECICLA', ZONE.pertenezco, '#ffffff', rc.u, y + 2.2, 38.3, [0, 1], 2.2, 0.45)
  for (const [du, k] of [[-2, 0], [-0.6, 1], [0.8, 0], [2.0, 1]] as const) P.push(who(rc.u + du, rc.v + 1.1, y, [0, -1], 'kid', k === 1))
  const ct = block(p, 'n1-ciudad', PAINT.plywood, PAINT.pertenezco)
  for (let k = 0; k < 14; k++) {
    const hu = ct.u - 2.6 + (k % 7) * 0.8
    const hv = ct.v - 1.2 + Math.floor(k / 7) * 2.0 + ((k * 3) % 2) * 0.3
    const hh = 0.25 + ((k * 5) % 4) * 0.12
    W.box(p, pick(k), hu - 0.2, hu + 0.2, ct.top, ct.top + hh, hv - 0.2, hv + 0.2, PAINT.cream)
    W.box(p, PAINT.black, hu - 0.18, hu + 0.18, ct.top + hh, ct.top + hh + 0.03, hv - 0.18, hv + 0.18)
  }
  W.box(p, PAINT.water, ct.u - 2.95, ct.u + 2.95, ct.top, ct.top + 0.02, ct.v - 0.1, ct.v + 0.3)
  for (const du of [-2.4, 2.4]) {
    W.cyl(p, PAINT.white, ct.u + du, ct.top, ct.v + 1.35, 0.03, 0.9, 6)
    for (let k = 0; k < 3; k++) W.bar(p, PAINT.white, ct.u + du, ct.top + 0.9, ct.v + 1.33, ct.u + du + Math.cos(k * 2.1) * 0.35, ct.top + 0.9 + Math.sin(k * 2.1) * 0.35, ct.v + 1.33, 0.04, 0.02)
  }
  for (let k = 0; k < 5; k++) W.ball(p, PAINT.pertenezco, ct.u - 2 + k, ct.top + 0.25, ct.v - 1.55, 0.18, 6, 4)
  plaque(c, 'CIUDAD SUSTENTABLE', ZONE.pertenezco, '#ffffff', ct.u, ct.y + 0.45, ct.v - 1.79, [0, -1], 3.0, 0.3)
  for (const [du, dv, k] of [[-3.6, 0, 1], [3.6, 0.5, 0], [-1, 2.4, 1], [1.4, 2.4, 0], [0, -2.4, 1]] as const) P.push(who(ct.u + du, ct.v + dv, y, [-du, -dv], k ? 'kid' : 'stand', k === 1))
  for (let k = 0; k < 16; k++) W.cyl(p, pick(k), 23.6 + (k % 4) * 0.7 + 0.2, y + 0.05, 47.0 + Math.floor(k / 4) * 0.7, 0.26, 0.025, 12)
  P.push(who(24.4, 47.4, y + 0.06, [0, 1], 'kid', true), who(25.6, 48.6, y + 0.06, [0, -1], 'kid', true))
  for (let k = 0; k < 5; k++) W.geo(p, pick(k), new THREE.TorusGeometry(1.4, 0.12, 6, 18, Math.PI), 30.3, y + 0.05, 59.6 + k * 1.6)
  plaque(c, 'TÚNEL DE COLORES', ZONE.yellow, '#3a2a00', 35.6, y + 2.4, 61, [-1, 0], 2.6, 0.4)
  P.push(who(30.3, 59.0, y, [0, 1], 'kid', true), who(30.1, 62.0, y, [0, 1], 'kid'), who(30.5, 65.0, y, [0, -1], 'kid', true))
  // PEQUEÑOS under the leaf: the carousel and its riders (turning), the ball pit, foam blocks
  carousel(c, -15, y, 46)
  const pit = block(p, 'n1-pelotas', PAINT.pequenos, PAINT.pequenos, 't')
  const pt = pit.top
  W.box(p, PAINT.white, pit.u - 2, pit.u + 2, pt - 0.02, pt + 0.06, pit.v - 1, pit.v - 0.88)
  W.flat(p, PAINT.white, pit.u - 1.95, pit.u + 1.95, pit.v - 0.95, pit.v + 0.95, pt - 0.12)
  let k2 = 0
  for (let ia = 0; ia < 13; ia++) for (let is = 0; is < 6; is++) W.geo(p, pick(k2++), new THREE.OctahedronGeometry(0.11, 0), pit.u - 1.8 + ia * 0.3 + (is % 2) * 0.12, pt - 0.04 + ((ia * 3 + is) % 3) * 0.04, pit.v - 0.75 + is * 0.3)
  P.push(who(pit.u - 1.0, pit.v - 0.2, pt - 0.25, [0, -1], 'kid', true), who(pit.u + 0.7, pit.v + 0.1, pt - 0.25, [0, -1], 'kid'), who(pit.u, pit.v - 1.5, y, [0, 1]))
  for (const [fu, fv, k] of [[-22.2, 40, 0], [-21.6, 40.6, 2], [-9.6, 41, 3], [-8.8, 41.8, 5]] as const) W.box(p, pick(k), fu - 0.25, fu + 0.25, y, y + 0.4, fv - 0.25, fv + 0.25)
  P.push(who(-21.9, 41.4, y, [1, 0], 'kid', true), who(-9.2, 42.5, y, [-1, 0], 'kid'), who(-10.6, 49.6, y, [-1, -0.3]))
  hang(c, 'PEQUEÑOS', ZONE.pequenos, -9.0, y + 3.3, 46.0, top, 2.8, 0.65)
  // people round the balcony, looking down into the atrium; at the stair's foot; at the ramp's head
  for (const [u, v, k] of [[9, 52.4, 0], [14, 50.8, 1], [24, 51.6, 0], [28.6, 58, 1], [27, 66.8, 0], [18, 69.2, 1], [8, 67.2, 0], [5.4, 60, 1]] as const) P.push(who(u, v, y, [17 - u, 60 - v], k ? 'kid' : 'stand', k === 1))
  P.push(who(13.4, 35.4, y, [-1, -0.2]), who(13.0, 36.4, y, [-1, 0], 'kid', true), who(33.0, 38.6, y, [0, 1], 'kid'))
}

/** the carousel: the turntable, the pole, a striped canopy, six alebrije horses and their riders, all turning */
function carousel(c: Ctx, ca: number, y: number, cs: number) {
  const [, ci] = byId.get('n1-carrusel')!
  const car = new Sheet().tag(ci, 'accent')
  W.cyl(car, PAINT.pequenos, ca, y, cs, 2.3, 0.3, 24)
  W.cyl(car, PAINT.yellow, ca, y + 0.3, cs, 2.05, 0.02, 24)
  W.cyl(car, PAINT.white, ca, y + 0.3, cs, 0.25, 2.6, 10)
  const stripes = [PAINT.expreso, PAINT.white, PAINT.yellow, PAINT.white]
  for (let k = 0; k < 12; k++) W.geo(car, stripes[k % 4]!, new THREE.ConeGeometry(2.5, 0.9, 12, 1, true, (k / 12) * Math.PI * 2, Math.PI / 6).translate(0, 0.45, 0), ca, y + 2.9, cs)
  W.cyl(car, PAINT.red, ca, y + 2.68, cs, 2.5, 0.22, 24, 2.5, true)
  W.ball(car, PAINT.yellow, ca, y + 3.85, cs, 0.18, 8, 6)
  const riders: Person[] = []
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2
    const ha = ca + Math.cos(t) * 1.6
    const hs = cs + Math.sin(t) * 1.6
    W.bar(car, PAINT.steel, ha, y + 0.3, hs, ha, y + 2.68, hs, 0.05)
    const hy = y + 0.85 + (k % 2) * 0.2
    const fx = -Math.sin(t)
    const fz = Math.cos(t)
    W.bar(car, pick(k + 4), ha - fx * 0.35, hy, hs - fz * 0.35, ha + fx * 0.3, hy, hs + fz * 0.3, 0.26, 0.3)
    W.bar(car, pick(k + 4), ha + fx * 0.25, hy + 0.1, hs + fz * 0.25, ha + fx * 0.45, hy + 0.45, hs + fz * 0.45, 0.14, 0.16)
    W.bar(car, pick(k + 4), ha + fx * 0.42, hy + 0.45, hs + fz * 0.42, ha + fx * 0.65, hy + 0.38, hs + fz * 0.65, 0.12, 0.14)
    for (const dd of [-0.25, 0.22]) W.bar(car, pick(k + 4), ha + fx * dd, hy - 0.1, hs + fz * dd, ha + fx * dd * 1.3, hy - 0.45, hs + fz * dd * 1.3, 0.06, 0.06)
    if (k % 2 === 0) riders.push({ at: U(ha - fx * 0.05, hy + 0.12, hs - fz * 0.05), yaw: faceTo(fx, fz), seed: 900 + k, pose: 'sit', wave: k === 2 })
  }
  c.x.spins.push({ sheet: car, spin: { pivot: U(ca, y, cs), axis: [0, 1, 0], rate: 0.55 }, riders })
  c.x.people.push(who(ca + 2.8, cs - 0.6, y, [-1, 0]), who(ca + 2.7, cs + 0.6, y, [-1, 0], 'kid', true), who(ca - 0.2, cs - 2.8, y, [0, 1]))
}

// ── Nivel 2 ─────────────────────────────────────────────────────────────────────────────────────────────────────

function nivel2(c: Ctx) {
  const p = c.s.paper
  const P = c.x.people
  const y = L2
  const top = L1 - 0.4
  // the giant gears: a plywood board in an orange frame on a low plinth, three gears meshing and turning, the crank
  const g = byId.get('n2-engranes')!
  p.tag(g[1], 'concrete')
  const [u0, u1] = [9.2, 14.8]
  const front = 26.25
  W.box(p, PAINT.comprendo, u0, u1, y, y + 0.25, 25.8, 26.8, PAINT.comprendo)
  W.box(p, PAINT.plywood, u0 + 0.15, u1 - 0.15, y + 0.25, y + 4.05, 25.8, front, PAINT.comprendo)
  W.box(p, PAINT.comprendo, u0, u1, y + 4.05, y + 4.2, 25.8, front + 0.05)
  for (const a of [u0, u1 - 0.15]) W.box(p, PAINT.comprendo, a, a + 0.15, y + 0.25, y + 4.05, 25.8, front + 0.05)
  W.cyl(p, PAINT.red, 14.2, y + 0.25, 26.55, 0.12, 0.6, 8)
  W.bar(p, PAINT.red, 14.2, y + 0.8, 26.55, 14.5, y + 0.8, 26.55, 0.06)
  const R = [1.4, 0.85, 0.55]
  const c0: [number, number] = [10.75, 1.8]
  const c1: [number, number] = [c0[0] + Math.cos(0.18) * (R[0]! + R[1]!), c0[1] + Math.sin(0.18) * (R[0]! + R[1]!)]
  const c2: [number, number] = [c1[0] + Math.cos(1.85) * (R[1]! + R[2]!), c1[1] + Math.sin(1.85) * (R[1]! + R[2]!)]
  const gears: [[number, number], number, number, Paint][] = [[c0, R[0]!, 18, PAINT.yellow], [c1, R[1]!, 11, PAINT.blue], [c2, R[2]!, 7, PAINT.red]]
  const gz = front + 0.06
  gears.forEach(([[a, gy], r, teeth, paint], k) => {
    const s = new Sheet().tag(g[1], 'accent')
    W.plate(s, paint, gearShape(r, teeth), 0.12, a, y + gy, gz, 3)
    W.geo(s, PAINT.white, new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.04, 12).rotateX(Math.PI / 2), a, y + gy, gz + 0.14)
    W.geo(p, PAINT.steel, new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateX(Math.PI / 2), a, y + gy, gz + 0.05)
    c.x.spins.push({ sheet: s, spin: { pivot: U(a, y + gy, gz), axis: S3, rate: (k % 2 ? -1 : 1) * 0.35 * (R[0]! / r) } })
  })
  c.x.prints.push({ text: 'ENGRANES GIGANTES', size: [2.6, 0.4], board: '#ffffff', ink: ZONE.comprendo, at: U(11.4, y + 0.13, 26.84), yaw: faceTo(0, 1) })
  P.push(who(14.2, 27.4, y, [0, -1], 'kid', true), who(13.2, 27.6, y, [0, -1], 'kid'), who(11.0, 28.0, y, [0, -1]), who(10.0, 27.6, y, [0, -1], 'kid', true))
  // the wind turbine: the mast (as is), its nacelle, the rotor turning, facing south; the pedal bike that drives it
  asIs(p, 'n2-turbina', PAINT.white)
  const [ta, tv] = [20, 26.6]
  const hub = y + 3.0 + 0.18
  W.geo(p, PAINT.white, new THREE.CapsuleGeometry(0.2, 0.6, 3, 10).rotateX(Math.PI / 2), ta, hub, tv)
  const rotor = new Sheet().tag(idx('n2-turbina'), 'white')
  W.geo(rotor, PAINT.pertenezco, new THREE.ConeGeometry(0.18, 0.35, 10).rotateX(Math.PI / 2), ta, hub, tv + 0.55)
  for (let k = 0; k < 3; k++) {
    const blade = new THREE.Shape()
    blade.moveTo(-0.07, 0.12)
    blade.quadraticCurveTo(-0.18, 0.55, -0.05, 1.0)
    blade.lineTo(0.05, 1.0)
    blade.quadraticCurveTo(0.13, 0.5, 0.07, 0.12)
    blade.closePath()
    W.geo(rotor, PAINT.white, new THREE.ExtrudeGeometry(blade, { depth: 0.04, bevelEnabled: false, curveSegments: 4 }).rotateZ((k * Math.PI * 2) / 3), ta, hub, tv + 0.46)
  }
  c.x.spins.push({ sheet: rotor, spin: { pivot: U(ta, hub, tv), axis: S3, rate: 1.6 } })
  W.box(p, PAINT.pertenezco, ta - 1.8, ta - 1.0, y, y + 0.25, 27.6, 28.0)
  W.bar(p, PAINT.red, ta - 1.4, y + 0.25, 27.8, ta - 1.4, y + 0.75, 27.8, 0.08)
  W.box(p, PAINT.black, ta - 1.58, ta - 1.22, y + 0.75, y + 0.8, 27.65, 27.95)
  P.push(who(ta - 1.4, 28.3, y, [0, -1], 'kid', true))
  plaque(c, 'ENERGÍA DEL VIENTO', ZONE.pertenezco, '#ffffff', 23.5, y + 2.4, 25.8, [0, 1], 2.4, 0.4)
  // the robot cars: a track table, a ring road on it, four little cars racing round (turning), kids at the remotes
  const tr = block(p, 'n2-pista', PAINT.comprendo, PAINT.pertenezco)
  W.cyl(p, PAINT.black, tr.u, tr.top, tr.v, 1.75, 0.02, 32)
  W.cyl(p, PAINT.pertenezco, tr.u, tr.top + 0.02, tr.v, 1.35, 0.02, 32)
  W.cyl(p, PAINT.white, tr.u, tr.top + 0.04, tr.v, 0.3, 0.6, 10)
  const cars = new Sheet().tag(idx('n2-pista'), 'accent')
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2
    const [cu, cv] = [tr.u + Math.cos(a) * 1.55, tr.v + Math.sin(a) * 1.55]
    const g2 = new THREE.BoxGeometry(0.34, 0.14, 0.2).rotateY(-a + Math.PI / 2).translate(0, 0.07, 0)
    W.geo(cars, pick(k), g2, cu, tr.top + 0.03, cv)
    W.geo(cars, PAINT.black, new THREE.BoxGeometry(0.16, 0.08, 0.16).rotateY(-a + Math.PI / 2), cu, tr.top + 0.21, cv)
  }
  c.x.spins.push({ sheet: cars, spin: { pivot: U(tr.u, 0, tr.v), axis: [0, 1, 0], rate: 0.9 } })
  for (const [du, dv, k] of [[-3.6, -1, 1], [-3.6, 1, 0], [3.6, 0.5, 1], [0, 2.6, 0], [1.2, -2.6, 1]] as const) P.push(who(tr.u + du, tr.v + dv, y, [-du, -dv], k ? 'kid' : 'kid', k === 1))
  plaque(c, 'VEHÍCULOS AUTOMATIZADOS', ZONE.comprendo, '#ffffff', tr.u, tr.top - 0.32, tr.v - 2.02, [0, -1], 3.4, 0.36)
  // the microscopes' bench
  const sc = block(p, 'n2-ciencia', PAINT.white, PAINT.comprendo)
  for (const du of [-0.8, 0.1, 0.9]) {
    W.cyl(p, PAINT.black, sc.u + du, sc.top, sc.v, 0.14, 0.05, 8)
    W.bar(p, PAINT.black, sc.u + du, sc.top + 0.05, sc.v - 0.1, sc.u + du, sc.top + 0.4, sc.v - 0.02, 0.07)
    W.bar(p, PAINT.white, sc.u + du, sc.top + 0.4, sc.v - 0.02, sc.u + du, sc.top + 0.3, sc.v + 0.12, 0.08)
  }
  P.push(who(sc.u - 0.8, sc.v + 0.85, y, [0, -1], 'kid'), who(sc.u + 0.4, sc.v + 0.85, y, [0, -1], 'kid', true), who(sc.u + 1.6, sc.v, y, [-1, 0]))
  plaque(c, 'LABORATORIO', ZONE.yellow, '#3a2a00', 27.5, y + 2.3, 25.8, [0, 1], 2.6, 0.5)
  hang(c, 'COMPRENDO', ZONE.comprendo, 20.0, y + 3.4, 36.0, top, 3.2, 0.65)
  // PERTENEZCO: the water table (dams, a lock, paper boats, balls), the round aquarium (its fish circling), the
  // hydroponic racks under purple grow lights, Mi Súper
  const wt = block(p, 'n2-agua', PAINT.pertenezco, PAINT.white, 't')
  const wtop = wt.top
  W.flat(p, PAINT.water, wt.u - 1.38, wt.u + 1.38, wt.v - 0.68, wt.v + 0.68, wtop - 0.06)
  W.box(p, PAINT.white, wt.u - 1.5, wt.u + 1.5, wtop - 0.02, wtop + 0.03, wt.v - 0.8, wt.v - 0.68)
  W.box(p, PAINT.white, wt.u - 1.5, wt.u + 1.5, wtop - 0.02, wtop + 0.03, wt.v + 0.68, wt.v + 0.8)
  for (const [du, dv0, dv1] of [[-0.6, -0.68, 0.1], [0.3, -0.1, 0.68], [0.9, -0.68, -0.05]] as const) W.box(p, PAINT.yellow, wt.u + du - 0.04, wt.u + du + 0.04, wtop - 0.24, wtop + 0.05, wt.v + dv0, wt.v + dv1)
  for (const [du, dv, k] of [[-0.9, -0.3, 0], [0.0, 0.35, 2], [0.7, 0.3, 7], [1.15, -0.4, 4]] as const) {
    const hull = new THREE.Shape()
    hull.moveTo(-0.14, 0.05)
    hull.lineTo(0.14, 0.05)
    hull.lineTo(0.09, -0.02)
    hull.lineTo(-0.09, -0.02)
    hull.closePath()
    W.plate(p, pick(k), hull, 0.09, wt.u + du, wtop - 0.04, wt.v + dv - 0.045, 1)
    W.geo(p, PAINT.white, new THREE.ConeGeometry(0.06, 0.13, 3).translate(0, 0.065, 0), wt.u + du, wtop + 0.01, wt.v + dv)
  }
  c.x.prints.push({ text: 'MESA DE AGUA', size: [1.8, 0.32], board: '#ffffff', ink: ZONE.pertenezco, at: U(wt.u, wtop - 0.2, wt.v - 0.84), yaw: faceTo(0, -1) })
  P.push(who(wt.u - 1.0, wt.v - 1.05, y, [0, 1], 'kid', true), who(wt.u + 0.2, wt.v - 1.05, y, [0, 1], 'kid'), who(wt.u + 1.1, wt.v + 1.05, y, [0, -1], 'kid'), who(wt.u - 0.4, wt.v + 1.1, y, [0, -1], 'kid', true), who(wt.u + 2.1, wt.v, y, [-1, 0]))
  const [, ai] = byId.get('n2-acuario')!
  const [au, av] = [-3.0, 57]
  p.tag(ai, 'glass')
  W.cyl(p, PAINT.blue, au, y, av, 1.35, 0.3, 24)
  W.cyl(p, PAINT.blue, au, y + 2.5, av, 1.35, 0.2, 24)
  W.cyl(c.s.clear.tag(ai, 'glass'), PAINT.water, au, y + 0.3, av, 1.3, 2.2, 24, 1.3, true)
  for (let k = 0; k < 5; k++) W.cyl(p, PAINT.pertenezco, au - 0.6 + k * 0.3, y + 0.3, av + (k % 2 ? 0.4 : -0.4), 0.04, 0.6 + (k % 3) * 0.3, 5)
  const fish = new Sheet().tag(ai, 'accent')
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const rr = 0.55 + (k % 3) * 0.22
    const body = new THREE.SphereGeometry(0.09, 6, 4).scale(1.8, 1, 0.7).rotateY(-a + Math.PI / 2)
    W.geo(fish, k % 3 ? PAINT.comprendo : PAINT.yellow, body, au + Math.cos(a) * rr, y + 0.8 + (k % 4) * 0.35, av + Math.sin(a) * rr)
  }
  c.x.spins.push({ sheet: fish, spin: { pivot: U(au, 0, av), axis: [0, 1, 0], rate: 0.7 } })
  plaque(c, 'ACUARIO', ZONE.pequenos, '#ffffff', -5.6, y + 2.9, av, [1, 0], 1.8, 0.4)
  P.push(who(au + 1.8, av - 0.3, y, [-1, 0], 'kid', true), who(au + 1.6, av + 0.9, y, [-1, -0.3], 'kid'), who(au + 2.4, av + 0.3, y, [-1, 0]))
  const hy = block(p, 'n2-hidroponia', PAINT.white)
  for (let row = 0; row < 3; row++) {
    const yy = y + 0.45 + row * 0.55
    W.box(p, PAINT.white, hy.u - 0.45, hy.u + 0.45, yy - 0.03, yy, hy.v - 2, hy.v + 2)
    for (let k = 0; k < 9; k++) W.ball(p, PAINT.pertenezco, hy.u + 0.48, yy + 0.12, hy.v - 1.8 + k * 0.45, 0.13, 6, 4)
    W.box(p, PAINT.comunico, hy.u + 0.2, hy.u + 0.5, yy + 0.4, yy + 0.43, hy.v - 1.9, hy.v + 1.9)
  }
  plaque(c, 'HIDROPONIA', ZONE.pertenezco, '#ffffff', hy.u + 0.45, y + 2.2, hy.v, [1, 0], 2.0, 0.36)
  P.push(who(hy.u + 1.3, hy.v - 1, y, [-1, 0], 'kid'), who(hy.u + 1.4, hy.v + 0.8, y, [-1, 0]))
  hang(c, 'PERTENEZCO', ZONE.pertenezco, 1.0, y + 3.4, 50.0, top, 3.2, 0.65)
  // Mi Súper
  const sh1 = block(p, 'n2-super-estante', PAINT.white)
  for (let row = 0; row < 3; row++) {
    const yy = y + 0.25 + row * 0.48
    W.box(p, PAINT.plywood, sh1.u - 2.95, sh1.u + 2.95, yy, yy + 0.04, sh1.v - 0.42, sh1.v - 0.35)
    for (let k = 0; k < 14; k++) {
      const ga = sh1.u - 2.75 + k * 0.42
      W.box(p, pick(k + row * 2), ga - 0.14, ga + 0.14, yy + 0.04, yy + 0.22 + ((k * 7 + row * 3) % 5) * 0.04, sh1.v - 0.58, sh1.v - 0.36)
    }
  }
  const go = block(p, 'n2-super-gondola', PAINT.white, PAINT.plywood)
  for (const side of [-1, 1]) for (let k = 0; k < 8; k++) W.box(p, pick(k + (side > 0 ? 3 : 0)), go.u - 1.6 + k * 0.42, go.u - 1.3 + k * 0.42, y + 0.55, y + 0.8 + (k % 3) * 0.05, go.v + side * 0.36 - 0.12, go.v + side * 0.36 + 0.12)
  for (let k = 0; k < 7; k++) W.ball(p, k % 2 ? PAINT.comprendo : PAINT.red, go.u - 1.3 + k * 0.42, go.top + 0.08, go.v, 0.1, 6, 4)
  const ca = block(p, 'n2-super-caja', PAINT.red, PAINT.black)
  W.box(p, PAINT.cream, ca.u - 0.2, ca.u + 0.2, ca.top, ca.top + 0.25, ca.v - 0.5, ca.v - 0.2)
  const [ku, kv] = [16.8, 71.6]
  W.box(p, PAINT.steel, ku - 0.35, ku + 0.35, y + 0.25, y + 0.65, kv - 0.25, kv + 0.25)
  for (const du of [-0.28, 0.28]) for (const dv of [-0.2, 0.2]) W.cyl(p, PAINT.black, ku + du, y, kv + dv, 0.06, 0.1, 6)
  W.bar(p, PAINT.red, ku + 0.35, y + 0.9, kv - 0.22, ku + 0.35, y + 0.9, kv + 0.22, 0.04)
  for (const du of [-0.28, 0.28]) W.bar(p, PAINT.steel, ku + du, y + 0.1, kv, ku + du, y + 0.25, kv, 0.03)
  W.bar(p, PAINT.steel, ku + 0.35, y + 0.65, kv, ku + 0.35, y + 0.9, kv, 0.03)
  plaque(c, 'MI SÚPER', ZONE.pertenezco, '#ffffff', sh1.u, y + 2.4, 78.6, [0, -1], 2.4, 0.5)
  P.push(who(ku + 0.65, kv, y, [-1, 0], 'kid'), who(10.6, 76.0, y, [0, 1], 'kid', true), who(ca.u, ca.v + 1.0, y, [0, -1], 'kid'), who(ca.u - 0.8, ca.v - 0.2, y, [1, 0]), who(14.2, 72.6, y, [0, 1]))
  // people round the balcony and on the ramp
  for (const [u, v, k] of [[10, 52.2, 1], [20, 51.6, 0], [26.6, 55, 1], [27.8, 64, 0], [21, 68.8, 1], [6.2, 62, 0]] as const) P.push(who(u, v, y, [17 - u, 60 - v], k ? 'kid' : 'stand', k === 1))
  P.push(who(34.0, 44.0, L1 - 1.0, [0, 1], 'kid', true), who(34.4, 50.0, L1 - 2.5, [0, 1]))
}

// ── Nivel 3: the atrium ─────────────────────────────────────────────────────────────────────────────────────────

function nivel3(c: Ctx) {
  const p = c.s.paper
  const P = c.x.people
  const y = L3
  const top = L2 - 0.4
  // the wood deck (its planks; the kit's deck as is) with Einstein's plinth and the two fossil sandpits
  const [td, ti] = byId.get('n3-terraza')!
  if (td.kind === 'deck') {
    c.s.floor.tag(ti, 'rust').use(PAINT.deck, TILE_YAW)
    const o = td.outline.map((q) => uvOf(q))
    const all = o
    const faces = THREE.ShapeUtils.triangulateShape(o.map(([a, b]) => new THREE.Vector2(a, b)), [])
    for (const f of faces) c.s.floor.face(f.map((k) => U(all[k]![0], td.y, all[k]![1])), [0, 1, 0])
    p.tag(ti, 'rust').use(PAINT.plywood, TILE_YAW)
    o.forEach((a, i) => {
      const b = o[(i + 1) % o.length]!
      p.face([U(a[0], y, a[1]), U(b[0], y, b[1]), U(b[0], td.y, b[1]), U(a[0], td.y, a[1])])
    })
  }
  const e = block(p, 'n3-einstein', PAINT.plywood, PAINT.cream)
  apatosaurus(p, e.u, e.top, e.v)
  for (const id of ['n3-arenero-1', 'n3-arenero-2']) {
    const [sp, si] = byId.get(id)!
    if (sp.kind !== 'vessel') continue
    const [su, sv] = uvOf([sp.at[0], sp.at[2]])
    p.tag(si, 'concrete')
    W.cyl(p, PAINT.plywood, su, sp.at[1], sv, 1.2, 0.3, 18, 1.2, true)
    W.geo(p, PAINT.sand, new THREE.CircleGeometry(1.15, 18).rotateX(-Math.PI / 2), su, sp.at[1] + 0.25, sv)
    for (let k = 0; k < 4; k++) W.bar(p, PAINT.cream, su - 0.6 + k * 0.35, sp.at[1] + 0.27, sv - 0.3 + (k % 2) * 0.4, su - 0.4 + k * 0.35, sp.at[1] + 0.27, sv - 0.1 + (k % 2) * 0.4, 0.07, 0.04)
    P.push(who(su - 0.4, sv - 0.2, sp.at[1] + 0.3, [0, 1], 'kid', true), who(su + 0.5, sv + 0.3, sp.at[1] + 0.3, [0, -1], 'kid'))
  }
  c.x.prints.push({ text: 'EINSTEIN · APATOSAURIO', size: [2.6, 0.32], board: '#5a3a24', ink: '#ffffff', at: U(e.u, e.y + 0.17, e.v - 0.74), yaw: faceTo(0, -1) })
  for (const [u, v, k] of [[13, 58, 1], [14, 63, 0], [27, 58, 1], [25, 55.6, 0], [19, 66.2, 1], [22, 54.8, 1]] as const) P.push(who(u, v, y + 0.15, [20.5 - u, 60 - v], k ? 'kid' : 'stand', k === 1))
  // the Monstruo de Aramberri, hung in the atrium on cables from the space frame, turning slowly round the void
  const pl = new Sheet().tag(idx('n3-terraza'), 'accent')
  pliosaur(pl, 17, -6.2, 60)
  c.x.spins.push({ sheet: pl, spin: { pivot: U(17, 0, 60), axis: [0, 1, 0], rate: 0.12 } })
  // its placard on two posts by the court
  W.box(p, PAINT.panel, 20.3, 23.7, y + 0.9, y + 1.5, 51.5, 51.56)
  for (const pu of [20.5, 23.5]) W.box(p, PAINT.panel, pu - 0.04, pu + 0.04, y, y + 0.9, 51.49, 51.57)
  c.x.prints.push({ text: 'MONSTRUO DE ARAMBERRI', size: [3.2, 0.4], board: '#1d2147', ink: '#ffffff', at: U(22.0, y + 1.2, 51.6), yaw: faceTo(0, 1) })
  // the cafetería: a yellow counter, the coffee machine and cakes, tables and stools, families eating
  const cf = block(p, 'n3-cafe', PAINT.yellow, PAINT.white)
  W.box(p, PAINT.white, cf.u - 2.2, cf.u + 2.2, y, y + 2.2, 25.8, 26.25)
  for (let k = 0; k < 8; k++) W.box(p, pick(k), cf.u - 2.0 + k * 0.52, cf.u - 1.7 + k * 0.52, y + 1.2, y + 1.4, 26.25, 26.45)
  W.box(p, PAINT.black, cf.u + 1.2, cf.u + 1.8, cf.top, cf.top + 0.55, cf.v - 0.3, cf.v + 0.2)
  plaque(c, 'CAFETERÍA', ZONE.yellow, '#3a2a00', cf.u, y + 2.8, 25.8, [0, 1], 2.6, 0.55)
  P.push(who(cf.u - 0.8, 26.9, y, [0, 1]), who(cf.u + 0.6, 26.9, y, [0, 1]), who(cf.u - 0.5, cf.v + 0.9, y, [0, -1]), who(cf.u + 0.3, cf.v + 1.1, y, [0, -1], 'kid', true))
  for (const [tu, tv] of [[26.5, 31.0], [30.0, 31.6], [33.5, 31.0]] as const) {
    W.cyl(p, PAINT.white, tu, y, tv, 0.08, 0.72, 8)
    W.cyl(p, PAINT.white, tu, y + 0.72, tv, 0.5, 0.04, 14)
    for (const a of [0, 2.1, 4.2]) {
      const [su, sv] = [tu + Math.cos(a) * 0.8, tv + Math.sin(a) * 0.8]
      W.cyl(p, pick(Math.round(tu + a)), su, y, sv, 0.18, 0.45, 8)
      P.push(who(su, sv, y + 0.45, [tu - su, tv - sv], 'sit', a === 2.1))
    }
  }
  // the giant bubble: the tub, its lime frame (as is), the hoop on its rope, the bubble rising round a kid
  const [, bi] = byId.get('n3-burbujas')!
  p.tag(bi, 'white')
  const [ba, bv] = [14, 36]
  W.cyl(p, PAINT.cream, ba, y, bv, 1.35, 0.4, 24, 1.35, true)
  W.cyl(p, PAINT.expreso, ba, y + 0.12, bv, 1.37, 0.12, 24, 1.37, true)
  W.geo(p, PAINT.suds, new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2), ba, y + 0.4, bv)
  asIs(p, 'n3-burbujas-marco', PAINT.lime)
  W.cyl(p, PAINT.steel, ba, y + 3.55, bv, 0.12, 0.12, 8)
  W.bar(p, PAINT.cream, ba, y + 3.55, bv, ba, y + 2.35, bv, 0.02)
  W.geo(p, PAINT.red, new THREE.TorusGeometry(0.95, 0.035, 5, 28).rotateX(Math.PI / 2), ba, y + 2.25, bv)
  P.push(who(ba, bv, y + 0.4, [1, 0], 'kid', true), who(ba + 1.9, bv - 0.6, y, [-1, 0]), who(ba - 1.8, bv + 0.9, y, [1, 0], 'kid'), who(ba + 0.4, bv - 1.8, y, [0, 1], 'kid', true))
  plaque(c, 'BURBUJA GIGANTE', ZONE.expreso, '#ffffff', ba, y + 2.9, bv + 1.6, [0, 1], 2.2, 0.36)
  const soap = new THREE.MeshStandardMaterial({ color: '#d8f1ff', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color('#9fd8ff'), emissiveIntensity: 0.15 })
  c.x.meshes.push({ geometry: new THREE.SphereGeometry(1.0, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(0.95, 1.25, 0.95).translate(...U(ba, y + 1.4, bv)), material: soap })
  const drift: THREE.BufferGeometry[] = []
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2
    const r = 1.8 + (k % 3) * 0.5
    drift.push(new THREE.SphereGeometry(0.1 + (k % 4) * 0.05, 8, 6).translate(...U(ba + Math.cos(a) * r, y + 1.5 + ((k * 5) % 7) * 0.35, bv + Math.sin(a) * r * 0.8)))
  }
  c.x.meshes.push({ geometry: merge(drift), material: soap, spin: { pivot: U(ba, 0, bv), axis: [0, 1, 0], rate: 0.3 } })
  // the star piñata, hung from Nivel 2's slab over the floor by the cafetería
  const [pa, py, ps] = [22.0, y + 2.9, 40.5]
  W.ball(p, PAINT.yellow, pa, py, ps, 0.42, 10, 8)
  for (let k = 0; k < 7; k++) {
    const t = (k / 7) * Math.PI * 2
    const d = new THREE.Vector3(Math.cos(t), Math.sin(t) * 0.9 - 0.1, Math.sin(t) * 0.35).normalize()
    const g = new THREE.ConeGeometry(0.17, 0.75, 8).translate(0, 0.75, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d))
    W.geo(p, pick(k), g, pa, py, ps)
    const tip = d.clone().multiplyScalar(1.15)
    W.bar(p, pick(k + 3), pa + tip.x, py + tip.y, ps + tip.z, pa + tip.x * 1.05, py + tip.y - 0.45, ps + tip.z, 0.05, 0.01)
  }
  W.bar(p, PAINT.cream, pa, py + 0.4, ps, pa, top, ps, 0.025)
  P.push(who(pa + 0.2, ps + 0.9, y, [0, -1], 'kid', true), who(pa - 0.9, ps + 0.4, y, [1, -0.3], 'kid', true), who(pa + 1.2, ps + 0.3, y, [-1, -0.2]))
  // the climbing sculpture: coloured tubes in loops over its base (reused materials, as the real museum's)
  const es = block(p, 'n3-escultura', PAINT.white, PAINT.pequenos)
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI
    W.geo(p, pick(k), new THREE.TorusGeometry(1.1 + (k % 2) * 0.2, 0.09, 6, 16, Math.PI).rotateY(t), es.u, es.top, es.v)
  }
  plaque(c, 'GRAN ESCULTURA', ZONE.pequenos, '#ffffff', es.u, es.y + 0.25, es.v - 1.54, [0, -1], 2.4, 0.3)
  P.push(who(es.u - 0.4, es.v + 0.2, es.top, [1, 0], 'kid', true), who(es.u + 0.6, es.v - 0.4, es.top, [-1, 0], 'kid'), who(es.u + 2.2, es.v + 1.4, y, [-1, -0.5]))
  // the giant Lotería on the west wall: its cards, the bench before it
  const lb = block(p, 'n3-loteria', PAINT.lime)
  const cards = ['EL GALLO', 'LA DAMA', 'EL SOL', 'LA LUNA', 'EL PESCADO', 'LA SIRENA', 'EL MUNDO', 'LA ESTRELLA']
  cards.forEach((t, k) => {
    const v = 48.4 + (k % 4) * 2.4
    const yy = y + 1.4 + Math.floor(k / 4) * 1.6
    W.box(p, PAINT.white, -5.6, -5.54, yy - 0.7, yy + 0.7, v - 0.5, v + 0.5)
    c.x.prints.push({ text: t, size: [0.9, 1.3], board: ['#e2423b', '#2f6fce', '#f6c42a', '#4fb04a'][k % 4]!, ink: '#ffffff', at: U(-5.5, yy, v), yaw: faceTo(1, 0), scale: 0.16 })
  })
  plaque(c, 'LOTERÍA GIGANTE', ZONE.lime, '#1f3a12', -5.6, y + 3.8, 52, [1, 0], 3.4, 0.5)
  P.push(who(lb.u, lb.v - 1.2, lb.top, [1, 0], 'sit'), who(lb.u, lb.v + 0.4, lb.top, [1, 0], 'sit', true), who(-3.0, 50.5, y, [-1, 0], 'kid', true), who(-2.8, 54, y, [-1, 0], 'kid'))
  // people crossing the atrium floor, at the foot of the stair and the slide
  P.push(who(12, 62.5, y, [0, 1], 'kid'), who(9, 58.4, y, [0, -1], 'kid', true), who(30, 42, y, [-1, 0]), who(8, 70, y, [1, -1], 'kid'), who(16, 74, y, [0, -1]), who(26, 72, y, [-1, -1], 'kid', true))
}

/** Einstein the apatosaurus (the real museum's skeleton, i01, at a smaller scale): the spine from the tail's tip over
 *  the hips and shoulders up the long neck to the skull, the ribs, four legs, in bone white */
function apatosaurus(sh: Sheet, u: number, y: number, v: number) {
  const bone = PAINT.cream
  const spine: [number, number][] = [[-6.2, 0.6], [-4.8, 1.6], [-3.2, 2.6], [-1.6, 3.2], [0, 3.4], [1.6, 3.3], [2.8, 4.0], [3.8, 5.0], [4.6, 5.9], [5.2, 6.4]]
  for (let i = 1; i < spine.length; i++) W.bar(sh, bone, u + spine[i - 1]![0], y + spine[i - 1]![1], v, u + spine[i]![0], y + spine[i]![1], v, 0.16 - i * 0.004, 0.16)
  W.geo(sh, bone, new THREE.BoxGeometry(0.7, 0.3, 0.3), u + 5.55, y + 6.45, v)
  for (let k = 0; k < 9; k++) {
    const su = -1.8 + k * 0.42
    const sy = 3.2 + Math.sin(((k + 1) / 10) * Math.PI) * 0.15
    for (const s of [-1, 1]) W.bar(sh, bone, u + su, y + sy, v, u + su + 0.05, y + sy - 1.1, v + s * 0.75, 0.06, 0.06)
  }
  for (const [lu, ly] of [[-1.6, 3.2], [1.6, 3.3]] as const) for (const s of [-1, 1]) {
    W.bar(sh, bone, u + lu, y + ly - 0.1, v + s * 0.45, u + lu + 0.2, y + 1.4, v + s * 0.55, 0.14, 0.14)
    W.bar(sh, bone, u + lu + 0.2, y + 1.4, v + s * 0.55, u + lu, y + 0.02, v + s * 0.55, 0.12, 0.12)
  }
}

/** the pliosaur (the Monstruo de Aramberri), about half its 18 m, swimming at height y about (u, v), four cables up */
function pliosaur(sh: Sheet, ca: number, cy: number, cs: number) {
  const body = new THREE.LatheGeometry(
    [[0, -4.2], [0.18, -3.8], [0.4, -2.8], [0.72, -1.4], [0.85, 0], [0.78, 1.1], [0.55, 2.0], [0.42, 2.6], [0.38, 3.1], [0.3, 3.9], [0.12, 4.5], [0, 4.6]].map(([r, y]) => new THREE.Vector2(r, y)),
    12,
  ).rotateZ(-Math.PI / 2).scale(1, 0.85, 1)
  W.geo(sh, PAINT.hide, body, ca, cy, cs)
  W.bar(sh, PAINT.belly, ca + 2.7, cy - 0.28, cs, ca + 4.4, cy - 0.12, cs, 0.4, 0.1)
  for (let k = 0; k < 8; k++) for (const ds of [-0.16, 0.16]) W.geo(sh, PAINT.white, new THREE.ConeGeometry(0.03, 0.12, 4), ca + 2.9 + k * 0.18, cy - 0.17, cs + ds)
  for (const ds of [-0.36, 0.36]) W.ball(sh, PAINT.yellow, ca + 3.0, cy + 0.1, cs + ds, 0.08, 6, 4)
  for (const [fa, ds, l] of [[1.0, -1, 1.9], [1.0, 1, 1.9], [-1.6, -1, 1.6], [-1.6, 1, 1.6]] as const) {
    const f = new THREE.Shape()
    f.moveTo(0, 0)
    f.quadraticCurveTo(-0.25, l * 0.5, -0.5, l)
    f.quadraticCurveTo(0.1, l * 0.6, 0.35, 0)
    f.closePath()
    W.geo(sh, PAINT.hide, new THREE.ExtrudeGeometry(f, { depth: 0.06, bevelEnabled: false, curveSegments: 4 }).rotateX(ds * (Math.PI / 2 + 0.25)), ca + fa, cy - 0.2, cs + ds * 0.5)
  }
  for (const da of [-2.6, 1.8]) for (const ds of [-0.25, 0.25]) W.bar(sh, PAINT.steel, ca + da, cy + 0.3, cs + ds * 0.6, ca + da, -0.6, cs + ds * 2, 0.02)
}

function merge(gs: THREE.BufferGeometry[]) {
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

export function props(c: Ctx) {
  vestibulo(c)
  imaxNave(c)
  nivel1(c)
  nivel2(c)
  nivel3(c)
}
