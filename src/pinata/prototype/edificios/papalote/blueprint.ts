// PROTOTYPE — the Papalote Museo del Niño's blueprint: its two brick naves, the green roof over the museum, the roof's
// skylights, the court and the ramp between the naves, the forecourt plaza and the Juegos para niños round, as plain,
// typed data (no three.js), every part of docs/reference/places/fundidora/papalote-anatomy.md at real scale for its
// styles to build on. Tier L, and the one walkable building of its round (the user, 2026-09-29: "Walk on Papalote's
// roof"): the green roof is a lawn the player walks up onto, its skylights railed; the naves are solid. Metres; the
// origin is park (-10, 490) (./info.ts), ground at y = 0, north −z, east +x. Plan points are written in park coordinates
// (`park`, as the anatomy lists them) or in the IMAX nave's frame (`uv`: u along the naves, v across them, southward).
//
// ORIENTATION, and the evidence for it
// - The NAVES are OSM 431291252 (52.6 × 13.5 m, the "Megapantalla IMAX Papalote", north) and 431291254 (34.5 × 13.6 m,
//   "Papalote Museo del Niño", south), both at bearing 108.5° (their long sides, OSM). The user's labelled satellite
//   (u01) names them; the museum nave's east gable carries the logo over a round-arched black door (u06), facing the
//   flagstone plaza east of the naves (u07, u09: the logo gable at the plaza's west side, the IMAX nave's long south side
//   across it). Both have a raised monitor along the ridge (the drone w01, u07, the aerial u13).
// - The ROOF lies west and south of the naves, 5,000 m² (the satellite; El Financiero: 3,314 m² of garden): the big
//   faceted skylight (a heart or mitten, 45 × 28 m) south of the museum nave, over the atrium's space frame (i01, i04),
//   and the thin leaf-shaped skylight (22 × 9 m) west of it, both traced off the Esri satellite and matching OSM's
//   Jardín de Especies Nativas polygon, whose inner edges run round them. The drone still (w01, from the north-east
//   looking south-west: Casa Rosa at the top, the Juegos round at the left) shows the roof's lawn and beds, the big
//   skylight's white rim standing ~2 m over the grass bank to the plaza on its south-east, a gravel yard between it and
//   the museum nave, the court between the naves' west ends; the 2018 street view (u11, looking south-east to Horno 3
//   and the Cerro) the roof's concrete edges rising from the ground as a ramp.
// - UNDERGROUND: the museum is 16 m down (El Financiero, Wikipedia), its courts sunk to its floors (the 2011 sections,
//   w05). The interior (./interior) is dug in under the roof, the park's ground opened over it, so the roof lies flush
//   (the anatomy's option B, ROOF 0.3: a lawn kerb over the park; it was a 2 m plateau, option A, while the ground
//   couldn't be cut): the old banks lie flat at the same height out to their foot, white parapets stand round the court
//   and the forecourt, and the skylights on white rims over the lawn, railed.
// - The COURT between the naves' west ends (the satellite: white walls, a planted floor, 17 × 10 m) is Papalote's patio,
//   the white fin with the butterfly logo at its east side (the drone). OSM's footway 431291252→ (91115410) runs straight
//   west between the naves along v 18.5 from the east plaza to the path junction by the Jardín: here a ramp rises west
//   along the court's south side (u07 and u08: steps and a red rail rising west between the naves) onto the roof, and a
//   paved path on the roof carries it on to the west bank.
// - The FORECOURT west of the museum nave's west gable (u08: paving at the gable's door; u11: the gable standing clear on
//   the ground in 2018) is at ground level, walled by the roof on its west and south.
// - The EAST PLAZA runs from the naves' east gables to Niños CONARTE (431291250) and the Muscera (431291255), which stay
//   park buildings (u01, the user); its north edge is the diagonal footpath south of the Centro de las Artes I (91115398,
//   the artes landmark's boundary). A walk runs from it south-south-west (OSM 30988097) between the museum nave and the
//   Muscera to the JUEGOS PARA NIÑOS round (u01: an indoor playground's entrance), a low red drum with a planted oculus in
//   a round plaza with a blue ring, a red-railed water channel running from the drum up the walk (u09, u10, the
//   satellite's red line).
// - Not here: the spiral lattice tower of the 2011 renders (r02, r03: never built; not in the drone or the satellite),
//   the Jardín de Especies Nativas west of the roof's west path (flora), the fountain north-east of the IMAX nave
//   (551744924, the park's), Niños CONARTE and the Muscera.
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with Papalote's own rules: the roof's drops are railed, its banks
// and ramp stay gentle, and each skylight sits railed inside its rim.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo, planeY, polyDist } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Pipe, Sign, Slope, V2, V3, Vessel, Wall } from '../kit/parts'
import { ALONG, IMAX_C, park, uv, yawX, yawZ } from './info'

