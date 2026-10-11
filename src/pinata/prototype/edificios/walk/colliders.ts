// PROTOTYPE — walk mode's colliders, made from a building's blueprint (any PARTS list), kind by kind: the pattern for every
// landmark (and the building skill). Plain data here (shapes, poses, and what each is for); ./walker.ts puts them in
// the Rapier world, as fixed colliders, and runs the gardener's capsule among them.
//
// box, wall, rock, disc   solids: an oriented cuboid (a wall's slab), a rock's own hull (a bush's, role green, an
//                         upright cylinder round it), the sunflower's round rim
// hall                    a shed: a cuboid to its eaves and its roof's hull over it; a room (a raised hall, or one with
//                         doors: the head house, the tower's hut) is its walls, less their doorways, and its roof; a
//                         shed of its own section is that section's hull, run its length
// vessel                  a hull per course of its profile (the polygon it's drawn as, frustum by frustum), laid over
//                         on its axis when it has one
// deck                    a slab (a closed trimesh of its outline, top to underside; a deep one's floor DECK_TOP deep on
//                         a solid prism) and, along every railed edge, a
//                         rail: a thin cuboid RAIL_H tall (a little over the drawn 1.1 m, so no jump clears it)
// slope                   a solid berm: its plan in triangles, each a prism from under the ground to its planted plane
//                         (so nothing gets under or into it, and nothing is ever found inside it)
// stair                   a smooth ramp (a plank under its treads' line) and, when it has handrails, a rail fence up
//                         each side from its treads to RAIL_H over them (more on a steep flight), as long as the drawn
//                         handrails (post to post); the flights are listed too (STAIRS), for the walker's stair assist
// truss                   a lattice a body fits through (its bays OPEN_LATTICE or more across) collides as its members,
//                         the maquette's own (massing trussMembers: chords, ties, braces, less the doorways), each a thin
//                         cuboid; only those within reach of somewhere a body can stand
//                         (REACH_UP over the ground, a deck, a flight or a low block top, a metre out round it), less
//                         the sills on the ground it steps over (SILL). A narrow
//                         one (a leg, a girder, an arm) is a solid cuboid, as a beam is
// beam                    a solid cuboid along the member; an inclined one's ends are cut square to the plumb line, so
//                         its lower corners don't poke into what it climbs into
// pipe                    a capsule per run; a thin one low over its floor (a chain, a handrail) a fence under it, as a rail
// canopy                  its sheet's hull (thickened), and its posts
// sign, flags             nothing (up on the walls, out of reach)
// The stage's ground is one wide slab at y 0, fenced at the stage's edge.
import * as THREE from 'three'
import { WATER } from '../kit/check'
import { hallWalls, outOfVessel, planeY, polyDist, vaultArc, vaultEnd, vaultGlass, vaultW, vesselAngles } from '../kit/geometry'
import { piecesOf, trussMembers } from '../kit/massing'
import { type Part, type V2, type V3, memberAxes } from '../kit/parts'

/** what the colliders' rails stand to over their floor (m): over the drawn railing (1.1), under the body's height */
export const RAIL_H = 1.3
/** how far out the stage's ground goes, from the building's centre (m) */
export const REACH = 170
/** a flight's plank under its treads' line (m, plumb) */
const RAMP_THICK = 0.35
const RAIL_THICK = 0.12
const FENCE_THICK = 0.12
/** a lattice whose faces are this wide or more (m) has bays a body fits through: it collides as its members */
const OPEN_LATTICE = 2.5
/** a lattice's card strips (its ties and braces) as boxes this thick */
const CARD_THICK = 0.1
/** how high over a floor a body reaches (m): the gardener (1.7) jumping (1.05), and a hand */
const REACH_UP = 3
/** a block top low enough to jump onto (m) */
const LOW_TOP = 2
/** a lattice's member lying level on a floor (the ground, or a deck: a doorway's sill tie) no higher than this over it
 *  (m) is a sill the body steps over: not a collider (a thin box underfoot snags the capsule's round foot, and the
 *  controller won't step up onto one too thin to stand on) */
const SILL = 0.35
/** a pipe this thin (m, radius) whose top is no higher than LOW_PIPE over its floor (the ground, a deck or a flight under
 *  it) is a chain, a rope or a handrail: a barrier */
