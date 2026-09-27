// PROTOTYPE — variant M's surroundings, in F's spirit and all within the blueprint's P7–P8 ground and its edges: sand
// paths of cut paper on a darker kerb round the green roof and out of the plazas, drifts of other greens layered on
// the green roof, planters with die-cut trees, timber benches, paper-lantern lamp posts, and strings of papel picado
// between the lamps in front of the entrance. Everything stands on the ground or the plaza; nothing floats.
// None of it is in the blueprint, so for the landmark effects (../../../fx) each piece borrows a part's index (Hosts):
// the flat things (paths, benches, the green roof's drifts) the ground they lie on, so they come up with it; the tall
// things (planters with their trees, lamps, papel picado) the nearest part standing on the ground there, since a 7 m
// tree tagged with the plaza would make the plaza a standing part (it'd rise with the decks, twist, and fold up in
// the pop-up). They take no stage light (glow OFF); the lanterns are lit by M's own paper (./paper.ts).
import { type Part, planeY } from '../../blueprint'
import { type Ctx, tagAs } from './kinds'
import { PAPER } from './looks'
import { GLOW, PAT, type P2, type Sheet, UP, type V3, add, cross, len, mul, norm, shade, sub } from './sheet'

/** the parts the surroundings borrow indices from, by what's at a point on the ground */
class Hosts {
  /** each part's footprint: the xz box of its vertices below 1.5 m */
  private foot: { x0: number; z0: number; x1: number; z1: number }[]
  constructor(
    ctx: Ctx,
    private parts: Part[],
  ) {
    this.foot = parts.map(() => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }))
    for (const sh of [ctx.card, ctx.sheet]) {
      for (let i = 0; i < sh.parts.length; i++) {
        const f = this.foot[sh.parts[i]!]
        if (!f || sh.pos[i * 3 + 1]! > 1.5) continue
        const x = sh.pos[i * 3]!
        const z = sh.pos[i * 3 + 2]!
        f.x0 = Math.min(f.x0, x)
        f.x1 = Math.max(f.x1, x)
        f.z0 = Math.min(f.z0, z)
        f.z1 = Math.max(f.z1, z)
      }
    }
  }
  private nearest(x: number, z: number, keep: (p: Part) => boolean) {
    let best = -1
    let bd = Infinity
    this.parts.forEach((p, i) => {
      const f = this.foot[i]!
      if (!keep(p) || f.x0 > f.x1) return
      const d = Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1))
      if (d < bd) [best, bd] = [i, d]
    })
    return best
  }
  /** the ground a flat thing lies on: the plazas or the green roof */
  ground(x: number, z: number) {
    return this.nearest(x, z, (p) => (p.kind === 'deck' && p.role === 'concrete') || p.kind === 'slope')
  }
  /** the nearest part standing on the ground (not a deck, the sign or the flags) */
  standing(x: number, z: number) {
    return this.nearest(x, z, (p) => p.kind !== 'deck' && p.kind !== 'sign' && p.kind !== 'flags')
  }
}

/** a smooth curve through the points (Catmull-Rom), `per` samples per span */
function smooth(pts: P2[], per = 6): P2[] {
  const out: P2[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!
    for (let k = 0; k < per; k++) {
      const t = k / per
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1]!)
  return out
}

/** a ribbon of paper along a centreline: its outline (left side out, right side back) */
function ribbon(line: P2[], w: number): P2[] {
  const left: P2[] = []
  const right: P2[] = []
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)]!
    const b = line[Math.min(line.length - 1, i + 1)]!
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    const nx = -dz / l
    const nz = dx / l
    const [x, z] = line[i]!
    left.push([x + nx * w / 2, z + nz * w / 2])
    right.push([x - nx * w / 2, z - nz * w / 2])
  }
  return [...left, ...right.reverse()]
}

const flat = (y: number) => ({ o: [0, y, 0] as V3, u: [1, 0, 0] as V3, v: [0, 0, 1] as V3, n: [0, 1, 0] as V3 })

/** the paths, as control points (x, z); each starts under a plaza's edge */
const PATHS: P2[][] = [
  // round the green roof's west foot, from the plaza to the hall's north gable
  [[-58, 50], [-70, 44], [-79, 30], [-83, 8], [-81, -18], [-74, -40], [-62, -57], [-46, -67], [-30, -70]],
  // north out of the east plaza
  [[55, -44], [56, -56], [50, -66], [38, -72]],
  // south off the plaza
  [[-24, 58], [-25, 66], [-32, 74]],
  // east off the plaza, past the stair tower's plaza
  [[46, 50], [58, 52], [70, 48]],
]

