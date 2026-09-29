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
// - The section is lopsided (east-gable-einstein.webp: a short steep rake on the left, which is south, a long shallow one
//   on the right broken by a raised overhang over a glazed band): a 10.5 m south eave over 7 m of glass and a pale band
//   (the entrance photos), the ridge 7 m in at 17.8 m, the upper roof falling north to 15.6 m over the north-facing
//   clerestory band, then the long lower roof (the aisle) from 12.4 m down to a 5.5 m eave on slender columns, the glass
//   wall set back 3.5 m under it (domo-tubes-fountain.webp).
// - The upper north roof is 12 separate bay panels (counted off aerial-from-west-close.webp and -cerro.png: a sawtooth
//   along the ridge, ~20 m each), each tilted along the nave, its WEST end raised 1 m on a dark riser (the risers face
//   the drone that looks east from the west end, so each panel stands proud of the one west of it). The steep south
//   slope is one plain sheet a bay; where the raised panels leave it at the ridge, a pale fascia closes the step (the
//   aerial's "pale fascia" along the ridge).
// - The three entrance boxes of 2007 are glass under a W-braced bronze mesh crown and a low rust roof: the main one at
//   the south middle (not in OSM's outline), the west one on OSM's bump on the west gable's south half, the east one on
//   OSM's south-east block, flush with the east gable (east-gable-einstein.webp: at the gable's south corner).
// - The Domo: 21 m across and 18 m high (El Norte), on a 3 m rust stone plinth; two silver tubes, stacked, run from a
//   rust-gabled landing block on the north wall into its south side (domo-and-tubes-storm.png, domo-tubes-fountain.webp);
//   the block's face is set 9 m short of the sphere, as the fountain photo shows the tubes.
// - The NW annex is OSM's 25 × 19 m block (brick, a rust roof whose ridge runs north–south, two ochre doors on its west
//   face: the aerials). Pabellón 2 is OSM's south block in the east half; the Lewis chimney (OSM node 3521729088) stands
//   in the walled yard at its east end, where OSM's outline wraps it, with its ladder down to its foot.
// - The ground: the south plaza with the globe in its pool, bollards, the "1" totem and topiary pots; the north lobe round
//   the Domo with the reflecting pool and its weir and the rust stone disc to the east of the Domo; the north-west plaza;
//   the paths (the main approach up from the south on u ≈ −10, an east–west walk, the Maestranza path along the east
//   gable); the round Foro al aire libre to the south-east (site plan).
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with Nave Lewis's own rules: the bays tile the ridge, both tubes land
// in the block and the Domo, the clerestory glass stops 6 cm short of the roofs round it; the pools' water sits 6 cm under
// its rims and no two floors overlap flush.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { boundsOf, distanceTo } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Role, V2, V3, Vessel, Wall } from '../kit/parts'
import { HALL_U, HALL_V, N, P, UV, YAW_U } from './info'

/** Nave Lewis's groups (the anatomy's parts, as the brief groups them) */
export type NLGroup = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8'
export const GROUPS: Record<NLGroup, string> = {
  P1: "the nave's shell, its lower roof and porch, its glazing",
  P2: 'the stepped roof bays and the clerestory band',
  P3: 'the three entrance boxes, their mesh crowns, the sign and the banners',
  P4: 'Pabellón 2, the NW annex, the glass box, the Lewis chimney',
  P5: 'the Domo, its plinth, its two tubes and their landing block',
  P6: 'the globe and its pool, the reflecting pool and its weir, the stone disc',
  P7: 'the plazas, the paths and the Foro al aire libre',
  P8: 'the street furniture: bollards and chains, the totem, pots, flagpoles, benches',
}

// ── the nave's dimensions (the nave frame, ./info.ts) ─────────────────────────────────────────────────────────────

