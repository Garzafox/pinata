// PROTOTYPE — the Grúa Portal, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler → papers →
// one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic). Horno 3 L lays its trusses on the maquette's
// members; here every member is a real bar with depth (no card strips), on the maquette's own lines (the kit's
// trussMembers, which walk mode collides with), so nothing is a flat card that shimmers edge-on from afar.
//   lattices   the side girders, the end frames, the legs and the sill ties: square chords, ties and braces as bars a
//              little thinner and lying in their faces at different depths (no two faces flush); braces left off faces
//              under 0.9 m; the end frames' chords thinner than the girders' they run into; extra ties round each leg
//              (the knee braces' level among
//              them, so the knees end on a member), bearing plates under the girders where the knees meet them
//   beams      the ties under the girder, the knee braces: rust bars; the trolley a charcoal crab with rust carriages
//              on the girders' bottom chords and a hoist drum; the ladder its stiles, rungs and cage, its stiles run
//              on over the top chord (the walkway's handrail) and down onto the grating
//   decks      the walkway (inside the girder, no railings of its own: the top chords are its handrails) and the
//              platforms: a grating sheet (its slots cut by ../l.ts gratingPaper) in a frame of edge bars, the
//              walkway's bearers across it, the platforms' railings (the maquette's, ending in posts); the cab's
//              platform hung on four rods from two new ties under the girder; each landing (the north-east leg's
//              railed platform among them) on a bracket and a strut off its leg's chord, with railings round its open
//              sides; the plaza on its own depth layer
//   stairs     two stringers, bar treads, a handrail and a mid-rail each side on posts (shared with the landings')
//   boxes      the pads in concrete; the trucks in charcoal with a rust bolster carrying the leg's full width and two
//              wheels a side; the cab in rust with a dark window band and a roof cap; the bench with its pale seat
//   walls      the retaining wall in concrete, its pale coping (each run's at its own height, so the corner's laps)
// Every face is tagged with its part's index and its role (rails 'accent', the cab's windows 'glass').
import { piecesOf, trussMembers } from '../../../kit/massing'
import { type Beam, type Box, type Deck, type Part, RAIL_MID, RAIL_TOP, type Stair, type Truss, type V3, type Wall } from '../../../kit/parts'
import { type Sheet, add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { PARTS } from '../../blueprint'
import { U, V, YAW_U, uv } from '../../info'
import { PAINT, type Paint } from './paint'

export interface Sheets {
  /** the steelwork, the machinery and the railings (Horno 3 L's paper) */
  steel: Sheet
  /** the gratings (the grating paper: slots cut near, solid far) */
  grating: Sheet
  /** the concrete: pads, wall, bench */
  paper: Sheet
  /** the cab's window band (the kit's mirror paper) */
  glass: Sheet
  /** the plaza (its own depth layer) */
  ground: Sheet
}

/** the tile frame: the crane's (rows along the girder) */
const FRAME = YAW_U
const UP: V3 = [0, 1, 0]
const Uv: V3 = [U[0], 0, U[1]]
const Vv: V3 = [V[0], 0, V[1]]

/** a railing's section (the maquette's): top rail, mid-rail, posts, how far a rail runs on into its post */
const TOP_RAIL = 0.09
const MID_RAIL = 0.05
const POST = 0.1
const INTO_POST = 0.04

// ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────

const byId = new Map(PARTS.map((p) => [p.id, p]))
const part = <K extends Part['kind']>(id: string, kind: K) => {
  const p = byId.get(id)
  if (p?.kind !== kind) throw new Error(`[grua L] ${id} isn't a ${kind}`)
  return p as Extract<Part, { kind: K }>
}
const flat = (q: V3): V3 => [q[0], 0, q[2]]
/** a horizontal direction square to d (or x if d is vertical) */
const across = (d: V3): V3 => {
  const s = cross(d, UP)
  return len(s) < 1e-6 ? [1, 0, 0] : norm(s)
}

/** a part's pieces laid on a sheet in one paper (`skipDown`: without its downward faces, on the ground) */
function laid(sheet: Sheet, p: Part, paint: Paint, skipDown = false, only?: number) {
  piecesOf(p).forEach((piece, i) => {
    if (only !== undefined && i !== only) return piece.geometry.dispose()
    sheet.use(paint, FRAME)
    if (!skipDown) return sheet.geometry(piece.geometry)
    const g = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry
    const pos = g.getAttribute('position')
    for (let k = 0; k + 2 < pos.count; k += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => [pos.getX(k + j), pos.getY(k + j), pos.getZ(k + j)] as V3) as [V3, V3, V3]
      const n = cross(sub(b, a), sub(c, a))
      if (len(n) < 1e-9 || n[1] / len(n) < -0.9) continue
      sheet.tri(a, b, c)
    }
    if (g !== piece.geometry) g.dispose()
    piece.geometry.dispose()
  })
}

