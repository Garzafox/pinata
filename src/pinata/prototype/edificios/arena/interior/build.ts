// PROTOTYPE — Arena Monterrey's interior, built (./index.ts): the blueprint's parts (./blueprint.ts) drawn in Horno 3 L's
// tile-mosaic paper (../../kit/sheet, mosaic), and over them what makes it the arena: the stepped seat rows of both
// tiers in the zones' colours (one mosaic tile a seat, the aisles stepped in pale concrete), the suites' lit rooms
// behind their glass, the Balcón's LED ribbon, the court and the card-battle board as crisp prints, the stage's LED
// wall, the concourse's stands under striped awnings, papel picado, the vault's soffit and its arch trusses, the
// centre-hung video cube, the spinning Lotería card over the duel table and the star piñata mascot, and a crowd of
// paper cut-out people (../../interior/people.ts), seated in the lower bowl, on the floor chairs, in the suites, and
// queueing in the concourse.
//
// Meshes (one a material, the budget's 30 draw calls): the paper, the event floor's inlay, the glass, the people, the
// prints, the screens; ceilings hidden from above (the soffit, the glass over the doors, the video cube and the
// banners); and the turning ones (the Lotería card, the piñata).
import * as THREE from 'three'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Box, Part, Stair, V2, V3 } from '../../kit/parts'
import { Sheet, add, cross, lerp, norm, sub } from '../../kit/sheet'
import { FACING, HALL_U, N, P } from '../info'
import {
  A, BACK, B, BALCON, BALCON_Y, CANCHA, DOORWAYS, DOOR_H, CF, CHAIRS, CORNERS, COURT, C_ARCH, DAIS, DUELA, HOOPS, LOWER, PARAPET, PARTS, PISO, RING, R_IN,
  RC, STAGE, STANDS, STRAIGHTS, type SegKey, type Stand, TABLE, TUNNEL, U0, UIE, UIW, UPPER, V0, VOM, VWALL, checkBlueprint,
  facetAngles, inward, piecesOfStraight, ringUV, roofY, roundRect, tierY,
} from './blueprint'
import { PAINT, awning, flat } from './paint'
import { Atlas, Quads, drawBanner, drawBoard, drawBoardGame, drawCourt, drawLoteria, drawRibbon, drawScreen, drawStageWall, printMaterial, screenMaterial } from './prints'

/** the tiles squared to the arena's frame */
const YAW = HALL_U
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const W = (q: V2, y: number): V3 => N(q[0], y, q[1])
const dirW = (d: V2): V3 => {
  const [x, z] = P(d[0], d[1])
  return [x, 0, z]
}
const lerp2 = (a: V2, b: V2, f: number): V2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]

/** seeded randomness, so the crowd is the same every build */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// ── the ring's runs ───────────────────────────────────────────────────────────────────────────────────────────────

/** a run of the ring: a straight piece between cuts (s0…s1) or a corner facet (angles s0…s1) */
interface Run { seg: SegKey; s0: number; s1: number; corner: boolean }
function runsOf(tier: 'lower' | 'upper' | 'parapet'): Run[] {
  const out: Run[] = []
  for (const seg of STRAIGHTS) for (const [s0, s1] of piecesOfStraight(seg, tier)) out.push({ seg, s0, s1, corner: false })
  for (const seg of CORNERS)
    for (let j = 0; j < CF; j++) {
      const [s0, s1] = facetAngles(j)
      out.push({ seg, s0, s1, corner: true })
    }
  return out
}
/** a point across a run (f 0…1, along its chord) at offset t */
const pt = (r: Run, f: number, t: number): V2 => lerp2(ringUV(r.seg, r.s0, t), ringUV(r.seg, r.s1, t), f)
const inPlan = (r: Run) => inward(r.seg, (r.s0 + r.s1) / 2)
const inOf = (r: Run) => dirW(inPlan(r))
const runLen = (r: Run, t: number) => {
  const [a, b] = [pt(r, 0, t), pt(r, 1, t)]
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}
/** a straight run's end at a cut (not at a corner) */
const cutEnd = (r: Run, end: 0 | 1) => {
  if (r.corner) return false
  const L = r.seg === 'n' || r.seg === 's' ? A - RC : B - RC
  return end === 0 ? r.s0 > -L + 1e-6 : r.s1 < L - 1e-6
}

// ── face helpers ──────────────────────────────────────────────────────────────────────────────────────────────────

/** an upright face over the plan line a → b, from y0 to y1, facing `out` */
const vface = (s: Sheet, a: V2, b: V2, y0: number, y1: number, out: V3) => s.face([W(a, y0), W(b, y0), W(b, y1), W(a, y1)], out)
/** a level face on four plan points at y */
const hface = (s: Sheet, q: V2[], y: number, out: V3 = UP) => s.face(q.map((p) => W(p, y)), out)
/** a part's massing pieces in one paper */
const pieces = (s: Sheet, p: Part, paint: Paint) => piecesOf(p).forEach((pc) => s.use(paint, YAW).geometry(pc.geometry))

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

interface Ctx {
  paper: Sheet
  inlay: Sheet
  glass: Sheet
  soffit: Sheet
  glassHigh: Sheet
  cube: Sheet
  cardFrame: Sheet
  pinata: Sheet
  atlas: Atlas
  prints: Quads
  screens: Quads
  ceilPrints: Quads
  cardPrints: Quads
  people: Person[]
  /** the lower bowl's seats the crowd is sampled from (front rows weigh more) */
  seats: { p: Person; w: number }[]
  rand: () => number
}

/** how many sit in the lower bowl (the brief: a few hundred at most) */
const BOWL_CROWD = 340

/** a print laid on a quad (bl, br, tr, tl) */
const lay = (q: Quads, rect: ReturnType<Atlas['add']>, c: [V3, V3, V3, V3], u0 = 0, u1 = 1) => q.quad(rect, c, u0, u1)
/** an upright print over the plan line a → b, from y0 to y1, facing the plan direction `out`, `proud` off it; it reads
 *  left to right for whoever faces it (its ends swapped if need be) */
function upright(q: Quads, rect: ReturnType<Atlas['add']>, a: V2, b: V2, y0: number, y1: number, out: V2, proud = 0.04, u0 = 0, u1 = 1) {
  // (the viewer faces −out; their right hand is (−out.v, out.u))
  if ((b[0] - a[0]) * -out[1] + (b[1] - a[1]) * out[0] < 0) [a, b] = [b, a]
  const o3 = dirW(out)
  const o = (p: V2, y: number) => add(W(p, y), o3, proud)
  lay(q, rect, [o(a, y0), o(b, y0), o(b, y1), o(a, y1)], u0, u1)
}
/** a ribbon print tiled along a plan line (each tile `every` metres), reading left to right from the side it faces */
function ribbonAlong(q: Quads, rect: ReturnType<Atlas['add']>, a: V2, b: V2, y0: number, y1: number, out: V2, every: number, proud = 0.04) {
  if ((b[0] - a[0]) * -out[1] + (b[1] - a[1]) * out[0] < 0) [a, b] = [b, a]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.ceil(L / every - 1e-6))
  for (let k = 0; k < n; k++) {
    const f0 = (k * every) / L
    const f1 = Math.min(1, ((k + 1) * every) / L)
    upright(q, rect, lerp2(a, b, f0), lerp2(a, b, f1), y0, y1, out, proud, 0, (f1 - f0) * (L / every))
  }
}

