// PROTOTYPE — variant M's per-kind cut-paper builders: one function per blueprint kind (the same map as
// ../../massing.ts KINDS), each switching on the part's role (and, for the few one-off parts, its id) to pick its
// papers. Closed things go into `card` (thick cut card, one side, pale cut edges); thin things into `sheet` (single
// sheets, both sides). This map is the reusable piece for the building skill: a new building only needs its blueprint.
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import type { Kind, Part, Role, V3 as BV3 } from '../../blueprint'
import { ROLES, planeY } from '../../blueprint'
import { cladHall, entranceBox, officeBox, rustHut } from './hall'
import { PAPER, paperOf } from './looks'
import { horno3Sign } from './sign'
import { GLOW, PAT, type P2, type Sheet, UP, type V3, add, cross, edgeOf, frameAlong, hex, len, lerp3, mul, norm, shade, sub } from './sheet'

export interface Ctx {
  /** thick cut card, front-faced */
  card: Sheet
  /** thin single sheets, double-sided */
  sheet: Sheet
  /** extra meshes with their own material (the sign's printed face) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material; triangles: number }[]
}

type Builder<K extends Kind> = (p: Extract<Part, { kind: K }>, ctx: Ctx) => void
const v = (p: BV3): V3 => [p[0], p[1], p[2]]

// ── the landmark effects' tags (../../../fx/tag.ts) ─────────────────────────────────────────────────────────────────

/** each role's index in ROLES (aRole) */
export const ROLE = Object.fromEntries(ROLES.map((r, i) => [r, i])) as Record<Role, number>

/** what both sheets tag new vertices with: the part (its index in PARTS), the role, the glow (./sheet.ts GLOW) */
export function tagAs(ctx: Ctx, part: number, role: Role, glow: number = GLOW.FX) {
  for (const s of [ctx.card, ctx.sheet]) {
    s.part = part
    s.role = ROLE[role]
    s.glow = glow
  }
}

/** draws `fn` with both sheets' role (and glow) switched: rails in 'accent', panes in 'glass', cladding unlit */
export function asRole(ctx: Ctx, role: Role, fn: () => void, glow?: number) {
  ctx.sheet.as(ROLE[role], () => ctx.card.as(ROLE[role], fn, glow), glow)
}

// ── vessels: faceted folded paper in courses, bands as proud collars ────────────────────────────────────────────────

/** the profile's radius at height y (relative) */
function radiusAt(profile: [number, number][], y: number) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return profile[profile.length - 1]![0]
}

/**
 * The profile as stacked courses of paper, like H's sheets but cleaner: tall rows split into courses no taller than
 * `course`, each course's foot standing `lip` proud of the one below, so a thin shadowed ledge marks every joint.
 * Returns the new profile and each row's tone (0 / 1 alternating courses, 2 a ledge).
 */
function courses(profile: [number, number][], course: number, lip: number) {
  const sub: [number, number][] = [profile[0]!]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    const n = Math.max(1, Math.ceil((y1 - y0) / course - 0.2))
    for (let k = 1; k <= n; k++) sub.push([r0 + ((r1 - r0) * k) / n, y0 + ((y1 - y0) * k) / n])
  }
  const prof: [number, number][] = []
  const tone: number[] = []
  let c = 0
  const push = (q: [number, number], t: number) => {
    if (prof.length) tone.push(t)
    prof.push(q)
  }
  for (let i = 1; i < sub.length; i++) {
    const a = sub[i - 1]!
    const b = sub[i]!
    const walled = a[0] > 0.5 && b[0] > 0.5 && b[1] - a[1] > 0.8
    if (i === 1) push(walled ? [a[0] + lip, a[1]] : a, 2)
    else if (walled) push([a[0] + lip, a[1]], 2)
    push(b, walled ? c++ % 2 : c % 2)
  }
  return { prof, tone }
}

/** open-topped vessels show a dark inside */
const OPEN = /^(stack-|horn-|cup-|stove-|dust-|silo-)/

