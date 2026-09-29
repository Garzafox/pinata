// PROTOTYPE — Fundidora's seven chimneys and the Horno Alto 1 yard, as plain, typed data (no three.js): every part of
// docs/reference/places/fundidora/chimeneas-anatomy.md, laid out at real scale for their styles to build on. Tier L,
// walked round only (the user, 2026-09-29): the stacks, plinths, stoves and the shell are solid, their ladders, stairs
// and galleries decoration. Metres; one frame for all of them (./info.ts: park minus (230, 330), x east, z south),
// ground at y = 0.
//
// WHAT, and the evidence for it
// - Three kinds (the anatomy, the user's photos):
//   brick (the 40", the 32"/28", the B&W): a square plinth with a cornice, a chamfer up to an octagonal shaft that
//     tapers, iron hoops (bands) and steel angles on its arrises, a flared capital of blind arches under a corbelled
//     cornice. The plinths' arches (faces in `ARCHES`) and the arrises' angles are the styles'.
//   steel (Lewis, the 46", the Aceración three): a tapering plate stack on a concrete pad, with a railed gallery on
//     knee braces, a caged ladder, and a lip.
//   the B.O.F. tripod: three 2 m flues from a 15 m triangle leaning in to a 5.5 m one at 46 m, then straight up to
//     76 m under grey burner caps and a mast; three triangular plate-girder frames, two railed galleries, a spiral stair
//     up the west leg, a flue elbow into the black leg's foot. Two-tone, as it is today (the user's photos 18 and 20):
//     the north-east leg black, the others rust.
// - The Horno Alto 1 yard (the user's photos 7–15, the satellite): five stoves in a row running WSW → ENE (bearing 77°)
//   each with a stack to 40 m, the hot-blast main along their south side at 24 m, dropping at the west end and running
//   into the furnace shell's bustle ring; the shell (a riveted rust cylinder, a mantle on eight columns over its hearth,
//   a railed top) on a raised brick planter 17 m west of the first stove, joined to it by a plate girder at 16 m and an
//   inclined lattice walkway from its top; the B&W chimney at the row's east end, south side, tied to the fifth stove by
//   a short flue at 14 m; the low brick walls; the water tower (a stone base, a steel tank with a caged ladder) east of
//   the row in front of the blowers' hall (photo 14).
// - Positions: ./info.ts SITES, with each one's evidence. The 32"/28"'s is the weakest (±60 m, the map's hotspot).
// - Heights: the anatomy's fits (±15%), the B&W's 50 m and the stoves' 40 m from the source, the stoves' shells about
//   26 m under their domes (photos 7–11: about half the B&W's height).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import type { Beam, Box, Deck, Group, Part, Pipe, Role, Truss, V2, V3, Vessel, Wall } from '../kit/parts'
import { ACERACION, L, SITES } from './info'

export type ChimneyGroup = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7' | 'H1'
export const GROUPS: Record<ChimneyGroup, string> = {
  C1: 'the Lewis stack (steel)',
  C2: 'the B.O.F. tripod',
  C3: 'the Aceración three (steel)',
  C4: 'the 46" stack (steel)',
  C5: 'the 40" chimney (brick)',
  C6: 'the 32"/28" chimney (brick)',
  C7: 'the Babcock & Wilcox chimney (brick)',
  H1: 'the Horno Alto 1 yard: the stoves, the furnace shell, the bridge, the main, the walls, the water tower',
}

/** each brick chimney's plinth faces with a blind arch, as plan directions (the user's photos 3, 8, 10) */
export const ARCHES: Record<string, V2[]> = {
  m40: [[0, 1], [-1, 0]],
  m32: [[0, 1]],
  bw: [[0, 1], [1, 0], [-1, 0]],
}

// the massing's tints: brick against sooty steel, the tripod's rust, the stone of the water tower
const PAINT = {
  brick: '#b8603f',
  brickBright: '#c46a43',
  soot: '#34312f',
  charcoal: '#403c39',
  rust: '#9c4a2c',
  caps: '#b9b8b2',
  teal: '#3f7f78',
  stone: '#cfc3a8',
  tank: '#8d8a83',
  planter: '#6f9a4e',
  pad: '#bdb6aa',
}

