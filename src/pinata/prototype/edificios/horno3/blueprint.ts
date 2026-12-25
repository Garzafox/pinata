// PROTOTYPE — Horno 3's blueprint: the whole complex as plain, typed data (no three.js), every part the real site has
// (docs/reference/places/fundidora/horno3-anatomy.md, P1–P9), laid out at real scale for every round-2 style to build on.
// Metres; the origin is the OSM footprint's centroid (info.ts FOOTPRINT), ground at y = 0, north −z, east +x.
//
// ORIENTATION, and the evidence for it
// - The museum hall runs along OSM's long straight west edge, bearing 22.8° west of north (HALL_YAW): the site plan
//   (chat/site-plan) draws it as the slanted block whose west wall is that edge, 25 m wide (the OSM "north arm" is
//   exactly 25 m wide), its louvred gable at the NORTH end (stretched past OSM's jog at z ≈ −40 to match the drone photo) and the furnace's round hearth in
//   its SOUTH end. The aerial (chat/aerial-topdown) and drone frames agree: gable end away from the furnace; the photo reads longer than OSM, so the hall is ~72 m.
// - The furnace (FURNACE, (−12, 6)) sits on the hall's axis at its south end, wrapped by the hall's octagonal louvred
//   end (image copy 6). Most of the complex is therefore laid out in the hall's frame, with H(x, y, z): x across the
//   hall toward ENE, z along it toward SSE, the furnace at the origin.
// - The round garden roof is OSM's circle at (−47, −1), west of the hall, with the green roof sloping up to the hall's
//   west wall; the louvred drum stands between it and the hall's south-west corner (site plan, entrance photos).
// - The three stoves stand in a row running (almost) east–west, south-east of the furnace (site plan: three circles in
//   a row right of the hearth; muro-de-riel elevation seen from the south: hall left, furnace, stoves right; the day
//   drone video, which looks south at the Cerro de la Silla: stoves left of the furnace, i.e. east).
// - The stove tops carry square grated walkways with yellow-post railings (chat/zipline-stove-tops, walkway-yellow-
//   rails), bridged stove to stove, on to the stair tower's landing and back to the furnace's 37.5 m platform.
// - The dust catcher is north-east of the furnace, ~24 m out, and the big downcomer falls to it from the east uptake
//   (day video 50 s: the downcomer comes toward the camera, north, landing in front of the first stove); the gas-
//   cleaning silos on their X-legs and red-door plinth stand east of it, in front (north) of stoves 2–3 (day video 0 s).
// - The skip bridge falls due south from the top deck to a pit in OSM's southern tail (z ≈ 43–50), opposite the hall:
//   the muro elevation (seen from the south) shows it face-on, the entrance photo shows it coming toward the camera,
//   the west-side photos (image copy 2, hall-louvres) show it falling to the right. Its top leans on the furnace
//   frame's south girder under the top deck; its stair climbs from the plaza to the top deck's south edge.
// - The tall slender stack stands between the furnace and stove 1; the Y-stack between stoves 2 and 3, just south of
//   them (muro elevation; day video 50 s, looking south: Y-stack behind stoves 2–3, slender stack behind stove 1);
//   the rust stair tower with its hut stands at the east end of the stove row.
// - South of the furnace: the office block east of the skip bridge, the El Lingote terrace under a flat canopy along
//   the stoves' south side, the muro de riel in front of both, the sail beside the bridge foot, the paved plaza; the
//   entrance pavilion is OSM's south-west annex box (−55…−19, 19…37), the "horno³" sign and banners on its south face;
//   on the plaza in front of it (chat/aerial-west-greenroof): the brick-edged stepped planter falling away from the
//   door, two black slatted pergolas to the west and the sunken rock pit south of them.
// - The green roof slopes from 6.5 m against the hall's west wall (the louvres rise straight out of it) down to its
//   outer edge, never below 0.25 m, and meets the entrance's back wall.
// - P9, the standalone rust truss, is an inclined lattice on an A-frame leg, climbing from the long paved plaza into a head
//   house at the end of the stair tower's arm, 30 m up, on its own trestle (the user asked that it connect structurally,
//   2026-09-28); it stands on the plaza east of the stair
//   tower (day video 50 s; the aerial's left edge). Its exact spot is the least certain.
//
// CONNECTION: every part is joined to the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it: pipes end in vessels, decks or pipes, stairs land on decks, members
// end on something, decks rest on something. The part kinds, the passes that join the railings and walkways, the check
// and the massing are the building kit's (../kit); this file is Horno 3's data: its frames, its PARTS and its SPEC.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { joinRails, joinWalkways, openRails } from '../kit/passes'
import { type Part, type V2, type V3, add, lerp3, memberAxes } from '../kit/parts'

// (what the old imports of this file need, now the kit's)
export * from '../kit/geometry'
export * from '../kit/parts'
export { WALKWAY, joinRails, joinWalkways, openRails } from '../kit/passes'
export type { BlueprintSpec } from '../kit/check'

/** Horno 3's groups (docs/reference/places/fundidora/horno3-anatomy.md) */
export type H3Group = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8' | 'P9'
export const GROUPS: Record<H3Group, string> = {
  P1: 'the furnace tower', P2: 'the skip bridge', P3: 'the dust catcher and gas cleaning', P4: 'the three hot-blast stoves',
  P5: 'the stacks and the stair tower', P6: 'the museum hall', P7: 'the round garden roof and the green roof',
  P8: 'the ground around it', P9: 'the standalone rust truss',
}

// ── the frames ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the furnace's centre (x, z) */
export const FURNACE: V2 = [-12, 6]
/** the hall's axis: OSM's west edge, 22.8° west of north (a three.js rotation.y; local +z runs SSE, local +x ENE) */
export const HALL_YAW = Math.atan2(40.2, 95.7)
const C = Math.cos(HALL_YAW)
const S = Math.sin(HALL_YAW)

/** the hall frame → world: x across the hall (ENE), z along it (SSE), from the furnace's centre */
export const H = (x: number, y: number, z: number): V3 => [FURNACE[0] + x * C + z * S, y, FURNACE[1] - x * S + z * C]
const Hxz = (x: number, z: number): V2 => {
  const p = H(x, 0, z)
  return [p[0], p[2]]
}
const rectH = (x0: number, z0: number, x1: number, z1: number): V2[] => [Hxz(x0, z0), Hxz(x1, z0), Hxz(x1, z1), Hxz(x0, z1)]

