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
// CONNECTION: every part is joined to the ground through parts it touches, and checkBlueprint (at the end) proves it:
// pipes end in vessels, decks or pipes, stairs land on decks, members end on something, decks rest on something.
// Conventions a style relies on: a vessel's `bands` are heights from its `at`, like its profile; a sign's `at` is the
// centre of its back, flush on the wall, the board standing out along its facing; the banners' rod runs 0.12 m
// proud of the wall, so a style's brackets reach back to it.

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

/** a round (or polygonal) body of revolution: shell, stoves, dust catcher, silos, stacks, cups; profile = [radius, y] from `at`, bands = heights from `at` */
export interface Vessel extends Base<'vessel'> { at: V3; profile: [number, number][]; sides?: number; yaw?: number; bands?: number[] }
/** a round pipe along a polyline (joints at the corners); `closed` makes a ring */
export interface Pipe extends Base<'pipe'> { points: V3[]; r: number; closed?: boolean }
/** a doorway through one face of a lattice, its bracing left out between the legs: the face ('+w'/'-w' across, '+d'/'-d'
 *  the other way, as memberAxes gives w and n), from `y0` along the member from its `from` end, `height` tall */
export interface TrussDoor { face: '+w' | '-w' | '+d' | '-d'; y0: number; height: number }
/** an open box lattice from → to (axis), width across (horizontal), depth the other way; `yaw` turns a vertical one.
 *  A vertical one with flights inside is a stair tower: walkable inside, solid only at its legs, its bracing a wall
 *  but where `doors` open it */
export interface Truss extends Base<'truss'> { from: V3; to: V3; width: number; depth: number; yaw?: number; doors?: TrussDoor[] }
/** a solid member from → to: a strut, a leg, the elevator's glass shaft */
export interface Beam extends Base<'beam'> { from: V3; to: V3; width: number; depth: number; yaw?: number }
/** a flat slab whose top is at y: platforms, walkways, the plaza; rails per edge (edge i = outline[i] → outline[i+1]).
 *  A railing is posts (one at every corner and end, more between), a top rail and a mid-rail; `sharedPosts` (set by
 *  joinRails) are the outline's corners whose post another railing draws (a walkway's end on a deck's opening) */
export interface Deck extends Base<'deck'> { y: number; outline: V2[]; thick: number; rails: boolean | boolean[]; railRole?: Role; sharedPosts?: number[] }
/** a flight's handrail up one side (joinRails): the floor points under its two ends (it stands RAIL_TOP over them), at
 *  the edges where the flight leaves its decks (on the ground, its own ends); the floor point of the post it stands at
 *  each end, or null where a deck's opening post (or the next flight's) carries it; and a short level return to a
 *  deck's post standing a little off its line along the edge */
export interface Handrail { foot: V3; head: V3; posts: [V3 | null, V3 | null]; returns: [V3 | null, V3 | null] }
/** one straight flight, from the lower end to the upper end; `rails` (default true): a handrail up each side, posts with
 *  a top rail and a mid-rail, from post to post: the decks' railings open where it arrives (exactly its width) and
 *  its handrails end in their opening's posts (`handrails`, set by joinRails) */
export interface Stair extends Base<'stair'> { from: V3; to: V3; width: number; rails?: boolean; handrails?: [Handrail, Handrail] }
/** a block standing on at (the centre of its base) */
export interface Box extends Base<'box'> { at: V3; size: V3; yaw?: number }
/** a doorway in a hall's wall: its side in the hall's frame ('+x'/'-x' the long walls, '+z'/'-z' the gable ends),
 *  `width` wide and `height` tall from the hall's floor, its middle `offset` along the wall from the wall's middle
 *  (along the hall's x on a gable end, its z on a long wall) */
export interface HallDoor { side: '+x' | '-x' | '+z' | '-z'; width: number; height: number; offset?: number }
/** a gabled shed on a rectangle (length along its yaw's z): walls to eaves, roof to ridge, optionally a clerestory tier */
export interface Hall extends Base<'hall'> {
  at: V2; base?: number; yaw: number; length: number; width: number; eaves: number; ridge: number
  /** the raised middle tier: walls at ±half from y = base to top, the upper gable reaching ±ridgeHalf */
  clerestory?: { half: number; base: number; top: number; ridgeHalf: number }
  /** doorways (a hall with doors is a room you walk into) */
  doors?: HallDoor[]
}
/** the sunflower skylight: a rim wall of radius r whose top is at at[1], radial ribs over glass, a round centre */
export interface Disc extends Base<'disc'> { at: V3; r: number; ribs: number; hub: number }
/** a planted slope: the outline, the plane through three points, and round holes */
export interface Slope extends Base<'slope'> { outline: V2[]; plane: [V3, V3, V3]; holes: { at: V2; r: number }[] }
/** a straight wall standing on the ground; rail = the spacing of its vertical rails, for a style to cut */
export interface Wall extends Base<'wall'> { from: V2; to: V2; height: number; thick: number; rail: number }
/** a roof sheet on four corners (flat or a saddle), optionally on posts to the ground */
export interface Canopy extends Base<'canopy'> { corners: [V3, V3, V3, V3]; thick: number; posts: boolean }
/** a lettered board: `at` the centre of its back, flush on the wall; it faces yaw (0 faces +z, south); size [w, h] */
export interface Sign extends Base<'sign'> { text: string; at: V3; yaw: number; size: [number, number] }
/** banners hanging from a rod along a wall, 0.12 m proud of it */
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

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm3 = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/** a member's frame from → to, as the massing builds it: along, across (level, or turned by yaw when vertical), the other way */
export function memberAxes(from: V3, to: V3, yaw = 0) {
  const d = sub3(to, from)
  const len = Math.hypot(d[0], d[1], d[2])
  const a: V3 = [d[0] / len, d[1] / len, d[2] / len]
  const w: V3 = Math.abs(a[1]) > 0.985 ? [Math.cos(yaw), 0, -Math.sin(yaw)] : norm3(cross3(a, [0, 1, 0]))
  const n = norm3(cross3(w, a))
  return { a, w, n, len }
}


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
    { west: -12, east: 10.5, z: 9 }, { west: -9.5, east: 9.5, z: 7.8 }, { west: -10.5, east: 10.5, z: 8.5 },
    { west: -9.5, east: 9.5, z: 7.8 }, { west: -10.5, east: 9.5, z: 8.5 }, { west: -9.5, east: 4.5, z: 7.8 },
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
  parts.push({ kind: 'truss', id: 'catwalk-bridge', group: g, role: 'rust', from, to, width: 2.4, depth: 2 })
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
  parts.push({ kind: 'truss', id: 'terrace-truss-south', group: g, role: 'steel', from: R(ta, 2.25, 18.9), to: R(tb, 2.25, 18.9), width: 0.6, depth: 4.5 })
  parts.push({ kind: 'truss', id: 'terrace-truss-north', group: g, role: 'steel', from: R(ta, 2.25, 9.2), to: R(tb, 2.25, 9.2), width: 0.6, depth: 4.5 })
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
    parts.push({ kind: 'truss', id: 'stair-tower-arm-1', group: g, role: 'rust', from: R(TOWER_A + TOWER_W / 2, y, 0), to: R(HEAD.a - 2, y, 0), width: ARM_W, depth: ARM_DEPTH })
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
    parts.push({ kind: 'stair', id: `stair-tower-flight-${i + 1}`, group: g, role: 'rust', from: R(TOWER_A + a0, y0, b), to: R(TOWER_A + a1, i === 5 ? 45.3 : y0 + 7.5, b), width: 1.1 })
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
  const wallN = Hxz(-HALL_HALF, HALL_N)
  const wallS = Hxz(-HALL_HALF, HALL_S)
  const out: V2 = [-C * 40, S * 40] // 40 m out from the hall's west wall, square to it
  return [
    { kind: 'disc', id: 'disc', group: g, role: 'white', at: [DISC[0], 4, DISC[1]], r: 15, ribs: 24, hub: 6 },
    { kind: 'vessel', id: 'drum', group: g, role: 'grey', at: [DRUM[0], 0, DRUM[1]], sides: 16, profile: [[4, 0], [4, 10], [0, 10]] },
    { kind: 'slope', id: 'green-roof', group: g, role: 'green',
      outline: [wallN, wallS, [-26.2, 8], [-26, 19], [-66, 19], [-72, -8], [-66, -36], [-56, -52]],
      plane: [[wallN[0], 6.5, wallN[1]], [wallS[0], 6.5, wallS[1]], [wallS[0] + out[0], 0.8, wallS[1] + out[1]]],
      holes: [{ at: DISC, r: 15.6 }, { at: DRUM, r: 4 }] },
  ]
}

// ── P8 · the ground around it ─────────────────────────────────────────────────────────────────────────────────────

