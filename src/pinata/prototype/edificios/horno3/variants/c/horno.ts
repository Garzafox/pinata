// PROTOTYPE — Horno 3, variant C (cartonería): the building. El Gigante Durmiente as a collectible papier-mâché folk
// figure: the furnace, its pipes, the museum pavilion and a stove sculpted lumpy (./sculpt.ts); the skip bridge, the
// A-frame, the head frame, the platforms, railings and stairs rolled and cut from paper (./sheet.ts); all painted by
// hand with one shader (./paint.ts). Real scale in metres, centred on the OSM footprint, ground at y = 0, north −z.
import { ellipsoid, tube as tubePart, type V3 } from '../../../../paper/sdf'
import type { BuildingBuilt } from '../../../types'
import { C, PAT, cartonMaterial, rgb } from './paint'
import { type Piece, aroundY, hall, pipe, roundBox, sculpt, torus } from './sculpt'
import { type Paint, Sheet, add, block, board, lerp, member, norm, plate, railing, smooth, stair, sub, truss, tube } from './sheet'

const TAU = Math.PI * 2
/** the furnace's axis */
const FX = 4
const FZ = 2
const F = (x: number, y: number, z: number): V3 => [FX + x, y, FZ + z]

// ── paints ───────────────────────────────────────────────────────────────────────────────────────────────────────

const P = {
  hearth: { tint: C.rustDark, pat: PAT.steel, rnd: 0.1 },
  belly: { tint: C.steel, pat: PAT.zig, rnd: 0.2 },
  shaft: { tint: C.rust, pat: PAT.steel, rnd: 0.3 },
  top: { tint: C.steel, pat: PAT.steel, rnd: 0.4 },
  ring: { tint: C.orange, pat: PAT.plain, rnd: 0.5 },
  pipe: { tint: C.charcoal, pat: PAT.pipe, rnd: 0.6 },
  house: { tint: C.rust, pat: PAT.steel, rnd: 0.7 },
  frame: { tint: rgb('#a64e27'), pat: PAT.member, rnd: 0.2 },
  leg: { tint: C.rustDark, pat: PAT.member, rnd: 0.8 },
  rail: { tint: C.orange, pat: PAT.member, rnd: 0.4 },
  deck: { tint: rgb('#b8552a'), pat: PAT.deck, rnd: 0.3 },
  tread: { tint: C.rustDark, pat: PAT.plain, rnd: 0.1 },
  wall: { tint: C.louvre, pat: PAT.louvre, rnd: 0.2 },
  wallHi: { tint: rgb('#55575d'), pat: PAT.louvre, rnd: 0.6 },
  glass: { tint: C.glass, pat: PAT.glass },
  sign: { tint: C.signOrange, pat: PAT.sign },
  concrete: { tint: C.concrete, pat: PAT.concrete },
  stove: { tint: C.rustDark, pat: PAT.steel, rnd: 0.9 },
  stoveBand: { tint: C.steel, pat: PAT.zig, rnd: 0.5 },
} satisfies Record<string, Paint>

// ── small geometry helpers ───────────────────────────────────────────────────────────────────────────────────────

/** a regular polygon round (cx, cz), counter-clockwise by angle */
function ngon(cx: number, cz: number, r: number, n: number, rot = 0): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * TAU
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as [number, number]
  })
}

/** the convex hull of points (x, z), counter-clockwise by angle */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: [number, number][] = []
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop()
    lo.push(q)
  }
  const up: [number, number][] = []
  for (const q of [...p].reverse()) {
    while (up.length >= 2 && cr(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop()
    up.push(q)
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)]
}

const at = (poly: [number, number][], y: number): V3[] => poly.map(([x, z]) => [x, y, z])

/** a platform: a deck plate, a railing round its rim, brackets from the vessel (radius rv) under it */
function platform(s: Sheet, poly: [number, number][], y: number, rv: number) {
  plate(s, poly, y, 0.45, P.deck)
  railing(s, at(poly, y), P.rail, { closed: true, gap: 2.4, r: 0.11 })
  for (const [x, z] of poly) {
    const dx = x - FX
    const dz = z - FZ
    const d = Math.hypot(dx, dz)
    member(s, [FX + (dx / d) * rv, y - 3.2, FZ + (dz / d) * rv], [x, y - 0.4, z], 0.2, P.frame)
  }
}