/** the gables (u) and the long walls (v): the south wall, the clerestory's face, the north glass wall, the porch's eave */
export const UW = -124.7
export const UE = 119.2
export const VS = -17.6
const VC = 1.0
const VG = 17.5
const VE = 21.0
/** the section's heights: the south eave, the ridge (at V_RIDGE), the upper roof's north edge over the clerestory */
const EAVE_S = 10.5
const RIDGE = 17.8
const V_RIDGE = -10.6
const TOP_N = 15.6
/** the aisle's roof: 12.4 m against the clerestory's face down to the 5.5 m porch eave */
const AISLE_HI = 12.4
const AISLE_LO = 5.5
/** the bay panels: how many, how far each one's west end stands proud, their thickness, and how far north they overhang */
export const BAYS = 12
const RISE = 1.0
const PANEL = 0.25
const OVER_N = 4.5
/** a sheet sits this far over the roof under it (never flush: ../../../../docs/pinata-buildings.md §2.6) */
const GAP = 0.06
/** the aisle's roof sheets' thickness */
const SHEET = 0.2

const BAY = (UE - UW) / BAYS
/** the upper roof's heights: the south slope and the north slope (at v) */
const ySouth = (v: number) => EAVE_S + ((RIDGE - EAVE_S) * (v - VS)) / (V_RIDGE - VS)
const yNorth = (v: number) => RIDGE - ((RIDGE - TOP_N) * (v - V_RIDGE)) / (VC - V_RIDGE)
/** the aisle's roof at v */
const yAisle = (v: number) => AISLE_HI - ((AISLE_HI - AISLE_LO) * (v - VC)) / (VE - VC)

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
    sheet(`${id}-${k > 0 ? 'a' : 'b'}`, h.group, role, [W(k * (half + over), h.eaves - m * over + lift, -L), W(k * (half + over), h.eaves - m * over + lift, L), W(0, h.ridge + lift, L), W(0, h.ridge + lift, -L)], thick),
  )
}

// ── P1 · the nave's shell, its lower roof and porch, its glazing ─────────────────────────────────────────────────

/** the porch's runs along the north side (u), where no block stands against the wall */
const PORCH: [number, number][] = [
  [UW, -116.6],
  [-91.2, -18.4],
  [9.4, UE],
]