function ground(): Part[] {
  const g = 'P8' as const
  const parts: Part[] = [
    { kind: 'deck', id: 'plaza', group: g, role: 'concrete', y: 0.12, thick: 0.12, rails: false,
      outline: [[-64, 37], [-19, 37], Rxz(-30, 20.3), Rxz(38.5, 20.3), [49, 60], [-64, 60]] },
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

// ── walkways and the openings in the railings ─────────────────────────────────────────────────────────────────────

/** a walkway: a railed deck open at both ends (the stove bridges, the catwalk, the arm's gallery) */
const WALKWAY = /catwalk|bridge|walk/

/** where segment a → b crosses segment p → q: s along a → b, u along p → q, and the sine of the angle between them */
function cross2(a: V2, b: V2, p: V2, q: V2) {
  const r: V2 = [b[0] - a[0], b[1] - a[1]]
  const e: V2 = [q[0] - p[0], q[1] - p[1]]
  const den = r[0] * e[1] - r[1] * e[0]
  if (Math.abs(den) < 1e-9) return undefined
  const s = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / den
  const u = ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / den
  if (s < 0 || s > 1 || u < 0 || u > 1) return undefined
  return { s, u, sin: Math.abs(den) / (Math.hypot(...r) * Math.hypot(...e)) }
}

/**
 * A walkway meets the decks at its level flush: each open end is trimmed back along its sides to the edge of the deck
 * it runs onto, so no two slabs overlap (their coplanar tops flickered, and the walkway's rails ran on over the deck,
 * past and through its railing, into the stair tower's lattice) and its side rails stop where that deck's railing
 * takes over (openRails opens the deck's railing exactly as wide as the walkway, so the two meet at the corners).
 */
function joinWalkways(parts: Part[]): Part[] {
  const inPoly = (poly: V2[], x: number, z: number) => polyDist(poly, x, z) < 0
  return parts.map((w) => {
    if (w.kind !== 'deck' || !WALKWAY.test(w.id) || !Array.isArray(w.rails) || w.outline.length !== 4) return w
    const n = 4
    const out = w.outline.map((q) => [q[0], q[1]] as V2)
    for (let e = 0; e < n; e++) {
      if (w.rails[e]) continue
      const i = e
      const j = (e + 1) % n
      const mid: V2 = [(w.outline[i]![0] + w.outline[j]![0]) / 2, (w.outline[i]![1] + w.outline[j]![1]) / 2]
      const on = parts.find((d): d is Deck => d !== w && d.kind === 'deck' && Math.abs(d.y - w.y) < 0.05 && inPoly(d.outline, mid[0], mid[1]))
      if (!on) continue
      // each end corner slides along its side to where the side enters that deck (back, or on a little if it stops
      // short of it)
      for (const [k, from] of [[i, (i + n - 1) % n], [j, (j + 1) % n]] as const) {
        const a = w.outline[from]!
        const b0 = w.outline[k]!
        if (inPoly(on.outline, a[0], a[1])) continue
        // (marched in 2 cm steps, then halved down to the edge: a corner may sit right on it)
        const len = Math.hypot(b0[0] - a[0], b0[1] - a[1])
        const at = (t: number): V2 => [a[0] + (b0[0] - a[0]) * t, a[1] + (b0[1] - a[1]) * t]
        const touches = (t: number) => polyDist(on.outline, ...at(t)) <= 1e-4
        const step = 0.02 / len
        const end = 1 + 0.5 / len
        let t = step
        while (t <= end && !touches(t)) t += step
        if (t > end) continue
        let lo = t - step
        for (let it = 0; it < 24; it++) {
          const m = (lo + t) / 2
          if (touches(m)) t = m
          else lo = m
        }
        out[k] = at(t)
      }
    }
    return { ...w, outline: out }
  })
}

/** where the (endless) line a → b crosses the line through p → q: the fraction along p → q (NaN when parallel) */
function lineAt(p: V2, q: V2, a: V2, b: V2) {
  const r: V2 = [b[0] - a[0], b[1] - a[1]]
  const e: V2 = [q[0] - p[0], q[1] - p[1]]
  const den = r[0] * e[1] - r[1] * e[0]
  if (Math.abs(den) < 1e-9) return NaN
  return ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / den
}

/** a flight's plan: its direction, the square to it, its half-width, and its two side lines (the stringers', where the
 *  handrails stand) run on `ext` m past each end */
function flightPlan(st: Stair, ext = 0) {
  const d2: V2 = [st.to[0] - st.from[0], st.to[2] - st.from[2]]
  const l = Math.hypot(...d2)
  const u: V2 = [d2[0] / l, d2[1] / l]
  const side: V2 = [-u[1], u[0]]
  const hw = st.width / 2
  const line = (s: number, t: number): V2 => [st.from[0] + u[0] * t + side[0] * s * hw, st.from[2] + u[1] * t + side[1] * s * hw]
  return { u, side, hw, l, sides: [-1, 1].map((s) => [line(s, -ext), line(s, l + ext)] as [V2, V2]) }
}

/**
 * Where a stair or a walkway comes onto a railed deck, the deck's railing is cut open: the edge it crosses is split
 * and the piece across the opening loses its rail (a flight crossing the edge at rail height, or a walkway at the
 * deck's level). So no railing ever runs across a stair head or a bridge's mouth. A flight's opening runs exactly from
 * where one of its side lines crosses the edge to where the other does, so the deck's railing ends in a post right
 * where the flight's handrail meets it (joinRails); a walkway's is as wide as the walkway.
 */
function openRails(parts: Part[]): Part[] {
  const walkways = parts.filter((w): w is Deck => w.kind === 'deck' && WALKWAY.test(w.id) && Array.isArray(w.rails))
  return parts.map((d) => {
    if (d.kind !== 'deck' || d.rails === false) return d
    const n = d.outline.length
    const flags = d.outline.map((_, i) => (Array.isArray(d.rails) ? !!d.rails[i] : true))
    const cuts: { edge: number; u0: number; u1: number }[] = []
    const cut = (a: V2, b: V2, half: number, yAt?: (s: number) => number, sides?: [V2, V2][]) => {
      for (let i = 0; i < n; i++) {
        if (!flags[i]) continue
        const p = d.outline[i]!
        const q = d.outline[(i + 1) % n]!
        const hit = cross2(a, b, p, q)
        if (!hit) continue
        if (yAt) {
          const y = yAt(hit.s)
          if (y < d.y - 0.3 || y > d.y + 1.2) continue
        }
        const du = Math.min(3 * half, half / Math.max(hit.sin, 0.2)) / Math.hypot(q[0] - p[0], q[1] - p[1])
        let [u0, u1] = [hit.u - du, hit.u + du]
        // (a flight: from one side line's crossing to the other's)
        const us = (sides ?? []).map(([sa, sb]) => lineAt(p, q, sa, sb))
        if (us.length && us.every(Number.isFinite)) [u0, u1] = [Math.min(...us), Math.max(...us)]
        cuts.push({ edge: i, u0: Math.max(0, u0), u1: Math.min(1, u1) })
      }
    }
    for (const st of parts) {
      if (st.kind !== 'stair') continue
      // the flight's plan line, run on half a metre past each end
      const d2: V2 = [st.to[0] - st.from[0], st.to[2] - st.from[2]]
      const l = Math.hypot(...d2)
      const ext = 0.5 / l
      const a: V2 = [st.from[0] - d2[0] * ext, st.from[2] - d2[1] * ext]
      const b: V2 = [st.to[0] + d2[0] * ext, st.to[2] + d2[1] * ext]
      cut(a, b, st.width / 2, (s) => st.from[1] + (st.to[1] - st.from[1]) * (s * (1 + 2 * ext) - ext), flightPlan(st, 0.5).sides)
    }
    for (const w of walkways) {
      if (w === d || Math.abs(w.y - d.y) > 0.3) continue
      // its centre line, from the middle of one open end to the other's, run on a metre each way
      const open = w.outline.map((_, i) => i).filter((i) => !(w.rails as boolean[])[i])
      if (open.length !== 2) continue
      const mid = (i: number): V2 => {
        const p = w.outline[i]!
        const q = w.outline[(i + 1) % w.outline.length]!
        return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      }
      // an open end lying along one of this deck's railed edges (joinWalkways trimmed it flush): the opening is exactly
      // that end
      let flush = false
      for (const k of open) {
        const P = w.outline[k]!
        const Q = w.outline[(k + 1) % w.outline.length]!
        for (let i = 0; i < n; i++) {
          if (!flags[i]) continue
          const p = d.outline[i]!
          const q = d.outline[(i + 1) % n]!
          const e: V2 = [q[0] - p[0], q[1] - p[1]]
          const l2 = e[0] * e[0] + e[1] * e[1]
          const along = (x: V2) => ((x[0] - p[0]) * e[0] + (x[1] - p[1]) * e[1]) / l2
          const off = (x: V2) => Math.abs((x[0] - p[0]) * e[1] - (x[1] - p[1]) * e[0]) / Math.sqrt(l2)
          const [uP, uQ] = [along(P), along(Q)]
          if (off(P) > 0.02 || off(Q) > 0.02 || Math.min(1, Math.max(uP, uQ)) - Math.max(0, Math.min(uP, uQ)) < 1e-3) continue
          cuts.push({ edge: i, u0: Math.max(0, Math.min(uP, uQ)), u1: Math.min(1, Math.max(uP, uQ)) })
          flush = true
        }
      }
      if (flush) continue
      const [m0, m1] = [mid(open[0]!), mid(open[1]!)]
      const u: V2 = [m1[0] - m0[0], m1[1] - m0[1]]
      const ul = Math.hypot(...u)
      // (its half-width: from the centre line square to a side)
      const side = w.outline[(open[0]! + 1) % w.outline.length]!
      const half = Math.abs((side[0] - m0[0]) * u[1] - (side[1] - m0[1]) * u[0]) / ul
      cut([m0[0] - u[0] / ul, m0[1] - u[1] / ul], [m1[0] + u[0] / ul, m1[1] + u[1] / ul], half)
    }
    if (!cuts.length) return d
    const outline: V2[] = []
    const rails: boolean[] = []
    for (let i = 0; i < n; i++) {
      const p = d.outline[i]!
      const q = d.outline[(i + 1) % n]!
      const at = (u: number): V2 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
      // this edge's openings, merged, in order
      const mine = cuts.filter((c) => c.edge === i).sort((x, y) => x.u0 - y.u0)
      const spans: [number, number][] = []
      for (const c of mine) {
        const last = spans[spans.length - 1]
        if (last && c.u0 <= last[1]) last[1] = Math.max(last[1], c.u1)
        else spans.push([c.u0, c.u1])
      }
      outline.push(p)
      let u = 0
      for (const [u0, u1] of spans) {
        if (u0 > u + 1e-4) {
          rails.push(flags[i]!)
          outline.push(at(u0))
        } else if (outline.length > 1 && u0 <= 1e-4) {
          // the opening starts at the corner
        }
        rails.push(false)
        if (u1 < 1 - 1e-4) outline.push(at(u1))
        u = u1
      }
      if (u < 1 - 1e-4) rails.push(flags[i]!)
    }
    return { ...d, outline, rails }
  })
}

/** the height of a railing's top rail and its mid-rail over its floor (decks and flights alike) */
export const RAIL_TOP = 1.1
export const RAIL_MID = 0.55
/** how close a handrail's end must come to a deck's post to end in it (m), and how far a short level return reaches */
const POST_JOIN = 0.03
const RETURN_REACH = 0.3

/** the railed edges a railing is drawn along (a railed piece shorter than 0.3 m is left out) */
export function railedEdge(d: Deck, i: number) {
  if (d.rails === false || (Array.isArray(d.rails) && !d.rails[i])) return false
  const p = d.outline[i]!
  const q = d.outline[(i + 1) % d.outline.length]!
  return Math.hypot(q[0] - p[0], q[1] - p[1]) >= 0.3
}
/** a deck railing's posts at its corners and ends: the outline's points that end a drawn railed edge (once each, where
 *  the outline comes back to a point: a keyhole's slit) */
export function cornerPosts(d: Deck): number[] {
  const n = d.outline.length
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    if (!railedEdge(d, i) && !railedEdge(d, (i + n - 1) % n)) continue
    const [x, z] = d.outline[i]!
    if (!out.some((j) => Math.hypot(d.outline[j]![0] - x, d.outline[j]![1] - z) < 1e-3)) out.push(i)
  }
  return out
}

/**
 * The railings join up. A flight's handrails run from post to post: where the flight leaves the deck at its foot to
 * where it reaches the deck at its head, each side ending in the post the deck's railing opening (openRails) stands
 * there, at the same height over the same floor; on the ground (or a deck without railings) the flight stands its own
 * end posts; where a deck's post stands a few cm off the handrail's line along the edge (a stairwell a hand wider than
 * its flight), a short level return carries the handrail to it. And where two railings end on the same spot (a walkway's
 * side rail at a deck's opening, a landing's railing running on from a bridge's), one post serves both: the walkway's
 * (or the later part's) is left out.
 */
function joinRails(parts: Part[]): Part[] {
  const railed = parts.filter((d): d is Deck => d.kind === 'deck' && d.rails !== false)
  const posts = new Map(railed.map((d) => [d, cornerPosts(d).map((i) => d.outline[i]!)]))
  const out = parts.map((p): Part => {
    if (p.kind !== 'stair' || p.rails === false) return p
    const { u, side, hw, l } = flightPlan(p)
    const ends = ([p.from, p.to] as const).map((end, k) => {
      const dir = k === 0 ? 1 : -1
      const deck = railed.find((d) => Math.abs(d.y - end[1]) < 0.05 && polyDist(d.outline, end[0], end[2]) <= 0.05)
      const own = (s: number) => ({ at: [end[0] + side[0] * s * hw, end[1], end[2] + side[1] * s * hw] as V3, post: true, ret: null as V3 | null })
      if (!deck) return [own(-1), own(1)]
      // the edge the flight leaves the deck by: its middle line's crossing nearest the end, toward the other end
      const a: V2 = [end[0] - u[0] * dir * 0.5, end[2] - u[1] * dir * 0.5]
      const b: V2 = [end[0] + u[0] * dir * l, end[2] + u[1] * dir * l]
      const n = deck.outline.length
      let best: { i: number; s: number } | null = null
      for (let i = 0; i < n; i++) {
        const hit = cross2(a, b, deck.outline[i]!, deck.outline[(i + 1) % n]!)
        if (hit && (!best || Math.abs(hit.s * (l + 0.5) - 0.5) < Math.abs(best.s * (l + 0.5) - 0.5))) best = { i, s: hit.s }
      }
      if (!best) return [own(-1), own(1)]
      const P = deck.outline[best.i]!
      const Q = deck.outline[(best.i + 1) % n]!
      return [-1, 1].map((s) => {
        const o: V2 = [end[0] + side[0] * s * hw, end[2] + side[1] * s * hw]
        const t = lineAt(P, Q, o, [o[0] + u[0], o[1] + u[1]])
        if (!Number.isFinite(t)) return own(s)
        const at: V3 = [P[0] + (Q[0] - P[0]) * t, deck.y, P[1] + (Q[1] - P[1]) * t]
        // the deck's posts: one right there carries it; one a little off along the edge takes a return
        let near: V2 | null = null
        let dn = Infinity
        for (const q of posts.get(deck)!) {
          const dq = Math.hypot(q[0] - at[0], q[1] - at[2])
          if (dq < dn) [near, dn] = [q, dq]
        }
        if (near && dn <= POST_JOIN) return { at, post: false, ret: null }
        // (a return runs along the edge's line)
        const onEdge = !!near && Math.abs((near[0] - P[0]) * (Q[1] - P[1]) - (near[1] - P[1]) * (Q[0] - P[0])) / Math.hypot(Q[0] - P[0], Q[1] - P[1]) < POST_JOIN
        if (near && dn <= RETURN_REACH && onEdge) return { at, post: false, ret: [near[0], deck.y, near[1]] as V3 }
        return { at, post: true, ret: null }
      })
    })
    const hand = (k: 0 | 1): Handrail => {
      const [f, h] = [ends[0]![k]!, ends[1]![k]!]
      return { foot: f.at, head: h.at, posts: [f.post ? f.at : null, h.post ? h.at : null], returns: [f.ret, h.ret] }
    }
    return { ...p, handrails: [hand(0), hand(1)] }
  })
  // two flights side by side (a switchback's) end their inner handrails a hand apart on the same landing edge: one post
  // between them carries both
  const own = out.flatMap((p) => (p.kind === 'stair' && p.handrails ? p.handrails.flatMap((h) => [0, 1].map((e) => ({ h, e }))) : [])).filter(({ h, e }) => h.posts[e])
  own.forEach(({ h, e }, i) => {
    const q = h.posts[e]
    if (!q) return
    for (const o of own.slice(i + 1)) {
      const r = o.h.posts[o.e]
      if (r && o.h !== h && Math.abs(r[1] - q[1]) < 0.02 && Math.hypot(r[0] - q[0], r[2] - q[2]) < 0.2) {
        h.posts[e] = [(q[0] + r[0]) / 2, q[1], (q[2] + r[2]) / 2]
        o.h.posts[o.e] = null
        break
      }
    }
  })
  // one post where two railings end together
  const shared = new Map<Deck, Set<number>>()
  railed.forEach((d, i) => {
    for (const e of railed.slice(i + 1)) {
      if (Math.abs(d.y - e.y) > 0.05) continue
      // (the walkway gives its post up to the deck; else the later part)
      const [keep, give] = WALKWAY.test(e.id) && !WALKWAY.test(d.id) ? [d, e] : WALKWAY.test(d.id) && !WALKWAY.test(e.id) ? [e, d] : [d, e]
      for (const gi of cornerPosts(give)) {
        const g = give.outline[gi]!
        if (cornerPosts(keep).some((ki) => Math.hypot(keep.outline[ki]![0] - g[0], keep.outline[ki]![1] - g[1]) <= POST_JOIN)) {
          const set = shared.get(give) ?? new Set<number>()
          set.add(gi)
          shared.set(give, set)
        }
      }
    }
  })
  return out.map((p) => (p.kind === 'deck' && shared.has(p) ? { ...p, sharedPosts: [...shared.get(p)!].sort((x, y) => x - y) } : p))
}

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...furnace(), ...skipBridge(), ...gasCleaning(), ...stoves(), ...stacks(), ...hall(), ...garden(), ...ground(), ...standalone()])))

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────
//
// checkBlueprint proves the complex holds together instead of leaving it to the eye. Every kind gets an exact-enough
// solid (distanceTo: a lathe, capsules, oriented boxes, slab prisms, the hall's extruded section, a lattice as a
// hollow box: its inside is not solid, so a thing sitting inside a lattice isn't carried by it), and two parts touch
// when the gap between them, sampled along one's members and over the other's surface, is under TOL. On that:
//   support   every part connects, through a chain of touching parts, to the ground; the solid kinds (decks, vessels,
//             blocks, halls, canopies…) rest on something that reaches lower than they do
//   ends      a pipe's ends sit on or in a vessel, a deck or another pipe; a stair's ends land on a deck (at its level)
//             or the ground; a truss's or a beam's ends meet a deck, a truss, a beam, a vessel, a block or the ground;
//             the catwalk and the walkways' open ends meet decks; a sign's back and a hut's floor sit flush on a wall and
//             a deck; the banners' rod hangs within bracket reach of a wall
//   clipping  a pipe, stair, truss or beam that runs through a solid (or a pipe through a lattice's chords) away from
//             its own ends, unless the pair is on the short list of intended crossings (CROSSINGS)
//   stair-rail a railed flight's handrails clear of every other part along the flight (stairRailProblems)
//   rail-join the railings are one system (railJoinProblems): every handrail ends at a post; where a flight meets a railed
//             deck its handrail ends on the deck's edge, in the post of the railing's opening, at the same height; a
//             walkway's side rails end in the posts of the deck they run onto
//   headroom  every flight (and 0.6 m onto its landings), walkway and landing clear to 2.1 m over its floor (below)

