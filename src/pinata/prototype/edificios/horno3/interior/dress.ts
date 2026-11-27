// PROTOTYPE — Horno 3's interior: its dressing (what isn't a collider: counters' tops, the shop's goods, the science
// museum's set pieces, the track, the crane's hook, the restaurant's cloths, chairs and plates, the kitchen), its glows
// (molten steel, embers, the tuyeres' peepholes, the restaurant's ingot lamps), its paper cut-out crowd
// (../../interior/people) and its printed signs, screens and photo walls (./prints). Drawn by ./build.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import type { Person } from '../../interior/people'
import { CEIL, COLADA_Y, DECK, FLOOR, GALLERY, H, HALL, HALL_YAW, LOBBY, MAQUETA, MEZZ, OCT, PASSAGE, R, ROW_YAW, SALON, SPIRAL, TOBERAS_Y, TORPEDO_Z, TRACK_X, WELL, helix, onCircle } from './blueprint'
import { BRIGHT, PAINT } from './paint'
import { BACKED, type Placed, panel, photos, showScreen, timeline } from './prints'
import { C, FACE, type Glow, Hd, S, type Sheets, TAU, block, drum, hblock, roller, station } from './sheets'

const HOT = '#fff1a8'
const MOLTEN = '#ffb43a'
const EMBER = '#ff6a1f'
const LAMP = '#ffd27a'

/** the stove-row frame's direction (a, up, b) → world */
const Rd = (a: number, y: number, b: number): V3 => {
  const p = R(a, 0, b)
  const o = R(0, 0, 0)
  return [p[0] - o[0], y, p[2] - o[2]]
}
/** a block in the stove-row frame */
const rblock = (sh: Sheet, paint: Paint, a: number, y: number, b: number, size: V3) => block(sh, paint, R(a, y, b), size, ROW_YAW)
/** yaws facing along the stove row's axes */
const RFACE = { a: Math.atan2(Rd(1, 0, 0)[0], Rd(1, 0, 0)[2]), ma: Math.atan2(-Rd(1, 0, 0)[0], -Rd(1, 0, 0)[2]), b: Math.atan2(Rd(0, 0, 1)[0], Rd(0, 0, 1)[2]), mb: Math.atan2(-Rd(0, 0, 1)[0], -Rd(0, 0, 1)[2]) }

// ── the dressing ──────────────────────────────────────────────────────────────────────────────────────────────────

export function dressing(s: Sheets, gl: Glow, glHigh: Glow) {
  lobby(s)
  gallery(s, gl)
  hall(s, gl)
  lingote(s, gl, glHigh)
}

function lobby(s: Sheets) {
  const p = s.paper
  const yA = FLOOR.acceso
  // counter tops, the clerks' screens, the queue's stanchions and rope
  block(p, PAINT.counterTop, [-49, yA + 1.1, 30.2], [5.6, 0.06, 1.05])
  block(p, PAINT.counterTop, [-30, yA + 1.05, 31.8], [2.8, 0.06, 1.35])
  block(p, PAINT.counterTop, [-23.5, yA + 1.05, 33.2], [3.6, 0.06, 1.05])
  for (const x of [-51, -48]) block(p, PAINT.black, [x, yA + 1.16, 30.0], [0.6, 0.4, 0.06])
  for (const [x, z] of [[-51.5, 31.2], [-51.5, 35.4], [-46.5, 31.2], [-46.5, 35.4]] as const) drum(p, PAINT.steel, [x, yA, z], 0.05, 1.0, 6)
  for (const x of [-51.5, -46.5]) p.use(PAINT.red).bar([x, yA + 0.9, 31.2], [x, yA + 0.9, 35.4], 0.05, 0.05)
  // the star: five arms cut from a steel plate on its plinth, the rug round it
  const sh = new THREE.Shape()
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + Math.PI / 2
    const r = k % 2 ? 0.55 : 1.4
    if (k === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  p.use(PAINT.coil).geometry(new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.125).rotateY(0.5).translate(-31, yA + 0.7 + 1.13, 26))
  block(p, PAINT.black, [-31, yA + 0.7, 26], [0.5, 0.35, 0.3], 0.5)
  block(p, PAINT.black, [-31, yA, 26], [7.2, 0.05, 5.4])
  block(p, PAINT.counter, [-31, yA, 26], [6.6, 0.1, 4.8])
  // the shop's goods on its shelves and tables
  for (let k = 0; k < 4; k++)
    for (let row = 0; row < 3; row++)
      for (let j = 0; j < 4; j++) block(p, [PAINT.orange, PAINT.teal, PAINT.red, PAINT.lego][(k + row + j) % 4]!, [-20.25, yA + 0.5 + row * 0.6, 22 + k * 3.3 - 1.1 + j * 0.72], [0.35, 0.32, 0.5])
  for (const z of [27.5, 23.6])
    for (let j = 0; j < 5; j++) block(p, [PAINT.lego, PAINT.red, PAINT.teal, PAINT.coil, PAINT.orange][j]!, [-25.4 + j * 0.45, yA + 0.85, z + (j % 2 ? 0.25 : -0.25)], [0.3, 0.12 + (j % 3) * 0.08, 0.3])
  // the hanging banners (H's fiesta colours)
  for (let k = 0; k < 5; k++) {
    const x = -53 + k * 2.2
    p.use({ tile: [0.5, 0.4], color: BRIGHT[k]!, spread: 0.04, gap: 0.9 }).face([[x, CEIL.acceso - 0.4, 34.8], [x + 1.2, CEIL.acceso - 0.4, 34.8], [x + 1.2, CEIL.acceso - 3.6, 34.8], [x + 0.6, CEIL.acceso - 3.2, 34.8], [x, CEIL.acceso - 3.6, 34.8]])
    p.use(PAINT.black).bar([x - 0.1, CEIL.acceso - 0.4, 34.8], [x + 1.3, CEIL.acceso - 0.4, 34.8], 0.06, 0.06)
    p.bar([x + 0.6, CEIL.acceso - 0.4, 34.8], [x + 0.6, CEIL.acceso, 34.8], 0.03, 0.03, [1, 0, 0])
  }
  // lintels over the doorways that rise into taller rooms
  block(p, PAINT.lobbyWall, [LOBBY.door, 2.9, LOBBY.z1], [3.4, CEIL.acceso + 0.1 - 2.9, 0.2])
  block(p, PAINT.lobbyWall, [(PASSAGE.x0 + PASSAGE.x1) / 2, CEIL.acero + 0.06, LOBBY.z0], [PASSAGE.x1 - PASSAGE.x0 + 0.2, CEIL.acceso + 0.04 - CEIL.acero, 0.2])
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
  for (const k of [0, 1, 2]) drum(p, PAINT.steel, [m[0] + 0.5, m[1], m[2] - 0.55 + k * 0.4], 0.14, 0.9, 8)
  // the brochure rack by the info desk
  block(p, PAINT.black, [-32.3, yA, 31.8], [0.6, 1.4, 0.4])
  for (let k = 0; k < 3; k++) block(p, [PAINT.orange, PAINT.teal, PAINT.lego][k]!, [-32.3, yA + 0.5 + k * 0.32, 32.02], [0.5, 0.25, 0.05])
}

