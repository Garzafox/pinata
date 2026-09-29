// PROTOTYPE — walk mode's colliders, made from a building's blueprint (any PARTS list), kind by kind: the pattern for every
// landmark (and the building skill). Plain data here (shapes, poses, and what each is for); ./walker.ts puts them in
// the Rapier world, as fixed colliders, and runs the gardener's capsule among them.
//
// box, wall, rock, disc   solids: an oriented cuboid (a wall's slab), a rock's own hull, the sunflower's round rim
// hall                    a shed: a cuboid to its eaves and its roof's hull over it; a room (a raised hall, or one with
//                         doors: the head house, the tower's hut) is its walls, less their doorways, and its roof
// vessel                  a hull per course of its profile (the polygon it's drawn as, frustum by frustum)
// deck                    a slab (a closed trimesh of its outline, top to underside) and, along every railed edge, a
//                         rail: a thin cuboid RAIL_H tall (a little over the drawn 1.1 m, so no jump clears it)
// slope                   a solid berm: its plan in triangles, each a prism from under the ground to its planted plane
//                         (so nothing gets under or into it, and nothing is ever found inside it)
// stair                   a smooth ramp (a plank under its treads' line) and, when it has handrails, a rail fence up
//                         each side from its treads to RAIL_H over them (more on a steep flight); the flights are listed too (STAIRS), for the
//                         walker's stair assist
// truss, beam             a solid cuboid along the member; an inclined lattice's ends are cut square to the plumb
//                         line, so its lower corners don't poke into what it climbs into (the conveyor's head house).
//                         A vertical lattice with flights inside (a stair tower) is solid only at its four legs, its
//                         faces fences but where its doors open them
// pipe                    a capsule per run
// canopy                  its sheet's hull (thickened), and its posts
// sign, flags             nothing (up on the walls, out of reach)
// The stage's ground is one wide slab at y 0, fenced at the stage's edge.
import * as THREE from 'three'
import { type Part, type V2, type V3, hallWalls, memberAxes, planeY } from '../horno3/blueprint'
import { piecesOf } from '../horno3/massing'

/** what the colliders' rails stand to over their floor (m): over the drawn railing (1.1), under the body's height */
export const RAIL_H = 1.3
/** how far out the stage's ground goes, from the building's centre (m) */
export const REACH = 170
/** a flight's plank under its treads' line (m, plumb) */
const RAMP_THICK = 0.35
const RAIL_THICK = 0.12
const FENCE_THICK = 0.12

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
  const ring = (r: number, y: number): V3[] =>
    r < 0.02
      ? [[p.at[0], p.at[1] + y, p.at[2]]]
      : Array.from({ length: n }, (_, k) => {
          const a = (k / n) * Math.PI * 2 + yaw
          return [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)] as V3
        })
  for (let i = 1; i < p.profile.length; i++) {
    const [r0, y0] = p.profile[i - 1]!
    const [r1, y1] = p.profile[i]!
    if (Math.abs(y1 - y0) < 0.02 || (r0 < 0.02 && r1 < 0.02)) continue
    out.push(hull(p.id, 'solid', [...ring(r0, y0), ...ring(r1, y1)]))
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

/** a stair tower: its four legs, and its braced faces as fences but where its doors open them */
function stairTower(p: Extract<Part, { kind: 'truss' }>, out: ColliderSpec[]) {
  const { w } = memberAxes(p.from, p.to, p.yaw)
  const cx = (p.from[0] + p.to[0]) / 2
  const cz = (p.from[2] + p.to[2]) / 2
  const y0 = Math.min(p.from[1], p.to[1])
  const y1 = Math.max(p.from[1], p.to[1])
  const [ux, uz] = [w[0], w[2]]
  const at = (u: number, v: number): V2 => [cx + ux * u - uz * v, cz + uz * u + ux * v]
  const hw = p.width / 2
  const hd = p.depth / 2
  const leg = Math.min(0.45, Math.max(0.12, Math.min(p.width, p.depth) * 0.1))
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [lx, lz] = at(i * hw, j * hd)
    out.push(box(p.id, 'solid', [lx, (y0 + y1) / 2, lz], yawAxes(Math.atan2(-uz, ux)), [leg / 2, (y1 - y0) / 2, leg / 2]))
  }
  for (const face of ['+w', '-w', '+d', '-d'] as const) {
    const k = face[0] === '+' ? 1 : -1
    const [a, b] = face[1] === 'w' ? [at(k * hw, -hd), at(k * hw, hd)] : [at(-hw, k * hd), at(hw, k * hd)]
    let spans: [number, number][] = [[y0, y1]]
    for (const d of p.doors ?? []) {
      if (d.face !== face) continue
      spans = spans.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, y0 + d.y0)], [Math.max(s0, y0 + d.y0 + d.height), s1]]).filter(([s0, s1]) => s1 > s0 + 1e-6)
    }
    for (const [s0, s1] of spans) {
      const f = fence(p.id, 'rail', a, b, s0, s1, FENCE_THICK)
      if (f) out.push(f)
    }
  }
}