const fmt = (q: V3) => `(${q.map((c) => c.toFixed(1)).join(', ')})`

/** a joint's slack: parts closer than this touch */
const TOL = 0.12

/** intended crossings: [part id pattern, the part it may run through, why] */
const CROSSINGS: [RegExp, RegExp, string][] = [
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

type Box3 = { min: V3; max: V3 }

/** an oriented box: its centre, three unit axes, the half extents along them */
interface OBB { c: V3; ax: [V3, V3, V3]; h: V3 }

function memberBox(from: V3, to: V3, width: number, depth: number, yaw?: number): OBB {
  const { a, w, n, len } = memberAxes(from, to, yaw)
  return { c: lerp3(from, to, 0.5), ax: [a, w, n], h: [len / 2, width / 2, depth / 2] }
}
const yawAxes = (yaw: number): [V3, V3, V3] => [[Math.cos(yaw), 0, -Math.sin(yaw)], [0, 1, 0], [Math.sin(yaw), 0, Math.cos(yaw)]]
const boxOBB = (p: Box): OBB => ({ c: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]], ax: yawAxes(p.yaw ?? 0), h: [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2] })
function wallOBB(p: Wall): OBB {
  const a: V3 = [p.from[0], p.height / 2, p.from[1]]
  const b: V3 = [p.to[0], p.height / 2, p.to[1]]
  const along = norm3(sub3(b, a))
  return { c: lerp3(a, b, 0.5), ax: [along, [0, 1, 0], [along[2], 0, -along[0]]], h: [Math.hypot(b[0] - a[0], b[2] - a[2]) / 2, p.height / 2, p.thick / 2] }
}
/** a sign board is SIGN_DEPTH deep, standing out from its back (`at`, on the wall) toward its facing */
export const SIGN_DEPTH = 0.25
const signOBB = (p: Sign): OBB => {
  const ax = yawAxes(p.yaw)
  return { c: add(p.at, ax[2], SIGN_DEPTH / 2), ax, h: [p.size[0] / 2, p.size[1] / 2, SIGN_DEPTH / 2] }
}
/** a flight as a plank 0.3 m deep over its from → to line (the treads' nosing line) */
const stairOBB = (p: Stair): OBB => {
  const b = memberBox(p.from, p.to, p.width, 0.3)
  return { ...b, c: add(b.c, b.ax[2], 0.15) }
}

