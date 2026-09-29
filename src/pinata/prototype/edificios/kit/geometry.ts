// PROTOTYPE — the building kit's geometry on blueprint parts (./parts.ts), exact enough to reason with and no three.js:
// each kind's solid as a distance (distanceTo: a lathe (upright, laid over, or a wedge of one), capsules, oriented boxes, slab prisms, a hall's extruded section,
// a lattice as a hollow box), its bounds, a polygon's signed distance, a slope's plane and a hall's walls less its doors.
// The check (./check.ts), the passes (./passes.ts), the far version, the walk colliders and a landmark's footprint use it.
import { type Box, type Hall, type HallDoor, type Part, SIGN_DEPTH, type Sign, type Stair, type V2, type V3, type Vault, type Vessel, type Wall, add, clamp, cross3, dot3, lerp3, memberAxes, norm3, sub3 } from './parts'

export type Box3 = { min: V3; max: V3 }

/** an oriented box: its centre, three unit axes, the half extents along them */
export interface OBB { c: V3; ax: [V3, V3, V3]; h: V3 }

export function memberBox(from: V3, to: V3, width: number, depth: number, yaw?: number): OBB {
  const { a, w, n, len } = memberAxes(from, to, yaw)
  return { c: lerp3(from, to, 0.5), ax: [a, w, n], h: [len / 2, width / 2, depth / 2] }
}
export const yawAxes = (yaw: number): [V3, V3, V3] => [[Math.cos(yaw), 0, -Math.sin(yaw)], [0, 1, 0], [Math.sin(yaw), 0, Math.cos(yaw)]]
export const boxOBB = (p: Box): OBB => ({ c: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]], ax: yawAxes(p.yaw ?? 0), h: [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2] })
export function wallOBB(p: Wall): OBB {
  const a: V3 = [p.from[0], p.height / 2, p.from[1]]
  const b: V3 = [p.to[0], p.height / 2, p.to[1]]
  const along = norm3(sub3(b, a))
  return { c: lerp3(a, b, 0.5), ax: [along, [0, 1, 0], [along[2], 0, -along[0]]], h: [Math.hypot(b[0] - a[0], b[2] - a[2]) / 2, p.height / 2, p.thick / 2] }
}
export const signOBB = (p: Sign): OBB => {
  const ax = yawAxes(p.yaw)
  return { c: add(p.at, ax[2], SIGN_DEPTH / 2), ax, h: [p.size[0] / 2, p.size[1] / 2, SIGN_DEPTH / 2] }
}
/** a flight as a plank 0.3 m deep over its from → to line (the treads' nosing line) */
export const stairOBB = (p: Stair): OBB => {
  const b = memberBox(p.from, p.to, p.width, 0.3)
  return { ...b, c: add(b.c, b.ax[2], 0.15) }
}

export function obbLocal(b: OBB, q: V3): V3 {
  const d = sub3(q, b.c)
  return [dot3(d, b.ax[0]), dot3(d, b.ax[1]), dot3(d, b.ax[2])]
}
export function obbDist(b: OBB, q: V3) {
  const l = obbLocal(b, q)
  return Math.hypot(Math.max(0, Math.abs(l[0]) - b.h[0]), Math.max(0, Math.abs(l[1]) - b.h[1]), Math.max(0, Math.abs(l[2]) - b.h[2]))
}
/** the distance to a box's faces: a lattice is hollow */
export function obbShell(b: OBB, q: V3) {
  const out = obbDist(b, q)
  if (out > 0) return out
  const l = obbLocal(b, q)
  return Math.min(b.h[0] - Math.abs(l[0]), b.h[1] - Math.abs(l[1]), b.h[2] - Math.abs(l[2]))
}
/** points over a box's surface: its corners, edge middles and face centres */
export function obbPoints(b: OBB): V3[] {
  const out: V3[] = []
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) {
    if (!i && !j && !k) continue
    out.push(add(add(add(b.c, b.ax[0], i * b.h[0]), b.ax[1], j * b.h[1]), b.ax[2], k * b.h[2]))
  }
  return out
}

/** a closed polygon's signed distance (negative inside) */
export function polyDist(poly: V2[], x: number, z: number) {
  let d = Infinity
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    const ex = xi - xj
    const ez = zi - zj
    const t = clamp(((x - xj) * ex + (z - zj) * ez) / (ex * ex + ez * ez || 1), 0, 1)
    d = Math.min(d, Math.hypot(x - xj - ex * t, z - zj - ez * t))
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside ? -d : d
}
/** a prism's distance from its cross-section's signed distance and the interval it spans (0 inside) */
export const prism = (d2: number, t: number, t0: number, t1: number) => Math.hypot(Math.max(0, d2), Math.max(0, t0 - t, t - t1))