function vessel(p: Extract<Part, { kind: 'vessel' }>, ctx: Ctx) {
  const at = v(p.at)
  const sides = p.sides ?? 16
  const yaw = p.yaw ?? 0
  const top = p.profile[p.profile.length - 1]!
  if (p.role === 'grey') {
    cladVessel(ctx, at, p.profile, sides, yaw)
    return
  }
  const papers = p.role === 'rust' ? PAPER.rust : PAPER.steel
  const { prof, tone } = courses(p.profile, p.role === 'steel' ? 5.5 : 3, top[0] > 2 || p.profile[0]![0] > 2 ? 0.1 : 0.05)
  // courses alternate between two papers; the ledges under each course's foot are in shadow
  ctx.card.lathe(at, prof, sides, yaw, (row) => (tone[row] === 2 ? shade(papers[1]!, -0.3) : papers[tone[row]!]!), top[0] > 0.01 && OPEN.test(p.id) ? PAPER.hole : undefined)
  // the bands: proud collars of rust-dark paper (a band's y is from `at`, like the profile)
  for (const b of p.bands ?? []) {
    const r = radiusAt(p.profile, b)
    const hgt = r > 3 ? 0.8 : 0.5
    const rr = Math.max(radiusAt(p.profile, b - hgt / 2), radiusAt(p.profile, b + hgt / 2))
    ctx.card.collar(at, rr - 0.05, rr + (r > 3 ? 0.2 : 0.12), b - hgt / 2, b + hgt / 2, sides, yaw, PAPER.seam)
  }
  // a rust lip round an open top
  if (top[0] > 0.3 && OPEN.test(p.id)) ctx.card.collar(at, top[0] - 0.05, top[0] + 0.12, top[1] - 0.45, top[1], sides, yaw, p.role === 'rust' ? PAPER.rust[2]! : PAPER.seam)
}

/** a grey clad round body (the hearth house, the drum): a dark backing lathe, its walls wrapped in bands of grey panels, ribs at the corners */
function cladVessel(ctx: Ctx, at: V3, profile: [number, number][], sides: number, yaw: number) {
  ctx.card.lathe(at, profile, sides, yaw, (row) => {
    const [r0] = profile[row]!
    const [r1] = profile[row + 1]!
    return Math.abs(r1 - r0) < 1e-3 ? PAPER.greyBack : PAPER.roof
  })
  // the vertical wall runs of the profile get the cladding
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (Math.abs(r1 - r0) > 1e-3 || y1 - y0 < 3) continue
    const H = y1 - y0
    const bands: [number, number, THREE.Color][] = [
      [y0, y0 + 1.1, PAPER.greyPlinth],
      [y0 + 1.3, y0 + 1.3 + (H - 1.5) / 2 - 0.1, PAPER.grey[0]!],
      [y0 + 1.3 + (H - 1.5) / 2 + 0.1, y1 - 0.15, PAPER.grey[2]!],
    ]
    ctx.card.pattern = PAT.LOUVRE
    for (const [a, b, c] of bands) ctx.card.collar(at, r0 - 0.05, r0 + 0.18, a, b, sides, yaw, c)
    ctx.card.pattern = PAT.PLAIN
    // pale ribs at the corners of a polygonal body
    if (sides <= 10) {
      for (let k = 0; k < sides; k++) {
        const ang = yaw + (k / sides) * Math.PI * 2
        const d: V3 = [Math.cos(ang), 0, -Math.sin(ang)]
        const base = add(at, mul(d, r0 + 0.2))
        ctx.card.bar(add(base, [0, y0 + 0.2, 0]), add(base, [0, y1, 0]), cross(d, UP), 0.45, 0.3, PAPER.rib)
      }
    }
  }
}

// ── pipes: mitred charcoal paper tubes with rust flanges ────────────────────────────────────────────────────────────