function paths(ctx: Ctx, hosts: Hosts) {
  const card = ctx.card
  for (const pts of PATHS) {
    const line = smooth(pts, 6)
    const [mx, mz] = line[Math.floor(line.length / 2)]!
    tagAs(ctx, hosts.ground(mx, mz), 'concrete', GLOW.OFF)
    card.card(ribbon(line, 4.6), [], flat(0.05), -0.05, 0, PAPER.kerb, { back: false, edge: false })
    card.card(ribbon(line, 3.4), [], flat(0.1), -0.05, 0, PAPER.path, { back: false, edge: shade(PAPER.path, -0.2), pattern: PAT.GRAVEL })
  }
}

/** points along the paths, every `step` metres, pushed `off` to one side (for the lamps) */
function alongPaths(step: number, off: number): V3[] {
  const out: V3[] = []
  for (const pts of PATHS) {
    const line = smooth(pts, 6)
    let acc = step * 0.6
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!
      const b = line[i]!
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      acc += l
      if (acc < step) continue
      acc = 0
      const nx = -(b[1] - a[1]) / l
      const nz = (b[0] - a[0]) / l
      out.push([b[0] + nx * off, 0, b[1] + nz * off])
    }
  }
  return out
}

// ── the furniture ────────────────────────────────────────────────────────────────────────────────────────────────────

/** where M's lanterns hang (./paper.ts lights the paving round them) */
export const LANTERNS: V3[] = []

/** a paper-lantern lamp post: a dark post, a pale lantern under a dark cap; returns the lantern's hook point */
function lamp(ctx: Ctx, hosts: Hosts, at: V3, h = 5): V3 {
  tagAs(ctx, hosts.standing(at[0], at[2]), 'steel', GLOW.OFF)
  ctx.card.box(at, [0.5, 0.25, 0.5], 0, PAPER.concreteDark)
  ctx.card.bar(add(at, [0, 0.25, 0]), add(at, [0, h, 0]), [1, 0, 0], 0.16, 0.16, PAPER.lampPost, false)
  ctx.card.as(ctx.card.role, () => ctx.card.lathe(add(at, [0, h - 0.1, 0]), [[0.26, 0], [0.34, 0.25], [0.34, 0.75], [0.26, 0.95]], 8, 0.2, () => PAPER.lamp), GLOW.LANTERN)
  LANTERNS.push(add(at, [0, h + 0.35, 0]))
  ctx.card.lathe(add(at, [0, h + 0.85, 0]), [[0.5, 0], [0.12, 0.4], [0, 0.45]], 8, 0.2, () => PAPER.lampPost)
  return add(at, [0, h - 0.2, 0])
}

/** a timber bench on two concrete legs, yawed; its back to `yaw`'s −z side */
function bench(ctx: Ctx, hosts: Hosts, at: V3, yaw: number) {
  tagAs(ctx, hosts.ground(at[0], at[2]), 'concrete', GLOW.OFF)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const P = (x: number, z: number): V3 => [at[0] + x * c + z * s, at[1], at[2] - x * s + z * c]
  for (const x of [-0.8, 0.8]) ctx.card.box(P(x, 0), [0.14, 0.42, 0.5], yaw, PAPER.concreteDark)
  ctx.card.box(add(P(0, 0), [0, 0.42, 0]), [2.1, 0.08, 0.56], yaw, PAPER.timber, shade(PAPER.timber, 0.12))
  ctx.card.box(add(P(0, -0.26), [0, 0.5, 0]), [2.1, 0.45, 0.07], yaw, shade(PAPER.timber, -0.08))
}

/** a die-cut tree: two crossed cards of a scalloped crown on a trunk strip */
function tree(ctx: Ctx, at: V3, h: number, k: number) {
  const r = h * 0.3
  const cy = h - r
  const crown: P2[] = []
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const rr = r * (i % 2 ? 0.86 : 1.05)
    crown.push([rr * Math.cos(a), cy + rr * Math.sin(a) * 1.08])
  }
  const leaf = PAPER.leaf[k % PAPER.leaf.length]!
  tagAs(ctx, ctx.card.part, 'green', GLOW.OFF)
  for (const [j, ang] of [0.3 + k, 0.3 + k + Math.PI / 2].entries()) {
    const u: V3 = [Math.cos(ang), 0, Math.sin(ang)]
    const f = { o: at, u, v: UP, n: cross(u, UP) }
    ctx.sheet.card([[-0.12, 0], [0.12, 0], [0.08, cy], [-0.08, cy]], [], f, 0, 0, PAPER.trunk, { back: false, edge: false })
    ctx.sheet.card(crown, [], f, 0, 0, shade(leaf, j ? -0.08 : 0), { back: false, edge: false })
  }
}