// ── the bowl ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** the aisles across a run (f intervals), each 1.1 m wide */
function aisles(r: Run, t: number): [number, number][] {
  const L = runLen(r, t)
  const h = 0.55 / L
  const at: number[] = []
  if (r.corner) at.push(0.5)
  else {
    const marks = r.seg === 'n' || r.seg === 's' ? [-14.5, -4, 4, 14.5] : [-5.5, 5.5]
    for (const m of marks) if (m > r.s0 + 1 && m < r.s1 - 1) at.push((m - r.s0) / (r.s1 - r.s0))
  }
  return at.map((f) => [f - h, f + h])
}
/** the Balcón's notches across a run (f intervals): where its aisle flights come up */
function notchesOf(r: Run): [number, number][] {
  if (r.corner || (r.seg !== 'n' && r.seg !== 's')) return []
  return BALCON.at.filter((c) => c > r.s0 && c < r.s1).map((c) => [(c - BALCON.half - r.s0) / (r.s1 - r.s0), (c + BALCON.half - r.s0) / (r.s1 - r.s0)])
}
/** the intervals of a run: seats and aisles, in order, less the intervals `skip` */
function sections(r: Run, t: number, skip: [number, number][] = []): { f0: number; f1: number; aisle: boolean }[] {
  const out: { f0: number; f1: number; aisle: boolean }[] = []
  let f = 0
  for (const [a, b] of aisles(r, t)) {
    if (a > f) out.push({ f0: f, f1: a, aisle: false })
    out.push({ f0: a, f1: b, aisle: true })
    f = b
  }
  if (f < 1) out.push({ f0: f, f1: 1, aisle: false })
  return out.flatMap((sec) => {
    let parts = [sec]
    for (const [a, b] of skip)
      parts = parts.flatMap((p) => (b <= p.f0 || a >= p.f1 ? [p] : [{ ...p, f1: a }, { ...p, f0: b }].filter((q) => q.f1 - q.f0 > 1e-4)))
    return parts
  })
}

/** the seat colours by zone (the seating chart): Preferente blue on the lower long sides, Luneta red round the ends and
 *  corners, the Balcón green */
const seatPaint = (tier: 'lower' | 'upper', r: Run) => (tier === 'upper' ? PAINT.seatGreen : r.seg === 'n' || r.seg === 's' ? PAINT.seatBlue : PAINT.seatRed)

function tierRows(c: Ctx, name: 'lower' | 'upper') {
  const tier = name === 'lower' ? LOWER : UPPER
  const s = c.paper
  for (const r of runsOf(name)) {
    const inn = inOf(r)
    const notches = name === 'upper' ? notchesOf(r) : []
    for (let k = 0; k < tier.rows; k++) {
      const t0 = tier.t0 + k * tier.tread
      const t1 = t0 + tier.tread
      const y = tier.y0 + k * tier.riser
      const last = k === tier.rows - 1
      const yNext = last ? (name === 'lower' ? RING.y : null) : y + tier.riser
      for (const sec of sections(r, (t0 + t1) / 2, t1 <= BALCON.land[1] + 1e-6 ? notches : [])) {
        const q = (f: number, t: number) => pt(r, f, t)
        if (sec.aisle) {
          // two steps a row: the tread's halves, a half riser between
          const tm = (t0 + t1) / 2
          const ym = y + tier.riser / 2
          s.use(PAINT.aisle, YAW)
          hface(s, [q(sec.f0, t0), q(sec.f1, t0), q(sec.f1, tm), q(sec.f0, tm)], y)
          vface(s, q(sec.f0, tm), q(sec.f1, tm), y, ym, inn)
          hface(s, [q(sec.f0, tm), q(sec.f1, tm), q(sec.f1, t1), q(sec.f0, t1)], ym)
          if (yNext !== null) vface(s, q(sec.f0, t1), q(sec.f1, t1), ym, yNext, inn)
          continue
        }
        s.use(PAINT.tread, YAW)
        hface(s, [q(sec.f0, t0), q(sec.f1, t0), q(sec.f1, t1), q(sec.f0, t1)], y)
        if (yNext !== null) {
          s.use(PAINT.riser, YAW)
          vface(s, q(sec.f0, t1), q(sec.f1, t1), y, yNext, inn)
        }
        // the seats: a front, a cushion, a back's face and its rear
        const sp = seatPaint(name, r)
        const [ta, tb, tc] = [t0 + tier.tread * 0.26, t0 + tier.tread * 0.74, t0 + tier.tread * 0.86]
        s.use(sp, YAW)
        vface(s, q(sec.f0, ta), q(sec.f1, ta), y, y + 0.42, inn)
        hface(s, [q(sec.f0, ta), q(sec.f1, ta), q(sec.f1, tb), q(sec.f0, tb)], y + 0.42)
        vface(s, q(sec.f0, tb), q(sec.f1, tb), y + 0.42, y + 0.86, inn)
        vface(s, q(sec.f0, tc), q(sec.f1, tc), y, y + 0.86, neg(inn))
        hface(s, [q(sec.f0, tb), q(sec.f1, tb), q(sec.f1, tc), q(sec.f0, tc)], y + 0.86)
        // the crowd's candidate seats: the lower bowl's front rows (sampled after, ./buildInterior's BOWL_CROWD)
        if (name === 'lower' && k < 8) {
          const L = runLen(r, ta) * (sec.f1 - sec.f0)
          const n = Math.floor(L / 0.5)
          for (let i = 0; i < n; i++) {
            const f = sec.f0 + ((i + 0.5) / n) * (sec.f1 - sec.f0)
            const [u, v] = q(f, (ta + tb) / 2 - 0.05)
            const d = inward(r.seg, r.corner ? r.s0 + (r.s1 - r.s0) * f : 0)
            c.seats.push({ p: { at: N(u, y + 0.42, v), yaw: FACING(d[0], d[1]), seed: c.seats.length * 7 + 3, pose: 'sit', wave: c.rand() < 0.12 }, w: 1 - k * 0.1 })
          }
        }
      }
    }
  }
}

/** the lower bowl's dasher round the floor, with its LED ribbon */
function dasher(c: Ctx, ribbon: ReturnType<Atlas['add']>) {
  for (const r of runsOf('lower')) {
    const inn = inOf(r)
    const [a, b] = [pt(r, 0, LOWER.t0), pt(r, 1, LOWER.t0)]
    c.paper.use(PAINT.dasher, YAW)
    vface(c.paper, a, b, CANCHA, LOWER.y0, inn)
    ribbonAlong(c.screens, ribbon, a, b, CANCHA + 0.08, LOWER.y0 - 0.06, inPlan(r), 12)
  }
}

/** the ring aisle's floor, its sides at the tunnel, the span over the tunnel */
function ring(c: Ctx) {
  const s = c.paper
  for (const r of runsOf('lower')) {
    s.use(PAINT.ring, YAW)
    hface(s, [pt(r, 0, RING.t0), pt(r, 1, RING.t0), pt(r, 1, RING.t1), pt(r, 0, RING.t1)], RING.y)
    for (const end of [0, 1] as const) {
      if (!cutEnd(r, end)) continue
      const along = sub(W(pt(r, 1, RING.t0), 0), W(pt(r, 0, RING.t0), 0))
      s.use(PAINT.cheek, YAW)
      vface(s, pt(r, end, RING.t0), pt(r, end, RING.t1), 0, RING.y, end ? along : neg(along))
    }
  }
  const span = PARTS.find((p) => p.id === 'ring-w-span')!
  piecesOf(span).forEach((pc, i) => s.use(i ? PAINT.steel : PAINT.ring, YAW).geometry(pc.geometry))
}