/** a vertical circle of rolled paper (a pulley wheel), in the plane spanned by e1 and y */
function wheel(s: Sheet, c: V3, e1: V3, r: number, tr: number, paint: Paint) {
  const pts = Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * TAU
    return add(add(c, e1, Math.cos(a) * r), [0, 1, 0], Math.sin(a) * r)
  })
  tube(s, pts, tr, paint, { sides: 5, caps: false, inkEnds: false })
  for (let i = 0; i < 4; i++) member(s, pts[i * 4]!, pts[i * 4 + 8 > 16 ? i * 4 - 8 : i * 4 + 8]!, tr * 0.6, paint, 4)
}

// ── the furnace ──────────────────────────────────────────────────────────────────────────────────────────────────

/** the vessel's radius at a height (the profile the pieces are built on) */
const PROFILE: [number, number][] = [
  [-1, 7.0],
  [13, 7.4],
  [22, 8.4],
  [26, 8.2],
  [46, 5.3],
  [52, 3.0],
  [57, 3.2],
]
function vesselR(y: number) {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [y0, r0] = PROFILE[i]!
    const [y1, r1] = PROFILE[i + 1]!
    if (y <= y1) return r0 + ((r1 - r0) * Math.max(0, y - y0)) / (y1 - y0)
  }
  return PROFILE[PROFILE.length - 1]![1]
}

function vesselPiece(name: string, y0: number, y1: number, paint: Paint, band?: [number, number]): Piece {
  const ys = PROFILE.map(([y]) => y).filter((y) => y > y0 && y < y1)
  const pts: V3[] = [y0, ...ys, y1].map((y) => F(0, y, 0))
  const radii = [y0, ...ys, y1].map(vesselR)
  return { part: tubePart(name, pts, radii, 0.6), paint, line: 0, map: aroundY(FX, FZ), R: radii.reduce((a, b) => a + b, 0) / radii.length, band }
}

const UPTAKE_R = 1.25
/** the four uptakes rise from the top cone and pair up over the top into two apexes (west and east) */
function uptakePaths(): V3[][] {
  const paths: V3[][] = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      paths.push([F(sx * 2.6, 48.5, sz * 2.6), F(sx * 3.5, 56, sz * 3.5), F(sx * 3.6, 64, sz * 3.6), F(sx * 3.4, 67.6, sz * 2.0), F(sx * 3.3, 69, 0)])
  return paths
}
const APEX_W = F(-3.3, 69, 0)
const APEX_E = F(3.3, 69, 0)

