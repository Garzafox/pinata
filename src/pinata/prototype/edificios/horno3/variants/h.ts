// PROTOTYPE — Horno 3, variant H, "Capas de cartón": the blast furnace as a layered paper sculpture. Every volume is a
// stack of cut card (./h/slices.ts): the furnace and the museum pavilion are horizontal contour sheets a hand's gap
// apart over dark spacers (the pavilion's sheets are its louvres), rust going from dark at the hearth to light at the
// top, the pavilion dark grey; the pipes and the A-frame legs are sliced the other way, into parallel vertical profile
// ribbons. The steel (skip bridge, top frame, railings, stairs) is thin cut card with its holes knifed out
// (./h/steel.ts), in rust orange. Real scale, metres; the furnace's axis at the origin, ground y = 0, north −z, east +x.
import { seeded } from '../../../paper/flaps'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { Cards, type V3, cardMaterial, flatAt, hex, paperOf, ramp } from './h/cards'
import { type Poly, beam, chamfered, insetConvex, ngon, pipe, rounded, stack, subdivide, torusRings } from './h/slices'
import { hbeam, platform, sheave, stair, truss } from './h/steel'

type Rand = () => number

// ── palette (sRGB) ──────────────────────────────────────────────────────────────────────────────────────────────────

const RUST = ['#2b1811', '#3f2217', '#57301e', '#723f25', '#8e512d', '#a86437']
const PIPE = ['#1b1c20', '#26282d', '#33363c', '#43474f']
const PAVILION = ['#1f2226', '#2b2f34', '#383d43', '#474d54', '#575e66']
const ROOF = ['#3d3a38', '#4b4643', '#5a534e', '#6a625b']
const STEEL = hex('#8a4424')
const STEEL_LIGHT = hex('#c9703a')
const STEEL_DARK = hex('#4a2618')
const RAIL = hex('#d27a3c')

// ── the furnace ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the vessel's radius at height y: hearth, bosh, belly, shaft, top cone, throat, then the charging hoppers */
const PROFILE: [number, number][] = [
  [0, 8.8], [1.6, 8.8], [1.6, 7.3], [11, 7.3], [13.5, 7.0], [22, 8.4], [25.5, 8.4], [43, 5.3], [46.5, 3.7], [50.5, 3.4],
  [50.5, 2.5], [52.5, 2.5], [54.5, 4.4], [57.5, 4.4], [57.5, 2.7], [60.5, 2.7],
]
function radiusAt(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [y0, r0] = PROFILE[i - 1]!
    const [y1, r1] = PROFILE[i]!
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return PROFILE[PROFILE.length - 1]![1]
}
const TOP = 69.5 // the top platform's deck

function furnace(out: Cards, rand: Rand) {
  const sides = 30
  stack(
    out,
    {
      y0: 0,
      y1: 60.5,
      pitch: 0.78,
      thick: 0.5,
      spacer: 0.8,
      slide: 0.05,
      turn: 0.04,
      spacerColor: () => hex('#120b08'),
      section: (y, k) => {
        let r = radiusAt(y)
        const t = y / 60
        let c = paperOf(ramp(RUST, t), rand)
        // the hearth's rings and cooling-plate bands, then the shaft's hoops: some sheets cut wider and darker
        if (y < 12.5 && k % 3 === 1) {
          r += 0.5
          c = c.multiplyScalar(0.72)
        } else if (y > 26 && y < 46 && k % 6 === 0) {
          r += 0.3
          c = c.multiplyScalar(0.8)
        } else if (k % 2) c = c.multiplyScalar(0.93)
        return { poly: ngon(sides, r, 0, 0, rand() * 0.2), color: c }
      },
    },
    rand,
  )
  // the bustle pipe round the tuyere level, and the tuyere stocks down from it
  torusRings(out, 0, 0, 14.6, 9.6, 1.15, 0.55, 0.36, 30, (y) => paperOf(ramp(PIPE, 0.3 + (y - 13) * 0.05), rand))
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    out.strip([9.6 * ca, 13.6, 9.6 * sa], [7.5 * ca, 11.0, 7.5 * sa], [-sa, 0, ca], 0.45, 0.3, hex('#2a2a2e'))
  }
}