function shell(): Part[] {
  const g = 'P1'
  const vh = (VS + VC) / 2
  const va = (VC + VG) / 2
  const parts: Part[] = [
    // the high body: the south wall to its eave, the short steep slope to the ridge, the upper roof falling north to the
    // clerestory's face (the bays sit on its roof)
    hall('nave-high', g, 'grey', [UW, VS, UE, VC], 'u', EAVE_S, RIDGE, [[VS - vh, 0], [VC - vh, 0], [VC - vh, TOP_N], [V_RIDGE - vh, RIDGE], [VS - vh, EAVE_S]]),
    // the aisle: from 12 m against the clerestory's face down to the glass wall set back under the porch
    hall('nave-aisle', g, 'grey', [UW, VC, UE, VG], 'u', yAisle(VG), AISLE_HI, [[VC - va, 0], [VG - va, 0], [VG - va, yAisle(VG)], [VC - va, AISLE_HI]]),
  ]
  // the aisle's rust roof, GAP over it, one sheet a bay; the porch's sheets carry on down to the eave where no block
  // stands, on slender columns
  for (let k = 0; k < BAYS; k++) {
    const [u0, u1] = [UW + k * BAY, UW + (k + 1) * BAY]
    const y = (v: number) => yAisle(v) + GAP + SHEET
    parts.push(sheet(`aisle-roof-${k + 1}`, g, 'rust', [N(u0, y(VC), VC), N(u1, y(VC), VC), N(u1, y(VG), VG), N(u0, y(VG), VG)], SHEET))
  }
  let n = 0
  let col = 0
  const y = (v: number) => yAisle(v) + GAP + SHEET
  const VCOL = VE - 0.4
  for (const [a, b] of PORCH) {
    const pieces = Math.max(1, Math.round((b - a) / 20))
    for (let k = 0; k < pieces; k++) {
      const [u0, u1] = [a + ((b - a) * k) / pieces, a + ((b - a) * (k + 1)) / pieces]
      parts.push(sheet(`porch-roof-${++n}`, g, 'rust', [N(u0, y(VG), VG), N(u1, y(VG), VG), N(u1, y(VE), VE), N(u0, y(VE), VE)], SHEET))
    }
    // columns about every 6.5 m, under the eave, a little in from the run's ends
    const cols = Math.max(1, Math.round((b - a) / 6.5))
    for (let k = 0; k <= cols; k++) {
      const u = a + 0.4 + ((b - a - 0.8) * k) / cols
      parts.push({ kind: 'beam', id: `porch-column-${++col}`, group: g, role: 'steel', from: N(u, 0, VCOL), to: N(u, yAisle(VCOL) + GAP, VCOL), width: 0.3, depth: 0.3 })
    }
  }
  // the glazing: the south wall's glass band (7 m) either side of the entrance box and in the notch, the north glass
  // wall under the porch, both gables' bands (the west one either side of its entrance box); each 0.3 m proud
  const glass = (id: string, r: R4, h: number) => parts.push(box(id, g, 'glass', r, 0, h))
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

// ── P2 · the stepped roof bays and the clerestory band ───────────────────────────────────────────────────────────

/**
 * The upper roof: the south slope's plain sheets (one a bay, GAP over the high body), and the north slope's 12 bay
 * panels, each tilted along the nave: its east end's underside level with the south sheets' top at the ridge, its west
 * end RISE higher, overhanging the clerestory to OVER_N. At each panel's west end a dark riser (glazed) closes the step
 * down to the panel west of it (at the west gable, down to the gable's top); along the ridge a pale fascia closes the
 * step from the south sheet up to the raised panel.
 */
function bays(): Part[] {
  const g = 'P2'
  const parts: Part[] = []
  const flat = GAP + PANEL
  const lo = flat + PANEL
  const hi = lo + RISE
  const s = (u: number, v: number, d: number) => N(u, ySouth(v) + d, v)
  const nn = (u: number, v: number, d: number) => N(u, yNorth(v) + d, v)
  for (let k = 0; k < BAYS; k++) {
    const [u0, u1] = [UW + k * BAY, UW + (k + 1) * BAY]
    parts.push(sheet(`roof-s-${k + 1}`, g, 'rust', [s(u0, VS, flat), s(u1, VS, flat), s(u1, V_RIDGE, flat), s(u0, V_RIDGE, flat)], PANEL))
    parts.push(sheet(`bay-${k + 1}`, g, 'rust', [nn(u0, V_RIDGE, hi), nn(u1, V_RIDGE, lo), nn(u1, OVER_N, lo), nn(u0, OVER_N, hi)], PANEL))
    // the riser under this panel's raised west end: from the top of the panel west of it (or the gable's top) up to
    // this one's underside, in the plane of their ends (it abuts them, never overlaps)
    const a = k === 0 ? 0 : lo
    parts.push(sheet(`riser-${k + 1}`, g, 'glass', [nn(u0, V_RIDGE, a), nn(u0, OVER_N, a), nn(u0, OVER_N, hi - PANEL), nn(u0, V_RIDGE, hi - PANEL)], 0))
    // the ridge's fascia: from the south sheet's top up to the panel's underside, a sliver of a triangle to its east end
    parts.push(sheet(`fascia-${k + 1}`, g, 'white', [N(u0, RIDGE + flat, V_RIDGE), N(u1, RIDGE + flat, V_RIDGE), N(u0, RIDGE + hi - PANEL, V_RIDGE), N(u0, RIDGE + hi - PANEL, V_RIDGE)], 0))
  }
  // the clerestory: the north-facing glass band on the high body's face, under the bays' overhang, GAP clear of the
  // aisle's roof sheets below; its top at the body's roof
  const v1 = VC + 0.3
  const bottom = yAisle(VC) + GAP + SHEET + GAP
  const top = yNorth(v1)
  parts.push(box('clerestory', g, 'glass', [UW, VC, UE, v1], bottom, top - bottom))
  return parts
}

// ── P3 · the entrance boxes, their crowns, the sign and the banners ──────────────────────────────────────────────

/** the entrance boxes' glass height, the crown's band (its bottom to the box's top) and the crown's stand-off */
const BOX_H = 12.5
const CROWN = 4.5
const CROWN_OFF = 0.3

/**
 * An entrance box: glass on u0…u1 × v0…v1, BOX_H tall; round its upper CROWN m a W-braced mesh crown (a lattice 0.4 m
 * thick, CROWN_OFF out from the glass) on the faces it names (the nave's wall closes the others); a low rust roof slab
 * over it all.
 */
function entrance(key: string, [u0, v0, u1, v1]: R4, faces: ('s' | 'n' | 'w' | 'e')[]): Part[] {
  const g = 'P3'
  const parts: Part[] = [box(`entrance-${key}`, g, 'glass', [u0, v0, u1, v1], 0, BOX_H)]
  const yc = BOX_H - CROWN / 2
  const [a0, a1, b0, b1] = [u0 - CROWN_OFF, u1 + CROWN_OFF, v0 - CROWN_OFF, v1 + CROWN_OFF]
  const run: Record<string, [V3, V3]> = {
    s: [N(a0, yc, b0), N(a1, yc, b0)],
    n: [N(a0, yc, b1), N(a1, yc, b1)],
    w: [N(a0, yc, faces.includes('s') ? b0 : v0), N(a0, yc, faces.includes('n') ? b1 : v1)],
    e: [N(a1, yc, faces.includes('s') ? b0 : v0), N(a1, yc, faces.includes('n') ? b1 : v1)],
  }
  for (const f of faces) parts.push({ kind: 'truss', id: `crown-${key}-${f}`, group: g, role: 'steel', from: run[f]![0], to: run[f]![1], width: 0.4, depth: CROWN })
  parts.push(box(`entrance-${key}-roof`, g, 'rust', [a0 - 0.1, faces.includes('s') ? b0 - 0.1 : v0, a1 + 0.1, faces.includes('n') ? b1 + 0.1 : v1], BOX_H, 0.5))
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

// ── P4 · Pabellón 2, the NW annex, the glass box, the Lewis chimney ──────────────────────────────────────────────

function annexes(): Part[] {
  const g = 'P4'
  const pab = hall('pabellon-2', g, 'grey', [29.6, -31.6, 72.5, VS], 'u', 7, 9.5)
  const annex = hall('annex', g, 'rust', [-116.6, VG, -91.2, 40.9], 'v', 5.5, 8.5)
  const parts: Part[] = [pab, ...roofOn(pab, 'pabellon-2-roof', 'rust', 0.4, 0.2), annex, ...roofOn(annex, 'annex-roof', 'rust', 0.4, 0.2)]
  // Pabellón 2's two small gabled porches on its south face (the site plan's bumps)
  for (const [k, u] of [[1, 41], [2, 61]] as const) {
    const p = hall(`pabellon-2-porch-${k}`, g, 'grey', [u - 3, -35, u + 3, -31.6], 'v', 4, 5.5)
    parts.push(p, ...roofOn(p, `pabellon-2-porch-${k}-roof`, 'rust', 0.3, 0.15))
  }
  // the annex's two tall ochre doors on its west face, 0.15 m proud
  for (const [k, v] of [[1, 24.6], [2, 33.8]] as const) parts.push(box(`annex-door-${k}`, g, 'accent', [-116.75, v - 1.7, -116.6, v + 1.7], 0, 4.8))
  // the flat-roofed dark glass box beside the tubes' landing block
  parts.push(box('glass-box', g, 'glass', [-0.6, VG, 9.4, 24], 0, 9.2), box('glass-box-roof', g, 'rust', [-0.6, VG, 9.7, 24.3], 9.2, 0.4))
  // the Lewis chimney in its walled yard at Pabellón 2's east end (where OSM's outline wraps it): a tapering concrete
  // stack with bands, a lip, and a ladder on brackets 0.25 m off it from its foot to the lip
  parts.push(wall('chimney-yard-s', g, 'grey', 72.5, -31.6, 87.8, -31.6, 3, 0.4), wall('chimney-yard-e', g, 'grey', 87.8, -31.6, 87.8, VS, 3, 0.4))
  const [cu, cv] = [78.6, -27.8]
  const [r0, r1, h] = [2.3, 1.7, 42]
  parts.push(lathe('chimney', g, 'concrete', N(cu, 0, cv), [[r0, 0], [r1, h], [r1 + 0.18, h], [r1 + 0.18, h + 1], [r1 - 0.2, h + 1], [r1 - 0.2, h + 0.6], [0, h + 0.6]], 16, { bands: [8, 16, 24, 32, 40] }))
  parts.push({ kind: 'truss', id: 'chimney-ladder', group: g, role: 'steel', from: N(cu, 0, cv - r0 - 0.35), to: N(cu, h, cv - r1 - 0.35), width: 0.6, depth: 0.2, yaw: YAW_U })
  return parts
}

// ── P5 · the Domo, its plinth, its tubes and their landing block ─────────────────────────────────────────────────

/** the Domo's centre (u, v), its sphere's radius and its centre's height (18 m to the top), the plinth's radius and height */
export const DOMO: V2 = [-8.5, 44.1]
const R_DOMO = 10.8
const Y_DOMO = 7.2
const R_PLINTH = 10.3
const H_PLINTH = 3
/** the tubes' radius, the lower one's axis height, the gap between them, where they start (in the block) and their u */
const R_TUBE = 1.65
const TUBE_U = -8.5
const TUBE_V0 = 24

function domo(): Part[] {
  const g = 'P5'
  const at = N(DOMO[0], 0, DOMO[1])
  // the sphere, cut where it sits on its plinth: a faceted lathe
  const sphere: [number, number][] = [[0, H_PLINTH]]
  const a0 = Math.asin((H_PLINTH - Y_DOMO) / R_DOMO)
  for (let k = 0; k <= 10; k++) {
    const a = a0 + ((Math.PI / 2 - a0) * k) / 10
    sphere.push([Math.max(0, R_DOMO * Math.cos(a)), Y_DOMO + R_DOMO * Math.sin(a)])
  }
  const block = hall('landing-block', g, 'glass', [-18.4, VG, -0.6, 25], 'v', 6.5, 9)
  // the tubes: laid along v, capsule-ended, from 1 m inside the block's north face into the plinth (the lower) and the
  // sphere (the upper, resting on the lower)
  const capsule = (L: number): [number, number][] => [[0, 0], [1.1, 0.15], [1.5, 0.6], [R_TUBE, 1.3], [R_TUBE, L - 1.3], [1.5, L - 0.6], [1.1, L - 0.15], [0, L]]
  const axis = N(0, 0, 1)
  const yUp = 2 * R_TUBE + 0.1 + R_TUBE
  const vIn = (y: number, r: number) => DOMO[1] - Math.sqrt(r * r - y * y)
  return [
    lathe('domo-plinth', g, 'rust', at, [[R_PLINTH, 0], [R_PLINTH, H_PLINTH], [0, H_PLINTH]], 24),
    lathe('domo', g, 'bluegrey', at, sphere, 24),
    block,
    ...roofOn(block, 'landing-roof', 'rust', 0.3, 0.2),
    lathe('tube-lower', g, 'bluegrey', N(TUBE_U, R_TUBE, TUBE_V0), capsule(vIn(0, R_PLINTH) + 1.2 - TUBE_V0), 16, { axis }),
    lathe('tube-upper', g, 'bluegrey', N(TUBE_U, yUp, TUBE_V0), capsule(vIn(yUp - Y_DOMO, R_DOMO) + 1.3 - TUBE_V0), 16, { axis }),
  ]
}

// ── P6 · the globe and its pool, the reflecting pool and its weir, the stone disc ────────────────────────────────

/** a rectangular basin: its rim walls (h tall, 0.3 thick, on the rectangle's lines, `skip` naming sides another basin's
 *  wall closes) and its water WATER_DROP under the rim, filling the inside */
function basin(id: string, group: Group, [u0, v0, u1, v1]: R4, h: number, skip: ('s' | 'n' | 'w' | 'e')[] = []): Part[] {
  const t = 0.3
  const sides: Record<string, [number, number, number, number]> = { s: [u0, v0, u1, v0], e: [u1, v0, u1, v1], n: [u1, v1, u0, v1], w: [u0, v1, u0, v0] }
  const parts: Part[] = []
  for (const [k, [a, b, c, d]] of Object.entries(sides)) if (!skip.includes(k as never)) parts.push(wall(`${id}-rim-${k}`, group, 'concrete', a, b, c, d, h, t))
  parts.push(floor(`water-${id}`, group, 'glass', rectUV(u0 + t / 2, v0 + t / 2, u1 - t / 2, v1 - t / 2), h - 0.06))
  return parts
}

/** the globe's centre (u, v), its radius, the rings' radius (a band), its base drum */
const GLOBE: V2 = [-38, -30.5]
const R_GLOBE = 3.6
const R_RING = 0.15
const BASE: [number, number] = [0.8, 0.6]

function water(): Part[] {
  const g = 'P6'
  // the globe's shallow pool (OSM's fountain), long, from west of the globe to in front of the main box's west half
  // (entrance-globe-sculpture-day.webp: the globe in the water, the pots along its front, running on toward the box)
  const parts: Part[] = [...basin('globe', g, [-47, -35, -14, -26], 0.45)]
  // the globe: a drum in the pool, five open meridian rings meeting at the poles, the lowest point resting on the drum,
  // and three cut continents spanning between rings
  parts.push(lathe('globe-base', g, 'rust', N(GLOBE[0], 0, GLOBE[1]), [[BASE[0], 0], [BASE[0], BASE[1]], [0, BASE[1]]], 16))
  const yc = BASE[1] + R_GLOBE + R_RING - 0.05
  const on = (th: number, ph: number): V3 => N(GLOBE[0] + R_GLOBE * Math.cos(ph) * Math.cos(th), yc + R_GLOBE * Math.sin(ph), GLOBE[1] + R_GLOBE * Math.cos(ph) * Math.sin(th))
  const RINGS = 5
  const th = (i: number) => (i * Math.PI) / RINGS + 0.3
  for (let i = 0; i < RINGS; i++) {
    parts.push({ kind: 'pipe', id: `globe-ring-${i + 1}`, group: g, role: 'rust', r: R_RING, closed: true, points: Array.from({ length: 16 }, (_, j) => on(th(i), (j / 16) * Math.PI * 2)) })
  }
  const deg = Math.PI / 180
  for (const [k, i, a, b] of [[1, 0, -10, 45], [2, 2, -35, 25], [3, 3, 10, 55]] as const) {
    parts.push(sheet(`globe-continent-${k}`, g, 'bluegrey', [on(th(i), a * deg), on(th(i + 1), a * deg), on(th(i + 1), b * deg), on(th(i), b * deg)], 0.04))
  }
  // the reflecting pool east of the Domo, its long axis pointing at it (domo-tubes-fountain.webp): an upper basin
  // spilling over its weir into a shallow lower one at its east end, 3 m clear of the plinth
  parts.push(...basin('fountain', g, [5, 37, 19, 44], 0.8), ...basin('fountain-weir', g, [19, 37, 22.5, 44], 0.35, ['w']))
  // the big rust stone disc standing on its edge, facing east, north-east of the Domo beyond the benches
  parts.push(lathe('stone-disc', g, 'rust', N(-0.35, 2.3, 59), [[0, 0], [2.3, 0], [2.3, 0.7], [0, 0.7]], 20, { axis: N(1, 0, 0) }))
  return parts
}

// ── P7 · the plazas, the paths and the Foro al aire libre ────────────────────────────────────────────────────────

/** paving's top (m): every floor's, the forum's terraces above it */
const PAVE = 0.1
/** the forum's centre (u, v), its floor's radius */
const FORUM: V2 = [52, -85]

function ground(): Part[] {
  const g = 'P7'
  const vg = VG + 0.3
  const parts: Part[] = [
    // the north lobe round the Domo, from under the porch out ~56 m (the site plan's bulge)
    floor('plaza-north', g, 'concrete', [[-62, vg], [42, vg], ...arc(-10, vg, 52, 56, 0, Math.PI, 24).slice(1, -1)], PAVE),
    // the concrete plazas north-west (round the annex) and west (the west entrance)
    floor('plaza-nw', g, 'concrete', rectUV(-125, vg, -62, 60), PAVE),
    floor('plaza-west', g, 'concrete', rectUV(-160, -30, -125, 60), PAVE),
    // the paved porch walk east of the lobe, and on round the east gable
    floor('path-north', g, 'concrete', rectUV(42, vg, 126, 24), PAVE),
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
  return parts
}

// ── P8 · the street furniture ─────────────────────────────────────────────────────────────────────────────────────

function furniture(): Part[] {
  const g = 'P8'
  const parts: Part[] = []
  // corten bollards along the globe pool's south edge, a chain slung between each pair
  const n = 18
  const post = (k: number): V2 => [-47.6 + (33.2 * k) / n, -35.9]
  for (let k = 0; k <= n; k++) {
    const [u, v] = post(k)
    parts.push(lathe(`bollard-${k + 1}`, g, 'rust', N(u, 0, v), [[0.17, 0], [0.1, 0.95], [0, 0.95]], 4, { yaw: YAW_U + Math.PI / 4 }))
    if (k) {
      const [a, b] = [post(k - 1), post(k)]
      parts.push({ kind: 'pipe', id: `chain-${k}`, group: g, role: 'steel', r: 0.03, points: [N(a[0], 0.6, a[1]), N(b[0], 0.6, b[1])] })
    }
  }
  // the corten "1" totem in front of the main box, east of the pool
  parts.push(box('totem-1', g, 'rust', [-8.35, -28.7, -7.65, -28.35], 0, 3))
  // topiary balls in white pots: a row between the pool and the nave's wall west of the box, three by the box
  const pots: V2[] = [...Array.from({ length: 8 }, (_, k): V2 => [-46 + k * 2.5, -22]), [-3.2, -28.2], [-1.8, -29.6], [-0.4, -28.2]]
  pots.forEach(([u, v], k) => {
    parts.push(lathe(`pot-${k + 1}`, g, 'white', N(u, 0, v), [[0, 0], [0.26, 0], [0.38, 0.55], [0.42, 0.62], [0, 0.62]], 12))
    const ball: [number, number][] = Array.from({ length: 7 }, (_, j) => {
      const a = -Math.PI / 2 + (j * Math.PI) / 6
      return [Math.max(0, 0.5 * Math.cos(a)), 0.5 + 0.5 * Math.sin(a)]
    })
    parts.push(lathe(`topiary-${k + 1}`, g, 'green', N(u, 0.5, v), ball, 10))
  })
  // the row of tall flagpoles along the south-east walk (aerial-from-west-close)
  for (let k = 0; k < 15; k++) parts.push(lathe(`flagpole-${k + 1}`, g, 'white', N(20 + k * 6.4, 0, -45), [[0.12, 0], [0.07, 13], [0, 13]], 6))
  // granite block benches in a row along the reflecting pool's north side
  for (let k = 0; k < 4; k++) parts.push(box(`bench-${k + 1}`, g, 'concrete', [5.5 + k * 4, 46.4, 7.9 + k * 4, 47], 0, 0.45))
  return parts
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const PARTS: Part[] = [...shell(), ...bays(), ...entrances(), ...annexes(), ...domo(), ...water(), ...ground(), ...furniture()]

// ── Nave Lewis's own rules ────────────────────────────────────────────────────────────────────────────────────────

const byId = (parts: Part[], id: string) => parts.find((p) => p.id === id)
const fmt = (q: V3) => `(${q.map((c) => c.toFixed(1)).join(', ')})`

/** the bays tile the ridge, gable to gable, BAYS of them, without gaps or overlaps */
function baysTile(parts: Part[]): string[] {
  const spans = parts
    .filter((p): p is Canopy => p.kind === 'canopy' && /^bay-\d+$/.test(p.id))
    .map((p) => {
      const us = p.corners.map((c) => UV(c[0], c[2])[0])
      return [Math.min(...us), Math.max(...us), p.id] as const
    })
    .sort((a, b) => a[0] - b[0])
  const out: string[] = []
  if (spans.length !== BAYS) out.push(`bays: ${spans.length} bay panels, not ${BAYS}`)
  if (spans.length && (Math.abs(spans[0]![0] - UW) > 0.01 || Math.abs(spans[spans.length - 1]![1] - UE) > 0.01)) out.push(`bays: the panels run ${spans[0]![0].toFixed(2)}…${spans[spans.length - 1]![1].toFixed(2)}, not gable to gable`)
  for (let k = 1; k < spans.length; k++) {
    const gap = spans[k]![0] - spans[k - 1]![1]
    if (Math.abs(gap) > 0.01) out.push(`bays: ${spans[k - 1]![2]} and ${spans[k]![2]} ${gap > 0 ? 'leave a gap of' : 'overlap by'} ${Math.abs(gap).toFixed(2)} m`)
  }
  return out
}

/** both tubes start inside the landing block and end inside the Domo (its sphere or its plinth) */
function tubesLand(parts: Part[]): string[] {
  const out: string[] = []
  const block = byId(parts, 'landing-block')
  const domes = ['domo', 'domo-plinth'].map((id) => byId(parts, id)).filter((p): p is Part => !!p)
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

/** the clerestory's glass stops GAP short of the aisle's roof sheets under it and the bays' overhang over it */
function clerestoryClear(parts: Part[]): string[] {
  const glass = byId(parts, 'clerestory')
  if (!glass) return []
  const b = boundsOf(glass)
  const out: string[] = []
  const sheets = parts.filter((p): p is Canopy => p.kind === 'canopy' && /^(aisle-roof|bay)-/.test(p.id))
  // over its whole face: its bottom edge over the aisle's sheets, its top edge under the bays
  for (let k = 0; k <= 40; k++) {
    const u = UW + ((UE - UW) * k) / 40
    for (const v of [VC + 0.01, VC + 0.29]) {
      const [x, z] = P(u, v)
      const low = b.min[1]
      const high = b.max[1]
      for (const s of sheets) {
        const d0 = distanceTo(s, [x, low, z])
        const d1 = distanceTo(s, [x, high, z])
        if (Math.min(d0, d1) < GAP - 0.005) {
          out.push(`clerestory: the glass comes ${Math.min(d0, d1).toFixed(3)} m from ${s.id} at u ${u.toFixed(1)} (it must stop ${GAP} m short)`)
          return out
        }
      }
    }
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'nave-high', 'nave-aisle', 'aisle-roof-1', 'porch-roof-1', 'roof-s-1', 'bay-1', 'bay-12', 'riser-2', 'fascia-1', 'clerestory',
  'entrance-s', 'entrance-w', 'entrance-e', 'crown-s-s', 'crown-w-w', 'crown-e-e', 'sign', 'banners-s', 'banners-e',
  'pabellon-2', 'annex', 'glass-box', 'chimney', 'chimney-ladder',
  'domo', 'domo-plinth', 'tube-lower', 'tube-upper', 'landing-block',
  'globe-base', 'globe-ring-1', 'water-globe', 'water-fountain', 'water-fountain-weir', 'stone-disc',
  'plaza-north', 'plaza-south', 'plaza-nw', 'forum-floor', 'forum-terrace-1',
  'bollard-1', 'chain-1', 'totem-1', 'pot-1', 'topiary-1',
]

/** Nave Lewis's spec for the kit's checkBlueprint: all eight groups, its site (the nave is 250 m long, its plazas reach
 *  90 m south), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-170, 150], z: [-125, 130] },
  crossings: [],
  rules: [baysTile, tubesLand, clerestoryClear],
  coplanar: true,
}

/** Nave Lewis's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