/** a block: its base centre, size (x along its yaw, y up, z across), its sides' courses up from the foot and its top;
 *  no floor unless asked */
function block(sheet: Sheet, at: V3, size: V3, yaw: number, courses: [number, Paint, boolean?][], top: Paint | null, floor: Paint | null = null, glass?: Sheet) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const [sx, sy, sz] = size
  const P = (x: number, y: number, z: number): V3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c]
  const corners: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  const role = sheet.currentRole
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k]!
    const [x1, z1] = corners[(k + 1) % 4]!
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const out: V3 = [mx * c + mz * s, 0, -mx * s + mz * c]
    let y = 0
    for (const [h, paint, isGlass] of courses) {
      const y1 = Math.min(h, sy)
      if (y1 <= y) continue
      const sh = isGlass && glass ? glass.role('glass') : sheet
      sh.use(paint, yaw).face([P(x0, y, z0), P(x1, y, z1), P(x1, y1, z1), P(x0, y1, z0)], out)
      y = y1
    }
  }
  sheet.role(role)
  if (top) sheet.use(top, yaw).face(corners.map(([x, z]) => P(x, sy, z)), UP)
  if (floor) sheet.use(floor, yaw).face(corners.map(([x, z]) => P(x, 0, z)), [0, -1, 0])
}

/** a square post standing on `foot`, to just over the top rail */
function post(sheet: Sheet, foot: V3, along: V3) {
  const f = flat(along)
  sheet.bar(foot, add(foot, [0, RAIL_TOP + POST / 2, 0]), POST, POST, len(f) < 1e-6 ? [1, 0, 0] : norm(f))
}
/** a rail p → q (its centre line), run on into the posts at both ends */
function rail(sheet: Sheet, p: V3, q: V3, size: number) {
  const d = norm(sub(q, p))
  sheet.bar(add(p, d, -INTO_POST), add(q, d, INTO_POST), size, size, across(d))
}

/** posts already drawn (a landing's corner post is the flight's end post too) */
type Posts = V3[]
function postOnce(sheet: Sheet, posts: Posts, foot: V3, along: V3) {
  if (posts.some((q) => Math.hypot(q[0] - foot[0], q[1] - foot[1], q[2] - foot[2]) < 0.06)) return
  posts.push(foot)
  post(sheet, foot, along)
}
/** a railing from foot a to foot b (floor points): top rail and mid-rail, posts at both ends (once) and every ~`every` m */
function railing(sheet: Sheet, posts: Posts, a: V3, b: V3, every = 1.6) {
  const d = sub(b, a)
  for (const [dy, size] of [[RAIL_TOP, TOP_RAIL], [RAIL_MID, MID_RAIL]] as const) rail(sheet, add(a, [0, dy, 0]), add(b, [0, dy, 0]), size)
  postOnce(sheet, posts, a, d)
  postOnce(sheet, posts, b, d)
  const n = Math.max(1, Math.round(len(d) / every))
  for (let k = 1; k < n; k++) postOnce(sheet, posts, lerp(a, b, k / n), d)
}

