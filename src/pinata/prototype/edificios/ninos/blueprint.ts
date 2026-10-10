// PROTOTYPE — Niños CONARTE (the Nave de Ruedas) and the Muscera (the Museo de Cera), one landmark between the Centro de
// las Artes and the Papalote: plain, typed data (no three.js), every part of docs/reference/places/fundidora/
// ninos-anatomy.md at real scale for its styles to build on. Walked round only (no interiors, no climbing): the two
// buildings are solid, the paving between and round them walkable. Metres; the origin is ./info.ts ORIGIN (the two
// footprints' combined centroid, park (59.0, 476.0)), ground at y = 0, north −z, east +x; each building is laid out in
// its own frame (info NINOS, MUSCERA: u along its long side, east-south-east; v across it, south-south-west).
//
// ORIENTATION, and the evidence for it
// - NIÑOS CONARTE (OSM way 431291250, 61.4 × 16 m at bearing 108°) is the long pale-brick nave: u01 (the user's labelled
//   Google satellite) names it; the Commons photo (w01, 2022) has its WEST gable straight on, Horno 3's furnace behind
//   its right (south-east) corner and the Muscera's white wall at the right edge: "NIÑOS CONARTE" and the coloured
//   shapes high on the gable, a two-storey glazed box in a yellow frame at the gable's middle (a little north of it),
//   and a yellow louvre panel either side. The street views u05 (from the north-west: the gable and the north side, CdA
//   II's red brick across the tree-lined walk at the left, Horno 3 behind) and u10 (from the south-west: the south
//   side, its first bays' windows behind yellow louvres, a hedge along it) agree, and both show the roof's step: a
//   lower south slope, a dark clerestory band, the upper roof to the ridge (also w03, from Horno 3's top looking
//   north-west at the EAST gable and the south side, with a narrow gabled annex at the east gable's south corner).
//   The satellite: the south-facing slopes pale, the north slope brown and narrower, the annex's little brown roof at
//   the south-east corner.
// - THE MUSCERA (OSM way 431291255, 34 × 13.7 m at bearing 108°): u01 names it; u05's right edge has its WEST face
//   (cream stucco, a cornice, arched upper windows in brown surrounds, a shop under a red band at its north end, and at
//   its south end a dark portal box with the "muscera" letters over it, on the Papalote's walk); its flat roof is grey on
//   the satellite, with air-handling units on the ground along its east end.
// - THE GROUND: the Papalote owns the plaza west of both (its edge runs from Niños' south-west corner to the Muscera's
//   north-west corner, park (34.3, 466.4)–(31.0, 480.1)); this landmark's paving abuts it there and runs east between
//   the two buildings over the park's footway (94.4, 494.5)–(25.6, 472.9), along Niños' south side to its east gable's
//   apron and the footways' junction (u01: light grey paving, the public toilets in Niños' east end; w03: a paved yard
//   before the east gable). North of Niños is lawn and the park's walk along CdA II (the artes landmark's).
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with one rule of its own: the roof sheets lie clear over their
// slopes and the clerestory glass stands under the upper sheet's overhang.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo, polyDist } from '../kit/geometry'
import type { Box, Canopy, Deck, Hall, Part, Sign, V2, V3 } from '../kit/parts'
import { MUSCERA, NINOS, ORIGIN, type Frame, park, yawZ } from './info'

/** the landmark's groups (the anatomy's parts) */
export type NinosGroup = 'N1' | 'N2' | 'M1' | 'M2' | 'G1'
export const GROUPS: Record<NinosGroup, string> = {
  N1: 'Niños CONARTE: the pale-brick nave, its stepped roof in terracotta sheets, the clerestory band, the east annex',
  N2: "Niños CONARTE's west front and dress: the yellow glazed entrance, the yellow louvres, the sign, the hedge",
  M1: 'the Muscera: the stuccoed two-storey block, its cornice and flat roof',
  M2: "the Muscera's west front and yard: the portal and its letters, the shop's awning, the air-handling units",
  G1: 'the paving between the two and round Niños to its east apron, abutting the Papalote plaza',
}

