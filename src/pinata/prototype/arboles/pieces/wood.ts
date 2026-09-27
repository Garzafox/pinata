// PROTOTYPE — what's left when a tree is felled: logs and a stump, in the kind's bark (the tile-mosaic paper, painted as
// the variants paper each trunk) with their cut faces showing pale rings (a painted end cap: see ringMaterial).
//   logs    short logs laid in a little heap (a row, then rows in the grooves above), each a touch different in length,
//           girth and angle, sawn ends a little off square, a branch stub or two
//   stump   the trunk's foot with its root flare, cut by the axe: the notch side lower, the back cut higher, a jagged step
//           of torn fibres between them where the tree broke as it fell (toward +x)
import * as THREE from 'three'
import type { V3 } from '../../paper/sdf'
import type { TreeBuilt, TreeKind } from '../types'
import { type Mesh, WOOD, built, cell, paperPiece, ringMaterial, rng } from './kit'

const TAU = Math.PI * 2

/** the bark's region at angle `a` round the trunk, `s` (m) along it, for a trunk of radius R */
function barkOf(kind: TreeKind, a: number, s: number, R: number): string {
  const around = ((a / TAU + 1) % 1) * TAU * R
  const n = WOOD[kind].bark.length
  const pick = (v: number) => `bark${Math.min(n - 1, Math.floor(v * n))}`
  if (kind === 'sabino') {
    // fibrous: long strips along the trunk
    const strip = Math.floor(around / 0.09)
    return pick(cell(strip, Math.floor(s / 0.5 + strip * 0.37), 3))
  }
  if (kind === 'encino') {
    // plates in rows split by dark furrows
    const col = Math.floor(around / 0.11)
    const v = cell(col, Math.floor(s / 0.2 + (col % 2) * 0.5), 7)
    return v < 0.18 ? 'bark2' : v < 0.6 ? 'bark0' : v < 0.9 ? 'bark1' : 'bark3'
  }
  return pick(cell(Math.floor(around / 0.07), Math.floor(s / 0.1), 5))
}

const barkColors = (kind: TreeKind) => {
  const out: Record<string, string> = {}
  WOOD[kind].bark.forEach((c, i) => (out[`bark${i}`] = c))
  out.cambium = WOOD[kind].cambium
  out.wood = WOOD[kind].sap
  return out
}

/** a cut face: a fan of rings round `centre` in the plane (e1, e2), its outline `edge(θ)` (m); `ring` = the point
 * over R, for the ring painting. With `height`, each point is lifted to height(x, z) (a stump's uneven chop), and with
 * `skirt` its rim is turned down that far (m), over the bark's cut edge below it. */
function capInto(out: { pos: number[]; nor: number[]; ring: number[]; idx: number[] }, centre: THREE.Vector3, e1: THREE.Vector3, e2: THREE.Vector3, n: THREE.Vector3, R: number, edge: (th: number) => number, seed: number, rings = 4, segs = 28, height?: (x: number, z: number) => number, skirt = 0) {
  const v0 = out.pos.length / 3
  const p = new THREE.Vector3()
  const push = (rho: number, th: number) => {
    const r = rho * edge(th)
    const x = Math.cos(th) * r
    const y = Math.sin(th) * r
    p.copy(centre).addScaledVector(e1, x).addScaledVector(e2, y)
    if (height) p.y = height(p.x, p.z)
    out.pos.push(p.x, p.y, p.z)
    out.nor.push(n.x, n.y, n.z)
    // the ring painting's frame: 1 at the rim, whatever the outline
    out.ring.push(Math.cos(th) * rho, Math.sin(th) * rho, seed)
  }
  push(0, 0)
  for (let j = 1; j <= rings; j++) for (let k = 0; k < segs; k++) push(j / rings, (k / segs) * TAU)
  if (skirt > 0)
    for (let k = 0; k < segs; k++) {
      const th = (k / segs) * TAU
      push(1.02, th)
      const v = out.pos.length - 3
      out.pos[v + 1]! -= skirt
      out.nor.splice(v, 3, Math.cos(th) * e1.x + Math.sin(th) * e2.x, 0, Math.cos(th) * e1.z + Math.sin(th) * e2.z)
    }
  const all = skirt > 0 ? rings + 1 : rings
  for (let k = 0; k < segs; k++) out.idx.push(v0, v0 + 1 + k, v0 + 1 + ((k + 1) % segs))
  for (let j = 1; j < all; j++)
    for (let k = 0; k < segs; k++) {
      const a = v0 + 1 + (j - 1) * segs + k
      const b = v0 + 1 + (j - 1) * segs + ((k + 1) % segs)
      out.idx.push(a, a + segs, b, b, a + segs, b + segs)
    }
}

