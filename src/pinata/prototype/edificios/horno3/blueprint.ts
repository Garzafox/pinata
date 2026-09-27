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
// - The dust catcher is north-east of the furnace, ~24 m out, and the big downcomer falls to it from the east uptake
//   (day video 50 s: the downcomer comes toward the camera, north, landing in front of the first stove); the gas-
//   cleaning silos on their X-legs and red-door plinth stand east of it, in front (north) of stoves 2–3 (day video 0 s).
// - The skip bridge falls due south from the top deck to a pit in OSM's southern tail (z ≈ 43–50), opposite the hall:
//   the muro elevation (seen from the south) shows it face-on, the entrance photo shows it coming toward the camera,
//   the west-side photos (image copy 2, hall-louvres) show it falling to the right.
// - The tall slender stack stands between the furnace and stove 1; the Y-stack between stoves 2 and 3, just south of
//   them (muro elevation; day video 50 s, looking south: Y-stack behind stoves 2–3, slender stack behind stove 1);
//   the rust stair tower with its hut stands at the east end of the stove row.
// - South of the furnace: the office block east of the skip bridge, the El Lingote terrace under a flat canopy along
//   the stoves' south side, the muro de riel in front of both, the sail beside the bridge foot, the paved plaza; the
//   entrance pavilion is OSM's south-west annex box (−55…−19, 19…37), the "horno³" sign and banners on its south face.
// - P9, the standalone rust truss, is an inclined lattice on A-frame legs on the long paved plaza east of the stair
//   tower (day video 50 s; the aerial's left edge). Its exact spot is the least certain.

export type Group = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8' | 'P9'
export const GROUPS: Record<Group, string> = {
  P1: 'the furnace tower', P2: 'the skip bridge', P3: 'the dust catcher and gas cleaning', P4: 'the three hot-blast stoves',
  P5: 'the stacks and the stair tower', P6: 'the museum hall', P7: 'the round garden roof and the green roof',
  P8: 'the ground around it', P9: 'the standalone rust truss',
}

/** what a part is made of, for a style to paint: rust steel, dark charcoal steel, the hall's grey louvres… */
export type Role = 'rust' | 'steel' | 'grey' | 'bluegrey' | 'glass' | 'concrete' | 'white' | 'green' | 'accent'
export const ROLES: Role[] = ['rust', 'steel', 'grey', 'bluegrey', 'glass', 'concrete', 'white', 'green', 'accent']

export type V3 = [number, number, number]
/** a ground-plan point: [x, z] */
export type V2 = [number, number]

interface Base<K extends string> {
  kind: K
  id: string
  group: Group
  role: Role
}