/** the suites behind their glass under the Balcón, and the Balcón's parapet with its LED ribbon */
function suites(c: Ctx, ribbon: ReturnType<Atlas['add']>) {
  const t = UPPER.t0
  const deep = t + 1.4
  const top = UPPER.y0 - 0.05
  for (const r of runsOf('parapet')) {
    const inn = inOf(r)
    const L = runLen(r, t)
    const n = Math.max(1, Math.round(L / 4))
    for (let i = 0; i < n; i++) {
      const [f0, f1] = [i / n, (i + 1) / n]
      const q = (f: number, tt: number) => pt(r, f, tt)
      c.glass.use(PAINT.suiteGlass, YAW)
      vface(c.glass, q(f0, t + 0.02), q(f1, t + 0.02), RING.y + 0.02, top, inn)
      c.paper.use(PAINT.suiteBack, YAW)
      vface(c.paper, q(f0, deep), q(f1, deep), RING.y, top, inn)
      c.paper.use(PAINT.suiteCeil, YAW)
      hface(c.paper, [q(f0, t), q(f1, t), q(f1, deep), q(f0, deep)], top, DOWN)
      c.paper.use(PAINT.suiteFloor, YAW)
      hface(c.paper, [q(f0, t), q(f1, t), q(f1, deep), q(f0, deep)], RING.y + 0.02)
      const along = sub(W(q(f1, t), 0), W(q(f0, t), 0))
      c.paper.use(PAINT.suiteBack, YAW)
      vface(c.paper, q(f0, t), q(f0, deep), RING.y, top, along)
      vface(c.paper, q(f1, t), q(f1, deep), RING.y, top, neg(along))
      c.paper.use(PAINT.mullion, YAW)
      for (const f of i === n - 1 ? [f0, f1] : [f0]) c.paper.bar(W(q(f, t + 0.06), RING.y), W(q(f, t + 0.06), top), 0.14, 0.14)
      // its guests, standing at the glass
      const guests = c.rand() < 0.3 ? 0 : 1 + Math.floor(c.rand() * 1.5)
      for (let g = 0; g < guests; g++) {
        const [u, v] = q(f0 + (f1 - f0) * (0.25 + 0.5 * c.rand()), t + 0.5 + c.rand() * 0.5)
        const d = inward(r.seg, r.corner ? (r.s0 + r.s1) / 2 : 0)
        c.people.push({ at: N(u, RING.y + 0.02, v), yaw: FACING(d[0], d[1]), seed: 900 + c.people.length, wave: c.rand() < 0.2 })
      }
    }
    // the parapet: its front with the ribbon, its top, its back on the first row
    const [a, b] = [pt(r, 0, PARAPET.t0), pt(r, 1, PARAPET.t0)]
    const [a2, b2] = [pt(r, 0, PARAPET.t1), pt(r, 1, PARAPET.t1)]
    c.paper.use(PAINT.parapet, YAW)
    vface(c.paper, a, b, UPPER.y0 - 0.05, PARAPET.y1, inn)
    hface(c.paper, [a, b, b2, a2], PARAPET.y1)
    hface(c.paper, [a, b, pt(r, 1, t), pt(r, 0, t)], UPPER.y0 - 0.05, DOWN)
    vface(c.paper, a2, b2, UPPER.y0, PARAPET.y1, neg(inn))
    for (const end of [0, 1] as const) {
      if (!cutEnd(r, end)) continue
      const along = sub(W(pt(r, 1, t), 0), W(pt(r, 0, t), 0))
      vface(c.paper, pt(r, end, PARAPET.t0), pt(r, end, PARAPET.t1), UPPER.y0 - 0.05, PARAPET.y1, end ? along : neg(along))
    }
    ribbonAlong(c.screens, ribbon, a, b, UPPER.y0 + 0.15, PARAPET.y1 - 0.12, inPlan(r), 16)
  }
}

/** the back round the Balcón's top row: its inner face, its top, the concourse's wall outside it with its blue band */
function backWall(c: Ctx) {
  const lastY = UPPER.y0 + (UPPER.rows - 1) * UPPER.riser
  for (const r of runsOf('upper')) {
    const inn = inOf(r)
    const [a, b] = [pt(r, 0, BACK.t0), pt(r, 1, BACK.t0)]
    const [a2, b2] = [pt(r, 0, BACK.t1), pt(r, 1, BACK.t1)]
    c.paper.use(PAINT.parapet, YAW)
    vface(c.paper, a, b, lastY, BACK.top, inn)
    hface(c.paper, [a, b, b2, a2], BACK.top)
    c.paper.use(PAINT.wallCream, YAW)
    vface(c.paper, a2, b2, 0, BACK.top, neg(inn))
    c.paper.use(PAINT.wallBand, YAW)
    const [a3, b3] = [pt(r, 0, BACK.t1 + 0.06), pt(r, 1, BACK.t1 + 0.06)]
    vface(c.paper, a3, b3, 3.0, 3.6, neg(inn))
    for (const end of [0, 1] as const) {
      if (!cutEnd(r, end)) continue
      const along = sub(W(pt(r, 1, BACK.t0), 0), W(pt(r, 0, BACK.t0), 0))
      c.paper.use(PAINT.wallCream, YAW)
      vface(c.paper, pt(r, end, BACK.t0), pt(r, end, BACK.t1), 0, BACK.top, end ? along : neg(along))
    }
  }
}

/** a flight drawn as solid steps (treads and risers) between its cut's walls */
function steps(s: Sheet, p: Stair, paint: Paint) {
  const lo = p.from
  const hi = p.to
  const run: V3 = [hi[0] - lo[0], 0, hi[2] - lo[2]]
  const side = norm(cross(run, UP))
  const half = p.width / 2
  const n = Math.max(2, Math.round((hi[1] - lo[1]) / 0.2))
  s.use(paint, YAW)
  const at = (k: number) => lerp(lo, hi, k / n)
  for (let k = 0; k < n; k++) {
    const a = at(k)
    const yTop = lo[1] + ((hi[1] - lo[1]) * (k + 1)) / n
    const b = at(k + 1)
    const q0: V3 = [a[0], yTop, a[2]]
    const q1: V3 = [b[0], yTop, b[2]]
    // the riser at a, the tread from a to b
    s.face([add(a, side, -half), add(a, side, half), add(q0, side, half), add(q0, side, -half)], neg(run))
    s.face([add(q0, side, -half), add(q0, side, half), add(q1, side, half), add(q1, side, -half)], UP)
  }
}

/** the Balcón's aisle flights (their steps and handrails), their landings, and the notches' sides (row by row, from
 *  the flight up to each row's tread) */
function balconFlights(c: Ctx) {
  const s = c.paper
  for (const p of PARTS) {
    if (p.kind === 'stair' && p.id.startsWith('balcon')) {
      steps(s, p, PAINT.aisle)
      piecesOf(p).slice(1).forEach((pc) => s.use(PAINT.steel, YAW).geometry(pc.geometry))
    }
    if (p.kind === 'deck' && p.id.startsWith('balcon-rellano')) {
      s.use(PAINT.aisle, YAW)
      s.face(p.outline.map(([x, z]): V3 => [x, p.y, z]), UP)
    }
  }
  const k = (BALCON_Y - RING.y) / (BALCON.head - BALCON.foot)
  const floorAt = (t: number) => (t >= BALCON.head ? BALCON_Y : RING.y + (t - BALCON.foot) * k)
  s.use(PAINT.cheek, YAW)
  for (const seg of ['n', 's'] as const)
    for (const cc of BALCON.at)
      for (const side of [-1, 1]) {
        const ss = cc + side * BALCON.half
        const out = sub(W(ringUV(seg, cc, 20), 0), W(ringUV(seg, ss, 20), 0))
        for (let r = 0; r * UPPER.tread + UPPER.t0 < BALCON.land[1] - 1e-6; r++) {
          const ta = UPPER.t0 + r * UPPER.tread
          const tb = ta + UPPER.tread
          const yt = UPPER.y0 + r * UPPER.riser
          const [fa, fb] = [floorAt(ta), floorAt(tb)]
          if (yt <= Math.max(fa, fb) + 0.02) continue
          s.face([W(ringUV(seg, ss, ta), fa), W(ringUV(seg, ss, tb), fb), W(ringUV(seg, ss, tb), yt), W(ringUV(seg, ss, ta), yt)], out)
        }
      }
}

// ── the floor ─────────────────────────────────────────────────────────────────────────────────────────────────────

function floors(c: Ctx, court: ReturnType<Atlas['add']>) {
  c.paper.use(PAINT.piso, YAW)
  hface(c.paper, [[UIW, V0 - VWALL], [UIE, V0 - VWALL], [UIE, V0 + VWALL], [UIW, V0 + VWALL]], PISO)
  c.inlay.use(PAINT.cancha, YAW)
  hface(c.inlay, roundRect(LOWER.t0, 6), CANCHA)
  lay(c.prints, court, [W([COURT.u0, COURT.v0], DUELA), W([COURT.u1, COURT.v0], DUELA), W([COURT.u1, COURT.v1], DUELA), W([COURT.u0, COURT.v1], DUELA)])
}