/** Papalote's groups (the anatomy's parts) */
export type PapaloteGroup = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6'
export const GROUPS: Record<PapaloteGroup, string> = {
  P1: 'the naves: the IMAX nave and the museum nave, their monitor roofs, the logo',
  P2: 'the green roof: the lawn plateau, its banks, its parapets, the roof path, the gravel yard, the vents',
  P3: 'the skylights: the big faceted one over the atrium and the thin leaf, on their railed rims',
  P4: 'the court and the ramp between the naves: the planted bed, the logo fin, the ramp and its parapets',
  P5: 'the plazas: the paving between the naves, the forecourt, the east plaza and the walk, the planter, the red channel',
  P6: 'the Juegos para niños round: its plaza, the blue ring, the red drum and its oculus',
}

// ── Papalote's dimensions (metres) ────────────────────────────────────────────────────────────────────────────────

/** the lawn's top over the ground, and the banks' foot (a kerb the walker steps up, over the slope rule's 0.25). The
 *  anatomy's option B (2026-10-10, with the interior dug in under it, ./interior): the green roof lies flush with the
 *  park, as the 2011 sections show (w05), a 0.3 m lawn kerb over the park's paths; the banks of the raised plateau
 *  (option A, ROOF 2) lie flat at the same height, so the roof runs on to their old foot line; the parapets, the ramp,
 *  the paths, the yard, the vents and the skylights' rims all stand on it at the heights they had over the lawn */
export const ROOF = 0.3
const FOOT = 0.3
/** the parapets' height over the roof, and each second one 6 cm higher where they lap */
const PARAPET = 1.1
const LAP = 0.06
/** the skylights' rims over the lawn (a kerb the walker can't step onto: they're railed), and their glass over the rim */
const RIM_UP = 0.45
const RIM_W = 0.8
/** paving over the ground (10 cm), the round plaza 6 cm over it, its blue ring 6 cm over that */
const PAVE = 0.1
const ROUND = PAVE + 0.06
const RING = ROUND + 0.06

/** the naves (OSM: their centroids, lengths and widths; the heights from u06 and the drone) */
const NAVES = {
  imax: { c: IMAX_C, length: 52.9, width: 13.5, eaves: 8, pitch: 0.56, mon: { half: 2.6, up: 1.2, ridgeHalf: 3, ridge: 12.3 } },
  museo: { c: [-3.1, 477.3] as V2, length: 34.5, width: 13.6, eaves: 6.8, pitch: 0.559, mon: { half: 2.4, up: 1.15, ridgeHalf: 2.8, ridge: 11.1 } },
} as const
/** the roof sheets: 6 cm over the hall's roof, 12 cm thick, 0.4 m past the eaves, 0.3 m past the gables */
const SHEET_OFF = 0.06
const SHEET_T = 0.12