const THIN_PIPE = 0.1
/** how deep a deck's floor is (m): under it, a deeper deck is a solid block */
const DECK_TOP = 0.3
const LOW_PIPE = 1.2

export type ColliderShape =
  | { k: 'cuboid'; half: V3 }
  | { k: 'capsule'; /** half the segment's length */ half: number; r: number }
  | { k: 'cylinder'; half: number; r: number }
  | { k: 'hull'; points: Float32Array }
  | { k: 'trimesh'; vertices: Float32Array; indices: Uint32Array }

/** what a collider is for: stood on, bumped into, a rail or fence, a flight's ramp */
export type ColliderRole = 'floor' | 'solid' | 'rail' | 'ramp'

export interface ColliderSpec {
  /** the part it's from */
  id: string
  role: ColliderRole
  shape: ColliderShape
  /** its centre, and its rotation (a quaternion x, y, z, w) */
  at: V3
  rot: [number, number, number, number]
}

/** a flight, for the walker's stair assist: its treads' line (foot → head) and half its width */
export interface StairSpan {
  id: string
  from: V3
  to: V3
  half: number
}

/** a room (a raised hall's floor, or one with doors) the walker may stand in, for the room camera */
export interface Room {
  id: string
  cx: number
  cz: number
  ux: number
  uz: number
  hu: number
  hv: number
  base: number
  /** its eaves (absolute) */
  eaves: number
}

export interface WalkColliders {
  colliders: ColliderSpec[]
  stairs: StairSpan[]
  rooms: Room[]
}

const NO_ROT: [number, number, number, number] = [0, 0, 0, 1]
const q = new THREE.Quaternion()
const m = new THREE.Matrix4()
const vx = new THREE.Vector3()
const vy = new THREE.Vector3()
const vz = new THREE.Vector3()

/** the rotation taking the unit axes onto (x, y, z) (a right-handed frame) */
function basis(x: V3, y: V3, z: V3): [number, number, number, number] {
  m.makeBasis(vx.set(...x), vy.set(...y), vz.set(...z))
  q.setFromRotationMatrix(m)
  return [q.x, q.y, q.z, q.w]
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const UP: V3 = [0, 1, 0]

/** an oriented box: centre, axes (right-handed), half sizes along them */
function box(id: string, role: ColliderRole, at: V3, axes: [V3, V3, V3], half: V3): ColliderSpec {
  return { id, role, shape: { k: 'cuboid', half }, at, rot: basis(...axes) }
}

/** a thin upright slab on the plan segment a → b, from y0 to y1 */
function fence(id: string, role: ColliderRole, a: V2, b: V2, y0: number, y1: number, thick: number): ColliderSpec | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (len < 0.05 || y1 - y0 < 0.05) return null
  const x: V3 = [(b[0] - a[0]) / len, 0, (b[1] - a[1]) / len]
  return box(id, role, [(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2], [x, UP, cross(x, UP)], [len / 2, (y1 - y0) / 2, thick / 2])
}

function hull(id: string, role: ColliderRole, pts: V3[]): ColliderSpec {
  return { id, role, shape: { k: 'hull', points: new Float32Array(pts.flat()) }, at: [0, 0, 0], rot: NO_ROT }
}

/** a yawed frame's axes (as the blueprint turns blocks and halls): x, up, z */
const yawAxes = (yaw: number): [V3, V3, V3] => [[Math.cos(yaw), 0, -Math.sin(yaw)], UP, [Math.sin(yaw), 0, Math.cos(yaw)]]

/** an outline without its repeated points (the railings' openings split edges, sometimes to nothing) */
function clean(poly: V2[]): V2[] {
  const out: V2[] = []
  for (const p of poly) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-3) out.push(p)
  }
  while (out.length > 2 && Math.hypot(out[0]![0] - out[out.length - 1]![0], out[0]![1] - out[out.length - 1]![1]) <= 1e-3) out.pop()
  return out
}