/** the stoves, in the hall frame (from the site plan); their row sets the stove-row frame */
const STOVES_H: V2[] = [[17.3, 13.7], [26.6, 16.6], [35.9, 19.5]]
const S1 = Hxz(...STOVES_H[0]!)
const S3 = Hxz(...STOVES_H[2]!)
const ROW_LEN = Math.hypot(S3[0] - S1[0], S3[1] - S1[1])
/** along the stove row (east) and across it (south) */
const D: V2 = [(S3[0] - S1[0]) / ROW_LEN, (S3[1] - S1[1]) / ROW_LEN]
const SOUTH: V2 = [-D[1], D[0]]
/** the row's yaw (for boxes and trusses squared to it) */
export const ROW_YAW = Math.atan2(-D[1], D[0])
/** the stove-row frame → world: a along the row from stove 1, b toward the south */
export const R = (a: number, y: number, b: number): V3 => [S1[0] + a * D[0] + b * SOUTH[0], y, S1[1] + a * D[1] + b * SOUTH[1]]
const Rxz = (a: number, b: number): V2 => {
  const p = R(a, 0, b)
  return [p[0], p[2]]
}
const rectR = (a0: number, b0: number, a1: number, b1: number): V2[] => [Rxz(a0, b0), Rxz(a1, b0), Rxz(a1, b1), Rxz(a0, b1)]
const STOVE_GAP = ROW_LEN / 2

/** the furnace frame's platform levels (deck tops) and the top deck */
export const LEVELS = [23, 30, 37.5, 44, 51, 58] as const
export const TOP = 65
/** the bustle pipe's radius (inside the legs' inner corners, ~9.9 m out) */
const BUSTLE_R = 8.9
/** the frame's four legs, in the hall frame */
const LEG_X = 8.5
const LEG_Z = 7

/** the zig-zag's flights run side by side (a switchback), never one over the other: the flight climbing east at z 10,
 *  the one climbing west outside it at z 11.4; the landings reach past both, to LANDING_S */
const STAIR_Z = [10, 11.4] as const
const LANDING_S = 12.15
/** a landing east of the south-east leg joins its platform by a neck south of the leg, north of the flight below */
const NECK: V2 = [6, 9.2]
/** a platform: the frame's rectangle (x west…east, z ±zHalf) plus a stair landing on its south side (x a…b, z to LANDING_S) */
function platform(east: number, a: number, b: number, zHalf = 8.5, west = -10.5): V2[] {
  const neck: [number, number][] = a > 5 && zHalf < NECK[1] ? [[a, NECK[1]], [NECK[0], NECK[1]], [NECK[0], zHalf]] : [[a, zHalf]]
  const pts: [number, number][] = [[west, -zHalf], [east, -zHalf], [east, zHalf], [b, zHalf], [b, LANDING_S], [a, LANDING_S], ...neck, [west, zHalf]]
  const out: [number, number][] = []
  for (const p of pts) {
    const q = out[out.length - 1]
    if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p)
  }
  return out.map(([x, z]) => Hxz(x, z))
}
/** where the zig-zag stairs land: a flight arriving at x = 1.5 (from the east) or 9.5 (from the west) lands on a
 *  landing that starts just short of its head, so the flight's last treads never run under the slab */
const LANDING_W: [number, number] = [0.4, 1.7]
const LANDING_E: [number, number] = [9.3, 11]


// ── P1 · the furnace tower ────────────────────────────────────────────────────────────────────────────────────────