/** the massing's tints */
const PAINT = {
  brick: '#a24f35',
  roof: '#c9795a',
  lawn: '#7fa75a',
  bank: '#8cae5f',
  white: '#f2efe8',
  path: '#dcd6c8',
  gravel: '#9d9a92',
  glass: '#9ec7d0',
  flagstone: '#d3c7b4',
  round: '#e3c9c0',
  blue: '#5f8fc4',
  red: '#c8392f',
  water: '#3d6b78',
  logo: '#b9d531',
  bed: '#6f9a4e',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── plan helpers ────────────────────────────────────────────────────────────────────────────────────────────────────

const P = (pts: [number, number][]): V2[] => pts.map(([x, z]) => park(x, z))
const UV = (pts: [number, number][]): V2[] => pts.map(([u, v]) => uv(u, v))
const flat = (y: number): [V3, V3, V3] => [[0, y, 0], [1, y, 0], [0, y, 1]]
const at3 = ([x, z]: V2, y: number): V3 => [x, y, z]
/** a floor standing on the ground: its top at y, solid down to it */
const floor = (id: string, group: Group, role: Deck['role'], outline: V2[], y: number, rails: Deck['rails'] = false): Deck => ({ kind: 'deck', id, group, role, y, thick: y, rails, outline })
/** a circle's outline */
const circle = ([x, z]: V2, r: number, n = 36): V2[] => Array.from({ length: n }, (_, k): V2 => [x + r * Math.cos((k / n) * Math.PI * 2), z + r * Math.sin((k / n) * Math.PI * 2)])

/** a polygon grown outward by d (mitred corners, capped at 3d) */
export function grow(poly: V2[], d: number): V2[] {
  const n = poly.length
  const norm = (a: V2, b: V2): V2 => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  }
  // the right-hand normals point out when the outline runs one way round: test the first edge's middle
  const [a, b] = [poly[0]!, poly[1]!]
  const n0 = norm(a, b)
  const mid: V2 = [(a[0] + b[0]) / 2 + n0[0] * 0.01, (a[1] + b[1]) / 2 + n0[1] * 0.01]
  const s = polyDist(poly, mid[0], mid[1]) > 0 ? 1 : -1
  return poly.map((p, i) => {
    const n1 = norm(poly[(i + n - 1) % n]!, p)
    const n2 = norm(p, poly[(i + 1) % n]!)
    const m: V2 = [n1[0] + n2[0], n1[1] + n2[1]]
    const ml = Math.hypot(m[0], m[1]) || 1
    const k = Math.min(3 * d, d / Math.max(1e-3, (m[0] * n1[0] + m[1] * n1[1]) / ml))
    return [p[0] + (s * m[0] * k) / ml, p[1] + (s * m[1] * k) / ml]
  })
}

// ── P1 · the naves ────────────────────────────────────────────────────────────────────────────────────────────────

/** a nave: a brick hall with a monitor along its ridge, and its roof in terracotta sheets laid 6 cm over it (the two
 *  lower slopes run into the monitor's walls; the monitor's two slopes lap 0.1 m past its ridge) */
function nave(id: 'imax' | 'museo'): Part[] {
  const n = NAVES[id]
  const h = n.width / 2
  const base = n.eaves + (h - n.mon.half) * n.pitch
  const top = base + n.mon.up
  const s2 = (n.mon.ridge - top) / n.mon.ridgeHalf
  const [cx, cz] = park(n.c[0], n.c[1])
  const yaw = yawZ(ALONG)
  const hall: Hall = {
    kind: 'hall', id, group: 'P1', role: 'rust', at: [cx, cz], yaw, length: n.length, width: n.width, eaves: n.eaves, ridge: n.mon.ridge,
    clerestory: { half: n.mon.half, base, top, ridgeHalf: n.mon.ridgeHalf },
  }
  // a hall's local point (x across, y up, z along) in the world
  const W = (x: number, y: number, z: number): V3 => [cx + x * Math.cos(yaw) + z * Math.sin(yaw), y, cz - x * Math.sin(yaw) + z * Math.cos(yaw)]
  const L = n.length / 2 + 0.3
  const up = SHEET_OFF + SHEET_T
  const sheet = (sid: string, x0: number, y0: number, x1: number, y1: number): Canopy =>
    paint({ kind: 'canopy', id: `${id}-roof-${sid}`, group: 'P1', role: 'rust', corners: [W(x0, y0 + up, -L), W(x1, y1 + up, -L), W(x1, y1 + up, L), W(x0, y0 + up, L)], thick: SHEET_T, posts: false }, PAINT.roof)
  const eaveOut = h + 0.4
  const lowIn = n.mon.half - 0.1
  const out: Part[] = [paint(hall, PAINT.brick)]
  for (const k of [1, -1] as const) {
    out.push(sheet(k > 0 ? 'e' : 'w', k * eaveOut, n.eaves - 0.4 * n.pitch, k * lowIn, base + 0.1 * n.pitch))
    out.push(sheet(k > 0 ? 'me' : 'mw', k * (n.mon.ridgeHalf + 0.3), top - 0.3 * s2, -k * 0.1, n.mon.ridge + 0.1 * s2))
  }
  return out
}

/** the museum nave's logo over its east gable's door (u06: "PAPALOTE · MUSEO DEL NIÑO / MONTERREY", the butterfly kite) */
function logo(): Sign {
  const n = NAVES.museo
  const [cx, cz] = park(n.c[0], n.c[1])
  const z = n.length / 2
  return paint({ kind: 'sign', id: 'logo', group: 'P1', role: 'white', text: 'PAPALOTE · MUSEO DEL NIÑO · MONTERREY', at: [cx + z * ALONG[0], 6.1, cz + z * ALONG[1]], yaw: yawZ(ALONG), size: [5.2, 4.2] }, PAINT.logo)
}

