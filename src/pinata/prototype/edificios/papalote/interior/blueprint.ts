// PROTOTYPE — Papalote's interior, its blueprint (docs/reference/places/fundidora/papalote-interior.md): the museum as it
// really is, mostly underground (the user, 2026-10-10: "it's mostly underground and it's bigger"), in the kit's kinds,
// in the building's frame (../info.ts). Plan points are in the IMAX nave's `uv` frame (u along the naves east-south-east,
// v across them south-south-west, from the IMAX nave's centroid), the frame the exterior's blueprint writes its plan in.
//
//   ground (0)    the logo nave: the vestíbulo by its arched east door (the taquilla, the guide, the shop), the grand
//                 stair down; the IMAX nave: the Megapantalla's lobby (the dulcería, the stair down to the theatre) and
//                 the temporary exhibition (Dinosaurios entre nosotros); the green roof over the museum, flush with the
//                 park (the 2011 sections, w05), its two skylights (the heart over the atrium, the leaf over PEQUEÑOS)
//   Nivel 1 (−5)  under the logo nave and the green roof: COMUNICO, EXPRESO, SOY, a biodiversity tree, PEQUEÑOS in the
//                 west wing under the leaf skylight; the atrium's balcony; the head of the ramp
//   Nivel 2 (−10) COMPRENDO (the giant gears, the wind turbine, the robot cars, the microscopes), PERTENEZCO (the water
//                 table, the aquarium, the hydroponic racks, Mi Súper); the atrium's balcony, the ramp's foot, the stair
//                 and the slide down into the atrium
//   Nivel 3 (−15) the atrium under the heart skylight, 15 m tall: the wood-decked dinosaur court with Einstein the
//                 apatosaurus and the fossil sandpits, the Monstruo de Aramberri swimming overhead; the cafetería, the
//                 giant bubble, the climbing sculpture, the Lotería wall
//   the IMAX      the Megapantalla sunk under its nave: 15 raked rows of 24 (360 seats) from the cross-aisle at −3.3
//                 down to the screen at −10.5, reached by a stair down from the lobby
//
// The kit's check knows only buildings standing on the ground: its site rule reports every part below y 0. The museum is
// dug into a declared cut (the ground's holes, ./index.ts `ground`), so this building's check drops that one report for
// parts inside the cut (`checkBlueprint` below), and its own rule `cut` proves every part below ground is inside it.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { distanceTo, polyDist } from '../../kit/geometry'
import { joinRails, openRails } from '../../kit/passes'
import type { Beam, Box, Deck, Part, Pipe, Stair, V2, V3, Vessel, Wall } from '../../kit/parts'
import { PARTS as EXTERIOR } from '../blueprint'
import { yawX } from '../info'
import { FLOOR, NAVE, type NaveKey, P, P2, WALL, YAW } from './frame'

export const GROUPS = {
  M1: 'the logo nave at ground: its inner walls, the east door, the vestíbulo, the grand stair down',
  U1: "the museum's shell underground: the retaining walls, the green roof's slab, the skylights' glass, the columns",
  U2: 'Nivel 1 (−5): its floor and its exhibits',
  U3: 'Nivel 2 (−10): its floor, the ramp, its exhibits',
  U4: 'Nivel 3 (−15): the atrium floor, the stair and the slide down, its exhibits',
  I1: "the IMAX nave at ground: its inner walls, the east door, the lobby, the dinosaurs' exhibition, the stair down",
  I2: 'the Megapantalla underground: its pit, the cross-aisle, the raked rows and seats, the aisle stairs',
  X: "the exterior's plaza paving (less the stairs' wells), the vents' wall and a flat bank triangle, kept in the park where the rooms drop the exterior's",
} as const
type G = keyof typeof GROUPS

// ── levels (floor tops, m) ──────────────────────────────────────────────────────────────────────────────────────────

export const L1 = -5
export const L2 = -10
export const L3 = -15
/** a level's slab: its floor 0.4 thick; the green roof's slab 0.6 (its underside −0.6, Nivel 1's ceiling) */
export const SLAB = 0.4
export const ROOF_T = 0.6
/** the green roof's top and its skylights' flat glass: just under the exterior's flush lawn (../blueprint.ts ROOF 0.3)
 *  and its rims, so in the park the exterior covers them while the gardener is outside, and they take over (the
 *  exterior cut away) while it's in the museum */
export const ROOF_TOP = 0.2
export const GLASS_TOP = 0.25
/** the naves' floors, over the museum and the theatre: 0.77 thick (their undersides −0.6) */


/** a uv point (the IMAX nave's frame) at height y, and a uv plan point */
export const U = (u: number, y: number, v: number): V3 => P('imax', u, y, v)
export const U2 = (u: number, v: number): V2 => P2('imax', u, v)
const UV = (pts: [number, number][]) => pts.map(([u, v]) => U2(u, v))

/** the museum nave's centre in the uv frame (the museum nave's own a, s are uv less this) */
export const [MA, MS] = (() => {
  const [ax, az] = [P2('imax', 1, 0)[0] - NAVE.imax.c[0], P2('imax', 1, 0)[1] - NAVE.imax.c[1]]
  const dx = NAVE.museo.c[0] - NAVE.imax.c[0]
  const dz = NAVE.museo.c[1] - NAVE.imax.c[1]
  return [dx * ax + dz * az, -dx * az + dz * ax]
})()

// ── the museum's plan (uv) ─────────────────────────────────────────────────────────────────────────────────────────