const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })
const v3 = ([x, z]: V2, y: number): V3 => [x, y, z]
/** a plan point `r` m from `c` toward angle `a` (radians, from +x toward +z: 90° is south) */
const polar = ([x, z]: V2, r: number, a: number): V2 => [x + r * Math.cos(a), z + r * Math.sin(a)]
const circle = (c: V2, r: number, n = 12): V2[] => Array.from({ length: n }, (_, i) => polar(c, r, (i / n) * Math.PI * 2))
/** the octagon's circumradius from its width across the flats */
const OCT = 1 / Math.cos(Math.PI / 8)
/** a vertical ladder's yaw whose width runs round a shaft, facing out at plan angle `a` */
const ladderYaw = (a: number) => Math.atan2(-Math.cos(a), -Math.sin(a))

const vessel = (id: string, group: Group, role: Role, at: V3, profile: [number, number][], o: Partial<Vessel> = {}): Vessel => ({
  kind: 'vessel', id, group, role, at, profile, ...o,
})
const box = (id: string, group: Group, role: Role, [x, z]: V2, y0: number, size: V3, yaw = 0): Box => ({
  kind: 'box', id, group, role, at: [x, y0, z], size, yaw,
})
const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, rails: boolean, thick = 0.2): Deck => ({
  kind: 'deck', id, group, role, y, outline, thick, rails,
})
const beam = (id: string, group: Group, role: Role, from: V3, to: V3, width: number, depth: number): Beam => ({
  kind: 'beam', id, group, role, from, to, width, depth,
})
const pipe = (id: string, group: Group, role: Role, points: V3[], r: number, closed = false): Pipe => ({
  kind: 'pipe', id, group, role, points, r, closed,
})
const wall = (id: string, group: Group, role: Role, from: V2, to: V2, height: number, thick: number): Wall => ({
  kind: 'wall', id, group, role, from, to, height, thick, rail: 0,
})
/** a caged ladder up a shaft's side at plan angle `a`, from y0 (radius r0) to y1 (radius r1) */
const ladder = (id: string, group: Group, c: V2, a: number, y0: number, r0: number, y1: number, r1: number): Truss => ({
  kind: 'truss', id, group, role: 'steel', from: v3(polar(c, r0 + 0.22, a), y0), to: v3(polar(c, r1 + 0.22, a), y1), width: 0.7, depth: 0.25, yaw: ladderYaw(a),
})

// ── the steel stacks: Lewis, the 46", the Aceración three ──────────────────────────────────────────────────────────

interface Steel {
  key: string
  group: ChimneyGroup
  at: V2
  /** height, base and top radius */
  h: number
  r0: number
  r1: number
  tint: string
  /** a railed gallery at this height, this far out */
  gallery?: { y: number; r: number }
  /** the ladder: from the ground, or only above the gallery */
  ladder?: 'full' | 'above'
  /** a railed ring at the top */
  topRing?: boolean
  /** a flue stub into its foot, from this plan angle */
  flue?: number
  /** a band of colour at the top (the Aceración west stack's teal) */
  cap?: string
}

/** the shaft's radius at height y */
const taper = (s: { h: number; r0: number; r1: number }, y: number) => s.r0 + ((s.r1 - s.r0) * y) / s.h