function obbLocal(b: OBB, q: V3): V3 {
  const d = sub3(q, b.c)
  return [dot3(d, b.ax[0]), dot3(d, b.ax[1]), dot3(d, b.ax[2])]
}
function obbDist(b: OBB, q: V3) {
  const l = obbLocal(b, q)
  return Math.hypot(Math.max(0, Math.abs(l[0]) - b.h[0]), Math.max(0, Math.abs(l[1]) - b.h[1]), Math.max(0, Math.abs(l[2]) - b.h[2]))
}
/** the distance to a box's faces: a lattice is hollow */
function obbShell(b: OBB, q: V3) {
  const out = obbDist(b, q)
  if (out > 0) return out
  const l = obbLocal(b, q)
  return Math.min(b.h[0] - Math.abs(l[0]), b.h[1] - Math.abs(l[1]), b.h[2] - Math.abs(l[2]))
}
/** points over a box's surface: its corners, edge middles and face centres */
function obbPoints(b: OBB): V3[] {
  const out: V3[] = []
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) {
    if (!i && !j && !k) continue
    out.push(add(add(add(b.c, b.ax[0], i * b.h[0]), b.ax[1], j * b.h[1]), b.ax[2], k * b.h[2]))
  }
  return out
}

/** a closed polygon's signed distance (negative inside) */
export function polyDist(poly: V2[], x: number, z: number) {
  let d = Infinity
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    const ex = xi - xj
    const ez = zi - zj
    const t = clamp(((x - xj) * ex + (z - zj) * ez) / (ex * ex + ez * ez || 1), 0, 1)
    d = Math.min(d, Math.hypot(x - xj - ex * t, z - zj - ez * t))
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside ? -d : d
}
/** a prism's distance from its cross-section's signed distance and the interval it spans (0 inside) */
const prism = (d2: number, t: number, t0: number, t1: number) => Math.hypot(Math.max(0, d2), Math.max(0, t0 - t, t - t1))

function segDist(q: V3, a: V3, b: V3) {
  const ab = sub3(b, a)
  const l2 = dot3(ab, ab)
  const t = l2 ? clamp(dot3(sub3(q, a), ab) / l2, 0, 1) : 0
  return Math.hypot(q[0] - a[0] - ab[0] * t, q[1] - a[1] - ab[1] * t, q[2] - a[2] - ab[2] * t)
}

/** a point's distance to a triangle */
function triDist(p: V3, a: V3, b: V3, c: V3) {
  const ab = sub3(b, a)
  const ac = sub3(c, a)
  const n = cross3(ab, ac)
  const nl = Math.hypot(n[0], n[1], n[2])
  if (nl > 1e-9) {
    const ap = sub3(p, a)
    const u = cross3(ab, ap)
    const v = cross3(sub3(c, b), sub3(p, b))
    const w = cross3(sub3(a, c), sub3(p, c))
    if (dot3(u, n) >= 0 && dot3(v, n) >= 0 && dot3(w, n) >= 0) return Math.abs(dot3(ap, n)) / nl
  }
  return Math.min(segDist(p, a, b), segDist(p, b, c), segDist(p, c, a))
}

/** a vessel's radius at y (from its foot); the widest where the profile steps; -1 outside it */
function vesselR(p: Vessel, y: number) {
  const pr = p.profile
  let r = -1
  for (let i = 1; i < pr.length; i++) {
    const [r0, ya] = pr[i - 1]!
    const [r1, yb] = pr[i]!
    if (y < ya - 1e-9 || y > yb + 1e-9) continue
    r = Math.max(r, yb > ya ? r0 + ((r1 - r0) * (y - ya)) / (yb - ya) : Math.max(r0, r1))
  }
  return r
}

/** the hall's cross-section, [x across, y up] */
function hallSection(p: Hall): V2[] {
  const h = p.width / 2
  const c = p.clerestory
  return c
    ? [[-h, 0], [h, 0], [h, p.eaves], [c.half, c.base], [c.half, c.top], [c.ridgeHalf, c.top], [0, p.ridge], [-c.ridgeHalf, c.top], [-c.half, c.top], [-c.half, c.base], [-h, p.eaves]]
    : [[-h, 0], [h, 0], [h, p.eaves], [0, p.ridge], [-h, p.eaves]]
}
const hallW = (p: Hall, x: number, y: number, z: number): V3 => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  return [p.at[0] + x * c + z * s, (p.base ?? 0) + y, p.at[1] - x * s + z * c]
}

/** how far a point is from a part's solid (0 inside it; a lattice is hollow) */
export function distanceTo(p: Part, q: V3): number {
  switch (p.kind) {
    case 'vessel': {
      const pr = p.profile
      const y = q[1] - p.at[1]
      const d = Math.hypot(q[0] - p.at[0], q[2] - p.at[2])
      const y0 = pr[0]![1]
      const y1 = pr[pr.length - 1]![1]
      if (y < y0) return Math.hypot(y0 - y, Math.max(0, d - pr[0]![0]))
      if (y > y1) return Math.hypot(y - y1, Math.max(0, d - pr[pr.length - 1]![0]))
      // outside the wall: to the nearest point of the profile's outline (the side, or a shoulder above or below)
      let m = Infinity
      for (let i = 1; i < pr.length; i++) m = Math.min(m, segDist([d, y, 0], [pr[i - 1]![0], pr[i - 1]![1], 0], [pr[i]![0], pr[i]![1], 0]))
      return d <= vesselR(p, y) ? 0 : m
    }
    case 'pipe': {
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      let m = Infinity
      for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(q, pts[i - 1]!, pts[i]!))
      return Math.max(0, m - p.r)
    }
    case 'truss':
      return obbShell(memberBox(p.from, p.to, p.width, p.depth, p.yaw), q)
    case 'beam':
      return obbDist(memberBox(p.from, p.to, p.width, p.depth, p.yaw), q)
    case 'stair':
      return obbDist(stairOBB(p), q)
    case 'box':
      return obbDist(boxOBB(p), q)
    case 'wall':
      return obbDist(wallOBB(p), q)
    case 'sign':
      return obbDist(signOBB(p), q)
    case 'deck':
      return prism(polyDist(p.outline, q[0], q[2]), q[1], p.y - p.thick, p.y)
    case 'hall': {
      const c = Math.cos(p.yaw)
      const s = Math.sin(p.yaw)
      const dx = q[0] - p.at[0]
      const dz = q[2] - p.at[1]
      const x = dx * c - dz * s
      const z = dx * s + dz * c
      return prism(polyDist(hallSection(p), x, q[1] - (p.base ?? 0)), z, -p.length / 2, p.length / 2)
    }
    case 'disc':
      return prism(Math.hypot(q[0] - p.at[0], q[2] - p.at[2]) - p.r - 0.8, q[1], 0, p.at[1] + 0.5)
    case 'slope': {
      let d2 = polyDist(p.outline, q[0], q[2])
      for (const h of p.holes) d2 = Math.max(d2, h.r - Math.hypot(q[0] - h.at[0], q[2] - h.at[1]))
      return prism(d2, q[1], 0, Math.max(0.05, planeY(p.plane, q[0], q[2])))
    }
    case 'canopy': {
      // the roof sheet hangs its thickness below the corners
      const [a, b, c, d] = p.corners
      const qq = add(q, [0, p.thick / 2, 0])
      let m = Math.max(0, Math.min(triDist(qq, a, b, c), triDist(qq, a, c, d)) - p.thick / 2)
      if (p.posts) for (const k of p.corners) m = Math.min(m, Math.max(0, segDist(q, [k[0], 0, k[2]], k) - 0.13))
      return m
    }
    case 'flags':
      return Math.max(0, segDist(q, p.from, p.to) - 0.1)
    case 'rock': {
      const e = Math.hypot(q[0] - p.at[0], (q[1] - p.at[1] - p.r * 0.45) / 0.7, q[2] - p.at[2])
      return Math.max(0, (e - p.r) * 0.7)
    }
  }
}

/** the part's axis-aligned bounds (a little generous) */
export function boundsOf(p: Part): Box3 {
  const pts: V3[] = []
  const pad = (c: V3, r: number, h = r) => pts.push([c[0] - r, c[1] - h, c[2] - r], [c[0] + r, c[1] + h, c[2] + r])
  const obb = (b: OBB) => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) pts.push(add(add(add(b.c, b.ax[0], i * b.h[0]), b.ax[1], j * b.h[1]), b.ax[2], k * b.h[2]))
  }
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
    case 'beam':
      obb(memberBox(p.from, p.to, p.width, p.depth, p.yaw))
      break
    case 'stair':
      obb(stairOBB(p))
      for (const q of [p.from, p.to]) pts.push(add(q, [0, 1.1, 0]))
      break
    case 'deck':
      for (const [x, z] of p.outline) pts.push([x, p.y - p.thick, z], [x, p.y + (p.rails === false ? 0 : 1.1), z])
      break
    case 'box':
      obb(boxOBB(p))
      break
    case 'wall':
      obb(wallOBB(p))
      break
    case 'sign':
      obb(signOBB(p))
      break
    case 'hall':
      for (const [x, y] of hallSection(p)) for (const z of [-p.length / 2, p.length / 2]) pts.push(hallW(p, x, y, z))
      break
    case 'disc':
      pts.push([p.at[0] - p.r - 0.8, 0, p.at[2] - p.r - 0.8], [p.at[0] + p.r + 0.8, p.at[1] + 0.6, p.at[2] + p.r + 0.8])
      break
    case 'slope':
      for (const [x, z] of p.outline) pts.push([x, 0, z], [x, planeY(p.plane, x, z), z])
      break
    case 'canopy':
      for (const q of p.corners) pts.push(q, add(q, [0, -p.thick, 0]))
      if (p.posts) for (const q of p.corners) pts.push([q[0], 0, q[2]])
      break
    case 'flags':
      for (const q of [p.from, p.to]) pts.push(add(q, [0, 0.15, 0]), add(q, [0, -p.size[1], 0]))
      break
    case 'rock':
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

