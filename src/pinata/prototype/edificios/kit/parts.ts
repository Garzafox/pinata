// PROTOTYPE — the building kit's vocabulary (docs/pinata-buildings.md §3.1, §3.3): the part kinds every blueprint is
// written in (plain, typed data, no three.js), the material roles a style paints, and the small vector and member
// helpers the blueprints, the massing, the far version, the walk colliders and the check share. Metres; a building's
// origin is its OSM footprint's centroid, ground at y = 0, north −z, east +x.
//
// Conventions a style relies on: a vessel's `bands` are heights from its `at`, like its profile; a sign's `at` is the
// centre of its back, flush on the wall, the board standing out along its facing; the banners' rod runs 0.12 m proud
// of the wall, so a style's brackets reach back to it. A railed deck whose id says catwalk, bridge or walk is a
// walkway (./passes.ts WALKWAY); a deck whose id says landing is a stair landing (the check's headroom); a canopy whose
// id starts with pergola is drawn slatted (./massing.ts); a raised hall whose id says canopy is an overhang carried by
// the block it laps onto, not a hut on a deck (./check.ts OVERHANG).

/** a part's group: the building's own names for its parts' groups (Horno 3's P1…P9), declared in its blueprint's spec */
export type Group = string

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
  /** a finer tint than its role, for the massing (a CSS colour): terracotta roof sheets and brick walls both 'rust', dark
   *  curtain glass and water both 'glass'. Only the pieces drawn in the part's own role take it; a style may ignore it,
   *  and the landmark effects still read the role */
  paint?: string
  /** polished (0…1, with a paint): mirror steel. The massing draws it glossy, a white glint of this strength on each
   *  facet the sun catches and its shade lifted by as much, so a mirror never reads murky in card */
  shine?: number
}

/** a round (or polygonal) body of revolution: shell, stoves, dust catcher, silos, stacks, cups; profile = [radius, y] from `at`, bands = heights from `at`.
 *  `axis` (a unit vector, default straight up) lays it over: the profile's y then runs along it from `at` (a tube lying
 *  on the ground, a stone disc standing on its edge); `yaw` still turns its sides about that axis */
export interface Vessel extends Base<'vessel'> {
  at: V3; profile: [number, number][]; sides?: number; yaw?: number; bands?: number[]; axis?: V3
  /** every other course turned half a side, so its faces are triangles: a geodesic sphere's facets (the massing) */
  stagger?: boolean
  /** only the wedge between these two angles (rad, a0 < a1, at most π apart; upright vessels only): a fan's lathe, its
   *  profile closed to the axis by a flat face at each end. An angle a points along (sin a, cos a) in (x, z), like
   *  three's lathe, before `yaw` turns it; `sides` then counts the facets across the wedge (the Auditorio's fan) */
  sweep?: [number, number]
}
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
/** a gabled shed on a rectangle (length along its yaw's z): walls to eaves, roof to ridge, optionally a clerestory tier.
 *  `section` gives it any cross-section instead (an industrial shed's lopsided gable: [x across, y up] from its floor,
 *  a closed outline standing on y 0 within ±width/2); then `eaves` is its lowest eave and `ridge` its top, and it has
 *  no doors */
export interface Hall extends Base<'hall'> {
  at: V2; base?: number; yaw: number; length: number; width: number; eaves: number; ridge: number
  /** the shed's own cross-section, [x across, y up] (replaces the gable and the clerestory) */
  section?: V2[]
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
/** a barrel vault springing from the ground (the Arena's roof): its axis runs along its yaw's z, like a hall's length
 *  (yaw as a hall's, at the centre of its plan), its section a circular arch `span` wide at the ground rising to `rise`
 *  (the shell's outer crown), the shell `thick` thick. Each end's arch leans out by `lean` at the crown, its crown at
 *  ±length/2 and its feet at ±(length/2 − lean); the glazed end walls stand `setback` in from the feet, under the arch.
 *  `ribs` arches stand proud across it, evenly spaced between the feet. The shell's outside and ribs are drawn in its
 *  role, the ends' fascia and the soffit over the glass 'white', the end walls 'glass' */
export interface Vault extends Base<'vault'> {
  at: V2; yaw: number; length: number; span: number; rise: number; thick: number; lean: number; setback: number; ribs: number
  /** only the arch's +x half, a quarter barrel: its crown stands on the vault's middle line (x = 0) against a wall it
   *  leans on (set a little into it: no face is drawn there), the shell springing from the ground at x = +span/2 (the
   *  Auditorio's wings) */
  half?: boolean
}

export type Part = Vessel | Pipe | Truss | Beam | Deck | Stair | Box | Hall | Disc | Slope | Wall | Canopy | Sign | Flags | Rock | Vault
export type Kind = Part['kind']

/** the height of a railing's top rail and its mid-rail over its floor (decks and flights alike) */
export const RAIL_TOP = 1.1
export const RAIL_MID = 0.55

/** a sign board is SIGN_DEPTH deep, standing out from its back (`at`, on the wall) toward its facing */
export const SIGN_DEPTH = 0.25

// ── vectors and members ─────────────────────────────────────────────────────────────────────────────────────────

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm3 = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/** a member's frame from → to, as the massing builds it: along, across (level, or turned by yaw when vertical), the other way */
export function memberAxes(from: V3, to: V3, yaw = 0) {
  const d = sub3(to, from)
  const len = Math.hypot(d[0], d[1], d[2])
  const a: V3 = [d[0] / len, d[1] / len, d[2] / len]
  const w: V3 = Math.abs(a[1]) > 0.985 ? [Math.cos(yaw), 0, -Math.sin(yaw)] : norm3(cross3(a, [0, 1, 0]))
  const n = norm3(cross3(w, a))
  return { a, w, n, len }
}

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