function furnacePieces(): Piece[] {
  const pieces: Piece[] = [
    vesselPiece('hearth', 8, 22, P.hearth),
    vesselPiece('belly', 22, 27, P.belly, [24.4, 2.2]),
    vesselPiece('shaft', 27, 46, P.shaft),
    vesselPiece('top', 46, 57, P.top),
  ]
  // riveted rings round the vessel
  for (const [y, r] of [
    [21.8, 0.75],
    [27.2, 0.6],
    [33, 0.5],
    [40, 0.5],
    [46.2, 0.55],
  ] as const)
    pieces.push({ part: torus('ring', F(0, y, 0), vesselR(y) + 0.1, r, 0.25), paint: P.ring, line: 2, map: aroundY(FX, FZ), R: vesselR(y) })
  // the bustle pipe, just above the pavilion roof, and its tuyere stocks down into the belly
  pieces.push({ part: torus('bustle', F(0, 24.5, 0), 10.6, 1.1, 0.3), paint: P.pipe, line: 1, map: aroundY(FX, FZ), R: 10.6 })
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.13
    const c = Math.cos(a)
    const s = Math.sin(a)
    pieces.push(pipe('tuyere', [F(c * 10.4, 24, s * 10.4), F(c * 9.6, 22.4, s * 9.6), F(c * 8.2, 21, s * 8.2)], [0.42, 0.38, 0.34], 0.35, P.pipe, 1))
  }
  // the charging top: a bell hopper
  pieces.push({ part: ellipsoid('hopper', F(0, 58.5, 0), [3.6, 1.8, 3.6], 0.8), paint: P.top, line: 0, map: aroundY(FX, FZ), R: 3.5 })
  // the uptakes, their crossover arch and bleeder stacks (the horns)
  for (const path of uptakePaths()) pieces.push(pipe('uptake', path, [UPTAKE_R, UPTAKE_R, UPTAKE_R, UPTAKE_R * 1.05, UPTAKE_R * 1.25], 0.7, P.pipe, 1))
  pieces.push(pipe('crossover', [APEX_W, F(-1.8, 71.2, 0), F(1.8, 71.2, 0), APEX_E], [1.35, 1.1, 1.1, 1.35], 0.6, P.pipe, 1))
  for (const [ap, lean] of [
    [APEX_W, -0.9],
    [APEX_E, 0.9],
  ] as const) {
    const topP = add(ap, [lean, 9.5, 0])
    pieces.push(pipe('bleeder', [ap, add(ap, [lean * 0.5, 5, 0]), topP], [0.8, 0.62, 0.55], 0.5, P.pipe, 1))
    pieces.push({ part: ellipsoid('bleeder cap', add(topP, [0, 0.4, 0]), [0.95, 0.55, 0.95], 0.3), paint: P.ring, line: 2, map: aroundY(topP[0], topP[2]), R: 0.9 })
  }
  return pieces
}

/** the downcomer: from the west apex out and down, diving into the pavilion roof */
function downcomer(s: Sheet) {
  const pts = smooth([APEX_W, F(-6.5, 68.2, 1.2), F(-10.5, 62, 3.4), F(-19, 42, 8.5), F(-26, 20, 12.5), F(-28, 13, 13.5)], 6)
  tube(s, pts, 1.55, P.pipe, { sides: 12, lump: 0.06 })
  // a dust-valve collar partway down
  tube(s, [F(-17.4, 45.6, 7.6), F(-18.2, 43.8, 8.1)], 2.0, P.ring, { sides: 12, lump: 0.04 })
}

// ── the steel: columns, platforms, stairs, head frame, skip bridge, A-frame ─────────────────────────────────────────

const LEVELS = [29, 35.5, 42, 48.5, 57]