// ── the frame, platforms and stairs round the furnace ──────────────────────────────────────────────────────────────

const COL = 7.3 // the tower columns' offset from the axis (x and z)

interface Deck {
  y: number
  poly: Poly
}
const DECKS: Deck[] = [
  { y: 26.5, poly: ngon(8, 12.2, 0, 0, Math.PI / 8) },
  { y: 33.5, poly: chamfered(-10.2, -10.2, 10.2, 10.2, 1.2) },
  { y: 40.5, poly: ngon(8, 11.8, 0, 0, Math.PI / 8) },
  { y: 47.5, poly: chamfered(-9.4, -9.4, 9.4, 9.4, 0) },
  { y: 62, poly: chamfered(-8.6, -8.6, 10.5, 8.6, 0) },
  { y: TOP, poly: ngon(8, 11.6, 0, 0, Math.PI / 8) },
]

function frame(out: Cards, rand: Rand) {
  // four corner columns carry the top works; the decks below hang off the vessel on knee braces
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    hbeam(out, [x * COL, 37, z * COL], [x * COL, TOP, z * COL], [1, 0, 0], 1.0, STEEL_DARK)
  }
  // the decks: each a rust card with a hole for the furnace (and the uptakes above the throat), railed round
  for (const d of DECKS) {
    const r = radiusAt(d.y) - 0.25
    const holes: Poly[] = d.y < 50 ? [ngon(30, r)] : []
    const deck = paperOf(STEEL, rand, 0.6)
    platform(out, d.poly, holes, d.y, 0.38, deck, RAIL)
    // knee braces under the deck, from the vessel (or the column) out to the deck's edge
    if (d.y < 50) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const r0 = radiusAt(d.y - 3.6) + 0.1
        const r1 = Math.min(9.5, r0 + 3.4)
        out.strip([r0 * ca, d.y - 3.6, r0 * sa], [r1 * ca, d.y - 0.4, r1 * sa], [-sa, 0, ca], 0.45, 0.16, STEEL_DARK)
      }
    }
  }
  // the head frame over the top works: X-braced cut-card panels on all four faces, 47.5 → the top deck
  const face = (a: V3, b: V3) => truss(out, a, b, [0, 1, 0], TOP - 47.5, { panel: 7.3, chord: 0.9, web: 0.55, thick: 0.16, pattern: 'x' }, STEEL)
  face([-COL, 47.5, -COL], [-COL, 47.5, COL])
  face([COL, 47.5, -COL], [COL, 47.5, COL])
  // the zig-zag stair up the east face, beside the skip bridge: flights between landings, 26.5 → 47.5
  const x0 = 12.1
  const flights = 6
  const rise = (47.5 - 26.5) / flights
  for (let i = 0; i < flights; i++) {
    const y = 26.5 + i * rise
    const south = i % 2 === 0
    const x = south ? x0 + 0.55 : x0 + 1.75
    const za = south ? -2.6 : 2.6
    stair(out, [x, y, za], [x, y + rise, -za], 1.05, paperOf(STEEL_LIGHT, rand, 0.5), RAIL, south ? 1 : -1)
    // the landing at the flight's head (edges: 0 north, 1 east, 2 south, 3 west)
    const zl = south ? 2.6 : -4.4
    platform(out, chamfered(x0, zl, x0 + 2.3, zl + 1.8, 0), [], y + rise, 0.25, paperOf(STEEL, rand, 0.5), RAIL, (e) => e === 3 || (south ? e === 0 : e === 2))
  }
  for (const z of [-4.4, 4.4]) for (const x of [x0 + 0.05, x0 + 2.25]) out.strip([x, 22, z], [x, 47.5, z], [0, 0, 1], 0.32, 0.12, STEEL_DARK)
  // a hoist house on the top deck, where the skip bridge comes in: a little gabled stack of sheets
  stack(
    out,
    {
      y0: TOP,
      y1: TOP + 7,
      pitch: 0.5,
      thick: 0.32,
      spacer: 0.35,
      slide: 0.03,
      section: (y) => {
        const h = y - TOP
        const t = h < 4.6 ? 0 : (h - 4.6) / 2.4
        const halfZ = 2.9 * (1 - t) + 0.25 * t
        return { poly: chamfered(4.6, -halfZ, 10.3, halfZ, 0), color: paperOf(ramp(RUST, 0.72 + h * 0.03), rand).multiplyScalar(h < 4.6 ? 1 : 1.15) }
      },
    },
    rand,
  )
  // the head sheaves at the top of the skip track
  for (const z of [-1.2, 1.2]) sheave(out, [11.4, TOP + 1.2, z], [0, 0, 1], 1.5, STEEL_DARK, 0.18)
}