function pipe(p: Extract<Part, { kind: 'pipe' }>, ctx: Ctx) {
  const pts = p.points.map(v)
  const sides = p.r >= 1 ? 12 : 8
  ctx.card.tube(pts, p.r, sides, (i) => (i % 2 ? PAPER.steel[0]! : PAPER.steel[2]!), !!p.closed, PAPER.hole)
  // flanges: at the corners, near the ends, and every ~9 m along a long run
  const flange = (c: V3, d: V3) => ctx.card.tube([sub(c, mul(d, 0.3)), add(c, mul(d, 0.3))], p.r + Math.max(0.12, p.r * 0.12), sides, () => PAPER.seam, false, shade(PAPER.seam, -0.2))
  const n = pts.length
  const segs = p.closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % n]!
    const L = len(sub(b, a))
    const d = norm(sub(b, a))
    const k = Math.floor(L / 9)
    for (let j = 1; j <= k; j++) flange(lerp3(a, b, j / (k + 1)), d)
    if (!p.closed && i === 0 && L > 3) flange(add(a, mul(d, Math.min(1.2, L * 0.2) + p.r * 0.5)), d)
    if (!p.closed && i === segs - 1 && L > 3) flange(sub(b, mul(d, Math.min(1.2, L * 0.2) + p.r * 0.5)), d)
  }
  if (p.closed) for (let i = 0; i < n; i += 4) flange(pts[i]!, norm(sub(pts[(i + 1) % n]!, pts[(i + n - 1) % n]!)))
}

// ── lattices: chords as folded bars, the web as rust paper strips ───────────────────────────────────────────────────

/** the across (w) and the other way (d) directions of a member from → to; a vertical one turned by yaw */
function memberFrame(from: V3, to: V3, yaw = 0) {
  const ax = sub(to, from)
  const L = len(ax)
  const a = mul(ax, 1 / L)
  const w: V3 = Math.abs(a[1]) > 0.985 ? [Math.cos(yaw), 0, -Math.sin(yaw)] : norm(cross(a, UP))
  const d = norm(cross(w, a))
  return { a, L, w, d }
}

export function lattice(ctx: Ctx, from: V3, to: V3, width: number, depth: number, yaw: number | undefined, web: THREE.Color, chord: THREE.Color) {
  const { a, L, w, d } = memberFrame(from, to, yaw)
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(w, (i! * width) / 2), mul(d, (j! * depth) / 2)))
  const ch = Math.min(0.5, Math.max(0.14, Math.min(width, depth) * 0.12))
  for (const c of corners) ctx.card.bar(add(from, c), add(to, c), w, ch, ch, chord, false)
  const bays = Math.max(1, Math.round(L / Math.max(1.8, Math.max(width, depth) * 1.15)))
  for (let f = 0; f < 4; f++) {
    const c0 = corners[f]!
    const c1 = corners[(f + 1) % 4]!
    for (let b = 0; b <= bays; b++) {
      const s0 = add(from, mul(a, (L * b) / bays))
      ctx.sheet.strip(add(s0, c0), add(s0, c1), a, ch * 0.8, web)
      if (b === bays) continue
      const s1 = add(from, mul(a, (L * (b + 1)) / bays))
      const [p0, p1] = (b + f) % 2 ? [c0, c1] : [c1, c0]
      ctx.sheet.strip(add(s0, p0), add(s1, p1), a, ch * 0.7, web)
    }
  }
  return { a, L, w, d }
}

function truss(p: Extract<Part, { kind: 'truss' }>, ctx: Ctx) {
  const rust = p.role === 'rust'
  const web = rust ? PAPER.rust[0]! : PAPER.steel[2]!
  const chord = rust ? PAPER.rust[1]! : PAPER.steel[1]!
  const f = lattice(ctx, v(p.from), v(p.to), p.width, p.depth, p.yaw, web, chord)
  if (p.id === 'skip-bridge') {
    // the skip track along its floor and the skip car halfway up
    const floor = mul(f.d, -p.depth / 2 + 0.35)
    const from = v(p.from)
    const to = v(p.to)
    for (const s of [-0.9, 0.9]) ctx.card.bar(add(add(from, floor), mul(f.w, s)), add(add(to, floor), mul(f.w, s)), f.w, 0.22, 0.22, PAPER.steel[1]!, false)
    const c = add(lerp3(from, to, 0.62), add(floor, mul(f.d, 0.9)))
    ctx.card.bar(sub(c, mul(f.a, 1.3)), add(c, mul(f.a, 1.3)), f.w, 2.2, 1.6, PAPER.rust[2]!)
  }
}

// ── solid members, decks, rails, stairs ─────────────────────────────────────────────────────────────────────────────

