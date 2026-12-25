// PROTOTYPE — Arena Monterrey's blueprint: the arena, its plazas and lots as plain, typed data (no three.js), every part
// of docs/reference/places/fundidora/arena-anatomy.md, laid out at real scale for its styles to build on. Tier L, walked
// round only (the user, 2026-09-29): the vault and its drums are solid; the west plaza, the ground under the arches'
// overhang up to the glass, the east plaza and the lots are walkable. Metres; the origin is OSM way 476715983's
// centroid, ground at y = 0, north −z, east +x.
//
// ORIENTATION, and the evidence for it
// - The building turns 6.69° off east–west (its north edge, OSM vertices 0 → 1, bears 96.7°), so everything here is laid
//   out in the arena's frame (./info.ts N, P): u along the vault's axis toward the east end, v across it toward the
//   north. The roof's plan is OSM's rectangle, u −68.0…70.1 (138.1 m) by v −61.5…61.2 (122.7 m).
// - The vault spans NORTH–SOUTH and runs east–west: the white arch frames the west end over its whole width, springing
//   from the ground at both corners (the user's photos 1 and 4, the drone's compass rose reading "O 270" at the camera,
//   so it looks east at the west end); the satellite crop's ribs run across the roof, north to south, their feet ticking
//   past the long north and south edges, and photo 5 shows them running down the north slope to the ground. Its crown
//   is 28 m (the photos scaled on the 123 m span give 26–28; heights.ts guessed 32).
// - Each end's arch leans out 4 m at the crown (the satellite's west edge bows west) and overhangs the glass end wall,
//   which stands 2 m in from the arch's feet (photo 3: the arch's white underside over the glass).
// - The four drums are OSM's four pill-shaped bumps (9.3 m wide, round-ended): the "four large lobbies, one at each
//   corner" of LGZ's remodel. They run straight out from the glass, 28 m on the west (the entrance side) and 16 m on the
//   east, 14 m tall with a flat white cap overhanging 0.5 m, clear of the arch over them (photos 3 and 4).
// - The east end is the same as the west (the user, 2026-09-29), each a front: the "ARENA MONTERREY" letters centred between the drums, the Taquilla (a white booth
//   under a flat canopy on posts, "TAQUILLA" on the glass over it), the blue "ENTRADA BALCÓN" boards on the drums'
//   flanks, the compass rose in the plaza a little past the drums' tips, red-brown paving bands at its sides (photos 2
//   and 4). The black pylon with its arched top stands at the plaza's north-west corner, facing the Fundidora–Madero
//   corner (photo 5, the satellite's long shadow).
// - The ground: the west plaza from the glass out to u −116; the east plaza out to the park's fence; the north lot out
//   to Av. Madero, the west lot out to Av. Fundidora and the service road looping round the west plaza, and the south
//   lot (to Acceso 2); a planted strip along each long side, where the satellite's rows of trees stand (the city's
//   trees: none are in park.json yet). The paving reaches the streets (the user, 2026-09-29: "roads dont connect
//   cleanly with the pavement of buildings"; the lots and the east plaza stopped on lawn 8–75 m short of them): each
//   edge that meets a street runs along its kerb (park.json's centreline, offset by its half width less 0.5 m, so the
//   paving tucks under the road's edge), and the east plaza runs to 1 m inside the park's fence, where it jogs in at
//   the north-east gate.
// - The massing's tints (each part's `paint`): the vault's pale grey metal against its white fascia, the mirror glass,
//   the drums' glass and white caps, the black pylon, concrete against the terracotta rose and the red-brown bands,
//   asphalt, grass.
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with the arena's own rules: every drum stands against the glass and
// clears the arch over it by a metre; no two floors overlap flush.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { boxOBB, distanceTo, obbPoints } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Role, Sign, V2, V3, Vault, Vessel } from '../kit/parts'
import { FACING, HALL_U, HEIGHT, N, P, YAW_U } from './info'