function steelStack(s: Steel): Part[] {
  const g = s.group
  const c = L(...s.at)
  const out: Part[] = []
  const bands = Array.from({ length: Math.floor(s.h / 6) }, (_, i) => (i + 1) * 6).filter((y) => y < s.h - 2)
  out.push(paint(box(`${s.key}-pad`, g, 'concrete', c, 0, [s.r0 * 2 + 1.6, 0.35, s.r0 * 2 + 1.6]), PAINT.pad))
  out.push(
    paint(
      vessel(`${s.key}-stack`, g, 'steel', v3(c, 0), [[s.r0, 0], [s.r1, s.h], [s.r1 + 0.14, s.h], [s.r1 + 0.14, s.h + 0.5], [s.r1 - 0.12, s.h + 0.5], [s.r1 - 0.12, s.h + 0.2], [0, s.h + 0.2]], { sides: 16, bands }),
      s.tint,
    ),
  )
  if (s.cap) out.push(paint(vessel(`${s.key}-cap`, g, 'accent', v3(c, s.h - 3), [[s.r1 + 0.06, 0], [s.r1 + 0.06, 3], [0, 3]], { sides: 16 }), s.cap))
  const la = -Math.PI / 2 - 0.5 // the ladders face north-north-west, to the garden
  let ladderFrom = 0.35
  if (s.gallery) {
    const { y, r } = s.gallery
    out.push(deck(`${s.key}-gallery`, g, 'steel', circle(c, r), y, true))
    // four knee braces from the shaft up to the gallery's rim
    for (let k = 0; k < 4; k++) {
      const a = la + Math.PI / 4 + (k * Math.PI) / 2
      out.push(beam(`${s.key}-brace-${k}`, g, 'steel', v3(polar(c, taper(s, y - 2.4) + 0.1, a), y - 2.4), v3(polar(c, r - 0.3, a), y - 0.2), 0.18, 0.18))
    }
    if (s.ladder === 'above') ladderFrom = y
  }
  if (s.topRing) out.push(deck(`${s.key}-ring`, g, 'steel', circle(c, s.r1 + 1.0), s.h - 1.2, true))
  if (s.ladder) out.push(ladder(`${s.key}-ladder`, g, c, la, ladderFrom, taper(s, ladderFrom), s.h - 0.4, taper(s, s.h - 0.4)))
  if (s.flue !== undefined) {
    // a duct elbow's end, lying on the ground, run into the foot
    const a = s.flue
    out.push(paint(vessel(`${s.key}-flue`, g, 'steel', v3(polar(c, s.r0 - 0.4, a), 1.07), [[0.9, 0], [0.9, 3.4], [1.05, 3.4], [1.05, 3.7], [0, 3.7]], { axis: [Math.cos(a), 0, Math.sin(a)], sides: 14 }), s.tint))
  }
  return out
}

const LEWIS: Steel = { key: 'lewis', group: 'C1', at: SITES.lewis.park, h: 42, r0: 2.0, r1: 1.35, tint: PAINT.soot, gallery: { y: 31.5, r: 2.6 }, ladder: 'full', flue: Math.PI / 2 }
const M46: Steel = { key: 'm46', group: 'C4', at: SITES.m46.park, h: 38, r0: 1.65, r1: 1.3, tint: PAINT.charcoal, gallery: { y: 21, r: 2.5 }, ladder: 'full' }
const ACER: Steel[] = [
  { key: 'acer-w', group: 'C3', at: ACERACION[0]!, h: 75, r0: 2.0, r1: 1.5, tint: PAINT.soot, ladder: 'full', topRing: true, cap: PAINT.teal },
  { key: 'acer-m', group: 'C3', at: ACERACION[1]!, h: 75, r0: 2.0, r1: 1.5, tint: PAINT.soot, gallery: { y: 34, r: 3.0 }, ladder: 'full' },
  { key: 'acer-e', group: 'C3', at: ACERACION[2]!, h: 75, r0: 2.0, r1: 1.5, tint: PAINT.soot, ladder: 'full' },
]

// ── the brick chimneys: the 40", the 32"/28", the B&W ──────────────────────────────────────────────────────────────

interface Brick {
  key: string
  group: ChimneyGroup
  at: V2
  /** the plinth's width and height, the chamfer's height */
  plinth: number
  plinthH: number
  chamfer: number
  /** the shaft's width across the flats at its foot and top, the height of the top */
  w0: number
  w1: number
  h: number
  /** the capital's height and width across the flats */
  capH: number
  capW: number
  tint: string
}

function brickChimney(b: Brick): Part[] {
  const g = b.group
  const c = L(...b.at)
  const R = b.plinth / Math.SQRT2
  const y1 = b.plinthH + 0.45
  const yc = y1 + b.chamfer
  // the plinth and its cornice, then the chamfer up to a square the shaft's octagon sits in (a four-sided lathe turned
  // 45° is a square)
  const plinth = vessel(`${b.key}-plinth`, g, 'rust', v3(c, 0), [[R, 0], [R, b.plinthH], [R + 0.25, b.plinthH], [R + 0.25, y1], [R, y1], [(b.w0 / 2) * Math.SQRT2, yc], [0, yc]], { sides: 4, yaw: Math.PI / 4 })
  // the shaft from inside the chamfer's top, tapering to the capital: a flared band course, the blind arches' zone, a
  // corbelled cornice, and the hollow top
  const r0 = (b.w0 / 2) * OCT
  const r1 = (b.w1 / 2) * OCT
  const rc = (b.capW / 2) * OCT
  const y0 = yc - 0.6
  const ys = b.h - b.capH - y0
  const top = b.h - y0
  const bands = Array.from({ length: Math.floor(ys / 3) }, (_, i) => (i + 1) * 3).filter((y) => y < ys - 1)
  const shaft = vessel(`${b.key}-shaft`, g, 'rust', v3(c, y0), [[r0, 0], [r1, ys], [r1 + 0.15, ys], [rc, ys + 0.7], [rc, top - 0.9], [rc + 0.3, top - 0.55], [rc + 0.3, top], [rc - 0.45, top], [rc - 0.45, top - 0.5], [0, top - 0.5]], { sides: 8, yaw: Math.PI / 8, bands })
  return [paint(plinth, b.tint), paint(shaft, b.tint)]
}

