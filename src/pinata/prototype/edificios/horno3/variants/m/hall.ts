// PROTOTYPE — variant M's hall family in cut paper, clearly apart from the steel: a dark backing volume wrapped in a
// few wide bands of grey card (E's greys, a faint louvre print, pale ribs between the panels), the gables louvred like
// a barn right up to the ridge, and the roof laid as two overlapping courses of lighter card per slope, overhanging
// the walls. Also the entrance's panelled box, the blue-grey office, and the rust hut on the stair tower.
import type * as THREE from 'three'
import type { Part } from '../../blueprint'
import { type Ctx, asRole } from './kinds'
import { PAPER } from './looks'
import { type Frame, GLOW, PAT, type P2, UP, type V3, add, clipBand, cross, edgeOf, mul, norm, shade, sub } from './sheet'

type HallPart = Extract<Part, { kind: 'hall' }>

/** a hall's local frame (x across, y up, z along) → world */
function hallFrame(p: HallPart) {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  const base = p.base ?? 0
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, base + y, p.at[1] - x * s + z * c]
  const D = (x: number, y: number, z: number): V3 => [x * c + z * s, y, -x * s + z * c]
  return { W, D }
}

/** the hall's cross-section, counter-clockwise from the bottom left (x, y) */
function section(p: HallPart): P2[] {
  const h = p.width / 2
  const c = p.clerestory
  return c
    ? [[-h, 0], [h, 0], [h, p.eaves], [c.half, c.base], [c.half, c.top], [c.ridgeHalf, c.top], [0, p.ridge], [-c.ridgeHalf, c.top], [-c.half, c.top], [-c.half, c.base], [-h, p.eaves]]
    : [[-h, 0], [h, 0], [h, p.eaves], [0, p.ridge], [-h, p.eaves]]
}

/** the backing volume: every face of the extruded section, each coloured by `paint(edge index, a, b)` */
function core(ctx: Ctx, p: HallPart, paint: (a: P2, b: P2) => THREE.Color, gable: THREE.Color) {
  const { W, D } = hallFrame(p)
  const sec = section(p)
  const L = p.length / 2
  for (let i = 1; i < sec.length; i++) {
    const a = sec[i]!
    const b = sec[(i + 1) % sec.length]!
    const n = norm(D(b[1] - a[1], -(b[0] - a[0]), 0))
    const col = paint(a, b)
    if (Math.abs(b[0] - a[0]) < 1e-3 && a[1] >= (p.clerestory?.base ?? 1e9) - 1e-3) ctx.card.pattern = PAT.GLASS
    ctx.card.quad(W(a[0], a[1], -L), W(b[0], b[1], -L), W(b[0], b[1], L), W(a[0], a[1], L), n, col)
    ctx.card.pattern = PAT.PLAIN
  }
  for (const z of [-L, L]) {
    const f: Frame = { o: W(0, 0, z), u: D(1, 0, 0), v: UP, n: D(0, 0, Math.sign(z)) }
    ctx.card.card(sec, [], f, 0, 0, gable, { back: false, edge: false })
  }
}