// ── lattices ──────────────────────────────────────────────────────────────────────────────────────────────────────

interface LatticeLook {
  chord: number
  /** a tie's and a brace's section: [width in its face, thickness across it] */
  tie: [number, number]
  brace: [number, number]
  /** faces narrower than this get no braces (only their ties) */
  narrow: number
  /** leave the top face's members to the deck laid on it */
  skipTop?: boolean
  /** chords run on this far past both ends (into the solids they meet) */
  into?: number
  /** extra ties round all four faces at these distances along the axis */
  extra?: number[]
  /** bearing plates across the bottom face at these distances (their width along the axis) */
  plates?: [number, number][]
}

function lattice(s: Sheets, p: Truss, look: LatticeLook) {
  const ms = trussMembers(p)
  const chords = ms.filter((m) => m.kind === 'chord')
  const axis = norm(sub(p.to, p.from))
  const D = chords[0]!.d
  const corners = chords.map((c) => sub(c.a, p.from))
  const faceWidth = (n: V3) => (Math.abs(dot(n, D)) > 0.9 ? p.width : p.depth)
  const isTop = (n: V3) => n[1] > 0.9
  const sh = s.steel
  sh.use(PAINT.rust, FRAME)
  const into = mul(axis, look.into ?? 0)
  for (const c of chords) sh.bar(sub(c.a, into), add(c.b, into), look.chord, look.chord, c.w)
  sh.use(PAINT.brace, FRAME)
  for (const m of ms) {
    if (m.kind === 'chord' || (look.skipTop && isTop(m.d))) continue
    if (m.kind === 'brace' && faceWidth(m.d) < look.narrow) continue
    const [w, t] = m.kind === 'tie' ? look.tie : look.brace
    sh.bar(m.a, m.b, w, t, m.w)
  }
  // the extra ties and the plates: across a face from corner to corner at a distance along the axis
  const acrossFace = (at: number, f: number, w: number, t: number) => {
    const a = add(add(p.from, axis, at), corners[f]!)
    const b = add(add(p.from, axis, at), corners[(f + 1) % 4]!)
    const n = norm(add(corners[f]!, corners[(f + 1) % 4]!))
    sh.bar(a, b, w, t, norm(cross(n, sub(b, a))))
    return n
  }
  for (const at of look.extra ?? [])
    for (let f = 0; f < 4; f++) {
      const n = norm(add(corners[f]!, corners[(f + 1) % 4]!))
      if (!(look.skipTop && isTop(n))) acrossFace(at, f, ...look.tie)
    }
  sh.use(PAINT.rust, FRAME)
  for (const [at, w] of look.plates ?? [])
    for (let f = 0; f < 4; f++) {
      const n = norm(add(corners[f]!, corners[(f + 1) % 4]!))
      if (n[1] < -0.9) acrossFace(at, f, w, look.tie[1] + 0.06)
    }
}

/** the knee braces' tops along a side girder (their distance from its `from`) */
function kneePlates(g: Truss): [number, number][] {
  const axis = norm(sub(g.to, g.from))
  const [, gv] = uv([g.from[0], g.from[2]])
  return PARTS.filter((q): q is Beam => q.kind === 'beam' && q.id.startsWith('knee-'))
    .filter((k) => Math.abs(uv([k.to[0], k.to[2]])[1] - gv) < 0.5)
    .map((k): [number, number] => [dot(sub(k.to, g.from), axis), k.width])
}