/** a round (or polygonal) body of revolution: shell, stoves, dust catcher, silos, stacks, cups; profile = [radius, y] from `at` */
export interface Vessel extends Base<'vessel'> { at: V3; profile: [number, number][]; sides?: number; yaw?: number; bands?: number[] }
/** a round pipe along a polyline (joints at the corners); `closed` makes a ring */
export interface Pipe extends Base<'pipe'> { points: V3[]; r: number; closed?: boolean }
/** an open box lattice from → to (axis), width across (horizontal), depth the other way; `yaw` turns a vertical one */
export interface Truss extends Base<'truss'> { from: V3; to: V3; width: number; depth: number; yaw?: number }
/** a solid member from → to: a strut, a leg, the elevator's glass shaft */
export interface Beam extends Base<'beam'> { from: V3; to: V3; width: number; depth: number; yaw?: number }
/** a flat slab whose top is at y: platforms, walkways, the plaza; rails per edge (edge i = outline[i] → outline[i+1]) */
export interface Deck extends Base<'deck'> { y: number; outline: V2[]; thick: number; rails: boolean | boolean[]; railRole?: Role }
/** one straight flight, from the lower end to the upper end */
export interface Stair extends Base<'stair'> { from: V3; to: V3; width: number }
/** a block standing on at (the centre of its base) */
export interface Box extends Base<'box'> { at: V3; size: V3; yaw?: number }
/** a gabled shed on a rectangle (length along its yaw's z): walls to eaves, roof to ridge, optionally a clerestory tier */
export interface Hall extends Base<'hall'> {
  at: V2; base?: number; yaw: number; length: number; width: number; eaves: number; ridge: number
  /** the raised middle tier: walls at ±half from y = base to top, the upper gable reaching ±ridgeHalf */
  clerestory?: { half: number; base: number; top: number; ridgeHalf: number }
}
/** the sunflower skylight: a rim wall of radius r whose top is at at[1], radial ribs over glass, a round centre */
export interface Disc extends Base<'disc'> { at: V3; r: number; ribs: number; hub: number }
/** a planted slope: the outline, the plane through three points, and round holes */
export interface Slope extends Base<'slope'> { outline: V2[]; plane: [V3, V3, V3]; holes: { at: V2; r: number }[] }
/** a straight wall standing on the ground; rail = the spacing of its vertical rails, for a style to cut */
export interface Wall extends Base<'wall'> { from: V2; to: V2; height: number; thick: number; rail: number }
/** a roof sheet on four corners (flat or a saddle), optionally on posts to the ground */
export interface Canopy extends Base<'canopy'> { corners: [V3, V3, V3, V3]; thick: number; posts: boolean }
/** a lettered board: centre, facing (yaw 0 faces +z, south), size */
export interface Sign extends Base<'sign'> { text: string; at: V3; yaw: number; size: [number, number] }
/** banners hanging from a line */
export interface Flags extends Base<'flags'> { from: V3; to: V3; count: number; size: [number, number] }
/** a boulder */
export interface Rock extends Base<'rock'> { at: V3; r: number; seed: number }

export type Part = Vessel | Pipe | Truss | Beam | Deck | Stair | Box | Hall | Disc | Slope | Wall | Canopy | Sign | Flags | Rock
export type Kind = Part['kind']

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
/** the frame's four legs, in the hall frame */
const LEG_X = 8.5
const LEG_Z = 7

/** a platform: the frame's rectangle (x west…east, z ±zHalf) plus a stair landing on its south side (x a…b, z to 11.5) */
function platform(east: number, a: number, b: number, zHalf = 8.5, west = -10.5): V2[] {
  const pts: [number, number][] = [[west, -zHalf], [east, -zHalf], [east, zHalf], [b, zHalf], [b, 11.5], [a, 11.5], [a, zHalf], [west, zHalf]]
  const out: [number, number][] = []
  for (const p of pts) {
    const q = out[out.length - 1]
    if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p)
  }
  return out.map(([x, z]) => Hxz(x, z))
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// ── P1 · the furnace tower ────────────────────────────────────────────────────────────────────────────────────────

