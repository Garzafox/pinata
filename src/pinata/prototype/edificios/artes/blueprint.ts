// PROTOTYPE — the Centro de las Artes's blueprint: its two brick naves, their annexes, the pylon and the water tower, and
// the paving round them, as plain, typed data (no three.js), every part of docs/reference/places/fundidora/
// artes-anatomy.md, laid out at real scale for its styles to build on. Tier L, walked round only (the user,
// 2026-09-29): the naves and annexes are solid; the plazas, the court between the naves and the aprons are walkable.
// Metres; the origin is the midpoint of the naves' OSM centroids (./info.ts), ground at y = 0, north −z, east +x;
// written in the naves' frame (./info.ts N, P): u along them (ESE, bearing 108°), v across them (NNE, bearing 18°).
//
// ORIENTATION, and the evidence for it
// - Both naves are OSM's rectangles (345533997: 71.25 × 38.6 m; 345533996: 70.35 × 36.55 m), their long walls at 108°,
//   on one axis 98 m apart (CdA I west, CdA II east). The Cineteca is inside CdA I: the user's labelled satellite (u01)
//   pins "Cineteca y Fototeca Nuevo León" on it, OSM's cinema node 1859153895 and es.wikipedia's coordinates both fall
//   inside its footprint, and CONARTE's sources put the Cineteca and the Fototeca in the Nave Taller de Máquinas and the
//   Teatro and galleries in the Nave de Vaciados ("Centro de las Artes – Nave Dos").
// - The SECTION (both naves; u12, u03, u14, w03, u13, the satellite's bands): a tall NAVE, a symmetric gable (19.8 m
//   ridge, 16 m eaves; three tall arches in each gable end, u04, u12), with a lean-to AISLE along each long side under
//   it: the SOUTH aisle broad (10.5–10.7 m, from a 10 m eave on brackets up to 13 m), a tall band of CLERESTORY glass
//   over it on the nave's south wall (u12: "the tall glazing band under a deep eave"); the NORTH aisle narrow (6.5 m
//   and 4.25 m) and higher (12 → 13.8 m), a short glazed step over it (the satellite's dark 3 m shadow band north of the
//   brown one). Widths from the Esri crop, measured across both roofs (artes-anatomy.md §3): pale = the south aisle and
//   the nave's south slope, brown = the nave's north slope, dark = the north step's shadow and the north aisle.
// - The photos' direction: u03, u12 and the conarte photo look north-east at CdA I's WEST gable and SOUTH side (the
//   broad aisle and the clerestory are on the south, as the aerials from the south-east show, u14 and w03); u04 looks
//   straight at a gable with the Cineteca's entrance under a dark flat canopy (the west one, as u12 shows a glazed door
//   under a dark canopy there); w01 (2022, geotagged 4 m east of the east gable) the east gable's glass porch.
// - CdA II's annexes (u01, u02, u14, w03, the satellite): a gabled brick hall joined to its north side's west half (the
//   "Comité Técnico del Instituto de Movilidad", u01; its oculus gable faces west, u02) with a steel lattice pylon by its
//   west gable (u02); at its south-east corner a taller gabled block with its gable to the south and a white chimney
//   (u14, w03), a fenced plant yard south of it (the satellite). East of it, on the lawn before the east gable, the
//   riveted water tower on four splayed legs (w02; u01's "Tanque Elevado").
// - CdA II's entrance: on its south side, 12 m east of its middle, a glazed door under "CENTRO DE LAS ARTES" with the
//   TEATRO and EXPOSICIONES banners (w04; w03 shows the big arched doorway there).
// - The grounds (the satellite, park.json's paths, u03, u04): a paved plaza before CdA I's west gable out to the concrete
//   path round it; an apron before its east gable, down the court between the naves to the sculpture court (the park's
//   square footway loop); CdA II's apron from its door to the path south of it. Lawn elsewhere (the park's).
// - The Papalote's boundary (the user, 2026-09-29): the diagonal footpath along CdA I's south side (v ≈ −37); nothing
//   here lies south of it (this building's rule `boundary`). Niños CONARTE (431291250) and Muscera (431291255) south of
//   CdA II stay park buildings; the IMAX nave (431291252) and the logo nave (431291254) are the Papalote's.
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with the Centro's own rules: every roof sheet lies 6 cm over its
// roof (never flush, never floating), every clerestory band stands 6 cm off its wall and clear of the sheets round it,
// and nothing crosses the Papalote's path.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { boundsOf, distanceTo, hallW } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Flags, Group, Hall, Part, Role, Sign, Truss, V2, V3, Vessel, Wall } from '../kit/parts'
import { AXIS, HALL_U, HALL_V, HEIGHT, N, NAVES, P, UV, YAW_BOX, facing } from './info'