const M40: Brick = { key: 'm40', group: 'C5', at: SITES.m40.park, plinth: 4.4, plinthH: 6, chamfer: 3.5, w0: 3.4, w1: 2.8, h: 33, capH: 3, capW: 3.2, tint: PAINT.brick }
const M32: Brick = { key: 'm32', group: 'C6', at: SITES.m32.park, plinth: 4.0, plinthH: 5.5, chamfer: 3, w0: 3.0, w1: 2.4, h: 30, capH: 2.5, capW: 2.8, tint: PAINT.brick }
const BW: Brick = { key: 'bw', group: 'C7', at: SITES.bw.park, plinth: 6, plinthH: 9.5, chamfer: 3.5, w0: 5.3, w1: 3.4, h: 50, capH: 5, capW: 4.1, tint: PAINT.brickBright }

// ── the B.O.F. tripod ──────────────────────────────────────────────────────────────────────────────────────────────

export const TRI = { foot: 8.7, knee: 3.2, kneeY: 46, top: 76, r: 1.0 }
/** the legs' plan angles: west (the spiral stair), north-east (black), south-east */
export const LEGS = [Math.PI, -Math.PI / 3, Math.PI / 3]
/** leg k's axis at height y, in plan */
export const bofAxis = (k: number, y: number): V2 => polar(L(...SITES.bof.park), y >= TRI.kneeY ? TRI.knee : TRI.foot + ((TRI.knee - TRI.foot) * y) / TRI.kneeY, LEGS[k]!)
/** the spiral stair's turn at height y (a turn every 12 m), and its stringer's radius from the leg's axis */
export const stairTurn = (y: number) => LEGS[0]! + (y / 12) * Math.PI * 2
export const STAIR_R = TRI.r + 0.55
const LEG_ROLE: Role[] = ['rust', 'steel', 'rust']
const LEG_TINT = [PAINT.rust, PAINT.soot, PAINT.rust]