/** the museum nave's inside (u 4.6…38.1, v 25.4…37.9): Nivel 1's north wing lies under it */
const NV = { u0: MA - 16.75, u1: MA + 16.75, v0: MS - 6.25, v1: MS + 6.25 }
/** Nivel 1's walls: the north wing under the nave, the main body under the green roof, the west wing under the leaf */
export const OUT1: [number, number][] = [
  [NV.u0, NV.v0], [NV.u1, NV.v0], [NV.u1, NV.v1], [36, NV.v1], [36, 60], [30, 70], [22, 79], [2, 79], [-6, 66], [-6, 54], [-20, 54], [-24, 48], [-24, NV.v1], [NV.u0, NV.v1],
]
/** Nivel 2's and 3's walls: the same less the west wing */
export const OUT2: [number, number][] = [
  [NV.u0, NV.v0], [NV.u1, NV.v0], [NV.u1, NV.v1], [36, NV.v1], [36, 60], [30, 70], [22, 79], [2, 79], [-6, 66], [-6, NV.v1], [NV.u0, NV.v1],
]
/** an organic ring (a squashed circle, its radius wobbling) about c */
const blob = (c: [number, number], ru: number, rv: number, n: number, wob: number, turn = 0): [number, number][] =>
  Array.from({ length: n }, (_, k) => {
    const t = (k / n) * Math.PI * 2
    const w = 1 + wob * Math.sin(3 * t + 0.7)
    const x = Math.cos(t) * ru * w
    const y = Math.sin(t) * rv * w
    return [c[0] + x * Math.cos(turn) - y * Math.sin(turn), c[1] + x * Math.sin(turn) + y * Math.cos(turn)]
  })
/** the atrium's void through Niveles 1 and 2 (the white curving balconies, u15) */
export const VOID = blob([17, 60], 11, 8, 18, 0.05)
/** the heart skylight's opening in the green roof over the atrium (its glass, w02), and the leaf's over PEQUEÑOS (w03) */
export const HEART = blob([16.5, 60], 14, 10.5, 20, 0.06)
export const LEAF = blob([-15, 46], 7.5, 3.6, 12, 0, -0.6)
/** the ramp's slot through Nivel 1's floor (u 32.5…36, v 40…52), the ramp from Nivel 1 down to Nivel 2 */
export const RAMP = { u0: 32.5, u1: 35.5, v0: 40, v1: 59, slot: 52, slotU: 32.1 }
/** the grand stair from the vestíbulo down to Nivel 1, along the nave's south side, and its well in the nave's floor */
export const GRAND = { u0: 15.0, u1: 24.6, v: 35.9, w: 2.4 }
const WELL_M: [number, number][] = [[GRAND.u0 - 0.4, GRAND.v - GRAND.w / 2 - 0.25], [GRAND.u1 + 0.2, GRAND.v - GRAND.w / 2 - 0.25], [GRAND.u1 + 0.2, GRAND.v + GRAND.w / 2 + 0.15], [GRAND.u0 - 0.4, GRAND.v + GRAND.w / 2 + 0.15]]

/** a polygon's signed area (positive counter-clockwise in u, v) */
const area = (p: [number, number][]) => p.reduce((s, [x, z], i) => { const [x1, z1] = p[(i + 1) % p.length]!; return s + x * z1 - x1 * z }, 0) / 2

/** a floor with holes, as one outline: each hole spliced in by a slit 2 cm wide from the outer ring's nearest corner
 *  (a keyhole: the kit's decks have no holes); the holes' edges railed, the slits and the outer edges as `outer` says */
export function keyhole(outer: [number, number][], holes: [number, number][][], railHoles: boolean, outerRails: boolean | boolean[] = false) {
  let pts = outer.map((p, i) => ({ p, r: Array.isArray(outerRails) ? outerRails[i]! : outerRails }))
  const ccw = area(outer) > 0
  for (const h0 of holes) {
    const h = area(h0) > 0 === ccw ? [...h0].reverse() : h0
    let best = { i: 0, j: 0, d: Infinity }
    pts.forEach(({ p }, i) => h.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { i, j, d } }))
    const { i, j } = best
    const a = pts[i]!.p
    const b = h[j]!
    const d: [number, number] = [b[0] - a[0], b[1] - a[1]]
    const l = Math.hypot(d[0], d[1]) || 1
    const off: [number, number] = [(-d[1] / l) * 0.02, (d[0] / l) * 0.02]
    const ring = [...h.slice(j), ...h.slice(0, j)]
    const spliced = [
      { p: a, r: false },
      ...ring.map((p) => ({ p, r: railHoles })),
      { p: [b[0] + off[0], b[1] + off[1]] as [number, number], r: false },
      { p: [a[0] + off[0], a[1] + off[1]] as [number, number], r: pts[i]!.r },
    ]
    pts = [...pts.slice(0, i), ...spliced, ...pts.slice(i + 1)]
  }
  return { outline: pts.map(({ p }) => U2(p[0], p[1])), rails: pts.map(({ r }) => r) }
}