function furnace(): Part[] {
  const g = 'P1' as const
  const parts: Part[] = [
    // hearth → bosh → mantle → shaft → throat
    { kind: 'vessel', id: 'shell', group: g, role: 'steel', at: H(0, 0, 0), sides: 20,
      profile: [[7, 0], [7, 10], [7.6, 15], [7.6, 21], [6.6, 25], [6.0, 28], [4.8, 46], [4.4, 50], [3.2, 53], [1.9, 56], [0, 57]],
      bands: [5, 10, 15, 25, 28, 36, 44] },
    // the bustle pipe, inside the frame's legs and just over the hearth house's roof, on eight short stocks into the shell
    { kind: 'pipe', id: 'bustle', group: g, role: 'steel', r: 0.8, closed: true,
      points: Array.from({ length: 16 }, (_, k) => H(BUSTLE_R * Math.cos((k / 16) * Math.PI * 2), 19.5, BUSTLE_R * Math.sin((k / 16) * Math.PI * 2))) },
  ]
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2
    const at = (r: number, y: number) => H(r * Math.cos(a), y, r * Math.sin(a))
    parts.push({ kind: 'pipe', id: `tuyere-${k + 1}`, group: g, role: 'steel', r: 0.3, points: [at(BUSTLE_R - 0.2, 19.3), at(7.3, 18.9)] })
  }
  // the frame's four lattice legs, from the ground to under the top deck
  for (const [sx, sz, n] of [[-1, -1, 'nw'], [1, -1, 'ne'], [1, 1, 'se'], [-1, 1, 'sw']] as const) {
    parts.push({ kind: 'truss', id: `frame-leg-${n}`, group: g, role: 'rust', from: H(sx * LEG_X, 0, sz * LEG_Z), to: H(sx * LEG_X, TOP - 0.4, sz * LEG_Z), width: 1.6, depth: 1.6, yaw: HALL_YAW })
  }
  // girders round the top, under the top deck
  const corners: [number, number][] = [[-LEG_X, -LEG_Z], [LEG_X, -LEG_Z], [LEG_X, LEG_Z], [-LEG_X, LEG_Z]]
  corners.forEach(([x0, z0], k) => {
    const [x1, z1] = corners[(k + 1) % 4]!
    parts.push({ kind: 'truss', id: `frame-girder-${k + 1}`, group: g, role: 'rust', from: H(x0, TOP - 1.5, z0), to: H(x1, TOP - 1.5, z1), width: 0.9, depth: 2 })
  })
  // the platforms, big and small by turns (the bustle-level one widest), each with its stair landing on the south
  // side; east edges cut back where the downcomer passes
  const plat: { west: number; east: number; z: number }[] = [
    { west: -12, east: 10.5, z: 9 }, { west: -9.5, east: 9.5, z: 7.72 }, { west: -10.5, east: 10.5, z: 8.46 },
    { west: -9.5, east: 9.5, z: 7.72 }, { west: -10.5, east: 9.5, z: 8.5 }, { west: -9.5, east: 4.5, z: 7.72 },
  ]
  LEVELS.forEach((y, i) => {
    const { west, east, z } = plat[i]!
    const [a, b] = i % 2 === 0 ? LANDING_W : LANDING_E
    // the top level is cut back to x 4.5 where the downcomer leaves the frame: a strip south of the cut, clear of the
    // pipe and of the flight below, carries the walk out to its east landing
    const outline =
      east < 6
        ? ([[west, -z], [east, -z], [east, 6.3], [b, 6.3], [b, LANDING_S], [a, LANDING_S], [a, NECK[1]], [east, NECK[1]], [east, z], [west, z]] as V2[]).map(([x, zz]) => Hxz(x, zz))
        : platform(east, a, b, z, west)
    parts.push({ kind: 'deck', id: `level-${y}`, group: g, role: 'rust', y, thick: 0.4, rails: true, railRole: 'accent', outline })
  })
  parts.push({ kind: 'deck', id: 'top-deck', group: g, role: 'rust', y: TOP, thick: 0.5, rails: true, railRole: 'accent', outline: platform(10.5, ...LANDING_W, 8) })
  // the zig-zag stairs up the south face, one flight between each pair of levels, side by side
  const levels = [...LEVELS, TOP]
  for (let i = 0; i < levels.length - 1; i++) {
    const [x0, x1] = i % 2 === 0 ? [1.5, 9.5] : [9.5, 1.5]
    const z = STAIR_Z[i % 2]!
    parts.push({ kind: 'stair', id: `frame-stair-${i + 1}`, group: g, role: 'rust', from: H(x0, levels[i]!, z), to: H(x1, levels[i + 1]!, z), width: 1.3 })
  }
  // on the top deck: the four uptake cups in a row, the hoist house
  ;[-7.5, -2.5, 2.5, 7.5].forEach((x, k) => {
    parts.push({ kind: 'vessel', id: `cup-${k + 1}`, group: g, role: 'rust', at: H(x, TOP, -4.5), sides: 10, profile: [[0.9, 0], [0.9, 2.2], [1.4, 3.2], [1.5, 3.4]] })
  })
  parts.push({ kind: 'box', id: 'hoist-house', group: g, role: 'rust', at: H(-8, TOP, 4), size: [4, 3.5, 4], yaw: HALL_YAW })
  // the twin uptakes: from the throat, splaying out, up through the top deck as the horns, a yoke across, flared tips
  for (const [s, n] of [[-1, 'w'], [1, 'e']] as const) {
    parts.push({ kind: 'pipe', id: `uptake-${n}`, group: g, role: 'steel', r: 1.3, points: [H(1.6 * s, 55, 0), H(4 * s, 59, 3), H(4 * s, 72, 3)] })
    parts.push({ kind: 'vessel', id: `horn-${n}`, group: g, role: 'steel', at: H(4 * s, 72, 3), sides: 10, profile: [[1.3, 0], [1.3, 1.5], [1.8, 3], [1.8, 3.3]] })
  }
  parts.push({ kind: 'pipe', id: 'uptake-yoke', group: g, role: 'steel', r: 0.9, points: [H(-4, 70.5, 3), H(4, 70.5, 3)] })
  // the big downcomer: off the east uptake, diagonally down to the dust catcher
  parts.push({ kind: 'pipe', id: 'downcomer', group: g, role: 'steel', r: 1.5, points: [H(4, 62.5, 3), add(DUST_AT, [0, 29.5, 0])] })
  // cantilevered truss arms, each with its strut
  const arm = (id: string, root: V3, tip: V3, strutRoot: V3) => {
    parts.push({ kind: 'truss', id, group: g, role: 'rust', from: root, to: tip, width: 1.2, depth: 1.8 })
    parts.push({ kind: 'beam', id: `${id}-strut`, group: g, role: 'rust', from: add(tip, [0, -0.9, 0]), to: strutRoot, width: 0.35, depth: 0.35 })
  }
  arm('arm-north', H(-4, 43, -7.8), H(-4, 43, -16), H(-4, 37.1, -8.5))
  arm('arm-east', H(LEG_X + 0.8, 57, -LEG_Z), H(15.5, 57, -LEG_Z), H(LEG_X + 0.8, 51, -LEG_Z))
  arm('arm-west', H(-9.5, 29, 2), H(-17, 29, 2), H(-12, 22.6, 2))
  return parts
}

// ── P2 · the skip bridge ──────────────────────────────────────────────────────────────────────────────────────────

/** the skip bridge's axis: from the top deck's south edge down to the skip pit, due south */
const SKIP_TOP = H(-2.2, TOP - 1.6, 8)
const SKIP_FOOT: V3 = [-8.3, 1.6, 50]

function skipBridge(): Part[] {
  const g = 'P2' as const
  const ax: V3 = [SKIP_TOP[0] - SKIP_FOOT[0], SKIP_TOP[1] - SKIP_FOOT[1], SKIP_TOP[2] - SKIP_FOOT[2]]
  const len = Math.hypot(ax[0], ax[2])
  const east: V3 = [-ax[2] / len, 0, ax[0] / len] // horizontal, across the bridge, toward the east
  const south: V3 = [-ax[0] / len, 0, -ax[2] / len] // horizontal, down the bridge
  return [
    { kind: 'truss', id: 'skip-bridge', group: g, role: 'rust', from: SKIP_FOOT, to: SKIP_TOP, width: 5, depth: 3.5 },
    { kind: 'box', id: 'skip-pit', group: g, role: 'concrete', at: [SKIP_FOOT[0], 0, SKIP_FOOT[2] + 0.6], size: [5.6, 1.6, 5.6] },
    // the stair up its west side, from the plaza beyond the pit to the top deck's south edge; the glazed diagonal
    // elevator, a glass band inside the lattice from the pit to the top girder
    { kind: 'stair', id: 'skip-stair', group: g, role: 'rust', from: [SKIP_FOOT[0] + east[0] * -3.9 + south[0] * 5, 0.12, SKIP_FOOT[2] + east[2] * -3.9 + south[2] * 5], to: H(-5.9, TOP, 7.95), width: 1.4 },
    { kind: 'beam', id: 'skip-elevator', group: g, role: 'glass', from: SKIP_FOOT, to: SKIP_TOP, width: 2.6, depth: 1.5 },
  ]
}

// ── P3 · the dust catcher and the gas cleaning ────────────────────────────────────────────────────────────────────

/** the dust catcher's foot, in the hall frame (x 27, z −3): north-east of the furnace */
const DUST_AT = H(27, 0, -3)
const SILOS: { a: number; r: number }[] = [{ a: 12.5, r: 2.6 }, { a: 18, r: 2.6 }, { a: 23.5, r: 2 }]
const SILO_B = -13.1
const SILO_FOOT = 8.5