// ── the skip bridge ─────────────────────────────────────────────────────────────────────────────────────────────────

const BRIDGE_FOOT: V3 = [45, 0.6, 0]
const BRIDGE_HEAD: V3 = [8.4, 66.5, 0]

function skipBridge(out: Cards, rand: Rand) {
  const half = 2.3
  const depth = 3.9
  const opts = { panel: 5.2, chord: 0.62, web: 0.46, thick: 0.2 }
  const side = (z: number) => {
    const a: V3 = [BRIDGE_FOOT[0], BRIDGE_FOOT[1], z]
    const b: V3 = [BRIDGE_HEAD[0], BRIDGE_HEAD[1], z]
    return truss(out, a, b, [0, 1, 0], depth, opts, paperOf(STEEL, rand, 0.4))
  }
  const f = side(-half)
  side(half)
  // cross ties along the bottom and top chords, and the skip track between them
  const L = Math.hypot(BRIDGE_HEAD[0] - BRIDGE_FOOT[0], BRIDGE_HEAD[1] - BRIDGE_FOOT[1])
  const n = Math.round(L / 2.6)
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * L
    for (const t of i % 2 ? [depth - 0.3] : [0.3]) {
      const p: V3 = [f.o[0] + f.u[0] * s + f.v[0] * t, f.o[1] + f.u[1] * s + f.v[1] * t, 0]
      out.strip([p[0], p[1], -half], [p[0], p[1], half], f.u, 0.4, 0.14, STEEL_DARK)
    }
  }
  for (const z of [-0.8, 0.8]) {
    const lift = 0.75
    const a: V3 = [f.o[0] + f.v[0] * lift, f.o[1] + f.v[1] * lift, z]
    const b: V3 = [a[0] + f.u[0] * L, a[1] + f.u[1] * L, z]
    out.strip(a, b, [0, 0, 1], 0.28, 0.2, hex('#3b2a24'))
  }
  // a steep stair up the bridge's south side, on the bottom chord
  {
    const z = half + 0.75
    const lift = 0.2
    const a: V3 = [f.o[0] + f.v[0] * lift, f.o[1] + f.v[1] * lift, z]
    const b: V3 = [a[0] + f.u[0] * (L - 1.5), a[1] + f.u[1] * (L - 1.5), z]
    stair(out, a, b, 0.9, paperOf(STEEL_LIGHT, rand, 0.4), RAIL, 1, 0.42)
  }
  // the skip car, halfway up
  {
    const s = L * 0.56
    const t = 1.05
    const c: V3 = [f.o[0] + f.u[0] * s + f.v[0] * t, f.o[1] + f.u[1] * s + f.v[1] * t, 0]
    const a: V3 = [c[0] - f.u[0] * 1.4, c[1] - f.u[1] * 1.4, 0]
    const b: V3 = [c[0] + f.u[0] * 1.4, c[1] + f.u[1] * 1.4, 0]
    out.strip(a, b, [0, 0, 1], 1.7, 1.3, hex('#7c2f1c'))
  }
  // a support bent under the bridge: two columns and an X-braced card between them
  const bx = 30
  const by = BRIDGE_FOOT[1] + ((BRIDGE_HEAD[1] - BRIDGE_FOOT[1]) * (BRIDGE_FOOT[0] - bx)) / (BRIDGE_FOOT[0] - BRIDGE_HEAD[0]) - 0.2
  for (const z of [-half - 0.4, half + 0.4]) {
    for (const x of [bx - 2.5, bx + 2.5]) hbeam(out, [x, 0, z], [x, by, z], [1, 0, 0], 0.8, STEEL_DARK)
    truss(out, [bx - 2.5, 0.4, z], [bx - 2.5, by - 0.4, z], [1, 0, 0], 5, { panel: 5, chord: 0.45, web: 0.35, thick: 0.12, pattern: 'x' }, paperOf(STEEL, rand, 0.4))
  }
  // the skip pit at the foot: a low card box
  stack(out, { y0: 0, y1: 2.4, pitch: 0.6, thick: 0.4, spacer: 0.3, section: () => ({ poly: chamfered(42, -4, 50, 4, 0.8), color: hex('#5a4a40') }) }, rand)
}