function steel(s: Sheet) {
  // four main columns round the vessel, leaning in a little
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      tube(s, [F(sx * 9.2, 0, sz * 9.2), F(sx * 8.4, 29, sz * 8.4), F(sx * 6.9, 48.5, sz * 6.9)], 0.85, P.leg, { sides: 6 })
      member(s, F(sx * 8.4, 29, sz * 8.4), F(sx * 8.4, 29, -sz * 8.4), 0.4, P.frame)
      member(s, F(sx * 7.6, 39, sz * 7.6), F(-sx * 7.6, 39, sz * 7.6), 0.35, P.frame)
    }

  // ring platforms, octagonal low down, squarer up high, each with a south wing to the stair tower
  LEVELS.forEach((y, i) => {
    const r = [12.8, 11.8, 10.8, 10, 8.6][i]!
    const oct = ngon(FX, FZ, r, 8, TAU / 16 + (i % 2) * 0.12)
    const wing: [number, number][] = i === 4 ? [[FX - 8.6, FZ + 12.4], [FX + 8.6, FZ + 12.4]] : [[FX - 6, FZ + r * 0.93], [FX + 6, FZ + r * 0.93]]
    const poly = i === 4 ? hull([...ngon(FX, FZ, 8.6 * Math.SQRT2, 4, TAU / 8), ...wing]) : hull([...oct, ...wing])
    platform(s, poly, y, vesselR(y - 3.2) + 0.3)
  })

  // the zig-zag stair tower on the south side between the platforms
  const zs = FZ + 14.2
  for (let i = 0; i < LEVELS.length - 1; i++) {
    const x0 = i % 2 ? 6 : -6
    stair(s, [FX + x0, LEVELS[i]!, zs], [FX - x0, LEVELS[i + 1]!, zs], 2.2, P.rail, P.tread)
  }
  for (let i = 0; i < LEVELS.length; i++)
    for (const x of [-7.4, 7.4]) {
      const y = LEVELS[i]! - 0.06
      plate(s, [[FX + x - 1.4, zs - 2.6], [FX + x + 1.4, zs - 2.6], [FX + x + 1.4, zs + 1.3], [FX + x - 1.4, zs + 1.3]], y, 0.35, P.deck)
      member(s, [FX + x, y - 0.3, zs + 1.1], [FX + x, i ? LEVELS[i - 1]! : 18, zs + 1.1], 0.2, P.frame)
    }

  // the head frame over the top: four posts, braced, two floors and the top platform at 70 m, two pulley wheels
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) member(s, F(sx * 5, 46, sz * 5), F(sx * 4.2, 72.2, sz * 4.2), 0.42, P.frame, 6)
  for (const [ya, yb] of [
    [57, 64],
    [64, 70],
  ] as const)
    for (let f = 0; f < 4; f++) {
      const a = (f / 4) * TAU + TAU / 8
      const b = a + TAU / 4
      const ra = 4.6 * Math.SQRT2
      member(s, F(Math.cos(a) * ra, ya, Math.sin(a) * ra), F(Math.cos(b) * ra, yb, Math.sin(b) * ra), 0.24, P.frame)
      member(s, F(Math.cos(b) * ra, ya, Math.sin(b) * ra), F(Math.cos(a) * ra, yb, Math.sin(a) * ra), 0.24, P.frame)
    }
  for (const [y, h] of [
    [64, 6.2],
    [70, 5.4],
  ] as const) {
    const sq: [number, number][] = [[FX - h, FZ - h], [FX + h, FZ - h], [FX + h, FZ + h], [FX - h, FZ + h]]
    plate(s, sq, y, 0.4, P.deck)
    railing(s, at(sq, y), P.rail, { closed: true, gap: 2.2, r: 0.1 })
  }
  stair(s, F(-3.5, 57, -7), F(3, 64, -7), 1.8, P.rail, P.tread)
  stair(s, F(3, 64, 7), F(-2.5, 70, 7), 1.8, P.rail, P.tread)
  for (const [x, y, z] of [
    [3.8, 64, -7],
    [3.8, 64, 7],
    [-3.3, 70, 7],
  ] as const)
    plate(s, [[FX + x - 1.2, FZ + z - 1.2], [FX + x + 1.2, FZ + z - 1.2], [FX + x + 1.2, FZ + z + 1.2], [FX + x - 1.2, FZ + z + 1.2]], y - 0.05, 0.35, P.deck)
  for (const z of [-1.4, 1.4]) wheel(s, F(2.2, 73.6, z), [1, 0, 0], 1.7, 0.2, P.ring)
  member(s, F(2.2, 73.6, -1.8), F(2.2, 73.6, 1.8), 0.18, P.frame)
  for (const z of [-1.9, 1.9]) member(s, F(2.2, 73.6, z), F(2.2, 70, z * 1.5), 0.2, P.frame)

  // the skip bridge: a box truss from the head frame down to the skip pit in the east yard, a deck with the skip
  // track, a stair rail down one side, and a bent holding it up partway
  const top = F(7.8, 64.5, 0)
  const foot = F(41, 0.8, 4)
  const t = truss(s, top, foot, 4.2, 3.4, 4.4, P.frame, { chord: 0.42, web: 0.22 })
  const deckO = add(add(top, t.up, 2.25), t.side, -2.3)
  board(s, deckO, [t.side[0] * 4.6, t.side[1] * 4.6, t.side[2] * 4.6], sub(foot, top), 0.25, P.deck)
  for (const sd of [-1, 1]) tube(s, [add(add(top, t.up, 2.4), t.side, sd * 0.8), add(add(foot, t.up, 2.4), t.side, sd * 0.8)], 0.14, P.leg, { sides: 4 })
  railing(s, [add(add(top, t.up, 2.25), t.side, 2.2), add(add(foot, t.up, 2.25), t.side, 2.2)], P.rail, { gap: 3, r: 0.1 })
  const mid = lerp(top, foot, 0.62)
  const legs: [V3, V3][] = [-1, 1].map((sd) => {
    const hi = add(add(mid, t.up, -1.7), t.side, sd * 2.1)
    const lo: V3 = [hi[0] - 1.5, 0, hi[2] + sd * 3.5]
    tube(s, [lo, hi], 0.6, P.leg, { sides: 6 })
    return [lo, hi]
  })
  member(s, legs[0]![1], legs[1]![1], 0.4, P.frame)
  for (const k of [0.4, 0.75]) member(s, lerp(legs[0]![0], legs[0]![1], k), lerp(legs[1]![0], legs[1]![1], k), 0.32, P.frame)
  member(s, lerp(legs[0]![0], legs[0]![1], 0.4), lerp(legs[1]![0], legs[1]![1], 0.75), 0.25, P.frame)
  // the skip pit
  block(s, add(foot, [2, 0.3, 0]), [4.5, 1.2, 4], 0, P.concrete)

  // the A-frame: a pair of great legs braced back from the top to the west yard
  const tops: V3[] = [F(-4.2, 60.5, -3.4), F(-4.2, 60.5, 3.4)]
  const feet: V3[] = [F(-37, 0, -10), F(-37, 0, 8)]
  for (let i = 0; i < 2; i++) tube(s, [feet[i]!, lerp(feet[i]!, tops[i]!, 0.5), tops[i]!], [1.35, 1.2, 1.05], P.leg, { sides: 8 })
  for (let k = 1; k <= 4; k++) {
    const a = lerp(feet[0]!, tops[0]!, k / 5)
    const b = lerp(feet[1]!, tops[1]!, k / 5)
    member(s, a, b, 0.45, P.frame, 6)
    if (k < 4) {
      member(s, a, lerp(feet[1]!, tops[1]!, (k + 1) / 5), 0.32, P.frame)
      member(s, b, lerp(feet[0]!, tops[0]!, (k + 1) / 5), 0.32, P.frame)
    }
  }
  // struts from the A-frame's head into the head frame
  for (const tp of tops) member(s, tp, F(-4.8, 57, Math.sign(tp[2] - FZ) * 4.8), 0.5, P.frame, 6)
}