/** the Centro's groups (the anatomy's parts) */
export type ArtesGroup = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6'
export const GROUPS: Record<ArtesGroup, string> = {
  A1: 'Centro de las Artes I, the Nave Taller de Máquinas (the Cineteca and the Fototeca): the nave and its aisles, their roof sheets, the clerestories',
  A2: "CdA I's entrances and additions: the Cineteca's canopy, sign and banners on the west gable, the glass porch on the east gable, the low block at the south-east corner",
  A3: 'Centro de las Artes II, the Nave de Vaciados (the Teatro and the galleries): the nave and its aisles, their roof sheets, the clerestories, its south entrance, sign and banners',
  A4: "CdA II's annexes: the NW annex hall (Comité Técnico), the SE annex with its chimney, the fenced plant yard and its units",
  A5: 'the lattice pylon by the NW annex, the water tower (Tanque Elevado) east of CdA II',
  A6: 'the grounds: the west plaza, the east apron and the sculpture court between the naves, CdA II\'s entrance apron, the sculptures',
}

// ── the naves' dimensions (metres) ────────────────────────────────────────────────────────────────────────────────

/** the section's heights: the south aisle's eave and its top against the nave, the nave's eaves and ridge, the north
 *  aisle's top against the nave and its eave */
const S_EAVE = 10
const S_TOP = 13
const NAVE_EAVE = 16
const RIDGE = HEIGHT
const N_TOP = 13.8
const N_EAVE = 12
/** each nave's aisles, south and north (the satellite: artes-anatomy.md §3) */
const AISLES = { cda1: { s: 10.5, n: 6.5 }, cda2: { s: 10.7, n: 4.25 } } as const

/** the roof sheets: GAP clear of the roof, THICK thick (they hang it under their corners), LIFT over the roof line */
const GAP = 0.06
const THICK = 0.08
const LIFT = GAP + THICK
/** how far the sheets run past the eaves: the south aisle's deep eave on brackets, the nave's over its clerestories,
 *  the north aisle's; past the gables; and into the wall they rise against */
const OVER_S = 1.0
const OVER_NAVE = 0.6
const OVER_N = 0.5
const OVER_GABLE = 0.3
const INTO = 0.1
/** the clerestory bands: 6 cm off the wall, 0.1 thick, from over the aisle's sheet to under the nave's */
const GLASS_OFF = 0.06
const GLASS_T = 0.1
const GLASS_TOP = 15.85
const GLASS_S = 13.25
const GLASS_N = 14.1

/** CdA II's SE annex: from 18.4 m east of the nave's middle to 0.3 past its east gable, from 0.3 south of its south wall
 *  to 0.3 into the nave (it covers the aisle there); its gable to the south */
const SE_FROM = 18.4
const SE_EAVE = 13.3
const SE_RIDGE = 15.4
/** CdA II's NW annex (u01, u02, the satellite): along its north side's west half, 0.3 into its north wall */
const NW = { u0: -31.62, u1: -7.62, v1: 33.62, eaves: 10, ridge: 13.2 }

/** paving tops over the ground (10 cm) */
const PAVE = 0.1

