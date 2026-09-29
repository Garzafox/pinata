// PROTOTYPE — Nave Lewis's blueprint: the nave, the Domo and their plazas as plain, typed data (no three.js), every part
// of docs/reference/places/fundidora/nave-lewis-anatomy.md the user asked for, laid out at real scale for its styles to
// build on. Tier L, walked round only: the hall and its annexes are solid; the plazas, paths, forum, porch and aprons
// are walkable. Metres; the origin is OSM way 345533998's centroid, ground at y = 0, north −z, east +x.
//
// ORIENTATION, and the evidence for it
// - The nave runs 17.5° off east–west (its south wall, OSM vertices 0 → 1, bears 107.5°), so everything here is laid out
//   in the nave's frame (./info.ts N, P): u along the nave toward the east gable (ESE), v across it toward the north side
//   (NNE). The hall is OSM's 244 × 39 m main block, u −124.7…119.2, v −17.6…21.
// - The SOUTH side is the entrance side: the site plan's "Acceso principal" at 45% of the length from the west (u ≈ −15),
//   the OSM fountain (the globe's pool) at (−33, −24) in front of it; the photos of the globe and the glass box look
//   north-east at it. The NORTH side faces the garden (193 m off, straight across the Domo): OSM's Domo circle (centre
//   (−8.5, 44.1), 22.8 m across) and its link (u −18.4…−0.6), the site plan's IMAX on a lobe bulging north.
// - The section is a symmetric gable, not lopsided (the user: "the roof is an isosceles triangle"; the site plan's
//   orange roof band, 23.6 m of the 39 m, a dark north half against a light south half; the west gable's pale triangle
//   in aerial-from-west-close.webp, its apex over the middle of the band): the high shed from the south wall to the
//   clerestory's face, its eaves 11 m both sides and its ridge 17.2 m on its centre line. North of it the aisle is a
//   lean-to (the aerials' long dark plain slope): from 9.2 m against the high shed's north wall, under a clerestory
//   band of glass (the aerials' pale line), down to a 5.5 m eave on slender columns, the glass wall set back 3.5 m
//   under it (domo-tubes-fountain.webp).
// - Along the length the high roof alternates (the user: "the roofs alternate through the length"): 16 segments of
//   15.2 m, counted off aerial-from-west-close.webp and -cerro.png, where every other panel stands proud of its
//   neighbours with a dark riser at each end and casts a wedge of shadow on the next (the site plan's 8 bays are the
//   pairs). The low ones (the first at the west gable) have the 11 m eaves; the raised ones are the same gable lifted
//   1.2 m, their sheets lapping 0.4 m over their neighbours, the step between glazed (east-gable-einstein.webp: the
//   raised end over glass at the east gable). A white cap runs along the ridge and a white fascia along the eaves.
// - The three entrance boxes of 2007 are glass under a W-braced bronze mesh crown and a low rust roof: the main one at
//   the south middle (not in OSM's outline), the west one on OSM's bump on the west gable's south half, the east one on
//   OSM's south-east block, flush with the east gable (east-gable-einstein.webp: at the gable's south corner).
// - The Domo: 21 m across and 18 m high (El Norte), its mirror-steel geodesic sphere meeting the ground directly (the
//   user: no plinth); two silver tubes, stacked, run from a rust-gabled landing block on the north wall into its south
//   side (domo-and-tubes-storm.png, domo-tubes-fountain.webp); the block's face is set 9 m short of the sphere.
// - The NW annex is OSM's 25 × 19 m block (brick, a rust roof whose ridge runs north–south, two ochre doors on its west
//   face: the aerials). Pabellón 2 is OSM's south block in the east half. The Lewis chimney (OSM node 3521729088) at its
//   east end, where OSM's outline wraps it, is the chimneys' landmark's (../chimeneas/blueprint.ts LEWIS, at the same
//   spot), so it isn't here, nor the walled yard that was guessed round it.
// - The ground: the south plaza with the globe in its pool, bollards, the "1" totem, topiary pots and the red-brown
//   paving in front of the main box; the north lobe round the Domo, the Domo on a ring of lawn; north of the nave's
//   east half the fountain (measured off fountain-satellite.webp and OSM's footways round it): a long pool parallel to
//   the nave, a pale platform along its middle from 54 m in, out over its weir and low channel to a dark grey ramp down
//   to the plaza, a blue-and-white tiled panel at its west end, white stone pillars (square posts with cube caps, of
//   varying heights) in rows round its rims, on the platform and in a dense block between the ramp and the nave, low
//   stone benches between some (fountain-pillars-*.png), the rust stone disc beyond its north rim, a lawn strip with
//   trees and a hedge between it and the nave, a lawn to its north; the north-west plaza; lawn strips along the north
//   porch, hedge beds at the west entrance and the east
//   gable, the lawn west of the globe (its trees are the park's); round slatted corten bins; the paths (the main
//   approach up from the south on u ≈ −10, an east–west walk, the Maestranza path along the east gable); the round
//   Foro al aire libre to the south-east (site plan).
// - The massing's tints (each part's `paint`, finer than its role): the terracotta roof sheets against their white
//   fascia, the pale grey wall panels against the dark curtain glass, brick on the annex, corten on the globe, the
//   bollards, the totem and the bins, the bronze mesh crowns, the silver Domo, concrete paving against the red-brown
//   paving and the grass.
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with Nave Lewis's own rules: the high shed's segments tile it gable to
// gable, symmetric and alternating, both tubes land in the block and the Domo, the clerestory glass stops 6 cm short of
// the roofs round it; the pools' water sits 6 cm under its rims and no two floors overlap flush.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { boundsOf, distanceTo } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Role, V2, V3, Vessel, Wall } from '../kit/parts'
import { HALL_U, HALL_V, N, P, UV, YAW_U } from './info'

/** Nave Lewis's groups (the anatomy's parts, as the brief groups them) */
export type NLGroup = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8'
export const GROUPS: Record<NLGroup, string> = {
  P1: "the nave's high shed in segments, its lean-to aisle and porch, its glazing",
  P2: "the high shed's alternating roof, its risers, ridge cap, fascia and the clerestory band",
  P3: 'the three entrance boxes, their mesh crowns, the sign and the banners',
  P4: 'Pabellón 2, the NW annex, the glass box',
  P5: 'the Domo, its two tubes and their landing block',
  P6: 'the globe and its pool, the long fountain with its raised platform and ramp, its weir, its tiled panel and its pillars, the stone disc',
  P7: 'the plazas, the red paving, the lawns and hedge beds, the paths and the Foro al aire libre',
  P8: 'the street furniture: bollards and chains, the totem, pots, bins, bushes, flagpoles, benches',
}

// ── the nave's dimensions (the nave frame, ./info.ts) ─────────────────────────────────────────────────────────────

/** the gables (u) and the long walls (v): the south wall, the high shed's north wall (the clerestory's face), the north
 *  glass wall, the porch's eave */
export const UW = -124.7
export const UE = 119.2
export const VS = -17.6
export const VM = 6.0
export const VG = 17.5
const VE = 21.0
/** the high shed's symmetric gable: its eaves (both sides) and its ridge, on its centre line */
const EAVE = 11.0
const RIDGE = 17.2
const V_RIDGE = (VS + VM) / 2
/** the lean-to aisle's roof: 9.2 m against the high shed's north wall down to the 5.5 m porch eave */
export const AISLE_HI = 9.2
const AISLE_LO = 5.5
/** the high roof's segments: how many, how much the raised ones stand over the low ones, how far a raised one's sheets
 *  lap over its neighbours (and every end sheet over its gable), how far the sheets run past the eaves */
export const SEGS = 16
const RISE = 1.2
const LAP = 0.4
const OVER = 0.6
/** a sheet sits this far over the roof under it (never flush: ../../../../docs/pinata-buildings.md §2.6) */
const GAP = 0.06
/** the roof sheets' thickness; the ridge cap's */
const SHEET = 0.2
const CAP = 0.12

const SEG = (UE - UW) / SEGS
/** segment k (0 from the west gable) stands raised: every other one, the first low */
export const raised = (k: number) => k % 2 === 1
const lift = (k: number) => (raised(k) ? RISE : 0)
/** the high shed's roof line at v (on past its eaves), lifted by r */
const yRoof = (v: number, r: number) => r + RIDGE - ((RIDGE - EAVE) * Math.abs(v - V_RIDGE)) / (V_RIDGE - VS)
/** the aisle's roof at v */
const yAisle = (v: number) => AISLE_HI - ((AISLE_HI - AISLE_LO) * (v - VM)) / (VE - VM)

