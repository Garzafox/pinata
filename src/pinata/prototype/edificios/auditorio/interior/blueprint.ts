// PROTOTYPE — the Auditorio Banamex's interior as plain, typed data (docs/reference/places/fundidora/auditorio-interior.md):
// the concert hall under the fan, in the kit's kinds, in the building's own frame (./frame.ts lays it out in (u, v) about
// the fan's centre), fitted inside the exterior blueprint's shell (../blueprint.ts). The walker's colliders come from
// these parts (../../walk/colliders.ts) and the kit's checkBlueprint proves they connect (SPEC, at the end).
//
// The section, from the stage out to the glass doors (v, m from the fan's centre):
//   −3.1 … 19.7   the stage house: the stage deck 1.4 m up, the band's riser, backstage behind the backdrop, the wings;
//                 the proscenium at 19.7 (a 20 m opening, 11 m tall), the forestage out to 23.5
//   23.5 … 47     the stalls (luneta): a flat floor, six blocks of seats in the three middle wedges, the sound desk
//   47 … 79       the rake (platea): five wedges of seats rising 0.45 → 9 m (15°), aisles between them
//   79 … 84       the cross-aisle (the boxes, Platinum) at 9 m, the hall's back wall (the drum's inside) behind it
//   84 … 102.4    the lobby under the entrance block (13.5 m), its mezzanine at 9 m over the back, two flights up to it;
//                 the side foyers either side (ground floor, 6.6 m ceilings) round the ring to the side walls, with the
//                 bars, the merchandise and the dulcería
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Beam, Box, Deck, Group, Part, Role, Slope, Stair, V2, V3, Wall } from '../../kit/parts'
import { joinRails, openRails } from '../../kit/passes'
import {
  D0, D1, DC, DRUM, FLOOR_Y, FOYER_TOP, FORESTAGE, GLASS, HALL_TOP, IN_E, IN_W, INSET, LOBBY_TOP, LOBBY_U, MEZZ_V, P, PHI, PINCH, PROSC,
  Q, RING, STAGE_BACK, STAGE_TOP, STAGE_U, STAGE_Y, SPLAY_V, Y1, YAW_V, arc, chord, chordLine, clipSeg, insideWalls, meet, mid, polarUV, rakeY, wallU, yawOf, HALF,
} from './frame'

export type InteriorGroup = 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6'
export const GROUPS: Record<InteriorGroup, string> = {
  H1: "the hall's shell: its side walls, the drum's back wall, the back ring, the stage house's walls, the proscenium, the lobby's walls and glass",
  H2: 'the floors: the stalls (luneta), the rake (platea), the cross-aisle, the lobby and its mezzanine, the side foyers',
  H3: "the stage: its deck, the band's riser, the steps up, the subwoofers, the road cases",
  H4: 'the seat blocks in the stalls, the sound desk, the boxes on the cross-aisle',
  H5: "the foyers' counters: the taquilla, information, the bars, the merchandise stand, the dulcería",
  H6: "the lobby's two flights and the mezzanine's columns",
}

/** the parts' massing tints (the build paints them itself) */
const TINT = { wall: '#3b3640', wood: '#9a6a44', floor: '#5a2f3a', stone: '#d8d2c6', stage: '#2a2a2e', seat: '#2a64b8', counter: '#3f6fb8' } as const

const W = (u: number, v: number) => P(u, v)
/** a wall on the plan segment (u, v) a → b */
const wall = (id: string, group: Group, a: V2, b: V2, height: number, role: Role = 'grey', thick = 0.3): Wall => ({
  kind: 'wall', id, group, role, from: W(...a), to: W(...b), height, thick, rail: 0, paint: TINT.wall,
})
/** a box standing at (u, y, v), its local z along `yaw` */
const box = (id: string, group: Group, u: number, y: number, v: number, size: V3, yaw = YAW_V, role: Role = 'concrete'): Box => ({
  kind: 'box', id, group, role, at: Q(u, y, v), size, yaw,
})
/** a floor slab on the ground or solid to it */
const floor = (id: string, outline: V2[], y: number, role: Role = 'concrete', thick = y): Deck => ({
  kind: 'deck', id, group: 'H2', role, y, thick, rails: false, outline: outline.map((q) => W(...q)),
})