function furnace(): Part[] {
  const g = 'P1' as const
  const parts: Part[] = [
    // hearth → bosh → mantle → shaft → throat
    { kind: 'vessel', id: 'shell', group: g, role: 'steel', at: H(0, 0, 0), sides: 20,
      profile: [[7, 0], [7, 10], [7.6, 15], [7.6, 21], [6.6, 25], [6.0, 28], [4.8, 46], [4.4, 50], [3.2, 53], [1.9, 56], [0, 57]],
      bands: [5, 10, 15, 25, 28, 36, 44] },
    { kind: 'pipe', id: 'bustle', group: g, role: 'steel', r: 0.8, closed: true,
      points: Array.from({ length: 16 }, (_, k) => H(9.5 * Math.cos((k / 16) * Math.PI * 2), 19.5, 9.5 * Math.sin((k / 16) * Math.PI * 2))) },
  ]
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
    { west: -12, east: 10.5, z: 9 }, { west: -9.5, east: 9.5, z: 7.8 }, { west: -10.5, east: 10.5, z: 8.5 },
    { west: -9.5, east: 9.5, z: 7.8 }, { west: -10.5, east: 9.5, z: 8.5 }, { west: -9.5, east: 5.5, z: 7.8 },
  ]
  LEVELS.forEach((y, i) => {
    const { west, east, z } = plat[i]!
    const [a, b] = i % 2 === 0 ? [0.5, 3] : [Math.min(8, east - 1), 10.5]
    parts.push({ kind: 'deck', id: `level-${y}`, group: g, role: 'rust', y, thick: 0.4, rails: true, railRole: 'accent', outline: platform(east, a, b, z, west) })
  })
  parts.push({ kind: 'deck', id: 'top-deck', group: g, role: 'rust', y: TOP, thick: 0.5, rails: true, railRole: 'accent', outline: platform(10.5, 0.5, 3, 8) })
  // the zig-zag stairs up the south face, one flight between each pair of levels
  const levels = [...LEVELS, TOP]
  for (let i = 0; i < levels.length - 1; i++) {
    const [x0, x1] = i % 2 === 0 ? [1.5, 9.5] : [9.5, 1.5]
    parts.push({ kind: 'stair', id: `frame-stair-${i + 1}`, group: g, role: 'rust', from: H(x0, levels[i]!, 10), to: H(x1, levels[i + 1]!, 10), width: 1.3 })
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
const SKIP_TOP = H(-2.2, TOP - 2, 8.3)
const SKIP_FOOT: V3 = [-8.3, 1.6, 50]

function skipBridge(): Part[] {
  const g = 'P2' as const
  const ax: V3 = [SKIP_TOP[0] - SKIP_FOOT[0], SKIP_TOP[1] - SKIP_FOOT[1], SKIP_TOP[2] - SKIP_FOOT[2]]
  const len = Math.hypot(ax[0], ax[2])
  const east: V3 = [-ax[2] / len, 0, ax[0] / len] // horizontal, across the bridge, toward the east
  return [
    { kind: 'truss', id: 'skip-bridge', group: g, role: 'rust', from: SKIP_FOOT, to: SKIP_TOP, width: 5, depth: 3.5 },
    { kind: 'box', id: 'skip-pit', group: g, role: 'concrete', at: [SKIP_FOOT[0] - 0.4, 0, SKIP_FOOT[2] + 0.6], size: [6.4, 1.6, 5.6] },
    // the stair down its west side; the glazed diagonal elevator, a glass band inside the lattice
    { kind: 'stair', id: 'skip-stair', group: g, role: 'rust', from: add(add(SKIP_FOOT, east, -3.3), [0, 0.2, 1.2]), to: add(SKIP_TOP, east, -3.3), width: 1.4 },
    { kind: 'beam', id: 'skip-elevator', group: g, role: 'glass', from: lerp3(SKIP_FOOT, SKIP_TOP, 0.02), to: lerp3(SKIP_FOOT, SKIP_TOP, 0.97), width: 2.6, depth: 1.5 },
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
    parts.push({ kind: 'truss', id: `silo-legs-${k + 1}`, group: g, role: 'rust', from: R(a, 5, SILO_B), to: R(a, 9.6, SILO_B), width: r * 1.7, depth: r * 1.7, yaw: ROW_YAW })
    parts.push({ kind: 'vessel', id: `silo-${k + 1}`, group: g, role: 'steel', at: R(a, SILO_FOOT, SILO_B), sides: 14,
      profile: [[0.45, 0], [r, r * 1.35], [r, top - 2.4], [r * 0.34, top - 0.3], [r * 0.34, top]], bands: [SILO_FOOT + r * 1.35 + 4] })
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
  parts.push({ kind: 'pipe', id: 'clean-gas-main', group: g, role: 'steel', r: 0.7, points: [R(SILOS[2]!.a, hy, SILO_B), R(2 * STOVE_GAP, hy, -4.6)] })
  return parts
}

// ── P4 · the three hot-blast stoves and the terrace ───────────────────────────────────────────────────────────────

const STOVE_R = 4.3
const WALK_Y = LEVELS[2]
/** the stair tower's centre, along the row past stove 3 */
const TOWER_A = 2 * STOVE_GAP + 9.4
const TOWER_W = 5.5

function stoves(): Part[] {
  const g = 'P4' as const
  const parts: Part[] = []
  for (let k = 0; k < 3; k++) {
    parts.push({ kind: 'vessel', id: `stove-${k + 1}`, group: g, role: 'steel', at: R(k * STOVE_GAP, 0, 0), sides: 18,
      profile: [[4.6, 0], [4.6, 2.5], [STOVE_R, 2.5], [STOVE_R, 33], [3.8, 35.2], [2.8, 36.6], [1.2, 37.3], [0, 37.4]], bands: [8, 16, 24, 31] })
  }
  // the railed walkway over the three domes, from stove 1's west edge to the stair tower
  parts.push({ kind: 'deck', id: 'stove-walkway', group: g, role: 'steel', y: WALK_Y, thick: 0.4, rails: true, railRole: 'accent',
    outline: rectR(-STOVE_R, -3, TOWER_A - TOWER_W / 2, 3) })
  // the catwalk bridge from the furnace platform to the walkway
  const from = H(10.5, WALK_Y - 1.4, 5)
  const to = R(-STOVE_R, WALK_Y - 1.4, 0)
  parts.push({ kind: 'truss', id: 'catwalk-bridge', group: g, role: 'rust', from, to, width: 2.4, depth: 2 })
  const ax = to[0] - from[0]
  const az = to[2] - from[2]
  const al = Math.hypot(ax, az)
  const [px, pz] = [(-az / al) * 1.3, (ax / al) * 1.3]
  parts.push({ kind: 'deck', id: 'catwalk-deck', group: g, role: 'steel', y: WALK_Y, thick: 0.3, rails: [true, false, true, false], railRole: 'accent',
    outline: [[from[0] + px, from[2] + pz], [to[0] + px, to[2] + pz], [to[0] - px, to[2] - pz], [from[0] - px, from[2] - pz]] })
  // the hot-blast main: from the bustle ring to stove 1, then along the row's north side
  const ring = H(9.5 * Math.cos(0.26), 19.5, 9.5 * Math.sin(0.26))
  const s1 = R(0, 19.5, 0)
  const rx = ring[0] - s1[0]
  const rz = ring[2] - s1[2]
  const rl = Math.hypot(rx, rz)
  parts.push({ kind: 'pipe', id: 'hot-blast-branch', group: g, role: 'steel', r: 1, points: [ring, [s1[0] + (rx / rl) * STOVE_R, 19.5, s1[2] + (rz / rl) * STOVE_R]] })
  parts.push({ kind: 'pipe', id: 'hot-blast-main', group: g, role: 'steel', r: 1, points: [R(0, 21.5, -(STOVE_R + 0.4)), R(2 * STOVE_GAP, 21.5, -(STOVE_R + 0.4))] })
  // El Lingote: the terrace's steel deck on its trusses, the glazed room, the flat canopy
  const ta = -2.7
  const tb = 24.3
  parts.push({ kind: 'truss', id: 'terrace-truss-south', group: g, role: 'steel', from: R(ta, 2.55, 18.9), to: R(tb, 2.55, 18.9), width: 0.6, depth: 4.2 })
  parts.push({ kind: 'truss', id: 'terrace-truss-north', group: g, role: 'steel', from: R(ta, 2.55, 7.9), to: R(tb, 2.55, 7.9), width: 0.6, depth: 4.2 })
  parts.push({ kind: 'deck', id: 'terrace-deck', group: g, role: 'steel', y: 5, thick: 0.5, rails: [false, false, true, false], railRole: 'accent', outline: rectR(ta, 7.6, tb, 19.2) })
  parts.push({ kind: 'box', id: 'terrace-room', group: g, role: 'glass', at: R((ta + tb) / 2, 5, 13.2), size: [tb - ta - 1, 5.5, 10.4], yaw: ROW_YAW })
  parts.push({ kind: 'canopy', id: 'terrace-canopy', group: g, role: 'white', thick: 0.45, posts: false,
    corners: [R(ta - 0.6, 10.95, 7.4), R(tb + 0.6, 10.95, 7.4), R(tb + 0.6, 10.95, 19.6), R(ta - 0.6, 10.95, 19.6)] })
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
  // the rust stair tower at the east end of the stoves, its hut on top, its two arms
  const tower = R(TOWER_A, 0, 0)
  parts.push({ kind: 'truss', id: 'stair-tower', group: g, role: 'rust', from: tower, to: add(tower, [0, 45, 0]), width: TOWER_W, depth: TOWER_W, yaw: ROW_YAW })
  parts.push({ kind: 'deck', id: 'stair-tower-top', group: g, role: 'rust', y: 45.3, thick: 0.3, rails: true, railRole: 'accent', outline: rectR(TOWER_A - 3.4, -3.4, TOWER_A + 3.4, 3.4) })
  parts.push({ kind: 'hall', id: 'stair-tower-hut', group: g, role: 'rust', at: Rxz(TOWER_A, 0), base: 45.3, yaw: ROW_YAW + Math.PI / 2, length: 5, width: 4.4, eaves: 3, ridge: 4.6 })
  for (const [yy, n] of [[30, 1], [38.5, 2]] as const) {
    const root = R(TOWER_A + TOWER_W / 2, yy, 0)
    const tip = R(TOWER_A + TOWER_W / 2 + 7, yy, 0)
    parts.push({ kind: 'truss', id: `stair-tower-arm-${n}`, group: g, role: 'rust', from: root, to: tip, width: 1.1, depth: 1.6 })
    parts.push({ kind: 'beam', id: `stair-tower-arm-${n}-strut`, group: g, role: 'rust', from: add(tip, [0, -0.8, 0]), to: R(TOWER_A + TOWER_W / 2, yy - 5, 0), width: 0.3, depth: 0.3 })
  }
  // flights inside the tower
  for (let i = 0; i < 6; i++) {
    const y0 = i * 7.5
    const [a0, a1] = i % 2 === 0 ? [-1.8, 1.8] : [1.8, -1.8]
    parts.push({ kind: 'stair', id: `stair-tower-flight-${i + 1}`, group: g, role: 'rust', from: R(TOWER_A + a0, y0, i % 2 ? 1.2 : -1.2), to: R(TOWER_A + a1, y0 + 7.5, i % 2 ? 1.2 : -1.2), width: 1.1 })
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
    { kind: 'sign', id: 'sign', group: g, role: 'accent', text: 'horno³', at: [-43, 4.6, 37.18], yaw: 0, size: [9, 2.6] },
    { kind: 'flags', id: 'flags', group: g, role: 'accent', from: [-33, 7.4, 37.25], to: [-21, 7.4, 37.25], count: 7, size: [1.1, 4.2] },
  ]
}

// ── P7 · the round garden roof and the green roof ─────────────────────────────────────────────────────────────────

const DISC: V2 = [-47, -1]
const DRUM: V2 = [-31.5, 12]

function garden(): Part[] {
  const g = 'P7' as const
  const wallN = Hxz(-HALL_HALF, HALL_N)
  const wallS = Hxz(-HALL_HALF, HALL_S)
  const out: V2 = [-C * 40, S * 40] // 40 m out from the hall's west wall, square to it
  return [
    { kind: 'disc', id: 'disc', group: g, role: 'white', at: [DISC[0], 4, DISC[1]], r: 15, ribs: 24, hub: 6 },
    { kind: 'vessel', id: 'drum', group: g, role: 'grey', at: [DRUM[0], 0, DRUM[1]], sides: 16, profile: [[4, 0], [4, 10], [0, 10]] },
    { kind: 'slope', id: 'green-roof', group: g, role: 'green',
      outline: [wallN, wallS, [-26.2, 8], [-26, 17.5], [-66, 17.5], [-72, -8], [-66, -36], [-56, -52]],
      plane: [[wallN[0], 6.5, wallN[1]], [wallS[0], 6.5, wallS[1]], [wallS[0] + out[0], 0.5, wallS[1] + out[1]]],
      holes: [{ at: DISC, r: 15.6 }, { at: DRUM, r: 4.3 }] },
  ]
}

// ── P8 · the ground around it ─────────────────────────────────────────────────────────────────────────────────────

function ground(): Part[] {
  const g = 'P8' as const
  const parts: Part[] = [
    { kind: 'deck', id: 'plaza', group: g, role: 'concrete', y: 0.12, thick: 0.12, rails: false,
      outline: [[-64, 38], [-19, 38], Rxz(-30, 20.3), Rxz(38.5, 20.3), [49, 60], [-64, 60]] },
    { kind: 'deck', id: 'east-plaza', group: g, role: 'concrete', y: 0.12, thick: 0.12, rails: false, outline: [[47, -48], [63, -48], [63, 29], [47, 29]] },
    { kind: 'wall', id: 'muro', group: g, role: 'rust', from: Rxz(-14.3, 20.6), to: Rxz(27, 20.6), height: 3.2, thick: 0.5, rail: 0.18 },
    { kind: 'canopy', id: 'sail', group: g, role: 'white', thick: 0.06, posts: true, corners: [[-1, 6.5, 36.5], [13, 4, 35.5], [14, 7, 47], [0, 4, 48]] },
  ]
  const rocks: [number, number, number][] = [[-16, 41, 1.6], [-12.5, 43.5, 1.2], [-18.5, 45, 1.9], [-25, 42, 1.4], [4, 51.5, 1.5], [8, 53.5, 1.8], [-29, 46, 1.1]]
  rocks.forEach(([x, z, r], k) => parts.push({ kind: 'rock', id: `rock-${k + 1}`, group: g, role: 'concrete', at: [x, 0, z], r, seed: k + 1 }))
  return parts
}

// ── P9 · the standalone rust truss ────────────────────────────────────────────────────────────────────────────────

function standalone(): Part[] {
  const g = 'P9' as const
  const lo: V3 = [55, 2.4, -30]
  const hi: V3 = [52, 21, 6]
  const parts: Part[] = [
    { kind: 'truss', id: 'lone-truss', group: g, role: 'rust', from: lo, to: hi, width: 4, depth: 3 },
    { kind: 'box', id: 'lone-foot', group: g, role: 'concrete', at: [lo[0], 0, lo[2] - 0.5], size: [5, 1.4, 4] },
  ]
  for (const [t, n] of [[0.45, 1], [0.9, 2]] as const) {
    const p = lerp3(lo, hi, t)
    parts.push({ kind: 'truss', id: `lone-legs-${n}`, group: g, role: 'rust', from: [p[0], 0, p[2]], to: [p[0], p[1] - 1.4, p[2]], width: 4.5, depth: 1.6 })
  }
  return parts
}

/** the whole complex */
export const PARTS: Part[] = [...furnace(), ...skipBridge(), ...gasCleaning(), ...stoves(), ...stacks(), ...hall(), ...garden(), ...ground(), ...standalone()]

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the parts the silhouette can't do without */
const REQUIRED = [
  'shell', 'bustle', 'top-deck', 'cup-1', 'cup-2', 'cup-3', 'cup-4', 'hoist-house', 'uptake-w', 'uptake-e', 'uptake-yoke', 'downcomer',
  'skip-bridge', 'skip-elevator', 'dust-catcher', 'gas-plinth', 'silo-1', 'silo-2', 'stove-1', 'stove-2', 'stove-3', 'stove-walkway',
  'catwalk-bridge', 'terrace-canopy', 'stack-tall', 'stack-y', 'stair-tower', 'stair-tower-hut', 'hall', 'office', 'office-solar',
  'entrance', 'sign', 'flags', 'disc', 'green-roof', 'plaza', 'sail', 'muro', 'rock-1',
]

type Box3 = { min: V3; max: V3 }

/** the part's axis-aligned bounds */
export function boundsOf(p: Part): Box3 {
  const pts: V3[] = []
  const pad = (c: V3, r: number, h = r) => pts.push([c[0] - r, c[1] - h, c[2] - r], [c[0] + r, c[1] + h, c[2] + r])
  switch (p.kind) {
    case 'vessel': {
      const rm = Math.max(...p.profile.map(([r]) => r))
      const ys = p.profile.map(([, y]) => y)
      pts.push([p.at[0] - rm, p.at[1] + Math.min(...ys), p.at[2] - rm], [p.at[0] + rm, p.at[1] + Math.max(...ys), p.at[2] + rm])
      break
    }
    case 'pipe':
      for (const q of p.points) pad(q, p.r)
      break
    case 'truss':
    case 'beam': {
      // the section's corners reach out across the axis: fully sideways, and up/down only as far as the axis leans
      const ax: V3 = [p.to[0] - p.from[0], p.to[1] - p.from[1], p.to[2] - p.from[2]]
      const ay = Math.abs(ax[1]) / Math.hypot(...ax)
      const hd = Math.hypot(p.width, p.depth) / 2
      for (const q of [p.from, p.to]) pad(q, hd, hd * Math.sqrt(Math.max(0, 1 - ay * ay)))
      break
    }
    case 'stair':
      for (const q of [p.from, p.to]) pts.push([q[0] - p.width / 2 - 0.2, q[1], q[2] - p.width / 2 - 0.2], [q[0] + p.width / 2 + 0.2, q[1] + 1.2, q[2] + p.width / 2 + 0.2])
      break
    case 'deck':
      for (const [x, z] of p.outline) pts.push([x, p.y - p.thick, z], [x, p.y + (p.rails === false ? 0 : 1.1), z])
      break
    case 'box': {
      const c = Math.cos(p.yaw ?? 0)
      const s = Math.sin(p.yaw ?? 0)
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
        const x = sx * p.size[0]
        const z = sz * p.size[2]
        pts.push([p.at[0] + x * c + z * s, p.at[1], p.at[2] - x * s + z * c], [p.at[0] + x * c + z * s, p.at[1] + p.size[1], p.at[2] - x * s + z * c])
      }
      break
    }
    case 'hall': {
      const c = Math.cos(p.yaw)
      const s = Math.sin(p.yaw)
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
        const x = sx * p.width
        const z = sz * p.length
        pts.push([p.at[0] + x * c + z * s, p.base ?? 0, p.at[1] - x * s + z * c], [p.at[0] + x * c + z * s, (p.base ?? 0) + p.ridge, p.at[1] - x * s + z * c])
      }
      break
    }
    case 'disc':
      pts.push([p.at[0] - p.r - 0.8, 0, p.at[2] - p.r - 0.8], [p.at[0] + p.r + 0.8, p.at[1] + 0.6, p.at[2] + p.r + 0.8])
      break
    case 'slope':
      for (const [x, z] of p.outline) pts.push([x, 0, z], [x, planeY(p.plane, x, z), z])
      break
    case 'wall':
      pts.push([p.from[0] - p.thick, 0, p.from[1] - p.thick], [p.to[0] + p.thick, p.height, p.to[1] + p.thick], [p.to[0] - p.thick, 0, p.to[1] - p.thick], [p.from[0] + p.thick, p.height, p.from[1] + p.thick])
      break
    case 'canopy':
      for (const q of p.corners) pts.push(q, add(q, [0, -p.thick, 0]))
      if (p.posts) for (const q of p.corners) pts.push([q[0], 0, q[2]])
      break
    case 'sign':
      pad(p.at, p.size[0] / 2, p.size[1] / 2)
      break
    case 'flags':
      for (const q of [p.from, p.to]) pts.push(q, add(q, [0, -p.size[1], 0]))
      break
    case 'rock':
      // set into the ground a little
      pts.push([p.at[0] - p.r, p.at[1], p.at[2] - p.r], [p.at[0] + p.r, p.at[1] + p.r * 1.2, p.at[2] + p.r])
      break
  }
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of pts) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i]!, q[i]!)
    max[i] = Math.max(max[i]!, q[i]!)
  }
  return { min, max }
}