function inPoly(poly: V2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/**
 * A closed prism over an outline (less its holes): its top at top(x, z), its underside at y0, walls round the outline
 * and the holes. Every triangle faces out (a trimesh's faces are one-sided to its queries' normals).
 */
function prism(outline: V2[], holes: V2[][], y0: number, top: (x: number, z: number) => number): ColliderShape {
  const rings = [outline, ...holes]
  const flat = rings.flat()
  const n = flat.length
  const vertices = new Float32Array(n * 6)
  flat.forEach(([x, z], i) => {
    vertices.set([x, top(x, z), z], i * 3)
    vertices.set([x, y0, z], (n + i) * 3)
  })
  const indices: number[] = []
  const P = (i: number) => new THREE.Vector3(vertices[i * 3]!, vertices[i * 3 + 1]!, vertices[i * 3 + 2]!)
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  /** a triangle, wound so its normal points along `out` */
  const tri = (a: number, b: number, c: number, out: THREE.Vector3) => {
    const pa = P(a)
    e1.subVectors(P(b), pa)
    e2.subVectors(P(c), pa)
    if (e1.cross(e2).dot(out) >= 0) indices.push(a, b, c)
    else indices.push(a, c, b)
  }
  const up = new THREE.Vector3(0, 1, 0)
  const down = new THREE.Vector3(0, -1, 0)
  const faces = THREE.ShapeUtils.triangulateShape(
    outline.map(([x, z]) => new THREE.Vector2(x, z)),
    holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
  )
  for (const [a, b, c] of faces) {
    tri(a!, b!, c!, up)
    tri(n + a!, n + b!, n + c!, down)
  }
  // the walls: each ring's edges, top to underside, facing away from the solid
  let base = 0
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length
      const [x0, z0] = ring[i]!
      const [x1, z1] = ring[j]!
      const len = Math.hypot(x1 - x0, z1 - z0)
      if (len < 1e-4) continue
      const nx = (z1 - z0) / len
      const nz = -(x1 - x0) / len
      const mx = (x0 + x1) / 2
      const mz = (z0 + z1) / 2
      const solid = (x: number, z: number) => inPoly(outline, x, z) && !holes.some((h) => inPoly(h, x, z))
      const out = solid(mx + nx * 0.01, mz + nz * 0.01) ? new THREE.Vector3(-nx, 0, -nz) : new THREE.Vector3(nx, 0, nz)
      const [a, b] = [base + i, base + j]
      tri(a, b, n + b, out)
      tri(a, n + b, n + a, out)
    }
    base += ring.length
  }
  return { k: 'trimesh', vertices, indices: new Uint32Array(indices) }
}

/**
 * A berm: an outline (less its holes) filled from the ground up to top(x, z), as convex pieces: its plan cut into
 * triangles, each a prism of its own from under the ground to the top.
 */
function berm(id: string, outline: V2[], holes: V2[][], top: (x: number, z: number) => number, out: ColliderSpec[]) {
  const flat = [outline, ...holes].flat()
  const faces = THREE.ShapeUtils.triangulateShape(
    outline.map(([x, z]) => new THREE.Vector2(x, z)),
    holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
  )
  for (const f of faces) {
    const [a, b, c] = f.map((i) => flat[i]!) as [V2, V2, V2]
    // (a sliver has no inside)
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-3) continue
    out.push(hull(id, 'floor', [a, b, c].flatMap(([x, z]): V3[] => [[x, top(x, z), z], [x, -0.2, z]])))
  }
}

/** a vessel's profile as hulls, course by course: the regular polygon it's drawn as, at each end's radius */
function vessel(p: Extract<Part, { kind: 'vessel' }>, out: ColliderSpec[]) {
  const n = p.sides ?? 16
  const yaw = p.yaw ?? 0
  // a wedge's course is convex too (it spans at most π): its arc and its axis
  const angles = p.sweep ? vesselAngles(p, n) : Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2 + yaw)
  const ring = (r: number, y: number): V3[] =>
    r < 0.02
      ? [[p.at[0], p.at[1] + y, p.at[2]]]
      : [...angles.map((a): V3 => [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]), ...(p.sweep ? [[p.at[0], p.at[1] + y, p.at[2]] as V3] : [])]
  for (let i = 1; i < p.profile.length; i++) {
    const [r0, y0] = p.profile[i - 1]!
    const [r1, y1] = p.profile[i]!
    if (Math.abs(y1 - y0) < 0.02 || (r0 < 0.02 && r1 < 0.02)) continue
    const pts = [...ring(r0, y0), ...ring(r1, y1)]
    out.push(hull(p.id, 'solid', p.axis ? pts.map((q) => outOfVessel(p, q)) : pts))
  }
}