// ── H1 · the shell ────────────────────────────────────────────────────────────────────────────────────────────────

/** where the side wall's line crosses the drum's chord in the outer wedge (east), and the back ring */
const SIDE_DRUM = meet(IN_E, [Math.sin(mid(4)), Math.cos(mid(4)), -DRUM])
const SIDE_RING: V2 = (() => {
  const s = Math.sqrt(RING * RING - INSET * INSET)
  const f: V2 = [Math.sin(HALF), Math.cos(HALF)]
  const n: V2 = [-Math.cos(HALF), Math.sin(HALF)]
  return [s * f[0] + INSET * n[0], s * f[1] + INSET * n[1]]
})()
/** the lobby's side walls meet the back ring here (east) */
const LOBBY_RING: V2 = [LOBBY_U, Math.sqrt(RING * RING - LOBBY_U * LOBBY_U)]
/** the doorway from the lobby into each side foyer (v) */
export const DOORWAY: [number, number] = [89, 93]
const DOOR_H = 4

const mirror = ([u, v]: V2): V2 => [-u, v]
/** the stage door in the stage house's back wall: its middle (u), width, height over the stage */
export const STAGE_DOOR: [number, number, number] = [6, 1.8, 2.4]
/** the loading dock outside it (u from, to; v out to), at the stage's level, and its steps down to the yard (u) */
export const DOCK: [number, number, number] = [3, 9.2, -6.6]
export const DOCK_STEPS_U = 12.6