// ── P2 · the green roof ─────────────────────────────────────────────────────────────────────────────────────────────

/** the banks' foot (FOOT over the ground, 1.5–4 m inside the park's paths round it: the west path 91115418, the round
 *  plaza, the walk) and crest (ROOF), in park coordinates: from inside the IMAX nave's south-west corner, round the
 *  west and the south, to inside the museum nave's south-east corner. On the south-east the crest runs under the big
 *  skylight's rim, so the bank stays gentle and the rim's white face stands over it (the drone) */
export const BANK_FOOT: V2[] = P([
  [-39.5, 438.2], [-46.6, 449.0], [-52.0, 459.5], [-55.0, 466.5], [-51.5, 480.5], [-47.3, 496.4], [-43.8, 507.0], [-42.6, 517.7],
  [-42.8, 527.5], [-28.0, 530.0], [-15.5, 530.5], [-6.0, 523.8], [4.0, 522.5], [8.3, 515.2], [11.8, 500.0], [9.8, 488.3],
])
export const BANK_CREST: V2[] = P([
  [-33.3, 440.3], [-40.3, 451.5], [-45.8, 461.0], [-47.5, 470.0], [-45.0, 481.5], [-41.0, 495.5], [-37.5, 506.5], [-36.5, 516.5],
  [-36.5, 522.5], [-27.5, 524.0], [-17.0, 522.0], [-7.0, 514.0], [0.0, 512.0], [0.5, 508.0], [1.0, 500.0], [3.6, 486.2],
])

/** the plateau's inner edges, round the court and the forecourt (uv): the forecourt's south, west and north rims, the
 *  roof path's end at the ramp's head, the court's south and west rims (its first and last points inside the naves) */
const FORECOURT_S = UV([[4.4, 38.0], [-4, 38.4]])
const FORECOURT_W = -4
const COURT_W = -17
const WALK_N = 16.5
const WALK_S = 20.5
const RAMP_HEAD = 1.2
const RAMP_FOOT = 15

function roof(): Part[] {
  const plateau: V2[] = [
    ...BANK_CREST,
    ...FORECOURT_S,
    ...UV([[FORECOURT_W, WALK_S], [RAMP_HEAD, WALK_S], [RAMP_HEAD, WALK_N], [COURT_W, WALK_N], [COURT_W, 6.45]]),
  ]
  const out: Part[] = [paint({ kind: 'slope', id: 'roof', group: 'P2', role: 'green', outline: plateau, plane: flat(ROOF), holes: [] } satisfies Slope, PAINT.lawn)]
  // the banks: two planar triangles per stretch, foot to crest
  for (let i = 0; i + 1 < BANK_FOOT.length; i++) {
    const [f0, f1, c0, c1] = [BANK_FOOT[i]!, BANK_FOOT[i + 1]!, BANK_CREST[i]!, BANK_CREST[i + 1]!]
    out.push(paint({ kind: 'slope', id: `bank-${i + 1}a`, group: 'P2', role: 'green', outline: [f0, f1, c1], plane: [at3(f0, FOOT), at3(f1, FOOT), at3(c1, ROOF)], holes: [] } satisfies Slope, PAINT.bank))
    out.push(paint({ kind: 'slope', id: `bank-${i + 1}b`, group: 'P2', role: 'green', outline: [f0, c1, c0], plane: [at3(f0, FOOT), at3(c1, ROOF), at3(c0, ROOF)], holes: [] } satisfies Slope, PAINT.bank))
  }
  // the parapets where the plateau drops to the court and the forecourt: white walls standing from the ground, PARAPET
  // over the roof, centred on the edge (the lawn runs into them); where two meet, one is 6 cm higher and wider and laps
  const top = ROOF + PARAPET
  const wall = (id: string, from: V2, to: V2, high: boolean): Wall => paint({ kind: 'wall', id, group: 'P2', role: 'white', from, to, height: high ? top + LAP : top, thick: high ? 0.42 : 0.3, rail: 0 }, PAINT.white)
  out.push(
    wall('parapet-court-w', uv(COURT_W, 6.22), uv(COURT_W, WALK_N), false),
    wall('parapet-court-s', uv(COURT_W - 0.21, WALK_N), uv(RAMP_HEAD + 0.15, WALK_N), true),
    wall('parapet-fore-n', uv(FORECOURT_W - 0.21, WALK_S), uv(RAMP_HEAD + 0.15, WALK_S), true),
    wall('parapet-fore-w', uv(FORECOURT_W, WALK_S), uv(FORECOURT_W, 38.4), false),
    wall('parapet-fore-s', uv(FORECOURT_W - 0.21, 38.4), uv(4.3, 38.0), true),
  )
  // the paved path on the roof: OSM's footway on along the court's south rim, from the ramp's head to the west bank
  out.push(paint({ kind: 'deck', id: 'path-roof', group: 'P2', role: 'concrete', y: ROOF + 0.15, thick: 0.25, rails: false, outline: UV([[RAMP_HEAD - 0.2, 17], [RAMP_HEAD - 0.2, 20], [-21.5, 20], [-21.5, 17]]) } satisfies Deck, PAINT.path))
  // the gravel yard between the big skylight and the museum nave (the drone, the satellite), and the white vent wall
  // south of the nave's west end
  out.push(paint({ kind: 'deck', id: 'yard', group: 'P2', role: 'concrete', y: ROOF + 0.12, thick: 0.25, rails: false, outline: P([[-10.3, 487.9], [-4.8, 487.4], [-3.4, 493.0], [-9.8, 496.8]]) } satisfies Deck, PAINT.gravel))
  const [vx, vz] = park(-15.5, 484.5)
  out.push(paint({ kind: 'box', id: 'vents', group: 'P2', role: 'white', at: [vx, 0, vz], size: [9, ROOF + 1.2, 1.2], yaw: yawX(ALONG) } satisfies Box, PAINT.white))
  return out
}