/** a member (truss or beam) as a cuboid; an inclined one's ends cut back so its end faces don't overhang its ends */
function member(p: Extract<Part, { kind: 'truss' | 'beam' }>, out: ColliderSpec[]) {
  const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
  const hd = p.depth / 2
  const tilt = Math.abs(a[1])
  // (an end face square to an incline leans hd·tanθ past the end's plumb line)
  const trim = tilt > 0.05 && tilt < 0.985 ? Math.min(len / 4, (hd * tilt) / Math.sqrt(1 - tilt * tilt)) : 0
  const c = add(p.from, a, len / 2)
  out.push(box(p.id, 'solid', c, [a, n, w], [len / 2 - trim, hd, p.width / 2]))
}

/** whether a body could come within reach of a point (with r of slack): over the ground, a deck, a flight or a low
 *  block top (a metre out round it), up to REACH_UP */
function reachOf(parts: readonly Part[]) {
  const band = (y: number, r: number, floor: number) => y + r >= floor - 0.25 && y - r <= floor + REACH_UP
  const decks = parts.filter((p): p is Extract<Part, { kind: 'deck' }> => p.kind === 'deck')
  const stairs = parts.filter((p): p is Extract<Part, { kind: 'stair' }> => p.kind === 'stair')
  const tops = parts.filter((p): p is Extract<Part, { kind: 'box' }> => p.kind === 'box' && p.at[1] + p.size[1] <= LOW_TOP)
  return (q: V3, r: number) => {
    if (q[1] - r <= REACH_UP) return true
    for (const d of decks) if (band(q[1], r, d.y) && polyDist(d.outline, q[0], q[2]) <= 1 + r) return true
    for (const s of stairs) {
      const dx = s.to[0] - s.from[0]
      const dz = s.to[2] - s.from[2]
      const l2 = dx * dx + dz * dz
      const t = Math.max(0, Math.min(1, ((q[0] - s.from[0]) * dx + (q[2] - s.from[2]) * dz) / l2))
      const off = Math.hypot(q[0] - s.from[0] - dx * t, q[2] - s.from[2] - dz * t)
      if (off <= s.width / 2 + 1 + r && band(q[1], r, s.from[1] + (s.to[1] - s.from[1]) * t)) return true
    }
    for (const b of tops) {
      const [X, , Z] = yawAxes(b.yaw ?? 0)
      const dx = q[0] - b.at[0]
      const dz = q[2] - b.at[2]
      const out = Math.hypot(Math.max(0, Math.abs(dx * X[0] + dz * X[2]) - b.size[0] / 2), Math.max(0, Math.abs(dx * Z[0] + dz * Z[2]) - b.size[2] / 2))
      if (out <= 1 + r && band(q[1], r, b.at[1] + b.size[1])) return true
    }
    return false
  }
}

/**
 * An open lattice as its members (the maquette's: trussMembers), each a thin cuboid (a card strip CARD_THICK thick),
 * those within reach (none, when nothing of it is). Cuboids, not one trimesh of them all: a capsule pressed against a
 * thin trimesh box can be pushed in through it, and then it's stuck inside; a cuboid always pushes it back out.
 */
function lattice(p: Extract<Part, { kind: 'truss' }>, out: ColliderSpec[], reach: (q: V3, r: number) => boolean, decks: Extract<Part, { kind: 'deck' }>[]) {
  for (const m of trussMembers(p)) {
    const sd = Math.max(m.sd, CARD_THICK)
    const d: V3 = [m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]]
    const len = Math.hypot(...d)
    if (len < 0.05) continue
    const r = Math.max(m.sw, sd) / 2
    // (a sill: level, on the ground or on a deck it lies across)
    const top = Math.max(m.a[1], m.b[1]) + r
    const mid = add(m.a, d, 0.5)
    const floors = [0, ...decks.filter((f) => Math.abs(mid[1] - f.y) < 0.4 && polyDist(f.outline, mid[0], mid[2]) <= 0.6).map((f) => f.y)]
    if (Math.abs(d[1]) < 0.1 && floors.some((y) => top <= y + SILL && top > y - 0.5)) continue
    const steps = Math.max(1, Math.ceil(len / 0.5))
    let near = false
    for (let k = 0; k <= steps && !near; k++) near = reach(add(m.a, d, k / steps), r)
    if (!near) continue
    const x: V3 = [d[0] / len, d[1] / len, d[2] / len]
    out.push(box(p.id, 'solid', add(m.a, d, 0.5), [x, m.w, cross(x, m.w)], [len / 2, m.sw / 2, sd / 2]))
  }
}

