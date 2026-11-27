// PROTOTYPE — the Auditorio Banamex's blueprint: the building and its north plaza as plain, typed data (no three.js),
// every part of docs/reference/places/fundidora/auditorio-anatomy.md, laid out at real scale for its styles to build on.
// Tier L, walked round only (the user, 2026-09-29): the fan, its wings, fins, entrance and stage house are solid; the
// plaza, the approach and the ground round it are walkable, up to the glass doors. Metres; the origin is OSM way
// 175305228's centroid, ground at y = 0, north −z, east +x.
//
// ORIENTATION, and the evidence for it
// - The building is a FAN opening north (./info.ts CENTRE, RIM, FACE_W/E, AXIS): OSM's rim vertices lie on one circle
//   (radius 96.3 m, 0.6 m RMS), the satellite (u01) shows the roof's concentric bands converging on the stage house at
//   the south, the entrance canopy juts out at the rim's middle (OSM's notch, 35.5 m wide), and the night drone (u10)
//   looks south over the canopy at the rim. The Cerro de la Silla is on the left of the front photos (iaarq-04), the 46"
//   chimney and a blast furnace on the right: they look south.
// - OSM's wing edges run exactly parallel to two radii from the centre (bearings −62.2° and 44.4°), 23.5 m and 22.3 m out:
//   the fan's flat sides, with a WING along each, outside it. Each wing is a quarter barrel of cream corrugated sheet
//   (u02, u08): its crown against the fan's side, its shell sweeping down to the ground at OSM's edge, its north end an
//   open arch over a glazed wall set back under it ("L2" on the west one, iaarq-02 and u02).
// - The fan's section (u10, u06, u08): a low outer wall at the rim (7 m) with a ribbed skirt roof rising inward to a tall
//   drum (86 m radius, 17 m), then the donut's ring rising to 19 m and a flat inner field (the satellite's two dark
//   lines are the drum's and the ring's steps). Its flat sides stand full height along the wings (u08: a tall grey wall
//   over the shell, the whole wing's length).
// - Two leaning wedges on each side, both with their broad faces toward the wing's outside (u08 sees both from Horno 3;
//   u02; the user, 2026-09-29: "rotating the triangles"): the FIN, a concrete slab in the plane of the wing's side past
//   the arch's end, its upright edge as high as the wing's crown (the arch springs from it), its outer edge leaning out
//   along the wing and louvred, its face carrying the "Auditorio Banamex" logo; and behind it, higher, the end of the
//   SIDE BLOCK (the tall grey wall over the wing, u08, bonded into the fan), its louvred end leaning out over the arch.
// - The ENTRANCE (u03, u06): a block on the axis from the drum out past the rim, trapezoidal (its louvred sides lean out),
//   its full-height glass wall under a deep canopy whose fascia reaches OSM's notch.
// - The STAGE HOUSE (u08, u09): the tall beige box at the fan's centre, its back on OSM's south edge (3.6 m behind the
//   centre), 44 × 30 m (the satellite), 27 m to a white slatted frieze.
// - The NORTH PLAZA (u06, iaarq-02/04): concrete from the rim out to 145 m and the approach on the axis to 175 m,
//   terracotta bands sweeping across it, planted beds either side of the approach, tensile shade sails over them.
// - Not here: the taquilla (u07; about 250 m east in parking lot E6) and the service buildings south of the stage (the
//   park's own), and the 46" chimney (the chimneys landmark's).
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with the auditorio's own rule: each wing's crown side is set into
// the fan, its side wall, the stage house or its fin all along (a half vault draws no face there).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Role, Sign, V2, V3, Vault, Vessel } from '../kit/parts'
import { AXIS, CENTRE, FACE_E, FACE_W, HEIGHT, RIM, dirOf, latheAngle, polar, polar3, yawX, yawZ } from './info'

/** the auditorio's groups (the anatomy's parts) */
export type AuditorioGroup = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'B7'
export const GROUPS: Record<AuditorioGroup, string> = {
  B1: 'the fan: the rim wall and its skirt roof, the drum, the donut roof',
  B2: 'the wings: a quarter-barrel shell along each flat side, the side walls they lean on, the yard blocks under their south arches',
  B3: 'the fins at the rim\'s two ends',
  B4: 'the signs: the logo on each fin, L1 and L2 under the wings\' arches',
  B5: 'the entrance: its block, its glass wall and its canopy',
  B6: 'the stage house and its frieze',
  B7: 'the north plaza: paving, the approach, the terracotta bands, the beds and the shade sails',
}

