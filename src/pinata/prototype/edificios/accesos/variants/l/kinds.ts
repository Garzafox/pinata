// PROTOTYPE — Accesos del parque, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler → papers →
// one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic). Each gate's parts stay in its own group and frame
// (the lead places them per gate), and every face is tagged with its part's index and its role.
//
// - THE CANOPY ROOF (an arched strip, a hall of its own section): its top and underside on the roof sheet, translucent
//   green panels on the straight grid, one tile row a panel (./paint RIB_PITCH), see-through up close and opaque beyond
//   ~110 m (../l.ts); its edges a black steel frame. Under it the steel lattice the satellite shows through the panels:
//   a rib across the roof at every panel joint (placed on the paper's own grid lines, so from above each rib and the
//   panels' dark joint coincide) and a zig-zag of braces between the ribs on each side of the spine (the satellite's
//   chevrons). From far off the roof is opaque and its joints fade to flat colour with the mosaic's tiles: no moiré.
// - The white band (the street fascia) and the black arched spine: the same arched strips, laid face by face.
// - The columns: square black steel. The gate leaves: bar gates, a frame of four rails and a bar every 24 cm (single
//   quads in the leaf's plane, ending in its rails).
// - The booth: corten panels on the straight grid (cladding), a dark cap; its window the mirror paper (nothing modelled
//   behind it) in a black frame, its back face (on the booth's wall) left out so nothing sits coplanar.
// - The totem: the black board between two silver posts; its face a crisp print (./prints). The band's "PARQUE
//   FUNDIDORA": dark letters alone on the white.
// - A9: the pale flat roofs on posts tucked under them, the slatted roof (beams, slats lapping 3 cm into them), the
//   concrete deck with its black railings.
import type * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Part, ROLES, type Role, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { layoutOf } from '../../blueprint'
import { GATES, type GateFrame, type GateKey } from '../../info'
import { PAINT, PANEL_SHIFT, RIB_PITCH } from './paint'
import { printPlane } from './prints'

export interface Sheets {
  /** the white band and A9's deck: the house mosaic */
  paper: Sheet
  /** the black steel, the corten panels, the totem, A9's pale roofs: the kit's straight grid (cladding, sheet roofs,
   *  steel) */
  metal: Sheet
  /** the canopies' translucent panels (../l.ts: the grid paper, see-through up close) */
  roof: Sheet
  /** the booths' windows: the mirror paper (nothing modelled behind them) */
  glass: Sheet
  /** the prints' planes, merged by ../l.ts into one mesh per print kind (all ten totems on one atlas, each band text on
   *  one texture): `totem` the gate's number, `band` the band's text, `size` the plane's */
  extra: Print[]
}

/** a print's plane, for ../l.ts to merge */
export interface Print {
  geometry: THREE.BufferGeometry
  size: [number, number]
  totem?: number
  band?: string
}

const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]

const frameOf = (p: Part): GateFrame => GATES[p.group as GateKey]

/** a square member a → b without end caps (its ends are always buried in what it meets): 8 triangles */
function rod(s: Sheet, a: V3, b: V3, w: number, d: number, side?: V3) {
  const ax = norm(sub(b, a))
  let u = side ?? cross(ax, UP)
  if (len(u) < 1e-4) u = [1, 0, 0]
  u = norm(u)
  const v = norm(cross(u, ax))
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(u, (i! * w) / 2), mul(v, (j! * d) / 2)))
  const mid = lerp(a, b, 0.5)
  for (let k = 0; k < 4; k++) {
    const q = [add(a, c[k]!), add(a, c[(k + 1) % 4]!), add(b, c[(k + 1) % 4]!), add(b, c[k]!)]
    s.face(q, sub(lerp(q[0]!, q[2]!, 0.5), mid))
  }
}