// ── dimensions (metres) ────────────────────────────────────────────────────────────────────────────────────────────

/** Niños CONARTE: the nave's plan, and its section along v (south +): the eaves, the lower south slope up to the
 *  clerestory's step, the step, the upper slope to the ridge (north of the middle), the north slope down to the eave
 *  (w01, u05, u10, w03; the heights scaled by the entrance box's two storeys, 6.6 m) */
export const NAVE = { length: 61.4, width: 16, eaves: 6, step: { v: 2, foot: 8.4, top: 9.3 }, ridge: { v: -1, y: 10.5 } } as const
/** the Muscera: its plan, the body to the cornice band, the band, the roof's coping */
export const BLOCK = { length: 34, width: 13.7, height: 8.4, cornice: { y0: 7.55, y1: 7.95, out: 0.25 } } as const
/** how far the glazed entrance box stands out of the west gable (w01) */
export const ENTRANCE_OUT = 1.8
/** paving over the ground (10 cm) */
const PAVE = 0.1
/** the roof sheets: 6 cm over the nave's slopes, 12 cm thick, 0.4 m past the eaves and the step, 0.3 m past the gables,
 *  0.1 m past the ridge */
const SHEET_OFF = 0.06
const SHEET_T = 0.12

/** the massing's tints */
const PAINT = {
  brick: '#d4cdbf',
  roof: '#c9795a',
  glass: '#3d4a52',
  yellow: '#f0c419',
  sign: '#ffffff',
  hedge: '#5f8a45',
  stucco: '#efe6d2',
  cornice: '#e2d6bd',
  roofGrey: '#9a9a96',
  portal: '#2c2a2e',
  awning: '#b8322c',
  units: '#d9dbdc',
  paving: '#d3c7b4',
  annex: '#e6e0d4',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── helpers ────────────────────────────────────────────────────────────────────────────────────────────────────────

const P = (pts: V2[]): V2[] => pts.map(park)
/** the nave's section point at v (south +) and height y, as a hall's local x (its x runs along −v: yawLong) */
const sec = (v: number, y: number): V2 => [-v, y]
/** a level box in a frame: u0…u1 along, v0…v1 across, y0…y1 up */
function boxIn(f: Frame, id: string, group: NinosGroup, role: Box['role'], u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): Box {
  const [x, z] = f.at((u0 + u1) / 2, (v0 + v1) / 2)
  return { kind: 'box', id, group, role, at: [x, y0, z], size: [u1 - u0, y1 - y0, v1 - v0], yaw: f.yaw }
}
/** a roof sheet over a slope of the nave from (v0, y0) to (v1, y1), each end carried on along the slope by e0 and e1,
 *  laid SHEET_OFF over it, along the whole length and 0.3 m past both gables */
function sheet(id: string, v0: number, y0: number, v1: number, y1: number, e0: number, e1: number): Canopy {
  const len = Math.hypot(v1 - v0, y1 - y0)
  const [dv, dy] = [(v1 - v0) / len, (y1 - y0) / len]
  // the slope's normal, pointing up
  const [nv, ny] = dv > 0 ? [-dy, dv] : [dy, -dv]
  const up = SHEET_OFF + SHEET_T
  const a: V2 = [v0 - dv * e0 + nv * up, y0 - dy * e0 + ny * up]
  const b: V2 = [v1 + dv * e1 + nv * up, y1 + dy * e1 + ny * up]
  const L = NAVE.length / 2 + 0.3
  const c = (u: number, [v, y]: V2): V3 => NINOS.at3(u, y, v)
  return paint({ kind: 'canopy', id, group: 'N1', role: 'rust', corners: [c(-L, a), c(-L, b), c(L, b), c(L, a)], thick: SHEET_T, posts: false }, PAINT.roof)
}

// ── N1 · Niños CONARTE: the nave ──────────────────────────────────────────────────────────────────────────────────

function nave(): Part[] {
  const h = NAVE.width / 2
  const { eaves, step, ridge } = NAVE
  const [cx, cz] = NINOS.centre
  const hall: Hall = paint(
    {
      kind: 'hall', id: 'ninos', group: 'N1', role: 'white', at: [cx, cz], yaw: NINOS.yawLong, length: NAVE.length, width: NAVE.width, eaves, ridge: ridge.y,
      section: [sec(h, 0), sec(-h, 0), sec(-h, eaves), sec(ridge.v, ridge.y), sec(step.v, step.top), sec(step.v, step.foot), sec(h, eaves)],
    },
    PAINT.brick,
  )
  const out: Part[] = [
    hall,
    // the north slope, eave to ridge; the upper south slope, over the clerestory (its overhang shading the glass) to the
    // ridge; the lower south slope, eave to the step's foot
    sheet('ninos-roof-n', -h, eaves, ridge.v, ridge.y, 0.4, 0.1),
    sheet('ninos-roof-up', step.v, step.top, ridge.v, ridge.y, 0.4, 0.1),
    sheet('ninos-roof-low', h, eaves, step.v, step.foot, 0.4, 0),
  ]
  // the clerestory: a dark glass band on the step's face, from over the lower sheet to under the upper one, standing 6 cm
  // proud of the step (u10, w03)
  const L = NAVE.length / 2 - 0.4
  out.push(paint(boxIn(NINOS, 'ninos-clerestory', 'N1', 'glass', -L, L, step.v - 0.04, step.v + 0.1, step.foot + SHEET_OFF + SHEET_T + 0.06, step.top - 0.06), PAINT.glass))
  // the annex at the east gable's south corner (w03: a narrow gabled bay standing out of the gable; the satellite's
  // little brown roof): 0.3 m into the gable wall, its south face 0.2 m in from the nave's, its ridge (along u) under
  // the nave's lower sheet where it meets the gable
  const annexDepth = 2.6
  const annexWidth = 3.4
  const [ax, az] = NINOS.at(NAVE.length / 2 + annexDepth / 2 - 0.3, h - 0.2 - annexWidth / 2)
  out.push(paint({ kind: 'hall', id: 'ninos-annex', group: 'N1', role: 'white', at: [ax, az], yaw: NINOS.yawLong, length: annexDepth + 0.3, width: annexWidth, eaves: 5.4, ridge: 6.6 } satisfies Hall, PAINT.annex))
  return out
}

// ── N2 · Niños CONARTE: the west front and its dress ─────────────────────────────────────────────────────────────

function front(): Part[] {
  const W = -NAVE.length / 2
  const h = NAVE.width / 2
  const out: Part[] = []
  // the glazed entrance box (w01: two storeys of glass in a yellow frame, 5.4 m wide, a little north of the middle,
  // standing 1.8 m out on the Papalote's plaza, its side glazing showing): its glass 0.1 m proud of its frame's front, the frame wider and taller round it; both 0.3 m
  // into the gable
  const vc = -2.2
  out.push(paint(boxIn(NINOS, 'ninos-entrance', 'N2', 'glass', W - ENTRANCE_OUT, W + 0.3, vc - 2.55, vc + 2.55, 0, 6.35), PAINT.glass))
  out.push(paint(boxIn(NINOS, 'ninos-entrance-frame', 'N2', 'accent', W - ENTRANCE_OUT + 0.1, W + 0.3, vc - 2.75, vc + 2.75, 0, 6.6), PAINT.yellow))
  // the yellow louvre panels, 0.1 m proud of their wall (their backs 0.05 m in): either side of the entrance on the
  // gable (w01), over the first three bays of the south side (u10) and the first bay of the north side (u05)
  const gable = (id: string, v0: number, v1: number) => paint(boxIn(NINOS, id, 'N2', 'accent', W - 0.1, W + 0.05, v0, v1, 1.2, 5.6), PAINT.yellow)
  out.push(gable('louvre-w-n', -7.2, -5.15), gable('louvre-w-s', 1.2, 6.7))
  const side = (id: string, u: number, k: 1 | -1) => paint(boxIn(NINOS, id, 'N2', 'accent', u - 1.3, u + 1.3, k > 0 ? h - 0.05 : -h - 0.1, k > 0 ? h + 0.1 : -h + 0.05, 1.3, 5.0), PAINT.yellow)
  out.push(side('louvre-s-1', W + 3.6, 1), side('louvre-s-2', W + 8.4, 1), side('louvre-s-3', W + 13.2, 1), side('louvre-n-1', W + 3.6, -1))
  // the sign high on the gable, facing west: "NIÑOS CONARTE" and its coloured shapes (w01)
  const [sx, sz] = NINOS.at(W, -1.3)
  out.push(paint({ kind: 'sign', id: 'ninos-sign', group: 'N2', role: 'white', text: 'NIÑOS CONARTE', at: [sx, 7.45, sz], yaw: yawZ([-NINOS.u[0], -NINOS.u[1]]), size: [5.2, 1.5] } satisfies Sign, PAINT.sign))
  // the hedge along the south side's west half (u10), on the paving
  out.push(paint(boxIn(NINOS, 'ninos-hedge', 'N2', 'green', W + 1.5, W + 30, h + 0.15, h + 2.1, 0, 1.0), PAINT.hedge))
  return out
}

// ── M1 · the Muscera: the block ───────────────────────────────────────────────────────────────────────────────────

function block(): Part[] {
  const hu = BLOCK.length / 2
  const hv = BLOCK.width / 2
  const { y0, y1, out: o } = BLOCK.cornice
  return [
    paint(boxIn(MUSCERA, 'muscera', 'M1', 'white', -hu, hu, -hv, hv, 0, BLOCK.height), PAINT.stucco),
    // the cornice band round the top of the upper floor (u05), standing 0.25 m out
    paint(boxIn(MUSCERA, 'muscera-cornice', 'M1', 'white', -hu - o, hu + o, -hv - o, hv + o, y0, y1), PAINT.cornice),
    // the flat roof (the satellite's grey), a slab inside the parapet's coping, 0.16 m over the parapet's top
    paint({ kind: 'deck', id: 'muscera-roof', group: 'M1', role: 'grey', y: BLOCK.height + 0.06, thick: 0.18, rails: false, outline: [MUSCERA.at(-hu + 0.4, -hv + 0.4), MUSCERA.at(hu - 0.4, -hv + 0.4), MUSCERA.at(hu - 0.4, hv - 0.4), MUSCERA.at(-hu + 0.4, hv - 0.4)] } satisfies Deck, PAINT.roofGrey),
  ]
}

// ── M2 · the Muscera: the west front and the yard ────────────────────────────────────────────────────────────────

function museumFront(): Part[] {
  const W = -BLOCK.length / 2
  const hu = BLOCK.length / 2
  const hv = BLOCK.width / 2
  const out: Part[] = []
  // the entrance portal at the west face's south end (u05: a dark box standing out on the walk, the letters over it)
  out.push(paint(boxIn(MUSCERA, 'muscera-portal', 'M2', 'steel', W - 2.4, W + 0.3, 1.0, 6.4, 0, 5.0), PAINT.portal))
  const [sx, sz] = MUSCERA.at(W - 2.4, 3.7)
  out.push(paint({ kind: 'sign', id: 'muscera-sign', group: 'M2', role: 'white', text: 'MUSCERA', at: [sx, 4.0, sz], yaw: yawZ([-MUSCERA.u[0], -MUSCERA.u[1]]), size: [4.6, 1.2] } satisfies Sign, PAINT.sign))
  // the shop's awning under its red band at the west face's north end (u05), carried by the wall it laps into
  const c = (u: number, y: number, v: number) => MUSCERA.at3(u, y, v)
  out.push(paint({ kind: 'canopy', id: 'muscera-awning', group: 'M2', role: 'accent', corners: [c(W + 0.05, 3.25, -5.6), c(W - 1.3, 3.0, -5.6), c(W - 1.3, 3.0, -0.6), c(W + 0.05, 3.25, -0.6)], thick: 0.15, posts: false } satisfies Canopy, PAINT.awning))
  // the air-handling units on the ground along the east end (the satellite's white boxes)
  out.push(paint(boxIn(MUSCERA, 'muscera-units', 'M2', 'grey', hu + 1.2, hu + 3.2, -hv + 1.5, hv - 1.5, 0, 1.8), PAINT.units))
  return out
}

// ── G1 · the paving ───────────────────────────────────────────────────────────────────────────────────────────────

/** the Papalote plaza's edge this paving abuts (park; the Papalote blueprint's east-plaza vertices) */
export const PAPALOTE_EDGE: [V2, V2] = [[34.3, 466.4], [31.0, 480.1]]
/** the park's footways (park.json, park coordinates): between the two buildings (east to west), and the one south of the
 *  Muscera turning north-east through their junction */
const PATH_BETWEEN: [V2, V2] = [[94.4, 494.5], [25.6, 472.9]]
const PATH_SE: [V2, V2] = [[89.7, 497.5], [102.4, 489.4]]
/** the paving tucks 0.5 m under a 3 m path's edge: its own edge 1.0 m past the centreline, on the path's far side */
const TUCK = 1.0

/** the line a → b moved d to its right (looking from a to b, x east, z south: the right is (−dz, dx)) */
function shift([a, b]: [V2, V2], d: number): [V2, V2] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const r: V2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  return [[a[0] + r[0] * d, a[1] + r[1] * d], [b[0] + r[0] * d, b[1] + r[1] * d]]
}
/** where two lines meet */
function meet([a, b]: [V2, V2], [c, d]: [V2, V2]): V2 {
  const r: V2 = [b[0] - a[0], b[1] - a[1]]
  const s: V2 = [d[0] - c[0], d[1] - c[1]]
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / (r[0] * s[1] - r[1] * s[0])
  return [a[0] + r[0] * t, a[1] + r[1] * t]
}
/** a landmark-frame point back in park coordinates */
const toPark = ([x, z]: V2): V2 => [x + ORIGIN[0], z + ORIGIN[1]]
/** a frame's line at u (across v), in park coordinates */
const crossAt = (f: Frame, u: number): [V2, V2] => [toPark(f.at(u, -40)), toPark(f.at(u, 40))]