// ── the pipes: uptakes, crossover, downcomer, bleeders ─────────────────────────────────────────────────────────────

const DUST: V3 = [17, 0, -23] // the dust catcher's foot

function pipes(out: Cards, rand: Rand) {
  const col = (lift = 0) => (y: number, j: number) => paperOf(ramp(PIPE, 0.15 + y / 110 + lift), rand, 0.5).multiplyScalar(j % 2 ? 0.9 : 1.08)
  // four uptakes from the top cone, paired into two arches (in the planes z = ±2.7) over the top deck
  for (const z of [-2.7, 2.7]) {
    pipe(out, {
      o: [0, 0, z],
      u: [1, 0, 0],
      path: rounded(subdivide([[-3.3, 45], [-3.3, 78.5], [3.3, 78.5], [3.3, 45]], 3), 3.2, 8),
      r: 1.45,
      slices: 4,
      gap: 0.24,
      color: col(),
    })
    // a bleeder stack rising from each arch's crown: the horns
    for (const x of [-1.4, 1.4]) {
      pipe(out, { o: [x, 0, z], u: [1, 0, 0], path: subdivide([[0, 78], [0, 88]], 3), r: 0.62, slices: 3, gap: 0.08, color: col(0.1) })
      stack(out, { y0: 87.8, y1: 88.8, pitch: 0.34, thick: 0.22, spacer: 0.1, section: (y) => ({ poly: ngon(10, y < 88.3 ? 1.1 : 0.7, x, z), color: ramp(PIPE, 0.8) }) }, rand)
    }
  }
  // the crossover joining the arches' crowns
  pipe(out, { o: [0, 0, 0], u: [0, 0, 1], path: subdivide([[-2.7, 79.4], [2.7, 79.4]], 2), r: 1.5, slices: 4, gap: 0.24, color: col(0.05) })
  // the downcomer: a gooseneck up out of the crossover, then the long drop to the dust catcher
  const dx = DUST[0]
  const dz = DUST[2]
  const run = Math.hypot(dx, dz)
  pipe(out, {
    o: [0, 0, 0],
    u: [dx / run, 0, dz / run],
    path: rounded(subdivide([[0, 79.4], [3.8, 84], [8.5, 82.5], [run, 28.2]], 3), 3.4, 10),
    r: 1.8,
    slices: 5,
    gap: 0.26,
    color: col(),
  })
}