/** a box's corners and faces (its local x along its yaw, z across) */
function boxFaces(at: V3, size: V3, yaw: number) {
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = size
  const P = (i: number, y: number, j: number) => add(add(add(at, ex, (i * sx) / 2), ez, (j * sz) / 2), UP, y)
  const sides: { q: V3[]; n: V3 }[] = [
    { q: [P(1, 0, -1), P(1, 0, 1), P(1, h, 1), P(1, h, -1)], n: ex },
    { q: [P(-1, 0, -1), P(-1, 0, 1), P(-1, h, 1), P(-1, h, -1)], n: mul(ex, -1) },
    { q: [P(-1, 0, 1), P(1, 0, 1), P(1, h, 1), P(-1, h, 1)], n: ez },
    { q: [P(-1, 0, -1), P(1, 0, -1), P(1, h, -1), P(-1, h, -1)], n: mul(ez, -1) },
  ]
  return { ex, ez, sides, top: { q: [P(-1, h, -1), P(1, h, -1), P(1, h, 1), P(-1, h, 1)], n: UP }, bottom: { q: [P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1)], n: DOWN } }
}

// ── the arched strips (roof, band, spine) ────────────────────────────────────────────────────────────────────────

type Hall = Extract<Part, { kind: 'hall' }>
interface Quad { q: V3[]; n: V3; at: 'top' | 'under' | 'side' | 'end' }

/** a hall of its own arched section (the blueprint's archStrip: its underside's points, then its top's back), as quads:
 *  the top and the underside along its length (v), the two arched faces at its ends (v = ±length/2), the two ends */
function archQuads(p: Hall) {
  const sec = p.section!
  const n = sec.length / 2 - 1
  const U = sec.slice(0, n + 1)
  const T = sec.slice(n + 1).reverse()
  const ex: V3 = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)]
  const ez: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  const base = p.base ?? 0
  const W = ([x, y]: V2, z: number): V3 => [p.at[0] + ex[0] * x + ez[0] * z, base + y, p.at[1] + ex[2] * x + ez[2] * z]
  const L = p.length / 2
  const out: Quad[] = []
  for (let i = 0; i < n; i++) {
    out.push({ q: [W(T[i]!, -L), W(T[i + 1]!, -L), W(T[i + 1]!, L), W(T[i]!, L)], n: UP, at: 'top' })
    out.push({ q: [W(U[i]!, -L), W(U[i + 1]!, -L), W(U[i + 1]!, L), W(U[i]!, L)], n: DOWN, at: 'under' })
    for (const k of [-1, 1]) out.push({ q: [W(U[i]!, k * L), W(U[i + 1]!, k * L), W(T[i + 1]!, k * L), W(T[i]!, k * L)], n: mul(ez, k), at: 'side' })
  }
  for (const j of [0, n]) out.push({ q: [W(U[j]!, -L), W(U[j]!, L), W(T[j]!, L), W(T[j]!, -L)], n: mul(ex, Math.sign(U[j]![0])), at: 'end' })
  /** the underside's height over the floor at x across (along u from the strip's middle) */
  const under = (x: number) => {
    for (let i = 0; i < n; i++) {
      const [x0, y0] = U[i]!
      const [x1, y1] = U[i + 1]!
      if (x >= x0 - 1e-6 && x <= x1 + 1e-6) return base + y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
    }
    return base + U[x < 0 ? 0 : n]![1]
  }
  return { quads: out, under }
}

/** the rib's and the braces' sections (m): the ribs 8 × 12 cm, the braces 6 × 8 (shallower, so their undersides never
 *  meet the ribs' in one plane); both lap 2 cm up into the panels */
const RIB = { w: 0.08, d: 0.12 }
const BRACE = { w: 0.06, d: 0.08 }
const INTO = 0.02