/** the massing's tints */
const PAINT = {
  /** the naves' red brick (u03, u12) */
  brick: '#a64f37',
  /** the roof sheets' terracotta orange (u13, u14) */
  roof: '#c46b3b',
  /** the clerestories' and the doors' dark glass */
  glass: '#3d5563',
  /** the Cineteca's dark canopy and porch box, the signs' boards */
  dark: '#33363a',
  /** the low white block */
  white: '#e7e3d9',
  /** the plant yard's grey units, its concrete floor */
  unit: '#9a9d9e',
  /** the chimney's white render */
  chimney: '#ece8df',
  /** the water tower's dark riveted steel, the pylon's rusty lattice */
  tank: '#584b43',
  pylon: '#74523f',
  /** the pale paving (its terracotta bands are a style's) */
  paving: '#d3cec3',
  /** the sculptures: the polychrome one on CdA I's lawn (u03), the court's */
  gold: '#d9b33b',
  pink: '#c9566f',
  steel: '#8d9296',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders in the frame ─────────────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1 (frame), h tall */
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(v1 - v0), h, Math.abs(u1 - u0)], yaw: YAW_BOX,
})
/** a hall on u0…u1 × v0…v1, its length along u (or along v), a gable (or its own section, x = v from its middle) */
function hall(id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, along: 'u' | 'v', eaves: number, ridge: number, section?: V2[]): Hall {
  const [lu, lv] = [Math.abs(u1 - u0), Math.abs(v1 - v0)]
  return {
    kind: 'hall', id, group, role, at: P((u0 + u1) / 2, (v0 + v1) / 2), yaw: along === 'u' ? HALL_U : HALL_V,
    length: along === 'u' ? lu : lv, width: along === 'u' ? lv : lu, eaves, ridge, ...(section ? { section } : {}),
  }
}
/** a roof sheet (or any card) on four world corners */
const sheet = (id: string, group: Group, role: Role, corners: [V3, V3, V3, V3], thick: number): Canopy => ({
  kind: 'canopy', id, group, role, corners, thick, posts: false,
})
/** a floor on the ground: its top at y, solid down to the ground */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number): Deck => ({
  kind: 'deck', id, group, role, y, thick: y, rails: false, outline: outline.map(([u, v]) => P(u, v)),
})
/** a wall on the ground from (u0, v0) to (u1, v1) */
const wall = (id: string, group: Group, role: Role, u0: number, v0: number, u1: number, v1: number, height: number, thick: number): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
/** a member from → to (frame points (u, y, v)) */
const beam = (id: string, group: Group, role: Role, [u0, y0, v0]: V3, [u1, y1, v1]: V3, w: number): Beam => ({
  kind: 'beam', id, group, role, from: N(u0, y0, v0), to: N(u1, y1, v1), width: w, depth: w, yaw: -AXIS,
})

/**
 * A gable roof of two sheets LIFT over a gabled hall's own roof, running `over` past its eaves and `overGable` past its
 * gables: in the hall's frame, each sheet from an eave to the ridge.
 */
function roofOn(h: Hall, id: string, over: number, overGable: number): Canopy[] {
  const half = h.width / 2
  const m = (h.ridge - h.eaves) / half
  const L = h.length / 2 + overGable
  return ([1, -1] as const).map((k) =>
    paint(sheet(`${id}-${k > 0 ? 'a' : 'b'}`, h.group, 'rust', [
      hallW(h, k * (half + over), h.eaves - m * over + LIFT, -L), hallW(h, k * (half + over), h.eaves - m * over + LIFT, L),
      hallW(h, 0, h.ridge + LIFT, L), hallW(h, 0, h.ridge + LIFT, -L),
    ], THICK), PAINT.roof),
  )
}

// ── the naves (A1, A3) ────────────────────────────────────────────────────────────────────────────────────────────

type NaveKey = keyof typeof NAVES
/** a nave's section across it (x = v from its middle, north +): the south aisle's lean-to, the clerestory's face, the
 *  nave's gable, the north step and the north aisle's lean-to; and the x of its walls (a south, b clerestory, r ridge,
 *  c north step, e north) */
function sectionOf(key: NaveKey) {
  const a = -NAVES[key].width / 2
  const e = NAVES[key].width / 2
  const b = a + AISLES[key].s
  const c = e - AISLES[key].n
  const r = (b + c) / 2
  const section: V2[] = [[a, 0], [e, 0], [e, N_EAVE], [c, N_TOP], [c, NAVE_EAVE], [r, RIDGE], [b, NAVE_EAVE], [b, S_TOP], [a, S_EAVE]]
  return { a, b, c, e, r, section }
}
/** a point in a nave's own frame: x across it (north +), y up, z along it (east +) */
const naveW = (key: NaveKey, x: number, y: number, z: number): V3 => N(NAVES[key].u + z, y, NAVES[key].v + x)