/** a gabled hall: its walls (a room's less its doors, a shed's one block) and its roof's hull */
function hall(p: Extract<Part, { kind: 'hall' }>, out: ColliderSpec[], rooms: Room[]) {
  const base = p.base ?? 0
  const [X, , Z] = yawAxes(p.yaw)
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + X[0] * x + Z[0] * z, base + y, p.at[1] + X[2] * x + Z[2] * z]
  const h = p.width / 2
  const L = p.length / 2
  // a shed of its own section: one hull of it, run the hall's length (it has no doors; a notch in its outline fills in)
  if (p.section) {
    out.push(hull(p.id, 'solid', p.section.flatMap(([x, y]) => [W(x, y, -L), W(x, y, L)])))
    return
  }
  // the roof: its section over the eaves (the clerestory's too), run the hall's length
  const c = p.clerestory
  const sec: [number, number][] = c
    ? [[-h, p.eaves], [h, p.eaves], [c.half, c.top], [c.ridgeHalf, c.top], [0, p.ridge], [-c.ridgeHalf, c.top], [-c.half, c.top]]
    : [[-h, p.eaves], [h, p.eaves], [0, p.ridge]]
  out.push(hull(p.id, 'solid', sec.flatMap(([x, y]) => [W(x, y, -L), W(x, y, L)])))
  const room = base > 0.05 || !!p.doors?.length
  if (!room) {
    out.push(box(p.id, 'solid', W(0, p.eaves / 2, 0), yawAxes(p.yaw), [h, p.eaves / 2, L]))
    return
  }
  rooms.push({ id: p.id, cx: p.at[0], cz: p.at[1], ux: X[0], uz: X[2], hu: h, hv: L, base, eaves: base + p.eaves })
  for (const wl of hallWalls(p)) {
    const k = wl.side[0] === '+' ? 1 : -1
    const P = (u: number): V2 => {
      const q = wl.side[1] === 'x' ? W(k * h, 0, u) : W(u, 0, k * L)
      return [q[0], q[2]]
    }
    const f = fence(p.id, 'solid', P(wl.u0), P(wl.u1), base + wl.y0, base + wl.y1, FENCE_THICK)
    if (f) out.push(f)
  }
}

/**
 * A barrel vault: the hall inside it, glass wall to glass wall, one hull of its arch's segment; past the glass, the shell
 * over the ground the walker reaches under the arch, a hull per piece of it (VAULT_PIECES across), out to its leaning
 * ends, so the ground under the overhang stays walkable up to the glass; and a kerb VAULT_KERB tall along each long
 * foot, where the shell meets the ground, since the arch springs at about 44°, under the walker's climb (and a jump
 * from the planted strip beside it could land on it): the vault is walked round, not over.
 */
const VAULT_PIECES = 16
const VAULT_KERB = 2.5
function vault(p: Extract<Part, { kind: 'vault' }>, out: ColliderSpec[]) {
  const zg = vaultGlass(p)
  const arc: V2[] = Array.from({ length: VAULT_PIECES + 1 }, (_, k) => vaultArc(p, k / VAULT_PIECES))
  // (a half vault's segment closes down its middle line, crown to ground)
  if (p.half) arc.push([0, 0])
  out.push(hull(p.id, 'solid', arc.flatMap(([x, y]) => [vaultW(p, x, y, -zg), vaultW(p, x, y, zg)])))
  for (const s of [-1, 1]) {
    for (let k = 0; k < VAULT_PIECES; k++) {
      const pts: V3[] = []
      for (const f of [k / VAULT_PIECES, (k + 1) / VAULT_PIECES])
        for (const inner of [false, true]) {
          const [x, y] = vaultArc(p, f, inner)
          pts.push(vaultW(p, x, y, s * (zg - 0.1)), vaultW(p, x, y, s * vaultEnd(p, y)))
        }
      out.push(hull(p.id, 'solid', pts))
    }
  }
  const feet = p.length / 2 - p.lean
  for (const x of p.half ? [1] : [-1, 1]) {
    const k = x * (p.span / 2 - 0.15)
    const [a0, , a1] = vaultW(p, k, 0, -feet)
    const [b0, , b1] = vaultW(p, k, 0, feet)
    const f = fence(p.id, 'solid', [a0, a1], [b0, b1], 0, VAULT_KERB, 0.3)
    if (f) out.push(f)
  }
}