/** the paving's outline (park): from the Papalote's edge at Niños' south-west corner east under Niños' south wall
 *  (0.3 m in), round under its east gable to the east apron, down to the south-east footway (tucked under it), west
 *  along the footway between the two (tucked under its south edge) to the Muscera's east end, under the Muscera's north
 *  wall (0.3 m in) back to the Papalote's edge at its north-west corner */
export function pavingOutline(): V2[] {
  const hN = NAVE.width / 2
  const uE = NAVE.length / 2
  const hu = BLOCK.length / 2
  const hv = BLOCK.width / 2
  // the footway between, its south edge tucked (the right of east → west is north: tuck to the left, south)
  const between = shift(PATH_BETWEEN, -TUCK)
  // the south-east footway (south-west → north-east; its right is south-east): tucked to its left, the north-west
  const se = shift(PATH_SE, -TUCK)
  const apronE = crossAt(NINOS, uE + 6)
  return [
    PAPALOTE_EDGE[0],
    toPark(NINOS.at(uE - 0.3, hN - 0.3)),
    toPark(NINOS.at(uE - 0.3, -3)),
    toPark(NINOS.at(uE + 6, -3)),
    meet(apronE, se),
    meet(se, between),
    meet(between, crossAt(MUSCERA, hu)),
    toPark(MUSCERA.at(hu, -hv + 0.3)),
    PAPALOTE_EDGE[1],
  ]
}