function dustCatcher(out: Cards, rand: Rand) {
  const [cx, , cz] = DUST
  const prof: [number, number][] = [[6, 0.9], [10.5, 4.7], [22.5, 4.7], [25, 3.3], [27, 1.8], [28.6, 1.4]]
  const rAt = (y: number) => {
    for (let i = 1; i < prof.length; i++) if (y <= prof[i]![0]) return prof[i - 1]![1] + ((prof[i]![1] - prof[i - 1]![1]) * (y - prof[i - 1]![0])) / (prof[i]![0] - prof[i - 1]![0])
    return prof[prof.length - 1]![1]
  }
  stack(
    out,
    {
      y0: 6,
      y1: 28.6,
      pitch: 0.72,
      thick: 0.46,
      spacer: 0.6,
      slide: 0.04,
      axis: [cx, cz],
      spacerColor: () => hex('#0d0b0a'),
      section: (y, k) => ({ poly: ngon(24, rAt(y) + (k % 5 === 0 ? 0.25 : 0), cx, cz, rand()), color: paperOf(ramp(RUST, 0.2 + y / 45), rand).multiplyScalar(k % 2 ? 0.92 : 1) }),
    },
    rand,
  )
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) hbeam(out, [cx + x * 3.6, 0, cz + z * 3.6], [cx + x * 3.6, 13, cz + z * 3.6], [1, 0, 0], 0.8, STEEL_DARK)
  platform(out, ngon(8, 6.4, cx, cz, Math.PI / 8), [ngon(24, 4.5, cx, cz)], 22.7, 0.3, paperOf(STEEL, rand, 0.5), RAIL)
}

// ── the A-frame ──────────────────────────────────────────────────────────────────────────────────────────────────────

function aFrame(out: Cards, rand: Rand) {
  const tops: V3[] = [[-9.5, 61.5, -0.6], [-9.5, 61.5, -5]]
  const feet: V3[] = [[-33, 0, 0.5], [-33, 0, -13]]
  const col = (y: number, j: number) => paperOf(ramp(RUST, 0.1 + y / 120), rand, 0.4).multiplyScalar(j % 2 ? 0.9 : 1)
  for (let i = 0; i < 2; i++) beam(out, feet[i]!, tops[i]!, 2.5, 1.9, 3, 0.16, col)
  // ties between the legs
  for (const t of [0.3, 0.55, 0.78]) {
    const a: V3 = [feet[0]![0] + (tops[0]![0] - feet[0]![0]) * t, feet[0]![1] + (tops[0]![1] - feet[0]![1]) * t, feet[0]![2] + (tops[0]![2] - feet[0]![2]) * t]
    const b: V3 = [feet[1]![0] + (tops[1]![0] - feet[1]![0]) * t, feet[1]![1] + (tops[1]![1] - feet[1]![1]) * t, feet[1]![2] + (tops[1]![2] - feet[1]![2]) * t]
    hbeam(out, a, b, [0, 1, 0], 0.9, STEEL_DARK)
  }
  // the head girder: a truss card from the legs' heads into the tower, and its twin behind
  for (const z of [-0.6, -5]) truss(out, [-14, 59.6, z], [-COL + 0.4, 59.6, z], [0, 1, 0], 3.6, { panel: 3.8, chord: 0.6, web: 0.45, thick: 0.22 }, paperOf(STEEL, rand, 0.4))
  // the feet: little stacked plinths
  for (const f of feet) stack(out, { y0: 0, y1: 1.5, pitch: 0.5, thick: 0.34, spacer: 0.3, section: (y) => ({ poly: chamfered(f[0] - 2.2 + y * 0.3, f[2] - 2.2 + y * 0.3, f[0] + 2.2 - y * 0.3, f[2] + 2.2 - y * 0.3, 0.5), color: hex('#8d8378') }) }, rand)
}

// ── the museum pavilion ─────────────────────────────────────────────────────────────────────────────────────────────

const PAV = chamfered(-27, -9.5, 27, 33, 9)
const WALL = 10.6
const ROOF1 = 16.2 // eaves → the clerestory
const CLERE = 19.4
const ROOF2 = 23.2
const SLOPE = Math.tan((32 * Math.PI) / 180)

function pavilionSection(y: number): Poly | null {
  if (y < WALL) return PAV
  if (y < ROOF1) return insetConvex(PAV, (y - WALL) / SLOPE)
  const inset1 = (ROOF1 - WALL) / SLOPE
  if (y < CLERE) return insetConvex(PAV, inset1 + 0.6)
  if (y < ROOF2) return insetConvex(PAV, inset1 + 0.6 + (y - CLERE) / SLOPE)
  return null
}

