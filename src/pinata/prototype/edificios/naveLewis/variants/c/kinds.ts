// PROTOTYPE — Nave Lewis C's per-kind cut-paper builders: one function per blueprint kind (the kit's KINDS map), each
// switching on the part's id family to pick its papers and its construction. Closed things go into `card` (thick cut
// card, front faces, pale cut edges), thin things into `sheet` (single sheets, both sides), glass into `glass`, the
// Domo's and the tubes' mirror steel into `foil`. Every vertex is tagged with its part's index and its role (a window
// band 'glass', a rail 'accent'), so the landmark effects' rise, pop-up and night work on it. The reusable piece for the
// building skill is the map at the end (KINDS_C) with its helpers: slab (a roof sheet with cut edges), hall (a shed in
// panels over a dark interior, proud pale gables on the outside ends), glassBox (glass with a dark backing), crown (a
// perforated mesh band with W braces), pillar (a chamfered stone post), ring, continent, capsule, shrub.
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { hallSection, planeY, vesselAxes } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Kind, type Part, ROLES, type Role, SIGN_DEPTH, memberAxes } from '../../../kit/parts'
import { signFace } from '../../../kit/sign'
import { N, UV } from '../../info'
import { PAPER } from './looks'
import { type CardOpts, type Frame, PAT, type P2, type Pattern, Sheet, UP, type V3, add, clipBand, cross, dot, edgeOf, hex, len, lerp3, mul, norm, shade, sub } from './sheet'

export interface Ctx {
  /** thick cut card, front faces */
  card: Sheet
  /** thin single sheets, both sides */
  sheet: Sheet
  /** the glass */
  glass: Sheet
  /** the Domo's and the tubes' mirror steel */
  foil: Sheet
  /** meshes with their own material (the sign's printed face) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
  /** every part, for the builders that look at a neighbour (a crown at its box, a column at its porch) */
  parts: Part[]
  /** posts already standing (the crowns' corner posts, shared by two runs) */
  posts: Set<string>
}

type Builder<K extends Kind> = (p: Extract<Part, { kind: K }>, ctx: Ctx) => void

/** each role's index in ROLES (aRole) */
const ROLE = Object.fromEntries(ROLES.map((r, i) => [r, i])) as Record<Role, number>

const sheetsOf = (ctx: Ctx) => [ctx.card, ctx.sheet, ctx.glass, ctx.foil]

/** what every sheet tags new vertices with: the part (its index in PARTS) and the role */
export function tagAs(ctx: Ctx, part: number, role: Role) {
  for (const s of sheetsOf(ctx)) {
    s.part = part
    s.role = ROLE[role]
  }
}

/** draws `fn` with every sheet's role switched: window bands in 'glass', rails in 'accent' */
function asRole(ctx: Ctx, role: Role, fn: () => void) {
  const prev = sheetsOf(ctx).map((s) => s.role)
  for (const s of sheetsOf(ctx)) s.role = ROLE[role]
  fn()
  sheetsOf(ctx).forEach((s, i) => (s.role = prev[i]!))
}

const byId = (ctx: Ctx, id: string) => ctx.parts.find((p) => p.id === id)
/** a direction in the nave's frame (u along it, v across it) → the world */
const dirN = (u: number, v: number): V3 => sub(N(u, 0, v), N(0, 0, 0))

// ── slabs: a roof sheet (or any flat card) on four corners, with a back and cut edges ─────────────────────────────

/**
 * A card on four corners (its top face), `thick` deep straight down: the face in `face` (and `pattern`), the back in
 * `back`, and a pale cut edge round it, except the edges `skip` names (0 = corners 0 → 1…): an eave under its fascia, a
 * ridge under its cap.
 */
function slab(sheet: Sheet, corners: V3[], thick: number, face: THREE.Color, opts: { back?: THREE.Color; edge?: THREE.Color; skip?: (i: number, a: V3, b: V3) => boolean; pattern?: Pattern } = {}) {
  let cs = corners
  if (cross(sub(cs[1]!, cs[0]!), sub(cs[3]!, cs[0]!))[1] < 0) cs = [cs[0]!, cs[3]!, cs[2]!, cs[1]!]
  const [c0, c1, c2, c3] = cs as [V3, V3, V3, V3]
  const down: V3 = [0, -thick, 0]
  sheet.with(opts.pattern ?? PAT.PLAIN, () => sheet.facet(c0, c1, c2, c3, face, UP))
  if (thick <= 1e-4) return
  sheet.facet(add(c0, down), add(c3, down), add(c2, down), add(c1, down), opts.back ?? PAPER.roofUnder, [0, -1, 0])
  const mid = mul(add(add(c0, c1), add(c2, c3)), 0.25)
  const edge = opts.edge ?? edgeOf(face)
  for (let i = 0; i < 4; i++) {
    const a = cs[i]!
    const b = cs[(i + 1) % 4]!
    if (opts.skip?.(i, a, b)) continue
    const out = sub(mul(add(a, b), 0.5), mid)
    sheet.facet(a, b, add(b, down), add(a, down), edge, [out[0], 0, out[2]])
  }
}

/** a vertical card face on a wall: (s, y) on the wall from `o` along the horizontal `u`, facing `n`, z0…z1 out */
const wallFrame = (o: V3, u: V3, n: V3): Frame => ({ o, u, v: UP, n })

// ── halls: sheds in panels over a dark interior ───────────────────────────────────────────────────────────────────

type HallPart = Extract<Part, { kind: 'hall' }>

function hallFrame(p: HallPart) {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  const base = p.base ?? 0
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, base + y, p.at[1] - x * s + z * c]
  const D = (x: number, y: number, z: number): V3 => [x * c + z * s, y, -x * s + z * c]
  return { W, D }
}

interface HallLook {
  /** a long wall's paper by its side (−1 the −x wall, +1 the +x) */
  wall: (side: number) => { color: THREE.Color; pattern: Pattern; band?: [number, number, THREE.Color, Pattern] }
  /** an end's paper by its end (−1 the −z end, +1 the +z) */
  end: (side: number) => 'outside' | 'inside'
  outside: THREE.Color
  outsidePattern: Pattern
  /** under this height an outside end is dark (the glass in front of it) */
  glazed: number
  roof: THREE.Color
}

const inside = PAPER.interior