function roof(s: Sheets, p: Hall) {
  const f = frameOf(p)
  const { quads, under } = archQuads(p)
  for (const { q, n, at } of quads) {
    if (at === 'top' || at === 'under') s.roof.role('glass').use(at === 'top' ? PAINT.panels : PAINT.underside, f.yaw, 1).face(q, n)
    else s.metal.role('steel').use(PAINT.steel, f.yaw).face(q, n)
  }
  // the lattice under the panels, in the gate's frame: ribs on the paper's grid lines (u where the shifted
  // landmark-frame coordinate along u is a whole number of pitches), braces zig-zagging between them on each side of the spine
  const { u0, u1, face, line, street } = layoutOf(f)
  const k = f.inward
  const mid = (u0 + u1) / 2
  const yU = (u: number) => under(u - mid)
  // from 5 cm inside the white band (1.2 m wide, the blueprint's BAND) to 3 cm inside the roof's park edge
  const vIn = street + k * (1.2 - 0.05)
  const vOut = -street - k * 0.03
  const c = (f.centre[0] + PANEL_SHIFT[0]) * f.u[0] + (f.centre[1] + PANEL_SHIFT[1]) * f.u[1]
  const ribs: number[] = []
  for (let j = Math.ceil((u0 + 0.25 + c) / RIB_PITCH); j * RIB_PITCH - c < face - 0.15; j++) ribs.push(j * RIB_PITCH - c)
  s.metal.role('steel').use(PAINT.steel, f.yaw)
  for (const u of ribs) {
    const y = yU(u) + INTO - RIB.d / 2
    rod(s.metal, f.at3(u, y, vIn), f.at3(u, y, vOut), RIB.w, RIB.d)
  }
  for (let i = 0; i + 1 < ribs.length; i++) {
    const [a, b] = [ribs[i]!, ribs[i + 1]!]
    const y = (yU(a) + yU(b)) / 2 + INTO - BRACE.d / 2
    for (const edge of [vIn, vOut]) {
      const [va, vb] = i % 2 ? [edge, line] : [line, edge]
      rod(s.metal, f.at3(a, y, va), f.at3(b, y, vb), BRACE.w, BRACE.d)
    }
  }
}

/** an arched strip in one paper */
function strip(s: Sheet, p: Hall, paint: Paint) {
  const f = frameOf(p)
  s.role(p.role).use(paint, f.yaw)
  for (const { q, n } of archQuads(p).quads) s.face(q, n)
}

// ── the gate's steel ─────────────────────────────────────────────────────────────────────────────────────────────

function column(s: Sheets, p: Extract<Part, { kind: 'beam' }>) {
  const yaw = p.yaw ?? 0
  s.metal.role(p.role).use(PAINT.steel, yaw).bar(p.from, p.to, p.width, p.depth, [Math.cos(yaw), 0, -Math.sin(yaw)])
}

/** the bar gate leaf: two stiles and two rails (6 cm steel), a bar every 24 cm between, each a single 5 cm quad in the
 *  leaf's plane from rail to rail */
const LEAF = { bar: 0.05, pitch: 0.24, frame: 0.06, low: 0.15 }
function leaf(s: Sheets, p: Extract<Part, { kind: 'wall' }>) {
  const f = frameOf(p)
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const along = norm(sub(b, a))
  const across: V3 = [along[2], 0, -along[0]]
  const L = len(sub(b, a))
  const at = (t: number, y: number): V3 => add(add(a, along, t), UP, y)
  const h = p.height
  const fr = LEAF.frame
  const top = h - fr / 2
  s.metal.role(p.role).use(PAINT.steel, f.yaw)
  for (const t of [fr / 2, L - fr / 2]) rod(s.metal, at(t, 0), at(t, h), fr, fr, along)
  for (const y of [LEAF.low, top]) rod(s.metal, at(fr / 2, y), at(L - fr / 2, y), p.thick, fr)
  const n = Math.max(1, Math.round((L - fr) / LEAF.pitch))
  for (let j = 1; j < n; j++) {
    const t = fr / 2 + ((L - fr) * j) / n
    const w = LEAF.bar / 2
    s.metal.face([at(t - w, LEAF.low), at(t + w, LEAF.low), at(t + w, top), at(t - w, top)], across)
  }
}

// ── the booth, its window, the totem ─────────────────────────────────────────────────────────────────────────────