/** the hoops: base, arm, backboard, rim */
function hoops(c: Ctx) {
  const s = c.paper
  for (const [k, ub] of HOOPS.entries()) {
    const d = k ? -1 : 1
    const base = PARTS.find((p) => p.id === `aro-${k ? 'e' : 'w'}`)!
    pieces(s, base, PAINT.steel)
    const board = ub + d * 3.4
    s.use(PAINT.steel, YAW)
    s.bar(N(ub, 1.1, V0), N(ub, 3.6, V0), 0.22, 0.22)
    s.bar(N(ub, 3.5, V0), N(board - d * 0.05, 3.5, V0), 0.18, 0.18)
    s.use(PAINT.white, YAW)
    s.bar(N(board, 3.45, V0 - 0.9), N(board, 3.45, V0 + 0.9), 1.05, 0.05, UP)
    s.use(PAINT.orange, YAW)
    const rc = board + d * 0.38
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2
      const a1 = ((i + 1) / 8) * Math.PI * 2
      s.bar(N(rc + 0.23 * Math.cos(a0), 3.05, V0 + 0.23 * Math.sin(a0)), N(rc + 0.23 * Math.cos(a1), 3.05, V0 + 0.23 * Math.sin(a1)), 0.03, 0.03)
    }
  }
}

function cardTable(c: Ctx, board: ReturnType<Atlas['add']>, front: ReturnType<Atlas['add']>, back: ReturnType<Atlas['add']>) {
  const s = c.paper
  const dais = PARTS.find((p) => p.id === 'dais') as Box
  const mesa = PARTS.find((p) => p.id === 'mesa') as Box
  pieces(s, dais, PAINT.dais)
  pieces(s, PARTS.find((p) => p.id === 'dais-escalon')!, PAINT.dais)
  // the dais's top: a dark stage carpet 6 cm proud, inset
  c.inlay.use(PAINT.daisTop, YAW)
  hface(c.inlay, [[DAIS.u0 + 0.3, DAIS.v0 + 0.3], [DAIS.u1 - 0.3, DAIS.v0 + 0.3], [DAIS.u1 - 0.3, DAIS.v1 - 0.3], [DAIS.u0 + 0.3, DAIS.v1 - 0.3]], DUELA + DAIS.h + 0.06)
  pieces(s, mesa, PAINT.table)
  const ty = DUELA + DAIS.h + TABLE.h + 0.04
  lay(c.prints, board, [W([TABLE.u0 + 0.1, TABLE.v0 + 0.1], ty), W([TABLE.u1 - 0.1, TABLE.v0 + 0.1], ty), W([TABLE.u1 - 0.1, TABLE.v1 - 0.1], ty), W([TABLE.u0 + 0.1, TABLE.v1 - 0.1], ty)])
  // the players, the dealer, the crowd round the dais
  const dy = DUELA + DAIS.h
  c.people.push({ at: N(U0 - 0.8, dy, V0 - 2.0), yaw: FACING(0, 1), seed: 11 })
  c.people.push({ at: N(U0 + 0.8, dy, V0 + 2.0), yaw: FACING(0, -1), seed: 12, wave: true })
  c.people.push({ at: N(TABLE.u1 + 0.7, dy, V0), yaw: FACING(-1, 0), seed: 13 })
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const [u, v] = [U0 + Math.cos(a) * 7.6, V0 + Math.sin(a) * 5.6]
    if (Math.abs(v - V0) < 1.2 && u < U0) continue
    c.people.push({ at: N(u, DUELA, v), yaw: FACING(U0 - u, V0 - v), seed: 40 + i, pose: i % 5 === 0 ? 'kid' : 'stand', wave: i % 3 === 0 })
  }
  // the spinning Lotería card over the table: a spindle from the table, the card in a gold frame
  const cy0 = 3.4
  const cw = 3
  const ch = 4.6
  c.cardFrame.use(PAINT.steel, YAW)
  c.cardFrame.bar(N(U0, ty - 0.04, V0), N(U0, cy0, V0), 0.12, 0.12)
  c.cardFrame.use(flat('#d9b44a'), YAW)
  const L = (du: number, y: number): V3 => N(U0 + du, y, V0)
  c.cardFrame.bar(L(-cw / 2 - 0.08, cy0), L(cw / 2 + 0.08, cy0), 0.16, 0.16, dirW([0, 1]))
  c.cardFrame.bar(L(-cw / 2 - 0.08, cy0 + ch), L(cw / 2 + 0.08, cy0 + ch), 0.16, 0.16, dirW([0, 1]))
  c.cardFrame.bar(L(-cw / 2, cy0), L(-cw / 2, cy0 + ch), 0.16, 0.16, dirW([0, 1]))
  c.cardFrame.bar(L(cw / 2, cy0), L(cw / 2, cy0 + ch), 0.16, 0.16, dirW([0, 1]))
  const o = dirW([0, 1])
  const F = (du: number, y: number, k: number): V3 => add(L(du, y), o, k)
  // (each face reads left to right from its own side: the north face's left end is its east end)
  lay(c.cardPrints, front, [F(cw / 2, cy0, 0.03), F(-cw / 2, cy0, 0.03), F(-cw / 2, cy0 + ch, 0.03), F(cw / 2, cy0 + ch, 0.03)])
  lay(c.cardPrints, back, [F(-cw / 2, cy0, -0.03), F(cw / 2, cy0, -0.03), F(cw / 2, cy0 + ch, -0.03), F(-cw / 2, cy0 + ch, -0.03)])
}

function scorers(c: Ctx, front: ReturnType<Atlas['add']>) {
  pieces(c.paper, PARTS.find((p) => p.id === 'anotadores')!, PAINT.black)
  upright(c.prints, front, [U0 - 2.9, V0 - 9.6], [U0 + 2.9, V0 - 9.6], CANCHA + 0.12, CANCHA + 0.72, [0, 1], 0.04)
  c.people.push({ at: N(U0 - 1.5, CANCHA, V0 - 11.1), yaw: FACING(0, 1), seed: 70 })
  c.people.push({ at: N(U0 + 1.5, CANCHA, V0 - 11.1), yaw: FACING(0, 1), seed: 71 })
}

function stage(c: Ctx, wall: ReturnType<Atlas['add']>) {
  const s = c.paper
  for (const p of PARTS) {
    if (p.group !== 'I3') continue
    if (p.id === 'escenario' || p.id.startsWith('bocinas') || p.id === 'pantalla-escenario') pieces(s, p, PAINT.black)
    else if (p.kind === 'truss') pieces(s, p, PAINT.steel)
    else if (p.kind === 'stair') {
      steps(s, p, PAINT.black)
      piecesOf(p).slice(1).forEach((pc) => s.use(PAINT.steel, YAW).geometry(pc.geometry))
    }
  }
  const u = STAGE.u1 - 0.9 - 0.04
  upright(c.screens, wall, [u, V0 - 7.8], [u, V0 + 7.8], STAGE.y + 0.3, STAGE.y + 6.8, [-1, 0], 0)
  // the band
  for (const [k, v] of [-5, -1.5, 2, 5.5].entries()) c.people.push({ at: N(STAGE.u0 + 3 + (k % 2) * 1.5, STAGE.y, V0 + v), yaw: FACING(-1, 0), seed: 80 + k, wave: k === 1 })
}

function chairs(c: Ctx) {
  const s = c.paper
  const back = dirW([-1, 0])
  for (let r = 0; r < CHAIRS.rows; r++) {
    const u = CHAIRS.u0 + r * CHAIRS.pitch
    for (const sv of [-1, 1]) {
      const [va, vb] = sv < 0 ? [V0 - CHAIRS.half, V0 - CHAIRS.aisle] : [V0 + CHAIRS.aisle, V0 + CHAIRS.half]
      const y = CANCHA
      // (they face the court, east: the seat's front at the row's east edge, the back at its west)
      const [uf, ub, ur] = [u + CHAIRS.depth, u + 0.1, u]
      s.use(PAINT.seatYellow, YAW)
      vface(s, [uf, va], [uf, vb], y, y + CHAIRS.h, neg(back))
      hface(s, [[uf, va], [uf, vb], [ub, vb], [ub, va]], y + CHAIRS.h)
      vface(s, [ub, va], [ub, vb], y + CHAIRS.h, y + 0.95, neg(back))
      vface(s, [ur, va], [ur, vb], y, y + 0.95, back)
      hface(s, [[ub, va], [ub, vb], [ur, vb], [ur, va]], y + 0.95)
      const n = Math.floor((vb - va) / 0.5)
      for (let i = 0; i < n; i++) {
        if (c.rand() > 0.32) continue
        c.people.push({ at: N(u + 0.22, y + CHAIRS.h, va + (i + 0.5) * ((vb - va) / n)), yaw: FACING(1, 0), seed: 200 + c.people.length, pose: 'sit', wave: c.rand() < 0.15 })
      }
    }
  }
}