// ── the auditorio's dimensions (metres; bearings in degrees, ./info.ts) ──────────────────────────────────────────

/** the fan's section, radius → height: the outer wall, the skirt up to the drum, the drum, the donut's ring, the field */
const WALL_H = 7
const DRUM_R = 86
const SKIRT_TOP = 11
const DRUM_TOP = 17
const RING_R = 72
const RING_TOP = 19
const FIELD_TOP = 19.8

/** the wings: each side's OSM width (the foot's offset from the fan's side), the crown set this far into the side */
const WINGS = [
  { side: 'w', face: FACE_W, out: -1, width: 23.5, from: 24.3, sign: 'L2' },
  { side: 'e', face: FACE_E, out: 1, width: 22.3, from: 25.4, sign: 'L1' },
] as const
const INSET = 0.3
const WING_RISE = 14
/** the wings' north ends (along the side, from the centre): the arch's end, where the fins stand */
const WING_TO = 96.5
const LEAN = 0.5
const SETBACK = 4
/** the yard's block under each wing's south arch: its height, and its reach from the wing's crown (the soffit is 1.9 m
 *  up there, over its top) */
const YARD_H = 1.8
const YARD_REACH = 21.9
/** the side blocks: each wing's tall grey side wall (u08: one level the wing's whole length, over the shell), a solid
 *  block SIDE_IN into the fan and SIDE_OUT proud of its side (the wing's crown, the fan's side face in it), from inside
 *  the stage house to the arch's end, SIDE_H tall (0.5 m over the roof's field); its end is u02's higher wedge: over
 *  the wing's crown (6 cm over it, so the crown's side stays covered) it leans out from PROW_FOOT to PROW_TIP, louvred */
const SIDE_FROM = 22
const SIDE_IN = 8
const SIDE_OUT = 0.3
const SIDE_H = 20.3
const PROW_Y = WING_RISE + 0.06
const PROW_FOOT = 91
/** where the side block ends: just inside the rim's wall at its inner corner (sqrt(RIM² − SIDE_IN²) = 95.97), so the
 *  wall covers its foot (ending past it left a 5° sliver between the two, the walker jammed in it); the fin covers the
 *  wing's crown from there to the arch */
const SIDE_TO = 95.9
const PROW_TIP = SIDE_TO

/** the entrance: from inside the drum to its glass, then the canopy out to OSM's notch */
const ENT_BACK = 84
const ENT_GLASS = 102.7
const ENT_FRONT = 105.8
const ENT_H = 14
const ENT_HALF0 = 15
const ENT_HALF1 = 17.75
const CANOPY_BASE = 6.5

/** the stage house: its back 3.6 m behind the centre (OSM's south edge), 44 wide, 30 deep */
const STAGE_BACK = -3.6
const STAGE_W = 44
const STAGE_D = 30
const FRIEZE = 2.9

/** paving tops over the ground (10 cm), inlays 6 cm proud of it, beds kerbed 0.3 m */
const PAVE = 0.1
const INLAY = PAVE + 0.06
const BED = 0.3