function hallLook(p: HallPart): HallLook {
  const nave = /^nave-(\d+)$/.exec(p.id)
  if (nave) {
    const k = Number(nave[1])
    return {
      // the south wall (−x): glass below, the pale band to the eaves; the clerestory's face (+x) dark behind its glass
      wall: (s) => (s < 0 ? { color: inside, pattern: PAT.PLAIN, band: [7.08, p.eaves - 0.06, PAPER.pale, PAT.PANEL] } : { color: inside, pattern: PAT.PLAIN }),
      end: (s) => ((s < 0 && k === 1) || (s > 0 && k === 16) ? 'outside' : 'inside'),
      outside: PAPER.paleGable,
      outsidePattern: PAT.PANEL,
      glazed: 7.08,
      roof: PAPER.roofUnder,
    }
  }
  if (p.id === 'nave-aisle')
    return { wall: () => ({ color: inside, pattern: PAT.PLAIN }), end: () => 'outside', outside: PAPER.paleGable, outsidePattern: PAT.PANEL, glazed: 7.08, roof: PAPER.roofUnder }
  if (p.id === 'annex')
    return {
      wall: () => ({ color: PAPER.brick, pattern: PAT.BRICK, band: [0, 0.7, PAPER.granite, PAT.STONE] }),
      end: () => 'outside',
      outside: PAPER.brick,
      outsidePattern: PAT.BRICK,
      glazed: 0,
      roof: PAPER.roofUnder,
    }
  if (p.role === 'glass') return { wall: () => ({ color: inside, pattern: PAT.PLAIN }), end: () => 'outside', outside: inside, outsidePattern: PAT.PLAIN, glazed: 0, roof: PAPER.roofUnder }
  // Pabellón 2 and its porches: pale panels on a darker plinth
  return {
    wall: () => ({ color: PAPER.pale, pattern: PAT.PANEL, band: [0, 0.9, PAPER.plinth, PAT.PLAIN] }),
    end: () => 'outside',
    outside: PAPER.pale,
    outsidePattern: PAT.PANEL,
    glazed: 0,
    roof: PAPER.roofUnder,
  }
}

function hall(p: HallPart, ctx: Ctx) {
  const look = hallLook(p)
  const { W, D } = hallFrame(p)
  const sec = hallSection(p) as P2[]
  const L = p.length / 2
  const card = ctx.card
  // the long walls and the roof: every edge of the section, run along the length
  for (let i = 0; i < sec.length; i++) {
    const a = sec[i]!
    const b = sec[(i + 1) % sec.length]!
    if (a[1] < 1e-3 && b[1] < 1e-3) continue
    const n = norm(D(b[1] - a[1], -(b[0] - a[0]), 0))
    const vertical = Math.abs(b[0] - a[0]) < 1e-3
    if (!vertical) {
      card.quad(W(a[0], a[1], -L), W(b[0], b[1], -L), W(b[0], b[1], L), W(a[0], a[1], L), n, look.roof)
      continue
    }
    const side = Math.sign(a[0]) || 1
    const w = look.wall(side)
    card.with(w.pattern, () => card.quad(W(a[0], a[1], -L), W(b[0], b[1], -L), W(b[0], b[1], L), W(a[0], a[1], L), n, w.color))
    // a proud band of card (the pale panels over the glass, a plinth), its cut edges pale
    if (w.band) {
      const [y0, y1, c, pat] = w.band
      const top = Math.min(y1, Math.max(a[1], b[1]))
      const f = wallFrame(W(a[0], 0, 0), D(0, 0, -side), D(side, 0, 0))
      if (top > y0) card.card([[-L, y0], [L, y0], [L, top], [-L, top]], [], f, 0.02, 0.16, c, { back: false, pattern: pat })
    }
  }
  // the ends: the section, dark inside; an outside end pale above its glazing, a proud pale card on it
  for (const s of [-1, 1]) {
    const z = s * L
    const f = wallFrame(W(0, 0, z), D(s, 0, 0), D(0, 0, s))
    // (the section's x runs the other way seen from the −z end)
    const face = sec.map(([x, y]): P2 => [x * s, y])
    const out = look.end(s) === 'outside'
    if (!out) {
      card.card(face, [], f, 0, 0, inside, { back: false, edge: false })
      continue
    }
    if (look.glazed > 0) {
      const lo = clipBand(face, 0, look.glazed)
      const hi = clipBand(face, look.glazed, 1e3)
      if (lo.length >= 3) card.card(lo, [], f, 0, 0, inside, { back: false, edge: false })
      if (hi.length >= 3) {
        card.card(hi, [], f, 0, 0, look.outside, { back: false, edge: false })
        card.card(hi, [], f, 0.02, 0.16, look.outside, { back: false, pattern: look.outsidePattern })
      }
    } else card.card(face, [], f, 0, 0, look.outside, { back: false, edge: false, pattern: look.outsidePattern })
  }
  // the annex's plinth on its ends too; Pabellón's
  const w = look.wall(1)
  if (w.band && w.band[0] === 0 && !/^nave/.test(p.id)) {
    const [y0, y1, c, pat] = w.band
    for (const s of [-1, 1]) {
      const f = wallFrame(W(0, 0, s * L), D(s, 0, 0), D(0, 0, s))
      const h = p.width / 2 + 0.16
      card.card([[-h, y0], [h, y0], [h, y1], [-h, y1]], [], f, 0.02, 0.16, c, { back: false, pattern: pat })
    }
  }
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type BoxPart = Extract<Part, { kind: 'box' }>

function boxFrame(p: BoxPart) {
  const yaw = p.yaw ?? 0
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const P = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] - x * s + z * c]
  const D = (x: number, z: number): V3 => [x * c + z * s, 0, -x * s + z * c]
  return { P, D }
}

/**
 * A glass box: its sides and top in glass, stopping 6 cm short of what it stands on and what roofs it; with `backing`
 * a dark interior card set in behind the glass (so near, where the glass is see-through, it reads as a dark room).
 */
function glassBox(p: BoxPart, ctx: Ctx, color: THREE.Color, backing: boolean, top = true) {
  const { P, D } = boxFrame(p)
  const [sx, sy, sz] = p.size
  const lo = 0.06
  const hi = sy - 0.06
  const cs: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = cs[k]!
    const [x1, z1] = cs[(k + 1) % 4]!
    ctx.glass.facet(P(x0, lo, z0), P(x1, lo, z1), P(x1, hi, z1), P(x0, hi, z0), color, D((x0 + x1) / 2, (z0 + z1) / 2))
  }
  if (top) ctx.glass.facet(P(cs[0]![0], hi, cs[0]![1]), P(cs[1]![0], hi, cs[1]![1]), P(cs[2]![0], hi, cs[2]![1]), P(cs[3]![0], hi, cs[3]![1]), color, UP)
  if (backing) {
    const i = 0.15
    const bs = cs.map(([x, z]): [number, number] => [x - Math.sign(x) * i, z - Math.sign(z) * i])
    for (let k = 0; k < 4; k++) {
      const [x0, z0] = bs[k]!
      const [x1, z1] = bs[(k + 1) % 4]!
      ctx.card.facet(P(x0, 0, z0), P(x1, 0, z1), P(x1, hi, z1), P(x0, hi, z0), inside, D((x0 + x1) / 2, (z0 + z1) / 2))
    }
  }
}