function gasCleaning(): Part[] {
  const g = 'P3' as const
  const parts: Part[] = [
    { kind: 'vessel', id: 'dust-catcher', group: g, role: 'steel', at: DUST_AT, sides: 18, profile: [[1, 0], [1, 5], [5, 10.5], [5, 23], [3.2, 27], [1.6, 29.5]], bands: [12, 17.5, 23] },
    { kind: 'box', id: 'gas-plinth', group: g, role: 'concrete', at: R(18, 0, SILO_B), size: [17, 5, 7], yaw: ROW_YAW },
  ]
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    const foot: V3 = [DUST_AT[0] + Math.cos(a) * 3.6, 0, DUST_AT[2] + Math.sin(a) * 3.6]
    parts.push({ kind: 'beam', id: `dust-leg-${k + 1}`, group: g, role: 'rust', from: foot, to: add(foot, [0, 8.8, 0]), width: 0.7, depth: 0.7 })
  }
  // the three red doors on the plinth's north face
  ;[-5, 0, 5].forEach((a, k) => {
    parts.push({ kind: 'box', id: `gas-door-${k + 1}`, group: g, role: 'rust', at: R(18 + a, 0.3, SILO_B - 3.56), size: [3.2, 3.8, 0.12], yaw: ROW_YAW })
  })
  // the cyclone silos on their X-braced legs
  SILOS.forEach(({ a, r }, k) => {
    const top = r > 2.3 ? 15 : 14.2
    // the legs stand on the plinth and hug the silo's barrel (their faces on it) a metre past the cone's shoulder
    parts.push({ kind: 'truss', id: `silo-legs-${k + 1}`, group: g, role: 'rust', from: R(a, 5, SILO_B), to: R(a, SILO_FOOT + r * 1.35 + 1, SILO_B), width: r * 2, depth: r * 2, yaw: ROW_YAW })
    parts.push({ kind: 'vessel', id: `silo-${k + 1}`, group: g, role: 'steel', at: R(a, SILO_FOOT, SILO_B), sides: 14,
      profile: [[0.45, 0], [r, r * 1.35], [r, top - 2.4], [r * 0.34, top - 0.3], [r * 0.34, top]], bands: [r * 1.35 + 4] })
  })
  const topOf = (k: number) => SILO_FOOT + (SILOS[k]!.r > 2.3 ? 15 : 14.2)
  // the catcher → silo 1, the header over the silos with a drop into silo 2, and the clean-gas main to stove 3
  const catcherSide = R(SILOS[0]!.a, 0, SILO_B)
  const dx = catcherSide[0] - DUST_AT[0]
  const dz = catcherSide[2] - DUST_AT[2]
  const dl = Math.hypot(dx, dz)
  const ux = dx / dl
  const uz = dz / dl
  parts.push({ kind: 'pipe', id: 'catcher-to-silo', group: g, role: 'steel', r: 0.9,
    points: [[DUST_AT[0] + ux * 4.9, 20, DUST_AT[2] + uz * 4.9], [catcherSide[0] - ux * (SILOS[0]!.r - 0.1), 20, catcherSide[2] - uz * (SILOS[0]!.r - 0.1)]] })
  const hy = topOf(0) + 2
  parts.push({ kind: 'pipe', id: 'silo-header', group: g, role: 'steel', r: 0.6,
    points: [R(SILOS[0]!.a, topOf(0), SILO_B), R(SILOS[0]!.a, hy, SILO_B), R(SILOS[2]!.a, hy, SILO_B), R(SILOS[2]!.a, topOf(2), SILO_B)] })
  parts.push({ kind: 'pipe', id: 'silo-drop', group: g, role: 'steel', r: 0.5, points: [R(SILOS[1]!.a, hy, SILO_B), R(SILOS[1]!.a, topOf(1), SILO_B)] })
  parts.push({ kind: 'pipe', id: 'clean-gas-main', group: g, role: 'steel', r: 0.7, points: [R(SILOS[2]!.a, hy, SILO_B), R(2 * STOVE_GAP, hy, -(STOVE_R - 0.3))] })
  return parts
}

// ── P4 · the three hot-blast stoves and the terrace ───────────────────────────────────────────────────────────────

const STOVE_R = 4.3
const WALK_Y = LEVELS[2]
/** the half-size of the square walkway platform on each stove's top */
const STOVE_TOP_HALF = 3.3
/** the stair tower's centre, along the row past stove 3 */
const TOWER_A = 2 * STOVE_GAP + 9.4
const TOWER_W = 5.5
/** the stair tower's one arm, on its east face: a walkable gallery (a railed deck on the arm's truss) from the tower's
 * landing at 30 m out to the head house, where the standalone conveyor truss (P9) comes in from the north; the head
 * house stands on its own trestle, its floor level with the gallery, a doorway facing the tower */
const ARM_Y = 30
const ARM_W = 2.6
const ARM_DEPTH = 2.2
const HEAD = { a: TOWER_A + TOWER_W / 2 + 7 + 2.5, half: 2.5, base: ARM_Y, eaves: 4.2 }
/** the head house's mouth for the conveyor (width, height from its floor): the ride's cabin (2.2 × 2.6 with its roof)
 *  passes through it */
const CONVEYOR_MOUTH: [number, number] = [3, 3]
/** the stair tower's doorways: how tall the gap in its bracing is */
const TOWER_DOOR = 2.4