/** the massing's tints */
const PAINT = {
  /** the rim's and the drum's light grey sheet metal */
  metal: '#cdd1cf',
  drum: '#c3c8c7',
  /** the roof membrane */
  roof: '#b3b8b9',
  /** the wings' cream corrugated sheet */
  shell: '#e8e2cb',
  /** the fins' and the entrance's pale concrete panels */
  concrete: '#cbc9c2',
  entrance: '#d9d4c8',
  /** the yard blocks' grey grilles */
  yard: '#8f9394',
  /** the dark green fritted glass */
  glass: '#3f6a66',
  /** the stage house's beige and its white frieze */
  stage: '#e2d5bb',
  frieze: '#f3f0e8',
  /** the logo's dark grey */
  logo: '#4a4d52',
  plaza: '#c9c5bd',
  band: '#b86a4a',
  grass: '#7aa653',
  sail: '#f1efe8',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

const add2 = (a: V2, b: V2, k = 1): V2 => [a[0] + b[0] * k, a[1] + b[1] * k]
/** a side's frame: a point `a` along the fan's flat side from the centre and `x` off it, outward (away from the fan) */
function sideFrame(face: number, out: -1 | 1) {
  const d = dirOf(face)
  const n = dirOf(face + 90 * out)
  return { d, n, at: (a: number, x: number): V2 => add2(add2(CENTRE, d, a), n, x) }
}
/** a flat-topped wedge of the fan, radius r from y0 to y1 (a lathe about the centre across the fan) */
const fanPart = (id: string, group: Group, role: Role, profile: [number, number][], sides: number): Vessel => ({
  kind: 'vessel', id, group, role, at: [CENTRE[0], 0, CENTRE[1]], profile, sides, sweep: [latheAngle(FACE_E), latheAngle(FACE_W)],
})
/** a floor on the ground: its top at y, solid down to the ground */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number): Deck => ({ kind: 'deck', id, group, role, y, thick: y, rails: false, outline })
/** an annulus sector's outline, r0…r1 between two bearings */
function sector(r0: number, r1: number, b0: number, b1: number, step = 2): V2[] {
  const n = Math.max(2, Math.ceil(Math.abs(b1 - b0) / step))
  const arc = (r: number) => Array.from({ length: n + 1 }, (_, k) => polar(r, b0 + ((b1 - b0) * k) / n))
  return [...arc(r1), ...arc(r0).reverse()]
}

// ── B1 · the fan ──────────────────────────────────────────────────────────────────────────────────────────────────

function fan(): Part[] {
  return [
    // the outer wall and the skirt rising to the drum (its top under the drum is hidden)
    paint(fanPart('rim', 'B1', 'grey', [[0, 0], [RIM, 0], [RIM, WALL_H], [DRUM_R, SKIRT_TOP], [0, SKIRT_TOP]], 40), PAINT.metal),
    paint(fanPart('drum', 'B1', 'grey', [[0, SKIRT_TOP], [DRUM_R, SKIRT_TOP], [DRUM_R, DRUM_TOP], [0, DRUM_TOP]], 40), PAINT.drum),
    paint(fanPart('roof', 'B1', 'bluegrey', [[0, DRUM_TOP], [DRUM_R, DRUM_TOP], [RING_R, RING_TOP], [RING_R, FIELD_TOP], [0, FIELD_TOP]], 40), PAINT.roof),
  ]
}

// ── B2 · the wings ────────────────────────────────────────────────────────────────────────────────────────────────

function wings(): Part[] {
  const out: Part[] = []
  for (const w of WINGS) {
    const f = sideFrame(w.face, w.out)
    const mid = (w.from + WING_TO) / 2
    const shell: Vault = {
      kind: 'vault', id: `wing-${w.side}`, group: 'B2', role: 'white', at: f.at(mid, -INSET), yaw: yawX(f.n),
      length: WING_TO - w.from, span: 2 * (w.width + INSET), rise: WING_RISE, thick: 0.6, lean: LEAN, setback: SETBACK, ribs: 0, half: true,
    }
    // the side block's elevation along the side (x: along it from its middle), extruded across its thickness
    const m = (SIDE_FROM + SIDE_TO) / 2
    const section: V2[] = [[SIDE_FROM - m, 0], [SIDE_TO - m, 0], [SIDE_TO - m, PROW_Y], [PROW_FOOT - m, PROW_Y], [PROW_TIP - m, SIDE_H], [SIDE_FROM - m, SIDE_H]]
    const side: Hall = {
      kind: 'hall', id: `side-${w.side}`, group: 'B2', role: 'grey', at: f.at(m, (SIDE_OUT - SIDE_IN) / 2), yaw: yawX(f.d),
      length: SIDE_IN + SIDE_OUT, width: SIDE_TO - SIDE_FROM, eaves: PROW_Y, ridge: SIDE_H, section,
    }
    // the south arch's alcove, a pocket where the stage house's side cuts across the fan's at 53° (the walker wedged in
    // it): the service yard's block fills it (u09: the wings' south ends open on the fenced yard), 1.8 m tall (over a
    // step or a jump), its top under the soffit to within YARD_REACH of the foot, set 6 cm inside the leaning arch
    const a0 = w.from + LEAN + 0.06
    const a1 = w.from + LEAN + SETBACK
    const [yx, yz] = f.at((a0 + a1) / 2, (YARD_REACH - INSET) / 2)
    const yard: Box = { kind: 'box', id: `yard-${w.side}`, group: 'B2', role: 'grey', at: [yx, 0, yz], size: [YARD_REACH + INSET, YARD_H, a1 - a0], yaw: yawX(f.n) }
    out.push(paint(shell, PAINT.shell), paint(side, PAINT.drum), paint(yard, PAINT.yard))
  }
  return out
}