/** the massing's finer tints (a part's `paint`): what the photos show each part made of */
const PAINT = {
  /** the corrugated roof sheets, terracotta in the sun */
  terracotta: '#c56b3e',
  /** the nave's pale grey wall panels */
  pale: '#dcdfe1',
  /** the curtain walls' and the clerestory's dark glass */
  dark: '#35424c',
  /** the pools' water */
  water: '#7eaac0',
  /** the NW annex's brick */
  brick: '#98503a',
  /** corten: the globe, the bollards, the totem, the bins, the disc */
  corten: '#7b4429',
  /** the entrance crowns' perforated bronze mesh */
  bronze: '#6e5339',
  /** the Domo and its tubes: bright mirror steel */
  silver: '#f1f4f7',
  /** the entrance plazas' red-brown paving */
  redPave: '#a85c4b',
  grass: '#7aa653',
  hedge: '#4c7b3b',
  /** the granite benches */
  granite: '#b8b1a6',
  /** the fountain's white stone pillars, its pale platform, its dark grey ramp, the tiled panel's white and navy */
  stone: '#f2efe8',
  platform: '#e2ddd2',
  ramp: '#6c6f72',
  tile: '#e9eff6',
  navy: '#262f5c',
} as const
/** how polished the Domo's mirror steel is (the massing's glint) */
const SHINE = 0.8
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders in the nave frame ────────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1, h tall */
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
/** a hall on u0…u1 × v0…v1, its length along u (or along v), a gable (or its own section, x = v from its middle) */
function hall(id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, along: 'u' | 'v', eaves: number, ridge: number, section?: V2[]): Hall {
  const [lu, lv] = [Math.abs(u1 - u0), Math.abs(v1 - v0)]
  return {
    kind: 'hall', id, group, role, at: P((u0 + u1) / 2, (v0 + v1) / 2), yaw: along === 'u' ? HALL_U : HALL_V,
    length: along === 'u' ? lu : lv, width: along === 'u' ? lv : lu, eaves, ridge, ...(section ? { section } : {}),
  }
}
/** a wall on the ground from (u0, v0) to (u1, v1) */
const wall = (id: string, group: Group, role: Role, u0: number, v0: number, u1: number, v1: number, height: number, thick: number): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
/** a floor on the ground: its top at y, solid down to the ground */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number): Deck => ({
  kind: 'deck', id, group, role, y, thick: y, rails: false, outline: outline.map(([u, v]) => P(u, v)),
})
const rectUV = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
/** a roof sheet (or any card) on four world corners */
const sheet = (id: string, group: Group, role: Role, corners: [V3, V3, V3, V3], thick: number): Canopy => ({
  kind: 'canopy', id, group, role, corners, thick, posts: false,
})
/** a point lifted by dy */
const add3 = (q: V3, dy: number): V3 => [q[0], q[1] + dy, q[2]]
/** a lathe standing (or laid on `axis`) at `at` */
const lathe = (id: string, group: Group, role: Role, at: V3, profile: [number, number][], sides: number, extra: Partial<Vessel> = {}): Vessel => ({
  kind: 'vessel', id, group, role, at, profile, sides, ...extra,
})
/** an arc of points round (cu, cv), radii ru × rv, from angle a0 to a1 (rad, from +u toward +v) */
const arc = (cu: number, cv: number, ru: number, rv: number, a0: number, a1: number, n: number): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + ((a1 - a0) * k) / n
    return [cu + ru * Math.cos(a), cv + rv * Math.sin(a)] as V2
  })

/**
 * A gable roof of two sheets sitting GAP over a hall's own roof, running `over` past its eaves and gables: in the hall's
 * frame, each sheet from an eave to the ridge.
 */
function roofOn(h: Hall, id: string, role: Role, over: number, thick: number): Canopy[] {
  const c = Math.cos(h.yaw)
  const s = Math.sin(h.yaw)
  const W = (x: number, y: number, z: number): V3 => [h.at[0] + x * c + z * s, y, h.at[1] - x * s + z * c]
  const half = h.width / 2
  const m = (h.ridge - h.eaves) / half
  const L = h.length / 2 + over
  const lift = GAP + thick
  return [1, -1].map((k) =>
    paint(sheet(`${id}-${k > 0 ? 'a' : 'b'}`, h.group, role, [W(k * (half + over), h.eaves - m * over + lift, -L), W(k * (half + over), h.eaves - m * over + lift, L), W(0, h.ridge + lift, L), W(0, h.ridge + lift, -L)], thick), PAINT.terracotta),
  )
}

// ── P1 · the nave's high shed, its lean-to aisle and porch, its glazing ─────────────────────────────────────────

/** how far the porch's sheets run back under the aisle's, and how far under the aisle's their tops lie */
const PORCH_LAP = 0.15
const PORCH_DROP = 0.05
/** the porch's runs along the north side (u), where no block stands against the wall */
const PORCH: [number, number][] = [
  [UW, -116.6],
  [-91.2, -18.4],
  [9.4, UE],
]

function shell(): Part[] {
  const g = 'P1'
  const va = (VM + VG) / 2
  const parts: Part[] = []
  // the high shed: a symmetric gable from the south wall to the clerestory's face, in segments, every other one raised
  for (let k = 0; k < SEGS; k++) {
    const [u0, u1] = [UW + k * SEG, UW + (k + 1) * SEG]
    parts.push(paint(hall(`nave-${k + 1}`, g, 'grey', [u0, VS, u1, VM], 'u', EAVE + lift(k), RIDGE + lift(k)), PAINT.pale))
  }
  // the lean-to aisle: from 9.2 m against the high shed's north wall down to the glass wall set back under the porch
  parts.push(paint(hall('nave-aisle', g, 'grey', [UW, VM, UE, VG], 'u', yAisle(VG), AISLE_HI, [[VM - va, 0], [VG - va, 0], [VG - va, yAisle(VG)], [VM - va, AISLE_HI]]), PAINT.pale))
  // the aisle's rust roof, GAP over it, one sheet to two segments; the porch's sheets carry on down to the eave where
  // no block stands, on slender columns, lapping PORCH_LAP under the aisle's sheets (their tops PORCH_DROP under the
  // aisle's, so no two sheets' edges or faces meet flush: ../../../../docs/pinata-buildings.md §2.6)
  const y = (v: number) => yAisle(v) + GAP + SHEET
  const yp = (v: number) => y(v) - PORCH_DROP
  for (let k = 0; k < SEGS / 2; k++) {
    const [u0, u1] = [UW + 2 * k * SEG, UW + 2 * (k + 1) * SEG]
    parts.push(paint(sheet(`aisle-roof-${k + 1}`, g, 'rust', [N(u0, y(VM), VM), N(u1, y(VM), VM), N(u1, y(VG), VG), N(u0, y(VG), VG)], SHEET), PAINT.terracotta))
  }
  let n = 0
  let col = 0
  const VCOL = VE - 0.4
  for (const [a, b] of PORCH) {
    const pieces = Math.max(1, Math.round((b - a) / 20))
    for (let k = 0; k < pieces; k++) {
      const [u0, u1] = [a + ((b - a) * k) / pieces, a + ((b - a) * (k + 1)) / pieces]
      const v0 = VG - PORCH_LAP
      parts.push(paint(sheet(`porch-roof-${++n}`, g, 'rust', [N(u0, yp(v0), v0), N(u1, yp(v0), v0), N(u1, yp(VE), VE), N(u0, yp(VE), VE)], SHEET), PAINT.terracotta))
    }
    // columns about every 6.5 m, under the eave, a little in from the run's ends
    const cols = Math.max(1, Math.round((b - a) / 6.5))
    for (let k = 0; k <= cols; k++) {
      const u = a + 0.4 + ((b - a - 0.8) * k) / cols
      parts.push({ kind: 'beam', id: `porch-column-${++col}`, group: g, role: 'steel', from: N(u, 0, VCOL), to: N(u, yAisle(VCOL) + GAP - PORCH_DROP, VCOL), width: 0.3, depth: 0.3 })
    }
  }
  // the glazing: the south wall's glass band (7 m) either side of the entrance box and in the notch, the north glass
  // wall under the porch, both gables' bands (the west one either side of its entrance box); each 0.3 m proud
  const glass = (id: string, r: R4, h: number) => parts.push(paint(box(id, g, 'glass', r, 0, h), PAINT.dark))
  glass('glass-s-1', [UW, VS - 0.3, -26, VS], 7)
  glass('glass-s-2', [-4, VS - 0.3, 29.6, VS], 7)
  glass('glass-s-3', [87.8, VS - 0.3, 97.6, VS], 7)
  glass('glass-n-1', [UW, VG, -116.6, VG + 0.3], 6.2)
  glass('glass-n-2', [-91.2, VG, -18.4, VG + 0.3], 6.2)
  glass('glass-n-3', [9.4, VG, UE, VG + 0.3], 6.2)
  glass('glass-w-1', [UW - 0.3, VS, UW, -11.6], 7)
  glass('glass-w-2', [UW - 0.3, 4.1, UW, VG], 7)
  glass('glass-e', [UE, VS, UE + 0.3, VG], 7)
  return parts
}

// ── P2 · the high shed's alternating roof, its risers, ridge cap and fascia, and the clerestory band ─────────────

/**
 * The high roof, segment by segment: two terracotta sheets (south and north), GAP over the segment's gable and OVER past
 * its eaves. A raised one's sheets lap LAP over its low neighbours (their sheets run on 0.3 m into its body, so no sheet
 * ends flush on its face); the end ones lap over the gables. Where a raised segment stands over a low one, its end is
 * glazed: a dark pane 6 cm off its face, from the low sheets' top up to the raised gable (the aerials' dark risers). A
 * white cap runs along each ridge, and a white fascia board hangs 4 cm off each eave.
 */