/** the height of a slope's plane at (x, z) */
export function planeY([a, b, c]: [V3, V3, V3], x: number, z: number) {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  return a[1] - (n[0] * (x - a[0]) + n[2] * (z - a[2])) / n[1]
}

const boxGap = (a: Box3, b: Box3) => {
  let s = 0
  for (let i = 0; i < 3; i++) {
    const d = Math.max(0, a.min[i]! - b.max[i]!, b.min[i]! - a.max[i]!)
    s += d * d
  }
  return Math.sqrt(s)
}
const pointBoxGap = (q: V3, b: Box3) => boxGap({ min: q, max: q }, b)

function segDist(q: V3, a: V3, b: V3) {
  const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2
  const t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1] + (q[2] - a[2]) * ab[2]) / l2)) : 0
  return Math.hypot(q[0] - a[0] - ab[0] * t, q[1] - a[1] - ab[1] * t, q[2] - a[2] - ab[2] * t)
}

/** how far a point is from a part's surface (0 inside it); round and linear kinds exactly, the rest by their bounds */
export function distanceTo(p: Part, q: V3): number {
  switch (p.kind) {
    case 'vessel': {
      const y = q[1] - p.at[1]
      const d = Math.hypot(q[0] - p.at[0], q[2] - p.at[2])
      const pr = p.profile
      const y0 = pr[0]![1]
      const y1 = pr[pr.length - 1]![1]
      if (y < y0) return Math.hypot(y0 - y, Math.max(0, d - pr[0]![0]))
      if (y > y1) return Math.hypot(y - y1, Math.max(0, d - pr[pr.length - 1]![0]))
      let r = pr[0]![0]
      for (let i = 1; i < pr.length; i++) {
        const [r0, ya] = pr[i - 1]!
        const [r1, yb] = pr[i]!
        if (y >= ya && y <= yb) {
          r = yb > ya ? r0 + ((r1 - r0) * (y - ya)) / (yb - ya) : Math.max(r0, r1)
          break
        }
      }
      return Math.max(0, d - r)
    }
    case 'pipe': {
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      let m = Infinity
      for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(q, pts[i - 1]!, pts[i]!))
      return Math.max(0, m - p.r)
    }
    case 'truss':
    case 'beam':
      return Math.max(0, segDist(q, p.from, p.to) - Math.max(p.width, p.depth) / 2)
    default:
      return pointBoxGap(q, boundsOf(p))
  }
}