// ── P3 · the skylights ─────────────────────────────────────────────────────────────────────────────────────────────

/** the big skylight's glass (the satellite: its white rim's inside), a heart with its notch round the gravel yard */
export const SKYLIGHT: V2[] = P([
  [-40.2, 495.5], [-38.5, 494.4], [-20.0, 494.4], [-16.0, 496.0], [-11.9, 500.2], [-8.0, 497.0], [-2.9, 494.4], [1.5, 495.5],
  [4.5, 500.5], [5.0, 510.0], [3.0, 516.0], [-4.7, 516.8], [-12.8, 518.5], [-17.3, 521.7], [-25.4, 521.7], [-31.7, 519.4],
  [-33.5, 517.6], [-40.2, 499.8],
])
/** the thin skylight's glass: a leaf, its point to the north-west */
export const LEAF: V2[] = P([
  [-49.0, 468.1], [-44.0, 470.2], [-37.8, 473.5], [-36.4, 481.5], [-38.0, 486.0], [-39.6, 489.1], [-40.7, 489.4], [-43.5, 482.0], [-46.5, 474.5],
])

/** a skylight: its white rim (a podium standing from the ground, RIM_UP over the lawn, RIM_W wide, railed all round) and
 *  its glass on it (the big one nearly flat over the atrium's space frame, w02; the leaf a faceted hump, w03) */
function skylight(id: string, glass: V2[], hump: number): Part[] {
  return [
    paint(floor(`${id}-rim`, 'P3', 'white', grow(glass, RIM_W), ROOF + RIM_UP, true), PAINT.white),
    paint({ kind: 'deck', id, group: 'P3', role: 'glass', y: ROOF + RIM_UP + hump, thick: hump + 0.05, rails: false, outline: glass } satisfies Deck, PAINT.glass),
  ]
}

// ── P4 · the court and the ramp ───────────────────────────────────────────────────────────────────────────────────