function tripod(): Part[] {
  const g: ChimneyGroup = 'C2'
  const c = L(...SITES.bof.park)
  const out: Part[] = []
  const axisAt = bofAxis
  const collars = (len: number) => Array.from({ length: Math.floor(len / 12) }, (_, i) => (i + 1) * 12).filter((y) => y < len - 1)
  for (let k = 0; k < 3; k++) {
    const foot = v3(axisAt(k, 0.13), 0.13)
    const knee = v3(axisAt(k, TRI.kneeY), TRI.kneeY)
    const d: V3 = [knee[0] - foot[0], knee[1] - foot[1], knee[2] - foot[2]]
    const len = Math.hypot(...d)
    const axis: V3 = [d[0] / len, d[1] / len, d[2] / len]
    out.push(paint(box(`bof-foot-${k}`, g, 'concrete', axisAt(k, 0), 0, [3.2, 0.4, 3.2]), PAINT.pad))
    out.push(paint(vessel(`bof-leg-${k}`, g, LEG_ROLE[k]!, foot, [[TRI.r, 0], [TRI.r, len + 0.4]], { axis, sides: 14, bands: collars(len) }), LEG_TINT[k]!))
    const up = TRI.top - TRI.kneeY
    out.push(paint(vessel(`bof-flue-${k}`, g, LEG_ROLE[k]!, knee, [[TRI.r, 0], [TRI.r, up], [TRI.r + 0.2, up], [TRI.r + 0.2, up + 0.4], [0, up + 0.4]], { sides: 14, bands: collars(up) }), LEG_TINT[k]!))
    // the burner cap: a flared drum and a dome
    out.push(paint(vessel(`bof-cap-${k}`, g, 'grey', v3(axisAt(k, TRI.top), TRI.top + 0.4), [[TRI.r + 0.35, 0], [TRI.r + 0.35, 1.3], [TRI.r - 0.1, 2.2], [0.35, 2.9], [0, 3.0]], { sides: 14 }), PAINT.caps))
  }
  // the three triangular cross-frames: plate girders from leg to leg
  for (const y of [12, 28, 40])
    for (let k = 0; k < 3; k++) {
      const a = axisAt(k, y)
      const b = axisAt((k + 1) % 3, y)
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const n = Math.hypot(dx, dz)
      const s = (TRI.r - 0.05) / n
      out.push(paint(beam(`bof-frame-${y}-${k}`, g, 'rust', [a[0] + dx * s, y, a[1] + dz * s], [b[0] - dx * s, y, b[1] - dz * s], 0.35, 1.2), PAINT.rust))
    }
  // the two galleries: triangles round the legs
  const tri = (r: number): V2[] => LEGS.map((a) => polar(c, r, a + Math.PI / 3))
  out.push(deck('bof-gallery-low', g, 'steel', tri(2 * (TRI.knee + (TRI.foot - TRI.knee) * (2 / TRI.kneeY)) + 1.2), 44, true))
  out.push(deck('bof-gallery-top', g, 'steel', tri(2 * TRI.knee + 1.2), 73, true))
  // the mast from the top gallery
  out.push(paint(vessel('bof-mast', g, 'grey', v3(c, 73), [[0.16, 0], [0.1, 13], [0, 13]], { sides: 6 }), PAINT.caps))
  // the spiral stair up the west leg: its stringer, wound round the leg (a turn every 12 m, six points a turn)
  const pts: V3[] = []
  const ro = STAIR_R
  const turn = stairTurn
  // it starts and ends in the leg (a bracket each end)
  pts.push(v3(polar(axisAt(0, 1), TRI.r - 0.15, turn(1)), 1))
  for (let y = 1; y <= 72; y += 2) pts.push(v3(polar(axisAt(0, y), ro, turn(y)), y))
  pts.push(v3(polar(axisAt(0, 72), TRI.r - 0.15, turn(72)), 72))
  out.push(paint(pipe('bof-stair', g, 'rust', pts, 0.3), PAINT.rust))
  // the flue elbow into the black leg's foot, lying on the ground
  const fa = LEGS[1]!
  out.push(paint(vessel('bof-inlet', g, 'steel', v3(polar(axisAt(1, 1), 0.2, fa), 1.07), [[0.9, 0], [0.9, 4.2], [1.05, 4.2], [1.05, 4.5], [0, 4.5]], { axis: [Math.cos(fa), 0, Math.sin(fa)], sides: 14 }), PAINT.soot))
  return out
}

// ── the Horno Alto 1 yard ──────────────────────────────────────────────────────────────────────────────────────────

/** the stove row's direction (bearing 77°: ENE) and its south normal */
const DIR: V2 = [Math.cos((13 * Math.PI) / 180), -Math.sin((13 * Math.PI) / 180)]
const SOUTH: V2 = [-DIR[1], DIR[0]]
const along = (p: V2, s: number, t = 0): V2 => [p[0] + DIR[0] * s + SOUTH[0] * t, p[1] + DIR[1] * s + SOUTH[1] * t]
/** the first (west) stove, the pitch */
const S1 = L(358, 564)
const PITCH = 9.5
const STOVE = { r0: 3.9, r1: 3.45, h: 26 }
const stoveR = (y: number) => STOVE.r0 + ((STOVE.r1 - STOVE.r0) * y) / STOVE.h
/** the furnace shell: its centre, 17 m west of the first stove; the planter it stands on */
const SHELL_C = along(S1, -17)
const PLANTER = { half: 9, h: 1.8, wall: 0.5 }
/** the shell's profile from the planter: hearth, mantle, body */
const SHELL: [number, number][] = [[3.2, 0], [3.2, 3.2], [4.8, 4.7], [4.8, 5.3], [4.2, 24.2], [4.45, 24.2], [4.45, 24.8], [3.9, 24.8], [3.9, 24.3], [0, 24.3]]
const shellR = (y: number) => {
  const q = y - PLANTER.h
  for (let i = 1; i < SHELL.length; i++) {
    const [ra, ya] = SHELL[i - 1]!
    const [rb, yb] = SHELL[i]!
    if (q >= ya && q <= yb && yb > ya) return ra + ((rb - ra) * (q - ya)) / (yb - ya)
  }
  return 0
}