/** a part's members, as capsules (the linear kinds) */
interface Seg { a: V3; b: V3; r: number }
function segsOf(p: Part): Seg[] {
  switch (p.kind) {
    case 'pipe': {
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      return pts.slice(1).map((b, i) => ({ a: pts[i]!, b, r: p.r }))
    }
    case 'truss': {
      // the four chords and the two end frames
      const { w, n } = memberAxes(p.from, p.to, p.yaw)
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add([0, 0, 0], w, (i! * p.width) / 2), n, (j! * p.depth) / 2))
      const out: Seg[] = cs.map((c) => ({ a: add(p.from, c), b: add(p.to, c), r: 0.15 }))
      for (const e of [p.from, p.to]) cs.forEach((c, k) => out.push({ a: add(e, c), b: add(e, cs[(k + 1) % 4]!), r: 0.15 }))
      return out
    }
    case 'beam':
      return [{ a: p.from, b: p.to, r: Math.min(p.width, p.depth) / 2 }]
    case 'stair': {
      const { w } = memberAxes(p.from, p.to)
      return [-1, 1].map((s) => ({ a: add(p.from, w, (s * p.width) / 2), b: add(p.to, w, (s * p.width) / 2), r: 0.2 }))
    }
    case 'flags':
      return [{ a: p.from, b: p.to, r: 0.1 }]
    case 'canopy':
      return p.posts ? p.corners.map((k) => ({ a: [k[0], 0, k[2]] as V3, b: k, r: 0.13 })) : []
    default:
      return []
  }
}

/** points over a solid part's surface */
function pointsOf(p: Part): V3[] {
  switch (p.kind) {
    case 'vessel': {
      const out: V3[] = []
      const pr = p.profile
      const ring = (r: number, y: number) => {
        if (r < 0.05) out.push([p.at[0], p.at[1] + y, p.at[2]])
        else for (let k = 0; k < 12; k++) out.push([p.at[0] + r * Math.cos((k / 12) * Math.PI * 2), p.at[1] + y, p.at[2] + r * Math.sin((k / 12) * Math.PI * 2)])
      }
      for (let i = 0; i < pr.length; i++) {
        ring(pr[i]![0], pr[i]![1])
        if (i === 0) continue
        const [r0, y0] = pr[i - 1]!
        const [r1, y1] = pr[i]!
        const n = Math.floor((y1 - y0) / 1.5)
        for (let k = 1; k < n; k++) ring(r0 + ((r1 - r0) * k) / n, y0 + ((y1 - y0) * k) / n)
      }
      out.push([p.at[0], p.at[1] + pr[0]![1], p.at[2]])
      return out
    }
    case 'deck': {
      const out: V3[] = []
      const n = p.outline.length
      let cx = 0
      let cz = 0
      p.outline.forEach(([x, z], i) => {
        const [x1, z1] = p.outline[(i + 1) % n]!
        cx += x / n
        cz += z / n
        for (const y of [p.y, p.y - p.thick]) out.push([x, y, z], [(x + x1) / 2, y, (z + z1) / 2])
      })
      out.push([cx, p.y, cz], [cx, p.y - p.thick, cz])
      return out
    }
    case 'box':
      return obbPoints(boxOBB(p))
    case 'wall':
      return obbPoints(wallOBB(p))
    case 'sign':
      return obbPoints(signOBB(p))
    case 'beam':
      return obbPoints(memberBox(p.from, p.to, p.width, p.depth, p.yaw))
    case 'stair':
      return obbPoints(stairOBB(p))
    case 'hall': {
      const out: V3[] = []
      for (const [x, y] of hallSection(p)) for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) out.push(hallW(p, x, y, z * p.length))
      return out
    }
    case 'disc': {
      const out: V3[] = [[p.at[0], p.at[1], p.at[2]]]
      for (let k = 0; k < 16; k++) for (const y of [0, p.at[1]]) out.push([p.at[0] + (p.r + 0.8) * Math.cos((k / 16) * Math.PI * 2), y, p.at[2] + (p.r + 0.8) * Math.sin((k / 16) * Math.PI * 2)])
      return out
    }
    case 'slope': {
      const out: V3[] = []
      const at = (x: number, z: number) => out.push([x, 0, z], [x, Math.max(0.05, planeY(p.plane, x, z)), z])
      p.outline.forEach(([x, z], i) => {
        const [x1, z1] = p.outline[(i + 1) % p.outline.length]!
        at(x, z)
        at((x + x1) / 2, (z + z1) / 2)
      })
      for (const h of p.holes) for (let k = 0; k < 16; k++) at(h.at[0] + h.r * Math.cos((k / 16) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 16) * Math.PI * 2))
      return out
    }
    case 'canopy': {
      const [a, b, c, d] = p.corners
      const out: V3[] = []
      for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) {
        const q = lerp3(lerp3(a, b, u), lerp3(d, c, u), v)
        out.push(q, add(q, [0, -p.thick, 0]))
      }
      return out
    }
    case 'rock': {
      const c: V3 = [p.at[0], p.at[1] + p.r * 0.45, p.at[2]]
      return [[p.at[0], p.at[1], p.at[2]], add(c, [0, p.r * 0.7, 0]), add(c, [p.r, 0, 0]), add(c, [-p.r, 0, 0]), add(c, [0, 0, p.r]), add(c, [0, 0, -p.r])]
    }
    default:
      return []
  }
}

/** the smallest gap between a capsule and a part: the capsule sampled every 0.2 m where it passes the part's bounds */
function segGap(p: Part, b: Box3, s: Seg, skip = 0) {
  const d = sub3(s.b, s.a)
  const L = Math.hypot(d[0], d[1], d[2])
  let t0 = L > 0 ? skip / L : 0
  let t1 = L > 0 ? 1 - skip / L : 1
  const m = s.r + TOL
  for (let i = 0; i < 3 && t0 <= t1; i++) {
    const lo = b.min[i]! - m - s.a[i]!
    const hi = b.max[i]! + m - s.a[i]!
    if (Math.abs(d[i]!) < 1e-9) {
      if (lo > 0 || hi < 0) return { gap: Infinity, at: s.a }
      continue
    }
    const u = lo / d[i]!
    const v = hi / d[i]!
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  if (t0 > t1) return { gap: Infinity, at: s.a }
  const n = Math.max(1, Math.ceil(((t1 - t0) * L) / 0.2))
  let best = { gap: Infinity, at: s.a }
  for (let k = 0; k <= n; k++) {
    const q = lerp3(s.a, s.b, t0 + ((t1 - t0) * k) / n)
    const g = distanceTo(p, q) - s.r
    if (g < best.gap) best = { gap: g, at: q }
  }
  return best
}

/** how deep a point sits inside a solid part (≤ 0 outside it): for a lattice's chords, which may touch what they carry */
function depthIn(p: Part, q: V3): number {
  const obb = (b: OBB) => {
    const l = obbLocal(b, q)
    return Math.min(b.h[0] - Math.abs(l[0]), b.h[1] - Math.abs(l[1]), b.h[2] - Math.abs(l[2]))
  }
  switch (p.kind) {
    case 'deck':
      return Math.min(q[1] - (p.y - p.thick), p.y - q[1], -polyDist(p.outline, q[0], q[2]))
    case 'box':
      return obb(boxOBB(p))
    case 'wall':
      return obb(wallOBB(p))
    case 'sign':
      return obb(signOBB(p))
    case 'vessel': {
      const y = q[1] - p.at[1]
      const pr = p.profile
      const r = vesselR(p, y)
      return Math.min(r - Math.hypot(q[0] - p.at[0], q[2] - p.at[2]), y - pr[0]![1], pr[pr.length - 1]![1] - y)
    }
    case 'hall': {
      const c = Math.cos(p.yaw)
      const sn = Math.sin(p.yaw)
      const dx = q[0] - p.at[0]
      const dz = q[2] - p.at[1]
      return Math.min(-polyDist(hallSection(p), dx * c - dz * sn, q[1] - (p.base ?? 0)), p.length / 2 - Math.abs(dx * sn + dz * c))
    }
    case 'disc':
      return Math.min(p.r + 0.8 - Math.hypot(q[0] - p.at[0], q[2] - p.at[2]), q[1], p.at[1] + 0.5 - q[1])
    default:
      return -distanceTo(p, q)
  }
}

/** a vessel and a deck: the vessel's round crossing the slab's band, against the deck's outline */
function vesselDeckGap(v: Vessel, d: Deck) {
  const vb = v.at[1] + v.profile[0]![1]
  const vt = v.at[1] + v.profile[v.profile.length - 1]![1]
  const y0 = d.y - d.thick
  const sd = polyDist(d.outline, v.at[0], v.at[2])
  const lo = Math.max(y0, vb)
  const hi = Math.min(d.y, vt)
  if (lo <= hi) {
    let m = Infinity
    for (let k = 0; k <= 4; k++) m = Math.min(m, Math.max(0, sd - vesselR(v, lo + ((hi - lo) * k) / 4 - v.at[1])))
    return m
  }
  const y = vt < y0 ? vt : vb
  return Math.hypot(vt < y0 ? y0 - vt : vb - d.y, Math.max(0, sd - vesselR(v, y - v.at[1])))
}

/** the gap between two parts (0 when they touch or overlap) */
function gapBetween(a: Part, ba: Box3, b: Part, bb: Box3) {
  if (boxGap(ba, bb) > TOL + 0.3) return Infinity
  if (a.kind === 'vessel' && b.kind === 'deck') return vesselDeckGap(a, b)
  if (a.kind === 'deck' && b.kind === 'vessel') return vesselDeckGap(b, a)
  let m = Infinity
  for (const s of segsOf(a)) m = Math.min(m, segGap(b, bb, s).gap)
  if (m <= 0) return 0
  for (const s of segsOf(b)) m = Math.min(m, segGap(a, ba, s).gap)
  if (m <= 0) return 0
  for (const q of pointsOf(a)) m = Math.min(m, distanceTo(b, q))
  for (const q of pointsOf(b)) m = Math.min(m, distanceTo(a, q))
  return Math.max(0, m)
}

// ── headroom ──────────────────────────────────────────────────────────────────────────────────────────────────────
//
// The walker's paths (every flight, run on 0.6 m past each end onto its landings; the walkways' middle lines; the
// stair tower's landings) must be clear from the floor to HEADROOM over it: nothing within BODY_CLEAR of the line the
// walker's middle follows. A deck no more than a step above the floor there is one it steps onto, not a ledge. A
// lattice counts only where it is: its four faces (less their doorways) and its end frames, not its hollow inside; a
// hall that is a room (raised, or with doors) only at its walls (less their doorways) and its ceiling.

/** the clear height a walker's path keeps over its floor (m), and how close to its middle line a part may come */
const HEADROOM = 2.1
const BODY_CLEAR = 0.2
/** the highest a deck may stand over the floor and still be stepped onto (the walk world's STEP) */
const STEP_UP = 0.6

/** the distance from q to a lattice's faces (less their doorways) and its end frames (but a frame at the walker's feet,
 *  under `floor` + a step, is a sill it steps over) */
function latticeDist(p: Truss, q: V3, floor: number): number {
  const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
  const d = sub3(q, p.from)
  const l0 = dot3(d, a)
  const l1 = dot3(d, w)
  const l2 = dot3(d, n)
  const hw = p.width / 2
  const hd = p.depth / 2
  let m = Infinity
  for (const face of ['+w', '-w', '+d', '-d'] as const) {
    const across = face[1] === 'w'
    const normal = across ? l1 - (face[0] === '+' ? hw : -hw) : l2 - (face[0] === '+' ? hd : -hd)
    const side = across ? Math.max(0, Math.abs(l2) - hd) : Math.max(0, Math.abs(l1) - hw)
    // the face's spans along the member, less its doorways
    let spans: [number, number][] = [[0, len]]
    for (const dr of p.doors ?? []) {
      if (dr.face !== face) continue
      spans = spans.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, dr.y0)], [Math.max(s0, dr.y0 + dr.height), s1]]).filter(([s0, s1]) => s1 > s0 + 1e-6)
    }
    for (const [s0, s1] of spans) m = Math.min(m, Math.hypot(normal, side, Math.max(0, s0 - l0, l0 - s1)))
  }
  // the end frames: the four edges round each end
  const cs: V3[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add([0, 0, 0], w, i! * hw), n, j! * hd))
  for (const e of [p.from, p.to])
    cs.forEach((c, k) => {
      const [a0, a1] = [add(e, c), add(e, cs[(k + 1) % 4]!)]
      if (Math.max(a0[1], a1[1]) > floor + STEP_UP) m = Math.min(m, segDist(q, a0, a1) - 0.15)
    })
  return Math.max(0, m)
}