/** a chamfered stone post (8 faces round, the chamfers catching the light like a scored fold) and its top */
function post8(sheet: Sheet, at: V3, w: number, h: number, yaw: number, c: THREE.Color, top: THREE.Color) {
  const ch = Math.min(0.06, w * 0.12)
  const r = w / 2
  const pts: [number, number][] = [[r - ch, -r], [r, -r + ch], [r, r - ch], [r - ch, r], [-r + ch, r], [-r, r - ch], [-r, -r + ch], [-r + ch, -r]]
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const P = (x: number, y: number, z: number): V3 => [at[0] + x * cy + z * sy, at[1] + y, at[2] - x * sy + z * cy]
  for (let k = 0; k < 8; k++) {
    const [x0, z0] = pts[k]!
    const [x1, z1] = pts[(k + 1) % 8]!
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const out: V3 = [mx * cy + mz * sy, 0, -mx * sy + mz * cy]
    // the chamfers a touch lighter, the faces turned from the sun a touch darker
    const tone = k % 2 ? 0.03 : [0, -0.04, -0.015, -0.05][k / 2]!
    sheet.facet(P(x0, 0, z0), P(x1, 0, z1), P(x1, h, z1), P(x0, h, z0), shade(c, tone), out)
  }
  sheet.poly(pts.map(([x, z]) => P(x, h, z)), UP, top)
}

/** which pillar this is, for a small warm/cool drift of its white */
const pillarTone = (id: string) => {
  let s = 0
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) % 1000
  return (s / 1000) * 0.06 - 0.03
}

function box(p: BoxPart, ctx: Ctx) {
  const id = p.id
  const yaw = p.yaw ?? 0
  const [sx, sy, sz] = p.size
  const { P, D } = boxFrame(p)
  const card = ctx.card
  if (p.role === 'glass') {
    // the entrance boxes and the flat-roofed box by the tubes: bluer glass over a dark room; the long walls' bands and
    // the clerestory: dark glass on the nave's own dark wall
    if (/^entrance-[swe]$/.test(id)) return glassBox(p, ctx, PAPER.glassEntrance, true, false)
    if (id === 'glass-box') return glassBox(p, ctx, PAPER.glass, true, false)
    return glassBox(p, ctx, PAPER.glass, false, !/^clerestory/.test(id))
  }
  if (/^pillar-.*-cap$/.test(id)) {
    const t = pillarTone(id.replace(/-cap$/, ''))
    card.with(PAT.STONE, () => card.box(p.at, p.size, yaw, shade(PAPER.stone, t - 0.02), shade(PAPER.stone, t + 0.02)))
    return
  }
  if (id.startsWith('pillar-')) {
    const t = pillarTone(id)
    card.with(PAT.STONE, () => post8(card, p.at, sx, sy, yaw, shade(id.length % 2 ? PAPER.stone : PAPER.stoneWarm, t), shade(PAPER.stone, t + 0.02)))
    return
  }
  if (id.startsWith('bench-')) {
    // a granite seat slab on two blocks
    card.with(PAT.STONE, () => {
      const long = sx > sz
      const [lx, lz] = long ? [sx, sz] : [sz, sx]
      const lyaw = long ? yaw : yaw + Math.PI / 2
      const c = Math.cos(lyaw)
      const s = Math.sin(lyaw)
      const Q = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] - x * s + z * c]
      card.box(Q(0, sy - 0.13, 0), [lx, 0.13, lz], lyaw, PAPER.granite, shade(PAPER.granite, 0.06), true)
      for (const x of [-lx / 2 + 0.28, lx / 2 - 0.28]) card.box(Q(x, 0, 0), [0.3, sy - 0.13, lz * 0.8], lyaw, shade(PAPER.granite, -0.1))
    })
    return
  }
  if (id.startsWith('hedge-')) {
    // a clipped hedge: a rounded-top prism of leafy paper along its long side
    const long = sx >= sz
    const [l, w] = long ? [sx, sz] : [sz, sx]
    const ax = long ? D(1, 0) : D(0, 1)
    const ac = long ? D(0, 1) : D(1, 0)
    const sec: P2[] = [[-w / 2, 0], [w / 2, 0], [w / 2, sy * 0.62], [w * 0.28, sy], [-w * 0.28, sy], [-w / 2, sy * 0.62]]
    const f: Frame = { o: add(p.at, mul(ax, -l / 2)), u: ac, v: UP, n: ax }
    card.with(PAT.LEAF, () => {
      const at = (q: P2, z: number): V3 => add(add(add(f.o, mul(ac, q[0])), [0, q[1], 0]), mul(ax, z))
      for (let i = 1; i < sec.length; i++) {
        const a = sec[i]!
        const b = sec[(i + 1) % sec.length]!
        const out = add(mul(ac, (a[0] + b[0]) / 2), [0, (a[1] + b[1]) / 2 - sy * 0.3, 0])
        card.facet(at(a, 0), at(b, 0), at(b, l), at(a, l), shade(PAPER.hedge, i === 3 ? 0.08 : i % 2 ? 0 : -0.05), out)
      }
      card.poly(sec.map((q) => at(q, 0)), mul(ax, -1), shade(PAPER.hedge, -0.04))
      card.poly(sec.map((q) => at(q, l)), ax, shade(PAPER.hedge, -0.04))
    })
    return
  }
  if (id.startsWith('annex-door-')) {
    // a tall ochre double door: the leaf, a dark split and a pale head strip, all proud of the brick
    card.box(p.at, p.size, yaw, PAPER.ochre, shade(PAPER.ochre, 0.05))
    const out = sx < sz ? D(-1, 0) : D(0, -1)
    const along = sx < sz ? D(0, 1) : D(1, 0)
    const face = sx < sz ? sx : sz
    const o = add(add(p.at, mul(out, face / 2 + 0.06)), [0, 0, 0])
    ctx.sheet.strip(add(o, [0, 0.05, 0]), add(o, [0, sy - 0.35, 0]), along, 0.07, shade(PAPER.ochre, -0.45))
    return
  }
  if (id === 'totem-1') {
    // the corten "1" totem, its numeral a cream card 5 cm proud of its south face
    card.with(PAT.CORTEN, () => card.box(p.at, p.size, yaw, PAPER.corten, PAPER.cortenDark))
    const f: Frame = { o: P(0, 0, sz / 2 + 0.05), u: D(1, 0), v: UP, n: D(0, 1) }
    const one: P2[] = [[-0.05, 1.7], [0.1, 1.7], [0.1, 2.75], [0.0, 2.75], [-0.16, 2.55], [-0.16, 2.45], [-0.05, 2.5]]
    card.card(one, [], f, -0.08, 0, PAPER.cream, { back: false })
    return
  }
  if (id.endsWith('-roof')) {
    // an entrance box's (or the glass box's) low rust roof: a corrugated slab, its cut edges pale
    const cs: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
    slab(card, cs.map(([x, z]) => P(x, sy, z)), sy, PAPER.roofAisle, { pattern: PAT.CORRUGATE })
    return
  }
  if (p.role === 'rust') return card.with(PAT.CORTEN, () => card.box(p.at, p.size, yaw, PAPER.corten))
  if (p.role === 'concrete') return card.with(PAT.STONE, () => card.box(p.at, p.size, yaw, PAPER.granite))
  card.box(p.at, p.size, yaw, PAPER.pale)
}