function yard(): Part[] {
  const g: ChimneyGroup = 'H1'
  const out: Part[] = []
  const stoves = Array.from({ length: 5 }, (_, i) => along(S1, i * PITCH))
  stoves.forEach((c, i) => {
    out.push(paint(vessel(`stove-${i + 1}`, g, 'steel', v3(c, 0), [[STOVE.r0 + 0.2, 0], [STOVE.r0 + 0.2, 1.2], [STOVE.r0, 1.2], [STOVE.r1, STOVE.h], [2.6, STOVE.h + 1.6], [1.2, STOVE.h + 2.4], [0, STOVE.h + 2.5]], { sides: 20, bands: [6, 12, 18] }), PAINT.soot))
    out.push(deck(`stove-${i + 1}-top`, g, 'steel', circle(c, STOVE.r1 + 0.9, 14), STOVE.h, true))
    out.push(paint(vessel(`stove-${i + 1}-stack`, g, 'steel', v3(c, STOVE.h + 2.2), [[0.85, 0], [0.85, 40 - STOVE.h - 2.2], [0.97, 40 - STOVE.h - 2.2], [0.97, 40 - STOVE.h - 1.8], [0, 40 - STOVE.h - 1.8]], { sides: 12, bands: [4] }), PAINT.soot))
  })
  // the hot-blast main along the stoves' south side at 24 m, down at the west end and into the bustle ring
  const my = 24
  const mr = 0.7
  const off = stoveR(my) + mr + 0.05
  const ringY = PLANTER.h + 4.0
  const ringR = shellR(ringY) + 1.5
  // the ring's points (16), one of them facing the stoves, where the main comes in
  const ring: V3[] = Array.from({ length: 16 }, (_, k) => {
    const a = Math.atan2(DIR[1], DIR[0]) + (k / 16) * Math.PI * 2
    return v3(polar(SHELL_C, ringR, a), ringY)
  })
  const inlet = ring[0]!
  const drop = along(S1, -6, off)
  out.push(
    paint(
      pipe('hot-blast-main', g, 'steel', [v3(along(stoves[4]!, 0, stoveR(my) - 0.2), my), v3(along(stoves[4]!, 0, off), my), v3(drop, my), v3(drop, ringY + 1.2), v3(drop, ringY), [drop[0] - DIR[0] * 1.2, ringY, drop[1] - DIR[1] * 1.2], inlet], mr),
      PAINT.soot,
    ),
  )
  out.push(paint(pipe('bustle-ring', g, 'rust', ring, 0.7, true), PAINT.rust))
  // the tuyere stubs: from the ring down into the hearth
  for (let k = 1; k < 16; k += 2) {
    const a = Math.atan2(DIR[1], DIR[0]) + (k / 16) * Math.PI * 2
    out.push(paint(pipe(`tuyere-${k}`, g, 'rust', [ring[k]!, v3(polar(SHELL_C, 3.1, a), PLANTER.h + 2.6)], 0.22), PAINT.rust))
  }
  // the brick planter the shell stands on: four walls round a planted top
  const h = PLANTER.half
  const corner = (u: number, v: number) => along(SHELL_C, u, v)
  const cs = [corner(-h, -h), corner(h, -h), corner(h, h), corner(-h, h)]
  cs.forEach((a, i) => out.push(paint(wall(`planter-wall-${i}`, g, 'rust', a, cs[(i + 1) % 4]!, PLANTER.h, PLANTER.wall), PAINT.brick)))
  const hi = h - PLANTER.wall / 2
  out.push(paint(deck('planter-top', g, 'green', [corner(-hi, -hi), corner(hi, -hi), corner(hi, hi), corner(-hi, hi)], PLANTER.h, false, 0.3), PAINT.planter))
  // the shell on its eight columns
  out.push(paint(vessel('shell', g, 'rust', v3(SHELL_C, PLANTER.h), SHELL, { sides: 20, bands: [7, 11, 15, 19] }), PAINT.rust))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    const p = polar(SHELL_C, 4.1, a)
    out.push(beam(`shell-column-${k}`, g, 'steel', v3(p, PLANTER.h), v3(p, PLANTER.h + 4.1), 0.35, 0.35))
  }
  const topY = PLANTER.h + 24.3
  out.push(deck('shell-top', g, 'steel', circle(SHELL_C, 5.3, 16), topY, true))
  // the bridge: a plate girder from the shell to the first stove at 16 m, and the lattice walkway down to it from the
  // shell's top
  const gy = 16
  const gFrom = v3(along(SHELL_C, shellR(gy) - 0.05), gy)
  const gTo = v3(along(S1, -(stoveR(gy) - 0.05)), gy)
  out.push(beam('bridge-girder', g, 'steel', gFrom, gTo, 0.5, 1.4))
  const landing = along(S1, -(stoveR(gy) + 3.5))
  out.push({ kind: 'truss', id: 'bridge-walkway', group: g, role: 'steel', from: v3(along(SHELL_C, 5.1), topY), to: v3(landing, gy + 0.7), width: 1.2, depth: 1.2 } satisfies Truss)
  // the B&W's flue from the fifth stove at 14 m
  const bw = L(...SITES.bw.park)
  const s5 = stoves[4]!
  const [dx, dz] = [bw[0] - s5[0], bw[1] - s5[1]]
  const n = Math.hypot(dx, dz)
  const fy = 14
  out.push(paint(pipe('bw-flue', g, 'steel', [[s5[0] + (dx / n) * (stoveR(fy) - 0.1), fy, s5[1] + (dz / n) * (stoveR(fy) - 0.1)], [bw[0] - (dx / n) * 2.5, fy, bw[1] - (dz / n) * 2.5]], 0.5), PAINT.soot))
  // the low brick walls: west of the planter (photo 10), and east from the B&W along the lawn (photo 11)
  out.push(paint(wall('yard-wall-w', g, 'rust', corner(-h, h - 2), along(SHELL_C, -h - 14, h - 2), 2.6, 0.5), PAINT.brick))
  out.push(paint(wall('yard-wall-e', g, 'rust', along(bw, 4.5, 3.2), along(bw, 30, 3.2), 1.4, 0.5), PAINT.brick))
  // the water tower: a stone base and a steel tank with a caged ladder (photos 13–15)
  const wt = L(431, 554)
  out.push(paint(vessel('water-tower-base', g, 'concrete', v3(wt, 0), [[3.3, 0], [3.1, 6.3], [3.35, 6.3], [3.35, 6.6], [0, 6.6]], { sides: 20 }), PAINT.stone))
  out.push(paint(vessel('water-tower-tank', g, 'steel', v3(wt, 6.6), [[2.7, 0], [2.7, 7.4], [2.8, 7.4], [2.8, 7.7], [0, 7.7]], { sides: 20, bands: [2.5, 5] }), PAINT.tank))
  const wa = -Math.PI / 2
  out.push({ ...ladder('water-tower-ladder', g, wt, wa, 6.6, 2.7, 14.1, 2.7), from: v3(polar(wt, 2.92, wa), 6.6), to: v3(polar(wt, 2.92, wa), 14.1) })
  return out
}