/** the science museum: each station's set piece, the floor ring round the helix's foot, stools and kids' things */
function gallery(s: Sheets, gl: Glow) {
  const p = s.paper
  const g = s.glass
  const [cx, cz] = GALLERY.c
  // the coal mine: the cage's bars and its headframe's wheel; the gallery mouth's timbers, a track out of it, a cart
  {
    const c = station('mina-jaula')
    const [w, h, d] = c.size
    for (let k = 0; k < 7; k++) block(p, PAINT.yellow, c.P(-w / 2 + 0.3 + k * ((w - 0.6) / 6), 0.25, d / 2 + 0.05), [0.06, 2.2, 0.06], c.yaw)
    block(p, PAINT.black, c.P(0, 2.45, d / 2 + 0.05), [w - 0.2, 0.1, 0.08], c.yaw)
    for (const u of [-0.9, 0.9]) block(p, PAINT.machine, c.P(u, h, 0), [0.14, 1.2, 0.14], c.yaw)
    p.use(PAINT.black).geometry(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 16).rotateX(Math.PI / 2).rotateY(c.yaw + Math.PI / 2).translate(...c.P(0, h + 1.2, 0)))
    const b = station('mina-boca')
    for (const u of [-1.6, 1.6]) block(p, PAINT.wood, b.P(u, 0, b.size[2] / 2 + 0.1), [0.3, 2.6, 0.3], b.yaw)
    block(p, PAINT.wood, b.P(0, 2.6, b.size[2] / 2 + 0.1), [3.6, 0.3, 0.32], b.yaw)
    for (let k = 0; k < 6; k++) block(p, PAINT.wood, b.P(0, 0, b.size[2] / 2 + 0.4 + k * 0.7), [1.6, 0.06, 0.2], b.yaw)
    block(p, PAINT.steel, b.P(0, 0.06, b.size[2] / 2 + 2.3), [0.9, 0.7, 1.3], b.yaw)
    block(p, PAINT.ore, b.P(0, 0.76, b.size[2] / 2 + 2.3), [0.8, 0.2, 1.2], b.yaw)
  }
  // the open-pit mine's terraces, its dump truck and shovel
  {
    const t = station('mina-tajo')
    for (let k = 0; k < 3; k++) block(p, k % 2 ? PAINT.ore : PAINT.oreTerrace, t.P(0, 0.85 + k * 0.12, 0), [5.2 - k * 1.4, 0.12, 3.4 - k * 0.9], t.yaw)
    block(p, PAINT.lego, t.P(1.6, 0.85, 0.9), [0.8, 0.4, 0.5], t.yaw)
    block(p, PAINT.red, t.P(-1.3, 0.97, -0.5), [0.6, 0.35, 0.4], t.yaw)
  }
  // Reacción en Cadena: the pulleys, the catapult, a marble run along the wall (the gears turn: ./build)
  {
    const r = station('reaccion')
    const f = r.size[2] / 2 + 0.06
    for (const [u, v, rr] of [[1.2, 2.2, 0.35], [2.0, 1.5, 0.25], [3.2, 2.0, 0.3]] as const) p.use(PAINT.white).geometry(new THREE.CylinderGeometry(rr, rr, 0.08, 14).rotateX(Math.PI / 2).rotateY(r.yaw).translate(...r.P(u, v, f)))
    p.use(PAINT.black).bar(r.P(1.2, 2.2, f + 0.02), r.P(2.0, 1.5, f + 0.02), 0.02, 0.02)
    p.use(PAINT.red).bar(r.P(-4.2, 2.4, f), r.P(3.8, 0.6, f), 0.1, 0.1)
    p.use(PAINT.yellow).bar(r.P(3.4, 0.7, f + 0.3), r.P(4.2, 1.2, f + 0.3), 0.08, 0.08)
    block(p, PAINT.wood, r.P(3.8, 0, f + 0.3), [0.8, 0.6, 0.6], r.yaw)
  }
  // the rolling mill: two cheeks, three rollers, a strip of hot steel fed through
  {
    const l = station('laminador')
    for (const u of [-0.7, 0.7]) block(p, PAINT.steel, l.P(u, 0.95, 0), [0.18, 0.9, 1.3], l.yaw)
    for (const [w, v] of [[-0.35, 0.25], [0.35, 0.25], [0, 0.62]] as const) roller(p, PAINT.coil, l.P(0, 0.95 + v, w), 0.2, 1.3, l.yaw)
    block(p, PAINT.orange, l.P(0, 1.39, 0), [1.0, 0.04, 2.8], l.yaw)
  }
  // the magnet crane over its scrap; the strength press's ram and a bent beam; the furnace cut open, glowing inside
  {
    const m = station('grua-magnetica')
    block(p, PAINT.lego, m.P(-0.9, 0.8, 0), [0.15, 1.5, 0.15], m.yaw)
    p.use(PAINT.lego).bar(m.P(-0.9, 2.25, 0), m.P(0.5, 2.25, -0.2), 0.12, 0.12)
    p.use(PAINT.black).bar(m.P(0.5, 2.25, -0.2), m.P(0.5, 1.35, -0.2), 0.02, 0.02, [1, 0, 0])
    drum(p, PAINT.red, m.P(0.5, 1.2, -0.2), 0.18, 0.15, 10)
    for (let k = 0; k < 6; k++) block(p, PAINT.coil, m.P(0.2 + (k % 3) * 0.25, 0.8, k < 3 ? -0.4 : 0.1), [0.2, 0.1, 0.18], m.yaw + k)
    const pr = station('prensa')
    block(p, PAINT.yellow, pr.P(0, 2.6, 0), [2.2, 0.3, 1.7], pr.yaw)
    block(p, PAINT.red, pr.P(0, 1.2, pr.size[2] / 2 + 0.3), [0.5, 0.9, 0.5], pr.yaw)
    block(p, PAINT.coil, pr.P(0, 0.9, pr.size[2] / 2 + 0.3), [1.6, 0.18, 0.25], pr.yaw)
    const hc = station('horno-corte')
    gl.quad(hc.P(-0.35, 0.7, 1.72), hc.P(0.35, 0.7, 1.72), hc.P(0.25, 2.6, 1.6), hc.P(-0.25, 2.6, 1.6), EMBER, HOT)
  }
  // the labs: flasks and microscopes; LEGO bricks and robots; the demonstrations' table and the presenter's screen;
  // the robot arena's rim and two robots; the kitchen's pots; the bicycle; the car body's wheels and windows
  for (const id of ['ciencia-1', 'ciencia-2']) {
    const c = station(id)
    for (let k = 0; k < 5; k++) drum(g, PAINT.glass, c.P(-0.2 + (k % 2) * 0.4, 0.95, -1.4 + k * 0.7), 0.09, 0.25, 7)
    block(p, PAINT.black, c.P(0.2, 0.95, 1.4), [0.25, 0.45, 0.3], c.yaw)
    for (const w of [-1.2, 0, 1.2]) drum(p, PAINT.orange, c.P(-1.0, 0, w), 0.2, 0.6, 8)
  }
  {
    const c = station('lego')
    for (let k = 0; k < 10; k++) block(p, [PAINT.red, PAINT.teal, PAINT.lego, PAINT.orange][k % 4]!, c.P(-1.2 + (k % 5) * 0.55, 0.75, -0.5 + Math.floor(k / 5) * 0.8), [0.3, 0.14, 0.2], c.yaw + k * 0.3)
    block(p, PAINT.steel, c.P(1.1, 0.75, 0.3), [0.4, 0.45, 0.35], c.yaw)
    for (const w of [-1.6, 1.6]) for (const u of [-1, 0, 1]) drum(p, PAINT.teal, c.P(u, 0, w), 0.2, 0.45, 8)
    const e = station('escenario')
    block(p, PAINT.white, e.P(0, 0.5, 0.4), [1.4, 0.9, 0.7], e.yaw)
    for (let k = 0; k < 3; k++) drum(g, PAINT.glass, e.P(-0.4 + k * 0.4, 1.4, 0.4), 0.1, 0.3, 7)
    const a = station('arena-robots')
    for (const [u, w, lu, lw] of [[0, -1.75, 3.6, 0.1], [0, 1.75, 3.6, 0.1], [-1.75, 0, 0.1, 3.6], [1.75, 0, 0.1, 3.6]] as const) block(p, PAINT.yellow, a.P(u, 0, w), [lu, 0.7, lw], a.yaw)
    block(p, PAINT.steel, a.P(-0.6, 0.4, 0.2), [0.5, 0.4, 0.6], a.yaw)
    block(p, PAINT.red, a.P(0.7, 0.4, -0.4), [0.5, 0.4, 0.6], a.yaw + 0.6)
    const k = station('cocina-acero')
    for (let i = 0; i < 4; i++) drum(p, PAINT.coil, k.P(-1.3 + i * 0.85, 0.95, 0), 0.18, 0.2, 10)
    block(p, PAINT.steelBright, k.P(0, 0.95, -0.35), [3.6, 1.2, 0.3], k.yaw)
    const b = station('bicicleta')
    for (const u of [-0.55, 0.55]) p.use(PAINT.black).geometry(new THREE.TorusGeometry(0.36, 0.04, 6, 16).rotateY(b.yaw).translate(...b.P(u, 0.7, 0)))
    p.use(PAINT.red).bar(b.P(-0.55, 0.7, 0), b.P(0.1, 1.0, 0), 0.05, 0.05)
    p.use(PAINT.red).bar(b.P(0.1, 1.0, 0), b.P(0.55, 0.7, 0), 0.05, 0.05)
    const car = station('carroceria')
    for (const u of [-1.05, 1.05]) for (const w of [-1.3, 1.3]) roller(p, PAINT.black, car.P(u, 0.35, w), 0.35, 0.25, car.yaw + Math.PI / 2)
    block(g, PAINT.glass, car.P(0, 1.3, 0.2), [1.7, 0.5, 1.6], car.yaw)
  }
  // the stations' screens' stands: a dark top on each
  for (const id of ['estacion-bajo-1', 'estacion-bajo-2', 'estacion-bajo-3', 'estacion-bajo-4', 'estacion-bajo-5', 'estacion-1', 'estacion-2', 'estacion-3', 'estacion-4', 'estacion-5', 'trivia']) {
    const c = station(id)
    block(p, PAINT.black, c.P(0, c.size[1], 0), [c.size[0] + 0.1, 0.08, c.size[2] + 0.1], c.yaw)
  }
  // a ring of coloured tiles on level −1 round the helix's foot, Planeta Tierra's stand
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * TAU
    block(p, { tile: [0.5, 0.5], color: BRIGHT[k % BRIGHT.length]!, spread: 0.03, gap: 0.9 }, [cx + Math.cos(a) * 6.6, FLOOR.low, cz + Math.sin(a) * 6.6], [0.8, 0.05, 0.45], -a + Math.PI / 2)
  }
  drum(p, PAINT.black, [cx, FLOOR.low + 0.95, cz], 0.12, 0.2, 8)
}