export function segDist(q: V3, a: V3, b: V3) {
  const ab = sub3(b, a)
  const l2 = dot3(ab, ab)
  const t = l2 ? clamp(dot3(sub3(q, a), ab) / l2, 0, 1) : 0
  return Math.hypot(q[0] - a[0] - ab[0] * t, q[1] - a[1] - ab[1] * t, q[2] - a[2] - ab[2] * t)
}

/** a point's distance to a triangle */
export function triDist(p: V3, a: V3, b: V3, c: V3) {
  const ab = sub3(b, a)
  const ac = sub3(c, a)
  const n = cross3(ab, ac)
  const nl = Math.hypot(n[0], n[1], n[2])
  if (nl > 1e-9) {
    const ap = sub3(p, a)
    const u = cross3(ab, ap)
    const v = cross3(sub3(c, b), sub3(p, b))
    const w = cross3(sub3(a, c), sub3(p, c))
    if (dot3(u, n) >= 0 && dot3(v, n) >= 0 && dot3(w, n) >= 0) return Math.abs(dot3(ap, n)) / nl
  }
  return Math.min(segDist(p, a, b), segDist(p, b, c), segDist(p, c, a))
}

/** a laid-over vessel's frame (its `axis`): the unit vectors its lathe's x, y (the axis) and z go to, right-handed; null
 *  for an upright one */
export function vesselAxes(p: Vessel): [V3, V3, V3] | null {
  if (!p.axis) return null
  const y = norm3(p.axis)
  const x = norm3(cross3(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y))
  return [x, y, cross3(x, y)]
}
/** a world point in a vessel's own frame, as if it stood upright on its `at` (itself for an upright one) */
export function intoVessel(p: Vessel, q: V3): V3 {
  const f = vesselAxes(p)
  if (!f) return q
  const d = sub3(q, p.at)
  return [p.at[0] + dot3(d, f[0]), p.at[1] + dot3(d, f[1]), p.at[2] + dot3(d, f[2])]
}
/** a point in a vessel's upright frame back in the world (the inverse of intoVessel) */
export function outOfVessel(p: Vessel, q: V3): V3 {
  const f = vesselAxes(p)
  if (!f) return q
  const d = sub3(q, p.at)
  return add(add(add(p.at, f[0], d[0]), f[1], d[1]), f[2], d[2])
}

/** a swept vessel's wedge (./parts.ts Vessel `sweep`), its angles turned by its yaw; null for a whole one */
export function sweepOf(p: Vessel): [number, number] | null {
  if (!p.sweep) return null
  return [p.sweep[0] + (p.yaw ?? 0), p.sweep[1] + (p.yaw ?? 0)]
}
/** the plan's signed distance (negative inside) from a swept vessel's wedge about its `at` (the wedge is convex: it spans
 *  at most π); -Infinity for a whole vessel */
export function sweepDist(p: Vessel, x: number, z: number) {
  const w = sweepOf(p)
  if (!w) return -Infinity
  const dx = x - p.at[0]
  const dz = z - p.at[2]
  // each face's outward normal: away from the wedge, toward smaller angles at a0 and larger ones at a1
  return Math.max(-Math.cos(w[0]) * dx + Math.sin(w[0]) * dz, Math.cos(w[1]) * dx - Math.sin(w[1]) * dz)
}
/** the angles a vessel is sampled at round its axis (yaw included): n round a whole one, n + 1 across a wedge, ends in */
export function vesselAngles(p: Vessel, n: number): number[] {
  const w = sweepOf(p)
  if (!w) return Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2 + (p.yaw ?? 0))
  return Array.from({ length: n + 1 }, (_, k) => w[0] + ((w[1] - w[0]) * k) / n)
}

/** a vessel's radius at y (from its foot); the widest where the profile steps; -1 outside it */
export function vesselR(p: Vessel, y: number) {
  const pr = p.profile
  let r = -1
  for (let i = 1; i < pr.length; i++) {
    const [r0, ya] = pr[i - 1]!
    const [r1, yb] = pr[i]!
    if (y < ya - 1e-9 || y > yb + 1e-9) continue
    r = Math.max(r, yb > ya ? r0 + ((r1 - r0) * (y - ya)) / (yb - ya) : Math.max(r0, r1))
  }
  return r
}