function stoves(): Part[] {
  const g = 'P4' as const
  const parts: Part[] = []
  for (let k = 0; k < 3; k++) {
    parts.push({ kind: 'vessel', id: `stove-${k + 1}`, group: g, role: 'steel', at: R(k * STOVE_GAP, 0, 0), sides: 18,
      profile: [[4.6, 0], [4.6, 2.5], [STOVE_R, 2.5], [STOVE_R, 33], [3.8, 35.2], [2.8, 36.6], [1.2, 37.3], [0, 37.4]], bands: [8, 16, 24, 31] })
  }
  // the grated walkways on the stove tops (yellow-post railings): a square platform on each dome's crown, on four
  // posts tied to the stove's top band, bridged stove to stove and on to the stair tower; each rail leaves a gap
  // where a bridge meets it
  const H2 = STOVE_TOP_HALF
  const gap = 1.3
  for (let k = 0; k < 3; k++) {
    const a = k * STOVE_GAP
    const outline: V2[] = [Rxz(a - H2, -H2), Rxz(a + H2, -H2), Rxz(a + H2, -gap), Rxz(a + H2, gap), Rxz(a + H2, H2), Rxz(a - H2, H2), Rxz(a - H2, gap), Rxz(a - H2, -gap)]
    parts.push({ kind: 'deck', id: `stove-top-${k + 1}`, group: g, role: 'steel', y: WALK_Y, thick: 0.4, rails: [true, true, false, true, true, true, false, true], railRole: 'accent', outline })
    for (const [sa, sb, n] of [[-1, -1, 'nw'], [1, -1, 'ne'], [1, 1, 'se'], [-1, 1, 'sw']] as const) {
      const foot = R(a + sa * (H2 - 0.2), 31, sb * (H2 - 0.2))
      parts.push({ kind: 'beam', id: `stove-post-${k + 1}-${n}`, group: g, role: 'steel', from: foot, to: [foot[0], WALK_Y - 0.4, foot[2]], width: 0.35, depth: 0.35, yaw: ROW_YAW })
    }
  }
  // (as wide as the stove tops' mouths, so their rails meet the tops' railings at the corners; joinWalkways trims their
  // ends flush with the decks they run onto)
  const bridge = (id: string, a0: number, a1: number) =>
    parts.push({ kind: 'deck', id, group: g, role: 'steel', y: WALK_Y, thick: 0.3, rails: [true, false, true, false], railRole: 'accent', outline: rectR(a0, -gap, a1, gap) })
  bridge('stove-bridge-1', H2 - 0.5, STOVE_GAP - H2 + 0.5)
  bridge('stove-bridge-2', STOVE_GAP + H2 - 0.5, 2 * STOVE_GAP - H2 + 0.5)
  // (the last one through the stair tower's west doorway, a hand onto its landing)
  bridge('stove-bridge-3', 2 * STOVE_GAP + H2 - 0.5, TOWER_A - TOWER_W / 2 + 0.2)
  // the catwalk bridge from the furnace platform's south side (clear of the frame's leg) to stove 1's top, its deck
  // running a metre onto each
  const from = H(4, WALK_Y - 1.4, 7.8)
  const to = R(-H2, WALK_Y - 1.4, 0)
  parts.push({ kind: 'truss', id: 'catwalk-bridge', group: g, role: 'rust', from, to, width: 2.34, depth: 2 })
  const ax = to[0] - from[0]
  const az = to[2] - from[2]
  const al = Math.hypot(ax, az)
  const [ux, uz] = [ax / al, az / al]
  const [px, pz] = [-uz * 1.3, ux * 1.3]
  const f0: V2 = [from[0] - ux, from[2] - uz]
  const t0: V2 = [to[0] + ux, to[2] + uz]
  parts.push({ kind: 'deck', id: 'catwalk-deck', group: g, role: 'steel', y: WALK_Y, thick: 0.3, rails: [true, false, true, false], railRole: 'accent',
    outline: [[f0[0] + px, f0[1] + pz], [t0[0] + px, t0[1] + pz], [t0[0] - px, t0[1] - pz], [f0[0] - px, f0[1] - pz]] })
  // the hot-blast main: from the bustle ring to stove 1, then along the row's north side
  const ring = H(BUSTLE_R * Math.cos(0.26), 19.5, BUSTLE_R * Math.sin(0.26))
  const s1 = R(0, 19.5, 0)
  const rx = ring[0] - s1[0]
  const rz = ring[2] - s1[2]
  const rl = Math.hypot(rx, rz)
  parts.push({ kind: 'pipe', id: 'hot-blast-branch', group: g, role: 'steel', r: 1, points: [ring, [s1[0] + (rx / rl) * STOVE_R, 19.5, s1[2] + (rz / rl) * STOVE_R]] })
  // the hot-blast main runs clear along the row's north side, turning into stoves 1 and 3, a stub into stove 2
  const mb = -(STOVE_R + 1.6)
  parts.push({ kind: 'pipe', id: 'hot-blast-main', group: g, role: 'steel', r: 1, points: [R(0, 21.5, -(STOVE_R - 0.3)), R(0, 21.5, mb), R(2 * STOVE_GAP, 21.5, mb), R(2 * STOVE_GAP, 21.5, -(STOVE_R - 0.3))] })
  parts.push({ kind: 'pipe', id: 'hot-blast-stub', group: g, role: 'steel', r: 0.8, points: [R(STOVE_GAP, 21.5, mb), R(STOVE_GAP, 21.5, -(STOVE_R - 0.3))] })
  // El Lingote: the terrace's steel deck on its trusses, the glazed room, the flat canopy
  const ta = -2.7
  const tb = 24.3
  // (the deck's north edge stays clear of the Y-stack; the trusses stand on the ground under its long edges)
  parts.push({ kind: 'truss', id: 'terrace-truss-south', group: g, role: 'steel', from: R(ta + 0.03, 2.25, 18.86), to: R(tb - 0.03, 2.25, 18.86), width: 0.6, depth: 4.5 })
  parts.push({ kind: 'truss', id: 'terrace-truss-north', group: g, role: 'steel', from: R(ta + 0.03, 2.25, 9.24), to: R(tb - 0.03, 2.25, 9.24), width: 0.6, depth: 4.5 })
  parts.push({ kind: 'deck', id: 'terrace-deck', group: g, role: 'steel', y: 5, thick: 0.5, rails: [false, false, true, false], railRole: 'accent', outline: rectR(ta, 8.9, tb, 19.2) })
  parts.push({ kind: 'box', id: 'terrace-room', group: g, role: 'glass', at: R((ta + tb) / 2, 5, 14.05), size: [tb - ta - 1, 5.5, 9.3], yaw: ROW_YAW })
  parts.push({ kind: 'canopy', id: 'terrace-canopy', group: g, role: 'white', thick: 0.45, posts: false,
    corners: [R(ta - 0.6, 10.95, 8.7), R(tb + 0.6, 10.95, 8.7), R(tb + 0.6, 10.95, 19.6), R(ta - 0.6, 10.95, 19.6)] })
  return parts
}

// ── P5 · the stacks and the stair tower ───────────────────────────────────────────────────────────────────────────