function hall(s: Sheets, gl: Glow) {
  const p = s.paper
  const g = s.glass
  const yH = FLOOR.historia
  // the track (two rails on sleepers), yellow safety lines along it, the crane's hook over the ladle
  for (let z = HALL.n + 1; z < HALL.s - 1.2; z += 0.9) hblock(p, PAINT.wood, TRACK_X, yH, z, [2.3, 0.07, 0.25])
  for (const dx of [-0.72, 0.72]) hblock(p, PAINT.steel, TRACK_X + dx, yH + 0.07, (HALL.n + HALL.s) / 2 - 0.2, [0.1, 0.1, HALL.s - HALL.n - 2.4])
  for (const dx of [-1.9, 1.9]) hblock(p, PAINT.safety, TRACK_X + dx, yH, (HALL.n + HALL.s) / 2 - 0.2, [0.14, 0.05, HALL.s - HALL.n - 2.4])
  for (const dx of [-0.35, 0.35]) p.use(PAINT.black).bar(H(-3 + dx, 13.65, -53), H(-3 + dx, 6.6, -53), 0.05, 0.05, Hd(1, 0, 0))
  hblock(p, PAINT.crane, -3, 6.2, -53, [1.0, 0.5, 0.5])
  // the plant's model on its table, the vitrines' helmets and tools
  for (let i = 0; i < 9; i++) hblock(p, i === 4 ? PAINT.ladle : i % 2 ? PAINT.hall : PAINT.steel, MAQUETA[0] - 2 + (i % 3) * 1.6, yH + 0.9, MAQUETA[1] - 1.5 + Math.floor(i / 3) * 1.3, [0.9, 0.3 + ((i * 7) % 5) * 0.18, 0.7])
  hblock(p, PAINT.hearth, MAQUETA[0] + 1.3, yH + 0.9, MAQUETA[1] + 0.5, [0.5, 1.2, 0.5])
  for (const [k, z] of [-66, -62, -58].entries()) {
    hblock(p, [PAINT.lego, PAINT.white, PAINT.orange][k]!, -10.2, yH + 0.9, z - 0.4, [0.45, 0.28, 0.5])
    hblock(p, PAINT.steel, -10.2, yH + 0.9, z + 0.5, [0.2, 0.5, 0.2])
  }
  // the mezzanine's own vitrines along the wall, the punch-card rack by the time clock
  for (const z of [-64, -56, -48, -40]) {
    hblock(p, PAINT.black, -11.4, MEZZ.y, z, [0.9, 0.9, 2.4])
    hblock(g, PAINT.glass, -11.4, MEZZ.y + 0.9, z, [0.85, 0.8, 2.3])
    hblock(p, PAINT.ladle, -11.4, MEZZ.y + 0.9, z, [0.3, 0.3, 0.4])
  }
  hblock(p, PAINT.wood, -HALL.x + 0.25, yH + 1.0, -29.6, [0.15, 0.9, 1.4])
  // Fundidora's train wheels on a length of track, rail sections fanned on their base, ingots stacked
  for (const dx of [-0.72, 0.72]) hblock(p, PAINT.steel, 4.3 + dx, yH + 0.3, -66.6, [0.1, 0.1, 4.2])
  for (const z of [-68, -65.2]) {
    p.use(PAINT.steel).geometry(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8).rotateZ(Math.PI / 2).rotateY(HALL_YAW).translate(...H(4.3, yH + 0.8, z)))
    for (const dx of [-0.72, 0.72]) p.use(PAINT.machine).geometry(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 16).rotateZ(Math.PI / 2).rotateY(HALL_YAW).translate(...H(4.3 + dx, yH + 0.8, z)))
  }
  for (let k = 0; k < 5; k++) {
    const x = -4.4 + k * 0.7
    hblock(p, PAINT.steel, x, yH + 0.5, -65.4, [0.14, 1.2 + (k % 3) * 0.3, 0.12])
    hblock(p, PAINT.steel, x, yH + 0.5 + 1.2 + (k % 3) * 0.3, -65.4, [0.32, 0.1, 0.14])
  }
  for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) hblock(p, PAINT.torpedo, 5.2 - 0.7 + k * 0.7 + row * 0.35, yH + 0.8 + row * 0.32, -51.5, [0.6, 0.3, 1.4])
  // the cast floor: the show's speakers on stands, the screen's frame and brackets back to the hearth, the café's
  // tables and stools; the tuyere platform's tuyeres' noses glowing (./build draws their blowpipes)
  const y = COLADA_Y
  for (const x of [-6.6, 6.2]) {
    hblock(p, PAINT.black, x, y, -13.6, [0.12, 2.4, 0.12])
    hblock(p, PAINT.black, x, y + 2.4, -13.6, [0.8, 1.0, 0.6])
  }
  p.use(PAINT.black).bar(H(-2.75, y + 2.5, -7.55), H(2.75, y + 2.5, -7.55), 0.1, 2.8, Hd(0, 0, 1))
  for (const x of [-2.2, 2.2]) p.bar(H(x, y + 3.5, -7.5), H(x, y + 3.5, -6.6), 0.12, 0.12, Hd(1, 0, 0))
  for (const [x, z] of [[-9.6, -15.4], [-7.5, -15.4], [-7.5, -22.0]] as const) {
    drum(p, PAINT.black, H(x, y, z), 0.07, 0.75, 6)
    drum(p, PAINT.wood, H(x, y + 0.75, z), 0.42, 0.05, 10)
    for (const a of [0, Math.PI]) drum(p, PAINT.orange, H(x + Math.cos(a) * 0.7, y, z + Math.sin(a) * 0.7), 0.2, 0.45, 8)
  }
  for (const ang of [-0.55, -0.27, 0, 0.27, 0.55]) {
    const c = H(-Math.sin(ang) * 7.62, 12.4, -Math.cos(ang) * 7.62)
    gl.box([c[0], c[1] - 0.12, c[2]], [0.22, 0.24, 0.22], HALL_YAW + ang, EMBER, HOT)
  }
  // round the hearth: two tuyere nozzles on their stand, refractory bricks, the star piñata on an arm off the wall
  for (const dz of [-0.5, 0.5]) p.use(PAINT.ladle).geometry(new THREE.CylinderGeometry(0.12, 0.25, 1.1, 10).rotateZ(-Math.PI / 2).rotateY(HALL_YAW).translate(...H(-10.5, yH + 1.25, 2.6 + dz)))
  for (let row = 0; row < 3; row++) for (let k = 0; k < 3; k++) hblock(p, row % 2 ? PAINT.refractory : PAINT.clock, 10.4 - 0.5 + k * 0.5, yH + 0.8 + row * 0.13, -2.4 + (row % 2 ? 0.25 : -0.25), [0.45, 0.12, 0.9])
  const wall = OCT - 0.1
  p.use(PAINT.black).bar(H(0, 4.3, wall), H(0, 4.3, 10.3), 0.12, 0.12, Hd(1, 0, 0))
  hblock(p, PAINT.black, 0, 3.7, wall - 0.12, [0.3, 0.8, 0.12])
  const star = H(0, 2.95, 10.3)
  p.use(PAINT.white).bar(H(0, 4.3, 10.3), [star[0], star[1] + 0.4, star[2]], 0.02, 0.02, [1, 0, 0])
  p.use({ tile: [0.25, 0.25], color: '#e2457e', alt: '#f2c230', share: 0.35, spread: 0.04, gap: 0.85 }).geometry(new THREE.IcosahedronGeometry(0.42, 1).translate(...star))
  const dirs: V3[] = [[0, 1, 0], [0, -1, 0], [1, 0.2, 0], [-1, 0.2, 0], [0.5, -0.5, 0.7], [-0.5, -0.5, 0.7], [0, -0.3, -1]]
  dirs.forEach((d, k) => {
    const l = Math.hypot(...d)
    const u = new THREE.Vector3(d[0] / l, d[1] / l, d[2] / l)
    const cone = new THREE.ConeGeometry(0.17, 0.8, 8).translate(0, 0.78, 0)
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u))
    p.use({ tile: [0.2, 0.2], color: BRIGHT[k % BRIGHT.length]!, spread: 0.03, gap: 0.9 }).geometry(cone.rotateY(HALL_YAW).translate(...star))
    const e = [star[0] + (u.x * C + u.z * S) * 1.15, star[1] + u.y * 1.15, star[2] + (-u.x * S + u.z * C) * 1.15] as V3
    p.use({ tile: [0.2, 0.2], color: BRIGHT[(k + 3) % BRIGHT.length]!, spread: 0.02, gap: 0.95 }).face([e, [e[0] + 0.05, e[1] - 0.6, e[2]], [e[0] - 0.05, e[1] - 0.6, e[2]]])
  })
  // the doorway's lintel from the vestibule up to the hall's ceiling
  hblock(p, PAINT.hall, -HALL.x, CEIL.acero + 0.06, -20, [0.2, CEIL.hall + 0.04 - CEIL.acero, 3.6])
}