const box = (id: string, group: G, u: number, y: number, v: number, size: V3, role: Part['role'] = 'concrete'): Box => ({ kind: 'box', id, group, role, at: U(u, y, v), size, yaw: YAW })
const deck = (id: string, group: G, outline: V2[], y: number, thick: number, rails: Deck['rails'] = false, role: Part['role'] = 'concrete'): Deck => ({ kind: 'deck', id, group, role, y, thick, rails, outline, railRole: 'white' })
const rect = (u0: number, u1: number, v0: number, v1: number) => UV([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
/** a flight (its handrails its own pipes, ./handrails: the kit's railings join a flight only where it leaves a deck at an
 *  edge, and these leave their floors mid-room) */
const stair = (id: string, group: G, from: V3, to: V3, width: number): Stair => ({ kind: 'stair', id, group, role: 'steel', from, to, width, rails: false })
/** a flight's handrail on one side (k −1 or 1): a pipe from a post on the floor at its foot, 1 m over the treads, to a post
 *  on the floor at its head (0.11 m: thicker than the walk's chains, so it collides where it is, not as a fence) */
function handrail(st: Stair, k: -1 | 1, inset = 0.1): Pipe {
  const d: V2 = [st.to[0] - st.from[0], st.to[2] - st.from[2]]
  const l = Math.hypot(...d)
  const side: V2 = [(-d[1] / l) * k * (st.width / 2 + inset), (d[0] / l) * k * (st.width / 2 + inset)]
  const at = (q: V3, y: number): V3 => [q[0] + side[0], y, q[2] + side[1]]
  return { kind: 'pipe', id: `${st.id}-baranda-${k < 0 ? 'a' : 'b'}`, group: st.group, role: 'white', r: 0.11, points: [at(st.from, st.from[1]), at(st.from, st.from[1] + 1.0), at(st.to, st.to[1] + 1.0), at(st.to, st.to[1])] }
}
const column = (id: string, group: G, u: number, v: number, y0: number, y1: number): Beam => ({ kind: 'beam', id, group, role: 'white', from: U(u, y0, v), to: U(u, y1, v), width: 0.6, depth: 0.6 })

/** the retaining walls round a level's outline (inside it, 0.4 thick, from under its floor to under the slab above) */
function walls(id: string, group: G, outline: [number, number][], y0: number, y1: number, skip: (a: [number, number], b: [number, number]) => boolean = () => false): Box[] {
  const out: Box[] = []
  const t = 0.4
  const poly = outline.map(([u, v]) => U2(u, v))
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!
    if (skip(a, b)) return
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const pa = U2(a[0], a[1])
    const pb = U2(b[0], b[1])
    const dir: V2 = [(pb[0] - pa[0]) / len, (pb[1] - pa[1]) / len]
    let n: V2 = [-dir[1], dir[0]]
    const mid: V2 = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]
    if (polyDist(poly, mid[0] + n[0] * 0.1, mid[1] + n[1] * 0.1) > 0) n = [-n[0], -n[1]]
    out.push({ kind: 'box', id: `${id}-${i + 1}`, group, role: 'white', at: [mid[0] + (n[0] * t) / 2, y0, mid[1] + (n[1] * t) / 2], size: [len + t, y1 - y0, t], yaw: yawX(dir) })
  })
  return out
}

// ── the logo nave at ground (the vestíbulo) ──────────────────────────────────────────────────────────────────────

export const M_DOOR = { w: 2.6, h: 3.5 }
const M_WALL_H = 6.6

/** a nave's shell at ground: the long walls, the west gable, the east gable round its door (two pieces and a lintel) */
function shell(n: NaveKey, group: G, door: { w: number; h: number }, height: number): Part[] {
  const { inL, inW } = NAVE[n]
  const ws = inW + WALL / 2
  const wl = inL + WALL / 2
  const k = n === 'museo' ? 'm' : 'i'
  const wall = (id: string, a0: number, s0: number, a1: number, s1: number): Wall => ({ kind: 'wall', id, group, role: 'rust', from: P2(n, a0, s0), to: P2(n, a1, s1), height, thick: WALL, rail: 0 })
  return [
    wall(`${k}-wall-n`, -wl - WALL / 2, -ws, wl + WALL / 2, -ws),
    wall(`${k}-wall-s`, -wl - WALL / 2, ws, wl + WALL / 2, ws),
    wall(`${k}-wall-w`, -wl, -inW - 0.05, -wl, inW + 0.05),
    wall(`${k}-wall-e-n`, wl, -inW - 0.05, wl, -door.w / 2),
    wall(`${k}-wall-e-s`, wl, door.w / 2, wl, inW + 0.05),
    { kind: 'box', id: `${k}-lintel-e`, group, role: 'rust', at: P(n, wl, door.h, 0), size: [WALL, height - door.h, door.w + 0.1], yaw: YAW },
  ]
}