function roof(): Part[] {
  const g = 'P2'
  const parts: Part[] = []
  const top = (u: number, v: number, r: number) => N(u, yRoof(v, r) + GAP + SHEET, v)
  for (let k = 0; k < SEGS; k++) {
    const [u0, u1] = [UW + k * SEG, UW + (k + 1) * SEG]
    const r = lift(k)
    // how far the sheets run past each end: over a gable or a low neighbour when raised, into a raised neighbour when low
    const past = (end: 0 | 1) => {
      const next = end ? k + 1 : k - 1
      if (next < 0 || next >= SEGS) return LAP
      return raised(k) ? LAP : 0.3
    }
    const [a, b] = [u0 - past(0), u1 + past(1)]
    const vs = VS - OVER
    const vn = VM + OVER
    parts.push(paint(sheet(`roof-${k + 1}-s`, g, 'rust', [top(a, vs, r), top(b, vs, r), top(b, V_RIDGE, r), top(a, V_RIDGE, r)], SHEET), PAINT.terracotta))
    parts.push(paint(sheet(`roof-${k + 1}-n`, g, 'rust', [top(a, V_RIDGE, r), top(b, V_RIDGE, r), top(b, vn, r), top(a, vn, r)], SHEET), PAINT.terracotta))
    // the ridge's white cap, GAP over the sheets, 0.6 m down each side
    const cap = (v: number) => add3(top(0, v, r), GAP + CAP)
    for (const [side, v] of [['s', V_RIDGE - 0.6], ['n', V_RIDGE + 0.6]] as const) {
      const [c0, c1] = [cap(v), cap(V_RIDGE)]
      parts.push(sheet(`ridge-${k + 1}-${side}`, g, 'white', [N(a, c0[1], v), N(b, c0[1], v), N(b, c1[1], V_RIDGE), N(a, c1[1], V_RIDGE)], CAP))
    }
    // the white fascia boards, 4 cm off the sheets' eave edges, fixed to them: from 0.1 m under their top to a lip
    // 0.25 m over it (the aerials' white eave lines)
    for (const [side, v, out] of [['s', vs, -0.04], ['n', vn, 0.04]] as const) {
      const yt = top(0, v, r)[1]
      parts.push(sheet(`fascia-${k + 1}-${side}`, g, 'white', [N(a, yt + 0.25, v + out), N(b, yt + 0.25, v + out), N(b, yt - 0.1, v + out), N(a, yt - 0.1, v + out)], 0))
    }
    // the clerestory: the north-facing glass band on the high shed's face, over the aisle's sheets (GAP clear) and
    // under the high sheets' overhang (GAP clear)
    const bottom = yAisle(VM) + GAP + SHEET + GAP
    // (its top edge 3 cm under the roof line there: GAP square to the sloping sheet)
    parts.push(paint(box(`clerestory-${k + 1}`, g, 'glass', [u0, VM, u1, VM + 0.3], bottom, yRoof(VM + 0.3, r) - 0.03 - bottom), PAINT.dark))
  }
  // the risers: at each step, on the low segment's side, 6 cm off the raised one's gable, from the low sheets' top up to
  // the raised gable (under the raised sheets' lap, GAP clear)
  for (let k = 0; k + 1 < SEGS; k++) {
    const u = UW + (k + 1) * SEG + (raised(k) ? 0.06 : -0.06)
    for (const [side, v0, v1] of [['s', VS, V_RIDGE], ['n', V_RIDGE, VM]] as const) {
      const lo = (v: number) => N(u, yRoof(v, 0) + GAP + SHEET, v)
      const hi = (v: number) => N(u, yRoof(v, RISE), v)
      parts.push(paint(sheet(`riser-${k + 1}-${side}`, g, 'glass', [lo(v0), lo(v1), hi(v1), hi(v0)], 0), PAINT.dark))
    }
  }
  return parts
}

// ── P3 · the entrance boxes, their crowns, the sign and the banners ──────────────────────────────────────────────

/** the entrance boxes' glass height, the crown's band (its bottom to the box's top) and the crown's stand-off */
const BOX_H = 12.5
const CROWN = 4.5
const CROWN_OFF = 0.3
/** how far the roof slab runs out past a crown's centre line: over the crown's outer face (the styles' frames and
 *  chords reach 0.25–0.32 m out) with a lip */
const CROWN_ROOF = 0.36

/**
 * An entrance box: glass on u0…u1 × v0…v1, BOX_H tall; round its upper CROWN m a W-braced mesh crown (a lattice 0.4 m
 * thick, CROWN_OFF out from the glass) on the faces it names (the nave's wall closes the others); a low rust roof slab
 * over it all.
 */
function entrance(key: string, [u0, v0, u1, v1]: R4, faces: ('s' | 'n' | 'w' | 'e')[]): Part[] {
  const g = 'P3'
  const parts: Part[] = [paint(box(`entrance-${key}`, g, 'glass', [u0, v0, u1, v1], 0, BOX_H), PAINT.dark)]
  const yc = BOX_H - CROWN / 2
  const [a0, a1, b0, b1] = [u0 - CROWN_OFF, u1 + CROWN_OFF, v0 - CROWN_OFF, v1 + CROWN_OFF]
  const run: Record<string, [V3, V3]> = {
    s: [N(a0, yc, b0), N(a1, yc, b0)],
    n: [N(a0, yc, b1), N(a1, yc, b1)],
    w: [N(a0, yc, faces.includes('s') ? b0 : v0), N(a0, yc, faces.includes('n') ? b1 : v1)],
    e: [N(a1, yc, faces.includes('s') ? b0 : v0), N(a1, yc, faces.includes('n') ? b1 : v1)],
  }
  for (const f of faces) parts.push({ kind: 'truss', id: `crown-${key}-${f}`, group: g, role: 'steel', paint: PAINT.bronze, from: run[f]![0], to: run[f]![1], width: 0.4, depth: CROWN })
  const [ra0, ra1] = [faces.includes('w') ? a0 - CROWN_ROOF : a0 - 0.1, faces.includes('e') ? a1 + CROWN_ROOF : a1 + 0.1]
  const [rb0, rb1] = [faces.includes('s') ? b0 - CROWN_ROOF : v0, faces.includes('n') ? b1 + CROWN_ROOF : v1]
  parts.push(paint(box(`entrance-${key}-roof`, g, 'rust', [ra0, rb0, ra1, rb1], BOX_H, 0.5), PAINT.terracotta))
  return parts
}

function entrances(): Part[] {
  const g = 'P3'
  const S0: R4 = [-26, VS - 7.2, -4, VS]
  const parts: Part[] = [
    // the main entrance, at the south middle (Acceso principal)
    ...entrance('s', S0, ['s', 'w', 'e']),
    // the west one, on OSM's bump on the west gable's south half (Acceso por Blvd. Acero)
    ...entrance('w', [-130.5, -11.6, UW, 4.1], ['w', 's', 'n']),
    // the east one, OSM's south-east block, flush with the east gable (Acceso por Maestranza)
    ...entrance('e', [97.6, -36.2, UE, VS], ['s', 'e', 'w']),
  ]
  // the name sign over the main doors, just under the crown, its back flush on the glass (the user asked for it; the
  // real building has none), facing south
  parts.push({ kind: 'sign', id: 'sign', group: g, role: 'white', text: 'NAVE LEWIS', at: N(-15, 6.9, S0[1]), yaw: YAW_U, size: [12, 1.4] })
  // the exhibition banners: two totems on the main box's front, either side of the sign (Teotihuacan), two on the east
  // box's east face (Einstein), each hanging from a rod 0.12 m proud of the glass
  parts.push({ kind: 'flags', id: 'banners-s', group: g, role: 'accent', from: N(-24.6, 7.9, S0[1] - 0.12), to: N(-5.4, 7.9, S0[1] - 0.12), count: 2, size: [1.6, 7.2] })
  parts.push({ kind: 'flags', id: 'banners-e', group: g, role: 'accent', from: N(UE + 0.12, 7.9, -34.6), to: N(UE + 0.12, 7.9, -26.5), count: 2, size: [2.2, 7.2] })
  return parts
}

// ── P4 · Pabellón 2, the NW annex, the glass box ─────────────────────────────────────────────────────────────────