/** El Lingote: cloths, chairs, plates and glasses at its tables, the copper bar's stools and bottles, the pass's plates
 *  and heat lamps, gold ingot lamps over the tables, the terrace's planters; downstairs the host and the wine; the
 *  kitchen's ranges (their flames), pots and plates */
function lingote(s: Sheets, gl: Glow, glHigh: Glow) {
  const p = s.paper
  const g = s.glass
  const yl = FLOOR.lingote
  const tables: [number, number][] = [[1.6, 11.2], [4.8, 11.2], [8.0, 11.2], [1.6, 16.9], [4.8, 16.9], [8.0, 16.9], [3.2, 14.05], [6.4, 14.05], [9.6, 14.05], [15.6, 11.0], [18.6, 11.0], [21.6, 11.0], [15.6, 17.1], [18.6, 17.1], [21.6, 17.1], [19.2, 14.05]]
  for (const [a, b] of tables) {
    for (const [da, db] of [[-0.85, 0], [0.85, 0]] as const) {
      rblock(p, PAINT.woodDark, a + da, yl, b + db, [0.45, 0.45, 0.45])
      rblock(p, PAINT.woodDark, a + da + Math.sign(da) * 0.2, yl + 0.45, b + db, [0.06, 0.5, 0.45])
    }
    for (const [da, db] of [[-0.25, 0.2], [0.25, -0.2]] as const) {
      p.use(PAINT.white).geometry(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 10).translate(...R(a + da, yl + 0.77, b + db)))
      drum(g, PAINT.glass, R(a + da * 0.3, yl + 0.77, b + db * 2), 0.04, 0.14, 6)
    }
    if (a < SALON.glass) {
      // an ingot lamp over it, hung from the ceiling
      const c = R(a, CEIL.lingote - 1.3, b)
      glHigh.box(c, [0.5, 0.18, 0.22], ROW_YAW, '#c99423', LAMP)
      s.ceil.lingote.use(PAINT.black).bar([c[0], c[1] + 0.18, c[2]], [c[0], CEIL.lingote, c[2]], 0.02, 0.02, [1, 0, 0])
    }
  }
  // the bar: its copper top, stools, bottles on the back bar, a gold ingot on the counter
  rblock(p, PAINT.gold, 11.4, yl + 1.1, 11.6, [3.8, 0.06, 1.0])
  for (let k = 0; k < 4; k++) drum(p, PAINT.woodDark, R(10.1 + k * 0.85, yl, 12.5), 0.2, 0.75, 8)
  for (let k = 0; k < 14; k++) rblock(p, [PAINT.wine, PAINT.gold, PAINT.teal, PAINT.white][k % 4]!, 9.9 + k * 0.22, yl + 1.25 + (k % 2) * 0.55, 10.6, [0.1, 0.32, 0.1])
  rblock(p, PAINT.gold, 12.3, yl + 1.16, 11.5, [0.4, 0.14, 0.2])
  // the pass: plates under heat lamps
  for (let k = 0; k < 3; k++) {
    p.use(PAINT.white).geometry(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 10).translate(...R(SALON.a0 + 1.0, yl + 1.11, 10.4 + k * 0.6)))
    glHigh.box(R(SALON.a0 + 1.0, yl + 1.7, 10.4 + k * 0.6), [0.25, 0.1, 0.25], ROW_YAW, '#ff9a3a', '#ffcf7a')
  }
  // the terrace's planters along its rail, a rust-steel screen at its end
  for (const b of [SALON.b0 + 0.45, SALON.b1 - 0.45]) for (const a of [14.2, 20.2]) {
    rblock(p, PAINT.lingote, a, yl, b, [2.2, 0.55, 0.6])
    p.use({ ...PAINT.lego, color: '#5f9e45', alt: '#4f8a3a', share: 0.4 }).geometry(new THREE.IcosahedronGeometry(0.4, 0).scale(2.2, 1, 1).rotateY(ROW_YAW).translate(...R(a, yl + 0.85, b)))
  }
  // downstairs: the host's lamp, the wine rack's bottles, a menu stand
  for (let k = 0; k < 12; k++) block(p, PAINT.wine, [5.0, 0.5 + Math.floor(k / 4) * 0.6, 20.4 + (k % 4) * 0.7], [0.15, 0.3, 0.12])
  block(p, PAINT.black, [2.6, 0.1, 28.8], [0.05, 1.4, 0.05])
  block(p, PAINT.woodDark, [2.6, 1.3, 28.8], [0.6, 0.8, 0.04])
  // the kitchen: ranges with their flames, pots, plates on the pass
  for (let k = 0; k < 4; k++) {
    block(p, PAINT.black, [-1.3 + k * 1.4, FLOOR.lingote + 0.95, 19.95], [0.5, 0.05, 0.5])
    gl.box([-1.3 + k * 1.4, FLOOR.lingote + 1.0, 19.95], [0.25, 0.1, 0.25], 0, '#3a7bff', '#ffb43a')
    drum(p, PAINT.coil, [-1.3 + k * 1.4, FLOOR.lingote + 1.1, 19.95], 0.18, 0.25, 10)
  }
  for (let k = 0; k < 4; k++) p.use(PAINT.white).geometry(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 10).translate(2.4 + k * 0.6, FLOOR.lingote + 1.11, 27.6))
}