function pavilion(out: Cards, rand: Rand) {
  stack(
    out,
    {
      y0: 0,
      y1: ROOF2,
      pitch: 0.56,
      thick: 0.3,
      spacer: 0.7,
      slide: 0.04,
      axis: [0, 12],
      spacerColor: () => hex('#0c0d0f'),
      section: (y, k) => {
        const poly = pavilionSection(y)
        if (!poly) return null
        // the louvres: dark at the foot, lighter up the roof, every other sheet a shade apart
        const c = paperOf(y < WALL ? ramp(PAVILION, y / WALL) : ramp(ROOF, (y - WALL) / (ROOF2 - WALL)), rand, 0.5).multiplyScalar(k % 2 ? 0.88 : 1.04)
        return { poly, color: y >= ROOF1 && y < CLERE ? c.multiplyScalar(0.8) : c }
      },
    },
    rand,
  )
  // the silver fins between the louvre panels, round the walls
  const fin = hex('#a7adb4')
  for (let i = 0; i < PAV.length; i++) {
    const p = PAV[i]!
    const q = PAV[(i + 1) % PAV.length]!
    const L = Math.hypot(q[0] - p[0], q[1] - p[1])
    const ux = (q[0] - p[0]) / L
    const uz = (q[1] - p[1]) / L
    // outward: PAV runs clockwise seen from above (x east, z south), so outward is to the edge's left in (x, z)
    const ox = uz
    const oz = -ux
    const n = Math.max(1, Math.round(L / 6.5))
    for (let k = 0; k <= n; k++) {
      const x = p[0] + ux * (L * k) / n + ox * 0.25
      const z = p[1] + uz * (L * k) / n + oz * 0.25
      out.strip([x, 0.2, z], [x, WALL - 0.1, z], [ox, 0, oz], 0.55, 0.16, fin)
    }
  }
  entrance(out, rand)
}