// ── the roofs, fascias, ridge caps, risers, the continents ────────────────────────────────────────────────────────

type CanopyPart = Extract<Part, { kind: 'canopy' }>

const horizontal = (_i: number, a: V3, b: V3) => Math.abs(a[1] - b[1]) < 1e-3

function canopy(p: CanopyPart, ctx: Ctx) {
  const id = p.id
  const cs = p.corners
  const roof = /^roof-(\d+)-[sn]$/.exec(id)
  if (roof) {
    // the high roof: raised and low segments in two terracottas, corrugated; the eaves under their fascias and the ridge
    // under its cap uncut
    const k = Number(roof[1]) - 1
    slab(ctx.card, cs, p.thick, k % 2 ? PAPER.roofHigh : PAPER.roofLow, { pattern: PAT.CORRUGATE, skip: horizontal })
    return
  }
  if (/^(aisle|porch)-roof-\d+$/.test(id)) {
    // the aisle and the porch: one long browner slope; the aisle's joins uncut, the porch's eave and ends cut
    const porch = id.startsWith('porch')
    slab(ctx.card, cs, p.thick, PAPER.roofAisle, { pattern: PAT.CORRUGATE, skip: porch ? (i, a, b) => horizontal(i, a, b) && Math.max(a[1], b[1]) > 6.5 : () => true })
    return
  }
  if (/-roof-[ab]$/.test(id)) {
    // a gabled roof on a hall (Pabellón 2, its porches, the annex, the landing block): corrugated terracotta, its ridge
    // under a rolled cap
    slab(ctx.card, cs, p.thick, PAPER.roofAisle, { pattern: PAT.CORRUGATE, skip: (i, a, b) => horizontal(i, a, b) && Math.max(a[1], b[1]) >= Math.max(...cs.map((c) => c[1])) - 1e-3 })
    if (id.endsWith('-a')) {
      const top = cs.filter((c) => c[1] >= Math.max(...cs.map((q) => q[1])) - 1e-3)
      if (top.length === 2) {
        const [a, b] = top as [V3, V3]
        const d = norm(sub(b, a))
        ctx.card.bar(add(add(a, d, -0.2), [0, 0.02, 0]), add(add(b, d, 0.2), [0, 0.02, 0]), cross(d, UP), 0.34, 0.18, shade(PAPER.roofAisle, -0.18))
      }
    }
    return
  }
  if (/^ridge-\d+-[sn]$/.test(id)) {
    slab(ctx.card, cs, p.thick, PAPER.white, { back: shade(PAPER.white, -0.25), edge: shade(PAPER.white, -0.06) })
    return
  }
  if (/^fascia-\d+-[sn]$/.test(id)) {
    // the white fascia board: the blueprint's board, carried 10 cm lower so it hides the sheets' eave edge behind it
    const lo = Math.min(...cs.map((c) => c[1]))
    const hi = Math.max(...cs.map((c) => c[1]))
    const foot = cs.filter((c) => c[1] <= lo + 1e-3)
    const [a, b] = foot as [V3, V3]
    const out = norm(cross(sub(b, a), UP))
    ctx.sheet.quad([a[0], lo - 0.1, a[2]], [b[0], lo - 0.1, b[2]], [b[0], hi, b[2]], [a[0], hi, a[2]], out, PAPER.white)
    return
  }
  if (/^riser-\d+-[sn]$/.test(id)) {
    // the glazed step between segments, facing the low segment
    const k = Number(/^riser-(\d+)/.exec(id)![1]) - 1
    const face = dirN(k % 2 ? 1 : -1, 0)
    ctx.glass.facet(cs[0]!, cs[1]!, cs[2]!, cs[3]!, PAPER.glass, face)
    return
  }
  if (id.startsWith('globe-continent')) return continent(p, ctx)
  slab(ctx.card, cs, p.thick, PAPER.roofAisle)
}

// ── the globe: open corten rings as flat bands, silver continents cut to shape ───────────────────────────────────────

/** the globe's centre and radius, from its rings */
function globeOf(ctx: Ctx): { c: V3; r: number } {
  const ring = byId(ctx, 'globe-ring-1')
  if (ring?.kind !== 'pipe') return { c: [0, 0, 0], r: 1 }
  const c = mul(ring.points.reduce((s, q) => add(s, q), [0, 0, 0] as V3), 1 / ring.points.length)
  return { c, r: len(sub(ring.points[0]!, c)) }
}

/** a ring: a flat annulus of corten card in the ring's own plane, as wide as the pipe, its cut edges pale */
function ring(p: Extract<Part, { kind: 'pipe' }>, ctx: Ctx) {
  const pts = p.points
  const c = mul(pts.reduce((s, q) => add(s, q), [0, 0, 0] as V3), 1 / pts.length)
  const q = Math.round(pts.length / 4)
  const e1 = norm(sub(pts[0]!, c))
  let e2 = sub(pts[q]!, c)
  e2 = norm(sub(e2, mul(e1, dot(e2, e1))))
  const R = len(sub(pts[0]!, c))
  const n = 28
  const outer: P2[] = []
  const inner: P2[] = []
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    outer.push([(R + p.r) * Math.cos(a), (R + p.r) * Math.sin(a)])
    inner.push([(R - p.r) * Math.cos(a), (R - p.r) * Math.sin(a)])
  }
  const f: Frame = { o: c, u: e1, v: e2, n: cross(e1, e2) }
  ctx.card.card(outer, [inner], f, -0.03, 0.03, PAPER.corten, { back: shade(PAPER.corten, -0.12), pattern: PAT.CORTEN, edge: shade(PAPER.corten, 0.12) })
}