/** a gabled hall: its walls (a room's less its doors, a shed's one block) and its roof's hull */
function hall(p: Extract<Part, { kind: 'hall' }>, out: ColliderSpec[], rooms: Room[]) {
  const base = p.base ?? 0
  const [X, , Z] = yawAxes(p.yaw)
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + X[0] * x + Z[0] * z, base + y, p.at[1] + X[2] * x + Z[2] * z]
  const h = p.width / 2
  const L = p.length / 2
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
  for (const s of [-1, 1]) {
    const f: V3[] = []
    for (const e of [p.from, p.to]) for (const t of [-1, 1]) for (const y of [0, h]) f.push(add(add(e, side, s * hw + (t * RAIL_THICK) / 2), [0, y, 0]))
    out.push(hull(p.id, 'rail', f))
  }
}

/** the colliders for a blueprint's parts, the flights, the rooms */
export function collidersFor(parts: readonly Part[]): WalkColliders {
  const out: ColliderSpec[] = []
  const stairs: StairSpan[] = []
  const rooms: Room[] = []
  // the stage's ground, a slab under y 0 out past REACH, and a fence round its edge
  out.push(box('ground', 'floor', [0, -1, 0], yawAxes(0), [REACH + 5, 1, REACH + 5]))
  for (const [a, b] of [[[-REACH, -REACH], [REACH, -REACH]], [[REACH, -REACH], [REACH, REACH]], [[REACH, REACH], [-REACH, REACH]], [[-REACH, REACH], [-REACH, -REACH]]] as [V2, V2][]) {
    out.push(fence('stage-edge', 'solid', a, b, 0, 4, 1)!)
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
        out.push(hull(p.id, 'solid', pts))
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
      case 'deck': {
        const outline = clean(p.outline)
        if (outline.length < 3) break
        out.push({ id: p.id, role: 'floor', shape: prism(outline, [], p.y - p.thick, () => p.y), at: [0, 0, 0], rot: NO_ROT })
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
      case 'beam': {
        const { a } = memberAxes(p.from, p.to, p.yaw)
        if (p.kind === 'truss' && Math.abs(a[1]) > 0.985 && hasFlightsInside(p, parts)) stairTower(p, out)
        else member(p, out)
        break
      }
      case 'pipe': {
        const pts = p.closed ? [...p.points, p.points[0]!] : p.points
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1]!
          const b = pts[i]!
          const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
          if (len < 0.01) continue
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

/** a vertical lattice with a flight inside it (a stair tower) */
function hasFlightsInside(p: Extract<Part, { kind: 'truss' }>, parts: readonly Part[]) {
  const { w } = memberAxes(p.from, p.to, p.yaw)
  const cx = (p.from[0] + p.to[0]) / 2
  const cz = (p.from[2] + p.to[2]) / 2
  const ylo = Math.min(p.from[1], p.to[1])
  const yhi = Math.max(p.from[1], p.to[1])
  return parts.some((o) => {
    if (o.kind !== 'stair') return false
    const m: V3 = [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2, (o.from[2] + o.to[2]) / 2]
    return m[1] >= ylo - 0.1 && m[1] <= yhi + 0.5 && Math.abs((m[0] - cx) * w[0] + (m[2] - cz) * w[2]) < p.width / 2 && Math.abs(-(m[0] - cx) * w[2] + (m[2] - cz) * w[0]) < p.depth / 2
  })
}