function stacks(): Part[] {
  const g = 'P5' as const
  const tall = R(-8.2, 0, 3.4)
  const y = R(1.5 * STOVE_GAP, 0, 6.3)
  const parts: Part[] = [
    // the tall slender stack, with its ring platform near the top
    { kind: 'vessel', id: 'stack-tall', group: g, role: 'steel', at: tall, sides: 12, profile: [[1.7, 0], [1.5, 76], [1.65, 76.6]], bands: [20, 40, 60] },
    { kind: 'deck', id: 'stack-tall-ring', group: g, role: 'steel', y: 70, thick: 0.25, rails: true, railRole: 'accent',
      outline: [[tall[0] - 2.2, tall[2] - 2.2], [tall[0] + 2.2, tall[2] - 2.2], [tall[0] + 2.2, tall[2] + 2.2], [tall[0] - 2.2, tall[2] + 2.2]] },
    // the Y-stack: one shaft forking into two cans side by side, on a railed platform
    { kind: 'vessel', id: 'stack-y', group: g, role: 'steel', at: y, sides: 14, profile: [[1.9, 0], [1.9, 48]], bands: [16, 32] },
  ]
  for (const [s, n] of [[-1, 'w'], [1, 'e']] as const) {
    const can = R(1.5 * STOVE_GAP + 1.7 * s, 57, 6.3)
    parts.push({ kind: 'pipe', id: `stack-y-leg-${n}`, group: g, role: 'steel', r: 1.15, points: [add(y, [0, 47, 0]), R(1.5 * STOVE_GAP + 1.7 * s, 51.5, 6.3), can] })
    parts.push({ kind: 'vessel', id: `stack-y-can-${n}`, group: g, role: 'steel', at: can, sides: 12, profile: [[1.4, 0], [1.4, 7]] })
  }
  parts.push({ kind: 'deck', id: 'stack-y-platform', group: g, role: 'steel', y: 57, thick: 0.3, rails: true, railRole: 'accent',
    outline: rectR(1.5 * STOVE_GAP - 3.6, 3.9, 1.5 * STOVE_GAP + 3.6, 8.7) })
  // the rust stair tower at the east end of the stoves, its hut on top, its arm: a stair tower you climb inside (its
  // bracing leaves doorways at the foot, onto the arm's gallery and onto the stove walkway's last bridge)
  const tower = R(TOWER_A, 0, 0)
  parts.push({ kind: 'truss', id: 'stair-tower', group: g, role: 'rust', from: tower, to: add(tower, [0, 45, 0]), width: TOWER_W, depth: TOWER_W, yaw: ROW_YAW,
    doors: [{ face: '-w', y0: 0, height: TOWER_DOOR }, { face: '+w', y0: ARM_Y, height: TOWER_DOOR }, { face: '-w', y0: WALK_Y, height: TOWER_DOOR }] })
  const T = (a: number, b: number) => Rxz(TOWER_A + a, b)
  // the top deck, with the stairwell where the last flight comes up into the hut (a keyhole: a slit in from the west
  // edge, rail-less, to the hole, whose rails stop where the flight arrives)
  const top: [number, number, boolean][] = [
    [-3.4, -3.4, true], [3.4, -3.4, true], [3.4, 3.4, true], [-3.4, 3.4, true], [-3.4, 1.2, false], [-1.8, 1.2, false],
    [-1.8, 1.85, true], [-0.4, 1.85, true], [-0.4, 0.55, true], [-1.8, 0.55, false], [-1.8, 1.2, false], [-3.4, 1.2, true],
  ]
  parts.push({ kind: 'deck', id: 'stair-tower-top', group: g, role: 'rust', y: 45.3, thick: 0.3, rails: top.map((q) => q[2]), railRole: 'accent', outline: top.map(([a, b]) => T(a, b)) })
  // the hut over the stairwell, its door in the west gable where the flight arrives
  parts.push({ kind: 'hall', id: 'stair-tower-hut', group: g, role: 'rust', at: Rxz(TOWER_A, 0), base: 45.3, yaw: ROW_YAW + Math.PI / 2, length: 5, width: 4.4, eaves: 3, ridge: 4.6,
    doors: [{ side: '-z', width: 1.2, height: 2.4, offset: -1.2 }] })
  // one arm (the user asked that nothing point at thin air): the head frame the P9 conveyor truss climbs up to, its
  // truss under the gallery's deck, into the head house's trestle
  {
    const y = ARM_Y - 0.3 - ARM_DEPTH / 2
    parts.push({ kind: 'truss', id: 'stair-tower-arm-1', group: g, role: 'rust', from: R(TOWER_A + TOWER_W / 2, y, 0), to: R(HEAD.a - 2, y, 0), width: ARM_W - 0.08, depth: ARM_DEPTH })
    parts.push({ kind: 'deck', id: 'stair-tower-arm-walk', group: g, role: 'rust', y: ARM_Y, thick: 0.3, rails: [true, false, true, false], railRole: 'accent',
      outline: rectR(TOWER_A + 2.55, -ARM_W / 2, HEAD.a - HEAD.half, ARM_W / 2) })
    // the head house at its end, on a trestle of its own down to the plaza
    parts.push({ kind: 'truss', id: 'conveyor-trestle', group: g, role: 'rust', from: R(HEAD.a, 0, 0), to: R(HEAD.a, HEAD.base - 0.3, 0), width: 4, depth: 4, yaw: ROW_YAW })
    parts.push({ kind: 'deck', id: 'conveyor-head-floor', group: g, role: 'rust', y: HEAD.base, thick: 0.3, rails: false, outline: rectR(HEAD.a - HEAD.half - 0.1, -HEAD.half - 0.1, HEAD.a + HEAD.half + 0.1, HEAD.half + 0.1) })
    // (its doorway onto the gallery in the west gable; in the north wall the conveyor's mouth, where the truss comes in
    // and the cabin rides through it to the floor, as wide and tall as the cabin with a hand to spare)
    parts.push({ kind: 'hall', id: 'conveyor-head', group: g, role: 'rust', at: Rxz(HEAD.a, 0), base: HEAD.base, yaw: ROW_YAW + Math.PI / 2, length: 2 * HEAD.half, width: 2 * HEAD.half, eaves: HEAD.eaves, ridge: HEAD.eaves + 1.6,
      doors: [{ side: '-z', width: 1.6, height: 2.4 }, { side: '+x', width: CONVEYOR_MOUTH[0], height: CONVEYOR_MOUTH[1] }] })
  }
  // flights inside the tower, zig-zagging on landings every 7.5 m (each starting 5 cm short of the flight's head, so
  // the steep flight's last treads don't run under its slab); at the gallery's level (30) the landing runs round
  // the south side to the east doorway; at the stove walkway's (37.5) it wraps round to the west face, where the
  // walkway's last bridge comes in (its inner edge in line with the bridge's side, so their rails run on as one)
  for (let i = 0; i < 6; i++) {
    const y0 = i * 7.5
    const [a0, a1] = i % 2 === 0 ? [-1.8, 1.8] : [1.8, -1.8]
    const b = i % 2 ? 1.2 : -1.2
    parts.push({ kind: 'stair', id: `stair-tower-flight-${i + 1}`, group: g, role: 'rust', from: R(TOWER_A + a0, y0, b), to: R(TOWER_A + a1, i === 5 ? 45.3 : y0 + 7.5, b), width: 1.06 })
    if (i === 5) continue
    const s = Math.sign(a1)
    const y = y0 + 7.5
    const land: [number, number][] =
      y === WALK_Y
        ? [[-2.65, -2.65], [2.65, -2.65], [2.65, 2.65], [1.75, 2.65], [1.75, -1.8], [-1.6, -1.8], [-1.6, 1.3], [-2.65, 1.3]]
        : y === ARM_Y
          ? [[-2.65, -2.65], [-1.75, -2.65], [-1.75, 1.8], [1.6, 1.8], [1.6, -2.65], [2.65, -2.65], [2.65, 2.65], [-2.65, 2.65]]
          : [[1.75 * s, -2.65], [2.65 * s, -2.65], [2.65 * s, 2.65], [1.75 * s, 2.65]]
    // railed all round: along the stairwell (openRails opens it where the flights arrive and leave) and along the
    // tower's faces too, a hand inside the bracing (the lattice is open between its members, and walkable through at the
    // foot; openRails opens the face railing at the doorways, where the walkways come in)
    parts.push({ kind: 'deck', id: `stair-tower-landing-${i + 1}`, group: g, role: 'rust', y, thick: 0.3, rails: true, railRole: 'accent', outline: land.map(([a, bb]) => T(a, bb)) })
  }
  return parts
}