// ── the concourse ─────────────────────────────────────────────────────────────────────────────────────────────────

function stand(c: Ctx, st: Stand, sign: ReturnType<Atlas['add']>) {
  const s = c.paper
  const part = PARTS.find((p) => p.id === st.id) as Box
  const [u0, v0, u1, v1] = st.at
  const cu = (u0 + u1) / 2
  const cv = (v0 + v1) / 2
  const hd = Math.abs(st.face[0]) * (u1 - u0) / 2 + Math.abs(st.face[1]) * (v1 - v0) / 2
  const hl = Math.abs(st.face[1]) * (u1 - u0) / 2 + Math.abs(st.face[0]) * (v1 - v0) / 2
  const along: V2 = [Math.abs(st.face[1]), Math.abs(st.face[0])]
  const P2 = (k: number, l: number): V2 => [cu + st.face[0] * k + along[0] * l, cv + st.face[1] * k + along[1] * l]
  const toCust = dirW([-st.face[0], -st.face[1]])
  pieces(s, part, flat(st.colour, [0.5, 0.4]))
  s.use(PAINT.wood, YAW)
  hface(s, [P2(-hd - 0.1, -hl - 0.1), P2(-hd - 0.1, hl + 0.1), P2(hd + 0.1, hl + 0.1), P2(hd + 0.1, -hl - 0.1)], PISO + 1.16)
  // the awning on two posts behind the vendor, sloping toward the customers
  const back = hd + 1.6
  s.use(PAINT.steel, YAW)
  for (const l of [-hl, hl]) s.bar(W(P2(back, l), PISO), W(P2(back, l), 2.9), 0.12, 0.12)
  s.use(awning(st.colour), YAW)
  s.face([W(P2(back, -hl - 0.2), 2.9), W(P2(back, hl + 0.2), 2.9), W(P2(-hd - 0.8, hl + 0.2), 2.5), W(P2(-hd - 0.8, -hl - 0.2), 2.5)], UP)
  // the board on the awning's front edge
  const bl = P2(-hd - 0.8, -hl)
  const br = P2(-hd - 0.8, hl)
  s.use(PAINT.black, YAW)
  vface(s, bl, br, 2.5, 3.3, toCust)
  upright(c.prints, sign, bl, br, 2.55, 3.25, [-st.face[0], -st.face[1]], 0.04)
  // its vendor, its shelf, its queue
  const [vu, vv] = P2(hd + 0.7, 0)
  c.people.push({ at: N(vu, PISO, vv), yaw: FACING(-st.face[0], -st.face[1]), seed: 300 + c.people.length })
  if (st.id !== 'taquilla' && st.id !== 'tienda') {
    s.use(PAINT.shelf, YAW)
    s.bar(W(P2(hd + 1.5, -hl + 0.3), PISO + 0.9), W(P2(hd + 1.5, hl - 0.3), PISO + 0.9), 0.4, 1.6, dirW(st.face))
  }
  const queue = st.id === 'taquilla' ? 5 : 2 + Math.floor(c.rand() * 3)
  for (let k = 0; k < queue; k++) {
    const [qu, qv] = P2(-hd - 1.0 - k * 0.85, (c.rand() - 0.5) * 0.4 + (st.id === 'taquilla' ? -1.5 : 0))
    c.people.push({ at: N(qu, PISO, qv), yaw: FACING(st.face[0], st.face[1]), seed: 400 + c.people.length, pose: c.rand() < 0.2 ? 'kid' : 'stand' })
  }
}

/** the shop's jerseys on a rail behind its counter */
function jerseys(c: Ctx) {
  const st = STANDS.find((x) => x.id === 'tienda')!
  const u = UIW + 1.6
  const s = c.paper
  s.use(PAINT.steel, YAW)
  s.bar(N(u, 2.2, st.at[1] + 0.5), N(u, 2.2, st.at[3] - 0.5), 0.06, 0.06)
  for (const vv of [st.at[1] + 0.5, st.at[3] - 0.5]) s.bar(N(u, PISO, vv), N(u, 2.2, vv), 0.08, 0.08)
  const cols = ['#e2423b', '#1c1d22', '#f4f1ea', '#e2423b', '#2f5fb3', '#1c1d22', '#e2423b', '#f2c230']
  const n = cols.length
  for (let i = 0; i < n; i++) {
    const v = st.at[1] + 1 + (i / (n - 1)) * (st.at[3] - st.at[1] - 2)
    s.use(flat(cols[i]!), YAW)
    const out = dirW([1, 0])
    // a body and two sleeves
    s.face([N(u + 0.05, 1.2, v - 0.3), N(u + 0.05, 1.2, v + 0.3), N(u + 0.05, 2.05, v + 0.3), N(u + 0.05, 2.05, v - 0.3)], out)
    s.face([N(u + 0.05, 1.75, v - 0.3), N(u + 0.05, 2.05, v - 0.3), N(u + 0.05, 1.85, v - 0.55)], out)
    s.face([N(u + 0.05, 1.75, v + 0.3), N(u + 0.05, 1.85, v + 0.55), N(u + 0.05, 2.05, v + 0.3)], out)
  }
}

/** where the bowl's back wall stands across the concourse: its u at a v (the west end), its v at a u (a long side) */
function backU(v: number, east = false) {
  const d = Math.abs(v - V0)
  const r = RC + BACK.t1
  const sb = B - RC
  const off = d <= sb ? r : Math.sqrt(Math.max(0, r * r - (d - sb) ** 2))
  return east ? U0 + (A - RC) + off : U0 - (A - RC) - off
}
function backV(u: number, north = true) {
  const d = Math.abs(u - U0)
  const r = RC + BACK.t1
  const sa = A - RC
  const off = d <= sa ? r : Math.sqrt(Math.max(0, r * r - (d - sa) ** 2))
  return north ? V0 + (B - RC) + off : V0 - (B - RC) - off
}

/** papel picado: strings of cut tissue flags across the concourse */
function papelPicado(c: Ctx) {
  const s = c.paper
  const cols = ['#e2423b', '#f0a630', '#f2d23c', '#3fae72', '#2f8fce', '#d9479b', '#7b4fc4']
  const string = (a: V3, b: V3, sag: number, n: number, seed: number) => {
    const P3 = (f: number): V3 => {
      const q = lerp(a, b, f)
      return [q[0], q[1] - sag * 4 * f * (1 - f), q[2]]
    }
    s.use(PAINT.white, YAW)
    for (let k = 0; k < 6; k++) s.bar(P3(k / 6), P3((k + 1) / 6), 0.02, 0.02)
    const along = norm(sub(b, a))
    const o = norm(cross(along, UP))
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n
      const top = P3(f)
      const w = 0.22
      s.use(flat(cols[(k + seed) % cols.length]!, [0.4, 0.4]), YAW)
      const tl = add(top, along, -w)
      const tr = add(top, along, w)
      const bl2 = add(tl, [0, -0.5, 0])
      const br2 = add(tr, [0, -0.5, 0])
      // a notched bottom edge (the cut paper's fringe)
      const mid = add(lerp(bl2, br2, 0.5), [0, 0.1, 0])
      s.face([tl, tr, br2, mid], o)
      s.face([tl, mid, bl2], o)
    }
  }
  // the west concourse, glass to the bowl's back
  for (const [k, v] of [-30, -20, -11, 11, 20, 30].entries()) {
    const ub = backU(V0 + v) - 0.1
    string(N(UIW + 0.2, 6.2, V0 + v), N(ub, 6.2, V0 + v), 0.7, Math.round((ub - UIW) / 0.62), k)
  }
  // the long sides, the bowl's back to the concourse's wall
  for (const north of [true, false])
    for (const [k, u] of [-34, -16, 6, 28].entries()) {
      const vb = backV(U0 + u, north)
      const vw = north ? V0 + VWALL - 0.2 : V0 - VWALL + 0.2
      string(N(U0 + u, 3.9, vb + (north ? 0.1 : -0.1)), N(U0 + u, 3.9, vw), 0.45, Math.round(Math.abs(vw - vb) / 0.62), k + 3)
    }
}