/** the hall's cross-section, [x across, y up]: its own `section`, or the gable (and clerestory) */
export function hallSection(p: Hall): V2[] {
  if (p.section) return p.section
  const h = p.width / 2
  const c = p.clerestory
  return c
    ? [[-h, 0], [h, 0], [h, p.eaves], [c.half, c.base], [c.half, c.top], [c.ridgeHalf, c.top], [0, p.ridge], [-c.ridgeHalf, c.top], [-c.half, c.top], [-c.half, c.base], [-h, p.eaves]]
    : [[-h, 0], [h, 0], [h, p.eaves], [0, p.ridge], [-h, p.eaves]]
}
export const hallW = (p: Hall, x: number, y: number, z: number): V3 => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  return [p.at[0] + x * c + z * s, (p.base ?? 0) + y, p.at[1] - x * s + z * c]
}

/** a vault's arch (./parts.ts Vault): the outer radius R and its centre's height c (under the ground), the half-span s at
 *  the ground and its half-angle t0; the inner (the soffit's) radius Ri, half-span si and half-angle ti */
export function vaultArch(p: Vault) {
  const s = p.span / 2
  const R = (s * s + p.rise * p.rise) / (2 * p.rise)
  const c = p.rise - R
  const Ri = R - p.thick
  const si = Math.sqrt(Math.max(0, Ri * Ri - c * c))
  return { R, c, s, t0: Math.asin(s / R), Ri, si, ti: Math.asin(si / Ri) }
}
/** a point on a vault's outer (inner = false) or inner arc, `f` from 0 (its −x foot) to 1 (its +x foot): [x, y]; on a
 *  half vault from 0 (its crown, x = 0) to 1 (its foot) */
export function vaultArc(p: Vault, f: number, inner = false): V2 {
  const a = vaultArch(p)
  const r = inner ? a.Ri : a.R
  const t = (inner ? a.ti : a.t0) * (p.half ? f : 2 * f - 1)
  return [r * Math.sin(t), a.c + r * Math.cos(t)]
}
/** how far a vault's end reaches along its length at height y (the crown leans out by `lean`) */
export const vaultEnd = (p: Vault, y: number) => p.length / 2 - p.lean * (1 - clamp(y / p.rise, 0, 1))
/** where a vault's glazed end walls stand along its length (±) */
export const vaultGlass = (p: Vault) => p.length / 2 - p.lean - p.setback
/** a vault's frame → the world, like a hall's: x across, y up, z along */
export const vaultW = (p: Vault, x: number, y: number, z: number): V3 => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  return [p.at[0] + x * c + z * s, y, p.at[1] - x * s + z * c]
}
/** the world → a vault's frame */
export const intoVault = (p: Vault, q: V3): V3 => {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  const dx = q[0] - p.at[0]
  const dz = q[2] - p.at[1]
  return [dx * c - dz * s, q[1], dx * s + dz * c]
}
/** a vault's solid: the arch's segment from glass to glass, and the shell out to its leaning ends */
function vaultDist(p: Vault, q: V3) {
  const [x, y, z] = intoVault(p, q)
  const a = vaultArch(p)
  const r = Math.hypot(x, y - a.c)
  // a half vault stops at its middle line
  const cut = p.half ? -x : -Infinity
  const core = prism(Math.max(r - a.R, -y, cut), z, -vaultGlass(p), vaultGlass(p))
  const shell = prism(Math.max(r - a.R, a.Ri - r, -y, cut), Math.abs(z), 0, vaultEnd(p, y))
  return Math.min(core, shell)
}

