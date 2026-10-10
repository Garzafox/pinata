// PROTOTYPE — Papalote's interior, its blueprint (docs/reference/places/fundidora/papalote-interior.md): the two brick
// naves fitted out inside, in the kit's kinds, in the building's frame (../info.ts), for the walker's colliders and the
// kit's check. The real museum is 16 m down under the green roof, but the stage's ground can't be cut, so the interior
// lives where the walls stand: the museum's logo nave holds the museum floor (its six zones round a mezzanine, as the
// real museum's two floors joined by a ramp), the IMAX nave holds the Megapantalla's raked theatre and its lobby, and a
// paved walk on the east plaza joins their east doors (the real way in is the logo gable's arched door).
//
//   museo   the logo nave, 34.5 × 13.6 m: the vestíbulo by the east door (the taquilla, a guide), COMPRENDO (the giant
//           gears, a science bench, the stair up), PERTENEZCO (the water table, the wind turbine, Mi Súper under the
//           mezzanine), EXPRESO (the giant-bubble tub, the art table, the slide down), PEQUEÑOS (the carousel, the ball
//           pit), COMUNICO under the mezzanine (a TV studio, a radio desk); the mezzanine 3.4 m up along the north wall
//           (the lab, SOY's giant heart), reached by the stair, the block tower, and left by the slide
//   imax    the IMAX nave, 52.9 × 13.5 m: the lobby by the east door (the dulcería, the shop, the queue rails, the
//           Monstruo de Aramberri hung over it), the screen wall with a door either side, fifteen raked rows of seats
//           rising west to the projection booth
//   x       the walk across the east plaza from door to door
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { joinRails, openRails } from '../../kit/passes'
import type { Beam, Box, Deck, Part, Pipe, Slope, Stair, V2, V3, Vessel, Wall } from '../../kit/parts'
import { FLOOR, NAVE, type NaveKey, P, P2, WALL, YAW, rect } from './frame'

export const GROUPS = {
  M1: 'the museum nave: its inner walls, the east door',
  M2: "the museum's floors: the floor, the mezzanine on its columns, the stair",
  M3: "the museum's exhibits: the gears, the water table, the turbine, Mi Súper, the bubbles, the slide, the block tower, the carousel…",
  I1: 'the IMAX nave: its inner walls, the east door, the screen wall and its doors',
  I2: 'the Megapantalla: the front floor, the raked rows, the seats, the booth',
  I3: "the lobby: the dulcería, the shop, the queue rails, the benches",
  X: 'the walk across the east plaza between the naves’ doors',
} as const
type G = keyof typeof GROUPS

/** the mezzanine along the museum's north wall: its top, its slab, its south edge */
export const MEZZ = { y: 3.4, thick: 0.3, s: -2.0, a0: -16.75, a1: 6 }
/** the openings in the mezzanine's south railing: the block tower's head and the slide's top (a ranges) */
export const TOWER = { a0: -1.1, a1: 0.1, gap: [-1.15, 0.15] as [number, number] }
export const SLIDE = { a0: -9.7, a1: -8.7, s1: 4.6 }
/** the theatre: the screen wall, the rows (depth, rise), the number of rows, the first row's front edge */
export const THEATRE = { wall: 9, row: 1.25, rise: 0.3, rows: 15, front: 2.0, seatHalf: 4.6 }
/** a row's band (a0 back … a1 front) and its top */
export const rowBand = (k: number) => {
  const a1 = THEATRE.front - k * THEATRE.row
  return { a0: a1 - THEATRE.row, a1, y: FLOOR + (k + 1) * THEATRE.rise }
}
/** the block tower's blocks: eleven, each 0.6 deep and 0.29 m up (the walker's stride takes them as steps), rising
 *  north to the mezzanine */
export const BLOCKS = 11
export const BLOCK_D = 0.6
export const blockAt = (k: number) => ({ s: MEZZ.s + 0.075 + (BLOCKS - 1 - k + 0.5) * BLOCK_D, top: FLOOR + ((k + 1) * (MEZZ.y - FLOOR)) / BLOCKS })