// ── B3 · the fins ─────────────────────────────────────────────────────────────────────────────────────────────────

/** a fin, in the plane of the wing's side (its broad face toward the wing's outside, as u08 sees both wedges from Horno 3;
 *  the user: "rotating the triangles"), FIN_T thick, lapping the side block's end: its elevation along the side, from the
 *  arch's end (FIN_A) out past the rim: 8 m at its foot, its outer edge leaning 8 m further out, louvred; its upright
 *  edge by the arch as high as the wing's crown (the arch springs from it, u02), its top rising to the leaning tip */
const FIN_TOP = WING_RISE + 0.4
const FIN_TIP = 16.5
const FIN_FOOT = 8
const FIN_LEAN = 8
const FIN_A = SIDE_TO - 0.4
/** its thickness across: from just inside the wing's crown (FIN_BACK, off the fan's side) out */
const FIN_BACK = -0.5
const FIN_T = 3.8
const FIN: V2[] = [[0, 0], [FIN_FOOT, 0], [FIN_FOOT + FIN_LEAN, FIN_TIP], [0, FIN_TOP]]

function fins(): Part[] {
  return WINGS.map((w) => {
    const f = sideFrame(w.face, w.out)
    // the section's x runs out along the side from its middle; its thickness across, from the side block's face out
    const half = (FIN_FOOT + FIN_LEAN) / 2
    const fin: Hall = {
      kind: 'hall', id: `fin-${w.side}`, group: 'B3', role: 'concrete', at: f.at(FIN_A + half, FIN_BACK + FIN_T / 2), yaw: yawX(f.d),
      length: FIN_T, width: 2 * half, eaves: FIN_TOP, ridge: FIN_TIP, section: FIN.map(([x, y]): V2 => [x - half, y]),
    }
    return paint(fin, PAINT.concrete)
  })
}

// ── B4 · the signs ────────────────────────────────────────────────────────────────────────────────────────────────

function signs(): Part[] {
  const out: Part[] = []
  for (const w of WINGS) {
    const f = sideFrame(w.face, w.out)
    const up = (p: V2, y: number): V3 => [p[0], y, p[1]]
    // the logo on the fin's broad face, toward the wing's outside
    const logo: Sign = { kind: 'sign', id: `logo-${w.side}`, group: 'B4', role: 'white', text: 'Auditorio Banamex', at: up(f.at(FIN_A + 6, FIN_BACK + FIN_T), 9), yaw: yawZ(f.n), size: [9, 4.5] }
    // L1 / L2 on the glazed wall under the wing's arch, beside its door
    const glass = WING_TO - LEAN - SETBACK
    const bay: Sign = { kind: 'sign', id: `bay-${w.side}`, group: 'B4', role: 'white', text: w.sign, at: up(f.at(glass, 9 - INSET), 4.8), yaw: yawZ(f.d), size: [4.2, 3.4] }
    out.push(paint(logo, PAINT.logo), paint(bay, PAINT.logo))
  }
  return out
}

// ── B5 · the entrance ─────────────────────────────────────────────────────────────────────────────────────────────