/** a doorway's board: ENTRADA and its number */
const doorSign = (c: Ctx, id: string) => c.atlas.add(`sign-${id}`, 320, 64, (g, w, h) => drawBoard(g, w, h, `ENTRADA · ${id.replace('puerta-', 'PUERTA ')}`, '#2f5fb3'))

/** the enclosure: the glass end walls (the doors' band always shown; over it, a ceiling), the concourse's walls */
function enclosure(c: Ctx) {
  for (const [u, s] of [[UIW, 1], [UIE, -1]] as const) {
    const out = dirW([s, 0])
    const end = s > 0 ? 'w' : 'e'
    const ways = DOORWAYS.filter((d) => d.end === end).sort((a, b) => a.v[0] - b.v[0])
    // the doors' band: glass but for the doorways (glass over them, above their lintels)
    c.glass.use(PAINT.glassDoor, YAW)
    const cuts = [V0 - VWALL, ...ways.flatMap((d) => d.v), V0 + VWALL]
    for (let i = 0; i < cuts.length; i += 2) vface(c.glass, [u, cuts[i]!], [u, cuts[i + 1]!], 0, 4, out)
    for (const d of ways) vface(c.glass, [u, d.v[0]], [u, d.v[1]], DOOR_H + 0.12, 4, out)
    // each doorway: its frame, its threshold, its sign over it (inside)
    for (const d of ways) {
      c.paper.use(PAINT.mullion, YAW)
      for (const v of d.v) c.paper.bar(N(u + s * 0.08, 0, v), N(u + s * 0.08, DOOR_H + 0.12, v), 0.22, 0.3)
      c.paper.bar(N(u + s * 0.08, DOOR_H + 0.06, d.v[0] - 0.11), N(u + s * 0.08, DOOR_H + 0.06, d.v[1] + 0.11), 0.3, 0.14, dirW([1, 0]))
      const th = PARTS.find((p) => p.id === `umbral-${d.id}`)
      if (th?.kind === 'deck') {
        c.paper.use(PAINT.piso, YAW)
        c.paper.face(th.outline.map(([x, z]): V3 => [x, th.y, z]), UP)
      }
      // (on a dark board, so from outside its back reads as a blank board, not mirrored letters)
      c.paper.use(PAINT.black, YAW)
      c.paper.bar(N(u + s * 0.06, DOOR_H + 0.25, (d.v[0] + d.v[1]) / 2), N(u + s * 0.06, DOOR_H + 0.8, (d.v[0] + d.v[1]) / 2), d.v[1] - d.v[0] - 0.3, 0.06, dirW([1, 0]))
      upright(c.prints, doorSign(c, d.id), [u, d.v[0] + 0.2], [u, d.v[1] - 0.2], DOOR_H + 0.3, DOOR_H + 0.75, [s, 0], 0.1)
    }
    // the glass up to the arch
    const dEdge = Math.sqrt(R_IN * R_IN - (4 - C_ARCH) ** 2)
    const pts: V3[] = [N(u, 4, V0 - dEdge)]
    for (let k = 1; k < 32; k++) {
      const d = -dEdge + (2 * dEdge * k) / 32
      pts.push(N(u, roofY(V0 + d) - 0.05, V0 + d))
    }
    pts.push(N(u, 4, V0 + dEdge))
    c.glassHigh.use(PAINT.glassDoor, YAW).face(pts, out)
    // the mullions and the doors' frames
    c.paper.use(PAINT.mullion, YAW)
    c.paper.bar(N(u + s * 0.08, 4, V0 - VWALL), N(u + s * 0.08, 4, V0 + VWALL), 0.16, 0.2, dirW([0, 1]))
    for (let v = -VWALL + 3; v < VWALL; v += 3) {
      if (ways.some((d) => V0 + v > d.v[0] - 0.4 && V0 + v < d.v[1] + 0.4)) continue
      c.paper.bar(N(u + s * 0.08, 0, V0 + v), N(u + s * 0.08, 4, V0 + v), 0.12, 0.12)
    }
  }
  for (const s of [1, -1]) {
    const v = V0 + s * VWALL
    const inn = dirW([0, -s])
    c.paper.use(PAINT.muro, YAW)
    vface(c.paper, [UIW, v - s * 0.15], [UIE, v - s * 0.15], 0, 4, inn)
    hface(c.paper, [[UIW, v - s * 0.15], [UIE, v - s * 0.15], [UIE, v + s * 0.15], [UIW, v + s * 0.15]], 4)
    c.paper.use(PAINT.muroRed, YAW)
    vface(c.paper, [UIW, v - s * 0.21], [UIE, v - s * 0.21], 1.0, 1.6, inn)
  }
  // the backstage road cases
  for (const p of PARTS) if (p.id.startsWith('cajas')) pieces(c.paper, p, PAINT.black)
}

// ── the vault overhead (ceilings) ─────────────────────────────────────────────────────────────────────────────────

/** the soffit from glass to glass, the arch trusses under it, the lighting catwalk */
function overhead(c: Ctx) {
  const s = c.soffit
  const SEG = 48
  const ti = Math.acos(Math.max(-1, Math.min(1, -C_ARCH / R_IN)))
  const arc = (r: number, k: number): [number, number] => {
    const a = -ti + (2 * ti * k) / SEG
    return [V0 + r * Math.sin(a), C_ARCH + r * Math.cos(a)]
  }
  s.use(PAINT.soffit, YAW)
  const rs = R_IN - 0.06
  for (let k = 0; k < SEG; k++) {
    const [v0, y0] = arc(rs, k)
    const [v1, y1] = arc(rs, k + 1)
    const [vm, ym] = [(v0 + v1) / 2, (y0 + y1) / 2]
    s.face([N(UIW, y0, v0), N(UIW, y1, v1), N(UIE, y1, v1), N(UIE, y0, v0)], add(dirW([0, V0 - vm]), [0, C_ARCH - ym, 0]))
  }
  // the arch trusses, every 13 m: a bar hung 0.5 m under the soffit, following it
  s.use(PAINT.rib, YAW)
  for (let u = UIW + 9; u < UIE - 4; u += 13) {
    for (let k = 2; k < SEG - 2; k++) {
      const [v0, y0] = arc(R_IN - 0.55, k)
      const [v1, y1] = arc(R_IN - 0.55, k + 1)
      s.bar(N(u, y0, v0), N(u, y1, v1), 0.4, 0.7, dirW([1, 0]))
    }
  }
  // the lighting catwalk over the floor and its hangers, its lamp cans
  s.use(PAINT.catwalk, YAW)
  const cy = 22.5
  const [ua, ub, va, vb] = [U0 - 24, U0 + 26, V0 - 14, V0 + 14]
  for (const [p, q] of [[[ua, va], [ub, va]], [[ub, va], [ub, vb]], [[ub, vb], [ua, vb]], [[ua, vb], [ua, va]], [[U0, va], [U0, vb]], [[ua, V0], [ub, V0]]] as [V2, V2][]) {
    c.soffit.bar(N(p[0], cy, p[1]), N(q[0], cy, q[1]), 1.0, 0.4)
  }
  for (const [u, v] of [[ua, va], [ub, va], [ub, vb], [ua, vb], [U0, va], [U0, vb]] as V2[]) s.bar(N(u, cy, v), N(u, roofY(v) - 0.05, v), 0.08, 0.08)
  for (let i = 0; i <= 10; i++) {
    for (const v of [va, vb]) {
      const u = ua + ((ub - ua) * i) / 10
      s.bar(N(u, cy - 0.2, v), N(u, cy - 0.75, v), 0.35, 0.35)
    }
  }
}