/** the grey museum hall */
export function cladHall(ctx: Ctx, p: HallPart) {
  const { W, D } = hallFrame(p)
  const h = p.width / 2
  const L = p.length / 2
  const cl = p.clerestory
  const isRoof = (a: P2, b: P2) => Math.abs(b[1] - a[1]) > 1e-3 && Math.abs(b[0] - a[0]) > 1e-3
  core(ctx, p, (a, b) => (isRoof(a, b) ? PAPER.roof : cl && a[1] >= cl.base - 1e-3 && Math.abs(b[0] - a[0]) < 1e-3 ? PAPER.clere : PAPER.greyBack), PAPER.greyBack)

  // the wall bands: a dark plinth, then three wide bands of grey, darkest at the foot
  const E = p.eaves
  const bands: [number, number, THREE.Color, number][] = [
    [0, 1.2, PAPER.greyPlinth, PAT.PLAIN],
    [1.4, 1.4 + (E - 1.6) / 3 - 0.1, PAPER.grey[0]!, PAT.LOUVRE],
    [1.4 + (E - 1.6) / 3 + 0.1, 1.4 + (2 * (E - 1.6)) / 3 - 0.1, PAPER.grey[1]!, PAT.LOUVRE],
    [1.4 + (2 * (E - 1.6)) / 3 + 0.1, E - 0.1, PAPER.grey[2]!, PAT.LOUVRE],
  ]
  // the long walls
  for (const s of [-1, 1]) {
    const f: Frame = { o: W(s * h, 0, 0), u: D(0, 0, -s), v: UP, n: D(s, 0, 0) }
    for (const [y0, y1, c, pat] of bands) ctx.card.card([[-L, y0], [L, y0], [L, y1], [-L, y1]], [], f, 0.02, 0.22, c, { back: false, pattern: pat as never })
    // pale ribs between the panels
    const n = Math.max(2, Math.round(p.length / 7.5))
    for (let k = 0; k <= n; k++) {
      const z = -L + 0.3 + ((2 * L - 0.6) * k) / n
      ctx.card.card([[z - 0.22, 1.2], [z + 0.22, 1.2], [z + 0.22, E - 0.1], [z - 0.22, E - 0.1]], [], f, 0.22, 0.42, PAPER.rib, { back: false })
    }
  }
  // the gables, louvred up to the ridge: the same bands, then the roof's own bands, each clipped to the section
  const sec = section(p)
  const upper: [number, number, THREE.Color, number][] = cl
    ? [[E + 0.1, cl.base - 0.1, PAPER.grey[2]!, PAT.LOUVRE], [cl.base + 0.1, cl.top - 0.1, PAPER.clere, PAT.GLASS], [cl.top + 0.1, p.ridge, PAPER.grey[2]!, PAT.LOUVRE]]
    : [[E + 0.1, p.ridge, PAPER.grey[2]!, PAT.LOUVRE]]
  for (const z of [-L, L]) {
    const sz = Math.sign(z)
    const f: Frame = { o: W(0, 0, z), u: D(sz, 0, 0), v: UP, n: D(0, 0, sz) }
    for (const [y0, y1, c, pat] of [...bands, ...upper]) {
      const band = clipBand(sec, y0, y1).map(([x, y]): P2 => [x * sz, y])
      if (band.length >= 3) ctx.card.card(band, [], f, 0.02, 0.22, c, { back: false, pattern: pat as never })
    }
    for (const x of [-h + 0.3, -h / 2, 0, h / 2, h - 0.3]) {
      const top = Math.min(E + (x === 0 ? 0 : 0), E) - 0.1
      ctx.card.card([[x - 0.22, 1.2], [x + 0.22, 1.2], [x + 0.22, top], [x - 0.22, top]], [], f, 0.22, 0.42, PAPER.rib, { back: false })
    }
  }
  // the roof: each slope as two overlapping courses of lighter card, overhanging the eaves and the gables
  const slopeCourses = (a: P2, b: P2, c: THREE.Color, over: number) => {
    // a → b runs up the slope (outer edge a); normal out of the roof
    const up = norm([b[0] - a[0], b[1] - a[1], 0] as V3)
    const out = norm([up[1] * Math.sign(a[0] || 1), -up[0] * Math.sign(a[0] || 1), 0] as V3)
    const outN: V3 = out[1] < 0 ? mul(out, -1) : out
    const A: V3 = [a[0] - up[0] * over, a[1] - up[1] * over, 0]
    const B: V3 = [b[0] + up[0] * 0.2, b[1] + up[1] * 0.2, 0]
    const M: V3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0]
    const course = (p0: V3, p1: V3, lift: number, col: THREE.Color) => {
      const q0 = add(p0, mul(outN, lift))
      const q1 = add(p1, mul(outN, lift))
      const f: Frame = { o: W(q0[0], q0[1], 0), u: D(0, 0, 1), v: norm(D(q1[0] - q0[0], q1[1] - q0[1], 0)), n: D(outN[0], outN[1], 0) }
      const wlen = Math.hypot(q1[0] - q0[0], q1[1] - q0[1])
      ctx.card.card([[-L - 0.7, 0], [L + 0.7, 0], [L + 0.7, wlen], [-L - 0.7, wlen]], [], f, -0.18, 0, col, { back: shade(col, -0.45), edge: edgeOf(col, 0.35) })
    }
    // the upper course first, the lower one laid over its foot
    course(add(M, mul(up, -0.5)), B, 0.2, c)
    course(A, add(M, mul(up, 0.5)), 0.38, shade(c, -0.06))
  }
  for (const s of [-1, 1]) {
    slopeCourses([s * h, E], cl ? [s * cl.half, cl.base] : [0, p.ridge], PAPER.roof, 0.9)
    if (cl) slopeCourses([s * cl.ridgeHalf, cl.top], [0, p.ridge], PAPER.roof2, 0.7)
  }
  // the ridge cap
  ctx.card.bar(W(0, p.ridge + 0.3, -L - 0.7), W(0, p.ridge + 0.3, L + 0.7), D(1, 0, 0), 1.0, 0.35, PAPER.roof2)
}