/** a roof sheet over a nave's roof line p → q (section points), run e0 back past p and e1 on past q, along z0…z1 */
function naveSheet(key: NaveKey, id: string, group: Group, p: V2, q: V2, e0: number, e1: number, z0: number, z1: number): Canopy {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1])
  const d: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
  const p1: V2 = [p[0] - d[0] * e0, p[1] - d[1] * e0 + LIFT]
  const q1: V2 = [q[0] + d[0] * e1, q[1] + d[1] * e1 + LIFT]
  return paint(sheet(id, group, 'rust', [naveW(key, p1[0], p1[1], z0), naveW(key, q1[0], q1[1], z0), naveW(key, q1[0], q1[1], z1), naveW(key, p1[0], p1[1], z1)], THICK), PAINT.roof)
}

/** a nave: its brick body (one hall of its own section), its four roof sheets and its two clerestory bands. `southTo`
 *  stops the south aisle's sheet and band short of an annex standing over the aisle's east end */
function nave(key: NaveKey, group: Group, southTo?: number): Part[] {
  const { u, v, length: L, width: W } = NAVES[key]
  const { a, b, c, e, r, section } = sectionOf(key)
  const body = hall(key, group, 'rust', [u - L / 2, v - W / 2, u + L / 2, v + W / 2], 'u', S_EAVE, RIDGE, section)
  const g = L / 2 + OVER_GABLE
  const sTo = southTo ?? g
  const parts: Part[] = [
    paint(body, PAINT.brick),
    naveSheet(key, `${key}-roof-aisle-s`, group, [a, S_EAVE], [b, S_TOP], OVER_S, INTO, -g, sTo),
    naveSheet(key, `${key}-roof-nave-s`, group, [b, NAVE_EAVE], [r, RIDGE], OVER_NAVE, 0, -g, g),
    naveSheet(key, `${key}-roof-nave-n`, group, [r, RIDGE], [c, NAVE_EAVE], 0, OVER_NAVE, -g, g),
    naveSheet(key, `${key}-roof-aisle-n`, group, [c, N_TOP], [e, N_EAVE], INTO, OVER_N, -g, g),
  ]
  // the clerestories: the tall south band over the aisle, the short north one over the north step, GLASS_OFF off the wall
  const gEnd = southTo !== undefined ? southTo - 1.0 : L / 2 - 1.2
  parts.push(
    paint(box(`${key}-clerestory-s`, group, 'glass', [u - L / 2 + 1.2, v + b - GLASS_OFF - GLASS_T, u + gEnd, v + b - GLASS_OFF], GLASS_S, GLASS_TOP - GLASS_S), PAINT.glass),
    paint(box(`${key}-clerestory-n`, group, 'glass', [u - L / 2 + 1.2, v + c + GLASS_OFF, u + L / 2 - 1.2, v + c + GLASS_OFF + GLASS_T], GLASS_N, GLASS_TOP - GLASS_N), PAINT.glass),
  )
  return parts
}

// ── A2 · CdA I's entrances and additions ──────────────────────────────────────────────────────────────────────────

function cda1Entrances(): Part[] {
  const { u, v, length: L } = NAVES.cda1
  const { r } = sectionOf('cda1')
  const west = u - L / 2
  const east = u + L / 2
  const mid = v + r
  return [
    // the Cineteca's entrance in the west gable (u04, u12): glass doors 6 cm proud of the wall under a dark flat canopy
    // (set 0.1 into the wall), its name on the canopy's face, the CINETECA / FOTOTECA banners south of the door
    paint(box('cda1-entrance-w-glass', 'A2', 'glass', [west - 0.26, mid - 2.4, west - 0.06, mid + 2.4], 0, 3.6), PAINT.glass),
    paint(box('cda1-entrance-w-canopy', 'A2', 'steel', [west - 2.4, mid - 3.2, west + 0.1, mid + 3.2], 3.7, 1.2), PAINT.dark),
    paint({ kind: 'sign', id: 'cda1-sign', group: 'A2', role: 'white', text: 'CINETECA · FOTOTECA', at: N(west - 2.4, 4.3, mid), yaw: facing(-1, 0), size: [5.2, 0.8] } satisfies Sign, PAINT.dark),
    { kind: 'flags', id: 'cda1-banners', group: 'A2', role: 'accent', from: N(west - 0.12, 6.6, mid - 3.6), to: N(west - 0.12, 6.6, mid - 5.4), count: 2, size: [0.7, 3.2] } satisfies Flags,
    // the east gable's glass porch of the 2020s (w01): a glazed vestibule, a dark box over it (6 cm clear of the glass)
    paint(box('cda1-porch-e', 'A2', 'glass', [east - 0.1, mid - 3.5, east + 3.0, mid + 3.5], 0, 4.34), PAINT.glass),
    paint(box('cda1-porch-e-box', 'A2', 'steel', [east - 0.1, mid - 3.7, east + 3.2, mid + 3.7], 4.4, 2.4), PAINT.dark),
    // the low flat-roofed block at the south-east corner (the satellite's white roof, u01), 0.3 into the south wall
    paint(box('cda1-block-se', 'A2', 'white', [-26.5, -26.5, -12.5, v - NAVES.cda1.width / 2 + 0.3], 0, 4.5), PAINT.white),
  ]
}