/** the continents' outlines, in the patch between two rings (s across, 0 and 1 on the rings; t along them) */
const CONTINENTS: P2[][] = [
  [[0, 0.1], [0.3, 0], [0.62, 0.12], [1, 0.08], [1, 0.42], [0.82, 0.6], [0.95, 0.82], [0.7, 1], [0.42, 0.86], [0.3, 0.6], [0, 0.55]],
  [[0, 0.2], [0.35, 0.05], [0.7, 0.18], [1, 0.3], [1, 0.72], [0.66, 0.95], [0.4, 0.8], [0.2, 0.92], [0, 0.7]],
  [[0, 0.05], [0.45, 0.15], [0.8, 0], [1, 0.25], [1, 0.6], [0.75, 0.7], [0.62, 1], [0.35, 0.9], [0.22, 0.55], [0, 0.45]],
]

function continent(p: CanopyPart, ctx: Ctx) {
  const k = Number(/(\d+)$/.exec(p.id)![1]) - 1
  const g = globeOf(ctx)
  const [c0, c1, c2, c3] = p.corners
  // on the sphere, 5 cm out (clear of the rings' faces, which cross it edge-on)
  const at = (s: number, t: number): V3 => {
    const q = lerp3(lerp3(c0, c1, s), lerp3(c3, c2, s), t)
    return add(g.c, mul(norm(sub(q, g.c)), g.r + 0.02))
  }
  const outline = CONTINENTS[k % CONTINENTS.length]!
  const tris = THREE.ShapeUtils.triangulateShape(outline.map(([s, t]) => new THREE.Vector2(s, t)), [])
  const sheet = ctx.sheet
  sheet.with(PAT.FACETS, () => {
    for (const [a, b, c] of tris) {
      // once subdivided, so the flat pieces follow the sphere
      const A = outline[a!]!
      const B = outline[b!]!
      const Cc = outline[c!]!
      const m = (u: P2, v: P2): P2 => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]
      const ab = m(A, B)
      const bc = m(B, Cc)
      const ca = m(Cc, A)
      for (const [x, y, z] of [[A, ab, ca], [ab, B, bc], [ca, bc, Cc], [ab, bc, ca]] as [P2, P2, P2][]) {
        const pa = at(...x)
        const pb = at(...y)
        const pc = at(...z)
        const mid = mul(add(add(pa, pb), pc), 1 / 3)
        sheet.tri3(pa, pb, pc, PAPER.silver, sub(mid, g.c))
      }
    }
  })
}

// ── pipes: the globe's rings, the bollards' chains ────────────────────────────────────────────────────────────────

function pipe(p: Extract<Part, { kind: 'pipe' }>, ctx: Ctx) {
  if (p.closed) return ring(p, ctx)
  // a chain: a narrow dark strip, slung a little between its posts
  const pts = p.points
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const n = 4
    let prev = a
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const q = add(lerp3(a, b, t), [0, -0.14 * 4 * t * (1 - t), 0])
      ctx.sheet.strip(prev, q, UP, 0.06, PAPER.steel)
      prev = q
    }
  }
}

// ── lattices: the entrance crowns, the chimney's ladder ───────────────────────────────────────────────────────────

/** a post standing at `foot` would pass in front of a sign board or a banner (it stops on the crown's band there) */
function overSign(ctx: Ctx, foot: V3) {
  return ctx.parts.some((q) => {
    if (q.kind === 'flags') {
      return Array.from({ length: q.count }, (_, k) => lerp3(q.from, q.to, q.count > 1 ? k / (q.count - 1) : 0.5)).some(
        (c) => Math.hypot(foot[0] - c[0], foot[2] - c[2]) < q.size[0] / 2 + 0.5,
      )
    }
    if (q.kind !== 'sign') return false
    const fwd: V3 = [Math.sin(q.yaw), 0, Math.cos(q.yaw)]
    const side: V3 = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)]
    const d = sub([foot[0], 0, foot[2]], [q.at[0], 0, q.at[2]])
    return Math.abs(dot(d, side)) < q.size[0] / 2 + 0.6 && Math.abs(dot(d, fwd)) < 1.2
  })
}

/** a crown run: the perforated bronze band, posts every ~3.2 m (every other one down to the ground as the box's
 *  mullion), a top and a bottom rail, and the W of braces zig-zagging post to post in front */
function crown(p: Extract<Part, { kind: 'truss' }>, ctx: Ctx) {
  const key = /^crown-([swe])-/.exec(p.id)![1]!
  const box = byId(ctx, `entrance-${key}`)
  const { a, w, len: L } = memberAxes(p.from, p.to, p.yaw)
  const mid = lerp3(p.from, p.to, 0.5)
  const centre: V3 = box?.kind === 'box' ? box.at : mid
  const o: V3 = dot(w, sub(mid, centre)) >= 0 ? w : mul(w, -1)
  const yb = p.from[1] - p.depth / 2 + 0.03
  const yt = p.from[1] + p.depth / 2 - 0.03
  const from: V3 = [p.from[0], 0, p.from[2]]
  // the mesh band: a bronze card 10 cm thick, perforated both sides
  const f: Frame = { o: from, u: a, v: UP, n: o }
  ctx.card.card([[0, yb], [L, yb], [L, yt], [0, yt]], [], f, -0.05, 0.05, PAPER.bronze, { back: shade(PAPER.bronze, -0.25), pattern: PAT.PERF, edge: shade(PAPER.bronze, 0.2) })
  const bays = Math.max(2, Math.round(L / 3.2))
  const at = (s: number, y: number, out: number): V3 => add(add(add(from, mul(a, s)), [0, y, 0]), mul(o, out))
  for (let k = 0; k <= bays; k++) {
    const s = (L * k) / bays
    const foot = at(s, 0, 0)
    const key2 = `${foot[0].toFixed(2)},${foot[2].toFixed(2)}`
    if (ctx.posts.has(key2)) continue
    ctx.posts.add(key2)
    const end = k === 0 || k === bays
    // the corners and every other post come down to the ground (the box's big mullions); the rest stand on the band
    const y0 = (end || k % 2 === 0) && !overSign(ctx, foot) ? 0 : yb - 0.1
    const side = end ? 0.3 : 0.13
    ctx.card.bar(at(s, y0, end ? 0 : 0.1), at(s, yt + 0.02, end ? 0 : 0.1), a, side, end ? 0.3 : 0.14, PAPER.bronzeDark)
  }
  // the rails, and the W of braces in front of the band
  for (const y of [yb + 0.1, yt - 0.1]) ctx.card.bar(at(0, y, 0.1), at(L, y, 0.1), UP, 0.2, 0.14, PAPER.bronzeDark, false)
  for (let k = 0; k < bays; k++) {
    const [y0, y1] = k % 2 ? [yb + 0.15, yt - 0.15] : [yt - 0.15, yb + 0.15]
    const p0 = at((L * k) / bays, y0, 0.12)
    const p1 = at((L * (k + 1)) / bays, y1, 0.12)
    ctx.sheet.strip(p0, p1, cross(o, norm(sub(p1, p0))), 0.17, PAPER.bronzeDark)
  }
}