/** the blueprint's problems: missing groups or parts, duplicate ids, parts outside the site, pipe ends in the air, floating parts */
export function checkBlueprint(parts: Part[]): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  for (const p of parts) {
    if (ids.has(p.id)) out.push(`duplicate id ${p.id}`)
    ids.add(p.id)
  }
  for (const g of ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'] as const) if (!parts.some((p) => p.group === g)) out.push(`group ${g} (${GROUPS[g]}) is missing`)
  for (const id of REQUIRED) if (!ids.has(id)) out.push(`part ${id} is missing`)
  const bounds = parts.map(boundsOf)
  parts.forEach((p, i) => {
    const b = bounds[i]!
    if (Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]), Math.abs(b.min[2]), Math.abs(b.max[2])) > 80) out.push(`${p.id} leaves the ±80 m site`)
    if (b.min[1] < -0.05) out.push(`${p.id} goes below the ground (${b.min[1].toFixed(2)})`)
    // pipe ends must land on something
    if (p.kind === 'pipe' && !p.closed) {
      for (const [end, q] of [['start', p.points[0]!], ['end', p.points[p.points.length - 1]!]] as const) {
        let best = Infinity
        let who = ''
        parts.forEach((o, j) => {
          if (j === i) return
          const d = distanceTo(o, q)
          if (d < best) [best, who] = [d, o.id]
        })
        if (best > 0.5) out.push(`${p.id}: its ${end} is ${best.toFixed(2)} m from anything (nearest ${who})`)
      }
    }
    // everything above the ground must touch something
    if (b.min[1] > 0.15) {
      const touches = parts.some((o, j) => j !== i && boxGap(b, bounds[j]!) <= 0.5)
      if (!touches) out.push(`${p.id} floats (${b.min[1].toFixed(1)} m up, touching nothing)`)
    }
  })
  return out
}