/** a hall's walls up to its eaves, less its doors: each piece on its side, u0 … u1 along the wall (the hall's z on a
 *  long wall, its x on a gable end) and y0 … y1 up from its floor (the gables' triangles and the roof are above) */
export function hallWalls(p: Hall) {
  const h = p.width / 2
  const L = p.length / 2
  const out: { side: HallDoor['side']; u0: number; u1: number; y0: number; y1: number }[] = []
  for (const side of ['+x', '-x', '+z', '-z'] as const) {
    const half = side[1] === 'x' ? L : h
    let pieces = [{ u0: -half, u1: half, y0: 0, y1: p.eaves }]
    for (const d of p.doors ?? []) {
      if (d.side !== side) continue
      const c = d.offset ?? 0
      pieces = pieces.flatMap((q) => {
        if (c + d.width / 2 <= q.u0 || c - d.width / 2 >= q.u1 || d.height <= q.y0) return [q]
        return [
          { ...q, u1: Math.min(q.u1, c - d.width / 2) },
          { ...q, u0: Math.max(q.u0, c + d.width / 2) },
          { u0: Math.max(q.u0, c - d.width / 2), u1: Math.min(q.u1, c + d.width / 2), y0: Math.max(q.y0, d.height), y1: q.y1 },
        ].filter((r) => r.u1 > r.u0 + 1e-6 && r.y1 > r.y0 + 1e-6)
      })
    }
    for (const q of pieces) out.push({ side, ...q })
  }
  return out
}

/** the distance from q to a room-hall's walls (less its doors) and its ceiling at the eaves */
function hallWallDist(p: Hall, q: V3): number {
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const dx = q[0] - p.at[0]
  const dz = q[2] - p.at[1]
  const x = dx * c - dz * sn
  const z = dx * sn + dz * c
  const y = q[1] - (p.base ?? 0)
  const h = p.width / 2
  const L = p.length / 2
  let m = Math.hypot(y - p.eaves, Math.max(0, Math.abs(x) - h), Math.max(0, Math.abs(z) - L))
  for (const wl of hallWalls(p)) {
    const onX = wl.side[1] === 'x'
    const normal = (onX ? x : z) - (wl.side[0] === '+' ? 1 : -1) * (onX ? h : L)
    const u = onX ? z : x
    m = Math.min(m, Math.hypot(normal, Math.max(0, wl.u0 - u, u - wl.u1), Math.max(0, wl.y0 - y, y - wl.y1)))
  }
  return m
}

/** how close a walker's middle line at q (standing on `floor`) comes to a part (a lattice's faces, a room's walls,
 *  anything else's solid); Infinity for what it steps onto: a deck, or a flight's treads there, no more than a step up */
function walkerDist(o: Part, q: V3, floor: number) {
  if (o.kind === 'deck' && o.y <= floor + STEP_UP) return Infinity
  if (o.kind === 'stair') {
    const d2: V2 = [o.to[0] - o.from[0], o.to[2] - o.from[2]]
    const l = Math.hypot(...d2)
    const t = clamp(((q[0] - o.from[0]) * d2[0] + (q[2] - o.from[2]) * d2[1]) / (l * l), 0, 1)
    if (o.from[1] + (o.to[1] - o.from[1]) * t <= floor + STEP_UP) return Infinity
  }
  if (o.kind === 'truss') return latticeDist(o, q, floor)
  if (o.kind === 'hall' && ((o.base ?? 0) > 0.05 || o.doors?.length)) return hallWallDist(o, q)
  return distanceTo(o, q)
}

/** the walker's paths: [the part, the floor points its middle line passes] */
function walkerPaths(parts: Part[]): [Part, V3[]][] {
  const out: [Part, V3[]][] = []
  for (const p of parts) {
    const pts: V3[] = []
    if (p.kind === 'stair') {
      const d2: V2 = [p.to[0] - p.from[0], p.to[2] - p.from[2]]
      const l = Math.hypot(...d2)
      const u: V2 = [d2[0] / l, d2[1] / l]
      const side: V2 = [-u[1], u[0]]
      const off = Math.max(0, p.width / 2 - 0.35)
      for (let t = -0.6; t <= l + 0.6 + 1e-6; t += 0.2) {
        const y = p.from[1] + (p.to[1] - p.from[1]) * clamp(t / l, 0, 1)
        for (const o of off ? [-off, 0, off] : [0]) pts.push([p.from[0] + u[0] * t + side[0] * o, y, p.from[2] + u[1] * t + side[1] * o])
      }
    } else if (p.kind === 'deck' && /catwalk|bridge|walk/.test(p.id) && Array.isArray(p.rails)) {
      const open = p.outline.map((_, i) => i).filter((i) => !(p.rails as boolean[])[i])
      if (open.length !== 2) continue
      const mid = (i: number): V2 => {
        const a = p.outline[i]!
        const b = p.outline[(i + 1) % p.outline.length]!
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      }
      const [m0, m1] = [mid(open[0]!), mid(open[1]!)]
      const l = Math.hypot(m1[0] - m0[0], m1[1] - m0[1])
      const u: V2 = [(m1[0] - m0[0]) / l, (m1[1] - m0[1]) / l]
      for (let t = -0.5; t <= l + 0.5 + 1e-6; t += 0.25) for (const o of [-0.3, 0, 0.3]) pts.push([m0[0] + u[0] * t - u[1] * o, p.y, m0[1] + u[1] * t + u[0] * o])
    } else if (p.kind === 'deck' && /landing/.test(p.id)) {
      const xs = p.outline.map((q) => q[0])
      const zs = p.outline.map((q) => q[1])
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.4)
        for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.4) if (polyDist(p.outline, x, z) < -0.35) pts.push([x, p.y, z])
    }
    if (pts.length) out.push([p, pts])
  }
  return out
}

/** the headroom problems: a part within reach of a walker's path, from its floor to HEADROOM over it */
function headroomProblems(parts: Part[], bounds: Box3[]): string[] {
  const out: string[] = []
  const HS = [0.3, 0.8, 1.3, 1.8, HEADROOM]
  for (const [p, pts] of walkerPaths(parts)) {
    const min: V3 = [Infinity, Infinity, Infinity]
    const max: V3 = [-Infinity, -Infinity, -Infinity]
    for (const q of pts) for (let i = 0; i < 3; i++) (min[i] = Math.min(min[i]!, q[i]!)), (max[i] = Math.max(max[i]!, q[i]! + (i === 1 ? HEADROOM : 0)))
    const box: Box3 = { min, max }
    parts.forEach((o, j) => {
      if (o === p || boxGap(box, bounds[j]!) > BODY_CLEAR + 0.1) return
      for (const q of pts) {
        for (const h of HS) {
          const at: V3 = [q[0], q[1] + h, q[2]]
          if (walkerDist(o, at, q[1]) < BODY_CLEAR) {
            out.push(`headroom: ${p.kind} ${p.id}'s path is blocked by ${o.kind} ${o.id} ${h.toFixed(1)} m over its floor at ${fmt(at)}`)
            return
          }
        }
      }
    })
  }
  return out
}

