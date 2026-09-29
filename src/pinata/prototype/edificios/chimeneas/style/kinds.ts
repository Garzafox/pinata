// PROTOTYPE — the chimneys' styler: every part of the blueprint laid in Horno 3 L's tile-mosaic paper (the kit's Sheet
// and mosaic), in a variant's palette (./papers). The pattern is L's (part → kind styler → papers → one sheet, one
// mesh): vessels split at their bands into painted courses with proud hoops; the brick chimneys with steel angles up
// their arrises, iron hoops and blind arches (the plinths' and the capitals', 6 cm proud of their faces so they never
// z-fight from afar); the steel stacks' galleries with a deep fascia and L's rails; the ladders as stiles, a rung strip
// and an open cage; the tripod's spiral stair as a helical run of treads with an outer handrail; pipes with flanges.
// Every face is tagged for the landmark effects with its part's index and its role.
import { piecesOf } from '../../kit/massing'
import type { Paint } from '../../kit/paint'
import type { Part, V3, Vessel } from '../../kit/parts'
import { type Sheet, add, cross, lerp, mul, norm, sub } from '../../kit/sheet'
import { ARCHES, STAIR_R, TRI, bofAxis, stairTurn } from '../blueprint'
import type { Options, Palette } from './papers'

const TAU = Math.PI * 2
/** how far a decal stands off its face (nearer than ~4 cm they z-fight from across the park) */
const PROUD = 0.06

interface Ctx {
  sheet: Sheet
  P: Palette
  o: Options
}

/** lay a massing piece list, painting piece i with papers[i] (the last repeats) */
function pieces(c: Ctx, p: Part, papers: Paint[]) {
  piecesOf(p).forEach((piece, i) => c.sheet.role(piece.role).use(papers[Math.min(i, papers.length - 1)]!).geometry(piece.geometry))
  c.sheet.role(p.role)
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

interface Look {
  cuts?: number[]
  paintAt: (y: number, top: boolean) => Paint
  /** proud hoops at the bands: the paper, how tall and how proud, and which bands (every n-th) */
  hoop?: { paint: Paint; h: number; out: number; every?: number }
}

const key = (id: string) => id.split('-')[0]!

function look(c: Ctx, p: Vessel): Look {
  const { P, o } = c
  const id = p.id
  const k = key(id)
  const brick = k === 'bw' ? P.brickBW : P.brick
  const ptop = p.profile[p.profile.length - 1]![1]
  if (id.endsWith('-plinth')) return { paintAt: (_y, top) => (top ? P.brickShade : brick) }
  if (id.endsWith('-shaft')) return { paintAt: (y, top) => (top || y > ptop - 0.5 ? P.brickShade : brick), hoop: { paint: P.hoop, h: 0.2, out: 0.07, every: o.hoopEvery } }
  if (id.endsWith('-stack') && p.role === 'steel' && !id.startsWith('stove'))
    return { cuts: k === 'm46' ? [12] : [], paintAt: (y) => (k === 'm46' && y < 12 ? P.steelLow : P.steel), hoop: { paint: P.band, h: 0.5, out: 0.16 } }
  if (id.endsWith('-cap') && !id.startsWith('bof')) return { paintAt: () => P.cap }
  if (id.startsWith('bof-flue')) return { paintAt: (_y, top) => (top ? P.rustBand : p.role === 'steel' ? P.black : P.rust), hoop: { paint: p.role === 'steel' ? P.black : P.rustBand, h: 0.6, out: 0.18 } }
  if (id.startsWith('bof-cap') || id === 'bof-mast') return { paintAt: () => P.burner }
  if (/^stove-\d$/.test(id)) return { cuts: [1.2, 26], paintAt: (y) => (y < 1.2 ? P.stoveBase : y > 26 ? P.dome : P.stove), hoop: { paint: P.stoveBase, h: 0.5, out: 0.16 } }
  if (id.startsWith('stove')) return { paintAt: () => P.stove, hoop: { paint: P.stoveBase, h: 0.4, out: 0.12 } }
  if (id === 'shell') return { cuts: [3.2], paintAt: (y, top) => (top ? P.rustBand : y < 3.2 ? P.hearth : y < 5.4 ? P.rustBand : P.shell), hoop: { paint: P.rustBand, h: 0.5, out: 0.16 } }
  if (id === 'water-tower-base') return { paintAt: () => P.stone }
  if (id === 'water-tower-tank') return { paintAt: (_y, top) => (top ? P.band : P.tank), hoop: { paint: P.band, h: 0.3, out: 0.1 } }
  return { paintAt: () => (p.role === 'rust' ? P.rust : P.steel) }
}

/** the profile with extra points at the cuts */
function cutProfile(profile: [number, number][], cuts: number[]): [number, number][] {
  const out: [number, number][] = [profile[0]!]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    for (const cy of cuts) if (cy > Math.min(y0, y1) + 0.05 && cy < Math.max(y0, y1) - 0.05) out.push([r0 + ((r1 - r0) * (cy - y0)) / (y1 - y0), cy])
    out.push([r1, y1])
  }
  return out
}