function paving(): Part[] {
  const outline = P(pavingOutline())
  return [paint({ kind: 'deck', id: 'paving', group: 'G1', role: 'concrete', y: PAVE, thick: PAVE, rails: false, outline } satisfies Deck, PAINT.paving)]
}

export const PARTS: Part[] = [...nave(), ...front(), ...block(), ...museumFront(), ...paving()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

/** the nave's roof sheets lie clear over their slopes (none dips into the hall: a sheet's middle line stands 2–20 cm
 *  over the roof under it) and the clerestory glass stands under the upper sheet's overhang (inside its plan, under it)
 *  and over the lower sheet */
export function roofSheets(parts: Part[]): string[] {
  const out: string[] = []
  const hall = parts.find((p): p is Hall => p.kind === 'hall' && p.id === 'ninos')
  if (!hall) return ['roof: the nave is missing']
  for (const id of ['ninos-roof-n', 'ninos-roof-up', 'ninos-roof-low']) {
    const s = parts.find((p): p is Canopy => p.kind === 'canopy' && p.id === id)
    if (!s) {
      out.push(`roof: ${id} is missing`)
      continue
    }
    // the sheet's underside along its middle (u = 0), at a quarter, a half and three quarters across
    const [a, b, , d] = s.corners
    for (const t of [0.25, 0.5, 0.75]) {
      const q: V3 = [(a[0] + d[0]) / 2 + (b[0] - a[0]) * t, (a[1] + d[1]) / 2 + (b[1] - a[1]) * t - SHEET_T, (a[2] + d[2]) / 2 + (b[2] - a[2]) * t]
      const gap = distanceTo(hall, q)
      if (gap < 0.02 || gap > 0.2) {
        out.push(`roof: ${id} stands ${gap.toFixed(2)} m off the nave at ${t * 100}% across (2–20 cm)`)
        break
      }
    }
  }
  const glass = parts.find((p): p is Box => p.kind === 'box' && p.id === 'ninos-clerestory')
  const upper = parts.find((p): p is Canopy => p.kind === 'canopy' && p.id === 'ninos-roof-up')
  const lower = parts.find((p): p is Canopy => p.kind === 'canopy' && p.id === 'ninos-roof-low')
  if (!glass || !upper || !lower) return [...out, 'roof: the clerestory or its sheets are missing']
  // the glass's outer face (south) at its top and its foot, at the nave's middle
  const top: V3 = [glass.at[0] + NINOS.v[0] * 0.06, glass.at[1] + glass.size[1], glass.at[2] + NINOS.v[1] * 0.06]
  const outline = (s: Canopy): V2[] => s.corners.map(([x, , z]): V2 => [x, z])
  const lowY = (s: Canopy) => Math.min(...s.corners.map((c) => c[1]))
  if (polyDist(outline(upper), top[0], top[2]) > -0.2) out.push("roof: the clerestory's glass isn't under the upper sheet's overhang (0.2 m or more in)")
  if (glass.at[1] < Math.max(...lower.corners.map((c) => c[1])) - 0.01) out.push('roof: the clerestory glass starts under the lower sheet')
  if (top[1] > lowY(upper) - SHEET_T + 0.01 + 0.3) out.push("roof: the clerestory glass reaches over the upper sheet's eave")
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'ninos', 'ninos-roof-n', 'ninos-roof-up', 'ninos-roof-low', 'ninos-clerestory', 'ninos-annex',
  'ninos-entrance', 'ninos-entrance-frame', 'louvre-w-n', 'louvre-w-s', 'ninos-sign',
  'muscera', 'muscera-cornice', 'muscera-roof', 'muscera-portal', 'muscera-sign',
  'paving',
]

/** the landmark's spec for the kit's checkBlueprint: all five groups, its site (the east apron to the Papalote's edge,
 *  the CdA II walk to the south-east footway), its own rule, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-40, 52], z: [-32, 36] },
  crossings: [],
  rules: [roofSheets],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