export const PARTS: Part[] = [
  ...steelStack(LEWIS),
  ...tripod(),
  ...ACER.flatMap(steelStack),
  ...steelStack(M46),
  ...brickChimney(M40),
  ...brickChimney(M32),
  ...brickChimney(BW),
  ...yard(),
]

const REQUIRED = [
  'lewis-stack', 'lewis-gallery', 'lewis-ladder',
  'bof-leg-0', 'bof-leg-1', 'bof-leg-2', 'bof-flue-0', 'bof-cap-0', 'bof-gallery-low', 'bof-gallery-top', 'bof-stair', 'bof-mast',
  'acer-w-stack', 'acer-m-stack', 'acer-e-stack', 'acer-m-gallery', 'acer-w-ring',
  'm46-stack', 'm46-gallery',
  'm40-plinth', 'm40-shaft', 'm32-plinth', 'm32-shaft', 'bw-plinth', 'bw-shaft',
  'stove-1', 'stove-5', 'stove-1-stack', 'shell', 'bustle-ring', 'hot-blast-main', 'bridge-girder', 'bridge-walkway', 'water-tower-tank',
]

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-220, 225], z: [-255, 262] },
  crossings: [
    [/^bof-stair$/, /^bof-(frame|gallery)/, 'the spiral stair winds through the frames and galleries it serves'],
    [/-ladder$/, /-gallery$/, 'a ladder climbs through its gallery\'s hatch'],
    [/^hot-blast-main$/, /^planter/, 'the main drops outside the planter and runs over its wall into the ring'],
  ],
  coplanar: true,
}

export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