function beam(p: Extract<Part, { kind: 'beam' }>, ctx: Ctx) {
  const from = v(p.from)
  const to = v(p.to)
  const { w } = memberFrame(from, to, p.yaw)
  if (p.role === 'glass') {
    // the elevator's glass shaft, with a rust frame along its edges
    ctx.card.pattern = PAT.GLASS
    ctx.card.bar(from, to, w, p.width, p.depth, PAPER.glass)
    ctx.card.pattern = PAT.PLAIN
    return
  }
  ctx.card.bar(from, to, w, p.width, p.depth, p.role === 'rust' ? PAPER.rust[1]! : paperOf(p.role))
}

/** railings along a polyline's edges: toe board, mid and top rails, posts, in the rail paper */
export function railings(sheet: Sheet, outline: P2[], y: number, flags: boolean | boolean[], c: THREE.Color, closed = true) {
  const n = outline.length
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    if (flags === false || (Array.isArray(flags) && !flags[i])) continue
    const [x0, z0] = outline[i]!
    const [x1, z1] = outline[(i + 1) % n]!
    const a: V3 = [x0, y, z0]
    const b: V3 = [x1, y, z1]
    const L = len(sub(b, a))
    if (L < 0.3) continue
    const along = norm(sub(b, a))
    sheet.strip(add(a, [0, 1.1, 0]), add(b, [0, 1.1, 0]), UP, 0.12, c)
    sheet.strip(add(a, [0, 0.58, 0]), add(b, [0, 0.58, 0]), UP, 0.07, c)
    sheet.strip(add(a, [0, 0.09, 0]), add(b, [0, 0.09, 0]), UP, 0.16, shade(c, -0.25))
    const posts = Math.max(1, Math.round(L / 2))
    for (let k = 0; k <= posts; k++) {
      const q = lerp3(a, b, k / posts)
      sheet.strip(q, add(q, [0, 1.1, 0]), along, 0.09, c)
    }
  }
}