/** how far a point is from a part's solid (0 inside it; a lattice is hollow) */
export function distanceTo(p: Part, q: V3): number {
  switch (p.kind) {
    case 'vessel': {
      if (p.axis) q = intoVessel(p, q)
      const pr = p.profile
      const y = q[1] - p.at[1]
      const d = Math.hypot(q[0] - p.at[0], q[2] - p.at[2])
      const y0 = pr[0]![1]
      const y1 = pr[pr.length - 1]![1]
      // a swept one: the round's distance, and at least as far as the point is out of the wedge
      const w = sweepDist(p, q[0], q[2])
      if (y < y0) return Math.max(w, Math.hypot(y0 - y, Math.max(0, d - pr[0]![0])))
      if (y > y1) return Math.max(w, Math.hypot(y - y1, Math.max(0, d - pr[pr.length - 1]![0])))
      // outside the wall: to the nearest point of the profile's outline (the side, or a shoulder above or below)
      let m = Infinity
      for (let i = 1; i < pr.length; i++) m = Math.min(m, segDist([d, y, 0], [pr[i - 1]![0], pr[i - 1]![1], 0], [pr[i]![0], pr[i]![1], 0]))
      return Math.max(w, d <= vesselR(p, y) ? 0 : m)
    }
    case 'pipe': {
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      let m = Infinity
      for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(q, pts[i - 1]!, pts[i]!))
      return Math.max(0, m - p.r)
    }
    case 'truss':
      return obbShell(memberBox(p.from, p.to, p.width, p.depth, p.yaw), q)
    case 'beam':
      return obbDist(memberBox(p.from, p.to, p.width, p.depth, p.yaw), q)
    case 'stair':
      return obbDist(stairOBB(p), q)
    case 'box':
      return obbDist(boxOBB(p), q)
    case 'wall':
      return obbDist(wallOBB(p), q)
    case 'sign':
      return obbDist(signOBB(p), q)
    case 'deck':
      return prism(polyDist(p.outline, q[0], q[2]), q[1], p.y - p.thick, p.y)
    case 'hall': {
      const c = Math.cos(p.yaw)
      const s = Math.sin(p.yaw)
      const dx = q[0] - p.at[0]
      const dz = q[2] - p.at[1]
      const x = dx * c - dz * s
      const z = dx * s + dz * c
      return prism(polyDist(hallSection(p), x, q[1] - (p.base ?? 0)), z, -p.length / 2, p.length / 2)
    }
    case 'disc':
      return prism(Math.hypot(q[0] - p.at[0], q[2] - p.at[2]) - p.r - 0.8, q[1], 0, p.at[1] + 0.5)
    case 'slope': {
      let d2 = polyDist(p.outline, q[0], q[2])
      for (const h of p.holes) d2 = Math.max(d2, h.r - Math.hypot(q[0] - h.at[0], q[2] - h.at[1]))
      return prism(d2, q[1], 0, Math.max(0.05, planeY(p.plane, q[0], q[2])))
    }
    case 'canopy': {
      // the roof sheet hangs its thickness below the corners
      const [a, b, c, d] = p.corners
      const qq = add(q, [0, p.thick / 2, 0])
      let m = Math.max(0, Math.min(triDist(qq, a, b, c), triDist(qq, a, c, d)) - p.thick / 2)
      if (p.posts) for (const k of p.corners) m = Math.min(m, Math.max(0, segDist(q, [k[0], 0, k[2]], k) - 0.13))
      return m
    }
    case 'flags':
      return Math.max(0, segDist(q, p.from, p.to) - 0.1)
    case 'rock': {
      const e = Math.hypot(q[0] - p.at[0], (q[1] - p.at[1] - p.r * 0.45) / 0.7, q[2] - p.at[2])
      return Math.max(0, (e - p.r) * 0.7)
    }
    case 'vault':
      return vaultDist(p, q)
  }
}