// ── P6 · the museum hall ──────────────────────────────────────────────────────────────────────────────────────────

// the hall runs 58 m (plus the hearth house, ~72 m gable to hearth): longer than OSM's ~50 m, to match the top-down
// drone photo (the user's call, 2026-09-27); it takes over OSM's thin north tip
const HALL_N = -70
const HALL_S = -12
const HALL_HALF = 12.5

function hall(): Part[] {
  const g = 'P6' as const
  const [cx, cz] = Hxz(0, (HALL_N + HALL_S) / 2)
  return [
    { kind: 'hall', id: 'hall', group: g, role: 'grey', at: [cx, cz], yaw: HALL_YAW, length: HALL_S - HALL_N, width: 2 * HALL_HALF, eaves: 19, ridge: 34,
      clerestory: { half: 6, base: 26, top: 30, ridgeHalf: 7 } },
    // the hall's octagonal louvred end round the hearth (image copy 6)
    { kind: 'vessel', id: 'hearth-house', group: g, role: 'grey', at: H(0, 0, 0), sides: 8, yaw: HALL_YAW + Math.PI / 8, profile: [[14, 0], [14, 12], [9, 18], [7.6, 18]] },
    // the office block between the skip bridge and the stoves, solar panels on its flat roof
    { kind: 'box', id: 'office', group: g, role: 'bluegrey', at: [0, 0, 24.5], size: [12, 16, 11] },
    { kind: 'box', id: 'office-solar', group: g, role: 'glass', at: [0.5, 16, 24.5], size: [8.5, 0.35, 7.5] },
    // the entrance pavilion (OSM's south-west annex), its sign and banners on the plaza face
    { kind: 'box', id: 'entrance', group: g, role: 'steel', at: [-37, 0, 28], size: [36, 8, 18] },
    { kind: 'sign', id: 'sign', group: g, role: 'accent', text: 'horno³', at: [-43, 4.6, 37], yaw: 0, size: [9, 2.6] },
    { kind: 'flags', id: 'flags', group: g, role: 'accent', from: [-33, 7.4, 37.12], to: [-21, 7.4, 37.12], count: 7, size: [1.1, 4.2] },
  ]
}

// ── P7 · the round garden roof and the green roof ─────────────────────────────────────────────────────────────────

const DISC: V2 = [-47, -1]
const DRUM: V2 = [-31.5, 12]

function garden(): Part[] {
  const g = 'P7' as const
  const wallN = Hxz(-HALL_HALF - 0.05, HALL_N)
  const wallS = Hxz(-HALL_HALF - 0.05, HALL_S)
  const out: V2 = [-C * 40, S * 40] // 40 m out from the hall's west wall, square to it
  return [
    { kind: 'disc', id: 'disc', group: g, role: 'white', at: [DISC[0], 4, DISC[1]], r: 15, ribs: 24, hub: 6 },
    { kind: 'vessel', id: 'drum', group: g, role: 'grey', at: [DRUM[0], 0, DRUM[1]], sides: 16, profile: [[4, 0], [4, 10], [0, 10]] },
    { kind: 'slope', id: 'green-roof', group: g, role: 'green',
      outline: [wallN, wallS, [-26.2, 8], [-26, 19.04], [-66, 19.04], [-72, -8], [-66, -36], [-56, -52]],
      plane: [[wallN[0], 6.5, wallN[1]], [wallS[0], 6.5, wallS[1]], [wallS[0] + out[0], 0.8, wallS[1] + out[1]]],
      holes: [{ at: DISC, r: 15.6 }, { at: DRUM, r: 4 }] },
  ]
}

// ── P8 · the ground around it ─────────────────────────────────────────────────────────────────────────────────────