// ── A3 · CdA II's entrance ────────────────────────────────────────────────────────────────────────────────────────

/** CdA II's door, along it from its middle (w03's arched doorway; w04) */
const CDA2_DOOR = 11.88

function cda2Entrance(): Part[] {
  const { u, v, width: W } = NAVES.cda2
  const door = u + CDA2_DOOR
  const south = v - W / 2
  return [
    paint(box('cda2-entrance-glass', 'A3', 'glass', [door - 2.3, south - 0.26, door + 2.3, south - 0.06], 0, 3.5), PAINT.glass),
    paint({ kind: 'sign', id: 'cda2-sign', group: 'A3', role: 'white', text: 'CENTRO DE LAS ARTES', at: N(door, 4.4, south), yaw: facing(0, -1), size: [5.6, 0.9] } satisfies Sign, PAINT.dark),
    // TEATRO and EXPOSICIONES, west of the door (w04)
    { kind: 'flags', id: 'cda2-banners', group: 'A3', role: 'accent', from: N(door - 3.2, 6.6, south - 0.12), to: N(door - 5.8, 6.6, south - 0.12), count: 2, size: [1.0, 4.4] } satisfies Flags,
  ]
}

// ── A4 · CdA II's annexes ─────────────────────────────────────────────────────────────────────────────────────────

function annexes(): Part[] {
  const { u, v, length: L, width: W } = NAVES.cda2
  const { b } = sectionOf('cda2')
  const out: Part[] = []
  // the SE annex over the south aisle's east end: its gable to the south, its eaves over the aisle's top (13 m), its
  // ridge under the nave's eave sheet
  const se = hall('annex-se', 'A4', 'rust', [u + SE_FROM, v - W / 2 - 0.3, u + L / 2 + 0.3, v + b + 0.3], 'v', SE_EAVE, SE_RIDGE)
  out.push(paint(se, PAINT.brick), ...roofOn(se, 'annex-se-roof', 0.4, 0.3))
  // its white chimney, standing from the ground inside it up through its roof (u14, w03)
  const [cx, , cz] = N(u + 27, 0, v - 9.4)
  out.push(paint({ kind: 'vessel', id: 'chimney', group: 'A4', role: 'white', at: [cx, 0, cz], profile: [[0.75, 0], [0.75, 18.8], [0.9, 19.1], [0.9, 19.5], [0, 19.5]], sides: 12 } satisfies Vessel, PAINT.chimney))
  // the fenced plant yard south of it: brick walls 2 m tall, a concrete floor, three units
  const y0 = u + SE_FROM
  const y1 = u + L / 2 + 0.3
  const face = v - W / 2 - 0.3
  const far = face - 6.4
  out.push(
    // (the side walls run 0.1 into the south one, which runs 6 cm past their outer faces: no face meets another flush)
    paint(wall('yard-w', 'A4', 'rust', y0 + 0.15, face + 0.15, y0 + 0.15, far + 0.05, 2, 0.3), PAINT.brick),
    paint(wall('yard-e', 'A4', 'rust', y1 - 0.15, face + 0.15, y1 - 0.15, far + 0.05, 2, 0.3), PAINT.brick),
    paint(wall('yard-s', 'A4', 'rust', y0 - 0.06, far, y1 + 0.06, far, 2, 0.3), PAINT.brick),
    // its floor runs under the walls and 0.3 under the annex
    paint(floor('yard-floor', 'A4', 'concrete', [[y0 + 0.15, face + 0.3], [y1 - 0.15, face + 0.3], [y1 - 0.15, far], [y0 + 0.15, far]], PAVE), PAINT.unit),
  )
  for (const [k, du] of [[1, 3.5], [2, 7.5], [3, 11.5]] as const) out.push(paint(box(`yard-unit-${k}`, 'A4', 'grey', [y0 + du - 1.2, face - 3.6, y0 + du + 1.2, face - 1.8], PAVE, 1.6), PAINT.unit))
  // the NW annex on the north side's west half (u01's "Comité Técnico…"; u02: its oculus gable to the west)
  const nw = hall('annex-nw', 'A4', 'rust', [u + NW.u0, v + W / 2 - 0.3, u + NW.u1, v + NW.v1], 'u', NW.eaves, NW.ridge)
  out.push(paint(nw, PAINT.brick), ...roofOn(nw, 'annex-nw-roof', 0.4, 0.3))
  return out
}