function annexes(): Part[] {
  const g = 'P4'
  const pab = paint(hall('pabellon-2', g, 'grey', [29.6, -31.6, 72.5, VS], 'u', 7, 9.5), PAINT.pale)
  const annex = paint(hall('annex', g, 'rust', [-116.6, VG, -91.2, 40.9], 'v', 5.5, 8.5), PAINT.brick)
  const parts: Part[] = [pab, ...roofOn(pab, 'pabellon-2-roof', 'rust', 0.4, 0.2), annex, ...roofOn(annex, 'annex-roof', 'rust', 0.4, 0.2)]
  // Pabellón 2's two small gabled porches on its south face (the site plan's bumps)
  for (const [k, u] of [[1, 41], [2, 61]] as const) {
    const p = paint(hall(`pabellon-2-porch-${k}`, g, 'grey', [u - 3, -35, u + 3, -31.6], 'v', 4, 5.5), PAINT.pale)
    parts.push(p, ...roofOn(p, `pabellon-2-porch-${k}-roof`, 'rust', 0.3, 0.15))
  }
  // the annex's two tall ochre doors on its west face, 0.15 m proud
  for (const [k, v] of [[1, 24.6], [2, 33.8]] as const) parts.push(box(`annex-door-${k}`, g, 'accent', [-116.75, v - 1.7, -116.6, v + 1.7], 0, 4.8))
  // the flat-roofed dark glass box beside the tubes' landing block
  parts.push(paint(box('glass-box', g, 'glass', [-0.6, VG, 9.4, 24], 0, 9.2), PAINT.dark), paint(box('glass-box-roof', g, 'rust', [-0.6, VG, 9.7, 24.3], 9.2, 0.4), PAINT.terracotta))
  // (the Lewis chimney at Pabellón 2's east end, and the yard walls guessed round it, are the chimneys' landmark's:
  // ../chimeneas/blueprint.ts LEWIS)
  return parts
}

// ── P5 · the Domo, its tubes and their landing block ─────────────────────────────────────────────────────────────

/** the Domo's centre (u, v), its sphere's radius and its centre's height (18 m to the top; cut by the ground) */
export const DOMO: V2 = [-8.5, 44.1]
const R_DOMO = 10.8
const Y_DOMO = 7.2
/** the sphere's facets: its sides, and its courses from the ground to the top (~1.9 m triangles, as the photos') */
const DOMO_SIDES = 36
const DOMO_COURSES = 14
/** the tubes' radius, the lower one's axis height, the gap between them, where they start (in the block) and their u */
const R_TUBE = 1.65
const TUBE_U = -8.5
const TUBE_V0 = 24
/** the gap between the tubes; the saddles in it (their v), each [across, along, how far it sinks into each tube] */
const TUBE_GAP = 0.1
const SADDLES = [26.6, 29.6, 32.6]
const SADDLE: [number, number, number] = [1.4, 0.35, 0.25]

function domo(): Part[] {
  const g = 'P5'
  const at = N(DOMO[0], 0, DOMO[1])
  // the sphere, cut where it meets the ground: a lathe whose every other course is turned half a facet, so it reads
  // as the geodesic's triangles, in bright silver
  const sphere: [number, number][] = [[0, 0]]
  const a0 = Math.asin(-Y_DOMO / R_DOMO)
  for (let k = 0; k <= DOMO_COURSES; k++) {
    const a = a0 + ((Math.PI / 2 - a0) * k) / DOMO_COURSES
    sphere.push([Math.max(0, R_DOMO * Math.cos(a)), Y_DOMO + R_DOMO * Math.sin(a)])
  }
  const block = hall('landing-block', g, 'glass', [-18.4, VG, -0.6, 25], 'v', 6.5, 9)
  // the tubes: laid along v, capsule-ended, from 1 m inside the block's north face into the sphere (the lower on the
  // ground, the upper resting on it)
  const capsule = (L: number): [number, number][] => [[0, 0], [1.1, 0.15], [1.5, 0.6], [R_TUBE, 1.3], [R_TUBE, L - 1.3], [1.5, L - 0.6], [1.1, L - 0.15], [0, L]]
  const axis = N(0, 0, 1)
  const yUp = 2 * R_TUBE + TUBE_GAP + R_TUBE
  const vIn = (y: number, r: number) => DOMO[1] - Math.sqrt(r * r - y * y)
  return [
    lathe('domo', g, 'bluegrey', at, sphere, DOMO_SIDES, { stagger: true, paint: PAINT.silver, shine: SHINE }),
    paint(block, PAINT.dark),
    ...roofOn(block, 'landing-roof', 'rust', 0.3, 0.2),
    lathe('tube-lower', g, 'bluegrey', N(TUBE_U, R_TUBE, TUBE_V0), capsule(vIn(R_TUBE - Y_DOMO, R_DOMO) + 1.8 - TUBE_V0), 16, { axis, paint: PAINT.silver, shine: SHINE }),
    lathe('tube-upper', g, 'bluegrey', N(TUBE_U, yUp, TUBE_V0), capsule(vIn(yUp - Y_DOMO, R_DOMO) + 1.3 - TUBE_V0), 16, { axis, paint: PAINT.silver, shine: SHINE }),
    // the saddles the upper tube rests on, between the block and the Domo: steel blocks SADDLE[0] wide across the
    // tubes, sunk SADDLE[2] into each (so the lower tube carries the upper one along its run, not only at its ends)
    ...SADDLES.map((v, k) => box(`tube-saddle-${k + 1}`, g, 'steel', [TUBE_U - SADDLE[0] / 2, v - SADDLE[1] / 2, TUBE_U + SADDLE[0] / 2, v + SADDLE[1] / 2], 2 * R_TUBE - SADDLE[2], TUBE_GAP + 2 * SADDLE[2])),
  ]
}

/** paving's top (m): every floor's, the forum's terraces above it; the red paving and the lawns lie on it, each 6 cm or
 *  more over it (never flush) */
const PAVE = 0.1
const RED = PAVE + 0.06
const LAWN = PAVE + 0.07

// ── P6 · the globe and its pool, the fountain, its pillars, the stone disc ───────────────────────────────────────

/** a rectangular basin: its rim walls (h tall, 0.3 thick, on the rectangle's lines, `skip` naming sides another basin's
 *  wall closes) and its water WATER_DROP under the rim, filling the inside */
function basin(id: string, group: Group, [u0, v0, u1, v1]: R4, h: number, skip: ('s' | 'n' | 'w' | 'e')[] = []): Part[] {
  const t = 0.3
  const sides: Record<string, [number, number, number, number]> = { s: [u0, v0, u1, v0], e: [u1, v0, u1, v1], n: [u1, v1, u0, v1], w: [u0, v1, u0, v0] }
  const parts: Part[] = []
  for (const [k, [a, b, c, d]] of Object.entries(sides)) if (!skip.includes(k as never)) parts.push(wall(`${id}-rim-${k}`, group, 'concrete', a, b, c, d, h, t))
  parts.push(paint(floor(`water-${id}`, group, 'glass', rectUV(u0 + t / 2, v0 + t / 2, u1 - t / 2, v1 - t / 2), h - 0.06), PAINT.water))
  return parts
}

/** the globe's centre (u, v), its radius, the rings' radius (a band), its base drum */
const GLOBE: V2 = [-38, -30.5]
const R_GLOBE = 3.6
const R_RING = 0.15
const BASE: [number, number] = [0.8, 0.6]

/**
 * The fountain north of the nave's east half, measured off fountain-satellite.webp (a top-down with the nave's roof along
 * its bottom: 11.8 px a metre at 2×, from the roof's 15.2 m segments and its 15 m aisle, the frame turned onto the
 * nave's; north up) and cross-checked with OSM's footways, which run round its rims (v 37 and 56.5, u 36) and along its
 * platform (v 46.5, to u 107): a long pool parallel to the nave, 55.6 × 21.6 m (u 37.2…92.8, v 36.2…57.8), 15 m clear
 * of the porch's eave, a lawn strip between; a weir 4 m in from its east end over a low channel; a pale platform 5 m
 * wide (v 44…49) running from 54 m in (u 54) out past the east end, where it comes down to the plaza as a dark grey ramp
 * 14 m long (to u 106.8); a blue-and-white tiled panel 7.3 × 19 m at its west end (u 29.4…36.7, v 38.5…57.5); the
 * white stone pillars in rows round its rims, on the platform's west part and in a dense block between the ramp and the
 * nave (u 94…115, v 23…42; the satellite's white rows, and fountain-pillars-from-nave.png).
 */
const POOL = { u0: 37.2, u1: 92.8, v0: 36.2, v1: 57.8 }
/** the weir's line (u), the rims' height (the water 6 cm under), the low channel's rim east of the weir */
const WEIR = 88.8
const RIM = 0.45
const LOW_RIM = 0.25
/** the platform: from u0 in the pool out to the pool's east rim, v0…v1, its top (0.65 m over the paving, 0.36 over the
 *  water); its kerbs in the water along its sides stand 15 cm under its top */
const PLAT = { u0: 54, v0: 44.0, v1: 49.0, top: 0.75 }
const KERB = PLAT.top - 0.15
/** the ramp's foot (u): 0.59 m down over 14 m (2.4°) */
const RAMP_END = 106.8
/** the tiled panel (u0, v0, u1, v1): three square-ish cells along v, a navy X in each */
const TILES: R4 = [29.4, 38.5, 36.7, 57.5]
/** the rims' and kerbs' thickness */
const T = 0.3

/**
 * The fountain: the long pool's rim walls round the upper water, the weir across its east end (either side of the
 * platform) with a low channel beyond it, the platform on its kerbs, standing out of the water from 54 m in and running
 * on over the weir and the channel to the dark grey ramp down to the plaza; the tiled panel at the west end. The walls
 * meet end to face, never overlapping flush; each water sits 6 cm under the rims round it.
 */