function shell(): Part[] {
  const out: Part[] = []
  for (const [s, k] of [[1, 'e'], [-1, 'w']] as const) {
    const m = (q: V2): V2 => (s > 0 ? q : mirror(q))
    // the side walls: the hall's, full height, and on into the side foyer under its ceiling
    out.push(wall(`side-${k}`, 'H1', m(PINCH), m(SIDE_DRUM), HALL_TOP, 'grey'))
    out.push(wall(`side-${k}-foyer`, 'H1', m(SIDE_DRUM), m(SIDE_RING), FOYER_TOP, 'grey'))
    // the stage house: its side wall and the splay to the proscenium (short of the side block's south face)
    out.push(wall(`stage-side-${k}`, 'H1', m([STAGE_U, STAGE_BACK]), m([STAGE_U, SPLAY_V]), STAGE_TOP))
    out.push(wall(`stage-splay-${k}`, 'H1', m([STAGE_U, SPLAY_V]), m(PINCH), STAGE_TOP))
    // the proscenium's side pieces, either side of its opening
    out.push(wall(`prosc-${k}`, 'H1', m(PINCH), m([10, PROSC]), STAGE_TOP, 'white', 0.6))
    // the drum's back wall, wedge by wedge (the middle wedge's only either side of the lobby)
    const drum = (j: number) => chord(j, DRUM)
    const outer = clipSeg(drum(s > 0 ? 4 : 1), drum(s > 0 ? 5 : 0), s > 0 ? IN_E : IN_W)!
    out.push(wall(`drum-${k}2`, 'H1', outer[0], outer[1], HALL_TOP))
    out.push(wall(`drum-${k}1`, 'H1', drum(s > 0 ? 3 : 2), drum(s > 0 ? 4 : 1), HALL_TOP))
    out.push(wall(`drum-${k}0`, 'H1', m([LOBBY_U, DRUM]), drum(s > 0 ? 3 : 2), HALL_TOP))
    // the back ring, from the lobby round to the side wall
    const a1 = Math.atan2(SIDE_RING[0], SIDE_RING[1])
    const ring = arc(RING, Math.asin(LOBBY_U / RING), a1)
    ring[0] = LOBBY_RING
    ring[ring.length - 1] = SIDE_RING
    for (let i = 1; i < ring.length; i++) out.push(wall(`ring-${k}${i}`, 'H1', m(ring[i - 1]!), m(ring[i]!), FOYER_TOP))
    // the lobby's side walls, a doorway into the side foyer, and the lintel over it
    out.push(wall(`lobby-${k}1`, 'H1', m([LOBBY_U, DRUM]), m([LOBBY_U, DOORWAY[0]]), LOBBY_TOP, 'white'))
    out.push(wall(`lobby-${k}2`, 'H1', m([LOBBY_U, DOORWAY[1]]), m([LOBBY_U, GLASS + 0.15]), LOBBY_TOP, 'white'))
    out.push(box(`lintel-${k}`, 'H1', s * LOBBY_U, DOOR_H, (DOORWAY[0] + DOORWAY[1]) / 2, [0.3, LOBBY_TOP - DOOR_H, DOORWAY[1] - DOORWAY[0] + 0.3], YAW_V, 'white'))
    // the glass front either side of the doors
    out.push(box(`glass-${k}`, 'H1', s * (LOBBY_U - 0.15 + 2) / 2, 0, GLASS, [LOBBY_U - 0.15 - 2, 6.3, 0.12], YAW_V, 'glass'))
  }
  // the stage house's back wall, the proscenium's header over the opening
  // (the stage door through it, out to the loading dock: its lintel over the opening)
  out.push(wall('stage-back', 'H1', [-STAGE_U, STAGE_BACK], [STAGE_DOOR[0] - STAGE_DOOR[1] / 2, STAGE_BACK], STAGE_TOP))
  out.push(wall('stage-back-e', 'H1', [STAGE_DOOR[0] + STAGE_DOOR[1] / 2, STAGE_BACK], [STAGE_U, STAGE_BACK], STAGE_TOP))
  out.push(box('stage-door-lintel', 'H1', STAGE_DOOR[0], STAGE_Y + STAGE_DOOR[2], STAGE_BACK, [STAGE_DOOR[1] + 0.3, STAGE_TOP - STAGE_Y - STAGE_DOOR[2], 0.3], YAW_V, 'grey'))
  out.push(box('prosc-header', 'H1', 0, 10.97, PROSC, [20.2, STAGE_TOP - 10.97, 0.6], YAW_V, 'white'))
  // the bulkhead over the lobby's mouth into the hall (from the lobby's ceiling up to the hall's)
  out.push(box('bulkhead', 'H1', 0, LOBBY_TOP, DRUM, [2 * LOBBY_U + 0.3, HALL_TOP - LOBBY_TOP, 0.3], YAW_V, 'white'))
  // the doors' head, and the front wall over the glass up to the lobby's ceiling
  out.push(box('door-head', 'H1', 0, 3.2, GLASS, [4.2, 3.1, 0.12], YAW_V, 'glass'))
  out.push(box('front-wall', 'H1', 0, 6.3, GLASS, [2 * LOBBY_U - 0.3, LOBBY_TOP - 6.3, 0.3], YAW_V, 'white'))
  return out
}

// ── H2 · the floors ───────────────────────────────────────────────────────────────────────────────────────────────

/** the rake's wedges: the plan between the foot's chord and the top's, inside the side walls */
export const rakeWedge = (i: number): V2[] => insideWalls([chord(i, D0), chord(i + 1, D0), chord(i + 1, D1), chord(i, D1)])
/** the stalls' floor: from the forestage's edge to the rake's foot, inside the side walls */
export const STALLS: V2[] = insideWalls([[-60, FORESTAGE], [60, FORESTAGE], ...chordLine(D0).reverse()])
/** the cross-aisle at the rake's top */
export const CROSS: V2[] = insideWalls([...chordLine(D1), ...chordLine(DC).reverse()])
/** the side foyers (east; the west mirrors it) */
export const FOYER: V2[] = insideWalls([
  [LOBBY_U, DRUM], chord(3, DRUM), chord(4, DRUM), chord(5, DRUM),
  ...arc(RING, HALF, Math.asin(LOBBY_U / RING)), LOBBY_RING,
])
export const LOBBY: V2[] = [[-LOBBY_U, DC], [LOBBY_U, DC], [LOBBY_U, GLASS], [-LOBBY_U, GLASS]]
export const MEZZ: V2[] = [[-LOBBY_U + 0.15, DC], [LOBBY_U - 0.15, DC], [LOBBY_U - 0.15, MEZZ_V], [-LOBBY_U + 0.15, MEZZ_V]]