/** the rust hut on the stair tower: rust walls, a darker roof card over them */
export function rustHut(ctx: Ctx, p: HallPart) {
  core(ctx, p, (a, b) => (Math.abs(b[1] - a[1]) > 1e-3 && Math.abs(b[0] - a[0]) > 1e-3 ? PAPER.rust[2]! : PAPER.rust[1]!), PAPER.rust[0]!)
  const { W, D } = hallFrame(p)
  const h = p.width / 2
  const L = p.length / 2 + 0.3
  for (const s of [-1, 1]) {
    const a: P2 = [s * (h + 0.4), p.eaves - 0.3]
    const b: P2 = [0, p.ridge + 0.1]
    const f: Frame = { o: W(a[0], a[1], 0), u: D(0, 0, 1), v: norm(D(b[0] - a[0], b[1] - a[1], 0)), n: norm(D(s * (p.ridge - p.eaves), h, 0)) }
    const wl = Math.hypot(b[0] - a[0], b[1] - a[1])
    ctx.card.card([[-L, 0], [L, 0], [L, wl], [-L, wl]], [], f, -0.12, 0.05, PAPER.rust[2]!, { back: shade(PAPER.rust[2]!, -0.4) })
  }
}

/** the entrance: a dark box in panels of two greys, a glazed door under the sign, a pale fascia (at night only the
 *  door glows: the stage's lit-window storeys would print over the panels) */