function capMesh(out: { pos: number[]; nor: number[]; ring: number[]; idx: number[] }, kind: TreeKind): Mesh {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3))
  g.setAttribute('ring', new THREE.Float32BufferAttribute(out.ring, 3))
  g.setIndex(out.idx)
  g.computeBoundingSphere()
  return { geometry: g, material: ringMaterial(WOOD[kind]) }
}

// ── logs ───────────────────────────────────────────────────────────────────────────────────────────────────────────

interface Log {
  c: THREE.Vector3
  /** local → world rotation (the log's axis is its local x) */
  q: THREE.Quaternion
  inv: THREE.Quaternion
  R: number
  L: number
  /** the sawn ends' normals, local (a little off the axis) */
  n0: THREE.Vector3
  n1: THREE.Vector3
  seed: number
  stubs: { a: number; s: number; r: number }[]
}

/** the log's girth at angle a (round its axis), a little out of round */
const girth = (g: Log, a: number, s: number) => g.R * (1 + 0.035 * Math.sin(3 * a + g.seed) + 0.02 * Math.sin(7 * a - g.seed * 2 + s * 3))

function logDist(g: Log, x: number, y: number, z: number) {
  const a = Math.atan2(z, y)
  const radial = (Math.hypot(y, z) - girth(g, a, x)) * 0.9
  const e0 = (x - g.L / 2) * g.n1.x + y * g.n1.y + z * g.n1.z
  const e1 = (x + g.L / 2) * g.n0.x + y * g.n0.y + z * g.n0.z
  let d = Math.max(radial, e0, e1)
  // branch stubs: short blunt knobs sticking out square, cut off flush
  for (const st of g.stubs) {
    const dy = Math.cos(st.a)
    const dz = Math.sin(st.a)
    const along = y * dy + z * dz
    const across = Math.hypot(x - st.s, y - along * dy, z - along * dz)
    const stub = Math.max(across - st.r, along - g.R * 1.18, g.R * 0.5 - along)
    const k = st.r * 0.8
    const h = Math.max(k - Math.abs(d - stub), 0) / k
    d = Math.min(d, stub) - h * h * k * 0.25
  }
  return d
}

/**
 * `count` logs of the kind, `radius` and `length` (m), in a small heap on the ground: a bottom row side by side, the
 * next rows in the grooves above.
 */