function vestibulo(): Part[] {
  const out = shell('museo', 'M1', M_DOOR, M_WALL_H)
  // the floor: the nave's inside and its tongue out through the door, the grand stair's well cut out of it (railed)
  const { u0, u1, v0, v1 } = NV
  const dw = M_DOOR.w / 2
  const f = keyhole([[u0, v0], [u1, v0], [u1, MS - dw], [u1 + 0.55, MS - dw], [u1 + 0.55, MS + dw], [u1, MS + dw], [u1, v1], [u0, v1]], [WELL_M], true)
  out.push(deck('m-floor', 'M1', f.outline, FLOOR, FLOOR, f.rails))
  // under it, over Nivel 1's north wing, the slab (its underside −0.6, as the green roof's), the same well cut out
  const slab = keyhole([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [WELL_M], false)
  out.push(deck('m-losa', 'M1', slab.outline, 0, ROOF_T, false))
  // the grand stair: from the vestíbulo west down to Nivel 1 (5.2 m in one flight, 30°), its handrail on the open side
  const g = stair('m-escalera', 'M1', U(GRAND.u0, L1, GRAND.v), U(GRAND.u1 + 0.3, FLOOR, GRAND.v), GRAND.w)
  out.push(g, handrail(g, -1))
  // the taquilla, the bench, the shop's shelves and its till
  out.push(box('m-taquilla', 'M1', MA + 14.2, FLOOR, MS + 4.75, [3.0, 1.1, 0.7]))
  out.push(box('m-banca', 'M1', MA + 14.2, FLOOR, MS - 5.6, [2.4, 0.45, 0.6]))
  out.push(box('m-tienda', 'M1', MA + 4.0, FLOOR, MS - 5.85, [6.0, 1.8, 0.7]))
  out.push(box('m-tienda-caja', 'M1', MA + 6.0, FLOOR, MS - 3.4, [2.0, 1.0, 0.7]))
  // the lift's glass shaft by the stair's head (a block standing on the floor)
  out.push(box('m-elevador', 'M1', MA - 9.5, FLOOR, MS + 4.6, [2.0, 3.2, 2.0], 'glass'))
  return out
}

// ── the museum underground ──────────────────────────────────────────────────────────────────────────────────────

function museo(): Part[] {
  const out: Part[] = []
  // the retaining walls, level by level (Nivel 1's round its west wing; 2 and 3 without it)
  out.push(...walls('u-muro-1', 'U1', OUT1, L1 - SLAB, -ROOF_T))
  out.push(...walls('u-muro-2', 'U1', OUT2, L2 - SLAB, L1 - SLAB))
  out.push(...walls('u-muro-3', 'U1', OUT2, L3 - SLAB, L2 - SLAB))
  // the green roof's slab over everything but the nave (the logo nave's floor covers the north wing), the skylights cut
  // out of it; their glass on its rim, railed, over the openings
  const roofOut: [number, number][] = [[-24, NV.v1], [36, NV.v1], [36, 60], [30, 70], [22, 79], [2, 79], [-6, 66], [-6, 54], [-20, 54], [-24, 48]]
  const roof = keyhole(roofOut, [HEART, LEAF], false)
  out.push(deck('u-techo', 'U1', roof.outline, ROOF_TOP, ROOF_TOP + ROOF_T, false, 'green'))
  out.push(deck('u-tragaluz', 'U1', UV(HEART), GLASS_TOP, GLASS_TOP + ROOF_T, false, 'glass'))
  out.push(deck('u-hoja', 'U1', UV(LEAF), GLASS_TOP, GLASS_TOP + ROOF_T, false, 'glass'))

  // Nivel 1: the floor round the atrium's void (its balcony railed) and the ramp's slot (railed but where the ramp leaves)
  const n1 = keyhole(
    [[NV.u0, NV.v0], [NV.u1, NV.v0], [NV.u1, NV.v1], [36, NV.v1], [36, RAMP.v0], [RAMP.slotU, RAMP.v0], [RAMP.slotU, RAMP.slot], [36, RAMP.slot], [36, 60], [30, 70], [22, 79], [2, 79], [-6, 66], [-6, 54], [-20, 54], [-24, 48], [-24, NV.v1], [NV.u0, NV.v1]],
    [VOID],
    true,
    [false, false, false, false, true, true, true, false, false, false, false, false, false, false, false, false, false, false],
  )
  out.push(deck('u-n1', 'U2', n1.outline, L1, SLAB, n1.rails, 'white'))
  const n2 = keyhole(OUT2, [VOID], true)
  out.push(deck('u-n2', 'U3', n2.outline, L2, SLAB, n2.rails, 'white'))
  out.push(deck('u-n3', 'U4', UV(OUT2), L3, SLAB, false, 'white'))
  // the columns: white, round in the drawing, on a loose grid clear of the void, the ramp and the stairs
  const cols: [number, number][] = [[10.5, 31], [28, 31], [8, 44], [20, 46], [29, 45], [0, 46], [0, 60], [1, 72], [6.5, 75], [22, 73.5], [30.5, 58]]
  cols.forEach(([u, v], i) => {
    out.push(column(`u-col1-${i + 1}`, 'U1', u, v, L1, -ROOF_T))
    out.push(column(`u-col2-${i + 1}`, 'U1', u, v, L2, L1 - SLAB))
    out.push(column(`u-col3-${i + 1}`, 'U1', u, v, L3, L2 - SLAB))
  })
  // the ramp: Nivel 1 down to Nivel 2 along the east wall (20 m at 14°; the real museum's two floors joined by a ramp);
  // under it on Nivel 2, a kerb where it comes too low to walk under
  const rc = (RAMP.u0 + RAMP.u1) / 2
  const ramp = stair('u-rampa', 'U3', U(rc, L2, RAMP.v1), U(rc, L1, RAMP.v0), RAMP.u1 - RAMP.u0)
  out.push(ramp, handrail(ramp, -1, -0.04))
  out.push(box('u-rampa-bordo-1', 'U3', rc + 0.05, L2, 52.0, [RAMP.u1 - RAMP.u0 + 0.1, 0.4, 0.15]))
  out.push(box('u-rampa-bordo-2', 'U3', RAMP.u0 - 0.35, L2, 55.5, [0.15, 0.4, 7.0]))
  // the grand stair's underside on Nivel 1: a kerb where it comes too low
  out.push(box('u-escalera-bordo', 'U2', 17.6, L1, GRAND.v - GRAND.w / 2 - 0.12, [3.6, 0.35, 0.12]))
  // the stair and the slide from Nivel 2's balcony down into the atrium
  const atrio = stair('u-escalera-atrio', 'U4', U(12, L3, 61), U(12, L2, VOID_EDGE(12, -1) - 0.3), 2.5)
  out.push(atrio, handrail(atrio, -1), handrail(atrio, 1))
  out.push(stair('u-tobogan', 'U4', U(9, L3, 59), U(9, L2, VOID_EDGE(9, 1) + 0.3), 1.0))

  // ── Nivel 1 ──
  // COMUNICO: the news desk, the radio desk, the telepresence bench
  out.push(box('n1-noticias', 'U2', 8.5, L1, 27.2, [2.4, 0.8, 0.8]))
  out.push(box('n1-radio', 'U2', 12.6, L1, 26.4, [1.8, 0.8, 0.9]))
  out.push(box('n1-telepresencia', 'U2', 6.4, L1, 31.6, [0.6, 0.45, 2.6]))
  // EXPRESO: two art tables
  out.push(box('n1-arte-1', 'U2', 29.0, L1, 29.0, [2.6, 0.75, 1.0]))
  out.push(box('n1-arte-2', 'U2', 34.0, L1, 29.0, [2.6, 0.75, 1.0]))
  // SOY: the giant heart on its plinth
  out.push(box('n1-corazon', 'U2', 0.0, L1, 44.0, [1.6, 0.6, 1.4]))
  // the biodiversity tree (its trunk)
  out.push({ kind: 'vessel', id: 'n1-arbol', group: 'U2', role: 'green', at: U(12, L1, 75), profile: [[0.7, 0], [0.45, 0.6], [0.4, 3.2], [0, 3.2]], sides: 10 } satisfies Vessel)
  // PERTENEZCO's corner north of the atrium: the recycling station, the sustainable city's model on its table
  out.push(box('n1-reciclaje', 'U2', 14.0, L1, 39.0, [5.0, 1.0, 0.8]))
  out.push(box('n1-ciudad', 'U2', 20.5, L1, 45.0, [6.0, 0.8, 3.5]))
  // PEQUEÑOS in the west wing, under the leaf: the carousel (turntable, pole), the ball pit
  out.push({ kind: 'vessel', id: 'n1-carrusel', group: 'U2', role: 'accent', at: U(-15, L1, 46), profile: [[2.3, 0], [2.3, 0.3], [0, 0.3]], sides: 24 } satisfies Vessel)
  out.push({ kind: 'vessel', id: 'n1-carrusel-poste', group: 'U2', role: 'white', at: U(-15, L1 + 0.3, 46), profile: [[0.25, 0], [0.25, 2.6], [0, 2.6]], sides: 10 } satisfies Vessel)
  out.push(box('n1-pelotas', 'U2', -15.0, L1, 52.3, [4.0, 0.55, 2.0]))

  // ── Nivel 2 ──
  // COMPRENDO: the giant gears' board on the north wall, the turbine's mast, the robot cars' table, the microscopes
  out.push(box('n2-engranes', 'U3', 12.0, L2, 26.3, [5.6, 4.2, 1.0]))
  out.push({ kind: 'vessel', id: 'n2-turbina', group: 'U3', role: 'white', at: U(20, L2, 26.6), profile: [[0.4, 0], [0.4, 0.15], [0.13, 0.15], [0.09, 3.0], [0, 3.0]], sides: 12 } satisfies Vessel)
  out.push(box('n2-pista', 'U3', 15.0, L2, 38.0, [6.0, 0.7, 4.0]))
  out.push(box('n2-ciencia', 'U3', 27.5, L2, 30.0, [2.6, 0.9, 1.1]))
  // PERTENEZCO: the water table, the aquarium, the hydroponic racks, Mi Súper
  out.push(box('n2-agua', 'U3', 0.5, L2, 43.0, [3.0, 0.82, 1.6]))
  out.push(box('n2-acuario', 'U3', -4.6, L2, 57.0, [1.4, 2.4, 6.0], 'glass'))
  out.push(box('n2-hidroponia', 'U3', -1.0, L2, 69.0, [0.8, 1.8, 4.0]))
  out.push(box('n2-super-estante', 'U3', 13.0, L2, 77.6, [6.0, 1.6, 0.7]))
  out.push(box('n2-super-gondola', 'U3', 13.0, L2, 74.3, [3.4, 1.3, 0.7]))
  out.push(box('n2-super-caja', 'U3', 19.6, L2, 73.0, [1.0, 0.9, 1.6]))

  // ── Nivel 3 ──
  // the dinosaur court: a wood deck in the atrium, Einstein's plinth on it, two fossil sandpits
  out.push(deck('n3-terraza', 'U4', UV(blob([20.5, 60], 6.2, 5.0, 16, 0.04)), L3 + 0.15, 0.15, false, 'rust'))
  out.push(box('n3-einstein', 'U4', 20.5, L3 + 0.15, 60, [6.5, 0.35, 1.4]))
  out.push({ kind: 'vessel', id: 'n3-arenero-1', group: 'U4', role: 'concrete', at: U(17.0, L3 + 0.15, 56.6), profile: [[1.2, 0], [1.2, 0.3], [0, 0.3]], sides: 18 } satisfies Vessel)
  out.push({ kind: 'vessel', id: 'n3-arenero-2', group: 'U4', role: 'concrete', at: U(24.2, L3 + 0.15, 63.6), profile: [[1.2, 0], [1.2, 0.3], [0, 0.3]], sides: 18 } satisfies Vessel)
  // the cafetería, the giant-bubble tub and its frame, the climbing sculpture's base, the Lotería wall's bench
  out.push(box('n3-cafe', 'U4', 30.0, L3, 27.8, [4.4, 1.05, 0.8]))
  out.push({ kind: 'vessel', id: 'n3-burbujas', group: 'U4', role: 'white', at: U(14, L3, 36), profile: [[1.35, 0], [1.35, 0.4], [0, 0.4]], sides: 24 } satisfies Vessel)
  out.push({ kind: 'pipe', id: 'n3-burbujas-marco', group: 'U4', role: 'accent', r: 0.11, points: [U(12.45, L3, 36), U(12.45, L3 + 3.7, 36), U(15.55, L3 + 3.7, 36), U(15.55, L3, 36)] } satisfies Pipe)
  out.push(box('n3-escultura', 'U4', 6.0, L3, 30.0, [3.0, 0.5, 3.0]))
  out.push(box('n3-loteria', 'U4', -4.4, L3, 52.0, [0.6, 0.45, 5.0]))
  return out
}

/** where the void's edge crosses the line u (dir −1: its north edge, +1: its south edge), a few cm inside the floor */
function VOID_EDGE(u: number, dir: -1 | 1) {
  // walk from the void's middle out along v until outside the void's polygon
  const poly = VOID.map(([a, b]) => [a, b] as V2)
  let v = 60
  while (polyDist(poly, u, v) < 0) v += dir * 0.02
  return v + dir * 0.06
}

// ── the IMAX nave and its theatre ─────────────────────────────────────────────────────────────────────────────────

const I_DOOR = { w: 2.4, h: 3.3 }
const I_WALL_H = 7.95
/** the theatre's pit (u −21…8, v −9…9), the cross-aisle, the rows, the screen wall, the lobby's stairwell */
export const THEATRE = { u0: -21, u1: 8, v: 9, aisle: -3.3, front: 3.5, row: 1.15, rise: 0.45, rows: 15, floor: -10.5, seatHalf: 6.6, tier: 6.8 }
export const rowBand = (k: number) => {
  const a1 = THEATRE.front - k * THEATRE.row
  return { a0: a1 - THEATRE.row, a1, y: THEATRE.aisle - (k + 1) * THEATRE.rise }
}
export const WELL = { u0: 8, u1: 15.0, v: 1.7, top: 14.0 }
const PIT_BOTTOM = THEATRE.floor - SLAB

function imax(): Part[] {
  const out: Part[] = shell('imax', 'I1', I_DOOR, I_WALL_H)
  const { inL, inW } = NAVE.imax
  const T = THEATRE
  // the nave's floor over the theatre and the ground: the lobby's stairwell cut out of it (railed)
  const dw = I_DOOR.w / 2
  const f = keyhole([[-inL, -inW], [inL, -inW], [inL, -dw], [inL + 0.55, -dw], [inL + 0.55, dw], [inL, dw], [inL, inW], [-inL, inW]], [[[WELL.u0, -1.25], [WELL.top, -1.25], [WELL.top, 1.25], [WELL.u0, 1.25]]], true)
  out.push(deck('i-floor', 'I1', f.outline, FLOOR, FLOOR, f.rails))
  // under it, the theatre's ceiling slab (its underside −0.6) over the pit, and over the stairwell's head
  out.push(deck('i-losa', 'I1', rect(T.u0, WELL.u0, -inW, inW), 0, ROOF_T))
  out.push(deck('i-losa-cubo', 'I1', rect(WELL.top, WELL.u1, -WELL.v, WELL.v), 0, ROOF_T))
  // the green strips over the pit outside the nave's walls
  out.push(deck('i-techo-n', 'I1', rect(T.u0, T.u1, -T.v, -inW), 0, ROOF_T, false, 'green'))
  out.push(deck('i-techo-s', 'I1', rect(T.u0, T.u1, inW, T.v), 0, ROOF_T, false, 'green'))
  // the lobby: the dulcería and its back shelf, the usher's queue rails, benches
  out.push(box('i-dulceria', 'I1', 19.5, FLOOR, -4.6, [4.6, 1.05, 0.7]))
  out.push(box('i-dulceria-fondo', 'I1', 19.5, FLOOR, -5.95, [4.6, 2.0, 0.45]))
  out.push(box('i-banca-1', 'I1', 22.5, FLOOR, 5.5, [2.4, 0.45, 0.6]))
  for (const k of [-1, 1] as const)
    out.push({ kind: 'pipe', id: `i-fila-tubo-${k < 0 ? 'n' : 's'}`, group: 'I1', role: 'steel', r: 0.04, points: [U(14.4, FLOOR, k * 1.9), U(14.4, 1.0, k * 1.9), U(17.5, 1.0, k * 1.9), U(17.5, FLOOR, k * 1.9)] } satisfies Pipe)
  // Dinosaurios entre nosotros: the turntable (the tyrannosaur), the triceratops' and the bird-dinosaur's plinths
  out.push({ kind: 'vessel', id: 'i-dino-giro', group: 'I1', role: 'concrete', at: U(-15, FLOOR, 0), profile: [[2.6, 0], [2.6, 0.4], [0, 0.4]], sides: 28 } satisfies Vessel)
  out.push(box('i-dino-2', 'I1', -4.0, FLOOR, -3.0, [3.6, 0.4, 2.0]))
  out.push(box('i-dino-3', 'I1', 2.5, FLOOR, 3.2, [2.4, 0.4, 1.6]))
  // the stair down from the lobby to the theatre's cross-aisle (through the back wall's door)
  out.push(stair('i-escalera', 'I2', U(7.6, T.aisle, 0), U(14.2, FLOOR, 0), 2.2))
  // the pit's walls: the screen wall, the long walls, the back wall either side of the door (its lintel over it); the
  // stairwell's sides and end
  out.push(...walls('i-pozo', 'I2', [[T.u0, -T.v], [T.u1, -T.v], [T.u1, T.v], [T.u0, T.v]], PIT_BOTTOM, -ROOF_T, (a, b) => a[0] === T.u1 && b[0] === T.u1))
  out.push(box('i-pozo-e-n', 'I2', T.u1 - 0.2, PIT_BOTTOM, (-T.v - 1.3) / 2, [0.4, -ROOF_T - PIT_BOTTOM, T.v - 1.3]))
  out.push(box('i-pozo-e-s', 'I2', T.u1 - 0.2, PIT_BOTTOM, (T.v + 1.3) / 2, [0.4, -ROOF_T - PIT_BOTTOM, T.v - 1.3]))
  out.push(...walls('i-cubo', 'I2', [[T.u1, -WELL.v], [WELL.u1, -WELL.v], [WELL.u1, WELL.v], [T.u1, WELL.v]], T.aisle - 0.4, 0, (a, b) => a[0] === T.u1 && b[0] === T.u1))
  // the front floor, the cross-aisle at the back, the raked rows between, each with its seats; the aisle stairs
  out.push(deck('i-pozo-piso', 'I2', rect(T.u0, rowBand(T.rows - 1).a0, -T.v, T.v), T.floor, SLAB))
  out.push(deck('i-pasillo', 'I2', rect(T.front, T.u1, -T.v, T.v), T.aisle, T.aisle - PIT_BOTTOM))
  for (let k = 0; k < T.rows; k++) {
    const r = rowBand(k)
    out.push(deck(`i-fila-${k + 1}`, 'I2', rect(r.a0, r.a1, -T.tier, T.tier), r.y, r.y - PIT_BOTTOM))
    out.push(box(`i-butacas-${k + 1}`, 'I2', r.a1 - 0.3, r.y, 0, [0.5, 0.45, 2 * T.seatHalf], 'bluegrey'))
  }
  for (const k of [-1, 1] as const) out.push(stair(`i-pasillo-escalera-${k < 0 ? 'n' : 's'}`, 'I2', U(rowBand(T.rows - 1).a0 - 0.4, T.floor, k * 7.7), U(T.front + 0.4, T.aisle, k * 7.7), 1.7))
  return out
}

/** the exterior's parts the park's walker would lose with the interior in place (./index.ts `rooms`), kept as the
 *  interior's own:
 *  - the plaza's paving (its one collider has its middle in the logo nave, and its outline runs through both naves),
 *    walked at its 0.1 m but with the two stairs' wells cut out of it (the exterior's would lid them); not drawn (the
 *    exterior draws it)
 *  - the vents' wall standing on the green roof over the museum (drawn with the roof)
 *  - the one flat bank triangle by the east plaza whose middle falls in the main body (its lawn drawn by the exterior) */
function kept(): Part[] {
  const out: Part[] = EXTERIOR.filter((p) => p.id === 'vents' || p.id === 'bank-15b').map((p) => ({ ...p, id: `x-${p.id}`, group: 'X' }))
  const plaza = EXTERIOR.find((p): p is Deck => p.kind === 'deck' && p.id === 'plaza')!
  const c = NAVE.imax.c
  const [ax, az] = [P2('imax', 1, 0)[0] - c[0], P2('imax', 1, 0)[1] - c[1]]
  const toUV = ([x, z]: V2): [number, number] => [(x - c[0]) * ax + (z - c[1]) * az, -(x - c[0]) * az + (z - c[1]) * ax]
  const wells: [number, number][][] = [WELL_M, [[WELL.u0, -1.25], [WELL.top, -1.25], [WELL.top, 1.25], [WELL.u0, 1.25]]]
  // (only the wells the paving really runs over: it passes through the logo nave, round the IMAX nave)
  const ring = plaza.outline.map(toUV)
  const k = keyhole(ring, wells.filter((w) => w.every(([u, v]) => polyDist(ring, u, v) < 0)), false)
  out.push({ ...plaza, id: 'x-plaza', group: 'X', outline: k.outline, rails: false })
  return out
}

export const PARTS: Part[] = joinRails(openRails([...vestibulo(), ...museo(), ...imax(), ...kept()]))

// ── the ground's cut ────────────────────────────────────────────────────────────────────────────────────────────────

/** where the ground opens (the stage's lawn and walkable ground, and the park's, ./index.ts): the museum's whole plan,
 *  and the theatre's pit with the IMAX nave over it (both roofed over by the interior's own slabs and floors) */
const NI = { u: NAVE.imax.inL + 0.2, v: NAVE.imax.inW + 0.25 }
export const HOLES: V2[][] = [
  UV(OUT1),
  // (the theatre's pit and the whole IMAX nave's inside, its floor the interior's: the park's walk ground is a 2 m grid
  // that only opens where whole triangles fall in a hole, too coarse for the lobby's 3.4 m stairwell alone)
  UV([[-NI.u, -NI.v], [THEATRE.u0, -NI.v], [THEATRE.u0, -THEATRE.v], [THEATRE.u1, -THEATRE.v], [THEATRE.u1, -NI.v], [NI.u, -NI.v], [NI.u, NI.v], [THEATRE.u1, NI.v], [THEATRE.u1, THEATRE.v], [THEATRE.u0, THEATRE.v], [THEATRE.u0, NI.v], [-NI.u, NI.v]]),
]

/** every part below ground stands inside the cut (its bounds' corners in a hole, give or take a wall's thickness) */
export function cut(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    const pts: V2[] =
      p.kind === 'box' ? [[p.at[0], p.at[2]]] : p.kind === 'deck' ? p.outline : p.kind === 'stair' ? [[p.from[0], p.from[2]], [p.to[0], p.to[2]]] : p.kind === 'beam' ? [[p.from[0], p.from[2]]] : p.kind === 'vessel' || p.kind === 'pipe' ? [] : []
    const low = p.kind === 'box' ? p.at[1] : p.kind === 'deck' ? p.y - p.thick : p.kind === 'stair' ? Math.min(p.from[1], p.to[1]) : p.kind === 'beam' ? Math.min(p.from[1], p.to[1]) : p.kind === 'vessel' ? p.at[1] : 0
    if (low >= -0.05) continue
    const pp = p.kind === 'vessel' ? [[p.at[0], p.at[2]] as V2] : pts
    for (const q of pp) if (!HOLES.some((h) => polyDist(h, q[0], q[1]) < 0.45)) {
      out.push(`cut: ${p.id} goes below ground outside the cut at (${q[0].toFixed(1)}, ${q[1].toFixed(1)})`)
      break
    }
  }
  return out
}