const box = (id: string, group: G, n: NaveKey, a: number, y: number, s: number, size: V3, role: Part['role'] = 'concrete'): Box => ({ kind: 'box', id, group, role, at: P(n, a, y, s), size, yaw: YAW })
const wall = (id: string, group: G, n: NaveKey, a0: number, s0: number, a1: number, s1: number, height: number, thick = WALL): Wall => ({ kind: 'wall', id, group, role: 'rust', from: P2(n, a0, s0), to: P2(n, a1, s1), height, thick, rail: 0 })
const floorDeck = (id: string, group: G, outline: V2[], y = FLOOR, rails: Deck['rails'] = false): Deck => ({ kind: 'deck', id, group, role: 'concrete', y, thick: y, rails, outline })

/** a nave's shell: the long walls, the west gable, the east gable round its door (two pieces and a lintel) */
function shell(n: NaveKey, group: G, door: { w: number; h: number }, height: number): Part[] {
  const { inL, inW } = NAVE[n]
  const ws = inW + WALL / 2
  const wl = inL + WALL / 2
  const k = n === 'museo' ? 'm' : 'i'
  return [
    wall(`${k}-wall-n`, group, n, -wl - WALL / 2, -ws, wl + WALL / 2, -ws, height),
    wall(`${k}-wall-s`, group, n, -wl - WALL / 2, ws, wl + WALL / 2, ws, height),
    wall(`${k}-wall-w`, group, n, -wl, -inW - 0.05, -wl, inW + 0.05, height),
    wall(`${k}-wall-e-n`, group, n, wl, -inW - 0.05, wl, -door.w / 2, height),
    wall(`${k}-wall-e-s`, group, n, wl, door.w / 2, wl, inW + 0.05, height),
    box(`${k}-lintel-e`, group, n, wl, door.h, 0, [WALL, height - door.h, door.w + 0.1], 'rust'),
  ]
}

// ── the museum nave ──────────────────────────────────────────────────────────────────────────────────────────────

const M: NaveKey = 'museo'
/** the museum's east door (u06: the round-arched black double door, 2.6 × 3.5 m) */
export const M_DOOR = { w: 2.6, h: 3.5 }
const M_WALL_H = 6.6