/** the south front: a glazed vestibule, the horno³ sign and the coloured banners */
function entrance(out: Cards, rand: Rand) {
  const zf = 33
  const frameC = hex('#18191c')
  const glass = hex('#9cc4d1')
  // the vestibule: glass cards behind dark cut frames, under a card canopy
  const pane = (a: V3, b: V3) => {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2])
    const n = Math.max(1, Math.round(L / 1.8))
    const holes: Poly[] = []
    for (let i = 0; i < n; i++) holes.push([[(i * L) / n + 0.12, 0.25], [((i + 1) * L) / n - 0.12, 0.25], [((i + 1) * L) / n - 0.12, 3.6], [(i * L) / n + 0.12, 3.6]])
    const fr = { o: a, u: [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L] as V3, v: [0, 1, 0] as V3, n: [0, 0, 0] as V3 }
    fr.n = [-fr.u[2], 0, fr.u[0]] // outward, so the dark frame sits over the glass
    out.card([[0, 0], [L, 0], [L, 3.9], [0, 3.9]], holes, fr, 0.02, 0.14, frameC)
    out.card([[0, 0], [L, 0], [L, 3.9], [0, 3.9]], [], fr, -0.12, 0.0, glass)
  }
  pane([-8, 0, zf + 3.6], [8, 0, zf + 3.6])
  pane([8, 0, zf + 3.6], [8, 0, zf])
  pane([-8, 0, zf], [-8, 0, zf + 3.6])
  out.card(chamfered(-9, zf - 0.2, 9, zf + 4.6, 0), [], flatAt(3.9), 0, 0.35, hex('#2d3035'))
  // the sign: a black panel with an orange bar, the orange stack-of-bars logo and cream card letters
  const sy = 5.0
  const sz = zf + 0.55
  const back: V3 = [0, 0, 1]
  const fr = (x: number, y: number) => ({ o: [x, y, sz] as V3, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3, n: back })
  out.card([[0, 0], [13, 0], [13, 3.4], [0, 3.4]], [], fr(-6.5, sy), 0, 0.2, hex('#141416'))
  out.card([[0, 0], [13, 0], [13, 0.5], [0, 0.5]], [], fr(-6.5, sy - 0.5), 0, 0.22, hex('#ef8a2e'))
  const logo = hex('#f0892f')
  for (let i = 0; i < 5; i++) out.card([[0, 0], [0.26, 0], [0.26, 0.6 + i * 0.28], [0, 0.6 + i * 0.28]], [], fr(-5.9 + i * 0.36, sy + 0.55), 0.2, 0.32, logo)
  const ink = hex('#efe6d6')
  const bar = (x: number, y: number, w: number, h: number) => out.card([[0, 0], [w, 0], [w, h], [0, h]], [], fr(x, y), 0.2, 0.3, ink)
  const ring = (x: number, y: number, w: number, h: number, s: number) => out.card([[0, 0], [w, 0], [w, h], [0, h]], [[[s, s], [w - s, s], [w - s, h - s], [s, h - s]]], fr(x, y), 0.2, 0.3, ink)
  const st = 0.28
  const base = sy + 0.6
  let x = -3.3
  // h
  bar(x, base, st, 2.0), bar(x + 0.85, base, st, 1.05), bar(x, base + 0.85, 1.13, st), (x += 1.5)
  // o
  ring(x, base, 1.1, 1.13, st), (x += 1.45)
  // r
  bar(x, base, st, 1.13), bar(x, base + 0.85, 0.8, st), (x += 1.15)
  // n
  bar(x, base, st, 1.13), bar(x + 0.85, base, st, 1.13), bar(x, base + 0.85, 1.13, st), (x += 1.5)
  // o
  ring(x, base, 1.1, 1.13, st), (x += 1.4)
  // ³, small and raised
  const s3 = 0.16
  bar(x, base + 1.5, 0.6, s3), bar(x, base + 1.83, 0.6, s3), bar(x, base + 2.16, 0.6, s3), bar(x + 0.6 - s3, base + 1.5, s3, 0.82)
  // the banners on the facade, east of the entrance: coloured card hung from a bar
  const colours = ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0']
  colours.forEach((h, i) => {
    const bx = 10.5 + i * 2.6
    const c = paperOf(hex(h), rand, 0.4)
    out.card([[0, 0], [0.85, 0.45], [1.7, 0], [1.7, 5.2], [0, 5.2]], [], fr(bx, 3.6), 0.1, 0.22, c)
    out.card([[-0.15, 0], [1.85, 0], [1.85, 0.18], [-0.15, 0.18]], [], fr(bx, 8.8), 0.1, 0.3, hex('#1b1c1f'))
  })
  // and three to the west
  ;['#3b7fd0', '#e2457e', '#f2c230'].forEach((h, i) => {
    const bx = -12.2 - i * 2.6
    out.card([[0, 0], [0.85, 0.45], [1.7, 0], [1.7, 5.2], [0, 5.2]], [], fr(bx, 3.6), 0.1, 0.22, paperOf(hex(h), rand, 0.4))
    out.card([[-0.15, 0], [1.85, 0], [1.85, 0.18], [-0.15, 0.18]], [], fr(bx, 8.8), 0.1, 0.3, hex('#1b1c1f'))
  })
}

// ── assembly ────────────────────────────────────────────────────────────────────────────────────────────────────────

function build(): BuildingBuilt {
  const rand = seeded(303)
  const parts = {
    furnace: new Cards(),
    steel: new Cards(),
    pipes: new Cards(),
    pavilion: new Cards(),
  }
  furnace(parts.furnace, rand)
  frame(parts.steel, rand)
  skipBridge(parts.steel, rand)
  aFrame(parts.steel, rand)
  pipes(parts.pipes, rand)
  dustCatcher(parts.pipes, rand)
  pavilion(parts.pavilion, rand)
  const material = cardMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const c of Object.values(parts)) {
    meshes.push({ geometry: c.geometry(), material })
    triangles += c.triangles
  }
  return { meshes, triangles }
}

export default {
  name: 'Capas de cartón',
  blurb: 'layered cut paper: every volume a stack of card sheets with their edges showing, the steel knifed out of thin card',
  build,
} satisfies BuildingVariant