/**
 * A flight: its ramp, its handrails' fences. A flight runs a few cm onto the decks at its ends (its treads' line meets
 * their tops at its ends, inside their edges), which would leave a lip where the ramp passes under a deck's edge; so
 * the ramp runs from where the flight leaves its foot's deck to where it reaches its head's deck, at their levels.
 */
function stair(p: Extract<Part, { kind: 'stair' }>, out: ColliderSpec[], stairs: StairSpan[], parts: readonly Part[]) {
  const d: V2 = [p.to[0] - p.from[0], p.to[2] - p.from[2]]
  const l = Math.hypot(...d)
  if (l < 0.01) return
  const side: V3 = [-d[1] / l, 0, d[0] / l]
  const hw = p.width / 2
  // the flight's plan line at t (m along it), and the deck at an end's level holding its end
  const at = (t: number, y: number): V3 => [p.from[0] + (d[0] * t) / l, y, p.from[2] + (d[1] * t) / l]
  const edge = (end: V3, t0: number, step: number) => {
    const deck = parts.find((o): o is Extract<Part, { kind: 'deck' }> => o.kind === 'deck' && Math.abs(o.y - end[1]) < 0.05 && inPoly(o.outline, end[0], end[2]))
    if (!deck) return t0
    let t = t0
    for (let k = 0; k < 100; k++) {
      const q = at(t + step, 0)
      if (!inPoly(deck.outline, q[0], q[2])) break
      t += step
    }
    return t
  }
  const t0 = edge(p.from, 0, 0.01)
  const t1 = edge(p.to, l, -0.01)
  const foot = at(t0, p.from[1])
  const head = at(t1, p.to[1])
  stairs.push({ id: p.id, from: foot, to: head, half: hw })
  const low: V3 = [0, -RAMP_THICK, 0]
  const pts: V3[] = []
  for (const e of [foot, head]) for (const s of [-1, 1]) pts.push(add(e, side, s * hw), add(add(e, side, s * hw), low))
  out.push(hull(p.id, 'ramp', pts))
  if (p.rails === false) return
  // (the body rides higher over a steep flight's treads, its round foot on the pitch: the fence stands that much taller,
  // so a jump from the treads never clears it)
  const h = RAIL_H + 0.35 * (Math.hypot(l, p.to[1] - p.from[1]) / l - 1) + 0.1
  // (as long as the drawn handrails: from the post where the flight leaves its foot's deck to the one at its head's)
  for (const [k, s] of [[0, -1], [1, 1]] as const) {
    const hr = p.handrails?.[k]
    const ends: V3[] = hr ? [hr.foot, hr.head] : [add(p.from, side, s * hw), add(p.to, side, s * hw)]
    const f: V3[] = []
    for (const e of ends) for (const t of [-1, 1]) for (const y of [0, h]) f.push(add(add(e, side, (t * RAIL_THICK) / 2), [0, y, 0]))
    out.push(hull(p.id, 'rail', f))
  }
}

/** the floor a point stands over (its height, or null over none): the highest under it (5 cm of slack) of the ground at
 *  y 0, a deck (its edge give or take 0.3 m) and a flight's treads (beside it by as much: its handrails stand off it) */
function floorsOf(parts: readonly Part[]) {
  const decks = parts.filter((p): p is Extract<Part, { kind: 'deck' }> => p.kind === 'deck')
  const stairs = parts.filter((p): p is Extract<Part, { kind: 'stair' }> => p.kind === 'stair')
  return (q: V3): number | null => {
    let best = q[1] >= -0.05 ? 0 : -Infinity
    for (const d of decks) if (d.y <= q[1] + 0.05 && d.y > best && polyDist(d.outline, q[0], q[2]) <= 0.3) best = d.y
    for (const s of stairs) {
      const dx = s.to[0] - s.from[0]
      const dz = s.to[2] - s.from[2]
      const l = Math.hypot(dx, dz)
      if (l < 0.01) continue
      const t = ((q[0] - s.from[0]) * dx + (q[2] - s.from[2]) * dz) / l
      const off = Math.abs((q[0] - s.from[0]) * dz - (q[2] - s.from[2]) * dx) / l
      if (t < -0.05 || t > l + 0.05 || off > s.width / 2 + 0.3) continue
      const y = s.from[1] + ((s.to[1] - s.from[1]) * Math.max(0, Math.min(l, t))) / l
      if (y <= q[1] + 0.05 && y > best) best = y
    }
    return best === -Infinity ? null : best
  }
}