// ── A5 · the pylon and the water tower ───────────────────────────────────────────────────────────────────────────

/** the lattice pylon by the NW annex's west gable (u02), and its antenna head */
const PYLON: V2 = [15.5, 23.5]
const PYLON_H = 24
/** the water tower on the lawn east of CdA II's east gable, a little south of its axis (w02, u01) */
const TOWER: V2 = [104, -1.6]
const LEG_FOOT = 3.2
const LEG_HEAD = 1.4
const LEG_TOP = 14

function towers(): Part[] {
  const out: Part[] = []
  const pylon: Truss = { kind: 'truss', id: 'pylon', group: 'A5', role: 'steel', from: N(PYLON[0], 0, PYLON[1]), to: N(PYLON[0], PYLON_H, PYLON[1]), width: 1.6, depth: 1.6, yaw: -AXIS }
  out.push(paint(pylon, PAINT.pylon), paint(box('pylon-head', 'A5', 'steel', [PYLON[0] - 1.3, PYLON[1] - 1.3, PYLON[0] + 1.3, PYLON[1] + 1.3], PYLON_H, 1.2), PAINT.pylon))
  // the tank: a riveted drum over a conical bottom, a low cone roof
  const [tx, , tz] = N(TOWER[0], 0, TOWER[1])
  out.push(paint({ kind: 'vessel', id: 'tank', group: 'A5', role: 'steel', at: [tx, 0, tz], profile: [[0, 12.9], [1.1, 12.9], [2.6, 14.4], [2.6, 18.4], [1.9, 19.1], [0.25, 19.4], [0, 19.4]], sides: 16 } satisfies Vessel, PAINT.tank))
  // four splayed legs into its bottom, and two rings of braces between them
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  const at = (i: number, y: number): V3 => {
    const o = LEG_FOOT + ((LEG_HEAD - LEG_FOOT) * y) / LEG_TOP
    return [TOWER[0] + corners[i]![0] * o, y, TOWER[1] + corners[i]![1] * o]
  }
  for (let i = 0; i < 4; i++) out.push(paint(beam(`tank-leg-${i + 1}`, 'A5', 'steel', at(i, 0), at(i, LEG_TOP), 0.35), PAINT.tank))
  for (const y of [5, 10]) for (let i = 0; i < 4; i++) out.push(paint(beam(`tank-brace-${y}-${i + 1}`, 'A5', 'steel', at(i, y), at((i + 1) % 4, y), 0.2), PAINT.tank))
  return out
}

// ── A6 · the grounds ──────────────────────────────────────────────────────────────────────────────────────────────