export function logs(kind: TreeKind, radius: number, length: number, count: number): TreeBuilt {
  const rand = rng(17 + count * 7 + Math.round(radius * 100))
  // rows: the fewest n with n(n+1)/2 ≥ count, the bottom rows full
  let n = 1
  while ((n * (n + 1)) / 2 < count) n++
  const R = radius
  const heap: Log[] = []
  let left = count
  for (let row = 0; left > 0; row++) {
    const inRow = Math.min(left, n - row)
    left -= inRow
    for (let i = 0; i < inRow; i++) {
      const r = R * (0.94 + rand() * 0.1)
      const L = length * (0.88 + rand() * 0.2)
      const z = (i - (inRow - 1) / 2) * R * 2.04
      const y = R + row * R * Math.sqrt(3) * 1.01
      const yaw = (rand() - 0.5) * 0.14
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, (rand() - 0.5) * 0.04))
      const off = (a: number) => new THREE.Vector3(Math.cos(a), Math.sin(a * 7.1) * Math.sin(a), Math.cos(a * 3.3) * Math.sin(a)).normalize()
      const nStubs = r > 0.12 ? Math.floor(rand() * 2.2) : 0
      heap.push({
        c: new THREE.Vector3((rand() - 0.5) * length * 0.12, y + (r - R), z),
        q,
        inv: q.clone().invert(),
        R: r,
        L,
        n1: off(0.05 + rand() * 0.12),
        n0: off(0.05 + rand() * 0.12).multiplyScalar(-1),
        seed: rand() * 10,
        // stubs up top or on the sides (not where the log lies on its neighbours)
        stubs: Array.from({ length: nStubs }, () => ({ a: -0.3 + rand() * 1.2 + (rand() < 0.5 ? 0 : Math.PI * 0.5), s: (rand() - 0.5) * L * 0.6, r: r * (0.16 + rand() * 0.08) })),
      })
    }
  }
  const p = new THREE.Vector3()
  const local = (g: Log, x: number, y: number, z: number) => p.set(x, y, z).sub(g.c).applyQuaternion(g.inv)
  const field = (x: number, y: number, z: number) => {
    let d = 1e9
    for (const g of heap) {
      local(g, x, y, z)
      d = Math.min(d, logDist(g, p.x, p.y, p.z))
    }
    return d
  }
  const pad = R * 0.6
  const min: V3 = [-length * 0.75, -0.02, -(n / 2) * R * 2.1 - pad]
  const max: V3 = [length * 0.75, R * 2 + (n - 1) * R * 1.8 + pad, (n / 2) * R * 2.1 + pad]
  const h = Math.max(0.012, Math.min(0.05, R / 7))
  const tile = Math.max(0.035, Math.min(0.13, R * 0.3))
  const bark = paperPiece(field, {
    min,
    max,
    h,
    budget: 520 * count,
    colors: barkColors(kind),
    regionOf: ([x, y, z]) => {
      let best = 1e9
      let bg = heap[0]!
      for (const g of heap) {
        local(g, x, y, z)
        const d = logDist(g, p.x, p.y, p.z)
        if (d < best) {
          best = d
          bg = g
        }
      }
      local(bg, x, y, z)
      // the sawn ends: dark cambium round the rim (the cap covers the rest)
      const e0 = (p.x - bg.L / 2) * bg.n1.x + p.y * bg.n1.y + p.z * bg.n1.z
      const e1 = (p.x + bg.L / 2) * bg.n0.x + p.y * bg.n0.y + p.z * bg.n0.z
      if (Math.max(e0, e1) > -h * 0.8) return 'cambium'
      return barkOf(kind, Math.atan2(p.z, p.y) + bg.seed, p.x + bg.seed, bg.R)
    },
    vox: Math.max(0.01, tile * 0.35),
    tile: [tile, tile * 0.75],
  })
  // the sawn ends' faces, just proud of the bark's
  const caps = { pos: [] as number[], nor: [] as number[], ring: [] as number[], idx: [] as number[] }
  heap.forEach((g, i) => {
    for (const [end, nl] of [
      [g.L / 2, g.n1],
      [-g.L / 2, g.n0],
    ] as const) {
      // the plane through (end, 0, 0) with normal nl, in its own frame: e1 toward local y, e2 = n × e1
      const nL = nl.clone()
      const e1 = new THREE.Vector3(0, 1, 0).addScaledVector(nL, -nL.y).normalize()
      const e2 = new THREE.Vector3().crossVectors(nL, e1)
      // where the plane crosses the axis
      const cx = end
      const centreL = new THREE.Vector3(cx, 0, 0).addScaledVector(nL, 0.004)
      const toW = (v: THREE.Vector3) => v.clone().applyQuaternion(g.q)
      const centre = toW(centreL).add(g.c)
      const edge = (th: number) => {
        // the girth where the plane meets the surface in that direction (the plane is nearly square to the axis)
        const dir = e1.clone().multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th))
        return girth(g, Math.atan2(dir.z, dir.y), cx) * 0.93
      }
      capInto(caps, centre, toW(e1), toW(e2), toW(nL), g.R, edge, g.seed + i * 3.1 + end)
    }
  })
  return built([
    { ...bark, part: 'trunk' },
    { ...capMesh(caps, kind), part: 'trunk' },
  ])
}

// ── stump ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The stump of a trunk of `radius` (m), `height` above the ground to its back cut: the root flare below, the chop on
 * top (the tree fell toward +x).
 */