function fountain(): Part[] {
  const g = 'P6'
  const h = T / 2
  const { u0, u1, v0, v1 } = POOL
  const w = (id: string, a: number, b: number, c: number, d: number, ht = RIM) => wall(`fountain-${id}`, g, 'concrete', a, b, c, d, ht, T)
  const [ks, kn] = [PLAT.v0 - T, PLAT.v1 + T]
  const parts: Part[] = [
    paint(floor('fountain-platform', g, 'concrete', rectUV(PLAT.u0, PLAT.v0, u1, PLAT.v1), PLAT.top), PAINT.platform),
    // the pool's rims (west, south, north) to the weir
    w('rim-w', u0, v0 - h, u0, v1 + h),
    w('rim-s', u0 + h, v0, WEIR - h, v0),
    w('rim-n', u0 + h, v1, WEIR - h, v1),
    // the weir either side of the platform, from the rims to its kerbs
    w('weir-s', WEIR, v0 - h, WEIR, ks),
    w('weir-n', WEIR, kn, WEIR, v1 + h),
    // the low channel's rims beyond the weir
    w('low-s', WEIR + h, v0, u1 + h, v0, LOW_RIM),
    w('low-n', WEIR + h, v1, u1 + h, v1, LOW_RIM),
    w('low-e-s', u1, v0 + h, u1, ks, LOW_RIM),
    w('low-e-n', u1, kn, u1, v1 - h, LOW_RIM),
    // the platform's kerbs, in the water against its west, south and north sides, out to the channel's east rim
    w('kerb-w', PLAT.u0 - h, ks, PLAT.u0 - h, kn, KERB),
    w('kerb-s', PLAT.u0, PLAT.v0 - h, u1 + h, PLAT.v0 - h, KERB),
    w('kerb-n', PLAT.u0, PLAT.v1 + h, u1 + h, PLAT.v1 + h, KERB),
    // the upper water: the pool's inside less the platform and its kerbs, 6 cm under the rims
    paint(floor('water-fountain', g, 'glass', [[u0 + h, v0 + h], [WEIR - h, v0 + h], [WEIR - h, ks], [PLAT.u0 - T, ks], [PLAT.u0 - T, kn], [WEIR - h, kn], [WEIR - h, v1 - h], [u0 + h, v1 - h]], RIM - 0.06), PAINT.water),
    // the channel's water, either side of the platform
    paint(floor('water-fountain-low-s', g, 'glass', rectUV(WEIR + h, v0 + h, u1 - h, ks), LOW_RIM - 0.06), PAINT.water),
    paint(floor('water-fountain-low-n', g, 'glass', rectUV(WEIR + h, kn, u1 - h, v1 - h), LOW_RIM - 0.06), PAINT.water),
    // the ramp down to the plaza, on from the platform past the pool's east end, its foot 6 cm over the paving
    {
      kind: 'slope', id: 'fountain-ramp', group: g, role: 'concrete', paint: PAINT.ramp, holes: [],
      outline: [P(u1, PLAT.v0), P(RAMP_END, PLAT.v0), P(RAMP_END, PLAT.v1), P(u1, PLAT.v1)],
      plane: [N(u1, PLAT.top, PLAT.v0), N(RAMP_END, PAVE + 0.06, PLAT.v0), N(u1, PLAT.top, PLAT.v1)],
    },
  ]
  // the tiled panel at the west end: white tiles 8 cm over the paving, a navy frame and cell lines 6 cm proud of them,
  // and a navy X across each cell (its two bars 12 and 18 cm proud, so where they cross nothing lies flush)
  const [a0, b0, a1, b1] = TILES
  const TY = PAVE + 0.08
  parts.push(paint(floor('fountain-tiles', g, 'white', rectUV(a0, b0, a1, b1), TY), PAINT.tile))
  const line = (id: string, p: number, q: number, r: number, s: number, up: number) => parts.push(paint(wall(`fountain-tiles-${id}`, g, 'bluegrey', p, q, r, s, TY + up, T), PAINT.navy))
  // (the frame 6 cm in from the tiles' edge, so its outer faces never lie flush on the tiles' sides)
  const e = 0.06
  const [i0, i1] = [a0 + e + T, a1 - e - T]
  line('w', a0 + e + h, b0 + e, a0 + e + h, b1 - e, 0.06)
  line('e', a1 - e - h, b0 + e, a1 - e - h, b1 - e, 0.06)
  line('s', i0, b0 + e + h, i1, b0 + e + h, 0.06)
  line('n', i0, b1 - e - h, i1, b1 - e - h, 0.06)
  const cell = (b1 - b0) / 3
  for (let k = 1; k < 3; k++) line(`line-${k}`, i0, b0 + k * cell, i1, b0 + k * cell, 0.06)
  for (let k = 0; k < 3; k++) {
    const [c0, c1] = [b0 + k * cell + e + h, b0 + (k + 1) * cell - e - h]
    line(`x-${k + 1}a`, i0, c0, i1, c1, 0.12)
    line(`x-${k + 1}b`, i1, c0, i0, c1, 0.18)
  }
  return parts
}

/** the white stone pillars: a square post PILLAR wide, 1.2–1.9 m tall (varying, as the photos'), a small cube cap on it */
const PILLAR = 0.55
const CAP_W = 0.3
const CAP_H = 0.28
/** the fountain's rows of pillars: [row, u, v, rise from the paving (the platform's on it), count, step along u (or v)] */
type Row = { id: string; u: number; v: number; y: number; n: number; du: number; dv: number }
const PILLAR_ROWS: Row[] = [
  // two staggered rows along the pool's south rim, the walk between them and the hedge (fountain-pillars-disc.webp)
  { id: 'a', u: 39.5, v: v0Row(POOL.v0, -1), y: PAVE, n: 20, du: 2.5, dv: 0 },
  { id: 'b', u: 40.75, v: 34.2, y: PAVE, n: 10, du: 5, dv: 0 },
  // along the north rim
  { id: 'c', u: 40, v: v0Row(POOL.v1, 1), y: PAVE, n: 13, du: 4, dv: 0 },
  // across the west end, west of the tiles
  { id: 'w', u: 24, v: 40, y: PAVE, n: 6, du: 0, dv: 3 },
  // on the platform's west part, three rows (the satellite's striped west end of the pale strip)
  ...[44.9, 46.5, 48.1].map((v, k) => ({ id: `p${k + 1}`, u: 55.5, v, y: PLAT.top, n: 5, du: 2.5, dv: 0 })),
  // the dense block between the ramp and the nave (the satellite's white rows, fountain-pillars-dusk.png)
  { id: 'd1', u: 95.5, v: 42.2, y: PAVE, n: 7, du: 3, dv: 0 },
  { id: 'd2', u: 98, v: 38.0, y: PAVE, n: 4, du: 3, dv: 0 },
  { id: 'd3', u: 96.5, v: 31.0, y: PAVE, n: 5, du: 3, dv: 0 },
  { id: 'd4', u: 98, v: 28.2, y: PAVE, n: 4, du: 3, dv: 0 },
  { id: 'd5', u: 99.5, v: 25.4, y: PAVE, n: 3, du: 3, dv: 0 },
  { id: 'd6', u: 95.5, v: 23.0, y: PAVE, n: 6, du: 3, dv: 0 },
]
/** a rim row's line: 0.6 m clear of the rim's outer face, on the side s */
function v0Row(rim: number, s: 1 | -1) {
  return rim + s * (T / 2 + 0.33 + PILLAR / 2)
}
/** the low stone benches between pillars: [row, the gaps (0 = between its first two) they sit in] */
const BENCH_ROWS: [string, number[]][] = [
  ['a', [0, 2, 5, 7, 10, 12, 15, 17]],
  ['c', [1, 3, 5, 7, 9]],
  ['w', [0, 2, 4]],
  ['d1', [1, 3, 5]],
  ['d3', [0, 2]],
]
const BENCH: [number, number, number] = [1.6, 0.42, 0.5]

/** a pillar's height: 1.2–1.9 m, the same every build */
const pillarH = (k: number) => {
  const x = Math.sin(k * 12.9898 + 4.1) * 43758.5453
  return 1.2 + 0.7 * (x - Math.floor(x))
}

function pillars(): Part[] {
  const parts: Part[] = []
  let k = 0
  for (const r of PILLAR_ROWS) {
    for (let i = 0; i < r.n; i++) {
      const [u, v] = [r.u + i * r.du, r.v + i * r.dv]
      const hgt = pillarH(k++)
      const [p, c] = [PILLAR / 2, CAP_W / 2]
      parts.push(paint(box(`pillar-${r.id}-${i + 1}`, 'P6', 'white', [u - p, v - p, u + p, v + p], r.y, hgt), PAINT.stone))
      parts.push(paint(box(`pillar-${r.id}-${i + 1}-cap`, 'P6', 'white', [u - c, v - c, u + c, v + c], r.y + hgt, CAP_H), PAINT.stone))
    }
  }
  return parts
}