function ground(): Part[] {
  const g = 'P8' as const
  const parts: Part[] = [
    { kind: 'deck', id: 'plaza', group: g, role: 'concrete', y: 0.12, thick: 0.12, rails: false,
      outline: [[-64, 36.96], [-19, 36.96], Rxz(-30, 20.3), Rxz(38.5, 20.3), [49, 60], [-64, 60]] },
    { kind: 'deck', id: 'east-plaza', group: g, role: 'concrete', y: 0.12, thick: 0.12, rails: false, outline: [[47, -48], [63, -48], [63, 29], [47, 29]] },
    { kind: 'wall', id: 'muro', group: g, role: 'rust', from: Rxz(-14.3, 20.6), to: Rxz(27, 20.6), height: 3.2, thick: 0.5, rail: 0.18 },
    { kind: 'canopy', id: 'sail', group: g, role: 'white', thick: 0.06, posts: true, corners: [[-1, 6.5, 36.5], [13, 4, 35.5], [14, 7, 47], [0, 4, 48]] },
  ]
  const rocks: [number, number, number][] = [[-16, 41, 1.6], [-12.5, 43.5, 1.2], [-18.5, 45, 1.9], [-25, 42, 1.4], [4, 51.5, 1.5], [8, 53.5, 1.8], [-29, 46, 1.1]]
  rocks.forEach(([x, z, r], k) => parts.push({ kind: 'rock', id: `rock-${k + 1}`, group: g, role: 'concrete', at: [x, 0, z], r, seed: k + 1 }))
  // the two black slatted pergolas on the plaza west of the entrance (chat/aerial-west-greenroof)
  for (const [x, z, k] of [[-58, 43.5, 1], [-48.5, 42.5, 2]] as const) {
    const h = 3.6
    parts.push({ kind: 'canopy', id: `pergola-${k}`, group: g, role: 'steel', thick: 0.3, posts: true,
      corners: [[x - 3.5, h, z - 3.5], [x + 3.5, h, z - 3.5], [x + 3.5, h, z + 3.5], [x - 3.5, h, z + 3.5]] })
  }
  // the sunken rock pit south of them: a low concrete kerb round a bed of grey boulders
  const pit: V2 = [-46, 52]
  const [pw, pd] = [9, 6]
  for (const [dx, dz, sx, sz, k] of [[0, -pd / 2, pw, 0.4, 'n'], [0, pd / 2, pw, 0.4, 's'], [-pw / 2, 0, 0.4, pd - 0.4, 'w'], [pw / 2, 0, 0.4, pd - 0.4, 'e']] as const) {
    parts.push({ kind: 'box', id: `rock-pit-${k}`, group: g, role: 'concrete', at: [pit[0] + dx, 0, pit[1] + dz], size: [sx, 0.35, sz] })
  }
  const stones: [number, number, number][] = [[-2.8, -1.2, 0.7], [-1.2, 0.9, 0.8], [0.4, -1, 0.6], [1.9, 0.8, 0.75], [3, -1.3, 0.55], [-3.1, 1.3, 0.5], [0.9, 1.6, 0.5]]
  stones.forEach(([dx, dz, r], k) => parts.push({ kind: 'rock', id: `pit-stone-${k + 1}`, group: g, role: 'concrete', at: [pit[0] + dx, 0, pit[1] + dz], r, seed: 20 + k }))
  // the stepped planter strip in front of the entrance: brick-edged planted steps falling away from the door
  const s0: V2 = [-33, 37]
  const dir: V2 = [-0.35, 0.937]
  const yaw = Math.atan2(dir[0], dir[1])
  const heights = [1, 0.82, 0.64, 0.48, 0.34, 0.2]
  heights.forEach((h, k) => {
    const c: V3 = [s0[0] + dir[0] * 2.9 * (k + 0.5), 0, s0[1] + dir[1] * 2.9 * (k + 0.5)]
    parts.push({ kind: 'box', id: `planter-${k + 1}`, group: g, role: 'rust', at: c, size: [2.4, h, 2.9], yaw })
    parts.push({ kind: 'box', id: `planter-${k + 1}-bed`, group: g, role: 'green', at: [c[0], h, c[2]], size: [1.9, 0.06, 2.5], yaw })
  })
  return parts
}

// ── P9 · the standalone rust truss ────────────────────────────────────────────────────────────────────────────────

function standalone(): Part[] {
  const g = 'P9' as const
  const lo: V3 = [55, 2.4, -30]
  // its top end climbs into the head house at the end of the stair tower's arm, square into its north wall
  const hi: V3 = R(HEAD.a, HEAD.base + 1.6, -HEAD.half)
  const parts: Part[] = [
    { kind: 'truss', id: 'lone-truss', group: g, role: 'rust', from: lo, to: hi, width: 4, depth: 3 },
    { kind: 'box', id: 'lone-foot', group: g, role: 'concrete', at: [lo[0], 0, lo[2] - 0.5], size: [5, 1.4, 4] },
  ]
  // an A-frame leg under its middle, reaching its underside (its top end rests in the head house, on its trestle)
  const { n: up } = memberAxes(lo, hi)
  for (const [t, n] of [[0.45, 1]] as const) {
    const p = add(lerp3(lo, hi, t), up, -1.5)
    parts.push({ kind: 'truss', id: `lone-legs-${n}`, group: g, role: 'rust', from: [p[0], 0, p[2]], to: p, width: 4.5, depth: 1.6 })
  }
  return parts
}

// ── the parts, joined ─────────────────────────────────────────────────────────────────────────────────────────────

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...furnace(), ...skipBridge(), ...gasCleaning(), ...stoves(), ...stacks(), ...hall(), ...garden(), ...ground(), ...standalone()])))

// ── what the check needs to know of Horno 3 ───────────────────────────────────────────────────────────────────────

/** intended crossings: [part id pattern, the part it may run through, why] */
const CROSSINGS: BlueprintSpec['crossings'] = [
  [/^frame-leg-/, /^(level-|top-deck)/, "the frame's legs carry the platforms through them"],
  [/^frame-leg-/, /^hearth-house$/, "the hall's octagonal end wraps the frame's feet"],
  [/^uptake-/, /^(level-58|top-deck)$/, 'the uptakes rise through the top two platforms to the horns'],
  [/^skip-bridge$/, /^skip-pit$/, 'the skip bridge’s foot sits down in its pit'],
]

/** the parts the silhouette can't do without */
const REQUIRED = [
  'shell', 'bustle', 'top-deck', 'cup-1', 'cup-2', 'cup-3', 'cup-4', 'hoist-house', 'uptake-w', 'uptake-e', 'uptake-yoke', 'downcomer',
  'skip-bridge', 'skip-elevator', 'dust-catcher', 'gas-plinth', 'silo-1', 'silo-2', 'stove-1', 'stove-2', 'stove-3',
  'stove-top-1', 'stove-top-2', 'stove-top-3', 'catwalk-bridge', 'terrace-canopy', 'stack-tall', 'stack-y', 'stair-tower', 'stair-tower-hut', 'hall', 'office', 'office-solar',
  'entrance', 'sign', 'flags', 'disc', 'green-roof', 'plaza', 'sail', 'muro', 'rock-1',
]

/** Horno 3's spec for the kit's checkBlueprint: P1–P8 must be there (P9, the standalone truss, may go), the ±80 m site,
 *  the catwalk's lattice ends only on decks */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  requiredGroups: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'],
  required: REQUIRED,
  site: { x: [-80, 80], z: [-80, 80] },
  crossings: CROSSINGS,
  deckEnds: /^catwalk/,
}

/** Horno 3's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