export function entranceBox(ctx: Ctx, at: V3, size: [number, number, number], yaw: number) {
  ctx.card.glow = GLOW.OFF
  const [sx, sy, sz] = size
  ctx.card.box(at, size, yaw, PAPER.entrance, PAPER.roof)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const P = (x: number, y: number, z: number): V3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c]
  const Dv = (x: number, z: number): V3 => [x * c + z * s, 0, -x * s + z * c]
  const faces: { o: V3; u: V3; n: V3; w: number; south: boolean }[] = [
    { o: P(0, 0, sz / 2), u: Dv(1, 0), n: Dv(0, 1), w: sx, south: true },
    { o: P(0, 0, -sz / 2), u: Dv(-1, 0), n: Dv(0, -1), w: sx, south: false },
    { o: P(sx / 2, 0, 0), u: Dv(0, -1), n: Dv(1, 0), w: sz, south: false },
    { o: P(-sx / 2, 0, 0), u: Dv(0, 1), n: Dv(-1, 0), w: sz, south: false },
  ]
  for (const face of faces) {
    const f: Frame = { o: face.o, u: face.u, v: UP, n: face.n }
    const n = Math.round(face.w / 3)
    const pw = face.w / n
    for (let k = 0; k < n; k++) {
      const x0 = -face.w / 2 + k * pw + 0.12
      const x1 = x0 + pw - 0.24
      // the glazed doors and the sign: south face, x −10.5…−1.5 from the box's centre (the sign at −6 above them)
      if (face.south && x1 > -11 && x0 < -1) {
        continue
      }
      ctx.card.card([[x0, 0.5], [x1, 0.5], [x1, sy - 1.1], [x0, sy - 1.1]], [], f, 0.02, 0.14, k % 2 ? PAPER.grey[0]! : shade(PAPER.grey[0]!, -0.14), { back: false, pattern: PAT.LOUVRE })
    }
    if (face.south) {
      asRole(ctx, 'glass', () => ctx.card.card([[-10.6, 0], [-1.4, 0], [-1.4, 3.1], [-10.6, 3.1]], [], f, 0.02, 0.1, PAPER.window, { back: false, pattern: PAT.GLASS }), GLOW.FX)
      ctx.card.card([[-10.6, 6.1], [-1.4, 6.1], [-1.4, sy - 1.1], [-10.6, sy - 1.1]], [], f, 0.02, 0.14, shade(PAPER.grey[0]!, -0.14), { back: false })
    }
    // the pale fascia round the top
    ctx.card.card([[-face.w / 2 - 0.3, sy - 0.9], [face.w / 2 + 0.3, sy - 0.9], [face.w / 2 + 0.3, sy + 0.25], [-face.w / 2 - 0.3, sy + 0.25]], [], f, 0.02, 0.3, PAPER.rib, { back: shade(PAPER.rib, -0.3) })
  }
}

/** the office block: blue-grey card, two window bands, a pale parapet (at night only the window bands glow) */
export function officeBox(ctx: Ctx, at: V3, size: [number, number, number], yaw: number) {
  ctx.card.glow = GLOW.OFF
  const [sx, sy, sz] = size
  ctx.card.box(at, size, yaw, PAPER.bluegrey, PAPER.bluegreyDark)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const P = (x: number, y: number, z: number): V3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c]
  const Dv = (x: number, z: number): V3 => [x * c + z * s, 0, -x * s + z * c]
  const faces = [
    { o: P(0, 0, sz / 2), u: Dv(1, 0), n: Dv(0, 1), w: sx },
    { o: P(0, 0, -sz / 2), u: Dv(-1, 0), n: Dv(0, -1), w: sx },
    { o: P(sx / 2, 0, 0), u: Dv(0, -1), n: Dv(1, 0), w: sz },
    { o: P(-sx / 2, 0, 0), u: Dv(0, 1), n: Dv(-1, 0), w: sz },
  ]
  for (const face of faces) {
    const f: Frame = { o: face.o, u: face.u, v: UP, n: face.n }
    const hw = face.w / 2
    for (const [y0, y1] of [[5.2, 7.6], [10.6, 13.2]] as const) {
      ctx.card.card([[-hw + 0.8, y0 - 0.35], [hw - 0.8, y0 - 0.35], [hw - 0.8, y1 + 0.35], [-hw + 0.8, y1 + 0.35]], [], f, 0.02, 0.12, shade(PAPER.bluegrey, 0.18), { back: false })
      asRole(ctx, 'glass', () => ctx.card.card([[-hw + 1.1, y0], [hw - 1.1, y0], [hw - 1.1, y1], [-hw + 1.1, y1]], [], f, 0.12, 0.2, PAPER.window, { back: false, pattern: PAT.GLASS }), GLOW.FX)
    }
    ctx.card.card([[-hw - 0.2, sy - 0.8], [hw + 0.2, sy - 0.8], [hw + 0.2, sy + 0.4], [-hw - 0.2, sy + 0.4]], [], f, 0.02, 0.25, PAPER.rib, { back: shade(PAPER.rib, -0.3) })
  }
}

