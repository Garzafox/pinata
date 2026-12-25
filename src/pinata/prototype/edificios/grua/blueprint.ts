// PROTOTYPE — the Grúa Portal (Valor Histórico #14): the steel gantry crane on display on its plaza south of Horno 3, by
// gate A7: plain, typed data (no three.js), every part of docs/reference/places/fundidora/grua-anatomy.md at real scale
// for its styles to build on. Its plaza is walkable and both its stairs are climbable (the user), the south-east one
// to the girder's underside (the ladder on up isn't), the north-east one to its platform. Metres; the origin is ./info.ts ORIGIN (the crane's centre, park (236.0, 618.0)), ground at y = 0,
// north −z, east +x; the crane is laid out in its own frame (info `at3`: u along the girder toward the north end, v
// across it toward the east side).
//
// ORIENTATION, and the evidence for it
// - THE GIRDER runs along OSM's long sides (way 1262980996, 62.5 m at bearing 353.5°): the satellite shows the rust
//   lattice 62 m long, the same bearing as the plaza's edges, and the Commons photo w01 (looking north-north-west up
//   the plaza from the loop south-east of it, Horno 3's furnace and stoves behind) shows it receding up the plaza. It's two side lattice
//   girders 4 m deep, 9.2 m apart, lying 13.5–17.5 m up (w01: the near leg is ~13 m against the visitor beside it).
//   The grated walkway runs INSIDE the girder, a handrail's height under the side girders' top chords, between them:
//   nothing stands over the top chords (w01's near end: a plain box, its X-braced end frame's top beam the highest
//   member, the grating seen from below just under it), so the top chords and the end frames' top beams are the
//   walkway's handrails (round 3, from the user's mark on w01: round 1 had railings on posts over the girder).
// - THE LEGS: two portal frames, each a tapered lattice leg under each side girder (w01: wide at the girder, narrowing
//   to a concrete pad), each foot on a wheel truck on a concrete pad, a low lattice tie across between each frame's two
//   trucks. Round 3 (the user's mark on w01: "the leg frame drops from the girder's end all the way to the ground"):
//   the NORTH frame stands AT THE GIRDER'S NORTH END, its legs' outer chords under the end frame, no overhang (w01: the
//   far leg's north chord drops straight from the end to its pad, the north-east leg's truck under the end's railed
//   platform; w02, taken from just outside that frame looking south to gate A7's canopy: its legs at the photo's edges,
//   its sill tie across the foreground). The SOUTH frame stands ~15 m in from the south end, which overhangs (w01's
//   long overhang toward the camera; w02: the girder running on ~14 m past the far frame; w04, from the loop: the south
//   end hanging in the air, no legs under it; the satellite's change at u ≈ −16). The end legs' knee braces only on
//   their inner side (their outer chord stands under the girder's end). Round 1 had both frames 15.5 m in.
// - THE TROLLEY (the crab) hangs between the side girders' bottoms just north of the south frame, its grab bucket
//   below it (w01: the bucket hangs beside the cab's platform; w02: the crab dark near the far frame); the operator's
//   platform with railings hangs off the south-east leg's inner side under the girder (w01), its cab on it.
// - THE NORTH-EAST PLATFORM (the user said yes to it, after round 3): a small railed platform off the north-east leg's
//   inner (west) face at the girder's north end, 10.6 m up (w01: under the end, a little past the end frame, nothing
//   standing out east of the leg; w02, from just north of the frame: off its east leg's inner side, like the cab's
//   off the south-east leg), a flight from it down south along the leg's face to a landing at the leg's south chord,
//   7.1 m up (w01, seen through the leg); the flights below that, hidden behind the north-west leg and the trees in
//   w01, are taken as the south-east stair's zig-zag (a stair has to reach the ground): three flights.
// - THE STAIR: a zig-zag of four steep flights up the south-east leg's east face, landing by landing, to a platform at
//   the girder's underside, and a ladder from there up the side girder to the walkway (w03, from the south-east, on
//   the loop: the zig-zag on the near (south) frame's east face, the platform under the girder; round 3 re-read its
//   viewpoint, Horno 3's skip bridge rising to the right, i.e. north, so the near frame is the south one).
// - THE PLAZA (G2): OSM's pedestrian area (way 1262980997, park.json's `plaza` area, which the satellite matches), its
//   south edge run out to the park loop's north kerb (park.json path 11, centreline less 2 m: the satellite's paving
//   meets the road there), its north edge 11 m on along the crane so the north leg frame's pads stand on it (w01); the
//   long retaining wall along its west side and the long low bench along its east side (the satellite's two light
//   strips).
// - Not here: the grab bucket under the trolley (it would end in the air: a style may hang it from the crab); the small
//   machinery pieces and the lamps on the plaza (props, later); the trees; gate A7 (accesos).
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: the legs carry the girder (each leg's top under a side
// girder, its foot on its truck), the frames stand where the photos put them (the north one at the girder's end), no
// two solids' faces flush in one plane, and the plaza meets the loop's kerb and keeps off Horno 3's paving.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { boxOBB, memberBox, obbDist, polyDist } from '../kit/geometry'
import type { Beam, Box, Deck, Group, Part, Role, Stair, Truss, V2, V3, Wall } from '../kit/parts'
import { FOOTPRINT, ORIGIN, YAW_U, at, at3, park, uv } from './info'

/** the landmark's groups (the anatomy's parts) */
export type GruaGroup = 'G1' | 'G2'
export const GROUPS: Record<GruaGroup, string> = {
  G1: 'the gantry crane: its girder and walkway, its four legs on their trucks and pads, the ties, the trolley, the operator\'s platform and cab, the stair and ladder, the north-east leg\'s railed platform and its stair',
  G2: 'its plaza: the paving out to the loop\'s kerb, the west retaining wall, the east bench',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the girder: half its length, its side girders' centres either side of the axis, their width and depth, its middle's
 *  height, and its bottom and top */
const HALF = 31.25
const SIDE = 4.6
const SIDE_W = 0.8
const DEPTH = 4
const GY = 15.5
const BOTTOM = GY - DEPTH / 2
const TOP = GY + DEPTH / 2
/** the walkway deck inside the girder: 0.1 thick, between the side girders (8 cm off their inner faces, so its edge
 *  frame doesn't lie flush with their members), its top a handrail's height (1.1 m) under their top chords, its ends 3 cm
 *  short of the end frames' inner faces */
const DECK_Y = TOP - 1.1
const INSIDE = SIDE - SIDE_W / 2
/** the end frames: X-braced lattices across each end of the girder, between the side girders, its full depth */
const END_W = 0.4
/** the leg frames: u from the centre (the south frame inset, the north one at the girder's end: its legs' outer
 *  faces 0.1 m inside the end), each leg's width along u and depth across, its truck and pad */
const LEG_W = 4.4
const LEG_S = -16.5
const LEG_N = HALF - LEG_W / 2 - 0.1
const LEG_D = 1
const TRUCK = { l: 3.6, h: 1, w: 1.2 }
const PAD = { l: 4.4, h: 0.4, w: 1.6 }
const FOOT = PAD.h + TRUCK.h
/** the knee braces: from each leg's side at KNEE_Y up to the girder, KNEE_OUT along u from the leg's middle */
const KNEE_Y = 9
const KNEE_OUT = 5
/** the trolley between the side girders' bottoms, its u: just north of the south frame, clear of the cab's platform */
const TROLLEY = { u: LEG_S + 7, l: 3, h: 1.4 }
/** the operator's platform off the south-east leg's inner side, its cab */
const CAB = { u0: LEG_S + 1.6, u1: LEG_S + 5, v0: 1.5, y: 11 }
/** the stairs' common shape: two lines of flights 0.84 and 1.74 m out from the leg's face, landings 6 cm off the face
 *  and 2.19 m out from it, each 1.2 m along u, the flights 3.6 m along u (u ± inner); the south-east leg's up its east
 *  face, four flights */
const STAIR = { u: LEG_S, flights: 4, lines: [0.84, 1.74], w: 0.8, land: 1.2, inner: 1.8, out: 2.19 }
/** the north-east leg's railed platform (w01, w02) and its stair, flight by flight, on the leg's INNER (west) face
 *  (w01 from the south-east: nothing stands out east of that leg, the flight seen through it; w02 from the north: the
 *  platform off the east leg's inner side, like the cab's off the south-east leg's). The platform is the top landing, at
 *  the north end, u 30.2–31.8 (0.55 m past the girder's end: w01 shows it a little past the end frame); its height read
 *  off w01 against the leg (truck top to girder bottom): the deck at 0.76 of it, 10.6 m, the landing under it at 0.47,
 *  7.1 m by the leg's south chord (three equal rises give 7.07). Each flight's u at its foot and its head, and each
 *  landing's length along u at the end it reaches: the top flight from that landing north up to the platform; the
 *  middle one from a landing at 3.53 m over the north sill tie south up to it (48°); the bottom one from the paving
 *  well south of the leg north up to that landing (34°), long and low so a body climbing it is well over the sill
 *  tie where it crosses it (flightsClear; round 3's zig-zag crossed it ~1.8 m up and the walker stalled at it). Every
 *  landing takes in one of the leg's chords (its bracket's) */
const NE = { y: 10.6, flights: [[25.0, 30.0], [30.0, 26.8], [26.8, 30.2]] as [number, number][], lands: [1.6, 1.2, 1.6] }
/** paving tops (10 cm over the ground) */
const PAVE = 0.1

/** the massing's tints */
const PAINT = {
  /** the crane's rust-red steel (w01), its darker trucks, the walkway's grating */
  crane: '#8a4a32',
  truck: '#4a3a33',
  grating: '#7d5a48',
  cab: '#6d4b3c',
  /** the plaza's pale concrete, the wall's and the bench's */
  plaza: '#d6d0c4',
  wall: '#c9c2b4',
} as const
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box in the crane's frame over u0…u1, v0…v1, from y0 up h */
const block = (id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box =>
  ({ kind: 'box', id, group, role, at: at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, h, v1 - v0], yaw: YAW_U })
/** a rectangle in the crane's frame, as a plan outline */
const rect = (u0: number, u1: number, v0: number, v1: number): V2[] => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
/** a deck in the crane's frame: its top at y */
const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean): Deck => ({ kind: 'deck', id, group, role, y, thick, rails, outline })
const beam = (id: string, from: V3, to: V3, width: number, depth: number, yaw?: number): Beam =>
  paint({ kind: 'beam', id, group: 'G1', role: 'rust', from, to, width, depth, ...(yaw === undefined ? {} : { yaw }) }, PAINT.crane)
const truss = (id: string, from: V3, to: V3, width: number, depth: number, yaw?: number): Truss =>
  paint({ kind: 'truss', id, group: 'G1', role: 'rust', from, to, width, depth, ...(yaw === undefined ? {} : { yaw }) }, PAINT.crane)

/** the legs, by name: [u, side (−1 west, +1 east)] */
const LEGS: [string, number, number][] = [['sw', LEG_S, -1], ['se', LEG_S, 1], ['nw', LEG_N, -1], ['ne', LEG_N, 1]]
/** the frames, by name: [u, does it stand at the girder's end] */
const FRAMES: [string, number, boolean][] = [['s', LEG_S, false], ['n', LEG_N, true]]

// ── G1 · the crane ────────────────────────────────────────────────────────────────────────────────────────────────

function crane(): Part[] {
  const out: Part[] = []
  // the girder: two side lattice girders end to end, an X-braced end frame across each end between them, the grated
  // walkway inside between them (its handrails their top chords and the end frames' top beams), the ties across their
  // bottoms over each leg frame and in the middle
  for (const [k, s] of [['w', -1], ['e', 1]] as const) out.push(truss(`girder-${k}`, at3(-HALF, GY, s * SIDE), at3(HALF, GY, s * SIDE), SIDE_W, DEPTH))
  for (const [k, e] of [['s', -1], ['n', 1]] as const) {
    const u = e * (HALF - END_W / 2 - 0.09)
    out.push(truss(`end-frame-${k}`, at3(u, GY, -INSIDE), at3(u, GY, INSIDE), END_W, DEPTH))
  }
  const walkEnd = HALF - END_W - 0.12
  out.push(paint(deck('girder-deck', 'G1', 'rust', rect(-walkEnd, walkEnd, -INSIDE + 0.08, INSIDE - 0.08), DECK_Y, 0.1, false), PAINT.grating))
  for (const [k, u] of [['sl', LEG_S], ['m', 0], ['nl', LEG_N]] as const) {
    out.push(beam(`girder-tie-${k}`, at3(u, BOTTOM + 0.2, -INSIDE), at3(u, BOTTOM + 0.2, INSIDE), 0.4, 0.4))
  }
  // the legs: a lattice leg under each side girder, on its truck on its pad, its knee braces up to the girder either
  // side of it (an end frame's only on its inner side: its outer chord stands under the girder's end); a low lattice
  // tie across between each frame's two trucks
  for (const [k, u, s] of LEGS) {
    const v = s * SIDE
    out.push(
      paint(block(`pad-${k}`, 'G1', 'concrete', u - PAD.l / 2, u + PAD.l / 2, v - PAD.w / 2, v + PAD.w / 2, PAD.h), PAINT.wall),
      paint(block(`truck-${k}`, 'G1', 'steel', u - TRUCK.l / 2, u + TRUCK.l / 2, v - TRUCK.w / 2, v + TRUCK.w / 2, TRUCK.h, PAD.h), PAINT.truck),
      truss(`leg-${k}`, at3(u, FOOT, v), at3(u, BOTTOM, v), LEG_W, LEG_D, YAW_U),
    )
    const end = FRAMES.find(([, fu]) => fu === u)![2]
    for (const [d, sgn] of [['s', -1], ['n', 1]] as const) {
      if (end && Math.sign(u) === sgn) continue
      out.push(beam(`knee-${k}-${d}`, at3(u + sgn * LEG_W / 2, KNEE_Y, v), at3(u + sgn * KNEE_OUT, BOTTOM, v), 0.35, 0.35))
    }
  }
  for (const [k, u] of FRAMES) {
    const v = SIDE - TRUCK.w / 2
    out.push(truss(`sill-tie-${k}`, at3(u, PAD.h + TRUCK.h / 2 + 0.02, -v), at3(u, PAD.h + TRUCK.h / 2 + 0.02, v), 0.8, TRUCK.h))
  }
  // the trolley: across between the side girders, hung from their bottoms
  out.push(paint(beam('trolley', at3(TROLLEY.u, BOTTOM - TROLLEY.h / 2, -INSIDE), at3(TROLLEY.u, BOTTOM - TROLLEY.h / 2, INSIDE), TROLLEY.l, TROLLEY.h), PAINT.truck))
  // the operator's platform off the south-east leg's inner face, its cab on it, clear of the girder over it
  const legIn = SIDE - LEG_D / 2
  out.push(
    paint(deck('cab-deck', 'G1', 'rust', rect(CAB.u0, CAB.u1, CAB.v0, legIn), CAB.y, 0.2, true), PAINT.grating),
    paint(block('cab', 'G1', 'rust', CAB.u0 + 0.6, CAB.u0 + 3, CAB.v0 + 0.3, legIn - 0.5, 2.2, CAB.y), PAINT.cab),
  )
  const { u, inner, land } = STAIR
  const se = Array.from({ length: STAIR.flights }, (_, k): [number, number] => (k % 2 === 0 ? [u - inner, u + inner] : [u + inner, u - inner]))
  out.push(...stair('stair', 1, BOTTOM, se, se.map(() => land)), ...stair('ne-stair', -1, NE.y, NE.flights, NE.lands, 'ne-platform'))
  return out
}

/** a zig-zag up an east leg's face (`face` +1 its east face, −1 its inner, west face): its flights (u at the foot and
 *  the head of each), alternately north and south, in two lines (so no flight starts over the one below), equal rises
 *  to `top`, each landing (its length along u) on the leg's face at the end its flight reaches (`last`: the top one's
 *  id, if it isn't a landing like the others). The south-east leg's (w03): four flights up its east face, the top
 *  landing at the girder's underside, and a ladder from it up past the girder to the walkway's edge; the north-east
 *  leg's (w01, w02): three up its inner face, the top landing its railed platform */
function stair(pre: string, face: 1 | -1, top: number, flights: [number, number][], lands: number[], last?: string): Part[] {
  const out: Part[] = []
  const near = SIDE + face * (LEG_D / 2 + 0.06)
  const far = near + face * STAIR.out
  const [v0, v1] = [Math.min(near, far), Math.max(near, far)]
  const lines = STAIR.lines.map((d) => near + face * d)
  const rise = top / flights.length
  flights.forEach(([u0, u1], i) => {
    const k = i + 1
    const y = rise * k
    const l = lands[i]!
    const id = k === flights.length && last ? last : `${pre}-landing-${k}`
    const [a0, a1] = u1 > u0 ? [u1, u1 + l] : [u1 - l, u1]
    out.push(paint(deck(id, 'G1', 'rust', rect(a0, a1, v0, v1), y, 0.2, false), PAINT.grating))
    const line = lines[i % 2]!
    const from = at3(u0, k === 1 ? PAVE : rise * i, line)
    const to = at3(u1, y, line)
    const flight: Stair = { kind: 'stair', id: `${pre}-flight-${k}`, group: 'G1', role: 'rust', from, to, width: STAIR.w, rails: false }
    out.push(paint(flight, PAINT.crane))
  })
  if (pre !== 'stair') return out
  // the ladder: from the top landing (south end) up the east side girder's outer face, 7 cm off it, to its top chord
  // (the walkway's handrail: a style runs the stiles on over it and down onto the walkway)
  const { u, inner, land } = STAIR
  const lu = u - inner - land / 2
  const lv = SIDE + SIDE_W / 2 + 0.12
  out.push(beam('stair-ladder', at3(lu, BOTTOM, lv), at3(lu, TOP, lv), 0.5, 0.1, YAW_U))
  return out
}

// ── G2 · the plaza ────────────────────────────────────────────────────────────────────────────────────────────────

/** the park loop's centreline south of the plaza (park.json path 11, park x, z), its width 5 m: the plaza runs to its
 *  north kerb, the centreline less 2 m (half its width less 0.5) */
export const LOOP: [V2, V2] = [park([322.4, 663.3]), park([168.2, 680.5])]
const LOOP_KERB = 2
/** Horno 3's ground paving (horno3/blueprint.ts `plaza`, `east-plaza`, in park x, z from its hero's centroid (160, 550)):
 *  the plaza keeps off it */
export const HORNO3_PAVING: V2[][] = [
  ([[96, 587], [141, 587], [141.3, 585], [209.5, 578.5], [209, 610], [96, 610]] as V2[]).map(park),
  ([[207, 502], [223, 502], [223, 579], [207, 579]] as V2[]).map(park),
]

/** a wall in the crane's frame from (u0, v0) to (u1, v1) */
const wall = (id: string, from: V2, to: V2, height: number, thick: number): Wall =>
  paint({ kind: 'wall', id, group: 'G2', role: 'concrete', from, to, height, thick, rail: 0 }, PAINT.wall)

function plaza(): Part[] {
  const out: Part[] = [paint(deck('plaza', 'G2', 'concrete', FOOTPRINT as V2[], PAVE, PAVE, false), PAINT.plaza)]
  // the west retaining wall: 2 m in from the plaza's west edge (v −18.5), from its north end down to where the edge
  // turns south-east, then along that edge toward the kerb
  const [, vEdge] = uv(FOOTPRINT[0] as V2)
  const vW = vEdge + 2
  const turn = at(-22.5, vW)
  const bend = FOOTPRINT[5] as V2
  const kerb = FOOTPRINT[4] as V2
  const len = Math.hypot(kerb[0] - bend[0], kerb[1] - bend[1])
  const dir: V2 = [(kerb[0] - bend[0]) / len, (kerb[1] - bend[1]) / len]
  out.push(
    wall('west-wall', at(17, vW), turn, 0.9, 0.4),
    wall('west-wall-sw', [turn[0] + dir[0] * 0.2, turn[1] + dir[1] * 0.2], [turn[0] + dir[0] * 14, turn[1] + dir[1] * 14], 0.9, 0.4),
  )
  // the east bench: a long low concrete block along the plaza's east side (the satellite's strip, v 7.6…10)
  out.push(paint(block('east-bench', 'G2', 'concrete', -21.5, 21.5, 7.6, 10, 0.6), PAINT.wall))
  return out
}

export const PARTS: Part[] = [...crane(), ...plaza()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

/** legs: the legs carry the girder: each leg stands on its truck (its foot on the truck's top, over it in plan) and its
 *  top meets its side girder's bottom, within the girder's length (a leg moved off its girder or its truck is a crane
 *  that can't stand) */
export function legsCarry(parts: Part[]): string[] {
  const out: string[] = []
  const byId = new Map(parts.map((p) => [p.id, p]))
  for (const [k, , s] of LEGS) {
    const leg = byId.get(`leg-${k}`)
    const truck = byId.get(`truck-${k}`)
    const girder = byId.get(`girder-${s < 0 ? 'w' : 'e'}`)
    if (leg?.kind !== 'truss' || truck?.kind !== 'box' || girder?.kind !== 'truss') {
      out.push(`legs: leg ${k}, its truck or its girder is missing`)
      continue
    }
    const [tu, tv] = uv([leg.to[0], leg.to[2]])
    const [g0] = uv([girder.from[0], girder.from[2]])
    const [g1] = uv([girder.to[0], girder.to[2]])
    const [, gv] = uv([girder.from[0], girder.from[2]])
    const gBottom = girder.from[1] - girder.depth / 2
    if (Math.abs(leg.to[1] - gBottom) > 0.05 || Math.abs(tv - gv) > girder.width / 2 || tu - LEG_W / 2 < Math.min(g0, g1) || tu + LEG_W / 2 > Math.max(g0, g1)) {
      out.push(`legs: leg-${k}'s top (${tu.toFixed(1)}, ${leg.to[1].toFixed(2)}, ${tv.toFixed(1)}) doesn't meet ${girder.id}'s bottom (${gBottom.toFixed(2)} m, v ${gv.toFixed(1)})`)
    }
    const [fu, fv] = uv([leg.from[0], leg.from[2]])
    const [cu, cv] = uv([truck.at[0], truck.at[2]])
    const tTop = truck.at[1] + truck.size[1]
    if (Math.abs(leg.from[1] - tTop) > 0.05 || Math.abs(fu - cu) > truck.size[0] / 2 || Math.abs(fv - cv) > truck.size[2] / 2) {
      out.push(`legs: leg-${k}'s foot (${fu.toFixed(1)}, ${leg.from[1].toFixed(2)}, ${fv.toFixed(1)}) isn't on truck-${k} (its top ${tTop.toFixed(2)} m)`)
    }
  }
  return out
}

/** frames: the leg frames stand where the photos put them (round 3, the user's mark on w01): the north frame at the
 *  girder's north end (its legs' outer faces within 0.3 m inside the end, its outer chords under the end frame), the
 *  south one 12–18 m in from the south end (the overhang: w01, w02, w04); each frame's two legs and its sill tie at one
 *  u; and no knee brace reaching past its girder's end (an end leg's knees only on its inner side) */
export function framesStand(parts: Part[]): string[] {
  const out: string[] = []
  const byId = new Map(parts.map((p) => [p.id, p]))
  const legU = (k: string) => {
    const p = byId.get(`leg-${k}`)
    return p?.kind === 'truss' ? uv([p.from[0], p.from[2]])[0] : null
  }
  for (const k of ['nw', 'ne']) {
    const u = legU(k)
    if (u !== null && (u + LEG_W / 2 > HALF + 0.01 || u + LEG_W / 2 < HALF - 0.3)) out.push(`frames: leg-${k}'s outer face stands ${(HALF - u - LEG_W / 2).toFixed(2)} m in from the girder's north end (the photos: the north frame drops from the end itself)`)
  }
  for (const k of ['sw', 'se']) {
    const u = legU(k)
    if (u !== null && (u + HALF < 12 || u + HALF > 18)) out.push(`frames: leg-${k} stands ${(u + HALF).toFixed(1)} m in from the south end (the photos: 12–18 m, the girder overhanging past it)`)
  }
  for (const [f, a, b] of [['s', 'sw', 'se'], ['n', 'nw', 'ne']] as const) {
    const [ua, ub] = [legU(a), legU(b)]
    const tie = byId.get(`sill-tie-${f}`)
    const ut = tie?.kind === 'truss' ? uv([tie.from[0], tie.from[2]])[0] : null
    if (ua === null || ub === null || ut === null) continue
    if (Math.abs(ua - ub) > 0.05 || Math.abs(ut - ua) > 0.3) out.push(`frames: the ${f} frame's legs (u ${ua.toFixed(1)}, ${ub.toFixed(1)}) and its sill tie (u ${ut.toFixed(1)}) don't stand in one frame`)
  }
  for (const p of parts) {
    if (p.kind !== 'beam' || !p.id.startsWith('knee-')) continue
    const [u] = uv([p.to[0], p.to[2]])
    if (Math.abs(u) > HALF - 0.2) out.push(`frames: ${p.id} reaches the girder at u ${u.toFixed(1)}, past its end (±${HALF})`)
  }
  return out
}

/** the walker's body (walk/walker.ts): a capsule 0.3 m round, 1.7 m from its feet to its crown */
const BODY = { r: 0.3, h: 1.7 }
/** flights: the stairs are climbable (the user), so a body walking up every flight clears every solid it passes: at
 *  each step along the flight's walking surface (its ramp as the walk colliders lay it: the treads' line, its foot run
 *  on to where it leaves a deck at its level, up to 1 m, its head back to where it reaches one) and at either side of
 *  its width a body can stand on, the capsule over the feet keeps clear of every truss, beam and box (their full
 *  envelopes: a narrow lattice like a sill tie collides whole). Round 3's north-east stair crossed the north sill tie
 *  with its bottom flight ~1.8 m up: the walker, its feet lower on the ramp's steeper run, met the tie and stalled */
export function flightsClear(parts: Part[]): string[] {
  const out: string[] = []
  const solids = parts.flatMap((p) =>
    p.kind === 'truss' || p.kind === 'beam' ? [{ id: p.id, b: memberBox(p.from, p.to, p.width, p.depth, p.yaw) }] : p.kind === 'box' ? [{ id: p.id, b: boxOBB(p) }] : [],
  )
  const decks = parts.filter((p): p is Deck => p.kind === 'deck')
  for (const f of parts) {
    if (f.kind !== 'stair') continue
    const d: V2 = [f.to[0] - f.from[0], f.to[2] - f.from[2]]
    const l = Math.hypot(d[0], d[1])
    const at = (t: number): V2 => [f.from[0] + (d[0] * t) / l, f.from[2] + (d[1] * t) / l]
    const slide = (end: V3, t0: number, step: number) => {
      const deck = decks.find((q) => Math.abs(q.y - end[1]) < 0.05 && polyDist(q.outline, end[0], end[2]) < 0)
      let t = t0
      for (let k = 0; deck && k < 100 && polyDist(deck.outline, ...at(t + step)) < 0; k++) t += step
      return t
    }
    const [t0, t1] = [slide(f.from, 0, 0.01), slide(f.to, l, -0.01)]
    const side: V2 = [-d[1] / l, d[0] / l]
    const reach = Math.max(0, f.width / 2 - BODY.r)
    const hits = new Map<string, number>()
    for (let t = t0; t <= t1 + 1e-6; t += 0.1) {
      const feet = f.from[1] + ((f.to[1] - f.from[1]) * (t - t0)) / Math.max(t1 - t0, 1e-6)
      for (const o of [-reach, 0, reach]) {
        const [x, z] = at(t)
        const q: V2 = [x + side[0] * o, z + side[1] * o]
        for (let y = feet + BODY.r; y <= feet + BODY.h - BODY.r + 1e-6; y += 0.05) {
          for (const s of solids) {
            const g = obbDist(s.b, [q[0], y, q[1]]) - BODY.r
            if (g < 0) hits.set(s.id, Math.min(hits.get(s.id) ?? 0, g))
          }
        }
      }
    }
    for (const [id, g] of hits) out.push(`flights: a body climbing ${f.id} meets ${id} (${(-g).toFixed(2)} m into it)`)
  }
  return out
}

/** the distance from a plan point to the loop's north kerb line (+ north of it, − past it) */
function kerbGap([x, z]: V2): number {
  const [a, b] = LOOP
  const d: V2 = [b[0] - a[0], b[1] - a[1]]
  const l = Math.hypot(d[0], d[1])
  // the normal toward the north (−z)
  const n: V2 = [d[1] / l, -d[0] / l]
  const nn: V2 = n[1] < 0 ? n : [-n[0], -n[1]]
  return (x - a[0]) * nn[0] + (z - a[1]) * nn[1] - LOOP_KERB
}
/** paving: the plaza's south edge reaches the loop's north kerb (both its southern corners within 0.3 m of it, none past
 *  it), and no corner of it lies in Horno 3's paving (nor theirs in it) */
export function pavingMeets(parts: Part[]): string[] {
  const out: string[] = []
  const plazaDeck = parts.find((p): p is Deck => p.id === 'plaza' && p.kind === 'deck')
  if (!plazaDeck) return ['paving: the plaza is missing']
  const south = [...plazaDeck.outline].sort((p, q) => q[1] - p[1]).slice(0, 2)
  for (const q of south) {
    const g = kerbGap(q)
    if (Math.abs(g) > 0.3) out.push(`paving: the plaza's corner (${(q[0] + ORIGIN[0]).toFixed(1)}, ${(q[1] + ORIGIN[1]).toFixed(1)}) stands ${g.toFixed(2)} m off the loop's north kerb`)
  }
  for (const q of plazaDeck.outline) if (kerbGap(q) < -0.3) out.push(`paving: the plaza runs past the loop's kerb at (${(q[0] + ORIGIN[0]).toFixed(1)}, ${(q[1] + ORIGIN[1]).toFixed(1)})`)
  for (const h of HORNO3_PAVING) {
    if (plazaDeck.outline.some(([x, z]) => polyDist(h, x, z) < 0) || h.some(([x, z]) => polyDist(plazaDeck.outline, x, z) < 0)) out.push(`paving: the plaza overlaps Horno 3's paving`)
  }
  return out
}

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the solids whose faces can meet another's in one plane: a box's four sides and its top, a wall's
 *  two sides (Prieto's rule, copied) */
function facesOf(p: Part): Face[] {
  const out: Face[] = []
  const side = (n: V2, c: V2, half: number, off: number, y0: number, y1: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + off, t0: m - half, t1: m + half, y0, y1 })
  }
  if (p.kind === 'box') {
    const c: V2 = [p.at[0], p.at[2]]
    const yaw = p.yaw ?? 0
    const ex: V2 = [Math.cos(yaw), -Math.sin(yaw)]
    const ez: V2 = [Math.sin(yaw), Math.cos(yaw)]
    for (const k of [1, -1]) {
      side([ex[0] * k, ex[1] * k], c, p.size[2] / 2, p.size[0] / 2, p.at[1], p.at[1] + p.size[1])
      side([ez[0] * k, ez[1] * k], c, p.size[0] / 2, p.size[2] / 2, p.at[1], p.at[1] + p.size[1])
    }
    const [a, b] = [p.size[0] / 2, p.size[2] / 2]
    const plan = ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(([i, j]): V2 => [c[0] + ex[0] * i + ez[0] * j, c[1] + ex[1] * i + ez[1] * j])
    out.push({ id: p.id, n: 'up', d: p.at[1] + p.size[1], t0: 0, t1: 0, y0: 0, y1: 0, plan })
  } else if (p.kind === 'wall') {
    const len = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
    const along: V2 = [(p.to[0] - p.from[0]) / len, (p.to[1] - p.from[1]) / len]
    const c: V2 = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2]
    for (const k of [1, -1]) side([-along[1] * k, along[0] * k], c, len / 2, p.thick / 2, 0, p.height)
  }
  return out
}
/** do two convex plan quads overlap by more than a sliver */
function quadsOverlap(a: V2[], b: V2[]) {
  const inner = (q: V2[]) => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return [c, ...q.map(([x, z]): V2 => [x + (c[0] - x) * 0.05, z + (c[1] - z) * 0.05])]
  }
  return inner(a).some(([x, z]) => polyDist(b, x, z) < -0.05) || inner(b).some(([x, z]) => polyDist(a, x, z) < -0.05)
}
/** flush: no two solids' faces lie in one plane facing the same way where they overlap (they flicker from afar) */
export function flushFaces(parts: Part[]): string[] {
  const faces = parts.flatMap(facesOf)
  const out: string[] = []
  for (let i = 0; i < faces.length; i++)
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i]!
      const b = faces[j]!
      if (a.id === b.id || Math.abs(a.d - b.d) > 0.03) continue
      if (a.n === 'up' || b.n === 'up') {
        if (a.n === 'up' && b.n === 'up' && quadsOverlap(a.plan!, b.plan!)) out.push(`flush: ${a.id}'s and ${b.id}'s tops lie flush at ${a.d.toFixed(2)} m`)
        continue
      }
      if (a.n[0] * b.n[0] + a.n[1] * b.n[1] < 0.999) continue
      const t = Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0)
      const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
      if (t > 0.05 && y > 0.05) out.push(`flush: ${a.id} and ${b.id} have faces flush in one plane (${t.toFixed(2)} × ${y.toFixed(2)} m)`)
    }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'girder-w', 'girder-e', 'end-frame-s', 'end-frame-n', 'girder-deck', 'trolley',
  ...LEGS.flatMap(([k]) => [`leg-${k}`, `truck-${k}`, `pad-${k}`]),
  'sill-tie-s', 'sill-tie-n', 'cab-deck', 'cab', 'stair-ladder', 'ne-platform',
  'plaza', 'west-wall', 'east-bench',
]

/** the landmark's spec for the kit's checkBlueprint: both groups, its site (the plaza), its own rules, and no flush
 *  floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-25, 20], z: [-37, 56] },
  crossings: [],
  rules: [legsCarry, framesStand, flightsClear, pavingMeets, flushFaces],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