function museo(): Part[] {
  const { inL, inW } = NAVE.museo
  const out: Part[] = shell(M, 'M1', M_DOOR, M_WALL_H)
  // the floor, out through the door to the plaza walk
  const dw = M_DOOR.w / 2
  out.push(floorDeck('m-floor', 'M2', [P2(M, -inL, -inW), P2(M, inL, -inW), P2(M, inL, -dw), P2(M, inL + 0.55, -dw), P2(M, inL + 0.55, dw), P2(M, inL, dw), P2(M, inL, inW), P2(M, -inL, inW)]))
  // the mezzanine: railed along its east and south edges, open at the tower's head and the slide's top
  const { y, thick, s, a0, a1 } = MEZZ
  const pts: [number, number, boolean][] = [
    [a0, -inW, false], [a1, -inW, true], [a1, s, true], [TOWER.gap[1], s, false], [TOWER.gap[0], s, true], [SLIDE.a1, s, false], [SLIDE.a0, s, true], [a0, s, false],
  ]
  out.push({ kind: 'deck', id: 'm-mezz', group: 'M2', role: 'white', y, thick, outline: pts.map(([a, q]) => P2(M, a, q)), rails: pts.map(([, , r]) => r), railRole: 'white' } satisfies Deck)
  // its columns, on the floor under its south edge
  for (const [i, a] of [-12.5, -7.9, -3.2, 2.3, 5.7].entries())
    out.push({ kind: 'beam', id: `m-col-${i + 1}`, group: 'M2', role: 'white', from: P(M, a, FLOOR, s - 0.25), to: P(M, a, y - thick, s - 0.25), width: 0.3, depth: 0.3 } satisfies Beam)
  // the stair up along the north wall, east of the mezzanine (its head on the mezzanine's east edge)
  out.push({ kind: 'stair', id: 'm-stair', group: 'M2', role: 'steel', from: P(M, 11.3, FLOOR, -5.3), to: P(M, a1, y, -5.3), width: 1.6 } satisfies Stair)

  // ── the vestíbulo ──
  out.push(box('m-taquilla', 'M3', M, 14.2, FLOOR, 4.75, [3.0, 1.1, 0.7]))
  out.push(box('m-banca', 'M3', M, 14.2, FLOOR, -5.6, [2.4, 0.45, 0.6]))
  // ── COMPRENDO: the giant gears' plinth and board, a science bench ──
  out.push(box('m-engranes', 'M3', M, 8.9, FLOOR, 5.7, [5.6, 4.95, 1.0]))
  out.push(box('m-ciencia', 'M3', M, 8.6, FLOOR, 1.0, [2.6, 0.9, 1.1]))
  // ── PERTENEZCO: the water table, the wind turbine's mast; Mi Súper under the mezzanine ──
  out.push(box('m-agua', 'M3', M, 2.5, FLOOR, 2.4, [3.0, 0.82, 1.6]))
  out.push({ kind: 'vessel', id: 'm-turbina', group: 'M3', role: 'white', at: P(M, 4.6, FLOOR, 5.3), profile: [[0.4, 0], [0.4, 0.15], [0.13, 0.15], [0.09, 4.0], [0, 4.0]], sides: 12 } satisfies Vessel)
  out.push(box('m-super-estante', 'M3', M, 1.0, FLOOR, -5.85, [6.0, 1.6, 0.7]))
  out.push(box('m-super-gondola', 'M3', M, 0.4, FLOOR, -3.9, [3.4, 1.3, 0.7]))
  out.push(box('m-super-caja', 'M3', M, 4.3, FLOOR, -3.3, [1.0, 0.9, 1.6]))
  // ── the block tower: eleven blocks stepping north up to the mezzanine's south edge ──
  for (let k = 0; k < BLOCKS; k++) {
    const b = blockAt(k)
    out.push(box(`m-trepa-${k + 1}`, 'M3', M, (TOWER.a0 + TOWER.a1) / 2, FLOOR, b.s, [TOWER.a1 - TOWER.a0, b.top - FLOOR, BLOCK_D]))
  }
  // ── EXPRESO: the giant-bubble tub and its frame, the art table, the slide ──
  out.push({ kind: 'vessel', id: 'm-burbujas', group: 'M3', role: 'white', at: P(M, -5.6, FLOOR, 2.7), profile: [[1.35, 0], [1.35, 0.4], [0, 0.4]], sides: 24 } satisfies Vessel)
  out.push({ kind: 'pipe', id: 'm-burbujas-marco', group: 'M3', role: 'accent', r: 0.08, points: [P(M, -7.15, FLOOR, 2.7), P(M, -7.15, 3.7, 2.7), P(M, -4.05, 3.7, 2.7), P(M, -4.05, FLOOR, 2.7)] } satisfies Pipe)
  out.push(box('m-arte', 'M3', M, -3.4, FLOOR, 5.45, [2.6, 0.75, 1.0]))
  const sl: Slope = {
    kind: 'slope', id: 'm-slide', group: 'M3', role: 'accent', outline: [P2(M, SLIDE.a0, s), P2(M, SLIDE.a1, s), P2(M, SLIDE.a1, SLIDE.s1), P2(M, SLIDE.a0, SLIDE.s1)],
    plane: [P(M, SLIDE.a0, y, s), P(M, SLIDE.a1, y, s), P(M, SLIDE.a0, FLOOR + 0.08, SLIDE.s1)], holes: [],
  }
  out.push(sl)
  // ── PEQUEÑOS: the carousel (its turntable and centre pole), the ball pit ──
  out.push({ kind: 'vessel', id: 'm-carrusel', group: 'M3', role: 'accent', at: P(M, -13.0, FLOOR, 2.2), profile: [[2.3, 0], [2.3, 0.3], [0, 0.3]], sides: 24 } satisfies Vessel)
  out.push({ kind: 'vessel', id: 'm-carrusel-poste', group: 'M3', role: 'white', at: P(M, -13.0, FLOOR + 0.3, 2.2), profile: [[0.25, 0], [0.25, 2.6], [0, 2.6]], sides: 10 } satisfies Vessel)
  out.push(box('m-pelotas', 'M3', M, -13.0, FLOOR, 5.6, [4.0, 0.55, 1.2]))
  // ── COMUNICO under the mezzanine: the news desk, the radio desk ──
  out.push(box('m-noticias', 'M3', M, -13.6, FLOOR, -4.9, [2.4, 0.8, 0.8]))
  out.push(box('m-radio', 'M3', M, -8.6, FLOOR, -5.6, [1.8, 0.8, 0.9]))
  // ── on the mezzanine: the lab bench, SOY's giant heart on its plinth ──
  out.push(box('m-lab', 'M3', M, 2.0, y, -5.6, [4.0, 0.9, 0.9]))
  out.push(box('m-corazon', 'M3', M, -12.5, y, -4.6, [1.6, 0.6, 1.4]))
  return out
}