/** the chimney's ladder: a dark card with its rungs printed, two stiles, and brackets back to the stack every 6 m */
function ladder(p: Extract<Part, { kind: 'truss' }>, ctx: Ctx) {
  const { a, w, n: d, len: L } = memberAxes(p.from, p.to, p.yaw)
  const f: Frame = { o: p.from, u: w, v: a, n: d }
  ctx.card.with(PAT.RUNGS, () => ctx.card.card([[-p.width / 2, 0], [p.width / 2, 0], [p.width / 2, L], [-p.width / 2, L]], [], f, -0.02, 0.02, PAPER.chimney, { back: shade(PAPER.chimney, -0.1), edge: false, pattern: PAT.RUNGS }))
  for (const s of [-1, 1]) ctx.card.bar(add(p.from, w, (s * p.width) / 2), add(p.to, w, (s * p.width) / 2), w, 0.08, 0.1, PAPER.steel, false)
  // the stack's axis: the chimney this ladder climbs
  const stack = byId(ctx, 'chimney')
  if (stack?.kind !== 'vessel') return
  const n = Math.floor(L / 6)
  for (let k = 1; k <= n; k++) {
    const q = lerp3(p.from, p.to, (k * 6) / L)
    const axis: V3 = [stack.at[0], q[1], stack.at[2]]
    const toward = norm(sub(axis, q))
    ctx.card.bar(q, add(q, toward, 0.6), w, 0.08, 0.08, PAPER.steel, false)
  }
}

function truss(p: Extract<Part, { kind: 'truss' }>, ctx: Ctx) {
  if (p.id.startsWith('crown-')) return crown(p, ctx)
  if (p.id === 'chimney-ladder') return ladder(p, ctx)
  generic(p, ctx, PAPER.steel)
}

// ── members: the porch's slender columns with their knee braces ──────────────────────────────────────────────────

function beam(p: Extract<Part, { kind: 'beam' }>, ctx: Ctx) {
  const { w } = memberAxes(p.from, p.to, p.yaw)
  ctx.card.bar(p.from, p.to, w, p.width, p.depth, PAPER.steel, false)
  if (!p.id.startsWith('porch-column')) return
  // knee braces up to the porch roof's underside, along the porch, only where its sheets run on over them
  const [u, v] = UV(p.from[0], p.from[2])
  const top = p.to[1]
  const covered = (uu: number) =>
    ctx.parts.some((q) => {
      if (q.kind !== 'canopy' || !q.id.startsWith('porch-roof')) return false
      const us = q.corners.map((c) => UV(c[0], c[2])[0])
      return uu > Math.min(...us) + 0.2 && uu < Math.max(...us) - 0.2
    })
  for (const s of [-1, 1]) {
    if (!covered(u + s * 1.3)) continue
    const a = N(u, top - 1.3, v)
    const b = N(u + s * 1.3, top - 0.02, v)
    ctx.card.bar(a, b, cross(norm(sub(b, a)), UP), 0.12, 0.12, PAPER.steel, false)
  }
}

// ── the ground: floors, lawns, water, the tiles ───────────────────────────────────────────────────────────────────

function deck(p: Extract<Part, { kind: 'deck' }>, ctx: Ctx) {
  const id = p.id
  const f: Frame = { o: [0, p.y, 0], u: [1, 0, 0], v: [0, 0, 1], n: UP }
  const card = ctx.card
  const lay = (face: THREE.Color, opts: CardOpts) => card.card(p.outline, [], f, -p.thick, 0, face, { back: false, ...opts })
  if (id.startsWith('water')) return lay(PAPER.water, { pattern: PAT.WATER, edge: false })
  if (id.startsWith('lawn-')) return lay(PAPER.grass, { pattern: PAT.GRASS, edge: PAPER.grassEdge })
  if (id.startsWith('paving-red')) return lay(PAPER.redPave, { pattern: PAT.REDPAVE, edge: edgeOf(PAPER.redPave, 0.3) })
  if (id === 'fountain-tiles') return lay(PAPER.tile, { pattern: PAT.TILE, edge: shade(PAPER.tile, -0.1) })
  if (id === 'fountain-platform') return lay(PAPER.platform, { pattern: PAT.PAVING, edge: shade(PAPER.platform, -0.1) })
  lay(PAPER.paving, { pattern: PAT.PAVING, edge: PAPER.pavingEdge })
}

function slope(p: Extract<Part, { kind: 'slope' }>, ctx: Ctx) {
  // the fountain's ramp: a dark grey card on its plane, its sides down to the ground
  const Y = (x: number, z: number) => Math.max(0.05, planeY(p.plane, x, z))
  const pts: V3[] = p.outline.map(([x, z]) => [x, Y(x, z), z])
  let n = norm(cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)))
  if (n[1] < 0) n = mul(n, -1)
  const c = mul(pts.reduce((s, q) => add(s, q), [0, 0, 0] as V3), 1 / pts.length)
  ctx.card.with(PAT.PAVING, () => ctx.card.poly(pts, n, PAPER.ramp))
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % pts.length]!
    const out = sub(mul(add(a, b), 0.5), c)
    ctx.card.facet([a[0], 0, a[2]], [b[0], 0, b[2]], b, a, shade(PAPER.ramp, -0.12), [out[0], 0, out[2]])
  }
}

function wall(p: Extract<Part, { kind: 'wall' }>, ctx: Ctx) {
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const d = norm(sub(b, a))
  const side = cross(d, UP)
  const navy = p.role === 'bluegrey'
  const c = navy ? PAPER.navy : p.id.startsWith('chimney-yard') ? PAPER.pale : PAPER.platform
  const L = len(sub(b, a))
  // a card wall: its faces, a pale cap along the top
  const f: Frame = { o: a, u: d, v: UP, n: side }
  ctx.card.card([[0, 0], [L, 0], [L, p.height], [0, p.height]], [], f, -p.thick / 2, p.thick / 2, c, {
    back: shade(c, -0.06),
    edge: navy ? shade(c, 0.25) : shade(c, 0.05),
    pattern: navy ? PAT.PLAIN : PAT.STONE,
  })
}

// ── vessels: the Domo, the tubes, the chimney, the pots and balls, bins, bollards, poles, the disc ────────────────

