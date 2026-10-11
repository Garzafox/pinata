// PROTOTYPE — plain 2D geometry for Parque Fundidora's data, shared by the scripts that build it (scripts/parque) and
// the page. Points are [x, z] in metres: x east, z south (north is −z, as in the scene). Rings are open (the last point
// isn't the first again). No imports, so the scripts can load it through Vite without the app's config.

export type XZ = [number, number]
export type Ring = XZ[]
export interface Rect {
  x0: number
  z0: number
  x1: number
  z1: number
}

/** metres per degree of latitude and of longitude at a latitude (WGS84) */
export function metresPerDegree(lat: number) {
  const p = (lat * Math.PI) / 180
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p),
  }
}

/** lat/lon → metres from `origin` (a flat projection: centimetres off over the park's 2 km) */
export function projector(origin: { lat: number; lon: number }) {
  const k = metresPerDegree(origin.lat)
  return (lat: number, lon: number): XZ => [(lon - origin.lon) * k.lon, -(lat - origin.lat) * k.lat]
}

/** metres from `origin` → lat/lon (the projector's inverse) */
export function unprojector(origin: { lat: number; lon: number }) {
  const k = metresPerDegree(origin.lat)
  return (x: number, z: number) => ({ lat: origin.lat - z / k.lat, lon: origin.lon + x / k.lon })
}

export function area(ring: Ring) {
  let s = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j]![0] * ring[i]![1] - ring[i]![0] * ring[j]![1]
  return Math.abs(s) / 2
}

export function centroid(ring: Ring): XZ {
  let a = 0
  let cx = 0
  let cz = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, z0] = ring[j]!
    const [x1, z1] = ring[i]!
    const f = x0 * z1 - x1 * z0
    a += f
    cx += (x0 + x1) * f
    cz += (z0 + z1) * f
  }
  if (Math.abs(a) < 1e-9) {
    const n = ring.length || 1
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n]
  }
  return [cx / (3 * a), cz / (3 * a)]
}

/** is p inside the ring (even–odd) */
export function inside(p: XZ, ring: Ring) {
  const [x, z] = p
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]!
    const [xj, zj] = ring[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

export function bbox(points: XZ[]): Rect {
  const r = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }
  for (const [x, z] of points) {
    r.x0 = Math.min(r.x0, x)
    r.z0 = Math.min(r.z0, z)
    r.x1 = Math.max(r.x1, x)
    r.z1 = Math.max(r.z1, z)
  }
  return r
}

/** distance from p to the segment a–b */
export function segDist(p: XZ, a: XZ, b: XZ) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}

/** Douglas–Peucker: the fewest points that keep the line within `tol` of where it was */
export function simplify(line: XZ[], tol: number): XZ[] {
  if (line.length < 3) return line.slice()
  let worst = 0
  let at = 0
  for (let i = 1; i < line.length - 1; i++) {
    const d = segDist(line[i]!, line[0]!, line[line.length - 1]!)
    if (d > worst) {
      worst = d
      at = i
    }
  }
  if (worst <= tol) return [line[0]!, line[line.length - 1]!]
  return [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)]
}