function deck(p: Extract<Part, { kind: 'deck' }>, ctx: Ctx) {
  const ground = p.role === 'concrete'
  const top = ground ? PAPER.concrete : p.role === 'rust' ? PAPER.rustDeck : PAPER.steelDeck
  // the paving is lit at night by M's own lanterns (./paper.ts), not the stage's lamp grid
  if (ground) ctx.card.glow = GLOW.OFF
  ctx.card.card(p.outline, [], { o: [0, p.y, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, -p.thick, 0, top, {
    back: ground ? false : shade(top, -0.35),
    edge: ground ? PAPER.concreteDark : edgeOf(top, 0.3),
    pattern: ground ? PAT.PAVING : PAT.PLAIN,
  })
  if (p.rails !== false) asRole(ctx, 'accent', () => railings(ctx.sheet, p.outline, p.y, p.rails as boolean | boolean[], p.railRole === 'accent' ? PAPER.rail : paperOf(p.railRole ?? p.role)))
}

/** one straight flight: a zig-zag folded strip of treads and risers between two stringers, a handrail each side */
export function flight(ctx: Ctx, lo: V3, hi: V3, width: number, rise = 0.33) {
  const run = sub([hi[0], 0, hi[2]], [lo[0], 0, lo[2]])
  const along = norm(run)
  const side = norm(cross(along, UP))
  const half = mul(side, width / 2)
  const steps = Math.max(2, Math.ceil((hi[1] - lo[1]) / rise))
  const dy = (hi[1] - lo[1]) / steps
  const tread = mul(run, 1 / steps)
  for (let k = 0; k < steps; k++) {
    const p = add(lo, add(mul(tread, k), [0, dy * k, 0]))
    const q = add(p, [0, dy, 0])
    // riser, then tread
    ctx.sheet.quad(sub(p, half), add(p, half), add(q, half), sub(q, half), mul(along, -1), PAPER.rust[2]!)
    const r = add(q, tread)
    ctx.sheet.quad(sub(q, half), add(q, half), add(r, half), sub(r, half), UP, PAPER.rust[0]!)
  }
  for (const s of [-1, 1]) {
    const o = mul(side, (s * width) / 2)
    ctx.sheet.strip(add(add(lo, o), [0, 0.1, 0]), add(add(hi, o), [0, 0.1, 0]), UP, 0.45, PAPER.rust[1]!)
    asRole(ctx, 'accent', () => {
      ctx.sheet.strip(add(add(lo, o), [0, 1.05, 0]), add(add(hi, o), [0, 1.05, 0]), UP, 0.1, PAPER.rail)
      const posts = Math.max(1, Math.round(len(sub(hi, lo)) / 3))
      for (let k = 0; k <= posts; k++) {
        const q = add(lerp3(lo, hi, k / posts), o)
        ctx.sheet.strip(add(q, [0, 0.2, 0]), add(q, [0, 1.05, 0]), along, 0.08, PAPER.rail)
      }
    })
  }
}

function stair(p: Extract<Part, { kind: 'stair' }>, ctx: Ctx) {
  const lo = v(p.from)
  const hi = v(p.to)
  flight(ctx, lo, hi, p.width, hi[1] - lo[1] > 30 ? 0.5 : 0.33)
}

// ── blocks ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function box(p: Extract<Part, { kind: 'box' }>, ctx: Ctx) {
  const at = v(p.at)
  const yaw = p.yaw ?? 0
  if (p.id === 'entrance') return entranceBox(ctx, at, p.size, yaw)
  if (p.id === 'office') return officeBox(ctx, at, p.size, yaw)
  if (p.id.startsWith('gas-door')) return ctx.card.box(at, p.size, yaw, PAPER.red, shade(PAPER.red, 0.1))
  if (p.id === 'office-solar') {
    ctx.card.box(at, p.size, yaw, hex('#c3c7cc'))
    ctx.card.pattern = PAT.SOLAR
    ctx.card.box(add(at, [0, p.size[1], 0]), [p.size[0] - 0.4, 0.06, p.size[2] - 0.4], yaw, PAPER.solar, PAPER.solar)
    ctx.card.pattern = PAT.PLAIN
    return
  }
  if (p.role === 'glass') {
    ctx.card.pattern = PAT.GLASS
    ctx.card.box(at, p.size, yaw, PAPER.glass, shade(PAPER.glass, -0.3))
    ctx.card.pattern = PAT.PLAIN
    return
  }
  if (p.id.startsWith('planter')) {
    // the stepped planter: brick-red edges, a planted bed on each step
    ctx.card.box(at, p.size, yaw, p.role === 'green' ? PAPER.green[0]! : PAPER.red, p.role === 'green' ? PAPER.green[1]! : shade(PAPER.red, 0.1))
    return
  }
  if (p.role === 'rust') {
    // the hoist house: rust walls, a darker roof card overhanging
    ctx.card.box(at, p.size, yaw, PAPER.rust[1]!)
    ctx.card.box(add(at, [0, p.size[1], 0]), [p.size[0] + 0.6, 0.25, p.size[2] + 0.6], yaw, PAPER.rust[2]!, PAPER.rust[2]!)
    return
  }
  if (p.role === 'concrete') {
    ctx.card.box(at, p.size, yaw, PAPER.concreteDark, PAPER.concrete)
    return
  }
  ctx.card.box(at, p.size, yaw, paperOf(p.role))
}

function hall(p: Extract<Part, { kind: 'hall' }>, ctx: Ctx) {
  if (p.role === 'grey') cladHall(ctx, p)
  else rustHut(ctx, p)
}

// ── the sunflower disc: a white rim, curved ribs crossing over the glass, the round centre ──────────────────────────

function disc(p: Extract<Part, { kind: 'disc' }>, ctx: Ctx) {
  const [x, top, z] = p.at
  const c: V3 = [x, 0, z]
  ctx.card.lathe(c, [[p.r, 0], [p.r + 0.8, 0], [p.r + 0.8, top], [p.r - 0.2, top], [p.r - 0.2, top - 0.8]], 48, 0, (row) => (row === 2 ? PAPER.white : shade(PAPER.white, -0.12)))
  // the glass, set down inside the rim
  asRole(ctx, 'glass', () => ctx.card.card(Array.from({ length: 48 }, (_, k) => [x + (p.r - 0.1) * Math.cos((k / 48) * Math.PI * 2), z + (p.r - 0.1) * Math.sin((k / 48) * Math.PI * 2)] as P2), [], { o: [0, top - 0.7, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, -0.1, 0, hex('#8fb2bf'), { back: false, edge: false }))
  // the ribs: two families of curved strips, sweeping each way from the hub to the rim (a sunflower's florets)
  const y = top - 0.35
  for (const turn of [1, -1]) {
    for (let k = 0; k < p.ribs; k++) {
      const a0 = (k / p.ribs) * Math.PI * 2
      const pts: V3[] = []
      for (let s = 0; s <= 4; s++) {
        const t = s / 4
        const r = p.hub + (p.r - 0.2 - p.hub) * t
        const a = a0 + turn * 0.55 * t
        pts.push([x + r * Math.cos(a), y + 0.02 * (turn + 1), z + r * Math.sin(a)])
      }
      for (let s = 0; s < 4; s++) {
        const d = norm(sub(pts[s + 1]!, pts[s]!))
        ctx.sheet.strip(pts[s]!, pts[s + 1]!, cross(d, UP), 0.45, PAPER.white)
      }
    }
  }
  ctx.card.lathe(c, [[p.hub, top - 0.8], [p.hub, top + 0.3], [p.hub - 0.6, top + 0.5], [0, top + 0.5]], 32, 0, (row) => (row === 0 ? shade(PAPER.white, -0.05) : PAPER.white))
}

// ── the green roof: a planted slope of cut green paper, its retaining edge, drifts of other greens ──────────────────

function slope(p: Extract<Part, { kind: 'slope' }>, ctx: Ctx) {
  const Y = (x: number, z: number) => Math.max(0.05, planeY(p.plane, x, z))
  const hole = (h: { at: [number, number]; r: number }, n: number): P2[] => Array.from({ length: n }, (_, k) => [h.at[0] + h.r * Math.cos((k / n) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / n) * Math.PI * 2)])
  const holes = p.holes.map((h) => hole(h, h.r > 8 ? 40 : 16))
  const ol = p.outline
  const tris = THREE.ShapeUtils.triangulateShape(ol.map(([a, b]) => new THREE.Vector2(a, b)), holes.map((h) => h.map(([a, b]) => new THREE.Vector2(a, b))))
  const all = [...ol, ...holes.flat()]
  const nrm = norm(cross(sub(v(p.plane[1]), v(p.plane[0])), sub(v(p.plane[2]), v(p.plane[0]))))
  const n: V3 = nrm[1] < 0 ? mul(nrm, -1) : nrm
  ctx.card.pattern = PAT.PLANTING
  const i0 = ctx.card.pos.length / 3
  for (const [x, z] of all) ctx.card.vert([x, Y(x, z), z], n, PAPER.green[0]!)
  for (const [a, b, c] of tris) ctx.card.tri(i0 + a!, i0 + b!, i0 + c!, n)
  ctx.card.pattern = PAT.PLAIN
  // the retaining edge, in concrete: round the outline (facing out) and round the holes (facing into them)
  const edge = (loop: P2[], outward: boolean) => {
    for (let i = 0; i < loop.length; i++) {
      const [x0, z0] = loop[i]!
      const [x1, z1] = loop[(i + 1) % loop.length]!
      const mid: P2 = [(x0 + x1) / 2, (z0 + z1) / 2]
      const cen = outward ? centroid(ol) : centroid(loop)
      let out: V3 = norm([z1 - z0, 0, -(x1 - x0)])
      const toMid: V3 = [mid[0] - cen[0], 0, mid[1] - cen[1]]
      if ((out[0] * toMid[0] + out[2] * toMid[2] < 0) === outward) out = mul(out, -1)
      ctx.card.quad([x0, 0, z0], [x1, 0, z1], [x1, Y(x1, z1) + 0.12, z1], [x0, Y(x0, z0) + 0.12, z0], out, PAPER.concreteDark)
      // its cap, a pale strip along the top
      ctx.card.quad([x0, Y(x0, z0) + 0.12, z0], [x1, Y(x1, z1) + 0.12, z1], [x1 - out[0] * 0.35, Y(x1, z1) + 0.12, z1 - out[2] * 0.35], [x0 - out[0] * 0.35, Y(x0, z0) + 0.12, z0 - out[2] * 0.35], UP, PAPER.concrete)
    }
  }
  edge(ol, true)
  for (const h of holes) edge(h, false)
}

const centroid = (pts: P2[]): P2 => {
  let x = 0
  let z = 0
  for (const [a, b] of pts) {
    x += a
    z += b
  }
  return [x / pts.length, z / pts.length]
}

// ── the muro de riel: a dark backing card with rust rails standing through it ────────────────────────────────────────

function wall(p: Extract<Part, { kind: 'wall' }>, ctx: Ctx) {
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const L = len(sub(b, a))
  const along = norm(sub(b, a))
  const f = { o: a, u: along, v: UP, n: cross(along, UP) }
  ctx.card.card([[0, 0], [L, 0], [L, p.height - 0.3], [0, p.height - 0.3]], [], f, -p.thick * 0.2, p.thick * 0.2, hex('#3a2a22'))
  const pitch = Math.max(p.rail * 5, 0.9)
  const n = Math.floor(L / pitch)
  const across = cross(along, UP)
  for (let k = 0; k <= n; k++) {
    const q = add(a, mul(along, (L * k) / n))
    const hgt = p.height - (k % 3 === 1 ? 0.25 : 0)
    ctx.card.bar(q, add(q, [0, hgt, 0]), along, 0.34, p.thick, PAPER.rust[k % 2]!, true)
  }
  ctx.card.bar(add(a, [0, p.height - 0.5, 0]), add(b, [0, p.height - 0.5, 0]), across, p.thick + 0.1, 0.2, PAPER.rust[2]!)
}

// ── canopies: the terrace's flat roof card, the sail on its posts ────────────────────────────────────────────────────

function canopy(p: Extract<Part, { kind: 'canopy' }>, ctx: Ctx) {
  const cs = p.corners.map(v)
  if (p.role === 'steel') {
    // a black slatted pergola: a frame of dark bars round the top, slats across it, posts to the ground
    const [c0, c1, c2, c3] = cs as [V3, V3, V3, V3]
    const t = p.thick
    const drop: V3 = [0, -t / 2, 0]
    for (const [a, b] of [[c0, c1], [c1, c2], [c2, c3], [c3, c0]] as const) ctx.card.bar(add(a, drop), add(b, drop), UP, 0.22, t, PAPER.lampPost)
    const n = Math.max(2, Math.round(len(sub(c1, c0)) / 0.55))
    for (let k = 1; k < n; k++) ctx.card.bar(add(lerp3(c0, c1, k / n), drop), add(lerp3(c3, c2, k / n), drop), UP, 0.1, t * 0.8, shade(PAPER.lampPost, 0.08))
    for (const c of cs) ctx.card.bar([c[0], 0, c[2]], c, [1, 0, 0], 0.22, 0.22, PAPER.lampPost)
    return
  }
  if (p.thick > 0.1) {
    const y = cs[0]![1]
    ctx.card.card(cs.map(([x, , z]) => [x, z] as P2), [], { o: [0, y, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, -p.thick, 0, PAPER.white, { back: hex('#c9c4ba'), edge: hex('#dcd6ca') })
  } else {
    // the sail: a saddle of white paper, a hem strip round it
    const [c0, c1, c2, c3] = cs as [V3, V3, V3, V3]
    const at = (u: number, w: number) => lerp3(lerp3(c0, c1, u), lerp3(c3, c2, u), w)
    const N = 5
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = at(i / N, j / N)
      const b = at((i + 1) / N, j / N)
      const c = at((i + 1) / N, (j + 1) / N)
      const d = at(i / N, (j + 1) / N)
      let n = norm(cross(sub(b, a), sub(d, a)))
      if (n[1] < 0) n = mul(n, -1)
      ctx.sheet.quad(a, b, c, d, n, shade(PAPER.white, ((i + j) % 2) * -0.04))
    }
  }
  if (p.posts) {
    for (const c of cs) {
      ctx.card.bar([c[0], 0, c[2]], add(c, [0, 0.3, 0]), [1, 0, 0], 0.22, 0.22, PAPER.lampPost)
      ctx.card.box([c[0], 0, c[2]], [0.7, 0.3, 0.7], 0, PAPER.concreteDark)
    }
  }
}

// ── the sign, the banners ────────────────────────────────────────────────────────────────────────────────────────────

function sign(p: Extract<Part, { kind: 'sign' }>, ctx: Ctx) {
  const face = horno3Sign(ctx.card, p.text, v(p.at), p.yaw, p.size)
  // the printed face rises and glows with its board
  tagPart(face.geometry, ctx.card.part, ctx.card.role)
  ctx.extra.push(face)
}

function flags(p: Extract<Part, { kind: 'flags' }>, ctx: Ctx) {
  const a = v(p.from)
  const b = v(p.to)
  const along = norm(sub(b, a))
  const out: V3 = norm(cross(UP, along))
  const facing: V3 = out[2] < 0 ? mul(out, -1) : out
  // the rod they hang from, on two brackets back to the wall
  ctx.card.bar(sub(a, mul(along, 0.8)), add(b, mul(along, 0.8)), UP, 0.14, 0.14, PAPER.lampPost)
  for (const q of [sub(a, mul(along, 0.6)), add(b, mul(along, 0.6))]) ctx.card.bar(q, sub(q, mul(facing, 0.14)), UP, 0.12, 0.12, PAPER.lampPost)
  const [w, h] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = lerp3(a, b, p.count > 1 ? k / (p.count - 1) : 0.5)
    const c = PAPER.fiesta[k % PAPER.fiesta.length]!
    const f = { o: sub(q, [0, 0.1, 0]), u: along, v: UP, n: facing }
    // a banner with a swallowtail, and a smaller cut diamond of pale paper layered on it
    ctx.card.card([[-w / 2, 0], [w / 2, 0], [w / 2, -h], [0, -h + w * 0.45], [-w / 2, -h]], [], f, -0.03, 0.03, c, { back: shade(c, -0.25) })
    const cy = -h * 0.42
    const r = w * 0.32
    ctx.card.card([[0, cy + r * 1.4], [r, cy], [0, cy - r * 1.4], [-r, cy]], [], f, 0.03, 0.07, hex('#f7eedc'), { back: false })
  }
}

// ── boulders: faceted stones, each facet its own shade of paper ──────────────────────────────────────────────────────

function rock(p: Extract<Part, { kind: 'rock' }>, ctx: Ctx) {
  const g = new THREE.IcosahedronGeometry(p.r, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  let s = p.seed * 9301 + 49297
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
  const jitter = new Map<string, number>()
  const P: V3[] = []
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    if (!jitter.has(key)) jitter.set(key, 0.8 + rnd() * 0.4)
    const k = jitter.get(key)!
    P.push([p.at[0] + pos.getX(i) * k, p.at[1] + p.r * 0.45 + pos.getY(i) * k * 0.7, p.at[2] + pos.getZ(i) * k])
  }
  g.dispose()
  const c: V3 = [p.at[0], p.at[1] + p.r * 0.45, p.at[2]]
  for (let i = 0; i < P.length; i += 3) {
    const [a, b, d] = [P[i]!, P[i + 1]!, P[i + 2]!]
    let n = norm(cross(sub(b, a), sub(d, a)))
    const mid = mul(add(add(a, b), d), 1 / 3)
    if (n[0] * (mid[0] - c[0]) + n[1] * (mid[1] - c[1]) + n[2] * (mid[2] - c[2]) < 0) n = mul(n, -1)
    ctx.card.poly([a, b, d], n, PAPER.stone[(i / 3) % 2]!)
  }
}

export const KINDS_M: { [K in Kind]: Builder<K> } = { vessel, pipe, truss, beam, deck, stair, box, hall, disc, slope, wall, canopy, sign, flags, rock }

/** builds one part (index `i` in PARTS), every vertex tagged with it and, unless a builder says otherwise, its role */
export function buildPart(p: Part, i: number, ctx: Ctx) {
  tagAs(ctx, i, p.role)
  ;(KINDS_M[p.kind] as Builder<Kind>)(p as never, ctx)
}