type Box = Extract<Part, { kind: 'box' }>

function booth(s: Sheets, p: Box) {
  const yaw = p.yaw ?? 0
  const { sides, top } = boxFaces(p.at, p.size, yaw)
  s.metal.role(p.role).use(PAINT.corten, yaw)
  for (const { q, n } of sides) s.metal.face(q, n)
  s.metal.use(PAINT.cap, yaw).face(top.q, top.n)
}

/** the window: its pane (the face away from the booth) in the mirror paper, its 6 cm reveals black; the face on the
 *  booth's wall is left out (it would sit coplanar with it) */
function windowBox(s: Sheets, p: Box, host: Box | undefined) {
  const yaw = p.yaw ?? 0
  const { sides, top, bottom } = boxFaces(p.at, p.size, yaw)
  const toHost = host ? sub(host.at, p.at) : UP
  const back = sides.reduce((best, f) => (dot(f.n, toHost) > dot(best.n, toHost) ? f : best))
  const front = sides.reduce((best, f) => (dot(f.n, toHost) < dot(best.n, toHost) ? f : best))
  s.glass.role('glass').use(PAINT.window, yaw).face(front.q, front.n)
  s.metal.role('steel').use(PAINT.steel, yaw)
  for (const f of [...sides, top, bottom]) if (f !== back && f !== front) s.metal.face(f.q, f.n)
}

/** the totem: the black board, and a silver post up each end of its long side, lapping 2 cm into it, 20 cm taller */
function totem(s: Sheets, p: Box) {
  const yaw = p.yaw ?? 0
  const { sides, top, ex, ez } = boxFaces(p.at, p.size, yaw)
  s.metal.role(p.role).use(PAINT.board, yaw)
  for (const f of [...sides, top]) s.metal.face(f.q, f.n)
  const long = p.size[0] >= p.size[2] ? ex : ez
  const half = Math.max(p.size[0], p.size[2]) / 2
  const post = 0.1
  s.metal.role('grey').use(PAINT.posts, yaw)
  for (const k of [-1, 1]) {
    const foot = add(p.at, long, k * (half + post / 2 - 0.02))
    s.metal.bar(foot, add(foot, UP, p.size[1] + 0.2), post, post, long)
  }
}

function box(s: Sheets, p: Box, parts: Part[]) {
  if (p.id.endsWith('-booth-window')) {
    const host = parts.find((o) => o.id === p.id.replace(/-window$/, ''))
    return windowBox(s, p, host?.kind === 'box' ? host : undefined)
  }
  if (p.id.endsWith('-booth')) return booth(s, p)
  if (p.id.endsWith('-totem')) return totem(s, p)
  for (const piece of piecesOf(p)) s.metal.role(piece.role).use(PAINT.steel, p.yaw ?? 0).geometry(piece.geometry)
}

// ── the prints ───────────────────────────────────────────────────────────────────────────────────────────────────

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  const f = frameOf(p)
  const geometry = printPlane(p.size, p.at, p.yaw, 0.06)
  if (p.id.endsWith('-sign-acceso')) s.extra.push({ geometry, size: p.size, totem: f.n })
  else s.extra.push({ geometry, size: p.size, band: p.text })
}

// ── A9 ───────────────────────────────────────────────────────────────────────────────────────────────────────────

type Canopy = Extract<Part, { kind: 'canopy' }>