function floors(): Part[] {
  const out: Part[] = [
    floor('stalls', STALLS, FLOOR_Y),
    floor('cross-aisle', CROSS, Y1),
    floor('lobby', LOBBY, FLOOR_Y),
    floor('foyer-e', FOYER, FLOOR_Y),
    floor('foyer-w', FOYER.map(mirror).reverse(), FLOOR_Y),
    { ...floor('mezzanine', MEZZ, Y1, 'concrete', 0.5), rails: [false, false, true, false] },
  ]
  // the rake's five wedges, each a plane rising along its middle (they meet along the aisles between them)
  for (let i = 0; i < 5; i++) {
    const m = mid(i)
    const at = (d: number, l: number): V3 => {
      const [u, v] = [d * Math.sin(m) + l * Math.cos(m), d * Math.cos(m) - l * Math.sin(m)]
      return Q(u, rakeY(d), v)
    }
    const s: Slope = { kind: 'slope', id: `rake-${i + 1}`, group: 'H2', role: 'concrete', outline: rakeWedge(i).map((q) => W(...q)), plane: [at(D0, 0), at(D1, 0), at(D0, 5)], holes: [] }
    out.push(s)
  }
  return out
}

// ── H3 · the stage ────────────────────────────────────────────────────────────────────────────────────────────────

export const STAGE_PLAN: V2[] = [
  [-STAGE_U, STAGE_BACK], [STAGE_U, STAGE_BACK], [STAGE_U, SPLAY_V], PINCH, [wallU(FORESTAGE), FORESTAGE],
  [-wallU(FORESTAGE), FORESTAGE], mirror(PINCH), [-STAGE_U, SPLAY_V],
]
/** the stage steps (u), the band's riser (v), the subwoofers on the floor in front of the stage (u, v) */
export const STEPS_U = 14.2
export const RISER_V = 7
export const SUBS: V2 = [10.4, 24.6]

function stage(): Part[] {
  const out: Part[] = [floor('stage', STAGE_PLAN, STAGE_Y, 'steel'), box('riser', 'H3', 0, STAGE_Y, RISER_V, [14, 0.45, 4], YAW_V, 'steel')]
  // the loading dock behind the stage house (u09: a low dock block before its back), its steps down to the yard
  out.push({ ...floor('dock', [[DOCK[0], STAGE_BACK], [DOCK[1], STAGE_BACK], [DOCK[1], DOCK[2]], [DOCK[0], DOCK[2]]], STAGE_Y, 'concrete'), group: 'H3' })
  const dv = (STAGE_BACK + DOCK[2]) / 2
  out.push({ kind: 'stair', id: 'dock-steps', group: 'H3', role: 'steel', from: Q(DOCK_STEPS_U, 0, dv), to: Q(DOCK[1] - 0.2, STAGE_Y, dv), width: 2, rails: false } satisfies Stair)
  for (const [s, k] of [[1, 'e'], [-1, 'w']] as const) {
    const st: Stair = { kind: 'stair', id: `steps-${k}`, group: 'H3', role: 'steel', from: Q(s * STEPS_U, FLOOR_Y, FORESTAGE + 3.1), to: Q(s * STEPS_U, STAGE_Y, FORESTAGE - 0.2), width: 2.2, rails: false }
    out.push(st)
    out.push(box(`sub-${k}`, 'H3', s * SUBS[0], FLOOR_Y, SUBS[1], [2, 1.4, 1.4], YAW_V, 'steel'))
    // road cases backstage and in the wings
    out.push(box(`cases-${k}1`, 'H3', s * 12, STAGE_Y, -1.4, [2.4, 1.2, 1.2], YAW_V, 'steel'))
    out.push(box(`cases-${k}2`, 'H3', s * 15, STAGE_Y, -1.6, [1.6, 1.6, 1.2], YAW_V, 'steel'))
    out.push(box(`cases-${k}3`, 'H3', s * 16.6, STAGE_Y, 5, [1.2, 1.4, 2.6], YAW_V, 'steel'))
  }
  return out
}