// ── the museum pavilion ──────────────────────────────────────────────────────────────────────────────────────────

const LOWER: [number, number][] = [
  [18, -2],
  [16, 20],
  [6, 30],
  [-24, 30],
  [-36, 16],
  [-38, -4],
  [-26, -18],
  [4, -18],
]
const UPPER: [number, number][] = [
  [12, -4],
  [12, 10],
  [4, 16],
  [-20, 16],
  [-26, 8],
  [-26, -2],
  [-18, -8],
  [4, -10],
]
const LOWER_EAVE = 10
const UPPER_EAVE = 16.5

function pavilionPieces(): Piece[] {
  return [
    { part: hall('lower', LOWER, LOWER_EAVE, 0.5, 15.2, 0.6, 0), paint: P.wall, line: 4, map: aroundY(-10, 6), R: 24, band: [LOWER_EAVE - 1, 0.55] },
    { part: hall('upper', UPPER, UPPER_EAVE, 0.62, 21.5, 0.6, 0.3), paint: P.wallHi, line: 5, map: aroundY(-7, 4), R: 16, band: [UPPER_EAVE - 0.9, 0.5] },
  ]
}

/** the entrance side: a glazed vestibule under a canopy, the horno³ sign, and a row of colourful banners */
function entrance(s: Sheet) {
  const z = 30.7
  board(s, [-19, 0, z + 2.6], [16, 0, 0], [0, 4.4, 0], 0.2, P.glass)
  for (const x of [-19.2, -2.8]) board(s, [x, 0, z], [0, 0, 2.8], [0, 4.4, 0], 0.2, P.glass)
  plate(s, [[-21, z - 0.2], [-1, z - 0.2], [-1, z + 4.4], [-21, z + 4.4]], 4.9, 0.5, P.concrete)
  board(s, [-17.5, 5.1, z + 3.6], [11.5, 0, 0], [0, 2.9, 0], 0.3, P.sign)
  const colours = [C.pink, C.yellow, C.green, C.red, C.blue, C.pink, C.yellow]
  colours.forEach((tint, i) => {
    const x = 0.8 + i * 2.35
    board(s, [x, 2.2, z + 0.45], [1.7, 0, 0], [0, 6.2, 0], 0.08, { tint, pat: PAT.banner, rnd: i / 7 })
    member(s, [x - 0.2, 8.5, z + 0.5], [x + 1.9, 8.5, z + 0.5], 0.07, P.leg, 4)
  })
  // more banners round the south-east facet
  const a: V3 = [16, 0, 20]
  const b: V3 = [6, 0, 30]
  const along = norm(sub(b, a))
  const out = norm([along[2], 0, -along[0]])
  for (let i = 0; i < 4; i++) {
    const p = add(add(lerp(a, b, 0.14 + i * 0.2), out, 0.5), [0, 2.4, 0])
    board(s, p, [along[0] * 1.7, 0, along[2] * 1.7], [0, 6, 0], 0.08, { tint: colours[(i + 2) % colours.length]!, pat: PAT.banner, rnd: 0.3 + i / 9 })
  }
}

