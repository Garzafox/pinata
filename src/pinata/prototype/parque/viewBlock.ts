// PROTOTYPE — what keeps the park's camera out of the ordinary buildings (./buildings.tsx: each a prism of its plan, from
// its lowest ground less 0.5 m to its height on top; a canopy a 0.5 m slab 3.9 m up). Sampled along the line from the
// gardener out to the camera, a ball of VIEW_R round each sample: the camera stops at the last sample clear of them.
// The landmarks the park draws itself are left out (their zones' colliders answer for them: ../edificios/zone.ts).
import type * as THREE from 'three'
import type { HeroKey, ParkBuilding } from './data/types.ts'
import type { Height } from './height.ts'

/** the camera's ball (m), the step along the line, and the bins the buildings are filed in */
const VIEW_R = 0.25
const STEP = 0.25
const BIN = 32

interface Solid {
  ring: [number, number][]
  x0: number
  z0: number
  x1: number
  z1: number
  y0: number
  y1: number
}

/** whether (x, z) is inside the ring or within VIEW_R of its edge (even–odd, and each edge's distance, in one pass) */
function near(ring: [number, number][], x: number, z: number) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]!
    const [xj, zj] = ring[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
    const dx = xi - xj
    const dz = zi - zj
    const l2 = dx * dx + dz * dz
    const t = l2 ? Math.max(0, Math.min(1, ((x - xj) * dx + (z - zj) * dz) / l2)) : 0
    if (Math.hypot(x - xj - t * dx, z - zj - t * dz) < VIEW_R) return true
  }
  return c
}

/** how far the camera may stand from `from` along the unit `dir`, out to `max` m */
export type ViewReach = (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number

export function buildingsView(buildings: readonly ParkBuilding[], height: Height, placed: readonly HeroKey[] = []): ViewReach {
  const bins = new Map<number, Solid[]>()
  const key = (i: number, j: number) => i * 100003 + j
  for (const b of buildings) {
    if (b.hero && placed.includes(b.hero)) continue
    const base = Math.min(...b.ring.map(([x, z]) => height(x, z))) - 0.5
    const [y0, y1] = b.kind === 'canopy' ? [base + 3.9, base + 4.4] : [base, base + b.height + 0.5]
    const s: Solid = { ring: b.ring, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, y0, y1 }
    for (const [x, z] of b.ring) {
      s.x0 = Math.min(s.x0, x)
      s.z0 = Math.min(s.z0, z)
      s.x1 = Math.max(s.x1, x)
      s.z1 = Math.max(s.z1, z)
    }
    for (let i = Math.floor((s.x0 - VIEW_R) / BIN); i <= Math.floor((s.x1 + VIEW_R) / BIN); i++)
      for (let j = Math.floor((s.z0 - VIEW_R) / BIN); j <= Math.floor((s.z1 + VIEW_R) / BIN); j++) {
        const k = key(i, j)
        const list = bins.get(k)
        if (list) list.push(s)
        else bins.set(k, [s])
      }
  }
  const hits = (x: number, y: number, z: number) => {
    const list = bins.get(key(Math.floor(x / BIN), Math.floor(z / BIN)))
    if (!list) return false
    for (const s of list) {
      if (y < s.y0 - VIEW_R || y > s.y1 + VIEW_R || x < s.x0 - VIEW_R || x > s.x1 + VIEW_R || z < s.z0 - VIEW_R || z > s.z1 + VIEW_R) continue
      if (near(s.ring, x, z)) return true
    }
    return false
  }
  return (from, dir, max) => {
    // (what the gardener stands in already, it looks out of)
    let t = 0
    while (t < max && hits(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t)) t += STEP
    for (; t < max; t += STEP) {
      const u = Math.min(t + STEP, max)
      if (hits(from.x + dir.x * u, from.y + dir.y * u, from.z + dir.z * u)) return t
    }
    return max
  }
}
