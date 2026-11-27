// PROTOTYPE — an interior in the park (./types.ts `rooms`, `doors`, `ground`), the plain geometry ../zone.ts and
// ../Landmark.tsx share: whether a point is in a box, the walker's colliders with the interior's in place of the
// exterior's solids inside the rooms and those reaching into the doors, and the ground patch less the holes over the
// rooms below ground. All in the building's own frame.
import type { V2, V3 } from '../kit/parts'
import { type ColliderSpec, type WalkColliders, collidersFor } from '../walk/colliders'
import type { BuildingInterior, InteriorBox } from './types'

/** a point in a box's own frame: across (its width), up from its floor, along its depth */
function local(b: InteriorBox, x: number, y: number, z: number): V3 {
  const dx = x - b.at[0]
  const dz = z - b.at[2]
  const c = Math.cos(b.yaw)
  const s = Math.sin(b.yaw)
  return [dx * c - dz * s, y - b.at[1], dx * s + dz * c]
}

/** whether a point (the building's frame) is in the box, grown by `pad` all round */
export function inBox(b: InteriorBox, x: number, y: number, z: number, pad = 0) {
  const [u, v, w] = local(b, x, y, z)
  return Math.abs(u) <= b.size[0] / 2 + pad && v >= -pad && v <= b.size[1] + pad && Math.abs(w) <= b.size[2] / 2 + pad
}

/** a collider's corners, or the points it's made of (the building's frame): enough for its bounds */
function pointsOf(c: ColliderSpec): V3[] {
  const [qx, qy, qz, qw] = c.rot
  // (rotate by the quaternion, then move to its centre)
  const put = ([x, y, z]: V3): V3 => {
    // v + w t + q × t, t = 2 q × v
    const tx = 2 * (qy * z - qz * y)
    const ty = 2 * (qz * x - qx * z)
    const tz = 2 * (qx * y - qy * x)
    return [x + qw * tx + (qy * tz - qz * ty) + c.at[0], y + qw * ty + (qz * tx - qx * tz) + c.at[1], z + qw * tz + (qx * ty - qy * tx) + c.at[2]]
  }
  const s = c.shape
  const out: V3[] = []
  if (s.k === 'cuboid') {
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) out.push(put([a * s.half[0], b * s.half[1], d * s.half[2]]))
  } else if (s.k === 'capsule' || s.k === 'cylinder') {
    const h = s.half + (s.k === 'capsule' ? s.r : 0)
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) out.push(put([a * s.r, b * h, d * s.r]))
  } else {
    const v = s.k === 'hull' ? s.points : s.vertices
    for (let i = 0; i < v.length; i += 3) out.push(put([v[i]!, v[i + 1]!, v[i + 2]!]))
  }
  return out
}

/** whether a collider reaches into a box: its points' bounds in the box's own frame overlap the box (a little more
 *  than the truth for a tilted solid, never less) */
function reaches(c: ColliderSpec, b: InteriorBox) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, w0 = Infinity, w1 = -Infinity
  for (const [x, y, z] of pointsOf(c)) {
    const [u, v, w] = local(b, x, y, z)
    u0 = Math.min(u0, u), u1 = Math.max(u1, u), v0 = Math.min(v0, v), v1 = Math.max(v1, v), w0 = Math.min(w0, w), w1 = Math.max(w1, w)
  }
  return u1 > -b.size[0] / 2 && u0 < b.size[0] / 2 && v1 > 0 && v0 < b.size[1] && w1 > -b.size[2] / 2 && w0 < b.size[2] / 2
}

/** a collider's middle (its points' bounds') */
function middleOf(c: ColliderSpec): V3 {
  if (c.shape.k !== 'hull' && c.shape.k !== 'trimesh') return c.at
  const p = pointsOf(c)
  const lo = [0, 1, 2].map((i) => Math.min(...p.map((q) => q[i]!)))
  const hi = [0, 1, 2].map((i) => Math.max(...p.map((q) => q[i]!)))
  return [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2]
}

/**
 * The walker's colliders with an interior in place: the exterior's (`outside`, the blueprint's) less its solids whose
 * middle falls in a room and less everything but floors that reaches into a door, and the interior's own parts (no stage ground:
 * the page brings its own). `offset`: where the interior's frame sits in the colliders' (a neighbour's interior, in
 * another landmark's walker).
 */
export function withInterior(outside: WalkColliders, interior: BuildingInterior, offset: V3 = [0, 0, 0]): WalkColliders {
  const rooms = (interior.rooms ?? []).map((b) => ({ ...b, at: [b.at[0] + offset[0], b.at[1] + offset[1], b.at[2] + offset[2]] as V3 }))
  const doors = (interior.doors ?? []).map((b) => ({ ...b, at: [b.at[0] + offset[0], b.at[1] + offset[1], b.at[2] + offset[2]] as V3 }))
  const keep = (c: ColliderSpec) => {
    // (the page's own ground and buildings stay whatever the rooms say)
    if (c.id === 'zone-ground' || c.id === 'zone-building') return true
    const [x, y, z] = middleOf(c)
    if (rooms.some((b) => inBox(b, x, y, z))) return false
    // (a floor stays: a door box touching the plaza dropped the whole plaza's deck)
    return c.role === 'floor' || !doors.some((b) => reaches(c, b))
  }
  const own = collidersFor(interior.parts, { stage: false })
  const move = (p: V3): V3 => [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]]
  return {
    colliders: [...outside.colliders.filter(keep), ...own.colliders.map((c) => ({ ...c, at: move(c.at) }))],
    stairs: [...outside.stairs, ...own.stairs.map((s) => ({ ...s, from: move(s.from), to: move(s.to) }))],
    rooms: [...outside.rooms, ...own.rooms.map((r) => ({ ...r, cx: r.cx + offset[0], cz: r.cz + offset[2], base: r.base + offset[1], eaves: r.eaves + offset[1] }))],
  }
}

/** whether a plan point is in a polygon */
export function inPolygon(ring: readonly V2[], x: number, z: number) {
  let k = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]!
    const [xj, zj] = ring[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) k = !k
  }
  return k
}

/** a ground mesh's triangles (indexed, the building's frame) less those wholly over a hole (all three corners in one):
 *  the ground stays over a hole's ragged edge, where the interior's own roof and floors take over */
export function holedIndices(vertices: Float32Array, indices: Uint32Array, holes: readonly (readonly V2[])[]) {
  if (!holes.length) return indices
  const over = new Uint8Array(vertices.length / 3)
  for (let v = 0; v < over.length; v++) over[v] = holes.some((h) => inPolygon(h, vertices[v * 3]!, vertices[v * 3 + 2]!)) ? 1 : 0
  const out: number[] = []
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]!, b = indices[t + 1]!, c = indices[t + 2]!
    if (over[a] && over[b] && over[c]) continue
    out.push(a, b, c)
  }
  return new Uint32Array(out)
}