/** the part of a polygon where n·p ≥ c (Sutherland–Hodgman against one line) */
export function clipHalfPlane(ring: Ring, n: XZ, c: number): Ring {
  const out: Ring = []
  const d = (p: XZ) => p[0] * n[0] + p[1] * n[1] - c
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const da = d(a)
    const db = d(b)
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

export function clipRect(ring: Ring, r: Rect): Ring {
  let out = clipHalfPlane(ring, [1, 0], r.x0)
  out = clipHalfPlane(out, [-1, 0], -r.x1)
  out = clipHalfPlane(out, [0, 1], r.z0)
  return clipHalfPlane(out, [0, -1], -r.z1)
}

/** the runs of a line that `keep` (judged at each segment's middle; OSM lines are noded densely enough for that) */
export function clipLine(line: XZ[], keep: (p: XZ) => boolean): XZ[][] {
  const runs: XZ[][] = []
  let run: XZ[] | null = null
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!
    const b = line[i + 1]!
    if (keep([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) {
      if (!run) {
        run = [a]
        runs.push(run)
      }
      run.push(b)
    } else run = null
  }
  return runs
}

/** OSM multipolygon members (open ways) joined end to end into closed rings; what never closes is dropped */
export function joinRings(parts: XZ[][]): Ring[] {
  const eq = (a: XZ, b: XZ) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01
  const left = parts.map((p) => p.slice())
  const rings: Ring[] = []
  while (left.length) {
    let cur = left.shift()!
    let grown = true
    while (!eq(cur[0]!, cur[cur.length - 1]!) && grown) {
      grown = false
      for (let i = 0; i < left.length; i++) {
        const p = left[i]!
        const end = cur[cur.length - 1]!
        if (eq(end, p[0]!)) cur = cur.concat(p.slice(1))
        else if (eq(end, p[p.length - 1]!)) cur = cur.concat(p.slice(0, -1).reverse())
        else continue
        left.splice(i, 1)
        grown = true
        break
      }
    }
    if (cur.length > 3 && eq(cur[0]!, cur[cur.length - 1]!)) rings.push(cur.slice(0, -1))
  }
  return rings
}

/** a seeded random in [0, 1) (the jardín's generator) */
export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/**
 * Poisson-disc points (Bridson): no two closer than r, each one `accept`ed. Seeded from a lattice every 4r so separate
 * groves each get started; deterministic for a given `rand`.
 */
export function poisson(rect: Rect, r: number, accept: (p: XZ) => boolean, rand: () => number, tries = 20): XZ[] {
  const cell = r / Math.SQRT2
  const gw = Math.ceil((rect.x1 - rect.x0) / cell)
  const gh = Math.ceil((rect.z1 - rect.z0) / cell)
  const grid = new Int32Array(gw * gh).fill(-1)
  const pts: XZ[] = []
  const active: number[] = []
  const gi = (p: XZ) => [Math.floor((p[0] - rect.x0) / cell), Math.floor((p[1] - rect.z0) / cell)] as const
  const fits = (p: XZ) => {
    if (p[0] < rect.x0 || p[1] < rect.z0 || p[0] >= rect.x1 || p[1] >= rect.z1) return false
    const [i, j] = gi(p)
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const a = i + di
        const b = j + dj
        if (a < 0 || b < 0 || a >= gw || b >= gh) continue
        const k = grid[b * gw + a]!
        if (k >= 0 && Math.hypot(pts[k]![0] - p[0], pts[k]![1] - p[1]) < r) return false
      }
    return true
  }
  const add = (p: XZ) => {
    pts.push(p)
    active.push(pts.length - 1)
    const [i, j] = gi(p)
    grid[j * gw + i] = pts.length - 1
  }
  for (let z = rect.z0 + r / 2; z < rect.z1; z += r * 4)
    for (let x = rect.x0 + r / 2; x < rect.x1; x += r * 4) {
      const p: XZ = [x + (rand() - 0.5) * r, z + (rand() - 0.5) * r]
      if (fits(p) && accept(p)) add(p)
    }
  while (active.length) {
    const k = Math.floor(rand() * active.length)
    const c = pts[active[k]!]!
    let placed = false
    for (let t = 0; t < tries; t++) {
      const a = rand() * Math.PI * 2
      const d = r * (1 + rand())
      const p: XZ = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]
      if (fits(p) && accept(p)) {
        add(p)
        placed = true
        break
      }
    }
    if (!placed) active.splice(k, 1)
  }
  return pts
}

/** segments bucketed by a grid, for "is this point within a path's half-width" over thousands of segments */
export class SegmentIndex {
  private cells = new Map<string, { a: XZ; b: XZ; pad: number }[]>()
  private cell: number
  constructor(cell = 16) {
    this.cell = cell
  }
  add(a: XZ, b: XZ, pad: number) {
    const s = { a, b, pad }
    const i0 = Math.floor((Math.min(a[0], b[0]) - pad) / this.cell)
    const i1 = Math.floor((Math.max(a[0], b[0]) + pad) / this.cell)
    const j0 = Math.floor((Math.min(a[1], b[1]) - pad) / this.cell)
    const j1 = Math.floor((Math.max(a[1], b[1]) + pad) / this.cell)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = `${i},${j}`
        const list = this.cells.get(k)
        if (list) list.push(s)
        else this.cells.set(k, [s])
      }
  }
  addLine(line: XZ[], pad: number) {
    for (let i = 0; i < line.length - 1; i++) this.add(line[i]!, line[i + 1]!, pad)
  }
  /** is p within any segment's pad */
  near(p: XZ) {
    const list = this.cells.get(`${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`)
    return !!list && list.some((s) => segDist(p, s.a, s.b) < s.pad)
  }
}

/** polygons bucketed by their bounding boxes, for "is this point inside any building / pond" */
export class RingIndex {
  private cells = new Map<string, Ring[]>()
  private cell: number
  constructor(cell = 32) {
    this.cell = cell
  }
  add(ring: Ring) {
    const b = bbox(ring)
    for (let j = Math.floor(b.z0 / this.cell); j <= Math.floor(b.z1 / this.cell); j++)
      for (let i = Math.floor(b.x0 / this.cell); i <= Math.floor(b.x1 / this.cell); i++) {
        const k = `${i},${j}`
        const list = this.cells.get(k)
        if (list) list.push(ring)
        else this.cells.set(k, [ring])
      }
  }
  hit(p: XZ) {
    const list = this.cells.get(`${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`)
    return !!list && list.some((r) => inside(p, r))
  }
}