type VesselPart = Extract<Part, { kind: 'vessel' }>

/** the Domo: every other course turned half a facet, each triangle its own mirror (./paper.ts foil) */
function domo(p: VesselPart, ctx: Ctx) {
  const prof = p.profile
  const sides = p.sides ?? 36
  const ys = prof.map(([, y]) => y)
  const mid: V3 = [p.at[0], (Math.min(...ys) + Math.max(...ys)) / 2, p.at[2]]
  const nudge = (i: number, j: number) => {
    const h = Math.sin(i * 12.9898 + (((j % sides) + sides) % sides) * 78.233) * 43758.5453
    return 1 + 0.012 * (2 * (h - Math.floor(h)) - 1)
  }
  const at = (i: number, j: number): V3 => {
    const [r0, y] = prof[i]!
    const r = r0 * nudge(i, j)
    const a = ((j + (i % 2) * 0.5) / sides) * Math.PI * 2
    return [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]
  }
  const foil = ctx.foil
  const tri = (a: V3, b: V3, c: V3) => {
    const n = cross(sub(b, a), sub(c, a))
    if (len(n) < 1e-6) return
    foil.tri3(a, b, c, PAPER.silver, sub(mul(add(add(a, b), c), 1 / 3), mid))
  }
  for (let i = 0; i + 1 < prof.length; i++) {
    if (Math.abs(prof[i]![1] - prof[i + 1]![1]) < 1e-6) continue
    for (let j = 0; j < sides; j++) {
      if (i % 2 === 0) {
        tri(at(i, j), at(i, j + 1), at(i + 1, j))
        tri(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j))
      } else {
        tri(at(i, j), at(i + 1, j + 1), at(i + 1, j))
        tri(at(i, j), at(i, j + 1), at(i + 1, j + 1))
      }
    }
  }
}

/** a tube: a faceted silver capsule (a facet facing each side), a band of small dark windows along each side */
function tube(p: VesselPart, ctx: Ctx) {
  const axes = vesselAxes(p)!
  const sides = 12
  const yaw = -Math.PI / sides
  ctx.foil.lathe(p.at, p.profile, sides, yaw, () => PAPER.tube, false, false, axes)
  const [ex, ey] = axes
  const L = p.profile[p.profile.length - 1]![1]
  const R = Math.max(...p.profile.map(([r]) => r))
  const apo = R * Math.cos(Math.PI / sides)
  const n = 6
  const ww = 0.9
  const gap = 0.4
  const run = n * ww + (n - 1) * gap
  const s0 = L / 2 - run / 2
  asRole(ctx, 'glass', () => {
    for (const s of [-1, 1]) {
      const out = mul(ex, s)
      const f: Frame = { o: add(p.at, mul(out, apo)), u: ey, v: norm(cross(out, ey)), n: out }
      for (let k = 0; k < n; k++) {
        const x0 = s0 + k * (ww + gap)
        ctx.card.card([[x0, -0.3], [x0 + ww, -0.3], [x0 + ww, 0.3], [x0, 0.3]], [], f, 0.0, 0.05, hex('#2c3943'), { back: false, edge: shade(PAPER.tube, -0.2) })
      }
    }
  })
}

function vessel(p: VesselPart, ctx: Ctx) {
  const id = p.id
  const card = ctx.card
  const sides = p.sides ?? 16
  const yaw = p.yaw ?? 0
  if (id === 'domo') return domo(p, ctx)
  if (id.startsWith('tube-')) return tube(p, ctx)
  if (id === 'chimney') {
    // concrete in courses between its bands, each band a proud darker collar; dark inside its lip
    const bands = p.bands ?? []
    const course = (y: number) => bands.filter((b) => b < y).length
    card.lathe(p.at, p.profile, sides, 0, (row) => {
      const [, y0] = p.profile[row]!
      const [, y1] = p.profile[row + 1]!
      if (row >= p.profile.length - 3) return shade(PAPER.chimney, -0.55)
      return course((y0 + y1) / 2) % 2 ? shade(PAPER.chimney, -0.03) : PAPER.chimney
    }, false, false)
    for (const b of bands) {
      const r = radiusOf(p.profile, b)
      card.lathe(p.at, [[r - 0.12, b - 0.3], [r + 0.14, b - 0.3], [r + 0.14, b + 0.3], [r - 0.12, b + 0.3]], sides, 0, (row) => (row === 1 ? PAPER.chimneyBand : shade(PAPER.chimneyBand, row === 2 ? 0.1 : -0.2)), false, false)
    }
    return
  }
  if (id === 'stone-disc') {
    // the rust millstone on its edge, a proud ring on each face
    const axes = vesselAxes(p)!
    const T = p.profile[p.profile.length - 1]![1]
    const R = Math.max(...p.profile.map(([r]) => r))
    card.with(PAT.CORTEN, () => card.lathe(p.at, p.profile, 24, 0, (row) => (row === 1 ? shade(PAPER.corten, -0.08) : PAPER.corten), undefined, true, axes))
    const [ex, ey, ez] = axes
    for (const [y, s] of [[0, -1], [T, 1]] as const) {
      const f: Frame = { o: add(p.at, mul(ey, y)), u: ex, v: ez, n: mul(ey, s) }
      const circle = (r: number, n = 24): P2[] => Array.from({ length: n }, (_, k) => [r * Math.cos((k / n) * Math.PI * 2), r * Math.sin((k / n) * Math.PI * 2)])
      card.card(circle(R * 0.8), [circle(R * 0.45)], f, 0, 0.06, PAPER.cortenDark, { back: false, pattern: PAT.CORTEN })
    }
    return
  }
  if (id === 'globe-base') return card.with(PAT.CORTEN, () => card.lathe(p.at, p.profile, sides, yaw, () => PAPER.cortenDark))
  if (id.startsWith('bollard-')) return card.with(PAT.CORTEN, () => card.lathe(p.at, p.profile, 4, yaw, (_r, k) => shade(PAPER.corten, k % 2 ? -0.08 : 0), undefined, false))
  if (id.startsWith('bin-')) {
    // slatted: every other facet a darker slat
    return card.with(PAT.CORTEN, () => card.lathe(p.at, p.profile, 10, yaw, (row, k) => (row >= 3 ? PAPER.cortenDark : row === 1 ? shade(PAPER.corten, k % 2 ? -0.22 : 0) : PAPER.corten), false, false))
  }
  if (id.startsWith('pot-')) {
    return card.lathe(p.at, p.profile, 10, yaw, (row) => (row === 3 ? PAPER.soil : row === 2 ? shade(PAPER.pot, 0.04) : PAPER.pot), false, false)
  }
  if (id.startsWith('topiary-')) {
    // a clipped ball of leafy paper, its facets in two greens
    return card.with(PAT.LEAF, () => card.lathe(p.at, p.profile, 9, yaw, (row, k) => shade((row + k) % 2 ? PAPER.leaf : PAPER.leafLight, row < 2 ? -0.12 : 0), false, false))
  }
  if (id.startsWith('flagpole-')) return card.lathe(p.at, p.profile, 6, yaw, () => PAPER.flagpole, false, false)
  card.lathe(p.at, p.profile, sides, yaw, () => (p.role === 'rust' ? PAPER.corten : PAPER.pale))
}