function truss(s: Sheets, p: Truss) {
  // the side girders: their top faces bare now (the walkway lies inside, a handrail's height under the top chords)
  if (p.id.startsWith('girder-')) return lattice(s, p, { chord: 0.3, tie: [0.2, 0.14], brace: [0.16, 0.08], narrow: 0.9, plates: kneePlates(p) })
  // the end frames across the girder's ends: chords a little thinner, so where they run into the side girders' chords
  // their faces lie inside those, not flush with them
  if (p.id.startsWith('end-frame-')) return lattice(s, p, { chord: 0.26, tie: [0.18, 0.12], brace: [0.15, 0.08], narrow: 0.9 })
  if (p.id.startsWith('leg-')) {
    const knee = PARTS.find((q): q is Beam => q.kind === 'beam' && q.id.startsWith(`knee-${p.id.slice(4)}-`))
    const kneeAt = knee ? knee.from[1] - p.from[1] : 7.6
    return lattice(s, p, { chord: 0.3, tie: [0.18, 0.14], brace: [0.15, 0.08], narrow: 0.9, extra: [3.0, kneeAt, 10.4] })
  }
  // the sill ties between the trucks: their chords into the trucks' faces
  lattice(s, p, { chord: 0.14, tie: [0.1, 0.08], brace: [0.08, 0.05], narrow: 0.9, into: 0.06 })
}

// ── beams ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the trolley: the crab's charcoal body, its rust end carriages under the girders' bottom chords, a hoist drum */
function trolley(s: Sheets, p: Beam) {
  laid(s.steel, p, PAINT.steel)
  const axis = norm(sub(p.to, p.from))
  const top = p.from[1] + p.depth / 2
  const bottom = p.from[1] - p.depth / 2
  s.steel.use(PAINT.band, FRAME)
  for (const end of [p.from, p.to]) {
    // a carriage 3.4 long, its top 2 cm into the chord (whose bottom is 15 cm under the girder's bottom)
    const c: V3 = [end[0], top - 0.13 - 0.25, end[2]]
    s.steel.bar(add(c, Uv, -1.7), add(c, Uv, 1.7), 0.5, 0.5, mul(axis, 1))
  }
  // the hoist drum, half sunk into the body's belly, across the crab
  const mid = lerp(p.from, p.to, 0.5)
  const r = 0.45
  const n = 10
  const c0 = add([mid[0], bottom, mid[2]], axis, -1.2)
  const c1 = add([mid[0], bottom, mid[2]], axis, 1.2)
  const ring = (c: V3) => Array.from({ length: n }, (_, k) => add(add(c, Uv, r * Math.cos((k / n) * Math.PI * 2)), UP, r * Math.sin((k / n) * Math.PI * 2)))
  const a = ring(c0)
  const b = ring(c1)
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n
    s.steel.face([a[k]!, a[j]!, b[j]!, b[k]!], sub(lerp(a[k]!, b[j]!, 0.5), lerp(c0, c1, 0.5)))
  }
  s.steel.face(a, mul(axis, -1))
  s.steel.face(b, axis)
}

/** the ladder from the stair's top landing up the side girder to the walkway inside it: two stiles running on 1 m
 *  over the top chord (the handrail), returning over it and dropping onto the walkway's grating; brackets into the
 *  girder's outer chord; rungs every 0.3 m up to the top chord; a cage of hoops and straps on its outer side */