function entrance(): Part[] {
  const d = dirOf(AXIS)
  const along = (r: number): V2 => polar(r, AXIS)
  const yaw = yawZ(d)
  // the block's section across the axis: its sides lean out, 30 m at the ground to 35.5 m at the top
  const section: V2[] = [[-ENT_HALF0, 0], [ENT_HALF0, 0], [ENT_HALF1, ENT_H], [-ENT_HALF1, ENT_H]]
  const block: Hall = { kind: 'hall', id: 'entrance', group: 'B5', role: 'concrete', at: along((ENT_BACK + ENT_GLASS) / 2), yaw, length: ENT_GLASS - ENT_BACK, width: 2 * ENT_HALF1, eaves: ENT_H, ridge: ENT_H, section }
  // the canopy: the block's top from CANOPY_BASE up, out over the glass to OSM's notch, butting the block's face (a lap
  // would put its leaning sides and its top in the block's planes: they'd flicker)
  const h0 = ENT_HALF0 + ((ENT_HALF1 - ENT_HALF0) * CANOPY_BASE) / ENT_H
  const canopy: Hall = {
    kind: 'hall', id: 'entrance-canopy', group: 'B5', role: 'concrete', at: along((ENT_GLASS + ENT_FRONT) / 2), base: CANOPY_BASE, yaw,
    length: ENT_FRONT - ENT_GLASS, width: 2 * ENT_HALF1, eaves: ENT_H - CANOPY_BASE, ridge: ENT_H - CANOPY_BASE,
    section: [[-h0, 0], [h0, 0], [ENT_HALF1, ENT_H - CANOPY_BASE], [-ENT_HALF1, ENT_H - CANOPY_BASE]],
  }
  // the glass wall: 6 cm proud of the block's face, 6 cm under the canopy
  const g = along(ENT_GLASS + 0.06 + 0.1)
  const glass: Box = { kind: 'box', id: 'entrance-glass', group: 'B5', role: 'glass', at: [g[0], 0, g[1]], size: [28, CANOPY_BASE - 0.06, 0.2], yaw }
  return [paint(block, PAINT.entrance), paint(canopy, PAINT.entrance), paint(glass, PAINT.glass)]
}

// ── B6 · the stage house ──────────────────────────────────────────────────────────────────────────────────────────

function stage(): Part[] {
  const c = polar(STAGE_BACK + STAGE_D / 2, AXIS)
  const yaw = yawZ(dirOf(AXIS))
  const house: Box = { kind: 'box', id: 'stage', group: 'B6', role: 'white', at: [c[0], 0, c[1]], size: [STAGE_W, HEIGHT, STAGE_D], yaw }
  // the frieze: a slatted band round its top, 0.3 m proud, standing 0.4 m over the roof as a parapet
  const frieze: Box = { kind: 'box', id: 'stage-frieze', group: 'B6', role: 'white', at: [c[0], HEIGHT + 0.4 - FRIEZE, c[1]], size: [STAGE_W + 0.6, FRIEZE, STAGE_D + 0.6], yaw }
  return [paint(house, PAINT.stage), paint(frieze, PAINT.frieze)]
}

// ── B7 · the north plaza ──────────────────────────────────────────────────────────────────────────────────────────

/** the plaza's reach: bearings either side of the axis, out to PLAZA_R; the approach on the axis out to APPROACH_R */
const PLAZA_B0 = -42
const PLAZA_B1 = 24
const PLAZA_R = 145
const APPROACH_R = 175
const APPROACH_W = 20
/** the beds either side of the approach: bearings, radii */
const BEDS = [
  { id: 'w', b0: -36, b1: -16 },
  { id: 'e', b0: -2, b1: 18 },
] as const
const BED_R0 = 110
const BED_R1 = 138