// ── the glows ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function glows(gl: Glow) {
  const y = COLADA_Y + 0.5 + 0.04
  // the main runner, the east runner (a ribbon of molten steel down each trough), hottest at the taphole
  gl.quad(H(-0.35, y, -8.4), H(0.35, y, -8.4), H(0.35, y, DECK.pour), H(-0.35, y, DECK.pour), HOT, MOLTEN)
  gl.quad(H(0.35, y, DECK.pour - 0.35), H(TRACK_X - 0.55, y, DECK.pour - 0.35), H(TRACK_X - 0.55, y, DECK.pour + 0.35), H(0.35, y, DECK.pour + 0.35), MOLTEN, MOLTEN)
  // the stream from the spout into the torpedo car's mouth, a pool of light in it
  const top = COLADA_Y + 0.45
  const bot = 2.3 + 1.45 + 0.75
  const sx = TRACK_X - 0.5
  for (const [ax, az] of [[1, 0], [0, 1]] as const) {
    gl.quad(H(sx - ax * 0.22, top, DECK.pour - az * 0.22), H(sx + ax * 0.22, top, DECK.pour + az * 0.22), H(sx + ax * 0.12, bot, DECK.pour + az * 0.12), H(sx - ax * 0.12, bot, DECK.pour - az * 0.12), MOLTEN, HOT)
  }
  const m = H(sx, bot + 0.04, TORPEDO_Z)
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * TAU
    const a1 = ((k + 1) / 10) * TAU
    gl.tri(m, [m[0] + Math.cos(a0) * 0.5, m[1], m[2] + Math.sin(a0) * 0.5], [m[0] + Math.cos(a1) * 0.5, m[1], m[2] + Math.sin(a1) * 0.5], HOT, EMBER, EMBER)
  }
  // the taphole's glowing mouth on the piquera's face
  const t = H(0, COLADA_Y + 0.75, -8.34)
  for (let k = 0; k < 10; k++) {
    const P = (a: number, r: number): V3 => {
      const d = Hd(Math.cos(a) * r, Math.sin(a) * r, 0)
      return [t[0] + d[0], t[1] + d[1], t[2] + d[2]]
    }
    gl.tri(t, P(((k + 1) / 10) * TAU, 0.38), P((k / 10) * TAU, 0.38), HOT, EMBER, EMBER)
  }
  // the sleeping giant's peepholes round the hearth, glowing at ground level
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * TAU
    const P = (da: number, yy: number): V3 => {
      const d = Hd(Math.sin(a + da) * 7.24, 0, Math.cos(a + da) * 7.24)
      const f = H(0, 0, 0)
      return [f[0] + d[0], yy, f[2] + d[2]]
    }
    gl.quad(P(-0.04, 1.3), P(0.04, 1.3), P(0.04, 1.75), P(-0.04, 1.75), EMBER, MOLTEN)
  }
}