/** the radius at height y (the first run that spans it) */
function radiusAt(profile: [number, number][], y: number) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return profile[0]![0]
}

function vessel(c: Ctx, p: Vessel) {
  const L = look(c, p)
  // a laid-over one (the tripod's leaning legs, the flue stubs) takes the massing's own turned geometry
  if (p.axis) {
    const body = L.paintAt(1, false)
    return pieces(c, p, [body, L.hoop?.paint ?? body])
  }
  const { sheet } = c
  const n = p.sides ?? 16
  const yaw = p.yaw ?? 0
  const prof = cutProfile(p.profile, L.cuts ?? [])
  const at = (r: number, y: number, k: number): V3 => {
    const a = (k / n) * TAU + yaw
    return [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]
  }
  const topY = prof[prof.length - 1]![1]
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1]!
    const [r1, y1] = prof[i]!
    if (r0 < 0.01 && r1 < 0.01) continue
    const nr = y1 - y0
    const ny = -(r1 - r0)
    sheet.use(L.paintAt((y0 + y1) / 2, Math.abs(y1 - y0) < Math.abs(r1 - r0) && y1 >= topY - 1.2))
    for (let k = 0; k < n; k++) {
      const am = ((k + 0.5) / n) * TAU + yaw
      const out: V3 = [Math.sin(am) * nr, ny, Math.cos(am) * nr]
      const q = [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]
      if (r0 < 0.01) sheet.face([q[0]!, q[2]!, q[3]!], out)
      else if (r1 < 0.01) sheet.face([q[0]!, q[1]!, q[2]!], out)
      else sheet.face(q, out)
    }
  }
  // proud hoops at the bands: an outer face and its lips (the octagon's corners stay on its arrises)
  if (L.hoop && p.bands) {
    const { paint, h, out: o, every = 1 } = L.hoop
    sheet.use(paint)
    p.bands.forEach((b, i) => {
      if ((i + 1) % every) return
      // a flat-sided vessel's hoop sits on its flats: its corners go out by the polygon's own factor
      const r = radiusAt(p.profile, b) + o / Math.cos(Math.PI / n)
      const ri = r - o / Math.cos(Math.PI / n) - 0.02
      for (let k = 0; k < n; k++) {
        const am = ((k + 0.5) / n) * TAU + yaw
        const out: V3 = [Math.sin(am), 0, Math.cos(am)]
        sheet.face([at(r, b - h / 2, k), at(r, b - h / 2, k + 1), at(r, b + h / 2, k + 1), at(r, b + h / 2, k)], out)
        sheet.face([at(ri, b + h / 2, k), at(ri, b + h / 2, k + 1), at(r, b + h / 2, k + 1), at(r, b + h / 2, k)], [0, 1, 0])
        sheet.face([at(ri, b - h / 2, k), at(ri, b - h / 2, k + 1), at(r, b - h / 2, k + 1), at(r, b - h / 2, k)], [0, -1, 0])
      }
    })
  }
  if (p.id.endsWith('-shaft')) brickShaft(c, p)
  if (p.id.endsWith('-plinth')) plinthArches(c, p)
}

/** the brick shaft's steel angles up its arrises, and the capital's blind arches */
function brickShaft(c: Ctx, p: Vessel) {
  const { sheet, P, o } = c
  const n = p.sides ?? 8
  const yaw = p.yaw ?? 0
  const pr = p.profile
  const [r0] = pr[0]!
  const [r1, ys] = pr[1]!
  const at = (r: number, y: number, a: number): V3 => [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]
  if (o.angles) {
    sheet.use(key(p.id) === 'bw' ? P.angleBW : P.angle40)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + yaw
      const tangent: V3 = [Math.cos(a), 0, -Math.sin(a)]
      sheet.bar(at(r0 + 0.05, 0.3, a), at(r1 + 0.05, ys - 0.05, a), 0.2, 0.2, tangent)
    }
  }
  if (!o.arches) return
  // the capital: from the flare's top (pr[3]) to under the cornice (pr[4]); one blind arch per face
  const [rc, y0] = pr[3]!
  const [, y1] = pr[4]!
  const apo = rc * Math.cos(Math.PI / n) + PROUD
  const fw = 2 * rc * Math.sin(Math.PI / n)
  const w = fw * 0.56
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * TAU + yaw
    const out: V3 = [Math.sin(a), 0, Math.cos(a)]
    const side: V3 = [Math.cos(a), 0, -Math.sin(a)]
    const base = add(p.at, out, apo)
    archFace(c, base, side, out, y0 + 0.35, Math.max(y0 + 0.9, y1 - 0.3 - w / 2), w, P.brickShade)
  }
}