/** the arena's groups (the anatomy's parts) */
export type ArenaGroup = 'A1' | 'A2' | 'A3' | 'A4' | 'A5'
export const GROUPS: Record<ArenaGroup, string> = {
  A1: 'the vault: its shell and ribs, the arches at its ends, the glass end walls under them',
  A2: 'the four glass drums (the corner lobbies) and their white caps',
  A3: 'the fronts at both ends: the ARENA MONTERREY letters, the Taquilla and its canopy, the entrance boards',
  A4: 'the black pylon with its arched top',
  A5: 'the ground: the west plaza, the compass rose and red bands, the east plaza, the lots, the planted strips',
}

// ── the arena's dimensions (the arena frame, ./info.ts) ──────────────────────────────────────────────────────────

/** the roof's plan: its ends (u, at the crown) and its long sides (v, at the ground) */
export const UW = -68.0
export const UE = 70.1
export const VS = -61.5
export const VN = 61.2
const UC = (UW + UE) / 2
const VC = (VS + VN) / 2
/** the arches lean out LEAN at the crown; the glass stands SETBACK in from their feet */
const LEAN = 4
const SETBACK = 2
/** the glass end walls (u) */
export const UGW = UC - ((UE - UW) / 2 - LEAN - SETBACK)
export const UGE = UC + ((UE - UW) / 2 - LEAN - SETBACK)

/** the drums: their middle line (v), how far their round ends reach (u; OSM), 9.3 m wide, DRUM_H tall to the cap's top */
const DRUMS = [
  { id: 'nw', v: 34.95, tip: -89.8 },
  { id: 'sw', v: -28.85, tip: -89.4 },
  { id: 'ne', v: 34.85, tip: 79.7 },
  { id: 'se', v: -26.8, tip: 79.9 },
] as const
const DRUM_W = 9.3
const DRUM_H = 14
const CAP = 0.8
const CAP_OVER = 0.5
/** the plaza's middle line between the west drums: the letters, the Taquilla, the compass rose */
const VAXIS = (DRUMS[0].v + DRUMS[1].v) / 2

/** paving tops over the ground (10 cm), and inlays 6 cm proud of it (the kit's coplanar rule) */
const PAVE = 0.1
const INLAY = PAVE + 0.06

/** the massing's tints */
const PAINT = {
  /** the vault's pale grey metal (its fascia and soffit are the kit's white) */
  shell: '#d8dcdd',
  /** mirror glass: sky blue by day */
  mirror: '#9fb9c8',
  /** the pylon's black */
  black: '#23252a',
  /** the compass rose's terracotta star */
  rose: '#b8683f',
  /** the plaza's red-brown bands */
  redPave: '#9c5443',
  asphalt: '#5d6066',
  grass: '#7aa653',
  /** the entrance boards' blue */
  blue: '#2f5fb3',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders in the arena frame ───────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1, h tall */
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
/** a floor on the ground: its top at y, solid down to the ground */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number): Deck => ({
  kind: 'deck', id, group, role, y, thick: y, rails: false, outline: outline.map(([u, v]) => P(u, v)),
})
const rectUV = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
/** an upright round (a flat-topped cylinder) r across, from y0 to y1, at (u, v) */
const drum = (id: string, group: Group, role: Role, u: number, v: number, r: number, y0: number, y1: number): Vessel => ({
  kind: 'vessel', id, group, role, at: N(u, y0, v), profile: [[0, 0], [r, 0], [r, y1 - y0], [0, y1 - y0]], sides: 28,
})
/** a board facing the plan direction (du, dv), its back flush on the wall at (u, y, v) */
const sign = (id: string, group: Group, role: Role, text: string, [u, y, v]: V3, [du, dv]: V2, size: [number, number]): Sign => ({
  kind: 'sign', id, group, role, text, at: N(u, y, v), yaw: FACING(du, dv), size,
})

// ── A1 · the vault ────────────────────────────────────────────────────────────────────────────────────────────────