/** a concrete planter with a green top and a tree */
function planter(ctx: Ctx, hosts: Hosts, at: V3, yaw: number, k: number) {
  tagAs(ctx, hosts.standing(at[0], at[2]), 'concrete', GLOW.OFF)
  ctx.card.box(at, [4, 0.6, 1.6], yaw, PAPER.concreteDark, PAPER.concrete)
  ctx.card.box(add(at, [0, 0.6, 0]), [3.6, 0.06, 1.2], yaw, PAPER.green[1]!, PAPER.green[1]!)
  tree(ctx, add(at, [0, 0.66, 0]), 5 + (k % 3) * 0.8, k)
}

/** a string of papel picado, sagging from a to b: a cord and little pennants (catching the lanterns' light at night;
 *  tagged like the lamp it hangs from) */
function festoon(sheet: Sheet, a: V3, b: V3, sag: number, k0: number) {
  sheet.glow = GLOW.CATCH
  const L = len(sub(b, a))
  const n = Math.max(3, Math.round(L / 0.9))
  const along = norm(sub(b, a))
  const at = (t: number): V3 => add(add(a, mul(sub(b, a), t)), [0, -sag * 4 * t * (1 - t), 0])
  for (let i = 0; i < n; i++) {
    const p = at(i / n)
    const q = at((i + 1) / n)
    sheet.strip(p, q, UP, 0.05, PAPER.lampPost)
    const m = at((i + 0.5) / n)
    const c = PAPER.fiesta[(i + k0) % PAPER.fiesta.length]!
    const w = 0.34
    const i0 = sheet.pos.length / 3
    const nrm = cross(along, UP)
    sheet.vert(add(m, mul(along, -w)), nrm, c)
    sheet.vert(add(m, mul(along, w)), nrm, c)
    sheet.vert(add(m, [0, -0.55, 0]), nrm, c)
    sheet.tri(i0, i0 + 1, i0 + 2, nrm)
  }
}

// ── the green roof's drifts ──────────────────────────────────────────────────────────────────────────────────────────

function inside(pt: P2, poly: P2[]) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    if (zi > pt[1] !== zj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}
function segDist(p: P2, a: P2, b: P2) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)
}