/** a pale flat roof: its top, its soffit and edges, and its four posts tucked 25 cm in under it (3 cm up into it) */
function paleRoof(s: Sheets, p: Canopy) {
  const f = frameOf(p)
  const [c0, c1, c2, c3] = p.corners
  const drop = (c: V3): V3 => [c[0], c[1] - p.thick, c[2]]
  const topQ = [c0, c1, c2, c3]
  const lowQ = topQ.map(drop)
  s.metal.role(p.role).use(PAINT.pale, f.yaw, 1).face(topQ, UP)
  s.metal.use(PAINT.soffit, f.yaw, 1).face(lowQ, DOWN)
  s.metal.use(PAINT.pale, f.yaw)
  const mid = mul(add(add(c0, c1), add(c2, c3)), 0.25)
  for (let k = 0; k < 4; k++) {
    const a = topQ[k]!
    const b = topQ[(k + 1) % 4]!
    const q = [a, b, drop(b), drop(a)]
    s.metal.face(q, sub(lerp(a, b, 0.5), mid))
  }
  s.metal.role('steel').use(PAINT.steel, f.yaw)
  for (const c of topQ) {
    const toMid = norm(sub([mid[0], c[1], mid[2]], c))
    // in 25 cm along both edges: toward the middle by √2 × 0.25 on the diagonal of a rectangle is near enough
    const foot: V3 = add([c[0], 0, c[2]], toMid, 0.35)
    rod(s.metal, foot, add(foot, UP, c[1] - p.thick + 0.03), 0.25, 0.25, [Math.cos(f.yaw), 0, -Math.sin(f.yaw)])
  }
}

/** the slatted roof over the water: a post at each corner, a beam along each long edge (c0 → c3, c1 → c2), slats across
 *  every ~0.9 m running 25 cm past the beams and lapping 3 cm down into them */
const SLAT = { w: 0.2, d: 0.16, pitch: 0.9 }
const BEAM = 0.3
function pergola(s: Sheets, p: Canopy) {
  const f = frameOf(p)
  const [c0, c1, c2, c3] = p.corners
  const top = c0[1]
  const beamY = top - SLAT.d - BEAM / 2 + 0.03
  const at = (c: V3, y: number): V3 => [c[0], y, c[2]]
  const side: V3 = [Math.cos(f.yaw), 0, -Math.sin(f.yaw)]
  s.metal.role(p.role).use(PAINT.slats, f.yaw)
  for (const c of [c0, c1, c2, c3]) rod(s.metal, at(c, 0), at(c, beamY - BEAM / 2 + 0.03), 0.2, 0.2, side)
  for (const [a, b] of [[c0, c3], [c1, c2]] as const) s.metal.bar(at(a, beamY), at(b, beamY), BEAM, BEAM)
  const n = Math.max(4, Math.round(len(sub(c3, c0)) / SLAT.pitch))
  const y = top - SLAT.d / 2 - 0.03
  for (let j = 0; j <= n; j++) {
    const a = at(lerp(c0, c3, j / n), y)
    const b = at(lerp(c1, c2, j / n), y)
    const d = norm(sub(b, a))
    s.metal.bar(add(a, d, -0.25), add(b, d, 0.25), SLAT.w, SLAT.d)
  }
}

function deck(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  const f = frameOf(p)
  const [slab, rails] = piecesOf(p)
  s.paper.role(slab!.role).use(PAINT.deck, f.yaw).geometry(slab!.geometry)
  if (rails) s.metal.role('accent').use(PAINT.steel, f.yaw).geometry(rails.geometry)
}

// ── dispatch ─────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part, parts: Part[]) {
  switch (p.kind) {
    case 'hall':
      if (p.id.endsWith('-canopy-roof')) return roof(s, p)
      return strip(p.id.endsWith('-canopy-band') ? s.paper : s.metal, p, p.id.endsWith('-canopy-band') ? PAINT.band : PAINT.steel)
    case 'beam':
      return column(s, p)
    case 'wall':
      return leaf(s, p)
    case 'box':
      return box(s, p, parts)
    case 'sign':
      return sign(s, p)
    case 'canopy':
      return p.id.startsWith('pergola') ? pergola(s, p) : paleRoof(s, p)
    case 'deck':
      return deck(s, p)
    default:
      for (const piece of piecesOf(p)) s.metal.role(piece.role).use(PAINT.steel, frameOf(p).yaw).geometry(piece.geometry)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number, parts: Part[]) {
  for (const sh of [s.paper, s.metal, s.roof, s.glass]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p, parts)
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role as Role))
}