function ladder(s: Sheets, p: Beam) {
  const sh = s.steel.role('accent').use(PAINT.rail, FRAME)
  const deck = part('girder-deck', 'deck')
  const [, lv] = uv([p.from[0], p.from[2]])
  const edge = Math.max(...deck.outline.map((q) => uv(q)[1]))
  const out = Math.sign(lv)
  const toDeck = mul(Vv, -out)
  const outV = mul(Vv, out)
  const y0 = p.from[1]
  const yChord = p.to[1]
  const yTop = yChord + 1.0
  const over = Math.abs(lv) - edge + 0.25
  const stiles = [-0.22, 0.22].map((du) => add(p.from, Uv, du))
  for (const q of stiles) {
    sh.bar(q, [q[0], yTop + 0.03, q[2]], 0.06, 0.08, Uv)
    // the return over the top chord, the drop onto the grating, a bracket into the girder's outer face
    const top: V3 = [q[0], yTop, q[2]]
    const inner = add(top, toDeck, over)
    sh.bar(add(top, toDeck, -0.03), add(inner, toDeck, 0.03), 0.06, 0.06, Uv)
    sh.bar(inner, [inner[0], deck.y - 0.02, inner[2]], 0.06, 0.06, Uv)
    const b: V3 = [q[0], yChord - 0.15, q[2]]
    sh.bar(b, add(b, toDeck, 0.2), 0.05, 0.05, Uv)
  }
  for (let y = y0 + 0.3; y < yChord + 0.05; y += 0.3) sh.bar(add([stiles[0]![0], y, stiles[0]![2]], Uv, -0.02), add([stiles[1]![0], y, stiles[1]![2]], Uv, 0.02), 0.04, 0.04, toDeck)
  // the cage: hoops from 2.2 m over the landing up to the top chord (over it only the stiles and their returns), and
  // three straps
  const hoops: number[] = []
  for (let y = y0 + 2.2; y <= yChord - 0.2; y += 0.9) hoops.push(y)
  const reach = 0.7
  for (const y of hoops) {
    const [a, b] = stiles.map((q): V3 => [q[0], y, q[2]]) as [V3, V3]
    const a1 = add(a, outV, reach)
    const b1 = add(b, outV, reach)
    sh.bar(a, a1, 0.05, 0.03, UP)
    sh.bar(a1, b1, 0.05, 0.03, UP)
    sh.bar(b1, b, 0.05, 0.03, UP)
  }
  const [h0, h1] = [hoops[0]!, hoops[hoops.length - 1]!]
  for (const q of [stiles[0]!, stiles[1]!, lerp(stiles[0]!, stiles[1]!, 0.5)]) {
    const foot = add(q, outV, reach)
    sh.bar([foot[0], h0 - 0.03, foot[2]], [foot[0], h1 + 0.03, foot[2]], 0.05, 0.03, toDeck)
  }
  s.steel.role(p.role)
}

function beam(s: Sheets, p: Beam) {
  if (p.id === 'trolley') return trolley(s, p)
  if (p.id === 'stair-ladder') return ladder(s, p)
  laid(s.steel, p, PAINT.rust)
}

// ── decks ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the grating's plane under a deck's top, its frame's top over it and its bottom under */
const GRATE = -0.03
const FRAME_TOP = 0.04
const FRAME_BOTTOM = -0.14
const FRAME_W = 0.12

/** a grated deck: the grating sheet, a frame of edge bars (the even edges, along the crane, full length; the odd ones
 *  between them), bearers across every ~`bearers` m, its railings (the maquette's) */
function grated(s: Sheets, p: Deck, bearers = 0) {
  const pts = p.outline.map(([x, z]): V3 => [x, p.y + GRATE, z])
  s.grating.use(PAINT.grating, FRAME).face(pts, UP)
  const yc = p.y + (FRAME_TOP + FRAME_BOTTOM) / 2
  const h = FRAME_TOP - FRAME_BOTTOM
  const n = p.outline.length
  const E = (i: number): V3 => [p.outline[i % n]![0], yc, p.outline[i % n]![1]]
  s.steel.use(PAINT.frame, FRAME)
  for (let i = 0; i < n; i++) {
    const a = E(i)
    const b = E(i + 1)
    const d = norm(sub(b, a))
    const k = i % 2 === 0 ? FRAME_W / 2 : -FRAME_W / 2 + 0.005
    s.steel.bar(add(a, d, -k), add(b, d, k), FRAME_W, h, across(d))
  }
  if (bearers > 0 && n === 4) {
    // across the deck, between the long edges (edges 0 and 2), into their frames by 5 mm
    const [a0, a1, b1, b0] = [E(0), E(1), E(2), E(3)]
    const L = len(sub(a1, a0))
    const m = Math.max(1, Math.round(L / bearers))
    for (let k = 1; k < m; k++) {
      const t = k / m
      const a = lerp(a0, a1, t)
      const b = lerp(b0, b1, t)
      const d = norm(sub(b, a))
      const yb: V3 = [0, p.y - 0.08 - yc, 0]
      s.steel.bar(add(add(a, d, FRAME_W / 2 - 0.005), yb), add(add(b, d, -FRAME_W / 2 + 0.005), yb), 0.08, 0.16, across(d))
    }
  }
  if (p.rails !== false) {
    s.steel.role('accent')
    laid(s.steel, p, PAINT.rail, false, 1)
    s.steel.role(p.role)
  }
}