// ── H4 · the seat blocks ──────────────────────────────────────────────────────────────────────────────────────────

/** the stalls' seat blocks: wedge, the radii from front to back, the width; rows every SEAT_PITCH */
export const BLOCKS = [
  { i: 1, r0: 31, r1: 37, w: 7.5 }, { i: 2, r0: 29, r1: 37, w: 8.5 }, { i: 3, r0: 31, r1: 37, w: 7.5 },
  { i: 1, r0: 38.5, r1: 45.5, w: 11 }, { i: 2, r0: 38.5, r1: 41.2, w: 11.5 }, { i: 3, r0: 38.5, r1: 45.5, w: 11 },
] as const
export const BLOCK_H = 0.85
/** the sound desk at the stalls' back (v) */
export const FOH_V = 44
/** the boxes' partitions on the cross-aisle (angles, rad) */
export const PALCOS = [14, 19, 24, 29].flatMap((a) => [a, -a]).map((a) => (a * Math.PI) / 180)

function seats(): Part[] {
  const out: Part[] = []
  BLOCKS.forEach((b, k) => {
    const m = mid(b.i)
    const [u, v] = polarUV((b.r0 + b.r1) / 2, m)
    out.push(box(`block-${k + 1}`, 'H4', u, FLOOR_Y, v, [b.w, BLOCK_H, b.r1 - b.r0], yawOf(Math.sin(m), Math.cos(m)), 'accent'))
  })
  out.push(box('foh', 'H4', 0, FLOOR_Y, FOH_V, [5, 1.1, 3], YAW_V, 'steel'))
  PALCOS.forEach((a, k) => {
    const [u, v] = polarUV((D1 + 1.6 + DC) / 2, a)
    out.push(box(`palco-${k + 1}`, 'H4', u, Y1, v, [0.15, 1.1, DC - D1 - 1.7], yawOf(Math.sin(a), Math.cos(a)), 'accent'))
  })
  return out
}

// ── H5 · the counters ─────────────────────────────────────────────────────────────────────────────────────────────

/** the taquilla's and the information desk's counters along the lobby's side walls (v from, to) */
export const DESK_V: [number, number] = [95, 100]
export const DESK_U = 12.2
/** the counters round the ring in the side foyers: [id, from angle, to angle (deg, from the axis), radius] */
export const COUNTERS = [
  ['bar-w', -15, -26], ['bar-w2', -27, -38],
  ['merch-e', 14, 24], ['dulceria-e', 30, 40],
] as const
export const COUNTER_R = 92.8

function counters(): Part[] {
  const out: Part[] = [
    box('taquilla', 'H5', -DESK_U, FLOOR_Y, (DESK_V[0] + DESK_V[1]) / 2, [1, 1.15, DESK_V[1] - DESK_V[0]], YAW_V, 'accent'),
    box('info', 'H5', DESK_U, FLOOR_Y, (DESK_V[0] + DESK_V[1]) / 2, [1, 1.15, DESK_V[1] - DESK_V[0]], YAW_V, 'accent'),
  ]
  for (const [id, a0, a1] of COUNTERS) {
    const D = Math.PI / 180
    const p0 = polarUV(COUNTER_R, a0 * D)
    const p1 = polarUV(COUNTER_R, a1 * D)
    const c: V2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
    const a = ((a0 + a1) / 2) * D
    out.push(box(id, 'H5', c[0], FLOOR_Y, c[1], [Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1.1, 0.9], yawOf(Math.sin(a), Math.cos(a)), 'accent'))
  }
  return out
}