/** the centre-hung video cube: a black frame, four screens, LED rings, its cables to the catwalk */
function cube(c: Ctx, faces: ReturnType<Atlas['add']>[], ring: ReturnType<Atlas['add']>) {
  const s = c.cube
  const h = 3.8
  const [y0, y1] = [15, 19.4]
  s.use(PAINT.black, YAW)
  s.bar(N(U0, y0 - 0.5, V0), N(U0, y1 + 0.5, V0), 2 * h - 0.1, 2 * h - 0.1, dirW([1, 0]))
  s.use(PAINT.steel, YAW)
  for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [u, v] = [U0 + du! * (h - 0.4), V0 + dv! * (h - 0.4)]
    s.bar(N(u, y1 + 0.5, v), N(u, roofY(v) - 0.05, v), 0.06, 0.06)
  }
  // the screens: each face's left to right as seen from outside
  const sides: [V2, V2, V2][] = [
    [[U0 - h, V0 - h], [U0 + h, V0 - h], [0, -1]],
    [[U0 + h, V0 - h], [U0 + h, V0 + h], [1, 0]],
    [[U0 + h, V0 + h], [U0 - h, V0 + h], [0, 1]],
    [[U0 - h, V0 + h], [U0 - h, V0 - h], [-1, 0]],
  ]
  sides.forEach(([a, b, o], k) => {
    upright(c.ceilPrints, faces[k]!, a, b, y0, y1, o, 0.04)
    upright(c.ceilPrints, ring, a, b, y0 - 0.45, y0 - 0.08, o, 0.04)
    upright(c.ceilPrints, ring, a, b, y1 + 0.08, y1 + 0.45, o, 0.04, 0.3, 1)
  })
}

/** Fuerza Regia's banners hanging from the trusses over the ends */
function banners(c: Ctx, prints: ReturnType<Atlas['add']>[]) {
  prints.forEach((r, k) => {
    const v = V0 - 9 + k * 6
    for (const [u, o] of [[UIW + 9, 1], [UIE - 4 - 0.4, -1]] as const) upright(c.ceilPrints, r, [u + o * 0.3, v - 1.2], [u + o * 0.3, v + 1.2], 15.5, 21.5, [o, 0], 0)
  })
}

/** the star piñata mascot on its pole, turning */
function pinata(c: Ctx): V3 {
  const s = c.pinata
  const [u, v] = [U0 - A + 6.5, V0 - 14.5]
  const cy = 2.9
  s.use(flat('#f2c230', [0.3, 0.3]), YAW)
  s.bar(N(u, CANCHA, v), N(u, cy - 0.6, v), 0.12, 0.12)
  const ctr = N(u, cy, v)
  const body = new THREE.IcosahedronGeometry(0.8, 0).translate(...ctr)
  s.use(flat('#d9479b', [0.25, 0.25]), YAW).geometry(body)
  const cols = ['#e2423b', '#f0a630', '#3fae72', '#2f8fce', '#7b4fc4', '#f2d23c', '#1f9e9a']
  const across = dirW([0, 1])
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2
    const dir: V3 = add([0, Math.cos(a), 0], across, Math.sin(a))
    const cone = new THREE.ConeGeometry(0.34, 1.5, 6).translate(0, 0.75 + 0.55, 0)
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir)))
    cone.translate(...ctr)
    s.use(flat(cols[k]!, [0.2, 0.2]), YAW).geometry(cone)
    // two tissue streamers from its tip
    const tip = add(ctr, dir, 2.05)
    for (const [j, w] of [[0, -0.07], [1, 0.07]] as const) {
      s.use(flat(cols[(k + 2 + j) % 7]!, [0.2, 0.2]), YAW)
      const t0 = add(tip, across, w)
      const [p0, p1] = [add(t0, across, -0.045), add(t0, across, 0.045)]
      s.face([p0, p1, add(p1, [0, -0.9, 0]), add(p0, [0, -0.9, 0])], dirW([1, 0]))
    }
  }
  return N(u, 0, v)
}

/** the concourse's crowd: ushers, strollers, kids */
function concourseCrowd(c: Ctx) {
  const ush: [number, number, V2][] = [
    [U0 - A - BACK.t1 - 1.5, V0 - 4.4, [1, 0]],
    [U0 - A - BACK.t1 - 1.5, V0 + 4.4, [1, 0]],
  ]
  for (const seg of ['n', 's'] as const)
    for (const vc of VOM.at) {
      const [u, v] = ringUV(seg, vc + 2.6, BACK.t1 + 1.2)
      ush.push([u, v, seg === 'n' ? [0, -1] : [0, 1]])
    }
  for (const [u, v, d] of ush) c.people.push({ at: N(u, PISO, v), yaw: FACING(d[0], d[1]), seed: 600 + c.people.length })
  // strollers in the west concourse and along the sides
  for (let i = 0; i < 34; i++) {
    let u: number
    let v: number
    if (i < 12) {
      v = V0 - 34 + c.rand() * 68
      u = UIW + 1.5 + c.rand() * (backU(v) - UIW - 3)
      if (Math.abs(v - V0) < 7 && u > UIW + 6) continue
    } else {
      const north = i % 2 === 0
      u = U0 - 40 + c.rand() * 80
      const vb = backV(u, north)
      v = north ? vb + 4 + c.rand() * 6 : vb - 4 - c.rand() * 6
    }
    const a = c.rand() * Math.PI * 2
    c.people.push({ at: N(u, PISO, v), yaw: a, seed: 700 + i, pose: c.rand() < 0.25 ? 'kid' : 'stand', wave: c.rand() < 0.1 })
  }
}

/** the signs: the stands', the tunnel's banner, the vomitories' and the sanitarios' */
function signs(c: Ctx, atlas: Atlas) {
  const big = atlas.add('tunel', 960, 165, (g, w, h) => drawBoard(g, w, h, 'ARENA MONTERREY · CANCHA', '#1c1d22', '#f7f3ea', '#e2423b'))
  const u = U0 - A - BACK.t1 - 0.08
  upright(c.prints, big, [u, V0 + 8], [u, V0 - 8], 9.6, 12.4, [-1, 0], 0)
  c.paper.use(PAINT.black, YAW)
  c.paper.bar(N(u + 0.06, 12.45, V0 - 8), N(u + 0.06, 12.45, V0 + 8), 0.1, 0.1)
  for (const seg of ['n', 's'] as const)
    VOM.at.forEach((vc, i) => {
      const sec = seg === 'n' ? 104 + i * 2 : 118 - i * 2
      const r = atlas.add(`vom-${sec}`, 420, 110, (g, w, h) => drawBoard(g, w, h, `SECCIÓN ${sec} · PALCOS · BALCÓN`, '#2f5fb3'))
      const t = BACK.t1 + 0.06
      const [a, b] = seg === 'n' ? [ringUV(seg, vc + VOM.half + 3.4, t), ringUV(seg, vc + VOM.half + 0.2, t)] : [ringUV(seg, vc + VOM.half + 0.2, t), ringUV(seg, vc + VOM.half + 3.4, t)]
      upright(c.prints, r, a, b, 4.2, 5.0, seg === 'n' ? [0, 1] : [0, -1], 0)
    })
  const wc = atlas.add('sanitarios', 300, 90, (g, w, h) => drawBoard(g, w, h, 'SANITARIOS', '#1f9e9a'))
  for (const sv of [-1, 1]) {
    const v = V0 + sv * 20
    const ub = backU(v) - 0.02
    upright(c.prints, wc, [ub, v + 1.2], [ub, v - 1.2], 3.9, 4.6, [-1, 0], 0)
  }
}

/** the Lotería mural on the bowl's back over the side concourses: big cards in a row above the stands' awnings */
function mural(c: Ctx, cards: ReturnType<Atlas['add']>[]) {
  let k = 0
  for (const seg of ['n', 's'] as const)
    for (const s0 of [-18.5, -14.5, -3, 3, 14.5, 18.5]) {
      const t = BACK.t1 + 0.05
      const [a, b] = [ringUV(seg, s0 - 1.25, t), ringUV(seg, s0 + 1.25, t)]
      upright(c.prints, cards[k++ % cards.length]!, a, b, 5.2, 9.0, seg === 'n' ? [0, 1] : [0, -1], 0)
    }
}