/** a round-headed arch on a face: from y0 up to the spring at ys, `w` wide, centred on `base` (its foot) */
function archFace(c: Ctx, base: V3, side: V3, out: V3, y0: number, ys: number, w: number, paint: Paint) {
  const P2 = (u: number, y: number): V3 => [base[0] + side[0] * u, y, base[2] + side[2] * u]
  const pts: V3[] = [P2(-w / 2, y0), P2(w / 2, y0)]
  const segs = 8
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI
    pts.push(P2((w / 2) * Math.cos(t), ys + (w / 2) * Math.sin(t)))
  }
  c.sheet.use(paint).face(pts, out)
}

/** the plinth's blind arches, each in a lighter surround (the user's photos 3, 8, 10) */
function plinthArches(c: Ctx, p: Vessel) {
  if (!c.o.arches) return
  const dirs = ARCHES[key(p.id)] ?? []
  const R = p.profile[0]![0]
  const w = R * Math.SQRT2
  const h = p.profile[1]![1]
  for (const [dx, dz] of dirs) {
    const out: V3 = [dx, 0, dz]
    const side: V3 = [dz, 0, -dx]
    const aw = w * 0.46
    const spring = h * 0.62
    archFace(c, add(p.at, out, w / 2 + PROUD), side, out, 0.35, spring, aw + 0.5, c.P.brickTrim)
    archFace(c, add(p.at, out, w / 2 + PROUD * 2), side, out, 0.6, spring, aw, c.P.brickShade)
  }
}

// ── galleries, ladders, stairs ────────────────────────────────────────────────────────────────────────────────────