function drifts(ctx: Ctx, slope: Extract<Part, { kind: 'slope' }>, part: number) {
  tagAs(ctx, part, 'green')
  const Y = (x: number, z: number) => Math.max(0.05, planeY(slope.plane, x, z))
  // the room a drift has at a point: to the outline's edges and to the holes' rims
  const room = (p: P2) => {
    if (!inside(p, slope.outline)) return 0
    let d = Infinity
    for (let i = 0; i < slope.outline.length; i++) d = Math.min(d, segDist(p, slope.outline[i]!, slope.outline[(i + 1) % slope.outline.length]!))
    for (const h of slope.holes) d = Math.min(d, Math.hypot(p[0] - h.at[0], p[1] - h.at[1]) - h.r)
    return d
  }
  const nrm = (() => {
    const [a, b, c] = slope.plane
    const n = norm(cross(sub(b as V3, a as V3), sub(c as V3, a as V3)))
    return n[1] < 0 ? mul(n, -1) : n
  })()
  // bands of other grasses fanning down the slope from the hall's west wall (the site plan's stripes): each a ribbon
  // sampled out from the wall, kept only where it has room, laid as a thin card on the slope
  const [w0, w1] = [slope.outline[0]!, slope.outline[1]!]
  const along: P2 = [(w1[0] - w0[0]) / Math.hypot(w1[0] - w0[0], w1[1] - w0[1]), (w1[1] - w0[1]) / Math.hypot(w1[0] - w0[0], w1[1] - w0[1])]
  const outward: P2 = [-along[1], along[0]]
  const mid: P2 = [(w0[0] + w1[0]) / 2, (w0[1] + w1[1]) / 2]
  const c0 = centroidOf(slope.outline)
  const out: P2 = (c0[0] - mid[0]) * outward[0] + (c0[1] - mid[1]) * outward[1] > 0 ? outward : [-outward[0], -outward[1]]
  const L = Math.hypot(w1[0] - w0[0], w1[1] - w0[1])
  const N = 9
  for (let k = 0; k < N; k++) {
    const t = (k + 0.5) / N
    const fan = (t - 0.5) * 0.9
    const dir: P2 = [out[0] * Math.cos(fan) - out[1] * Math.sin(fan), out[0] * Math.sin(fan) + out[1] * Math.cos(fan)]
    const w = 2.6 + (k % 3) * 0.8
    const start: P2 = [w0[0] + along[0] * L * t + out[0] * 1.5, w0[1] + along[1] * L * t + out[1] * 1.5]
    // the longest run of samples with room for the band
    let best: P2[] = []
    let run: P2[] = []
    for (let s = 0; s <= 60; s += 1.5) {
      const bend = 0.12 * Math.sin(s * 0.08 + k)
      const p: P2 = [start[0] + (dir[0] - dir[1] * bend) * s, start[1] + (dir[1] + dir[0] * bend) * s]
      if (room(p) > w / 2 + 0.8) run.push(p)
      else {
        if (run.length > best.length) best = run
        run = []
      }
    }
    if (run.length > best.length) best = run
    if (best.length < 5) continue
    // a ribbon, tapering at both ends
    const left: P2[] = []
    const right: P2[] = []
    best.forEach((p, i) => {
      const q = best[Math.min(best.length - 1, i + 1)]!
      const o = best[Math.max(0, i - 1)]!
      const dx = q[0] - o[0]
      const dz = q[1] - o[1]
      const l = Math.hypot(dx, dz) || 1
      const u = i / (best.length - 1)
      const hw = (w / 2) * Math.min(1, u * 4, (1 - u) * 4 + 0.15)
      left.push([p[0] - (dz / l) * hw, p[1] + (dx / l) * hw])
      right.push([p[0] + (dz / l) * hw, p[1] - (dx / l) * hw])
    })
    const pts = [...left, ...right.reverse()]
    const [x, z] = best[Math.floor(best.length / 2)]!
    const o: V3 = [x, Y(x, z) + 0.06, z]
    const u = norm(cross(nrm, [0, 0, 1]))
    const v = cross(nrm, u)
    const det = u[0] * v[2] - u[2] * v[0]
    const local = pts.map(([px, pz]): P2 => {
      const dx = px - x
      const dz = pz - z
      return [(dx * v[2] - dz * v[0]) / det, (u[0] * dz - u[2] * dx) / det]
    })
    const c = k % 2 ? PAPER.green[2]! : PAPER.green[1]!
    ctx.card.card(local, [], { o, u, v, n: nrm }, -0.05, 0, c, { back: false, pattern: PAT.PLANTING })
  }
}

const centroidOf = (pts: P2[]): P2 => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]

// ── all of it ────────────────────────────────────────────────────────────────────────────────────────────────────────

export function surroundings(ctx: Ctx, parts: Part[]) {
  const hosts = new Hosts(ctx, parts)
  LANTERNS.length = 0
  paths(ctx, hosts)
  const si = parts.findIndex((p) => p.kind === 'slope')
  const slope = parts[si]
  if (slope?.kind === 'slope') drifts(ctx, slope, si)
  // the plaza's south edge: planters with trees, benches before them, lamps between
  const PY = 0.12
  ;[-58, -40, -22, -4, 14, 32].forEach((x, k) => {
    planter(ctx, hosts, [x, PY, 57.4], 0, k)
    bench(ctx, hosts, [x, PY, 55.2], 0)
    lamp(ctx, hosts, [x + 9, PY, 58.6])
  })
  // the east plaza: planters and lamps down its east and west sides, benches facing the lone truss
  ;[-40, -20, 0, 20].forEach((z, k) => {
    planter(ctx, hosts, [61, PY, z], Math.PI / 2, k + 2)
    bench(ctx, hosts, [59.2, PY, z + 5], -Math.PI / 2)
    lamp(ctx, hosts, [48.6, PY, z + 5])
  })
  // lamps along the paths, off their sides
  for (const p of alongPaths(20, 3.2)) lamp(ctx, hosts, p, 4.4)
  // before the entrance, either side of the sign and the banners: papel picado strung from a lamp at the facade to
  // the plaza's south row of lamps, and a pair of benches
  // (the west lamp between the two pergolas, the east one clear of the boulders by the entrance's corner)
  festoon(ctx.sheet, lamp(ctx, hosts, [-53.25, PY, 41.2], 5.4), [-49, PY + 4.8, 58.6], 0.9, 0)
  festoon(ctx.sheet, lamp(ctx, hosts, [-20.5, PY, 38.8], 5.4), [-13, PY + 4.8, 58.6], 0.9, 3)
  bench(ctx, hosts, [-42, PY, 43.2], Math.PI)
  bench(ctx, hosts, [-29.5, PY, 43.2], Math.PI)
  // benches beside the boulders
  bench(ctx, hosts, [-22, PY, 49.5], Math.PI / 2)
}