/** the lost Lotería card and ticket stub: little prints on the Balcón's floor */
function lost(c: Ctx, card: ReturnType<Atlas['add']>, ticket: ReturnType<Atlas['add']>) {
  const place = (seg: 'n' | 'e', s: number, r: ReturnType<Atlas['add']>, w: number, h: number) => {
    const t = UPPER.t1 - 0.45
    const k = UPPER.rows - 1
    const y = UPPER.y0 + k * UPPER.riser + 0.03
    const [a, b] = [ringUV(seg, s - w / 2, t - h / 2), ringUV(seg, s + w / 2, t - h / 2)]
    const [d, e] = [ringUV(seg, s + w / 2, t + h / 2), ringUV(seg, s - w / 2, t + h / 2)]
    lay(c.prints, r, [W(a, y), W(b, y), W(d, y), W(e, y)])
  }
  place('n', -16, card, 0.42, 0.62)
  place('e', 3, ticket, 0.5, 0.25)
}

export function buildInterior(): InteriorBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[arena interior] blueprint: ${p}`)
  const sheets = ['paper', 'inlay', 'glass', 'soffit', 'glassHigh', 'cube', 'cardFrame', 'pinata'] as const
  const c: Ctx = {
    ...(Object.fromEntries(sheets.map((k) => [k, new Sheet().tag(0, 'concrete')])) as Record<(typeof sheets)[number], Sheet>),
    atlas: new Atlas(),
    prints: new Quads(),
    screens: new Quads(),
    ceilPrints: new Quads(),
    cardPrints: new Quads(),
    people: [],
    seats: [],
    rand: rng(17),
  }
  const at = c.atlas
  // the prints
  const court = at.add('court', 1120, 600, drawCourt)
  const board = at.add('mesa', 700, 280, drawBoardGame)
  const cardA = at.add('card-corazon', 300, 460, (g, w, h) => drawLoteria(g, w, h, 'EL CORAZÓN', 27))
  const cardB = at.add('card-estrella', 300, 460, (g, w, h) => drawLoteria(g, w, h, 'LA ESTRELLA', 35))
  const faces = [0, 1, 2, 3].map((k) => at.add(`cube-${k}`, 512, 296, (g, w, h) => drawScreen(g, w, h, k)))
  const ribbon = at.add('ribbon', 1536, 64, (g, w, h) => drawRibbon(g, w, h, ['FUERZA REGIA', 'ARENA MONTERREY', 'DUELO DE CARTAS', '¡LOTERÍA!'], ['#f0a630', '#3aa8e8', '#f2d23c', '#e2423b']))
  const dash = at.add('dasher', 1536, 96, (g, w, h) => drawRibbon(g, w, h, ['FUERZA REGIA', 'PIÑATAS', 'ARENA', 'MONTERREY'], ['#e2423b', '#f2c230', '#ffffff', '#3fae72']))
  const cubeRing = at.add('cube-ring', 1024, 48, (g, w, h) => drawRibbon(g, w, h, ['¡VAMOS REGIA!', 'DUELO', '¡GRITA!'], ['#f2c230', '#3aa8e8', '#e2423b']))
  const wall = at.add('stage', 768, 320, drawStageWall)
  const score = at.add('anotadores', 600, 62, (g, w, h) => drawBoard(g, w, h, 'FUERZA REGIA · MONTERREY', '#c8352e', '#ffffff', null))
  const ban = [
    at.add('ban-1', 150, 375, (g, w, h) => drawBanner(g, w, h, 'REGIA', 'CAMPEONES', '#c8352e')),
    at.add('ban-2', 150, 375, (g, w, h) => drawBanner(g, w, h, 'ARENA', 'MONTERREY', '#2f5fb3')),
    at.add('ban-3', 150, 375, (g, w, h) => drawBanner(g, w, h, 'LOTERÍA', 'LIGA DE CARTAS', '#7b4fc4')),
    at.add('ban-4', 150, 375, (g, w, h) => drawBanner(g, w, h, 'PIÑATAS', 'FUNDIDORA', '#3fae72')),
  ]
  const ticket = at.add('boleto', 200, 100, (g, w, h) => drawBoard(g, w, h, 'BOLETO · 104', '#f2c230', '#1b1b1b', '#1b1b1b'))
  const standSigns = STANDS.map((s) => at.add(`stand-${s.id}`, 520, 70, (g, w, h) => drawBoard(g, w, h, s.sign, s.colour, '#ffffff', '#ffffff')))
  // the bowl
  tierRows(c, 'lower')
  tierRows(c, 'upper')
  // the bowl's crowd: a weighted sample of its front rows' seats, spread round the whole bowl
  const pick = c.seats.map((s) => ({ s, key: Math.pow(c.rand(), 1 / s.w) })).sort((a, b) => b.key - a.key).slice(0, BOWL_CROWD)
  for (const { s } of pick) c.people.push(s.p)
  const bowlCrowd = c.people.length
  dasher(c, dash)
  ring(c)
  suites(c, ribbon)
  backWall(c)
  for (const p of PARTS) {
    if (p.kind === 'box' && /^(tunnel|vom)-/.test(p.id)) pieces(c.paper, p, PAINT.cheek)
    if (p.kind === 'stair' && p.id.startsWith('vom')) steps(c.paper, p, PAINT.aisle)
  }
  balconFlights(c)
  // the floor
  floors(c, court)
  hoops(c)
  cardTable(c, board, cardA, cardB)
  scorers(c, score)
  stage(c, wall)
  chairs(c)
  // the concourse
  STANDS.forEach((s, k) => stand(c, s, standSigns[k]!))
  jerseys(c)
  papelPicado(c)
  enclosure(c)
  concourseCrowd(c)
  signs(c, at)
  lost(c, cardA, ticket)
  const cardC = at.add('card-sol', 300, 460, (g, w, h) => drawLoteria(g, w, h, 'EL SOL', 39))
  const cardD = at.add('card-gallo', 300, 460, (g, w, h) => drawLoteria(g, w, h, 'EL GALLO', 1))
  mural(c, [cardC, cardA, cardD, cardB, cardC, cardD, cardA])
  // overhead
  overhead(c)
  cube(c, faces, cubeRing)
  banners(c, ban)
  const pinPivot = pinata(c)

  // the meshes
  const tex = at.texture()
  const paper = mosaicMaterial()
  const inlay = Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  const glass = mosaicMaterial({ glass: true })
  const print = printMaterial(tex)
  const screen = screenMaterial(tex)
  const cardPivot: V3 = N(U0, 0, V0)
  const turnCard = { pivot: cardPivot, axis: [0, 1, 0] as V3, rate: (Math.PI * 2) / 24 }
  const turnPinata = { pivot: pinPivot, axis: [0, 1, 0] as V3, rate: (Math.PI * 2) / 14 }
  const meshes: InteriorBuilt['meshes'] = []
  const sheet = (sh: Sheet, material: THREE.Material, extra: Partial<InteriorBuilt['meshes'][number]> = {}) => sh.triangles && meshes.push({ geometry: sh.build(), material, ...extra })
  const quads = (q: Quads, material: THREE.Material, extra: Partial<InteriorBuilt['meshes'][number]> = {}) => q.triangles && meshes.push({ geometry: q.build(at), material, ...extra })
  sheet(c.paper, paper)
  sheet(c.inlay, inlay)
  sheet(c.glass, glass)
  quads(c.prints, print)
  quads(c.screens, screen)
  meshes.push({ geometry: peopleGeometry(c.people), material: peopleMaterial() })
  sheet(c.soffit, paper, { ceiling: 24 })
  sheet(c.glassHigh, glass, { ceiling: 24 })
  sheet(c.cube, paper, { ceiling: 14 })
  quads(c.ceilPrints, screen, { ceiling: 14 })
  sheet(c.cardFrame, paper, { spin: turnCard })
  quads(c.cardPrints, screen, { spin: turnCard })
  sheet(c.pinata, paper, { spin: turnPinata })
  if (import.meta.env.DEV) console.info(`[arena interior] ${c.people.length} paper people (${bowlCrowd} in the lower bowl), ${meshes.length} meshes`)
  let triangles = 0
  for (const m of meshes) triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3
  return { meshes, triangles: Math.round(triangles) }
}