function deck(c: Ctx, p: Extract<Part, { kind: 'deck' }>) {
  const { sheet, P } = c
  if (p.role === 'green') return pieces(c, p, [P.green])
  pieces(c, p, [P.deck, P.rail])
  // the deep fascia under the rim
  sheet.use(P.fascia)
  const y0 = p.y - p.thick
  const y1 = y0 - 0.45
  const n = p.outline.length
  let cx = 0
  let cz = 0
  for (const [x, z] of p.outline) (cx += x / n), (cz += z / n)
  for (let i = 0; i < n; i++) {
    const [x0, z0] = p.outline[i]!
    const [x1, z1] = p.outline[(i + 1) % n]!
    sheet.face([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [(x0 + x1) / 2 - cx, 0, (z0 + z1) / 2 - cz])
  }
}

/** a caged ladder: two stiles, a strip of rungs between them, and (with the option) an open cage of hoops on two
 *  uprights, from 2.5 m up */
function ladder(c: Ctx, p: Extract<Part, { kind: 'truss' }>) {
  const { sheet, P, o } = c
  const yaw = p.yaw ?? 0
  // the width runs round the shaft (the blueprint's yaw); away from the shaft is along × width
  const w: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ax = norm(sub(p.to, p.from))
  const out = norm(cross(ax, w))
  const half = p.width / 2 - 0.05
  sheet.use(P.rail)
  for (const s of [-1, 1]) sheet.bar(add(p.from, w, s * half), add(p.to, w, s * half), 0.08, 0.1, out)
  const a0 = add(p.from, w, -half)
  const a1 = add(p.from, w, half)
  const b0 = add(p.to, w, -half)
  const b1 = add(p.to, w, half)
  sheet.use(P.ladder).face([a0, a1, b1, b0], out)
  sheet.face([a0, a1, b1, b0], mul(out, -1))
  const L = Math.hypot(...sub(p.to, p.from))
  if (!o.cage || L < 4) return
  // the cage: a half hoop round the climber every `o.cage` m, on two uprights at its back
  const rc = 0.42
  const hoop = (y: number) => {
    const c0 = add(add(p.from, ax, y), out, 0.1)
    return [-1, -0.4, 0.4, 1].map((t) => add(add(c0, w, Math.sin((t * Math.PI) / 2) * rc), out, Math.cos((t * Math.PI) / 2) * rc))
  }
  sheet.use(P.rail)
  const start = 2.5
  for (let y = start; y <= L - 0.3; y += o.cage) {
    const r = hoop(y)
    for (let i = 1; i < r.length; i++) sheet.bar(r[i - 1]!, r[i]!, 0.06, 0.06, ax)
  }
  const r0 = hoop(start)
  const r1 = hoop(L - 0.3)
  for (const i of [1, 2]) sheet.bar(r0[i]!, r1[i]!, 0.06, 0.06, out)
}

/** the tripod's spiral stair: a helical run of treads round the west leg and an outer handrail on posts */
function spiral(c: Ctx) {
  const { sheet, P } = c
  const ri = TRI.r + 0.05
  const ro = STAIR_R * 2 - ri
  const pt = (y: number, r: number): V3 => {
    const [x, z] = bofAxis(0, y)
    const a = stairTurn(y)
    return [x + r * Math.cos(a), y, z + r * Math.sin(a)]
  }
  const step = 1.2
  sheet.use(P.stair)
  for (let y = 1; y < 72; y += step) {
    const y1 = Math.min(72, y + step)
    const q = [pt(y, ri), pt(y, ro), pt(y1, ro), pt(y1, ri)]
    sheet.face(q, [0, 1, 0])
    sheet.face([q[0]!, q[1]!, q[2]!, q[3]!].map((v) => add(v, [0, -0.12, 0])), [0, -1, 0])
    // the outer stringer's face
    sheet.face([q[1]!, q[2]!, add(q[2]!, [0, -0.3, 0]), add(q[1]!, [0, -0.3, 0])], sub(q[1]!, pt(y, 0)))
  }
  sheet.use(P.rail)
  for (let y = 1; y < 72; y += step * 2) {
    const y1 = Math.min(72, y + step * 2)
    sheet.bar(add(pt(y, ro - 0.05), [0, 1.0, 0]), add(pt(y1, ro - 0.05), [0, 1.0, 0]), 0.07, 0.07)
    sheet.bar(pt(y, ro - 0.05), add(pt(y, ro - 0.05), [0, 1.0, 0]), 0.06, 0.06)
  }
}

// ── pipes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function pipe(c: Ctx, p: Extract<Part, { kind: 'pipe' }>) {
  const { sheet, P } = c
  if (p.id === 'bof-stair') return spiral(c)
  const body = p.role === 'rust' ? P.shell : P.pipe
  pieces(c, p, [body])
  if (p.r < 0.4) return
  // flanges at the joints and every ~7 m along the runs
  sheet.use(P.flange)
  const pts = p.closed ? [...p.points, p.points[0]!] : p.points
  const R = p.r * 1.14
  const flange = (q: V3, dir: V3) => {
    const d = norm(dir)
    let u = norm([d[2], 0, -d[0]])
    if (Math.abs(d[1]) > 0.98) u = [1, 0, 0]
    const v = norm(cross(d, u))
    const m = 10
    const ring = (o: number) => Array.from({ length: m }, (_, k) => add(add(q, d, o), add(mul(u, Math.cos((k / m) * TAU) * R), mul(v, Math.sin((k / m) * TAU) * R))))
    const a = ring(-0.2)
    const b = ring(0.2)
    for (let k = 0; k < m; k++) {
      const j = (k + 1) % m
      sheet.face([a[k]!, a[j]!, b[j]!, b[k]!], sub(lerp(a[k]!, b[j]!, 0.5), q))
    }
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const d = sub(b, a)
    const count = Math.floor(Math.hypot(...d) / 7)
    for (let k = 1; k <= count; k++) flange(lerp(a, b, k / (count + 1)), d)
  }
  if (!p.closed) for (let i = 1; i < pts.length - 1; i++) flange(pts[i]!, sub(pts[i + 1]!, pts[i - 1]!))
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(c: Ctx, p: Part) {
  const { P } = c
  switch (p.kind) {
    case 'vessel':
      return vessel(c, p)
    case 'deck':
      return deck(c, p)
    case 'truss':
      return p.id.endsWith('-ladder') ? ladder(c, p) : pieces(c, p, [P.frame])
    case 'beam':
      return pieces(c, p, [p.role === 'rust' ? P.rust : P.frame])
    case 'pipe':
      return pipe(c, p)
    case 'box':
      return pieces(c, p, [P.pad])
    case 'wall':
      return pieces(c, p, [P.wall])
    default:
      return pieces(c, p, [P.steel])
  }
}

/** lay one part (PARTS[index]) onto the sheet in the palette, every face tagged with the part's index and its role */
export function stylePart(sheet: Sheet, P: Palette, o: Options, p: Part, index: number) {
  sheet.tag(index, p.role)
  style({ sheet, P, o }, p)
}