function benches(): Part[] {
  const parts: Part[] = []
  let n = 0
  for (const [id, gaps] of BENCH_ROWS) {
    const r = PILLAR_ROWS.find((q) => q.id === id)!
    for (const i of gaps) {
      const [u, v] = [r.u + (i + 0.5) * r.du, r.v + (i + 0.5) * r.dv]
      const [lu, lv] = r.du ? [BENCH[0], BENCH[2]] : [BENCH[2], BENCH[0]]
      parts.push(paint(box(`bench-${++n}`, 'P8', 'concrete', [u - lu / 2, v - lv / 2, u + lu / 2, v + lv / 2], r.y, BENCH[1]), PAINT.granite))
    }
  }
  return parts
}

function water(): Part[] {
  const g = 'P6'
  // the globe's shallow pool (OSM's fountain), long, from west of the globe to in front of the main box's west half
  // (entrance-globe-sculpture-day.webp: the globe in the water, the pots along its front, running on toward the box)
  const parts: Part[] = [...basin('globe', g, [-47, -35, -14, -26], 0.45)]
  // the globe: a drum in the pool, five open meridian rings meeting at the poles, the lowest point resting on the drum,
  // and three cut continents spanning between rings
  parts.push(lathe('globe-base', g, 'rust', N(GLOBE[0], 0, GLOBE[1]), [[BASE[0], 0], [BASE[0], BASE[1]], [0, BASE[1]]], 16, { paint: PAINT.corten }))
  const yc = BASE[1] + R_GLOBE + R_RING - 0.05
  const on = (th: number, ph: number): V3 => N(GLOBE[0] + R_GLOBE * Math.cos(ph) * Math.cos(th), yc + R_GLOBE * Math.sin(ph), GLOBE[1] + R_GLOBE * Math.cos(ph) * Math.sin(th))
  const RINGS = 5
  const th = (i: number) => (i * Math.PI) / RINGS + 0.3
  for (let i = 0; i < RINGS; i++) {
    parts.push({ kind: 'pipe', id: `globe-ring-${i + 1}`, group: g, role: 'rust', paint: PAINT.corten, r: R_RING, closed: true, points: Array.from({ length: 16 }, (_, j) => on(th(i), (j / 16) * Math.PI * 2)) })
  }
  const deg = Math.PI / 180
  for (const [k, i, a, b] of [[1, 0, -10, 45], [2, 2, -35, 25], [3, 3, 10, 55]] as const) {
    parts.push(paint(sheet(`globe-continent-${k}`, g, 'bluegrey', [on(th(i), a * deg), on(th(i + 1), a * deg), on(th(i + 1), b * deg), on(th(i), b * deg)], 0.04), PAINT.silver))
  }
  parts.push(...fountain(), ...pillars())
  // the big rust stone disc standing on its edge beyond the north rim, its faces turned south-west and north-east (seen
  // nearly face-on across the pool in fountain-pillars-disc.webp, and obliquely from the east in domo-tubes-fountain)
  const d = Math.SQRT1_2
  parts.push(lathe('stone-disc', g, 'rust', N(50 - 0.35 * d, 2.3, 62.2 - 0.35 * d), [[0, 0], [2.3, 0], [2.3, 0.7], [0, 0.7]], 20, { axis: N(d, 0, d), paint: PAINT.corten }))
  return parts
}

// ── P7 · the plazas, the paths and the Foro al aire libre ────────────────────────────────────────────────────────

/** a hedge's height and width */
const HEDGE: [number, number] = [0.8, 0.5]
/** the forum's centre (u, v), its floor's radius */
const FORUM: V2 = [52, -85]

function ground(): Part[] {
  const g = 'P7'
  const vg = VG + 0.3
  const parts: Part[] = [
    // the north plaza, one floor (no seam to glint): the lobe round the Domo from under the porch out ~56 m (the site
    // plan's bulge), and east of u 24 the fountain's plaza (fountain-satellite.webp), out past the pool to the walk
    // north of its lawn and round the east gable
    floor('plaza-north', g, 'concrete', [[-62, vg], [126, vg], [126, 77], [47, 77], [47, 62], [24, 62], ...arc(-10, vg, 52, 56, Math.acos(34 / 52), Math.PI, 20).slice(0, -1)], PAVE),
    // the concrete plazas north-west (round the annex) and west (the west entrance)
    floor('plaza-nw', g, 'concrete', rectUV(-125, vg, -62, 60), PAVE),
    floor('plaza-west', g, 'concrete', rectUV(-160, -30, -125, 60), PAVE),
    // the paved walk on round the east gable
    floor('path-east', g, 'concrete', rectUV(121, -57, 126, vg), PAVE),
    // the south entrance plaza, the approach from the south, the east–west walk
    floor('plaza-south', g, 'concrete', rectUV(-70, -50, 22, VS - 0.3), PAVE),
    floor('path-approach-1', g, 'concrete', rectUV(-13, -57, -7, -50), PAVE),
    floor('path-ew', g, 'concrete', rectUV(-100, -62, 126, -57), PAVE),
    floor('path-approach-2', g, 'concrete', rectUV(-13, -90, -7, -62), PAVE),
    // the Foro al aire libre: a round floor, three terraces round its south half, a low stage on its north half, and the
    // path in from the walk
    floor('path-forum', g, 'concrete', rectUV(FORUM[0] - 3, FORUM[1] + 10, FORUM[0] + 3, -62), PAVE),
    floor('forum-floor', g, 'concrete', arc(FORUM[0], FORUM[1], 10, 10, 0, Math.PI * 2, 32).slice(0, -1), PAVE),
    floor('forum-stage', g, 'concrete', [...arc(FORUM[0], FORUM[1], 7, 7, 0.35, Math.PI - 0.35, 10), ...arc(FORUM[0], FORUM[1], 2, 2, Math.PI - 0.35, 0.35, 4)], PAVE + 0.45),
  ]
  for (let k = 1; k <= 3; k++) {
    const [r0, r1] = [10 + 2 * (k - 1), 10 + 2 * k]
    const [a0, a1] = [Math.PI + 0.25, 2 * Math.PI - 0.25]
    parts.push(floor(`forum-terrace-${k}`, g, 'concrete', [...arc(FORUM[0], FORUM[1], r1, r1, a0, a1, 14), ...arc(FORUM[0], FORUM[1], r0, r0, a1, a0, 14)], PAVE + 0.4 * k))
  }
  // the red-brown paving: in front of the main box east of the globe's pool (entrance-globe-glass-box.webp), and the
  // approach to the west box between its hedge beds (aerial-from-west-close.webp)
  parts.push(paint(floor('paving-red-s', g, 'concrete', rectUV(-13.4, -34, 2.5, -25.1), RED), PAINT.redPave))
  parts.push(paint(floor('paving-red-w', g, 'concrete', rectUV(-158, -11.6, -130.8, 4.1), RED), PAINT.redPave))
  // the lawns: a ring round the Domo's foot (open where the tubes come in), strips along the north porch, the bed west of
  // the globe's pool (its trees are the park's), the hedge beds either side of the west entrance and along the east gable
  const lawn = (id: string, outline: V2[]) => parts.push(paint(floor(`lawn-${id}`, g, 'green', outline, LAWN), PAINT.grass))
  const gapA = -Math.PI / 2
  lawn('domo', [...arc(DOMO[0], DOMO[1], 11.8, 11.8, gapA + 0.32, gapA + 2 * Math.PI - 0.32, 40), ...arc(DOMO[0], DOMO[1], 8.4, 8.4, gapA + 2 * Math.PI - 0.32, gapA + 0.32, 40)])
  lawn('n-1', rectUV(-88, 22.3, -22, 26))
  lawn('n-2', rectUV(12, 22.3, 36, 26))
  // the fountain's lawns: the strip between the pool and the nave, the lawn north of the pool, its east end cut on the
  // slant by the walk (fountain-satellite.webp)
  lawn('fountain-s', rectUV(37.5, 22.4, 93.4, 32.2))
  lawn('fountain-n', [[57, 61.5], [103.5, 61.5], [94.3, 71.2], [57, 71.2]])
  lawn('s-w', rectUV(-69, -46, -52, -22))
  lawn('w-1', rectUV(-152, -27, -136, -15))
  lawn('w-2', rectUV(-152, 7.5, -136, 19.5))
  lawn('e', rectUV(127.5, -44, 135.5, -6))
  // the low hedges round the west beds (all four sides, inside their edge) and along the east bed's path side
  const hedge = (id: string, u0: number, v0: number, u1: number, v1: number) => parts.push(paint(box(`hedge-${id}`, g, 'green', [u0, v0, u1, v1], LAWN, HEDGE[0]), PAINT.hedge))
  const [hw] = [HEDGE[1]]
  for (const [k, [u0, v0, u1, v1]] of [[1, [-152, -27, -136, -15]], [2, [-152, 7.5, -136, 19.5]]] as const) {
    hedge(`w${k}-s`, u0, v0, u1, v0 + hw)
    hedge(`w${k}-n`, u0, v1 - hw, u1, v1)
    hedge(`w${k}-w`, u0, v0 + hw, u0 + hw, v1 - hw)
    hedge(`w${k}-e`, u1 - hw, v0 + hw, u1, v1 - hw)
  }
  hedge('e', 127.5, -44, 127.5 + hw, -6)
  // the fountain's hedges: along the south lawn's pool side (beyond the pillars along the walk), and along the north
  // lawn's
  hedge('fountain-s', 37.5, 32.2 - hw, 93.4, 32.2)
  hedge('fountain-n', 57, 61.5, 103.5 - 0.1, 61.5 + hw)
  return parts
}