function court(): Part[] {
  // the court's planted floor, kerbed (the satellite: dark green between white walls)
  const bed = paint(floor('court-bed', 'P4', 'green', UV([[-15.5, 8], [-3, 8], [-3, 15], [-15.5, 15]]), 0.5), PAINT.bed)
  // the white fin at the court's east side, the butterfly logo on its east face (the drone)
  const fin: Wall = paint({ kind: 'wall', id: 'fin', group: 'P4', role: 'white', from: uv(0, 8), to: uv(0, WALK_N), height: 6, thick: 0.5, rail: 0 }, PAINT.white)
  const [fx, fz] = uv(0.25, 12.2)
  const finLogo: Sign = paint({ kind: 'sign', id: 'fin-logo', group: 'P4', role: 'white', text: 'PAPALOTE', at: [fx, 4.3, fz], yaw: yawZ(ALONG), size: [3.4, 2.8] }, PAINT.logo)
  // the ramp: west from the plaza (its foot 5 cm over the paving) up to the roof path along the court's south side, and
  // its parapets rising with it, each a wall of its own elevation (a hall of that section, one wall thick)
  const ramp: Slope = paint(
    { kind: 'slope', id: 'ramp', group: 'P4', role: 'concrete', outline: UV([[RAMP_HEAD, WALK_N], [RAMP_FOOT, WALK_N], [RAMP_FOOT, WALK_S], [RAMP_HEAD, WALK_S]]), plane: [at3(uv(RAMP_HEAD, WALK_N), ROOF), at3(uv(RAMP_FOOT, WALK_N), PAVE + 0.06), at3(uv(RAMP_HEAD, WALK_S), ROOF)], holes: [] },
    PAINT.path,
  )
  const half = (RAMP_FOOT - RAMP_HEAD) / 2
  const rampWall = (id: string, v: number): Hall => {
    const [x, z] = uv(RAMP_HEAD + half, v)
    const section: V2[] = [[-half, 0], [half, 0], [half, PAVE + 0.06 + PARAPET], [-half, ROOF + PARAPET]]
    return paint({ kind: 'hall', id, group: 'P4', role: 'white', at: [x, z], yaw: yawX(ALONG), length: 0.3, width: 2 * half, eaves: PAVE + 0.06 + PARAPET, ridge: ROOF + PARAPET, section }, PAINT.white)
  }
  return [bed, fin, finLogo, ramp, rampWall('ramp-wall-n', WALK_N), rampWall('ramp-wall-s', WALK_S)]
}

// ── P5 · the plazas ────────────────────────────────────────────────────────────────────────────────────────────────

/** the walk from the east plaza to the Juegos round (OSM 30988097's line, 6.7 m wide): its centre line and its half width */
const WALK_A: V2 = [25.6, 472.9]
const WALK_B: V2 = [8.5, 530.3]
const WALK_HALF = 3.5
/** the Juegos para niños round (OSM 90091052's centre), its drum's and its plaza's radii */
const JUEGOS: V2 = [2.4, 542.4]
const DRUM_R = 7.8
const ROUND_R = 17
const RING_R = 10.5

function plazas(): Part[] {
  const d: V2 = [(WALK_A[0] - WALK_B[0]) / Math.hypot(WALK_A[0] - WALK_B[0], WALK_A[1] - WALK_B[1]), (WALK_A[1] - WALK_B[1]) / Math.hypot(WALK_A[0] - WALK_B[0], WALK_A[1] - WALK_B[1])]
  const n: V2 = [-d[1], d[0]]
  /** the walk's line at z (park), offset s across it (east +) */
  const walk = (z: number, s: number): [number, number] => {
    const t = (z - WALK_B[1]) / (WALK_A[1] - WALK_B[1])
    const x = WALK_B[0] + (WALK_A[0] - WALK_B[0]) * t
    return [x + n[0] * s, z + n[1] * s]
  }
  // one paving: between the naves (the court, under the ramp), round the naves' east gables to the east plaza, out to
  // the path south of the Centro de las Artes, Niños CONARTE and the Muscera, down the walk to the round plaza, back up
  // the walk's west side to the bank's foot, through the museum nave to the forecourt
  const paving: V2[] = [
    ...UV([[COURT_W, 6.45], [26.2, 6.45], [26.2, -6.45]]),
    ...P([[25.1, 439.4], [38.4, 451.8], [34.3, 466.4], [31.0, 480.1], [27.3, 492.9], walk(494, WALK_HALF), walk(528, WALK_HALF), walk(526, -WALK_HALF), [8.3, 515.2], [11.8, 500.0], [10.3, 489.0]]),
    ...FORECOURT_S,
    ...UV([[FORECOURT_W, WALK_S], [RAMP_HEAD, WALK_S], [RAMP_HEAD, WALK_N], [COURT_W, WALK_N]]),
  ]
  const out: Part[] = [paint(floor('plaza', 'P5', 'concrete', paving, PAVE), PAINT.flagstone)]
  // the round tree planter by the logo gable (u07, u09)
  const [px, pz] = park(21, 466)
  out.push(paint({ kind: 'vessel', id: 'planter', group: 'P5', role: 'concrete', at: [px, 0, pz], profile: [[0, 0], [2.5, 0], [2.5, 0.5], [0, 0.5]], sides: 24 } satisfies Vessel, PAINT.white))
  // the red-railed water channel (u09): from the drum across the round plaza, then up the walk to the east plaza; a rill
  // standing 6 cm over what it crosses, a low red rail along each side of it up the walk, and red hoops over it
  const start = park(...(walk(526.7, 0) as [number, number]))
  const end = park(...(walk(475.5, 0) as [number, number]))
  const drum = park(JUEGOS[0], JUEGOS[1])
  const toStart: V2 = [start[0] - drum[0], start[1] - drum[1]]
  const ls = Math.hypot(...toStart)
  const rim: V2 = [drum[0] + (toStart[0] * (DRUM_R + 0.1)) / ls, drum[1] + (toStart[1] * (DRUM_R + 0.1)) / ls]
  const rill = (id: string, a: V2, b: V2, topY: number): Box => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    return paint({ kind: 'box', id, group: 'P5', role: 'glass', at: [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], size: [0.7, topY, len + 0.35], yaw: yawZ([(b[0] - a[0]) / len, (b[1] - a[1]) / len]) }, PAINT.water)
  }
  out.push(rill('channel-round', rim, start, RING + 0.06), rill('channel-walk', start, end, ROUND + 0.06))
  const along = Math.hypot(end[0] - start[0], end[1] - start[1])
  const u: V2 = [(end[0] - start[0]) / along, (end[1] - start[1]) / along]
  const w: V2 = [-u[1], u[0]]
  const pt = (t: number, s: number, y: number): V3 => [start[0] + u[0] * t + w[0] * s, y, start[1] + u[1] * t + w[1] * s]
  for (const [k, s] of [[1, -0.6], [2, 0.6]] as const)
    out.push(paint({ kind: 'pipe', id: `channel-rail-${k}`, group: 'P5', role: 'accent', r: 0.06, points: [pt(0.5, s, PAVE), pt(0.8, s, 0.45), pt(along - 0.8, s, 0.45), pt(along - 0.5, s, PAVE)] } satisfies Pipe, PAINT.red))
  for (let k = 0; k < 5; k++) {
    const t = 5 + k * ((along - 10) / 4)
    out.push(paint({ kind: 'pipe', id: `channel-hoop-${k + 1}`, group: 'P5', role: 'accent', r: 0.06, points: [pt(t, -0.6, PAVE), pt(t, -0.6, 0.95), pt(t, 0.6, 0.95), pt(t, 0.6, PAVE)] } satisfies Pipe, PAINT.red))
  }
  return out
}