/** below ground the kit's check counts every part as on the ground (its foot under 0.05 m), so its support, member-end
 *  and stair-end rules pass anything there: these are those rules for the dug levels. Every block and vessel below
 *  ground (but the retaining walls, standing on the slabs' undersides) stands on a deck's top; every column's foot on a
 *  deck's top and its head under a deck's underside; every flight's ends on decks at their levels */
export function below(parts: Part[]): string[] {
  const out: string[] = []
  const decks = parts.filter((d): d is Deck => d.kind === 'deck')
  const on = (x: number, y: number, z: number, under = false) =>
    decks.some((d) => Math.abs((under ? d.y - d.thick : d.y) - y) < 0.06 && polyDist(d.outline, x, z) < 0.3) ||
    (!under && parts.some((o) => (o.kind === 'vessel' || o.kind === 'box') && o.at[1] < y - 0.05 && distanceTo(o, [x, y - 0.03, z]) < 0.05))
  for (const p of parts) {
    if ((p.kind === 'box' || p.kind === 'vessel') && p.at[1] < -0.05 && !/^(u-muro|i-pozo|i-cubo)/.test(p.id) && !on(p.at[0], p.at[1], p.at[2])) out.push(`below: ${p.kind} ${p.id} (foot ${p.at[1].toFixed(2)}) stands on no deck`)
    if (p.kind === 'beam' && Math.min(p.from[1], p.to[1]) < -0.05) {
      const [lo, hi] = p.from[1] < p.to[1] ? [p.from, p.to] : [p.to, p.from]
      if (!on(lo[0], lo[1], lo[2])) out.push(`below: beam ${p.id}'s foot stands on no deck`)
      if (!on(hi[0], hi[1], hi[2], true)) out.push(`below: beam ${p.id}'s head meets no deck's underside`)
    }
    if (p.kind === 'stair') for (const e of [p.from, p.to]) if (e[1] < -0.05 && !on(e[0], e[1], e[2])) out.push(`below: stair ${p.id}'s end at ${e[1].toFixed(2)} lands on no deck`)
  }
  return out
}