/** the handrails' heights over a flight's treads (the massing's RAIL_TOP and mid-rail) */
const STAIR_RAILS = [0.55, 1.1]

/**
 * The handrail problems: a railed flight's rails (up each side, at STAIR_RAILS over its treads' line, away from its ends
 * where they meet the decks' railings) run through another part: into a solid, through a lattice's face (a lattice the
 * flight climbs inside counts only at its faces; any other, a leg or a girder, is solid through), a member, a pipe or
 * another flight.
 */
function stairRailProblems(parts: Part[], bounds: Box3[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (p.kind !== 'stair' || p.rails === false) continue
    const d2: V2 = [p.to[0] - p.from[0], p.to[2] - p.from[2]]
    const l = Math.hypot(...d2)
    const side: V2 = [-d2[1] / l, d2[0] / l]
    const pts: V3[] = []
    const len = Math.hypot(l, p.to[1] - p.from[1])
    for (let t = 0.3; t <= len - 0.3 + 1e-6; t += 0.05) {
      const f = t / len
      for (const s of [-1, 1])
        for (const h of STAIR_RAILS) pts.push([p.from[0] + d2[0] * f + side[0] * s * (p.width / 2), p.from[1] + (p.to[1] - p.from[1]) * f + h, p.from[2] + d2[1] * f + side[1] * s * (p.width / 2)])
    }
    const mid = lerp3(p.from, p.to, 0.5)
    const box: Box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    for (const q of pts) for (let i = 0; i < 3; i++) (box.min[i] = Math.min(box.min[i]!, q[i]!)), (box.max[i] = Math.max(box.max[i]!, q[i]!))
    parts.forEach((o, j) => {
      if (o === p || boxGap(box, bounds[j]!) > 0.1 || ['sign', 'flags', 'slope'].includes(o.kind)) return
      const inside = o.kind === 'truss' && obbDist(memberBox(o.from, o.to, o.width, o.depth, o.yaw), mid) === 0
      const hit = (q: V3) => {
        // (a lattice climbed inside, or a room: only their faces and walls, above the treads there)
        if (o.kind === 'truss') return inside ? latticeDist(o, q, q[1] - 1.1) < 0.05 : obbDist(memberBox(o.from, o.to, o.width, o.depth, o.yaw), q) < 0.05
        if (o.kind === 'hall' && ((o.base ?? 0) > 0.05 || o.doors?.length)) return hallWallDist(o, q) < 0.05
        if (['beam', 'pipe', 'stair', 'rock', 'canopy'].includes(o.kind)) return distanceTo(o, q) < 0.05
        return depthIn(o, q) > 0.03
      }
      const q = pts.find(hit)
      if (q) out.push(`stair-rail: ${p.id}'s handrail runs through ${o.kind} ${o.id} at ${fmt(q)}`)
    })
  }
  return out
}

/**
 * The rail-join problems. Every railed flight's handrail (both sides, both ends) ends at a post: its own, or a deck's.
 * Where it ends on a railed deck (at the deck's level, on or in its outline) it ends on the deck's edge (not short of
 * it, not out over the deck), and the deck's nearest post (its railing's corner or end) stands where the handrail ends
 * (or its level return does) within POST_JOIN, over the same floor, so the top rails meet at the same height; a deck
 * with no post within a metre there has no railing to meet. A walkway's side rails end in the posts of the decks at its
 * open ends the same way.
 */
function railJoinProblems(parts: Part[]): string[] {
  const out: string[] = []
  const railed = parts.filter((d): d is Deck => d.kind === 'deck' && d.rails !== false)
  const postsOf = (d: Deck) => cornerPosts(d).map((i) => d.outline[i]!)
  /** the deck railing at q's level whose outline q lies on or in, and how far its nearest post is */
  const meet = (q: V3, self?: Deck) => {
    for (const d of railed) {
      if (d === self || Math.abs(d.y - q[1]) > 0.03) continue
      const edge = polyDist(d.outline, q[0], q[2])
      if (edge > 0.05) continue
      const post = Math.min(...postsOf(d).map((c) => Math.hypot(c[0] - q[0], c[1] - q[2])))
      return { d, edge, post }
    }
    return null
  }
  // (the posts the flights stand themselves: one may carry the handrail ends of two flights side by side)
  const own = parts.flatMap((p) => (p.kind === 'stair' ? (p.handrails ?? []).flatMap((h) => h.posts.filter((q): q is V3 => !!q)) : []))
  const carried = (q: V3) => own.some((o) => Math.abs(o[1] - q[1]) < 0.02 && Math.hypot(o[0] - q[0], o[2] - q[2]) <= 0.06)
  for (const p of parts) {
    if (p.kind !== 'stair' || p.rails === false) continue
    if (!p.handrails) {
      out.push(`rail-join: ${p.id} has no handrails worked out`)
      continue
    }
    p.handrails.forEach((h, k) => {
      ;(['foot', 'head'] as const).forEach((end, e) => {
        const at = h[end]
        const ret = h.returns[e]
        const m = meet(at)
        if (!m) {
          if (!h.posts[e] && !carried(at)) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends at its ${end} ${fmt(at)} on no post`)
          return
        }
        if (Math.abs(m.edge) > POST_JOIN) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends ${Math.abs(m.edge).toFixed(2)} m ${m.edge < 0 ? 'in over' : 'short of'} ${m.d.id}'s edge at its ${end} ${fmt(at)}`)
        const to = ret ?? at
        const post = Math.min(...postsOf(m.d).map((c) => Math.hypot(c[0] - to[0], c[1] - to[2])))
        if (post <= 1 && post > POST_JOIN) out.push(`rail-join: ${p.id}'s handrail ${k + 1} misses ${m.d.id}'s post by ${post.toFixed(2)} m at its ${end} ${fmt(to)}`)
        if (post > 1 && !h.posts[e] && !ret && !carried(at)) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends at its ${end} ${fmt(at)} on no post`)
        if (ret && Math.hypot(ret[0] - at[0], ret[2] - at[2]) > RETURN_REACH + 1e-6) out.push(`rail-join: ${p.id}'s handrail ${k + 1} returns ${Math.hypot(ret[0] - at[0], ret[2] - at[2]).toFixed(2)} m at its ${end}`)
      })
    })
  }
  for (const w of railed) {
    if (!WALKWAY.test(w.id) || !Array.isArray(w.rails)) continue
    const n = w.outline.length
    for (let i = 0; i < n; i++) {
      if (w.rails[i]) continue
      for (const q of [w.outline[i]!, w.outline[(i + 1) % n]!]) {
        const m = meet([q[0], w.y, q[1]], w)
        if (m && m.post <= 1 && m.post > POST_JOIN) out.push(`rail-join: ${w.id}'s side rail misses ${m.d.id}'s post by ${m.post.toFixed(2)} m at ${fmt([q[0], w.y, q[1]])}`)
      }
    }
  }
  return out
}

/** the solid kinds that must rest on something reaching lower */
const RESTING: Kind[] = ['vessel', 'deck', 'box', 'hall', 'canopy', 'disc', 'slope', 'wall', 'rock']
/** what a truss's or a beam's end may meet */
const END_ON: Kind[] = ['deck', 'truss', 'beam', 'vessel', 'box', 'hall', 'wall']

let cache: { parts: Part[]; out: string[] } | undefined

/**
 * The blueprint's problems, each prefixed with its check: missing groups or parts, duplicate ids, parts outside the
 * site or under the ground, and the connection checks above (support, rests, pipe-end, stair-end, member-end,
 * walkway, sign, flags, hut, clip), and the walker's headroom over every flight, walkway and landing.
 */