export function stump(kind: TreeKind, radius: number, height = 0.5): TreeBuilt {
  const R = radius
  const H = height
  const rand = rng(29 + Math.round(R * 100))
  const seed = rand() * 10
  // the chop: the notch side (x > hinge) lower, the back cut higher; between them a jagged step of torn fibres
  const hingeX = (z: number) => R * (0.1 + 0.06 * Math.sin((z / R) * 9.1 + seed) + 0.04 * Math.sin((z / R) * 23 + seed * 2))
  const step = R * 0.2
  const topY = (x: number, z: number) => {
    // the back cut: a little uneven, rising where the last axe strokes came in at the back
    const back = H + R * 0.025 * Math.sin((1.7 * z) / R + seed) + R * 0.08 * Math.max(0, -x / R - 0.5)
    // the notch's floor, sloping a touch down toward the fall
    const front = H - step - R * 0.05 * ((x - hingeX(z)) / R) + R * 0.015 * Math.sin((5 * z) / R)
    const t = Math.min(1, Math.max(0, (x - hingeX(z)) / (R * 0.06) + 0.5))
    return back + (front - back) * t * t * (3 - 2 * t)
  }
  // the body's own top, under the cut's face: a little lower, its step a little toward the low side, so it never shows
  // through the face above it
  const bodyTop = (x: number, z: number) => Math.min(topY(x, z), topY(x + R * 0.1, z)) - 0.03
  // out of round, and flaring into roots at the foot
  const girth = (a: number, y: number) => {
    const flare = 1 + 0.22 * Math.exp(-Math.max(0, y) / (R * 0.45))
    const lumps = 1 + 0.04 * Math.sin(3 * a + seed) + 0.025 * Math.sin(8 * a - seed) + 0.12 * Math.exp(-Math.max(0, y) / (R * 0.3)) * Math.max(0, Math.cos(5 * a + seed)) ** 3
    return R * flare * lumps
  }
  const roots = Array.from({ length: 5 }, (_, i) => (i / 5) * TAU + seed + (rand() - 0.5) * 0.4)
  const field = (x: number, y: number, z: number) => {
    const a = Math.atan2(z, x)
    let d = Math.max((Math.hypot(x, z) - girth(a, y)) * 0.85, (y - bodyTop(x, z)) * 0.35)
    // roots: low ridges running out and down into the ground
    for (const ra of roots) {
      const ca = Math.cos(ra)
      const sa = Math.sin(ra)
      const along = x * ca + z * sa
      const across = -x * sa + z * ca
      const t = Math.min(1, Math.max(0, (along - R * 0.6) / (R * 0.9)))
      const cy = R * 0.25 * (1 - t) - R * 0.1 * t
      const rr = R * (0.3 - 0.2 * t)
      const dr = Math.hypot(across, (y - cy) * 1.3, along - (R * 0.6 + t * R * 0.9)) - rr
      const k = R * 0.25
      const hh = Math.max(k - Math.abs(d - dr), 0) / k
      d = Math.min(d, dr) - hh * hh * k * 0.25
    }
    return d
  }
  const h = Math.max(0.015, Math.min(0.045, R / 8))
  const tile = Math.max(0.035, Math.min(0.13, R * 0.3))
  const ext = R * 2
  const bark = paperPiece(field, {
    min: [-ext, -0.03, -ext],
    max: [ext, H + R * 0.25, ext],
    h,
    budget: 1400,
    colors: barkColors(kind),
    regionOf: ([x, y, z]) => {
      const top = bodyTop(x, z)
      // under the cut's face: dark, so any of it that shows at the rim reads as the bark's cut edge
      if (y > top - h * 1.2) return 'cambium'
      return barkOf(kind, Math.atan2(z, x) + seed, y, R)
    },
    vox: Math.max(0.01, tile * 0.35),
    tile: [tile, tile * 0.75],
  })
  // the cut's face: a disc of rings following the chop, its rim turned down over the bark's edge
  const caps = { pos: [] as number[], nor: [] as number[], ring: [] as number[], idx: [] as number[] }
  capInto(
    caps,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 1, 0),
    R,
    (th) => girth(th, H) * 0.97,
    seed,
    14,
    56,
    topY,
    0.045,
  )
  // torn fibres: pale splinters up the step from the notch's floor, where the hinge tore as the tree went over, leaning
  // the way it fell
  const cm = new THREE.Vector3()
  const rim = girth(0, H) * 0.9
  for (let i = 0; i < 18; i++) {
    const z = (-1 + (2 * (i + rand())) / 18) * rim * 0.92
    const x = hingeX(z) + R * 0.035
    if (Math.hypot(x, z) > rim) continue
    const w = R * (0.045 + rand() * 0.06)
    const y0 = topY(x + R * 0.04, z) - 0.004
    const tall = step * (0.6 + rand() * 0.5) + (rand() < 0.2 ? R * 0.06 : 0)
    const lean = R * (0.05 + rand() * 0.08)
    const v0 = caps.pos.length / 3
    const pts = [
      [x, y0, z - w / 2],
      [x, y0, z + w / 2],
      [x + lean, y0 + tall, z + (rand() - 0.5) * w * 0.8],
      [x - R * 0.02, y0 + tall * 0.5, z + (rand() - 0.5) * w * 0.3],
    ]
    cm.set(1, 0.4, 0).normalize()
    for (const q of pts) {
      caps.pos.push(q[0]!, q[1]!, q[2]!)
      caps.nor.push(cm.x, cm.y, cm.z)
      caps.ring.push(q[0]! / rim, q[2]! / rim, seed)
    }
    // a thin blade folded along its ridge
    caps.idx.push(v0, v0 + 2, v0 + 3, v0 + 3, v0 + 2, v0 + 1)
  }
  return built([
    { ...bark, part: 'trunk' },
    { ...capMesh(caps, kind), part: 'trunk' },
  ])
}