// ── P6 · the Juegos para niños round ───────────────────────────────────────────────────────────────────────────────

function juegos(): Part[] {
  const c = park(JUEGOS[0], JUEGOS[1])
  return [
    paint(floor('juegos-plaza', 'P6', 'concrete', circle(c, ROUND_R, 40), ROUND), PAINT.round),
    paint(floor('juegos-ring', 'P6', 'bluegrey', circle(c, RING_R, 40), RING), PAINT.blue),
    paint({ kind: 'vessel', id: 'juegos', group: 'P6', role: 'rust', at: at3(c, 0), profile: [[0, 0], [DRUM_R, 0], [DRUM_R, 1.2], [0, 1.2]], sides: 40 } satisfies Vessel, PAINT.red),
    paint({ kind: 'vessel', id: 'juegos-oculus', group: 'P6', role: 'green', at: at3(c, 1.2), profile: [[0, 0], [2.6, 0], [2.6, 0.35], [0, 0.35]], sides: 24 } satisfies Vessel, PAINT.bed),
  ]
}

export const PARTS: Part[] = [
  ...nave('imax'), ...nave('museo'), logo(),
  ...roof(),
  ...skylight('skylight', SKYLIGHT, 0.3), ...skylight('skylight-leaf', LEAF, 0.6),
  ...court(),
  ...plazas(),
  ...juegos(),
]

// ── Papalote's own rules ────────────────────────────────────────────────────────────────────────────────────────────

const fmt2 = (q: V2) => `(${q[0].toFixed(1)}, ${q[1].toFixed(1)})`

/** the roof's drops are railed: along every edge of the plateau, where the lawn doesn't carry on as a bank or the ramp,
 *  run into a nave, or meet a skylight's rim, a parapet (a wall, or a ramp wall) stands over it to PARAPET or more over
 *  the roof */