export function checkBlueprint(parts: Part[]): string[] {
  if (cache?.parts === parts) return cache.out
  const out: string[] = []
  const ids = new Set<string>()
  for (const p of parts) {
    if (ids.has(p.id)) out.push(`id: duplicate ${p.id}`)
    ids.add(p.id)
  }
  for (const g of ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'] as const) if (!parts.some((p) => p.group === g)) out.push(`group: ${g} (${GROUPS[g]}) is missing`)
  for (const id of REQUIRED) if (!ids.has(id)) out.push(`part: ${id} is missing`)
  const bounds = parts.map(boundsOf)
  const grounded = bounds.map((b) => b.min[1] <= 0.05)
  parts.forEach((p, i) => {
    const b = bounds[i]!
    if (Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]), Math.abs(b.min[2]), Math.abs(b.max[2])) > 80) out.push(`site: ${p.id} leaves the ±80 m site`)
    if (b.min[1] < -0.05) out.push(`site: ${p.id} goes below the ground (${b.min[1].toFixed(2)})`)
  })

  // the contact graph
  const touch: number[][] = parts.map(() => [])
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      if (gapBetween(parts[i]!, bounds[i]!, parts[j]!, bounds[j]!) <= TOL) {
        touch[i]!.push(j)
        touch[j]!.push(i)
      }
    }
  }
  // support: a chain of touching parts down to the ground
  const reached = grounded.slice()
  const queue = parts.map((_, i) => i).filter((i) => grounded[i])
  while (queue.length) for (const j of touch[queue.pop()!]!) if (!reached[j]) (reached[j] = true), queue.push(j)
  parts.forEach((p, i) => {
    if (!reached[i]) out.push(`support: ${p.id} isn't connected to the ground${touch[i]!.length ? ` (it touches only ${touch[i]!.map((j) => parts[j]!.id).join(', ')})` : ' (it touches nothing)'}`)
  })
  // rests: the solid kinds sit on something reaching lower
  parts.forEach((p, i) => {
    if (!RESTING.includes(p.kind) || grounded[i]) return
    const under = touch[i]!.filter((j) => !['sign', 'flags', 'stair'].includes(parts[j]!.kind) && bounds[j]!.min[1] < bounds[i]!.min[1] - 0.05)
    if (!under.length) out.push(`rests: ${p.kind} ${p.id} (foot ${bounds[i]!.min[1].toFixed(1)} m up) rests on nothing${touch[i]!.length ? ` (it touches ${touch[i]!.map((j) => parts[j]!.id).join(', ')})` : ''}`)
  })

  const nearest = (q: V3, kinds: Kind[], self: Part) => {
    let best = Infinity
    let who = ''
    for (const o of parts) {
      if (o === self || !kinds.includes(o.kind)) continue
      const d = distanceTo(o, q)
      if (d < best) [best, who] = [d, o.id]
    }
    return { d: best, who }
  }
  for (const p of parts) {
    // pipe ends on or in a vessel, a deck or a pipe
    if (p.kind === 'pipe' && !p.closed) {
      for (const [end, q] of [['start', p.points[0]!], ['end', p.points[p.points.length - 1]!]] as const) {
        const n = nearest(q, ['vessel', 'deck', 'pipe'], p)
        if (n.d > TOL) out.push(`pipe-end: ${p.id}'s ${end} ${fmt(q)} is ${n.d.toFixed(2)} m off a vessel, deck or pipe (nearest ${n.who})`)
      }
    }
    // stair ends on a deck at its level, or the ground
    if (p.kind === 'stair') {
      for (const [end, q] of [['foot', p.from], ['head', p.to]] as const) {
        if (q[1] <= 0.25) continue
        let best = Infinity
        let who = ''
        for (const o of parts) {
          if (o.kind !== 'deck') continue
          const d = Math.hypot(Math.max(0, polyDist(o.outline, q[0], q[2])), Math.abs(o.y - q[1]))
          if (d < best) [best, who] = [d, o.id]
        }
        if (best > 0.3) out.push(`stair-end: ${p.id}'s ${end} ${fmt(q)} lands on no deck (nearest ${who}, ${best.toFixed(2)} m off)`)
      }
    }
    // a truss's or a beam's ends meet something (its end face: the centre and the section's corners)
    if (p.kind === 'truss' || p.kind === 'beam') {
      const { w, n } = memberAxes(p.from, p.to, p.yaw)
      const kinds: Kind[] = p.id.startsWith('catwalk') ? ['deck'] : END_ON
      for (const [end, e] of [['from', p.from], ['to', p.to]] as const) {
        const face = [e, ...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]].map(([i, j]) => add(add(e, w, (i! * p.width) / 2), n, (j! * p.depth) / 2))]
        if (face.some((q) => q[1] <= 0.05)) continue
        let best = { d: Infinity, who: '' }
        for (const q of face) {
          const m = nearest(q, kinds, p)
          if (m.d < best.d) best = m
        }
        if (best.d > TOL) out.push(`member-end: ${p.kind} ${p.id}'s ${end} end ${fmt(e)} meets no ${kinds.join('/')} (nearest ${best.who}, ${best.d.toFixed(2)} m off)`)
      }
    }
    // the walkways' open (unrailed) ends meet decks
    if (p.kind === 'deck' && /catwalk|bridge|walk/.test(p.id) && Array.isArray(p.rails)) {
      p.outline.forEach(([x0, z0], k) => {
        if ((p.rails as boolean[])[k]) return
        const [x1, z1] = p.outline[(k + 1) % p.outline.length]!
        for (const t of [0.15, 0.5, 0.85]) {
          const q: V3 = [x0 + (x1 - x0) * t, p.y - p.thick / 2, z0 + (z1 - z0) * t]
          const m = nearest(q, ['deck'], p)
          if (m.d > TOL) {
            out.push(`walkway: ${p.id}'s open edge ${k} at ${fmt(q)} meets no deck (nearest ${m.who}, ${m.d.toFixed(2)} m off)`)
            break
          }
        }
      })
    }
    // a sign's back flush on a wall
    if (p.kind === 'sign') {
      const b = signOBB(p)
      const back = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => add(add(p.at, b.ax[0], i! * b.h[0]), b.ax[1], j! * b.h[1]))
      const worst = Math.max(...back.map((q) => nearest(add(q, b.ax[2], -0.02), ['box', 'hall', 'vessel', 'wall'], p).d))
      if (worst > 0.03) out.push(`sign: ${p.id}'s back stands ${worst.toFixed(2)} m off the wall`)
    }
    // the banners' rod within bracket reach of a wall
    if (p.kind === 'flags') {
      for (const q of [p.from, p.to]) {
        const m = nearest(q, ['box', 'hall', 'wall'], p)
        if (m.d > 0.35) out.push(`flags: ${p.id}'s rod at ${fmt(q)} is ${m.d.toFixed(2)} m from a wall (nearest ${m.who})`)
      }
    }
    // a hut's floor on a deck
    if (p.kind === 'hall' && (p.base ?? 0) > 0.05) {
      for (const [x, z] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const q = hallW(p, (x * p.width) / 2, -0.02, (z * p.length) / 2)
        const m = nearest(q, ['deck'], p)
        if (m.d > TOL) {
          out.push(`hut: ${p.id}'s floor at ${fmt(q)} overhangs its deck (nearest ${m.who}, ${m.d.toFixed(2)} m off)`)
          break
        }
      }
    }
  }

  // a planted slope stays above the ground to its edge, and each hole is filled by the round thing it's cut for
  for (const p of parts) {
    if (p.kind !== 'slope') continue
    const low = Math.min(...p.outline.map(([x, z]) => planeY(p.plane, x, z)))
    if (low < 0.25) out.push(`slope: ${p.id}'s plane dips to ${low.toFixed(2)} m at its edge`)
    for (const h of p.holes) {
      const ring = Array.from({ length: 16 }, (_, k): V3 => {
        const [x, z] = [h.at[0] + h.r * Math.cos((k / 16) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 16) * Math.PI * 2)]
        return [x, Math.max(0.05, planeY(p.plane, x, z)) / 2, z]
      })
      const fill = Math.min(...parts.filter((o) => o.kind === 'vessel' || o.kind === 'disc').map((o) => Math.max(...ring.map((q) => distanceTo(o, q)))))
      if (fill > TOL) out.push(`slope: ${p.id}'s hole at (${h.at.join(', ')}) leaves a ${fill.toFixed(2)} m gap round what fills it`)
    }
  }

  // clipping: a linear part running through a solid (or a pipe through a lattice's chords) away from its own ends
  const SOLID: Kind[] = ['vessel', 'box', 'hall', 'deck', 'wall', 'disc', 'sign']
  const crossing = (a: Part, b: Part) => CROSSINGS.some(([x, y]) => (x.test(a.id) && y.test(b.id)) || (x.test(b.id) && y.test(a.id)))
  parts.forEach((p, i) => {
    // the linear pieces, each with the two points it's meant to land at (kept clear of by a metre or two)
    let pieces: { s: Seg; ends: V3[] }[]
    // a lattice's chords clip only when their axis runs inside a solid (they may lie along what they carry); the rest
    // clip when their surface cuts into one
    if (p.kind === 'pipe') {
      const segs = segsOf(p)
      const ends = p.closed ? [] : [p.points[0]!, p.points[p.points.length - 1]!]
      pieces = segs.map((s) => ({ s, ends }))
    } else if (p.kind === 'stair') pieces = [{ s: { a: p.from, b: p.to, r: 0.3 }, ends: [p.from, p.to] }]
    else if (p.kind === 'beam') pieces = [{ s: { a: p.from, b: p.to, r: Math.min(p.width, p.depth) / 2 }, ends: [p.from, p.to] }]
    else if (p.kind === 'truss') pieces = segsOf(p).slice(0, 4).map((s) => ({ s, ends: [s.a, s.b] }))
    else return
    parts.forEach((o, j) => {
      if (i === j || crossing(p, o)) return
      const chords = p.kind === 'pipe' && o.kind === 'truss'
      if (!chords && !SOLID.includes(o.kind)) return
      if (boxGap(bounds[i]!, bounds[j]!) > 0) return
      for (const { s, ends } of pieces) {
        const skip = Math.max(1, 2 * s.r)
        const keep = (q: V3) => ends.every((e) => Math.hypot(...sub3(q, e)) > skip)
        let hit: V3 | undefined
        const probe = (target: Part, b: Box3) => {
          if (p.kind === 'truss' && !chords) {
            // sample the chord's axis for its deepest point inside the solid, away from its ends
            const L = Math.hypot(...sub3(s.b, s.a))
            const n = Math.max(1, Math.ceil(L / 0.2))
            for (let k = 0; k <= n; k++) {
              const q = lerp3(s.a, s.b, k / n)
              if (q[0] < b.min[0] - 0.2 || q[0] > b.max[0] + 0.2 || q[1] < b.min[1] - 0.2 || q[1] > b.max[1] + 0.2 || q[2] < b.min[2] - 0.2 || q[2] > b.max[2] + 0.2) continue
              if (keep(q) && depthIn(target, q) > 0.05) return q
            }
            return undefined
          }
          for (const cut of [0, skip]) {
            const g = segGap(target, b, s, ends.length ? cut : 0)
            if (g.gap < -0.05 && keep(g.at)) return g.at
          }
          return undefined
        }
        if (chords) {
          for (const c of segsOf(o).slice(0, 4)) hit ??= probe({ kind: 'pipe', id: '', group: 'P1', role: 'steel', r: c.r, points: [c.a, c.b] }, bounds[j]!)
        } else hit = probe(o, bounds[j]!)
        if (hit) {
          out.push(`clip: ${p.kind} ${p.id} runs through ${o.kind} ${o.id} at ${fmt(hit)}`)
          break
        }
      }
    })
  })
  // stair-rail: a flight's handrails (both sides, top rail and mid-rail) clear of every other part along the flight
  out.push(...stairRailProblems(parts, bounds))
  // rail-join: the railings meet post to post
  out.push(...railJoinProblems(parts))
  // headroom: every flight, walkway and landing clear from its floor to HEADROOM
  out.push(...headroomProblems(parts, bounds))
  cache = { parts, out }
  return out
}