/** the part's axis-aligned bounds (a little generous) */
export function boundsOf(p: Part): Box3 {
  const pts: V3[] = []
  const pad = (c: V3, r: number, h = r) => pts.push([c[0] - r, c[1] - h, c[2] - r], [c[0] + r, c[1] + h, c[2] + r])
  const obb = (b: OBB) => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) pts.push(add(add(add(b.c, b.ax[0], i * b.h[0]), b.ax[1], j * b.h[1]), b.ax[2], k * b.h[2]))
  }
  switch (p.kind) {
    case 'vessel': {
      if (p.axis) {
        // a laid-over one: its profile's rings, turned into the world (16 points round, so a ring lying on its side
        // reaches exactly down to its lowest point)
        for (const [r, y] of p.profile)
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2
            pts.push(outOfVessel(p, [p.at[0] + r * Math.cos(a), p.at[1] + y, p.at[2] + r * Math.sin(a)]))
          }
        break
      }
      if (p.sweep) {
        // a wedge: its profile's rings across it, and its axis
        for (const [r, y] of p.profile) {
          pts.push([p.at[0], p.at[1] + y, p.at[2]])
          for (const a of vesselAngles(p, 16)) pts.push([p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)])
        }
        break
      }
      const rm = Math.max(...p.profile.map(([r]) => r))
      const ys = p.profile.map(([, y]) => y)
      pts.push([p.at[0] - rm, p.at[1] + Math.min(...ys), p.at[2] - rm], [p.at[0] + rm, p.at[1] + Math.max(...ys), p.at[2] + rm])
      break
    }
    case 'pipe':
      for (const q of p.points) pad(q, p.r)
      break
    case 'truss':
    case 'beam':
      obb(memberBox(p.from, p.to, p.width, p.depth, p.yaw))
      break
    case 'stair':
      obb(stairOBB(p))
      for (const q of [p.from, p.to]) pts.push(add(q, [0, 1.1, 0]))
      break
    case 'deck':
      for (const [x, z] of p.outline) pts.push([x, p.y - p.thick, z], [x, p.y + (p.rails === false ? 0 : 1.1), z])
      break
    case 'box':
      obb(boxOBB(p))
      break
    case 'wall':
      obb(wallOBB(p))
      break
    case 'sign':
      obb(signOBB(p))
      break
    case 'hall':
      for (const [x, y] of hallSection(p)) for (const z of [-p.length / 2, p.length / 2]) pts.push(hallW(p, x, y, z))
      break
    case 'disc':
      pts.push([p.at[0] - p.r - 0.8, 0, p.at[2] - p.r - 0.8], [p.at[0] + p.r + 0.8, p.at[1] + 0.6, p.at[2] + p.r + 0.8])
      break
    case 'slope':
      for (const [x, z] of p.outline) pts.push([x, 0, z], [x, planeY(p.plane, x, z), z])
      break
    case 'canopy':
      for (const q of p.corners) pts.push(q, add(q, [0, -p.thick, 0]))
      if (p.posts) for (const q of p.corners) pts.push([q[0], 0, q[2]])
      break
    case 'flags':
      for (const q of [p.from, p.to]) pts.push(add(q, [0, 0.15, 0]), add(q, [0, -p.size[1], 0]))
      break
    case 'rock':
      pts.push([p.at[0] - p.r, p.at[1], p.at[2] - p.r], [p.at[0] + p.r, p.at[1] + p.r * 1.2, p.at[2] + p.r])
      break
    case 'vault': {
      const s = p.span / 2
      const L = p.length / 2
      for (const x of [p.half ? 0 : -s, s]) for (const y of [0, p.rise]) for (const z of [-L, L]) pts.push(vaultW(p, x, y, z))
      break
    }
  }
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of pts) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i]!, q[i]!)
    max[i] = Math.max(max[i]!, q[i]!)
  }
  return { min, max }
}

/** the height of a slope's plane at (x, z) */
export function planeY([a, b, c]: [V3, V3, V3], x: number, z: number) {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  return a[1] - (n[0] * (x - a[0]) + n[2] * (z - a[2])) / n[1]
}

export const boxGap = (a: Box3, b: Box3) => {
  let s = 0
  for (let i = 0; i < 3; i++) {
    const d = Math.max(0, a.min[i]! - b.max[i]!, b.min[i]! - a.max[i]!)
    s += d * d
  }
  return Math.sqrt(s)
}

/** a hall's walls up to its eaves, less its doors: each piece on its side, u0 … u1 along the wall (the hall's z on a
 *  long wall, its x on a gable end) and y0 … y1 up from its floor (the gables' triangles and the roof are above) */
export function hallWalls(p: Hall) {
  const h = p.width / 2
  const L = p.length / 2
  const out: { side: HallDoor['side']; u0: number; u1: number; y0: number; y1: number }[] = []
  for (const side of ['+x', '-x', '+z', '-z'] as const) {
    const half = side[1] === 'x' ? L : h
    let pieces = [{ u0: -half, u1: half, y0: 0, y1: p.eaves }]
    for (const d of p.doors ?? []) {
      if (d.side !== side) continue
      const c = d.offset ?? 0
      pieces = pieces.flatMap((q) => {
        if (c + d.width / 2 <= q.u0 || c - d.width / 2 >= q.u1 || d.height <= q.y0) return [q]
        return [
          { ...q, u1: Math.min(q.u1, c - d.width / 2) },
          { ...q, u0: Math.max(q.u0, c + d.width / 2) },
          { u0: Math.max(q.u0, c - d.width / 2), u1: Math.min(q.u1, c + d.width / 2), y0: Math.max(q.y0, d.height), y1: q.y1 },
        ].filter((r) => r.u1 > r.u0 + 1e-6 && r.y1 > r.y0 + 1e-6)
      })
    }
    for (const q of pieces) out.push({ side, ...q })
  }
  return out
}