export function drops(parts: Part[]): string[] {
  const roofP = parts.find((p): p is Slope => p.kind === 'slope' && p.id === 'roof')
  if (!roofP) return ['drop: the roof is missing']
  const o = roofP.outline
  const out: string[] = []
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!
    const b = o[(i + 1) % o.length]!
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.4) continue
    // the edge's outward normal (away from the plateau)
    let nx = (b[1] - a[1]) / len
    let nz = -(b[0] - a[0]) / len
    const m: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if (polyDist(o, m[0] + nx * 0.05, m[1] + nz * 0.05) < 0) [nx, nz] = [-nx, -nz]
    for (let t = 0.2; t < len - 0.2; t += 0.5) {
      const q: V2 = [a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len]
      const outQ: V3 = [q[0] + nx * 0.25, ROOF - 0.1, q[1] + nz * 0.25]
      // carried on: a bank or the ramp, a nave, a rim (anything solid just outside, as high as the roof)
      const carried = parts.some((p) => p !== roofP && (p.kind === 'slope' ? polyDist(p.outline, outQ[0], outQ[2]) < 0 && planeY(p.plane, outQ[0], outQ[2]) > ROOF - 0.3 : ['hall', 'deck'].includes(p.kind) && p.id !== 'path-roof' && distanceTo(p, outQ) === 0))
      if (carried) continue
      // railed: a parapet standing on the edge, to PARAPET over the roof
      const railed = parts.some((p) => (p.kind === 'wall' || (p.kind === 'hall' && /wall/.test(p.id))) && distanceTo(p, [q[0], ROOF + PARAPET - 0.05, q[1]]) === 0)
      if (!railed) {
        out.push(`drop: the roof's edge at ${fmt2(q)} drops to the ground with no parapet`)
        break
      }
    }
  }
  return out
}

/** the banks and the ramp stay gentle: a bank at most BANK_MAX, the ramp at most RAMP_MAX (the walker climbs 45°; a
 *  child's lawn and an accessible ramp are far gentler) */
const BANK_MAX = 20
const RAMP_MAX = 8.5
export function gentle(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (p.kind !== 'slope' || p.id === 'roof') continue
    const [x, z] = p.outline[0]!
    const y0 = planeY(p.plane, x, z)
    const gx = planeY(p.plane, x + 1, z) - y0
    const gz = planeY(p.plane, x, z + 1) - y0
    const deg = (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI
    const max = /ramp/.test(p.id) ? RAMP_MAX : BANK_MAX
    if (deg > max) out.push(`gentle: ${p.id} slopes ${deg.toFixed(1)}° (at most ${max}°)`)
  }
  return out
}

/** each skylight's glass sits inside its rim (0.3 m or more in from the rim's edge all round) on a railed rim */
export function skylights(parts: Part[]): string[] {
  const out: string[] = []
  for (const id of ['skylight', 'skylight-leaf']) {
    const g = parts.find((p): p is Deck => p.kind === 'deck' && p.id === id)
    const r = parts.find((p): p is Deck => p.kind === 'deck' && p.id === `${id}-rim`)
    if (!g || !r) {
      out.push(`skylight: ${id} or its rim is missing`)
      continue
    }
    if (r.rails !== true) out.push(`skylight: ${id}-rim isn't railed all round`)
    const worst = Math.max(...g.outline.map(([x, z]) => polyDist(r.outline, x, z)))
    if (worst > -0.3) out.push(`skylight: ${id}'s glass comes within ${(-worst).toFixed(2)} m of its rim's edge`)
    if (g.y - g.thick > r.y + 1e-6 || g.y <= r.y + 0.06) out.push(`skylight: ${id}'s glass doesn't sit on its rim (glass ${g.y}, rim ${r.y})`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'imax', 'museo', 'imax-roof-e', 'imax-roof-w', 'imax-roof-me', 'imax-roof-mw', 'museo-roof-e', 'museo-roof-w', 'museo-roof-me', 'museo-roof-mw', 'logo',
  'roof', 'parapet-court-w', 'parapet-court-s', 'parapet-fore-n', 'parapet-fore-w', 'parapet-fore-s', 'path-roof', 'yard', 'vents',
  'skylight', 'skylight-rim', 'skylight-leaf', 'skylight-leaf-rim',
  'court-bed', 'fin', 'fin-logo', 'ramp', 'ramp-wall-n', 'ramp-wall-s',
  'plaza', 'planter', 'channel-round', 'channel-walk',
  'juegos-plaza', 'juegos-ring', 'juegos', 'juegos-oculus',
]

/** Papalote's spec for the kit's checkBlueprint: all six groups, its site (the IMAX nave's north-west corner to the Juegos
 *  round's plaza), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-55, 55], z: [-70, 75] },
  crossings: [],
  rules: [drops, gentle, skylights],
  coplanar: true,
}

/** Papalote's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