// ── the crowd ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function crowd(): Person[] {
  const out: Person[] = []
  let seed = 1
  const add = (at: V3, yaw: number, pose?: Person['pose'], wave = false) => out.push({ at, yaw, seed: seed++, pose, wave })
  const hp = H
  const yA = FLOOR.acceso
  // the lobby: a queue at the taquilla, two clerks, the guide, shoppers, a school group at the map, people going down
  for (let k = 0; k < 5; k++) add([-49 + (k % 2) * 0.3, yA, 31.4 + k * 0.8], Math.PI, k === 3 ? 'kid' : undefined)
  for (const x of [-50.5, -47.5]) add([x, yA, 28.9], 0)
  add([-30, yA, 31.0], 0, undefined, true)
  for (const [x, z, yw] of [[-22.2, 24.5, -Math.PI / 2], [-22.4, 30, -Math.PI / 2], [-26, 25.6, 0.4], [-23.5, 32.2, 0]] as const) add([x, yA, z], yw)
  add([-25.9, yA, 25.4], 0.6, 'kid')
  for (let k = 0; k < 8; k++) add([-45.2 + (k % 4) * 0.8, yA, 34.2 + Math.floor(k / 4) * 0.7], Math.PI + (k % 3) * 0.15 - 0.15, 'kid', k === 5)
  add([-41.6, yA, 34.0], -2.6, undefined, true)
  for (const [x, z] of [[-34.2, 22.0], [-32.8, 22.0]] as const) add([x, yA + 0.45, z], 0, 'sit')
  for (const [z, y] of [[27.5, -0.74], [25.8, -1.69]] as const) add([WELL.mid - 0.5, y, z], Math.PI, z > 27 ? undefined : 'kid')
  add([-28.4, yA, 24.2], -2.2, 'kid', true)
  // the science museum: families and school groups at every station on both levels, docents, kids on the helix
  for (const e of ['mina-jaula', 'mina-boca', 'mina-tajo', 'reaccion', 'laminador', 'grua-magnetica', 'prensa', 'horno-corte', 'estacion-bajo-1', 'estacion-bajo-3', 'estacion-bajo-5', 'ciencia-1', 'ciencia-2', 'lego', 'arena-robots', 'trivia', 'cocina-acero', 'bicicleta', 'carroceria', 'estacion-1', 'estacion-3', 'estacion-5']) {
    const c = station(e)
    const n = e.startsWith('estacion') ? 2 : 3
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * 0.75
      add(c.P(u, 0, c.size[2] / 2 + 0.9 + (k % 2) * 0.5), c.yaw + Math.PI, k === 1 && n === 3 ? undefined : 'kid', k === 0 && e.length % 2 === 0)
    }
  }
  {
    // the demonstrations' audience on their benches, the presenter on the stage
    const e = station('escenario')
    add(e.P(0.8, 0.5, 0.1), e.yaw, undefined, true)
    for (const [r, n] of [[8.4, 4], [7.2, 3]] as const) {
      for (let k = 0; k < n; k++) {
        const [x, z] = onCircle(Math.PI + ((k - (n - 1) / 2) * 0.8) / r, r)
        add([x, FLOOR.acero + 0.45, z], e.yaw + Math.PI, k % 2 ? 'kid' : 'sit')
      }
    }
  }
  const hx = helix()
  for (const k of [2, 4, 6]) {
    const m = hx.B(k).mid
    const q = hx.A(k + 1).mid
    add([(m[0] + q[0]) / 2, (hx.h(k) + hx.h(k + 1)) / 2, (m[1] + q[1]) / 2], Math.atan2(q[0] - m[0], q[1] - m[1]), 'kid', k === 4)
  }
  for (const a of [0.4, 2.0, 3.8, 5.0]) {
    const [x, z] = onCircle(a, 2.6)
    add([x, FLOOR.low, z], Math.atan2(GALLERY.c[0] - x, GALLERY.c[1] - z), 'kid', a > 3)
  }
  // the history hall: at the locomotive, the ladle, the vitrines, the model, the frieze, on the mezzanine; the film's
  // audience; under the cast floor at the torpedo car and the time clock
  const yH = FLOOR.historia
  for (const [x, z, yw, pose] of [
    [6.2, -63, FACE.hx, undefined], [6.0, -65.5, FACE.hx, 'kid'], [6.4, -60.5, FACE.hx, 'kid'],
    [-3, -49.6, FACE.hmz, undefined], [-1.6, -49.9, FACE.hmz, 'kid'], [-4.6, -50, FACE.hmz, 'kid'],
    [-8.2, -66, FACE.hmx, undefined], [-8.3, -61.5, FACE.hmx, 'kid'], [-8.1, -58.4, FACE.hmx, undefined],
    [2.5, -41.9, FACE.hmz, 'kid'], [4.6, -42.2, FACE.hmz, undefined], [0.6, -48.1, FACE.hz, 'kid'],
    [-1.5, -60.3, FACE.hmz, undefined], [5.0, -59.2, FACE.hmx, undefined], [6.0, -16.5, FACE.hx, 'kid'], [6.3, -19.5, FACE.hx, undefined],
    [-10.4, -27.0, FACE.hmx, undefined], [-10.6, -32.4, FACE.hmx, 'kid'], [1.4, -65.0, FACE.hx, 'kid'], [3.6, -50.2, FACE.hmz, 'kid'],
  ] as const)
    add(hp(x, yH, z), yw, pose as Person['pose'])
  for (const z of [-44.4, -42.5, -40.4, -39.0]) add(hp(6.1, yH + 0.45, z), FACE.hx, 'sit')
  for (const [z, pose] of [[-63, undefined], [-60, 'kid'], [-52, undefined], [-45, 'kid'], [-44.2, undefined]] as const) add(hp(-10.0, MEZZ.y, z), FACE.hmx, pose as Person['pose'])
  // round the hearth: kids touching the sleeping giant
  for (const [x, z, pose] of [[-9.0, 0.4, undefined], [-9.4, 4.4, 'kid'], [1.4, 9.0, 'kid'], [-1.2, 9.3, 'kid'], [9.1, -1.0, undefined], [11.3, -0.4, 'kid'], [-8.3, 2.2, 'kid'], [8.2, 3.6, 'kid']] as const)
    add(hp(x, yH, z), Math.atan2(-x, -z) + HALL_YAW, pose as Person['pose'], pose === 'kid' && x > 0)
  // the cast floor: the audience on the bleachers, two workers in silver suits, people at the slot's railing, the
  // café; on the tuyere platform, visitors at the peepholes
  const y = COLADA_Y
  for (let k = 1; k <= 4; k++)
    for (let j = 0; j < 7; j++) {
      if ((j * 3 + k) % 5 === 0) continue
      add(hp(-3.6 + j * 1.6 + (k % 2) * 0.4, y + 0.4 * k, -22.4 - 0.9 * (k - 1) - 0.1), FACE.hz, j % 3 === 1 ? 'kid' : 'sit', (j + k) % 4 === 0)
    }
  add(hp(-2.0, y, -10.4), FACE.hx)
  add(hp(2.0, y, -12.5), FACE.hmx, undefined, true)
  for (const z of [-21, -24, -26.5, -14.2]) add(hp(6.3, y, z), FACE.hx, z === -24 ? 'kid' : undefined)
  for (const [x, z, yw] of [[-8.8, -15.4, FACE.hmx], [-6.6, -22.0, FACE.hx], [-8.4, -22.0, FACE.hx], [-6.6, -15.4, FACE.hx]] as const) add(hp(x, y + 0.45, z), yw, 'sit')
  add(hp(-9.2, y, -20.5), FACE.hmx)
  for (const [x, pose] of [[-3.4, undefined], [-1.0, 'kid'], [2.2, undefined], [3.8, 'kid']] as const) add(hp(x, TOBERAS_Y, -8.5), FACE.hz, pose as Person['pose'])
  // on the hall's stairs
  add(hp(SPIRAL.e, 3.75, -41.4), FACE.hz)
  add(hp(-4.5, 8.5, -13.0), FACE.hz, 'kid')
  // El Lingote: diners at its tables, waiters, the bartender, the cooks at the pass and the ranges, the host
  const yl = FLOOR.lingote
  const tables: [number, number][] = [[1.6, 11.2], [4.8, 11.2], [8.0, 11.2], [1.6, 16.9], [4.8, 16.9], [8.0, 16.9], [3.2, 14.05], [6.4, 14.05], [9.6, 14.05], [15.6, 11.0], [18.6, 11.0], [21.6, 11.0], [15.6, 17.1], [18.6, 17.1], [21.6, 17.1], [19.2, 14.05]]
  tables.forEach(([a, b], k) => {
    if (k % 5 === 3) return
    add(R(a - 0.85, yl + 0.45, b), RFACE.a, 'sit', k % 4 === 0)
    if (k % 3 !== 1) add(R(a + 0.85, yl + 0.45, b), RFACE.ma, k % 6 === 2 ? 'kid' : 'sit')
  })
  for (const [a, b, yw] of [[6.4, 12.6, RFACE.b], [12.6, 15.4, RFACE.ma], [17.2, 14.0, RFACE.mb]] as const) add(R(a, yl, b), yw)
  add(R(11.4, yl, 10.95), RFACE.b)
  for (const [a, b] of [[10.4, 12.55], [11.3, 12.55]] as const) add(R(a, yl + 0.75, b), RFACE.mb, 'sit')
  add(R(SALON.a0 + 0.2, yl, 11.6), RFACE.a)
  add([2.4, yl, 26.9], Math.PI)
  for (const x of [-1.3, 1.5]) add([x, yl, 20.8], Math.PI)
  add([1.6, yl, 24.6], 0, undefined, true)
  add([1.2, 0.1, 26.8], Math.PI)
  for (const [x, z] of [[3.6, 28.6], [4.2, 28.4]] as const) add([x, 0.1, z], -Math.PI / 2)
  add([4.6, 0.55, 25.0], -Math.PI / 2, 'sit')
  return out
}

// ── the prints ────────────────────────────────────────────────────────────────────────────────────────────────────

/** a station's screen (its front, at its top) */
const screenAt = (id: string, title: string, lines: string[], col: string): Placed => {
  const c = station(id)
  return { print: { w: c.size[0] - 0.3, h: c.size[1] * 0.42, draw: panel(title, lines, col) }, at: c.P(0, c.size[1] * 0.7, c.size[2] / 2), yaw: c.yaw, out: 0.04 }
}
/** a panel on the gallery's ring wall at an angle, at a level */
const wallPanel = (deg: number, y: number, w: number, h: number, draw: Placed['print']['draw']): Placed => {
  const a = (deg * Math.PI) / 180
  const r = GALLERY.r * Math.cos(Math.PI / GALLERY.sides) - 0.1
  const [cx, cz] = GALLERY.c
  return { print: { w, h, draw }, at: [cx + r * Math.cos(a), y, cz + r * Math.sin(a)], yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }
}