// ── the build ────────────────────────────────────────────────────────────────────────────────────────────────────

export function buildHorno(): BuildingBuilt {
  const material = cartonMaterial({ seamW: 0.13, strip: 1.25, chip: 0.014, relief: 0.06 })

  const furnace = furnacePieces()
  const pavilion = pavilionPieces()
  const furnaceGeo = sculpt(furnace, pavilion, { h: 0.42, lump: 0.22, freq: 0.22, seed: 3, error: 0.07, min: F(-14, 8, -12.5), max: F(14, 81, 12.5) })
  const pavilionGeo = sculpt(pavilion, furnace.slice(0, 4), { h: 0.6, lump: 0.25, freq: 0.1, seed: 5, error: 0.14, min: [-40, -0.3, -20], max: [20, 22.5, 32] })

  // a hot-blast stove and a stack in the north-east yard (the family of Horno 1's area)
  const stovePieces: Piece[] = [
    { part: tubePart('stove', [[26, -1, -8], [26, 26, -8]], [4.4, 4.4], 0), paint: P.stove, line: 0, map: aroundY(26, -8), R: 4.4 },
    { part: torus('stove band', [26, 17, -8], 4.5, 0.9, 0.6), paint: P.stoveBand, line: 1, map: aroundY(26, -8), R: 4.6, band: [17, 0.95] },
    { part: tubePart('stack', [[35, -1, -3], [35, 44, -3], [35, 46, -3]], [1.9, 1.35, 1.5], 0), paint: P.shaft, line: 2, map: aroundY(35, -3), R: 1.6 },
    { part: ellipsoid('stove foot', [26, 0, -8], [5.4, 1.6, 5.4], 0.8), paint: P.concrete, line: 3, map: aroundY(26, -8), R: 5.3 },
  ]
  // the skip's hoist house, by the skip pit
  const hoist: Piece[] = [
    { part: hall('hoist house', [[35, 14], [45, 14], [45, 21], [35, 21]], 5.5, 0.62, 9.5, 0.5, 0), paint: P.house, line: 4, map: aroundY(40, 17.5), R: 5 },
    { part: roundBox('hoist door', [40, 1.8, 21], [1.4, 1.9, 0.4], 0.25, 0, 0.2), paint: P.tread, line: 5, map: aroundY(40, 21), R: 1 },
  ]
  const stoveGeo = sculpt(stovePieces, [], { h: 0.4, lump: 0.18, freq: 0.25, seed: 9, error: 0.08 })
  const hoistGeo = sculpt(hoist, [], { h: 0.35, lump: 0.15, freq: 0.3, seed: 11, error: 0.06 })

  const pipes = new Sheet()
  downcomer(pipes)
  const frame = new Sheet()
  steel(frame)
  const front = new Sheet()
  entrance(front)

  const meshes = [furnaceGeo, pavilionGeo, stoveGeo, hoistGeo, pipes.geometry(), frame.geometry(), front.geometry()].map((geometry) => ({ geometry, material }))
  const triangles = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3, 0)
  return { meshes, triangles }
}