// ── the IMAX nave ────────────────────────────────────────────────────────────────────────────────────────────────

const I: NaveKey = 'imax'
/** the IMAX nave's east door (2.4 × 3.3 m), the screen wall's doors (1.3 × 2.6 m) */
export const I_DOOR = { w: 2.4, h: 3.3 }
export const SCREEN_DOOR = { s0: 4.7, s1: 6.0, h: 2.6 }
const I_WALL_H = 7.95

function imax(): Part[] {
  const { inL, inW } = NAVE.imax
  const out: Part[] = shell(I, 'I1', I_DOOR, I_WALL_H)
  const T = THEATRE
  // the screen wall: the screen's wall between the doors, the two stubs at the long walls, a lintel over each door
  const sw = 0.3
  out.push(wall('i-pantalla', 'I1', I, T.wall, -SCREEN_DOOR.s0, T.wall, SCREEN_DOOR.s0, I_WALL_H, sw))
  for (const k of [-1, 1] as const) {
    const side = k < 0 ? 'n' : 's'
    out.push(wall(`i-pantalla-${side}`, 'I1', I, T.wall, k * SCREEN_DOOR.s1, T.wall, k * (inW + 0.05), I_WALL_H, sw))
    out.push(box(`i-lintel-${side}`, 'I1', I, T.wall, SCREEN_DOOR.h, (k * (SCREEN_DOOR.s0 + SCREEN_DOOR.s1)) / 2, [sw, I_WALL_H - SCREEN_DOOR.h, SCREEN_DOOR.s1 - SCREEN_DOOR.s0 + 0.1], 'rust'))
  }
  // the floor: the theatre's front floor and the lobby, out through the east door to the plaza walk
  const dw = I_DOOR.w / 2
  out.push(floorDeck('i-floor', 'I2', [P2(I, T.front, -inW), P2(I, inL, -inW), P2(I, inL, -dw), P2(I, inL + 0.55, -dw), P2(I, inL + 0.55, dw), P2(I, inL, dw), P2(I, inL, inW), P2(I, T.front, inW)]))
  // the raked rows, each a solid step 0.3 m over the one in front, the last running back to the west wall; a row of
  // seats on each, against the riser behind it, the aisles either side
  for (let k = 0; k < T.rows; k++) {
    const r = rowBand(k)
    const back = k === T.rows - 1 ? -inL : r.a0
    out.push(floorDeck(`i-fila-${k + 1}`, 'I2', rect(I, back, r.a1, -inW, inW), r.y))
    out.push(box(`i-butacas-${k + 1}`, 'I2', I, r.a0 + 0.3, r.y, 0, [0.5, 0.45, 2 * T.seatHalf], 'bluegrey'))
  }
  // the projection booth at the back of the top row
  const top = rowBand(T.rows - 1)
  out.push(box('i-cabina', 'I2', I, -inL + 2.55, top.y, 0, [5.1, 2.6, 6.0], 'white'))

  // ── the lobby ──
  out.push(box('i-dulceria', 'I3', I, 16.0, FLOOR, -4.6, [4.6, 1.05, 0.7]))
  out.push(box('i-dulceria-fondo', 'I3', I, 16.0, FLOOR, -5.95, [4.6, 2.0, 0.45]))
  out.push(box('i-tienda-estante', 'I3', I, 16.0, FLOOR, 5.8, [6.0, 1.9, 0.7]))
  out.push(box('i-tienda-mesa', 'I3', I, 15.5, FLOOR, 3.4, [2.4, 0.8, 1.2]))
  out.push(box('i-tienda-caja', 'I3', I, 21.0, FLOOR, 4.5, [2.0, 1.0, 0.7]))
  out.push(box('i-placa', 'I3', I, 17.5, FLOOR, -1.55, [3.6, 1.5, 0.12]))
  out.push(box('i-banca-1', 'I3', I, 23.0, FLOOR, -5.5, [2.4, 0.45, 0.6]))
  out.push(box('i-banca-2', 'I3', I, 23.0, FLOOR, 5.5, [2.4, 0.45, 0.6]))
  // the queue rails to the theatre's doors (posts and a top rail, chrome)
  for (const k of [-1, 1] as const) {
    const s = k * 3.75
    out.push({ kind: 'pipe', id: `i-fila-tubo-${k < 0 ? 'n' : 's'}`, group: 'I3', role: 'steel', r: 0.04, points: [P(I, 9.7, FLOOR, s), P(I, 9.7, 1.0, s), P(I, 12.0, 1.0, s), P(I, 12.0, FLOOR, s)] } satisfies Pipe)
  }
  return out
}