export function prints(): { boards: Placed[]; screens: Placed[]; high: Placed[] } {
  const yA = FLOOR.acceso
  const yG = FLOOR.acero
  const yL = FLOOR.low
  const sign = (text: string, w: number, h: number, board = '#f08a24', logo = false, ink = '#231c19') => ({ w, h, sign: { text, size: [w, h] as [number, number], board, logo, ink } })
  const boards: Placed[] = [
    { print: { w: 4.6, h: 1.25, sign: { text: 'horno³', size: [4.6, 1.25] } }, at: [-49, yA + 2.15, 27.6 + 0.175], yaw: 0 },
    { print: sign('Taquilla · Boletos', 4.4, 0.55, '#231c19', false, '#f7e9d2'), at: [-49, yA + 0.62, 30.2 + 0.45], yaw: 0, out: 0.04 },
    { print: sign('Tienda horno³', 6.5, 1.1), at: [-19.6, 3.6, 28], yaw: -Math.PI / 2 },
    { print: sign('Galería del Acero', 3.4, 0.7, '#1f9e9a'), at: [(PASSAGE.x0 + PASSAGE.x1) / 2, 4.0, LOBBY.z0 + 0.1], yaw: 0 },
    { print: sign('↓ Galería del Acero · nivel −1', 5.0, 0.7, '#f2c230'), at: [WELL.mid, 3.4, LOBBY.z0 + 0.1], yaw: 0 },
    { print: sign('Información', 2.4, 0.42, '#231c19', false, '#f7e9d2'), at: [-30, yA + 0.6, 32.4], yaw: 0, out: 0.04 },
    { print: { w: 3.0, h: 2.2, draw: museumMap }, at: [-44, yA + 1.35, 33.5], yaw: 0 },
    { print: sign('¡Bienvenidos!', 2.9, 0.6, '#f2c230'), at: [-44, yA + 1.9, 33.3], yaw: Math.PI },
    // the science museum
    { print: sign('Reacción en Cadena', 6.0, 0.6, '#f2c230'), at: station('reaccion').P(0, 2.55, station('reaccion').size[2] / 2), yaw: station('reaccion').yaw },
    { print: sign('Mina de carbón · −200 m', 3.0, 0.5, '#231c19', false, '#f2c230'), at: station('mina-jaula').P(0, 2.55, station('mina-jaula').size[2] / 2), yaw: station('mina-jaula').yaw },
    { print: { w: 3.2, h: 2.2, draw: mineMouth }, at: station('mina-boca').P(0, 1.45, station('mina-boca').size[2] / 2), yaw: station('mina-boca').yaw },
    wallPanel(217.5, yG + 2.45, 3.4, 0.5, panel('Laboratorio de Innovación', [], '#f2c230')),
    wallPanel(180, yG + 2.3, 4.6, 0.7, panel('Demostraciones Científicas', ['cada hora'], '#7b4fc4')),
    wallPanel(142.5, yG + 2.4, 3.2, 0.5, panel('Iron Lion · robótica', [], '#e2457e')),
    ...GALLERY_PANELS.map(([deg, title, l1, l2, col]) => wallPanel(deg, yG + 1.75, 3.6, 1.6, panel(title, [l1, l2], col))),
    ...LOW_PANELS.map(([deg, title, l1, l2, col]) => wallPanel(deg, yL + 1.9, 3.6, 1.6, panel(title, [l1, l2], col))),
    // the history hall
    { print: { w: 5, h: 2.1, draw: timelineA }, at: H(-HALL.x + 0.1, 4.3, -64.5), yaw: FACE.hx },
    { print: { w: 5, h: 2.1, draw: timelineB }, at: H(-HALL.x + 0.1, 4.3, -59.3), yaw: FACE.hx },
    { print: { w: 5.4, h: 2.4, draw: photos(2, 'La Maestranza') }, at: H(-HALL.x + 0.1, MEZZ.y + 2.6, -60), yaw: FACE.hx },
    { print: { w: 5.4, h: 2.4, draw: photos(0, 'Los altos hornos') }, at: H(-HALL.x + 0.1, MEZZ.y + 2.6, -52), yaw: FACE.hx },
    { print: { w: 5.4, h: 2.4, draw: photos(3, 'La colada') }, at: H(-HALL.x + 0.1, MEZZ.y + 2.6, -44), yaw: FACE.hx },
    { print: { w: 5.6, h: 2.4, draw: photos(0, 'Fundidora 1900–1986') }, at: H(-1.5, 1.75, -61.9), yaw: FACE.hz },
    { print: { w: 5.6, h: 2.4, draw: photos(2) }, at: H(-1.5, 1.75, -62.1), yaw: FACE.hmz },
    { print: { w: 3.6, h: 2.4, draw: photos(1, 'Los obreros') }, at: H(3.6, 1.75, -59), yaw: FACE.hx },
    { print: { w: 3.6, h: 2.4, draw: photos(3) }, at: H(3.4, 1.75, -59), yaw: FACE.hmx },
    { print: { w: 12, h: 2.4, draw: panel('Galería de Historia', ['Fundidora de Fierro y Acero de Monterrey, 1900–1986']) }, at: H(1.5, 10, HALL.n + 0.1), yaw: FACE.hz },
    { print: sign('Checador', 0.9, 0.3, '#231c19', false, '#f7e9d2'), at: H(-HALL.x + 0.85, 1.5, -27.5), yaw: FACE.hx, out: 0.04 },
    { print: { w: 5.4, h: 2.2, draw: panel('El Gigante Durmiente', ['Horno Alto No. 3: encendido en 1968,', 'apagado en 1986. Toca su crisol.']) }, at: H(-OCT + 0.1, 2.6, 0), yaw: FACE.hx },
    { print: { w: 5.4, h: 2.2, draw: panel('¿Cómo respira el gigante?', ['El aire caliente entra por las toberas', 'y el arrabio sale por la piquera.'], '#1f9e9a') }, at: H(OCT - 0.1, 2.6, 0), yaw: FACE.hmx },
    { print: sign('Café · El Cuarto de Control', 3.2, 0.45, '#231c19', false, '#f2c230'), at: H(-8.75 + 2.8 + 0.06, COLADA_Y + 2.7, -18.4 - 2.5), yaw: FACE.hx, out: 0.04 },
    { print: sign('¡Peligro! Acero fundido', 2.0, 0.4, '#f2c230'), at: H(DECK.east, COLADA_Y + 0.82, DECK.pour - 2.2), yaw: FACE.hmx, out: 0.04 },
    // El Lingote
    { print: { w: 4.4, h: 1.2, draw: lingoteSign }, at: [0, 3.2, 19.5], yaw: 0 },
    { print: { w: 0.55, h: 0.75, draw: panel('Menú', ['cabrito', 'arrachera', 'aguachile'], '#b5652e') }, at: [2.6, 1.7, 28.82], yaw: Math.PI, out: 0.04 },
    { print: { w: 3.2, h: 0.9, draw: lingoteSign }, at: R(SALON.glass - 0.28, FLOOR.lingote + 3.6, 14.05), yaw: RFACE.ma, out: 0.04 },
  ]
  const screens: Placed[] = [
    { print: { w: 5.2, h: 2.6, draw: showScreen }, at: H(0, COLADA_Y + 2.5, -7.62), yaw: FACE.hmz },
    { print: { w: 6, h: 3.4, draw: photos(1, 'Fundidora en película · 1903–1986') }, at: H(HALL.x - 0.1, 4.6, -41.5), yaw: FACE.hmx },
    screenAt('trivia', 'Trivia', ['¿Cuánto pesa', 'una viga?'], '#d9479b'),
    screenAt('estacion-bajo-1', 'El coque', ['carbón horneado', 'sin aire'], '#f08a24'),
    screenAt('estacion-bajo-2', 'El arrabio', ['hierro líquido', 'a 1 500 °C'], '#e2457e'),
    screenAt('estacion-bajo-3', 'Aleaciones', ['cromo, níquel,', 'manganeso'], '#27b0b3'),
    screenAt('estacion-bajo-4', 'Temperatura', ['¿de qué color', 'brilla el acero?'], '#9a5ccf'),
    screenAt('estacion-bajo-5', 'Magnetismo', ['el acero se', 'imanta'], '#3b7fd0'),
    screenAt('estacion-1', 'Energía', ['¿cuánta luz', 'hace un horno?'], '#f2c230'),
    screenAt('estacion-2', 'Densidad', ['¿flota un', 'barco de acero?'], '#27b0b3'),
    screenAt('estacion-3', 'Corrosión', ['por qué se', 'oxida el hierro'], '#f08a24'),
    screenAt('estacion-4', 'Soldadura', ['unir acero', 'con fuego'], '#e2457e'),
    screenAt('estacion-5', 'Reciclaje', ['el acero vuelve', 'a nacer'], '#6cbf4a'),
    { print: { w: 2.2, h: 0.6, draw: panel('Planeta Tierra', ['NASA · NOAA en vivo'], '#3b7fd0') }, at: [GALLERY.c[0], FLOOR.low + 0.5, GALLERY.c[1] + 1.88], yaw: 0, out: 0.04 },
  ]
  const high: Placed[] = [
    { print: { w: 14, h: 2.6, draw: panel('Casa de Vaciados', ['Show del Horno · El Gigante Durmiente']) }, at: H(0, 14.8, HALL.s - 0.12), yaw: FACE.hmz },
  ]
  return { boards, screens, high }
}