function vault(): Part[] {
  const v: Vault = {
    kind: 'vault', id: 'vault', group: 'A1', role: 'grey', at: P(UC, VC), yaw: HALL_U,
    length: UE - UW, span: VN - VS, rise: HEIGHT, thick: 1.8, lean: LEAN, setback: SETBACK, ribs: 9,
  }
  return [paint(v, PAINT.shell)]
}

// ── A2 · the four drums ───────────────────────────────────────────────────────────────────────────────────────────

function drums(): Part[] {
  const out: Part[] = []
  const r = DRUM_W / 2
  for (const d of DRUMS) {
    const s = d.tip < 0 ? -1 : 1
    const glass = s < 0 ? UGW : UGE
    // the round end's centre; the body runs 0.5 m into the hall, so no seam shows at the glass
    const uc = d.tip - s * r
    const [ua, ub] = [glass - s * 0.5, uc].sort((a, b) => a - b) as [number, number]
    const body = DRUM_H - CAP
    out.push(
      paint(box(`drum-${d.id}`, 'A2', 'glass', [ua, d.v - r, ub, d.v + r], 0, body), PAINT.mirror),
      paint(drum(`drum-${d.id}-end`, 'A2', 'glass', uc, d.v, r, 0, body), PAINT.mirror),
      box(`drum-${d.id}-cap`, 'A2', 'white', [ua, d.v - r - CAP_OVER, ub, d.v + r + CAP_OVER], body, CAP),
      drum(`drum-${d.id}-cap-end`, 'A2', 'white', uc, d.v, r + CAP_OVER, body, DRUM_H),
    )
  }
  return out
}

// ── A3 · the fronts (the east end is the same as the west: the user, 2026-09-29) ──────────────────────────────

/** one end's front, between its two drums: the letters, the Taquilla under its canopy, the entrance boards on the
 *  drums' flanks facing each other. The west's ids are plain, the east's end in -e */
function front(end: 'w' | 'e'): Part[] {
  const s = end === 'w' ? -1 : 1
  const glass = s < 0 ? UGW : UGE
  const [n, so] = s < 0 ? [DRUMS[0], DRUMS[1]] : [DRUMS[2], DRUMS[3]]
  const mid = (n.v + so.v) / 2
  const id = (x: string) => (s < 0 ? x : `${x}-e`)
  const out: V2 = [s, 0]
  // the Taquilla: a white booth against the glass, under a flat canopy on posts
  const booth = box(id('taquilla'), 'A3', 'white', [glass, mid - 5, glass + s * 5, mid + 5], 0, 3.2)
  const [c0, c1, c2, c3]: V3[] = [N(glass + s * 8.5, 4.2, mid - 7.5), N(glass + s * 8.5, 4.2, mid + 7.5), N(glass, 4.2, mid + 7.5), N(glass, 4.2, mid - 7.5)]
  const canopy: Canopy = { kind: 'canopy', id: id('taquilla-canopy'), group: 'A3', role: 'white', corners: [c0!, c1!, c2!, c3!], thick: 0.3, posts: true }
  // the boards on the drums' flanks, 14 m out on the west's long drums, 6 m on the east's short ones
  const ub = glass + s * (s < 0 ? 14 : 6)
  return [
    sign(id('sign-arena'), 'A3', 'white', 'ARENA MONTERREY', [glass, 12.5, mid], out, [23, 2.6]),
    sign(id('sign-taquilla'), 'A3', 'white', 'TAQUILLA', [glass, 5.8, mid], out, [7, 1.1]),
    booth,
    canopy,
    paint(sign(id('sign-balcon-1'), 'A3', 'bluegrey', 'ENTRADA BALCÓN 1', [ub, 3.4, n.v - DRUM_W / 2], [0, -1], [3.4, 1.3]), PAINT.blue),
    paint(sign(id('sign-balcon-2'), 'A3', 'bluegrey', 'ENTRADA BALCÓN 2', [ub, 3.4, so.v + DRUM_W / 2], [0, 1], [3.4, 1.3]), PAINT.blue),
  ]
}