/** the operator's platform: grated, hung by four rods from two new ties across the girder's bottom over its ends */
function cabDeck(s: Sheets, p: Deck) {
  grated(s, p, 1.7)
  const tie = part('girder-tie-m', 'beam')
  const [, tv0] = uv([tie.from[0], tie.from[2]])
  const [, tv1] = uv([tie.to[0], tie.to[2]])
  const us = p.outline.map((q) => uv(q)[0])
  const vs = p.outline.map((q) => uv(q)[1])
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const yt = tie.from[1]
  const P = (u: number, y: number, v: number): V3 => [U[0] * u + V[0] * v, y, U[1] * u + V[1] * v]
  s.steel.use(PAINT.rust, FRAME)
  for (const u of [u0 + 0.2, u1 - 0.2]) {
    s.steel.bar(P(u, yt, tv0), P(u, yt, tv1), 0.3, 0.3, Uv)
    for (const v of [v0 + 0.2, v1 - 0.2]) s.steel.bar(P(u, p.y + FRAME_BOTTOM + 0.02, v), P(u, yt, v), 0.12, 0.12, Uv)
  }
}

/** a stair landing: grated, on a bracket and a strut off its leg's outer chord under it, railings round its open
 *  sides (its far end and its outer side; the end the flights reach and the side on the leg left open). The north-east
 *  leg's platform (its stair's top landing) also railed across its near end beside the one flight that reaches it */
function landing(s: Sheets, p: Deck, posts: Posts) {
  grated(s, p)
  const leg = part(p.id.startsWith('ne-') ? 'leg-ne' : 'leg-se', 'truss')
  const [lu, lv] = uv([leg.from[0], leg.from[2]])
  const us = p.outline.map((q) => uv(q)[0])
  const vs = p.outline.map((q) => uv(q)[1])
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const P = (u: number, y: number, v: number): V3 => [U[0] * u + V[0] * v, y, U[1] * u + V[1] * v]
  // which side of the leg it stands (+1 its east face, −1 its inner face), the leg's chord under it (its face's corner
  // within the landing's span), the landing's side away from the leg, and its far end (away from the leg's middle)
  const out = Math.sign((v0 + v1) / 2 - lv)
  const cu = [lu - leg.width / 2, lu + leg.width / 2].find((u) => u > u0 && u < u1) ?? (u0 + u1) / 2
  const cv = lv + (out * leg.depth) / 2
  const [vNear, vFar] = out > 0 ? [v0, v1] : [v1, v0]
  const north = (u0 + u1) / 2 > lu
  const far = north ? u1 : u0
  const near = north ? u0 : u1
  s.steel.use(PAINT.rust, FRAME)
  s.steel.bar(P(cu, p.y - 0.2, cv), P(cu, p.y - 0.2, vFar - out * 0.06), 0.12, 0.16, Uv)
  s.steel.bar(P(cu, p.y - 1.6, cv), P(cu, p.y - 0.26, vFar - out * 0.2), 0.12, 0.12, Uv)
  // the railings, 8 cm in from the edges
  const sh = s.steel.role('accent').use(PAINT.rail, FRAME)
  const fu = far + (north ? -0.08 : 0.08)
  const vf = vFar - out * 0.08
  railing(sh, posts, P(fu, p.y, vNear + out * 0.15), P(fu, p.y, vf))
  railing(sh, posts, P(fu, p.y, vf), P(near, p.y, vf))
  if (p.id === 'ne-platform') {
    // the near end, from the far side to the railing of the flight reaching it (its top at the platform's height)
    const top = PARTS.filter((q): q is Stair => q.kind === 'stair' && Math.abs(q.to[1] - p.y) < 0.05 && q.id.startsWith('ne-'))
    const edge = top.map((q) => uv([q.to[0], q.to[2]])[1] + out * (q.width / 2 - 0.03))
    const e = out > 0 ? Math.max(...edge) : Math.min(...edge)
    if (Math.abs(vf - e) > 0.3) railing(sh, posts, P(near, p.y, vf), P(near, p.y, e))
  }
  s.steel.role(p.role)
}