function grounds(): Part[] {
  const cda1 = NAVES.cda1
  const cda2 = NAVES.cda2
  const west = cda1.u - cda1.length / 2
  const east = cda1.u + cda1.length / 2
  const door = cda2.u + CDA2_DOOR
  const south2 = cda2.v - cda2.width / 2
  return [
    // the west plaza: from 0.3 under the west gable out to the concrete path round it (park.json), south-west to the
    // Papalote's path's corner
    paint(floor('plaza-west', 'A6', 'concrete', [[west + 0.3, 19.5], [west + 0.3, -24.5], [-80.8, -36.7], [-87.5, -34.8], [-93.6, -22.4], [-98.1, -10.6], [-100.5, -6.6], [-100.5, 19.5]], PAVE), PAINT.paving),
    // the east apron: from 0.3 under the east gable, down the court between the naves to the sculpture court (the park's
    // square footway loop, its outline) where the Papalote's path ends; its south corner stops on the edge of the
    // Papalote's plaza (park (31.0, 444.9) to (25.1, 439.4)), which owns the paving from there (one owner per part)
    paint(floor('apron-east', 'A6', 'concrete', [[east + 0.3, 18.5], [-5.5, 18.5], [-5.5, -22.0], [12.9, -22.7], [13.2, -39.4], [3.56, -39.75], [-3.75, -36.34], [east + 0.3, -27.5]], PAVE), PAINT.paving),
    // CdA II's entrance apron, from 0.3 under its south wall to the path south of it
    paint(floor('apron-cda2', 'A6', 'concrete', [[door - 6, south2 + 0.3], [door + 6, south2 + 0.3], [door + 6, -30.8], [door - 6, -30.9]], PAVE), PAINT.paving),
    // the sculptures: the polychrome one on CdA I's south lawn (u03, the conarte photo) on its pad, and three in the court
    paint(floor('sculpture-pad', 'A6', 'concrete', [[-71.2, -27.0], [-66.8, -27.0], [-66.8, -30.0], [-71.2, -30.0]], PAVE), PAINT.paving),
    paint(box('sculpture-lawn', 'A6', 'accent', [-69.9, -29.2, -68.1, -27.8], PAVE, 4.2), PAINT.pink),
    paint(box('sculpture-court-1', 'A6', 'accent', [1.2, -31.2, 3.4, -29.0], PAVE, 3.2), PAINT.gold),
    paint(box('sculpture-court-2', 'A6', 'accent', [5.4, -34.4, 7.0, -32.8], PAVE, 4.6), PAINT.steel),
    paint(box('sculpture-court-3', 'A6', 'accent', [2.2, -36.6, 3.6, -35.2], PAVE, 2.4), PAINT.pink),
  ]
}

export const PARTS: Part[] = [
  ...nave('cda1', 'A1'),
  ...cda1Entrances(),
  ...nave('cda2', 'A3', SE_FROM + 0.1),
  ...cda2Entrance(),
  ...annexes(),
  ...towers(),
  ...grounds(),
]

// ── the Centro's own rules ────────────────────────────────────────────────────────────────────────────────────────

/** the parts each roof sheet lies on: a nave's sheets on the nave, an annex's on the annex */
const hostOf = (id: string) => id.replace(/-roof.*$/, '')
/** each roof sheet lies GAP over its roof across its middle (15–85 % each way: clear of its overhangs and the lap into
 *  a wall): never flush (it would flicker) and never floating */
function sheetsOnRoofs(parts: Part[]): string[] {
  const out: string[] = []
  for (const s of parts) {
    if (s.kind !== 'canopy' || !/-roof/.test(s.id)) continue
    const host = parts.find((p) => p.id === hostOf(s.id))
    if (!host) {
      out.push(`sheet: ${s.id} has no roof under it (${hostOf(s.id)})`)
      continue
    }
    const [c0, c1, c2, c3] = s.corners
    let lo = Infinity
    let hi = -Infinity
    for (const i of [0.15, 0.5, 0.85])
      for (const j of [0.15, 0.5, 0.85]) {
        const a = c0.map((k, n) => k + (c1[n]! - k) * i) as V3
        const b = c3.map((k, n) => k + (c2[n]! - k) * i) as V3
        const q = a.map((k, n) => k + (b[n]! - k) * j) as V3
        const d = distanceTo(host, [q[0], q[1] - s.thick, q[2]])
        lo = Math.min(lo, d)
        hi = Math.max(hi, d)
      }
    if (lo < 0.04) out.push(`sheet: ${s.id} lies ${lo.toFixed(2)} m over ${host.id} (flush or through it; it must clear it by ${GAP})`)
    else if (hi > 0.12) out.push(`sheet: ${s.id} floats ${hi.toFixed(2)} m over ${host.id}`)
  }
  return out
}