// ── P8 · the street furniture ─────────────────────────────────────────────────────────────────────────────────────

/** a round slatted corten bin (entrance-globe-glass-box.webp): its profile, 0.95 m, a flared rim and a domed lid */
const BIN: [number, number][] = [[0, 0], [0.24, 0], [0.27, 0.78], [0.32, 0.84], [0.32, 0.9], [0.2, 0.97], [0, 0.99]]
/** a topiary ball, 1 m across */
const BALL: [number, number][] = Array.from({ length: 7 }, (_, j) => {
  const a = -Math.PI / 2 + (j * Math.PI) / 6
  return [Math.max(0, 0.5 * Math.cos(a)), 0.5 + 0.5 * Math.sin(a)]
})

function furniture(): Part[] {
  const g = 'P8'
  const parts: Part[] = []
  // corten bollards along the globe pool's south edge, a chain slung between each pair
  const n = 18
  const post = (k: number): V2 => [-47.6 + (33.2 * k) / n, -35.9]
  for (let k = 0; k <= n; k++) {
    const [u, v] = post(k)
    parts.push(lathe(`bollard-${k + 1}`, g, 'rust', N(u, 0, v), [[0.17, 0], [0.1, 0.95], [0, 0.95]], 4, { yaw: YAW_U + Math.PI / 4, paint: PAINT.corten }))
    if (k) {
      const [a, b] = [post(k - 1), post(k)]
      parts.push({ kind: 'pipe', id: `chain-${k}`, group: g, role: 'steel', r: 0.03, points: [N(a[0], 0.6, a[1]), N(b[0], 0.6, b[1])] })
    }
  }
  // the corten "1" totem in front of the main box, east of the pool, on the red paving
  parts.push(paint(box('totem-1', g, 'rust', [-8.35, -28.7, -7.65, -28.35], RED, 3), PAINT.corten))
  // topiary balls in white pots, on the paving: a row between the pool and the nave's wall west of the box, three by the
  // box on the red paving, a pair either side of the west box's doors and of the east box's
  const pots: [number, number, number][] = [
    ...Array.from({ length: 8 }, (_, k): [number, number, number] => [-46 + k * 2.5, -22, PAVE]),
    [-3.2, -28.2, RED], [-1.8, -29.6, RED], [-0.4, -28.2, RED],
    [-132.4, -10.2, RED], [-132.4, 2.7, RED],
    [123.5, -34.5, PAVE], [123.5, -19.5, PAVE],
  ]
  pots.forEach(([u, v, y], k) => {
    parts.push(lathe(`pot-${k + 1}`, g, 'white', N(u, y, v), [[0, 0], [0.26, 0], [0.38, 0.55], [0.42, 0.62], [0, 0.62]], 12))
    parts.push(lathe(`topiary-${k + 1}`, g, 'green', N(u, y + 0.5, v), BALL, 10, { paint: PAINT.hedge }))
  })
  // round slatted corten bins on the paving: by the globe's pool, on the red paving, at the west box, by the ramp's
  // foot, under the north porch, by the landing block, at the east box
  const bins: [number, number, number][] = [
    [-12.2, -36.6, PAVE], [1.6, -26.6, RED], [-49, -37.2, PAVE], [-140.5, -9.8, RED],
    [27.5, 34.5, PAVE], [13.5, 19.6, PAVE], [-24, 27.5, PAVE], [123.5, -42, PAVE],
  ]
  bins.forEach(([u, v, y], k) => parts.push(lathe(`bin-${k + 1}`, g, 'rust', N(u, y, v), BIN, 10, { paint: PAINT.corten })))
  // bushes in the beds: in the west hedge beds, the east bed, the lawn west of the globe's pool, round the Domo
  const bushes: [number, number, number][] = [
    [-148, -21, 1.0], [-141, -19.5, 0.8], [-147, 13.5, 1.0], [-140, 15, 0.8],
    [130.5, -38, 0.9], [131.5, -26, 1.1], [130.5, -14, 0.9],
    [-66, -26, 1.0], [-55.5, -29, 0.8],
    [2.1, 44.1, 0.8], [-3.2, 53.3, 0.9], [-19.1, 44.1, 1.0],
    // the trees along the fountain's south lawn, the shrubs on its north lawn
    [48, 28.5, 1.2], [62, 29, 1.3], [69, 25.5, 1.1], [77, 29, 1.3], [82, 25.5, 1.1], [90.5, 29, 1.2],
    [84, 65, 0.9], [96, 65.2, 0.8],
  ]
  bushes.forEach(([u, v, r], k) => parts.push({ kind: 'rock', id: `bush-${k + 1}`, group: g, role: 'green', paint: PAINT.hedge, at: N(u, LAWN, v), r, seed: k + 3 }))
  // the row of tall flagpoles along the south-east walk (aerial-from-west-close)
  for (let k = 0; k < 15; k++) parts.push(lathe(`flagpole-${k + 1}`, g, 'white', N(20 + k * 6.4, 0, -45), [[0.12, 0], [0.07, 13], [0, 13]], 6))
  // the fountain's low stone benches between its pillars
  parts.push(...benches())
  return parts
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const PARTS: Part[] = [...shell(), ...roof(), ...entrances(), ...annexes(), ...domo(), ...water(), ...ground(), ...furniture()]

// ── the fountains' lamps ──────────────────────────────────────────────────────────────────────────────────────────

/** an underwater lamp (the styles hand these to the kit's water, ../kit/water WaterSpot): where (x, z), its light, its
 *  pool's radius */
export interface WaterLight {
  at: V2
  color: string
  r: number
}

/** the lamps' light: cool white and aqua in the water (globe-night-lighting.webp, entrance-night-teotihuacan.png) */
const LAMP = { white: '#d8f2ff', aqua: '#58e0ff' }

/**
 * The underwater lamps at night: a ring round the globe's drum that uplights it, a row down the rest of its pool, and
 * two rows along the long fountain's rims (1.1 m in from them) with a pair at its west end, lighting the pillars
 * beside them; alternating cool white and aqua.
 */
export const WATER_LIGHTS: WaterLight[] = (() => {
  const out: WaterLight[] = []
  const at = (u: number, v: number, color: string, r = 1.9) => out.push({ at: P(u, v), color, r })
  const [gu, gv] = GLOBE
  for (let k = 0; k < 4; k++) at(gu + 2.6 * Math.cos(k * Math.PI / 2 + 0.4), gv + 2.6 * Math.sin(k * Math.PI / 2 + 0.4) * 0.8, LAMP.white, 1.3)
  for (const [k, u] of [-44.5, -30, -24, -18].entries()) at(u, -30.5, k % 2 ? LAMP.aqua : LAMP.white)
  at(POOL.u0 + 1.4, 42.5, LAMP.aqua)
  at(POOL.u0 + 1.4, 51.5, LAMP.aqua)
  for (let k = 0; k < 6; k++) {
    const u = 42.5 + 8.6 * k
    at(u, POOL.v0 + 1.1, k % 2 ? LAMP.aqua : LAMP.white)
    at(u + 4.3, POOL.v1 - 1.1, k % 2 ? LAMP.white : LAMP.aqua)
  }
  return out
})()

// ── Nave Lewis's own rules ────────────────────────────────────────────────────────────────────────────────────────

const byId = (parts: Part[], id: string) => parts.find((p) => p.id === id)
const fmt = (q: V3) => `(${q.map((c) => c.toFixed(1)).join(', ')})`

/**
 * The high shed's segments: SEGS gabled halls tiling it gable to gable without gaps or overlaps, each a symmetric
 * (isosceles) gable (no section of its own: its ridge on its centre line, the same eaves both sides), alternating low
 * and raised by RISE, each with its two roof sheets GAP over it (the user: "the roof is an isosceles triangle… the roofs
 * alternate through the length").
 */
function segmentsAlternate(parts: Part[]): string[] {
  const segs = parts
    .filter((p): p is Hall => p.kind === 'hall' && /^nave-\d+$/.test(p.id))
    .map((p) => {
      const u = UV(p.at[0], p.at[1])[0]
      return { p, u0: u - p.length / 2, u1: u + p.length / 2 }
    })
    .sort((a, b) => a.u0 - b.u0)
  const out: string[] = []
  if (segs.length !== SEGS) out.push(`roof: ${segs.length} segments, not ${SEGS}`)
  if (segs.length && (Math.abs(segs[0]!.u0 - UW) > 0.01 || Math.abs(segs[segs.length - 1]!.u1 - UE) > 0.01)) out.push(`roof: the segments run ${segs[0]!.u0.toFixed(2)}…${segs[segs.length - 1]!.u1.toFixed(2)}, not gable to gable`)
  segs.forEach(({ p, u0 }, k) => {
    if (p.section || p.clerestory) out.push(`roof: ${p.id} isn't a plain symmetric gable`)
    if (Math.abs(p.ridge - p.eaves - (RIDGE - EAVE)) > 0.01) out.push(`roof: ${p.id}'s pitch differs from the others'`)
    if (k) {
      const prev = segs[k - 1]!
      const gap = u0 - prev.u1
      if (Math.abs(gap) > 0.01) out.push(`roof: ${prev.p.id} and ${p.id} ${gap > 0 ? 'leave a gap of' : 'overlap by'} ${Math.abs(gap).toFixed(2)} m`)
      if (Math.abs(Math.abs(p.ridge - prev.p.ridge) - RISE) > 0.01) out.push(`roof: ${prev.p.id} and ${p.id} don't alternate (ridges ${prev.p.ridge} and ${p.ridge})`)
    }
    for (const side of ['s', 'n']) {
      const sh = byId(parts, `roof-${p.id.slice(5)}-${side}`)
      if (sh?.kind !== 'canopy') out.push(`roof: ${p.id} has no ${side} sheet`)
      else {
        const ridge = sh.corners.map((c) => c[1]).reduce((a, b) => Math.max(a, b))
        if (Math.abs(ridge - (p.ridge + GAP + SHEET)) > 0.01) out.push(`roof: ${sh.id} doesn't sit ${GAP} m over ${p.id}'s ridge`)
      }
    }
  })
  return out
}

/** both tubes start inside the landing block and end inside the Domo (its sphere or its plinth) */
function tubesLand(parts: Part[]): string[] {
  const out: string[] = []
  const block = byId(parts, 'landing-block')
  const domes = ['domo'].map((id) => byId(parts, id)).filter((p): p is Part => !!p)
  for (const id of ['tube-lower', 'tube-upper']) {
    const t = byId(parts, id)
    if (t?.kind !== 'vessel' || !t.axis || !block) {
      out.push(`tubes: ${id} or the landing block is missing`)
      continue
    }
    const L = t.profile[t.profile.length - 1]![1]
    const inset = (d: number): V3 => [t.at[0] + t.axis![0] * d, t.at[1] + t.axis![1] * d, t.at[2] + t.axis![2] * d]
    // (the capsule's axis 0.5 m in from each end: inside what it lands in)
    const [a, b] = [inset(0.5), inset(L - 0.5)]
    if (distanceTo(block, a) > 0) out.push(`tubes: ${id} starts outside the landing block at ${fmt(a)}`)
    if (Math.min(...domes.map((d) => distanceTo(d, b))) > 0) out.push(`tubes: ${id} ends outside the Domo at ${fmt(b)}`)
  }
  return out
}

/** each segment's clerestory glass stops GAP short of the aisle's roof sheets under it and the high sheets over it */
function clerestoryClear(parts: Part[]): string[] {
  const out: string[] = []
  const sheets = parts.filter((p): p is Canopy => p.kind === 'canopy' && /^(aisle-roof-\d+|roof-\d+-n)$/.test(p.id))
  for (const glass of parts) {
    if (glass.kind !== 'box' || !/^clerestory-\d+$/.test(glass.id)) continue
    const b = boundsOf(glass)
    const [ua, ub] = [UV(b.min[0], b.min[2])[0], UV(b.max[0], b.max[2])[0]].sort((x, y) => x - y)
    for (let k = 0; k <= 6; k++) {
      for (const v of [VM + 0.01, VM + 0.29]) {
        const [x, z] = P(ua! + 0.2 + ((ub! - ua! - 0.4) * k) / 6, v)
        for (const s of sheets) {
          const d = Math.min(distanceTo(s, [x, b.min[1], z]), distanceTo(s, [x, b.max[1], z]))
          if (d < GAP - 0.005) {
            out.push(`clerestory: ${glass.id} comes ${d.toFixed(3)} m from ${s.id} (it must stop ${GAP} m short)`)
            return out
          }
        }
      }
    }
  }
  return out
}

/** the upper tube rests on the lower along its run: at least two saddles, each sunk into both tubes (not only held by
 *  its ends in the block and the Domo) */
function tubesRest(parts: Part[]): string[] {
  const saddles = parts.filter((p): p is Box => p.kind === 'box' && /^tube-saddle-\d+$/.test(p.id))
  const out: string[] = []
  if (saddles.length < 2) out.push(`tubes: the upper tube rests on ${saddles.length} saddle(s), not at least 2`)
  const [lower, upper] = [byId(parts, 'tube-lower'), byId(parts, 'tube-upper')]
  if (lower?.kind !== 'vessel' || upper?.kind !== 'vessel') return out
  for (const sd of saddles) {
    const [bot, top] = [sd.at[1], sd.at[1] + sd.size[1]]
    if (bot > lower.at[1] + R_TUBE - 0.05) out.push(`tubes: ${sd.id} doesn't sink into the lower tube`)
    if (top < upper.at[1] - R_TUBE + 0.05) out.push(`tubes: ${sd.id} doesn't reach into the upper tube`)
  }
  return out
}

/** the porch's sheets lap under the aisle's (never edge to edge in one plane, which shows as dashes from afar) */
function porchLaps(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (p.kind !== 'canopy' || !/^porch-roof-\d+$/.test(p.id)) continue
    const south = Math.min(...p.corners.map((c) => UV(c[0], c[2])[1]))
    const top = Math.max(...p.corners.filter((c) => Math.abs(UV(c[0], c[2])[1] - south) < 0.01).map((c) => c[1]))
    const aisleTop = yAisle(south) + GAP + SHEET
    if (south > VG - 0.05) out.push(`roof: ${p.id} meets the aisle's sheets edge to edge (its south edge at v ${south.toFixed(2)})`)
    else if (top > aisleTop - 0.03) out.push(`roof: ${p.id} isn't under the aisle's sheets where it laps (${(aisleTop - top).toFixed(3)} m)`)
  }
  return out
}