// ── A4 · the pylon ────────────────────────────────────────────────────────────────────────────────────────────────

/** the pylon: at the plaza's north-west corner, facing north-west (the Fundidora–Madero corner) */
const PYLON = { u: -93, v: 87, w: 12, h: 26, depth: 1.6 }
function pylon(): Part[] {
  const r = PYLON.w / 2
  const shoulder = PYLON.h - r
  // its elevation: straight sides, a round top (a semicircle over the shoulders)
  const section: V2[] = [[-r, 0], [r, 0], ...Array.from({ length: 13 }, (_, k): V2 => [r * Math.cos((k / 12) * Math.PI), shoulder + r * Math.sin((k / 12) * Math.PI)]), [-r, 0]]
  section.pop()
  const yaw = FACING(-1, 1)
  const slab: Hall = { kind: 'hall', id: 'pylon', group: 'A4', role: 'steel', at: P(PYLON.u, PYLON.v), yaw, length: PYLON.depth, width: PYLON.w, eaves: shoulder, ridge: PYLON.h, section }
  // its logo board on the face toward the corner
  const f = Math.SQRT1_2
  const face: V3 = [PYLON.u - f * (PYLON.depth / 2), 19, PYLON.v + f * (PYLON.depth / 2)]
  return [paint(slab, PAINT.black), sign('pylon-logo', 'A4', 'white', 'ARENA MONTERREY', face, [-1, 1], [9, 3])]
}

// ── A5 · the ground ───────────────────────────────────────────────────────────────────────────────────────────────

/** the kerbs the ground runs to (arena frame): Av. Madero's south side (its centreline, park.json, (−250.2, 85.1) →
 *  (69.3, 157.6) → (268.7, 202.8), 16 m wide), for the north lot and the east plaza */
const MADERO: V2[] = [[-248.5, 77.8], [71.0, 150.3], [270.4, 195.5]]
const madero = (u: number) => {
  const k = u < MADERO[1]![0] ? 0 : 1
  const [[u0, v0], [u1, v1]] = [MADERO[k]!, MADERO[k + 1]!]
  return v0 + ((u - u0) / (u1 - u0)) * (v1 - v0)
}
/** the west lot: from the south lot's corner up Av. Fundidora's east kerb (16 m wide), round the service road's inner
 *  kerb (8 m wide) to where it runs into the north lot at u −116 */
const WEST_LOT: V2[] = [
  [-116, -130], [-119.8, -130], [-125.1, -114.6], [-183.5, -27.2], [-193.2, -10.5], [-218.9, 33.6], [-221.8, 53.5],
  [-218.9, 62.1], [-206.1, 74.2], [-197.5, 77.2], [-119.1, 93.7], [-116, 94.7],
]
/** the park's fence east of the arena (park.json), 1 m inside it: straight north to the gate, where it jogs west to
 *  meet Av. Madero */
const FENCE_E: V2[] = [[190, -104], [189.9, 124.1], [171, 134.5], [166.4, 158.2]]