/** every wall's outer face stays inside its nave's brick (0.3 m or more in from the exterior's walls) */
export function inset(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (p.kind !== 'wall') continue
    const n: NaveKey = p.id.startsWith('m-') ? 'museo' : 'imax'
    const { c, halfL, halfW } = NAVE[n]
    for (const q of [p.from, p.to]) {
      const dx = q[0] - c[0]
      const dz = q[1] - c[1]
      const [ax, az] = [P2(n, 1, 0)[0] - c[0], P2(n, 1, 0)[1] - c[1]]
      const a = dx * ax + dz * az
      const s = -dx * az + dz * ax
      if (Math.abs(a) + p.thick / 2 > halfL - 0.3 + 1e-6 && !/-wall-[ns]$/.test(p.id)) out.push(`inset: ${p.id}'s end (a ${a.toFixed(2)}) is less than 0.3 m inside the gable`)
      if (Math.abs(s) + p.thick / 2 > halfW - 0.3 + 1e-6 && /-wall-[ns]$/.test(p.id)) out.push(`inset: ${p.id} (s ${s.toFixed(2)}) is less than 0.3 m inside the long wall`)
    }
  }
  return out
}

const REQUIRED = [
  'm-wall-n', 'm-wall-s', 'm-wall-w', 'm-wall-e-n', 'm-wall-e-s', 'm-lintel-e', 'm-floor', 'm-escalera', 'm-taquilla',
  'u-techo', 'u-tragaluz', 'u-hoja', 'u-n1', 'u-n2', 'u-n3', 'u-rampa', 'u-escalera-atrio', 'u-tobogan', 'n3-terraza', 'n3-einstein', 'n2-engranes', 'n2-agua', 'n1-carrusel', 'n3-burbujas',
  'i-wall-n', 'i-wall-s', 'i-floor', 'i-escalera', 'i-pasillo', 'i-fila-1', 'i-fila-15', 'i-pozo-piso', 'i-dulceria',
]

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-70, 70], z: [-80, 60] },
  crossings: [],
  rules: [inset, cut, below],
  coplanar: true,
}

/** the kit's check with this building's spec, less its "below the ground" site reports for the parts its own `cut` rule
 *  proves are dug into the declared cut (the kit's check has no notion of a cut yet) */
export const checkBlueprint = (parts: Part[] = PARTS) => {
  const bad = new Set(cut(parts).map((p) => p.split(' ')[1]))
  return checkKit(parts, SPEC).filter((p) => !(/^site: .* goes below the ground/.test(p) && !bad.has(p.split(' ')[1]!)))
}