/** each clerestory band stands GLASS_OFF off its nave's wall and clear of every roof sheet round it */
function clerestoriesClear(parts: Part[]): string[] {
  const out: string[] = []
  const sheets = parts.filter((p): p is Canopy => p.kind === 'canopy')
  for (const g of parts) {
    if (g.kind !== 'box' || !/clerestory/.test(g.id)) continue
    const host = parts.find((p) => p.id === g.id.replace(/-clerestory.*$/, ''))
    if (!host) continue
    const off = distanceTo(host, g.at.map((k, n) => (n === 1 ? k + g.size[1] / 2 : k)) as V3) - g.size[0] / 2
    if (off < 0.04 || off > 0.09) out.push(`clerestory: ${g.id} stands ${off.toFixed(2)} m off ${host.id}'s wall (it must stand ${GLASS_OFF} off it)`)
    // its top and bottom edges, end to end
    const [cx, , cz] = g.at
    const c = Math.cos(g.yaw ?? 0)
    const s = Math.sin(g.yaw ?? 0)
    for (const y of [g.at[1], g.at[1] + g.size[1]])
      for (const t of [-0.5, -0.25, 0, 0.25, 0.5])
        for (const w of [-0.5, 0.5]) {
          const lx = w * g.size[0]
          const lz = t * g.size[2]
          const q: V3 = [cx + lx * c + lz * s, y, cz - lx * s + lz * c]
          const near = sheets.find((sh) => distanceTo(sh, q) < 0.05)
          if (near) {
            out.push(`clerestory: ${g.id} touches the sheet ${near.id} at (${q.map((k) => k.toFixed(1)).join(', ')})`)
            return out
          }
        }
  }
  return out
}

/** the Papalote's path (park.json's concrete footway along CdA I's south side, in the frame: its centreline), which
 *  nothing here crosses west of its end at the sculpture court */
const BOUNDARY: V2[] = [[-3.7, -36.6], [-71.4, -38.0], [-80.8, -36.7], [-87.5, -34.8], [-93.6, -22.4], [-98.1, -10.6], [-104.5, -0.3]]
const boundaryV = (u: number) => {
  for (let k = 0; k + 1 < BOUNDARY.length; k++) {
    const [u0, v0] = BOUNDARY[k]!
    const [u1, v1] = BOUNDARY[k + 1]!
    if ((u - u0) * (u - u1) <= 0) return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1)
  }
  return -Infinity
}
/** nothing lies south of the Papalote's path west of the sculpture court: the ground from 0.6 m south of its centreline to
 *  12 m south of it, sampled every 1.5 m at five heights, is clear of every part */
function boundary(parts: Part[]): string[] {
  const out: string[] = []
  const pts: V3[] = []
  for (let u = -104; u <= -4; u += 1.5)
    for (let dv = 0.6; dv <= 12; dv += 1.5) for (const y of [0.05, 1, 3, 6, 10]) pts.push(N(u, y, boundaryV(u) - dv))
  const lo = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[2]))]
  const hi = [Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[2]))]
  for (const p of parts) {
    const b = boundsOf(p)
    if (b.max[0] < lo[0]! || b.min[0] > hi[0]! || b.max[2] < lo[1]! || b.min[2] > hi[1]!) continue
    const bad = pts.find((q) => distanceTo(p, q) === 0)
    if (bad) {
      const [u, v] = UV(bad[0], bad[2])
      out.push(`boundary: ${p.id} reaches south of the Papalote's path at (u ${u.toFixed(1)}, v ${v.toFixed(1)})`)
    }
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'cda1', 'cda1-roof-aisle-s', 'cda1-roof-nave-s', 'cda1-roof-nave-n', 'cda1-roof-aisle-n', 'cda1-clerestory-s', 'cda1-clerestory-n',
  'cda1-entrance-w-glass', 'cda1-entrance-w-canopy', 'cda1-sign', 'cda1-porch-e',
  'cda2', 'cda2-roof-aisle-s', 'cda2-roof-nave-s', 'cda2-roof-nave-n', 'cda2-roof-aisle-n', 'cda2-clerestory-s', 'cda2-clerestory-n',
  'cda2-entrance-glass', 'cda2-sign',
  'annex-se', 'chimney', 'annex-nw',
  'pylon', 'tank',
  'plaza-west', 'apron-east', 'apron-cda2',
]

/** the Centro's spec for the kit's checkBlueprint: all six groups, its site (the naves, their plazas, the water tower
 *  and the sculpture court), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-105, 110], z: [-56, 56] },
  crossings: [],
  rules: [sheetsOnRoofs, clerestoriesClear, boundary],
  coplanar: true,
}

/** the Centro's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