// ── the walk across the east plaza ─────────────────────────────────────────────────────────────────────────────────

/** the museum nave's centre in the IMAX nave's frame (about a 21.34, s 31.65) */
const [MA, MS] = (() => {
  const [ax, az] = [P2(I, 1, 0)[0] - NAVE.imax.c[0], P2(I, 1, 0)[1] - NAVE.imax.c[1]]
  const dx = NAVE.museo.c[0] - NAVE.imax.c[0]
  const dz = NAVE.museo.c[1] - NAVE.imax.c[1]
  return [dx * ax + dz * az, -dx * az + dz * ax]
})()
function walk(): Part[] {
  // from the museum's door (its floor's tongue ends at museum a 17.3) east along the logo gable, then diagonally across
  // the plaza (east of the museum nave's north-east corner, west of the round planter) to the IMAX's door (a 26.5)
  const ma = NAVE.museo.inL + 0.55 + MA + 0.01
  const ia = NAVE.imax.inL + 0.55
  const pts: [number, number][] = [[ia, -1.3], [ia + 2.8, -1.3], [ia + 2.8, 1.3], [ma + 6.35, MS - 1.3], [ma + 6.35, MS + 1.3], [ma, MS + 1.3], [ma, MS - 1.3], [ma + 3.55, MS - 1.3], [ia, 1.3]]
  return [floorDeck('x-paseo', 'X', pts.map(([a, s]) => P2(I, a, s)))]
}

export const PARTS: Part[] = joinRails(openRails([...museo(), ...imax(), ...walk()]))

// ── the interior's own rules ──────────────────────────────────────────────────────────────────────────────────────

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
      // (local a and s: ALONG and ACROSS from the frame's helpers, through P2's inverse)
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
  'm-wall-n', 'm-wall-s', 'm-wall-w', 'm-wall-e-n', 'm-wall-e-s', 'm-lintel-e', 'm-floor', 'm-mezz', 'm-stair', 'm-slide', 'm-carrusel', 'm-engranes', 'm-agua', 'm-turbina', 'm-burbujas', 'm-taquilla',
  'i-wall-n', 'i-wall-s', 'i-wall-w', 'i-wall-e-n', 'i-wall-e-s', 'i-lintel-e', 'i-pantalla', 'i-floor', 'i-fila-1', 'i-fila-15', 'i-cabina', 'i-dulceria', 'i-tienda-caja',
  'x-paseo',
]

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-45, 45], z: [-80, 15] },
  crossings: [],
  rules: [inset],
  coplanar: true,
}

export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