function deck(s: Sheets, p: Deck, posts: Posts) {
  if (p.id === 'plaza') return laid(s.ground, p, PAINT.paving, true)
  if (p.id === 'girder-deck') return grated(s, p, 2.2)
  if (p.id === 'cab-deck') return cabDeck(s, p)
  return landing(s, p, posts)
}

// ── stairs ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a flight: two stringers (their top edges along the nosings' line), bar treads, a railing each side on its posts */
function flight(s: Sheets, p: Stair, posts: Posts) {
  const lo = p.from
  const hi = p.to
  const run = flat(sub(hi, lo))
  const d = norm(run)
  const side = across(d)
  const sh = s.steel
  sh.use(PAINT.stair, FRAME)
  const drop: V3 = [0, -0.12, 0]
  for (const k of [-1, 1]) sh.bar(add(add(lo, side, (k * p.width) / 2), drop), add(add(hi, side, (k * p.width) / 2), drop), 0.06, 0.25, side)
  const n = Math.max(2, Math.ceil((hi[1] - lo[1]) / 0.25))
  const g = len(run) / n
  const r = (hi[1] - lo[1]) / n
  for (let k = 1; k < n; k++) {
    const c = add(add(lo, d, (k + 0.5) * g), [0, k * r - 0.02, 0])
    sh.bar(add(c, side, -p.width / 2), add(c, side, p.width / 2), g * 0.92, 0.04, d)
  }
  sh.role('accent').use(PAINT.rail, FRAME)
  for (const k of [-1, 1]) {
    const o = (k * p.width) / 2 - k * 0.03
    railing(sh, posts, add(lo, side, o), add(hi, side, o))
  }
  sh.role(p.role)
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a truck: charcoal, a rust bolster on it carrying the leg's full width (its feet overhang the truck), two wheels a
 *  side sunk 2 cm into the pad */
function truck(s: Sheets, p: Box) {
  const yaw = p.yaw ?? 0
  const [sx, sy, sz] = p.size
  block(s.steel, p.at, p.size, yaw, [[Infinity, PAINT.steel]], PAINT.steel)
  const leg = part(`leg-${p.id.slice(6)}`, 'truss')
  const top = p.at[1] + sy
  block(s.steel, [p.at[0], top - 0.06, p.at[2]], [leg.width + 0.5, 0.34, sz + 0.12], yaw, [[Infinity, PAINT.band]], PAINT.band, PAINT.band)
  // the wheels: 10-sided discs across the truck's long sides
  const c = Math.cos(yaw)
  const sn = Math.sin(yaw)
  const P = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, p.at[1] + y, p.at[2] - x * sn + z * c]
  const R = 0.42
  const m = 10
  s.steel.use(PAINT.band, yaw)
  for (const x of [-sx / 2 + 0.75, sx / 2 - 0.75])
    for (const k of [-1, 1]) {
      const [z0, z1] = [k * (sz / 2 - 0.05), k * (sz / 2 + 0.12)]
      const ring = (z: number) => Array.from({ length: m }, (_, j) => P(x + R * Math.cos((j / m) * Math.PI * 2), 0.4 + R * Math.sin((j / m) * Math.PI * 2), z))
      const a = ring(z0)
      const b = ring(z1)
      const mid = P(x, 0.4, (z0 + z1) / 2)
      for (let j = 0; j < m; j++) {
        const i = (j + 1) % m
        s.steel.face([a[j]!, a[i]!, b[i]!, b[j]!], sub(lerp(a[j]!, b[i]!, 0.5), mid))
      }
      s.steel.face(b, sub(P(0, 0, k), P(0, 0, 0)))
    }
}