// ── H6 · the lobby's flights ──────────────────────────────────────────────────────────────────────────────────────

export const FLIGHT_U = 7.5
export const FLIGHT_FOOT = 100.6
export const COLUMNS = [3, 12.5]

function flights(): Part[] {
  const out: Part[] = []
  for (const [s, k] of [[1, 'e'], [-1, 'w']] as const) {
    const st: Stair = { kind: 'stair', id: `flight-${k}`, group: 'H6', role: 'white', from: Q(s * FLIGHT_U, FLOOR_Y, FLIGHT_FOOT), to: Q(s * FLIGHT_U, Y1, MEZZ_V - 0.2), width: 3.4 }
    out.push(st)
    for (const c of COLUMNS) {
      const b: Beam = { kind: 'beam', id: `column-${k}${c}`, group: 'H6', role: 'white', from: Q(s * c, FLOOR_Y, MEZZ_V - 0.4), to: Q(s * c, Y1 - 0.5, MEZZ_V - 0.4), width: 0.6, depth: 0.6 }
      out.push(b)
    }
  }
  return out
}

// ── H1 · the skins (in the park) ──────────────────────────────────────────────────────────────────────────────────
// In the park the rooms take the exterior's fan, its stage house and its entrance block out of the walker's world (the
// interior's walls stand in for them: ../../interior/park.ts), so a gardener walking round the outside would stop at
// the interior's walls, up to 0.55 m inside the exterior's skin (the rim's 96.3 m against the back ring's 95.75, the
// stage house's 3.6 m behind the centre against its back wall's 3.25). These walls are colliders only (never drawn:
// ./build.ts): thin, their outer faces 5 cm inside the exterior's, with gaps at the doors.
const SKIN = 0.2
function skins(): Part[] {
  const out: Part[] = []
  const skin = (id: string, a: V2, b: V2, height: number): Wall => ({ kind: 'wall', id, group: 'H1', role: 'grey', from: W(...a), to: W(...b), height, thick: SKIN, rail: 0 })
  const R = 96.3 - 0.05 - SKIN / 2
  for (const [s, k] of [[1, 'e'], [-1, 'w']] as const) {
    const m = (q: V2): V2 => (s > 0 ? q : mirror(q))
    // the rim, from the entrance block round to the side block (into it, 7.5 m in from the fan's flat side)
    const ring = arc(R, Math.asin(15 / R), HALF - Math.asin(7.5 / R))
    for (let i = 1; i < ring.length; i++) out.push(skin(`skin-rim-${k}${i}`, m(ring[i - 1]!), m(ring[i]!), 6.9))
    // the stage house's side, its back (either side of the stage door), the glass front (either side of the doors)
    out.push(skin(`skin-stage-${k}`, m([21.85, -3.45]), m([21.85, 26.2]), 26.9))
    out.push(skin(`skin-glass-${k}`, m([2.05, GLASS + 0.4]), m([14.9, GLASS + 0.4]), 6.4))
  }
  out.push(skin('skin-stage-back-w', [-21.95, -3.45], [STAGE_DOOR[0] - STAGE_DOOR[1] / 2, -3.45], 26.9))
  out.push(skin('skin-stage-back-e', [STAGE_DOOR[0] + STAGE_DOOR[1] / 2, -3.45], [21.95, -3.45], 26.9))
  return out
}

export const PARTS: Part[] = joinRails(openRails([...shell(), ...floors(), ...stage(), ...seats(), ...counters(), ...flights(), ...skins()]))

/** the parts the hall can't do without */
const REQUIRED = ['side-e', 'side-w', 'stage-back', 'prosc-header', 'stalls', 'cross-aisle', 'lobby', 'mezzanine', 'foyer-e', 'foyer-w', 'stage', 'rake-3', 'taquilla', 'flight-e', 'flight-w', 'foh']

/** the interior's spec for the kit's checkBlueprint: its six groups, the exterior's site, no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-125, 120], z: [-150, 65] },
  crossings: [],
  coplanar: true,
}

export const checkInterior = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