function plaza(): Part[] {
  // the paving: the ring in front of the rim (its inner edge just under the rim's wall), and the approach
  const d = dirOf(AXIS)
  const n: V2 = [-d[1], d[0]]
  const half = APPROACH_W / 2
  const ring = sector(RIM - 0.8, PLAZA_R, PLAZA_B0, PLAZA_B1)
  // the approach's two corners on the ring's outer arc, then out along the axis (the ring's outer arc runs b0 → b1)
  const outer = ring.slice(0, ring.length / 2)
  const inner = ring.slice(ring.length / 2)
  const onArc = (s: number) => add2(polar(Math.sqrt(PLAZA_R * PLAZA_R - half * half), AXIS), n, s * half)
  // (the arc's points across the approach's mouth are left out)
  const across = (q: V2) => (q[0] - CENTRE[0]) * n[0] + (q[1] - CENTRE[1]) * n[1]
  const approach: V2[] = [onArc(-1), add2(polar(APPROACH_R, AXIS), n, -half), add2(polar(APPROACH_R, AXIS), n, half), onArc(1)]
  const pave = [...outer.filter((q) => across(q) < -half), ...approach, ...outer.filter((q) => across(q) > half), ...inner]
  const out: Part[] = [paint(floor('plaza', 'B7', 'concrete', pave, PAVE), PAINT.plaza)]
  // the terracotta bands: two arcs sweeping across the plaza and the approach
  // (before and past the beds: an inlay under a bed drew through it, its polygon offset being the larger)
  for (const [k, r] of [[1, BED_R0 - 4.5], [2, BED_R1 + 2.5]] as const) out.push(paint(floor(`band-${k}`, 'B7', 'rust', sector(r, r + 2.5, PLAZA_B0 + 3, PLAZA_B1 - 3), INLAY), PAINT.band))
  // the beds either side of the approach, and a row of shade sails along each
  for (const b of BEDS) {
    out.push(paint(floor(`bed-${b.id}`, 'B7', 'green', sector(BED_R0, BED_R1, b.b0, b.b1), BED), PAINT.grass))
    for (let k = 0; k < 3; k++) {
      const bearing = b.b0 + 4 + k * ((b.b1 - b.b0 - 8) / 2)
      out.push(paint(sail(`sail-${b.id}-${k + 1}`, polar((BED_R0 + BED_R1) / 2, bearing), dirOf(bearing)), PAINT.sail))
    }
  }
  return out
}

/** a tensile shade sail: a 7 m square saddle (two corners low, two high) on a post at each corner, square to the fan */
function sail(id: string, [x, z]: V2, [dx, dz]: V2): Canopy {
  const s = 3.5
  const corner = (i: number, j: number, y: number): V3 => [x + (dx * i - dz * j) * s, y, z + (dz * i + dx * j) * s]
  return { kind: 'canopy', id, group: 'B7', role: 'white', corners: [corner(-1, -1, 3.2), corner(1, -1, 4.8), corner(1, 1, 3.2), corner(-1, 1, 4.8)], thick: 0.06, posts: true }
}

export const PARTS: Part[] = [...fan(), ...wings(), ...fins(), ...signs(), ...entrance(), ...stage(), ...plaza()]

// ── the auditorio's own rules ─────────────────────────────────────────────────────────────────────────────────────

/** each wing's crown side is set into something solid all along (the fan, its side wall, the stage house, its fin):
 *  a half vault draws no face on its middle line, so an uncovered stretch would show inside it */
function wingsSetIn(parts: Part[]): string[] {
  const out: string[] = []
  for (const w of WINGS) {
    const v = parts.find((p): p is Vault => p.id === `wing-${w.side}` && p.kind === 'vault')
    if (!v) continue
    const others = parts.filter((p) => p !== v && p.kind !== 'deck' && p.kind !== 'sign')
    const c = Math.cos(v.yaw)
    const s = Math.sin(v.yaw)
    let worst: V3 | undefined
    // the vault's middle line, 5 cm out on the wing's side of it, end to end and up to the crown: wherever it is solid
    // (the arch's segment between the glass, the shell's thickness over the open ends)
    for (let z = -v.length / 2; z <= v.length / 2 + 1e-6; z += 0.75)
      for (let y = 0.25; y < v.rise; y += 0.75) {
        const x = 0.05
        const q: V3 = [v.at[0] + x * c + z * s, y, v.at[1] - x * s + z * c]
        if (distanceTo(v, q) === 0 && !others.some((o) => distanceTo(o, q) === 0)) worst ??= q
      }
    if (worst) out.push(`wing: wing-${w.side}'s crown side is open at (${worst.map((k) => k.toFixed(1)).join(', ')})`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'rim', 'drum', 'roof',
  'wing-w', 'wing-e', 'side-w', 'side-e', 'yard-w', 'yard-e',
  'fin-w', 'fin-e',
  'logo-w', 'logo-e', 'bay-w', 'bay-e',
  'entrance', 'entrance-canopy', 'entrance-glass',
  'stage', 'stage-frieze',
  'plaza', 'bed-w', 'bed-e',
]

/** the auditorio's spec for the kit's checkBlueprint: all seven groups, its site (the building and its plaza, out to the
 *  approach's end 175 m north of the centre), its own rule, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-125, 120], z: [-150, 65] },
  crossings: [],
  rules: [wingsSetIn],
  coplanar: true,
}

/** the auditorio's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