/** the cab: rust walls round a dark window band, a floor 8 cm over the grating, a roof cap */
function cab(s: Sheets, p: Box) {
  const yaw = p.yaw ?? 0
  const [sx, sy, sz] = p.size
  block(s.steel, p.at, p.size, yaw, [[0.95, PAINT.hut], [1.75, PAINT.cabGlass, true], [Infinity, PAINT.hut]], null, null, s.glass)
  // the floor, 8 cm over the platform's grating (seen through its slots)
  const c = Math.cos(yaw)
  const sn = Math.sin(yaw)
  const fl = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): V3 => {
    const [x, z] = [(i * (sx - 0.02)) / 2, (j * (sz - 0.02)) / 2]
    return [p.at[0] + x * c + z * sn, p.at[1] + 0.08, p.at[2] - x * sn + z * c]
  })
  s.steel.use(PAINT.hut, yaw).face(fl, UP)
  block(s.steel, [p.at[0], p.at[1] + sy - 0.04, p.at[2]], [sx + 0.16, 0.12, sz + 0.16], yaw, [[Infinity, PAINT.hutRoof]], PAINT.hutRoof, PAINT.hutRoof)
}

function box(s: Sheets, p: Box) {
  if (p.id.startsWith('truck-')) return truck(s, p)
  if (p.id === 'cab') return cab(s, p)
  if (p.id === 'east-bench') return block(s.paper, p.at, p.size, p.yaw ?? 0, [[Infinity, PAINT.concrete]], PAINT.coping)
  block(s.paper, p.at, p.size, p.yaw ?? 0, [[Infinity, PAINT.concrete]], PAINT.concrete)
}

// ── walls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the retaining wall: its sides and ends in concrete (its top under the coping), its coping 5 cm proud each side;
 *  the second run's coping 6 cm higher, so the two don't lie flush where they lap at the corner */
function wall(s: Sheets, p: Wall) {
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const d = norm(sub(b, a))
  const side = across(d)
  const t = p.thick / 2
  const corner = (k: number, end: V3, y: number): V3 => add(add(end, side, k * t), [0, y, 0])
  s.paper.use(PAINT.concrete, FRAME)
  for (const k of [-1, 1]) s.paper.face([corner(k, a, 0), corner(k, b, 0), corner(k, b, p.height), corner(k, a, p.height)], mul(side, k))
  for (const [e, o] of [[a, -1], [b, 1]] as const) s.paper.face([corner(-1, e, 0), corner(1, e, 0), corner(1, e, p.height), corner(-1, e, p.height)], mul(d, o))
  const lift = p.id === 'west-wall' ? 0 : 0.06
  const y = p.height + lift + 0.01
  s.paper.use(PAINT.coping, FRAME).bar(add(add(a, d, -0.05), [0, y, 0]), add(add(b, d, 0.05), [0, y, 0]), p.thick + 0.1, 0.1 + lift, side)
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** the posts the stair's railings have drawn (shared between a flight and its landing) */
const POSTS: Posts = []

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'truss':
      return truss(s, p)
    case 'beam':
      return beam(s, p)
    case 'deck':
      return deck(s, p, POSTS)
    case 'stair':
      return flight(s, p, POSTS)
    case 'box':
      return box(s, p)
    case 'wall':
      return wall(s, p)
    default:
      return laid(s.steel, p, PAINT.rust)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  if (index === 0) POSTS.length = 0
  for (const sh of [s.steel, s.grating, s.paper, s.glass, s.ground]) sh.tag(index, p.role)
  style(s, p)
}