function ground(): Part[] {
  const rose: V2[] = Array.from({ length: 40 }, (_, k): V2 => [-97 + 16 * Math.cos((k / 40) * Math.PI * 2), VAXIS + 16 * Math.sin((k / 40) * Math.PI * 2)])
  return [
    floor('plaza-west', 'A5', 'concrete', rectUV(-116, -69, UGW, 69), PAVE),
    paint(floor('rose', 'A5', 'rust', rose, INLAY), PAINT.rose),
    paint(floor('paving-red-s', 'A5', 'rust', rectUV(-115.9, -66, -70, -56), INLAY), PAINT.redPave),
    paint(floor('paving-red-n', 'A5', 'rust', rectUV(-115.9, 56, -70, 66), INLAY), PAINT.redPave),
    floor('plaza-east', 'A5', 'concrete', [[UGE, -104], ...FENCE_E, [166.4, madero(166.4)], [71.0, madero(71.0)], [UGE, madero(UGE)]], PAVE),
    paint(floor('lot-north', 'A5', 'concrete', [[-116, 69], [UGE, 69], [UGE, madero(UGE)], [-116, madero(-116)]], PAVE), PAINT.asphalt),
    paint(floor('lot-west', 'A5', 'concrete', WEST_LOT, PAVE), PAINT.asphalt),
    paint(floor('lot-south', 'A5', 'concrete', rectUV(-116, -130, UGE, -69), PAVE), PAINT.asphalt),
    // the planted strips along the long sides, kerbed 0.3 m, clear of the vault's feet
    paint(floor('strip-north', 'A5', 'green', rectUV(UGW, VN + 0.3, UGE, 69), 0.3), PAINT.grass),
    paint(floor('strip-south', 'A5', 'green', rectUV(UGW, -69, UGE, VS - 0.3), 0.3), PAINT.grass),
  ]
}

export const PARTS: Part[] = [...vault(), ...drums(), ...front('w'), ...front('e'), ...pylon(), ...ground()]

// ── the arena's own rules ─────────────────────────────────────────────────────────────────────────────────────────

/** every drum's body stands against the glass: it reaches 0.25 m into the hall, at its foot and its head */
function drumsOnGlass(parts: Part[]): string[] {
  const out: string[] = []
  for (const d of DRUMS) {
    const body = parts.find((p) => p.id === `drum-${d.id}`)
    if (!body) continue
    const s = d.tip < 0 ? -1 : 1
    const gap = Math.max(...[0.5, DRUM_H - CAP - 0.5].map((y) => distanceTo(body, N((s < 0 ? UGW : UGE) - s * 0.25, y, d.v))))
    if (gap > 0.01) out.push(`drum: drum-${d.id} stands ${gap.toFixed(2)} m off the glass`)
  }
  return out
}

/** the drums and their caps clear the arch over them by a metre (the photos: a gap under the arch) */
const ARCH_CLEAR = 1
function drumsClearArch(parts: Part[]): string[] {
  const v = parts.find((p) => p.id === 'vault')
  if (!v) return []
  const out: string[] = []
  for (const p of parts) {
    if (p.group !== 'A2') continue
    const tops: V3[] = p.kind === 'box' ? obbPoints(boxOBB(p)).filter((q) => q[1] > p.at[1] + 0.1) : []
    if (p.kind === 'vessel') {
      const [r, h] = [p.profile[1]![0], p.profile[2]![1]]
      for (let k = 0; k < 16; k++) tops.push([p.at[0] + r * Math.cos((k / 16) * Math.PI * 2), p.at[1] + h, p.at[2] + r * Math.sin((k / 16) * Math.PI * 2)])
    }
    // only where the arch is over it (the body runs into the hall under the shell)
    const worst = Math.min(...tops.map((q) => distanceTo(v, q)).filter((d) => d > 0))
    if (worst < ARCH_CLEAR) out.push(`drum: ${p.id} comes ${worst.toFixed(2)} m under the arch (it must clear it by ${ARCH_CLEAR} m)`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'vault',
  'drum-nw', 'drum-nw-end', 'drum-nw-cap', 'drum-sw', 'drum-ne', 'drum-se',
  'sign-arena', 'sign-taquilla', 'taquilla', 'taquilla-canopy', 'sign-arena-e', 'sign-taquilla-e', 'taquilla-e', 'taquilla-canopy-e',
  'pylon', 'pylon-logo',
  'plaza-west', 'rose', 'plaza-east', 'lot-north', 'lot-south',
]

/** the arena's spec for the kit's checkBlueprint: all five groups, its site (the building, its plazas and its lots out
 *  to the streets and the park's fence), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-220, 210], z: [-155, 145] },
  crossings: [],
  rules: [drumsOnGlass, drumsClearArch],
  coplanar: true,
}

/** the arena's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