/** each entrance's roof slab runs out over its crowns' outer faces */
function roofsOverCrowns(parts: Part[]): string[] {
  const out: string[] = []
  const OUTWARD: Record<string, [number, number]> = { s: [0, -1], n: [0, 1], w: [-1, 0], e: [1, 0] }
  for (const t of parts) {
    const m = t.kind === 'truss' ? /^crown-([swe])-([snwe])$/.exec(t.id) : null
    if (!m || t.kind !== 'truss') continue
    const roof = byId(parts, `entrance-${m[1]}-roof`)
    if (roof?.kind !== 'box') continue
    const [ru, rv] = UV(roof.at[0], roof.at[2])
    const [o0, o1] = OUTWARD[m[2]!]!
    const reach = o0 ? ru + (o0 * roof.size[0]) / 2 : rv + (o1 * roof.size[2]) / 2
    const [cu, cv] = UV(t.from[0], t.from[2])
    const face = o0 ? cu + (o0 * t.width) / 2 : cv + (o1 * t.width) / 2
    const over = (reach - face) * (o0 || o1)
    if (over < 0.04) out.push(`crowns: entrance-${m[1]}-roof stops ${(-over).toFixed(2)} m short of ${t.id}'s outer face`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'nave-1', 'nave-2', `nave-${SEGS}`, 'nave-aisle', 'aisle-roof-1', 'porch-roof-1', 'roof-1-s', 'roof-1-n', 'roof-2-s', 'riser-1-s', 'riser-1-n',
  'ridge-1-s', 'fascia-1-s', 'fascia-1-n', 'clerestory-1',
  'entrance-s', 'entrance-w', 'entrance-e', 'crown-s-s', 'crown-w-w', 'crown-e-e', 'sign', 'banners-s', 'banners-e',
  'pabellon-2', 'annex', 'glass-box',
  'domo', 'tube-lower', 'tube-upper', 'tube-saddle-1', 'landing-block',
  'globe-base', 'globe-ring-1', 'water-globe', 'water-fountain', 'fountain-platform', 'fountain-ramp', 'fountain-weir-s', 'water-fountain-low-s', 'fountain-tiles', 'fountain-tiles-x-1a', 'pillar-a-1', 'pillar-a-1-cap', 'pillar-p1-1', 'pillar-d1-1', 'stone-disc',
  'plaza-north', 'plaza-south', 'plaza-nw', 'forum-floor', 'forum-terrace-1', 'paving-red-s', 'lawn-domo', 'lawn-w-1', 'lawn-fountain-s', 'lawn-fountain-n', 'hedge-w1-s', 'hedge-fountain-s',
  'bollard-1', 'chain-1', 'totem-1', 'pot-1', 'topiary-1', 'bin-1', 'bush-1', 'bench-1',
]

/** Nave Lewis's spec for the kit's checkBlueprint: all eight groups, its site (the nave is 250 m long, its plazas reach
 *  90 m south), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-170, 150], z: [-125, 130] },
  crossings: [],
  rules: [segmentsAlternate, tubesLand, clerestoryClear, tubesRest, porchLaps, roofsOverCrowns],
  coplanar: true,
}

/** Nave Lewis's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