/**
 * The colliders for a blueprint's parts, the flights, the rooms. `stage` (default true): the stage's own ground, a flat
 * slab at y 0 fenced at REACH; a page that brings its own ground (the park's, ../zone.ts) passes false.
 */
export function collidersFor(parts: readonly Part[], { stage = true }: { stage?: boolean } = {}): WalkColliders {
  const out: ColliderSpec[] = []
  const stairs: StairSpan[] = []
  const rooms: Room[] = []
  const reach = reachOf(parts)
  const decks = parts.filter((d): d is Extract<Part, { kind: 'deck' }> => d.kind === 'deck')
  const floorUnder = floorsOf(parts)
  // the stage's ground, a slab under y 0 out past REACH, and a fence round its edge
  if (stage) {
    out.push(box('ground', 'floor', [0, -1, 0], yawAxes(0), [REACH + 5, 1, REACH + 5]))
    for (const [a, b] of [[[-REACH, -REACH], [REACH, -REACH]], [[REACH, -REACH], [REACH, REACH]], [[REACH, REACH], [-REACH, REACH]], [[-REACH, REACH], [-REACH, -REACH]]] as [V2, V2][]) {
      out.push(fence('stage-edge', 'solid', a, b, 0, 4, 1)!)
    }
  }
  for (const p of parts) {
    switch (p.kind) {
      case 'box': {
        const [sx, sy, sz] = p.size
        out.push(box(p.id, 'solid', [p.at[0], p.at[1] + sy / 2, p.at[2]], yawAxes(p.yaw ?? 0), [sx / 2, sy / 2, sz / 2]))
        break
      }
      case 'wall': {
        const f = fence(p.id, 'solid', p.from, p.to, 0, p.height, p.thick)
        if (f) out.push(f)
        break
      }
      case 'rock': {
        const g = piecesOf(p)[0]!.geometry
        const pos = g.attributes.position!
        const pts: V3[] = []
        for (let i = 0; i < pos.count; i++) pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)])
        g.dispose()
        if (p.role === 'green') {
          // (a bush: its hull's round flanks climb under MAX_SLOPE; it stands upright, walked round, not up)
          const r = Math.max(...pts.map(([x, , z]) => Math.hypot(x - p.at[0], z - p.at[2])))
          const top = Math.max(...pts.map((q) => q[1]))
          out.push({ id: p.id, role: 'solid', shape: { k: 'cylinder', half: (top - p.at[1]) / 2, r }, at: [p.at[0], (p.at[1] + top) / 2, p.at[2]], rot: NO_ROT })
        } else out.push(hull(p.id, 'solid', pts))
        break
      }
      case 'disc':
        out.push({ id: p.id, role: 'solid', shape: { k: 'cylinder', half: p.at[1] / 2, r: p.r + 0.8 }, at: [p.at[0], p.at[1] / 2, p.at[2]], rot: NO_ROT })
        break
      case 'vessel':
        vessel(p, out)
        break
      case 'hall':
        hall(p, out, rooms)
        break
      case 'vault':
        vault(p, out)
        break
      case 'deck': {
        const outline = clean(p.outline)
        if (outline.length < 3) break
        // a pool's water is walked round, like the park's lake: a block from its bottom to a rail's height over its
        // surface, not a floor (on a floor, a sprint at 8× stepped over a fountain's low rim from paving 16 cm up and
        // stood on the water, then on the statue in it: the Prieto's)
        if (WATER.test(p.id)) {
          out.push({ id: p.id, role: 'solid', shape: prism(outline, [], p.y - p.thick, () => p.y + RAIL_H), at: [0, 0, 0], rot: NO_ROT })
          break
        }
        // (a deck deeper than DECK_TOP is a floor DECK_TOP deep on a solid block: the walker is lifted out of a floor it
        // has sunk into, and grazing a tall deck's side it would be lifted up it)
        const under = p.thick - DECK_TOP > 0.05 ? p.y - DECK_TOP : p.y - p.thick
        out.push({ id: p.id, role: 'floor', shape: prism(outline, [], under, () => p.y), at: [0, 0, 0], rot: NO_ROT })
        if (under > p.y - p.thick) out.push({ id: p.id, role: 'solid', shape: prism(outline, [], p.y - p.thick, () => under), at: [0, 0, 0], rot: NO_ROT })
        if (p.rails === false) break
        p.outline.forEach((a, i) => {
          if (Array.isArray(p.rails) && !p.rails[i]) return
          const f = fence(p.id, 'rail', a, p.outline[(i + 1) % p.outline.length]!, p.y, p.y + RAIL_H, RAIL_THICK)
          if (f) out.push(f)
        })
        break
      }
      case 'slope': {
        // (solid pieces, not a hollow mesh: a body can never be found inside a hull, where a mesh has no inside)
        const holes = p.holes.map((h) => Array.from({ length: 24 }, (_, k): V2 => [h.at[0] + h.r * Math.cos((k / 24) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 24) * Math.PI * 2)]))
        berm(p.id, clean(p.outline), holes, (x, z) => Math.max(0.05, planeY(p.plane, x, z)), out)
        break
      }
      case 'stair':
        stair(p, out, stairs, parts)
        break
      case 'truss':
        if (Math.max(p.width, p.depth) >= OPEN_LATTICE) lattice(p, out, reach, decks)
        else member(p, out)
        break
      case 'beam':
        member(p, out)
        break
      case 'pipe': {
        const pts = p.closed ? [...p.points, p.points[0]!] : p.points
        // (a thin run low over its floor, a chain slung between bollards or a flight's handrail, is a barrier: the body
        // can't pass under it and would step, or perch its round foot, onto it; a fence under it, RAIL_H tall over the
        // floor under each end, as a deck's rail. Its floor is the nearest under it: the ground, a deck or a flight, so a
        // handrail on a flight dug below ground fences that flight, not the ground over it)
        const floors = pts.map((q) => floorUnder(q))
        const low = p.r <= THIN_PIPE && pts.every((q, i) => floors[i] !== null && q[1] + p.r - floors[i]! <= LOW_PIPE)
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1]!
          const b = pts[i]!
          const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
          if (len < 0.01) continue
          if (low) {
            const [fa, fb] = [floors[i - 1]!, floors[i]!]
            if (Math.abs(fb - fa) < 0.01) {
              const f = fence(p.id, 'rail', [a[0], a[2]], [b[0], b[2]], fa, fa + RAIL_H, RAIL_THICK)
              if (f) out.push(f)
            } else if (Math.hypot(b[0] - a[0], b[2] - a[2]) >= 0.05) {
              // (over a flight: a slab leaning with it, from the floor under each end to over it, as tall as a flight's
              // own rail fence on that pitch, ./stair)
              const l = Math.hypot(b[0] - a[0], b[2] - a[2])
              const h = RAIL_H + 0.35 * (Math.hypot(l, fb - fa) / l - 1) + 0.1
              const side: V3 = [(-(b[2] - a[2]) / l) * (RAIL_THICK / 2), 0, ((b[0] - a[0]) / l) * (RAIL_THICK / 2)]
              const f: V3[] = []
              for (const [e, y] of [[a, fa], [b, fb]] as const) for (const s of [-1, 1]) for (const t of [0, h]) f.push(add([e[0], y + t, e[2]], side, s))
              out.push(hull(p.id, 'rail', f))
            }
            continue
          }
          const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
          q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
          out.push({ id: p.id, role: 'solid', shape: { k: 'capsule', half: len / 2, r: p.r }, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [q.x, q.y, q.z, q.w] })
        }
        break
      }
      case 'canopy': {
        const t = Math.max(0.12, p.thick)
        out.push(hull(p.id, 'solid', p.corners.flatMap((c) => [c, add(c, [0, -t, 0])])))
        if (p.posts) for (const c of p.corners) out.push(box(p.id, 'solid', [c[0], c[1] / 2, c[2]], yawAxes(0), [0.13, c[1] / 2, 0.13]))
        break
      }
      default:
        break
    }
  }
  return { colliders: out, stairs, rooms }
}
