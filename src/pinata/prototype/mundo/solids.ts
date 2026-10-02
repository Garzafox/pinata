// PROTOTYPE — where a landmark's parts stand in a piñata's way. The piñatas walk the park's flat map (fauna/body.ts
// `walkable`), which knows the park's ground, water and buildings but not a landmark's walls, posts, rails or stairs: a
// landmark's walker (../edificios/walk) has those as colliders, for the gardener alone. This lays them on a map of
// CELL m cells: a cell is in the way when a part (solid, rail or ramp; not a floor, which is stood on or walked under)
// comes within BODY of the cell's middle at any of a piñata's body heights (BAND) over the world's ground there. So a
// piñata walks round a wall or a post and under a roof, and never up a landmark's stairs or onto its decks.
// Pure: three's quaternions only.
import * as THREE from 'three'
import type { ColliderSpec } from '../edificios/walk/colliders.ts'

/** a piñata's body over the ground (m), where it's checked */
export const BAND = [0.3, 0.75, 1.2] as const
/** the map's cell (m), and the room a body keeps round a part (m: about a gallo's half-width) */
export const CELL = 0.5
export const BODY = 0.25

export interface SolidMap {
  x0: number
  z0: number
  nx: number
  nz: number
  /** 1 where a part is in the way */
  cells: Uint8Array
}

const q = new THREE.Quaternion()
const inv = new THREE.Quaternion()
const p = new THREE.Vector3()
const box = new THREE.Box3()

/** the convex outline (x, z pairs, anticlockwise) of a hull's points seen from above, and its height range */
function outline(points: Float32Array) {
  const pts: [number, number][] = []
  let y0 = Infinity
  let y1 = -Infinity
  for (let i = 0; i < points.length; i += 3) {
    pts.push([points[i]!, points[i + 2]!])
    y0 = Math.min(y0, points[i + 1]!)
    y1 = Math.max(y1, points[i + 1]!)
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const h: [number, number][] = []
    for (const v of list) {
      while (h.length >= 2 && cross(h[h.length - 2]!, h[h.length - 1]!, v) <= 0) h.pop()
      h.push(v)
    }
    h.pop()
    return h
  }
  return { ring: [...half(pts), ...half([...pts].reverse())], y0, y1 }
}

/** how far (x, z) lies outside a convex anticlockwise ring (0 inside) */
function outside(ring: [number, number][], x: number, z: number) {
  if (ring.length < 3) return Infinity
  let inside = true
  let near = Infinity
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]!
    const [bx, bz] = ring[(i + 1) % ring.length]!
    const ex = bx - ax
    const ez = bz - az
    if (ex * (z - az) - ez * (x - ax) < 0) inside = false
    const len = ex * ex + ez * ez
    const k = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / len)) : 0
    near = Math.min(near, Math.hypot(ax + ex * k - x, az + ez * k - z))
  }
  return inside ? 0 : near
}

/** whether the point `p`, in the collider's own frame, is within BODY of its shape */
function meets(s: ColliderSpec['shape'], hull: ReturnType<typeof outline> | null, l: THREE.Vector3): boolean {
  switch (s.k) {
    case 'cuboid':
      return Math.abs(l.x) <= s.half[0] + BODY && Math.abs(l.y) <= s.half[1] + BODY && Math.abs(l.z) <= s.half[2] + BODY
    case 'cylinder':
      return Math.abs(l.y) <= s.half + BODY && Math.hypot(l.x, l.z) <= s.r + BODY
    case 'capsule': {
      const y = Math.max(-s.half, Math.min(s.half, l.y))
      return Math.hypot(l.x, l.y - y, l.z) <= s.r + BODY
    }
    case 'hull':
      return !!hull && l.y >= hull.y0 - BODY && l.y <= hull.y1 + BODY && outside(hull.ring, l.x, l.z) <= BODY
    default:
      return false
  }
}

/** the corners of a shape's own bounds (in its frame), for its world bounds */
function corners(s: ColliderSpec['shape']): [number, number, number][] {
  let hx = 0
  let hy = 0
  let hz = 0
  if (s.k === 'cuboid') [hx, hy, hz] = s.half
  else if (s.k === 'cylinder') [hx, hy, hz] = [s.r, s.half, s.r]
  else if (s.k === 'capsule') [hx, hy, hz] = [s.r, s.half + s.r, s.r]
  else if (s.k === 'hull') {
    const b = new THREE.Box3().setFromArray(s.points)
    return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z])
  } else return []
  return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz])
}

/** the map of where a landmark's parts (`colliders`, in its frame, which sits at `origin` in the world) stand in a
 * piñata's way, over the world's `bounds` (x0, z0, x1, z1), on the world's `ground` */
export function solidMap(colliders: readonly ColliderSpec[], origin: readonly [number, number, number], ground: (x: number, z: number) => number, bounds: readonly [number, number, number, number]): SolidMap {
  const [x0, z0, x1, z1] = bounds
  const nx = Math.max(1, Math.ceil((x1 - x0) / CELL))
  const nz = Math.max(1, Math.ceil((z1 - z0) / CELL))
  const cells = new Uint8Array(nx * nz)
  // the ground under each cell's middle, found once
  const under = new Float32Array(nx * nz).fill(Number.NaN)
  const groundAt = (i: number, j: number) => {
    const k = j * nx + i
    if (Number.isNaN(under[k]!)) under[k] = ground(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)
    return under[k]!
  }
  const [ox, oy, oz] = origin
  for (const c of colliders) {
    if (c.role === 'floor') continue
    const cs = corners(c.shape)
    if (!cs.length) continue
    q.set(c.rot[0], c.rot[1], c.rot[2], c.rot[3])
    inv.copy(q).invert()
    box.makeEmpty()
    for (const [x, y, z] of cs) box.expandByPoint(p.set(x, y, z).applyQuaternion(q).add({ x: c.at[0] + ox, y: c.at[1] + oy, z: c.at[2] + oz }))
    const i0 = Math.max(0, Math.floor((box.min.x - BODY - x0) / CELL))
    const i1 = Math.min(nx - 1, Math.floor((box.max.x + BODY - x0) / CELL))
    const j0 = Math.max(0, Math.floor((box.min.z - BODY - z0) / CELL))
    const j1 = Math.min(nz - 1, Math.floor((box.max.z + BODY - z0) / CELL))
    const hull = c.shape.k === 'hull' ? outline(c.shape.points) : null
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i
        if (cells[k]) continue
        const g = groundAt(i, j)
        for (const h of BAND) {
          const y = g + h
          if (y < box.min.y - BODY || y > box.max.y + BODY) continue
          p.set(x0 + (i + 0.5) * CELL - ox - c.at[0], y - oy - c.at[1], z0 + (j + 0.5) * CELL - oz - c.at[2]).applyQuaternion(inv)
          if (meets(c.shape, hull, p)) {
            cells[k] = 1
            break
          }
        }
      }
  }
  return { x0, z0, nx, nz, cells }
}

/** whether a part stands in a piñata's way at world (x, z) (off the map: no) */
export function solidAt(m: SolidMap, x: number, z: number): boolean {
  const i = Math.floor((x - m.x0) / CELL)
  const j = Math.floor((z - m.z0) / CELL)
  if (i < 0 || j < 0 || i >= m.nx || j >= m.nz) return false
  return m.cells[j * m.nx + i] === 1
}