function radiusOf(profile: [number, number][], y: number) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return profile[0]![0]
}

// ── the sign and the banners ──────────────────────────────────────────────────────────────────────────────────────

function sign(p: Extract<Part, { kind: 'sign' }>, ctx: Ctx) {
  const [w, h] = p.size
  const d = SIGN_DEPTH
  const fwd: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  const side: V3 = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)]
  // the board: a cream card, its cut edge pale, its back flush on the glass
  const f: Frame = { o: p.at, u: side, v: UP, n: fwd }
  ctx.card.card([[-w / 2 - 0.2, -h / 2 - 0.2], [w / 2 + 0.2, -h / 2 - 0.2], [w / 2 + 0.2, h / 2 + 0.2], [-w / 2 - 0.2, h / 2 + 0.2]], [], f, 0, d, PAPER.cream, { back: false, edge: shade(PAPER.bronze, -0.2) })
  // the printed face, 4 cm proud of the board with a polygon offset
  const face = signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: d + 0.04, board: '#f5ecd8', ink: '#3b2a1e', line: null, logo: false, underline: true, scale: 0.6 })
  tagPart(face.geometry, ctx.card.part, ctx.card.role)
  ctx.extra.push(face)
}

function flags(p: Extract<Part, { kind: 'flags' }>, ctx: Ctx) {
  const a = p.from
  const b = p.to
  const along = norm(sub(b, a))
  const out0 = norm(cross(UP, along))
  // (the banners face away from the wall: the rod is 0.12 m proud of it)
  const k0 = /-e$/.test(p.id) ? 1 : 0
  const wallAt = byId(ctx, k0 ? 'entrance-e' : 'entrance-s')
  const facing = wallAt?.kind === 'box' && dot(out0, sub(a, wallAt.at)) < 0 ? mul(out0, -1) : out0
  // the rod, on brackets back to the glass
  ctx.card.bar(add(a, along, -0.8), add(b, along, 0.8), UP, 0.12, 0.12, PAPER.bronzeDark)
  for (const q of [add(a, along, -0.6), add(b, along, 0.6)]) ctx.card.bar(q, add(q, facing, -0.12), UP, 0.1, 0.1, PAPER.bronzeDark)
  const [w, h] = p.size
  const cols = PAPER.banners[k0]!
  for (let k = 0; k < p.count; k++) {
    const q = lerp3(a, b, p.count > 1 ? k / (p.count - 1) : 0.5)
    const c = cols[k % cols.length]!
    const f: Frame = { o: q, u: along, v: UP, n: facing }
    // a banner with a swallowtail, a pale cut diamond and two bars layered on it
    ctx.card.card([[-w / 2, 0], [w / 2, 0], [w / 2, -h], [0, -h + w * 0.4], [-w / 2, -h]], [], f, -0.03, 0.03, c, { back: shade(c, -0.25) })
    const cy = -h * 0.36
    const r = w * 0.3
    ctx.card.card([[0, cy + r * 1.4], [r, cy], [0, cy - r * 1.4], [-r, cy]], [], f, 0.03, 0.07, PAPER.cream, { back: false })
    for (const y of [-h * 0.66, -h * 0.72]) ctx.card.card([[-w * 0.32, y], [w * 0.32, y], [w * 0.32, y + 0.14], [-w * 0.32, y + 0.14]], [], f, 0.03, 0.06, PAPER.cream, { back: false })
  }
}

// ── rocks: the shrubs, clumps of leafy paper ──────────────────────────────────────────────────────────────────────

function rock(p: Extract<Part, { kind: 'rock' }>, ctx: Ctx) {
  let s = p.seed * 9301 + 49297
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
  const clump = (c: V3, r: number, flat: number) => {
    const g = new THREE.IcosahedronGeometry(r, 0)
    const pos = g.attributes.position as THREE.BufferAttribute
    const jitter = new Map<string, number>()
    const P: V3[] = []
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
      if (!jitter.has(key)) jitter.set(key, 0.85 + rnd() * 0.3)
      const k = jitter.get(key)!
      P.push([c[0] + pos.getX(i) * k, c[1] + Math.max(pos.getY(i) * k * flat, -r * 0.35), c[2] + pos.getZ(i) * k])
    }
    g.dispose()
    ctx.card.with(PAT.LEAF, () => {
      for (let i = 0; i < P.length; i += 3) {
        const [a, b, d] = [P[i]!, P[i + 1]!, P[i + 2]!]
        const mid = mul(add(add(a, b), d), 1 / 3)
        if (len(cross(sub(b, a), sub(d, a))) < 1e-6) continue
        ctx.card.tri3(a, b, d, shade((i / 3) % 3 ? PAPER.leaf : PAPER.hedge, mid[1] > c[1] ? 0.06 : -0.06), sub(mid, c))
      }
    })
  }
  const r = p.r
  clump([p.at[0], p.at[1] + r * 0.5, p.at[2]], r, 0.75)
  clump([p.at[0] + r * 0.35, p.at[1] + r * 0.95, p.at[2] - r * 0.2], r * 0.6, 0.85)
}

// ── anything else: the massing's pieces in plain paper ────────────────────────────────────────────────────────────

function generic(p: Part, ctx: Ctx, color = PAPER.pale) {
  for (const piece of piecesOf(p)) ctx.sheet.geometryInto(piece.geometry, color)
}

export const KINDS_C: { [K in Kind]: Builder<K> } = {
  vessel,
  pipe,
  truss,
  beam,
  deck,
  stair: (p, ctx) => generic(p, ctx, PAPER.steel),
  box,
  hall,
  disc: (p, ctx) => generic(p, ctx, PAPER.white),
  slope,
  wall,
  canopy,
  sign,
  flags,
  rock,
  vault: (p, ctx) => generic(p, ctx, PAPER.pale),
}

/** builds one part (index `i` in PARTS), every vertex tagged with it and, unless a builder says otherwise, its role */
export function buildPart(p: Part, i: number, ctx: Ctx) {
  tagAs(ctx, i, p.role)
  ;(KINDS_C[p.kind] as Builder<Kind>)(p as never, ctx)
}