/** the gallery's wall panels at level 0: [angle (deg), title, two lines, colour] */
const GALLERY_PANELS: [number, string, string, string, string][] = [
  [37.5, '¿Qué es el acero?', 'Hierro con un poquito de carbono:', 'menos del 2 %.', '#f08a24'],
  [97.5, 'Del mineral al acero', 'Mineral de hierro, coque y caliza', 'entran por arriba del horno.', '#27b0b3'],
  [127.5, 'Minas de Nuevo León', 'Carbón de Coahuila, hierro de', 'Cerro de Mercado y La Perla.', '#6cbf4a'],
  [157.5, 'El acero en tu casa', 'Cucharas, varillas, clavos,', 'bicicletas y el refrigerador.', '#e2457e'],
  [202.5, 'Fuerte y flexible', 'Una viga se dobla antes', 'de romperse.', '#9a5ccf'],
  [232.5, 'Robots de acero', 'Programa uno y mira', 'cómo levanta la carga.', '#f2c230'],
  [292.5, 'Engranes y poleas', 'Una rueda pequeña gira', 'más rápido que la grande.', '#3b7fd0'],
  [322.5, 'Reciclar acero', 'El acero se funde y se usa', 'otra vez, sin fin.', '#27b0b3'],
]
/** level −1's: the steelmaking floor */
const LOW_PANELS: [number, string, string, string, string][] = [
  [7.5, 'El alto horno', 'Arriba entra la carga, abajo', 'sale el arrabio cada dos horas.', '#f08a24'],
  [82.5, 'Del arrabio al acero', 'El convertidor quema el carbono', 'que le sobra al hierro.', '#e2457e'],
  [142.5, 'Bajo la tierra', 'Los mineros bajaban 200 m', 'por el carbón del horno.', '#6cbf4a'],
  [187.5, 'La laminación', 'Los rodillos aplastan el acero', 'en placas, rieles y vigas.', '#27b0b3'],
  [322.5, 'El acero y los imanes', 'Una grúa magnética levanta', 'toneladas de chatarra.', '#3b7fd0'],
]

/** the coal mine's gallery mouth: dark rock, timbers, a lamp's glow in the dark */
const mineMouth: Placed['print']['draw'] = (g, W, H) => {
  g.fillStyle = '#3b2f29'
  g.fillRect(0, 0, W, H)
  const grd = g.createRadialGradient(W / 2, H * 0.7, H * 0.05, W / 2, H * 0.6, W * 0.45)
  grd.addColorStop(0, '#f2c26a')
  grd.addColorStop(0.3, '#5a3a24')
  grd.addColorStop(1, '#120c09')
  g.fillStyle = grd
  g.beginPath()
  g.moveTo(W * 0.12, H)
  g.lineTo(W * 0.12, H * 0.32)
  g.quadraticCurveTo(W * 0.5, H * 0.02, W * 0.88, H * 0.32)
  g.lineTo(W * 0.88, H)
  g.fill()
  g.fillStyle = '#f7e9d2'
  g.font = `800 ${Math.round(H * 0.1)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.textBaseline = 'top'
  g.fillText('MINA', W * 0.42, H * 0.05)
}

/** El Lingote's sign: a gold ingot over the name */
const lingoteSign: Placed['print']['draw'] = (g, W, H) => {
  g.fillStyle = '#2b2a2e'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#e0a92e'
  g.beginPath()
  g.moveTo(W * 0.06, H * 0.78)
  g.lineTo(W * 0.1, H * 0.3)
  g.lineTo(W * 0.24, H * 0.3)
  g.lineTo(W * 0.28, H * 0.78)
  g.fill()
  g.fillStyle = '#f7e9d2'
  g.font = `800 ${Math.round(H * 0.46)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.textBaseline = 'middle'
  let fs = H * 0.46
  while (g.measureText('El Lingote').width > W * 0.62 && fs > 6) g.font = `800 ${Math.round((fs *= 0.94))}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.fillText('El Lingote', W * 0.34, H * 0.55)
}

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
  room(W * 0.04, H * 0.66, W * 0.38, H * 0.26, '#f08a24', 'Acceso')
  room(W * 0.04, H * 0.22, W * 0.36, H * 0.4, '#27b0b3', 'Galería del Acero', true)
  room(W * 0.48, H * 0.16, W * 0.18, H * 0.5, '#a3a7ad', 'Historia')
  room(W * 0.5, H * 0.68, W * 0.22, H * 0.24, '#c2421c', 'Show del Horno')
  room(W * 0.76, H * 0.6, W * 0.2, H * 0.3, '#e0a92e', 'El Lingote')
  g.fillStyle = '#e2457e'
  g.beginPath()
  g.arc(W * 0.3, H * 0.86, H * 0.035, 0, Math.PI * 2)
  g.fill()
}

const timelineA = timeline([['1900', 'Nace la Fundidora de Fierro y Acero de Monterrey'], ['1903', 'Primera colada del Horno Alto No. 1']])
const timelineB = timeline([['1968', 'Se enciende el Horno Alto No. 3'], ['1986', 'Cierra la Fundidora'], ['2007', 'Abre el Museo del Acero horno³']])

/** the boards the prints hang on (a dark backing 5 cm deep), into the paper */
export function backs(p: Sheet, items: Placed[]) {
  for (const it of items) {
    if (it.out !== undefined && it.out < BACKED) continue
    const { w, h } = it.print
    const n: V3 = [Math.sin(it.yaw), 0, Math.cos(it.yaw)]
    const side: V3 = [Math.cos(it.yaw), 0, -Math.sin(it.yaw)]
    const mid: V3 = [it.at[0] + n[0] * 0.025, it.at[1], it.at[2] + n[2] * 0.025]
    p.use(PAINT.black).bar([mid[0] - side[0] * (w / 2 + 0.08), mid[1], mid[2] - side[2] * (w / 2 + 0.08)], [mid[0] + side[0] * (w / 2 + 0.08), mid[1], mid[2] + side[2] * (w / 2 + 0.08)], 0.05, h + 0.16, n)
  }
}
