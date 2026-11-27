// PROTOTYPE — shared by the piñata studies (fox, colibrí): a body is ONE implicit surface: round cones (tubes) and ellipsoids blended with a
// smooth-min, meshed once per pose with naive surface nets. Everything here is plain numbers for speed.
import * as THREE from 'three'

export type V3 = [number, number, number]

/** Where a point sits on a part: t runs 0 at the root → 1 at the tip; a is the angle around the part's axis (0 = its "front"). */
export interface PartInfo {
  t: number
  a: number
  /** distance from the part's axis */
  r: number
}

export interface Part {
  name: string
  /** blend radius with everything added before it */
  k: number
  /** bounding sphere, used to skip parts that can't affect a point */
  bc: V3
  br: number
  dist(x: number, y: number, z: number): number
  info(x: number, y: number, z: number, out: PartInfo): void
}

// Math.hypot guards against overflow and underflow and is several times slower in V8; these fields never come near those ranges
export const hypot3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)
export const hypot2 = (x: number, y: number) => Math.sqrt(x * x + y * y)

export const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** iq's round cone: a capsule from a (radius r1) to b (radius r2). */
class Seg {
  ax: number
  ay: number
  az: number
  bax: number
  bay: number
  baz: number
  l2: number
  len: number
  rr: number
  a2: number
  il2: number
  constructor(
    a: V3,
    b: V3,
    public r1: number,
    public r2: number,
  ) {
    ;[this.ax, this.ay, this.az] = a
    this.bax = b[0] - a[0]
    this.bay = b[1] - a[1]
    this.baz = b[2] - a[2]
    this.l2 = this.bax * this.bax + this.bay * this.bay + this.baz * this.baz
    this.len = Math.sqrt(this.l2)
    this.rr = r1 - r2
    this.a2 = this.l2 - this.rr * this.rr
    this.il2 = 1 / this.l2
  }
  dist(px: number, py: number, pz: number) {
    const pax = px - this.ax
    const pay = py - this.ay
    const paz = pz - this.az
    const y = pax * this.bax + pay * this.bay + paz * this.baz
    const z = y - this.l2
    const qx = pax * this.l2 - this.bax * y
    const qy = pay * this.l2 - this.bay * y
    const qz = paz * this.l2 - this.baz * y
    const x2 = qx * qx + qy * qy + qz * qz
    const y2 = y * y * this.l2
    const z2 = z * z * this.l2
    const k = Math.sign(this.rr) * this.rr * this.rr * x2
    if (Math.sign(z) * this.a2 * z2 > k) return Math.sqrt(x2 + z2) * this.il2 - this.r2
    if (Math.sign(y) * this.a2 * y2 < k) return Math.sqrt(x2 + y2) * this.il2 - this.r1
    return (Math.sqrt(x2 * this.a2 * this.il2) + y * this.rr) * this.il2 - this.r1
  }
  /** 0…1 projection of p onto the segment */
  proj(px: number, py: number, pz: number) {
    return Math.min(1, Math.max(0, this.projRaw(px, py, pz)))
  }
  /** projection of p onto the segment's line (0 at a, 1 at b), unclamped */
  projRaw(px: number, py: number, pz: number) {
    return ((px - this.ax) * this.bax + (py - this.ay) * this.bay + (pz - this.az) * this.baz) * this.il2
  }
}

function sphereAround(pts: V3[], radii: number[]): { bc: V3; br: number } {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p[i]!)
      hi[i] = Math.max(hi[i]!, p[i]!)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  let br = 0
  pts.forEach((p, i) => (br = Math.max(br, Math.hypot(p[0] - bc[0], p[1] - bc[1], p[2] - bc[2]) + radii[i]!)))
  return { bc, br }
}

/** A tube through pts with a radius at each point (a chain of round cones). `front` orients PartInfo.a. */
export function tube(name: string, pts: V3[], radii: number[], k: number, front: V3 = [1, 0, 0]): Part {
  const segs = pts.slice(1).map((b, i) => new Seg(pts[i]!, b, radii[i]!, radii[i + 1]!))
  const cum: number[] = []
  let total = 0
  for (const s of segs) {
    cum.push(total)
    total += s.len
  }
  const f = new THREE.Vector3(...front)
  const d = new THREE.Vector3()
  const fp = new THREE.Vector3()
  const sp = new THREE.Vector3()
  const r = new THREE.Vector3()
  return {
    name,
    k,
    ...sphereAround(pts, radii),
    dist(x, y, z) {
      let m = Infinity
      for (const s of segs) m = Math.min(m, s.dist(x, y, z))
      return m
    },
    info(x, y, z, out) {
      let m = Infinity
      let best = 0
      segs.forEach((s, i) => {
        const dd = s.dist(x, y, z)
        if (dd < m) {
          m = dd
          best = i
        }
      })
      const s = segs[best]!
      const u = s.proj(x, y, z)
      // t runs on past a segment's ends (unclamped, then clamped to the whole tube), so it doesn't stall in flat steps
      // where a steep taper puts surface points beyond their nearest segment's end
      out.t = Math.min(1, Math.max(0, (cum[best]! + s.projRaw(x, y, z) * s.len) / total))
      d.set(s.bax, s.bay, s.baz).normalize()
      fp.copy(f).addScaledVector(d, -f.dot(d)).normalize()
      sp.crossVectors(d, fp)
      r.set(x - s.ax - s.bax * u, y - s.ay - s.bay * u, z - s.az - s.baz * u)
      out.a = Math.atan2(r.dot(sp), r.dot(fp))
      out.r = r.length()
    },
  }
}

/** An ellipsoid with radii r along the given orthonormal axes. PartInfo.t runs along its first axis. */
export function ellipsoid(name: string, c: V3, r: V3, k: number, axes: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]): Part {
  const [ex, ey, ez] = axes
  const [rx, ry, rz] = r
  const [rx2, ry2, rz2] = [rx * rx, ry * ry, rz * rz]
  const minR = Math.min(...r)
  // dist runs per sample, so it takes the point into the ellipsoid's frame inline rather than allocate a V3. Its Math.hypot calls
  // stay: hypot3 differs from them by an ulp, which moves surface-net vertices (conejo gains three)
  return {
    name,
    k,
    bc: c,
    br: Math.max(...r),
    dist(x, y, z) {
      const dx = x - c[0]
      const dy = y - c[1]
      const dz = z - c[2]
      const lx = dx * ex[0] + dy * ex[1] + dz * ex[2]
      const ly = dx * ey[0] + dy * ey[1] + dz * ey[2]
      const lz = dx * ez[0] + dy * ez[1] + dz * ez[2]
      const k0 = Math.hypot(lx / rx, ly / ry, lz / rz)
      const k1 = Math.hypot(lx / rx2, ly / ry2, lz / rz2)
      return k1 < 1e-9 ? -minR : (k0 * (k0 - 1)) / k1
    },
    info(x, y, z, out) {
      const dx = x - c[0]
      const dy = y - c[1]
      const dz = z - c[2]
      const lx = dx * ex[0] + dy * ex[1] + dz * ex[2]
      const ly = dx * ey[0] + dy * ey[1] + dz * ey[2]
      const lz = dx * ez[0] + dy * ez[1] + dz * ez[2]
      out.t = (lx / rx + 1) / 2
      out.a = Math.atan2(lz, ly)
      out.r = Math.hypot(ly, lz)
    },
  }
}

/**
 * Flatten a part along `axis` (through c) to `factor` of its thickness — e.g. a round cone into a blade.
 * With `cup`, the blade also curls: points `lateral` away from the centre line bend toward +axis by
 * cup·lateral², so the +axis face is concave.
 */
export function squashed(part: Part, c: V3, axis: V3, factor: number, cup?: { lateral: V3; amount: number }): Part {
  const l = Math.hypot(...axis)
  const [ax, ay, az] = [axis[0] / l, axis[1] / l, axis[2] / l]
  const lat = cup ? cup.lateral : ([0, 0, 0] as V3)
  const k = cup ? cup.amount : 0
  const map = (x: number, y: number, z: number): V3 => {
    const dx = x - c[0]
    const dy = y - c[1]
    const dz = z - c[2]
    const w = dx * lat[0] + dy * lat[1] + dz * lat[2]
    const th = dx * ax + dy * ay + dz * az
    // move to the (uncupped) blade's frame, then un-flatten the thickness
    const d = (th - k * w * w) * (1 / factor) - th
    return [x + ax * d, y + ay * d, z + az * d]
  }
  return {
    ...part,
    // scaled back by factor: a lower bound on the true distance, exact at the surface
    dist: (x, y, z) => part.dist(...map(x, y, z)) * factor,
    info: (x, y, z, out) => part.info(...map(x, y, z), out),
  }
}

export type Field = (x: number, y: number, z: number) => number

/** The blended distance field of all parts, in order. */
export function fieldOf(parts: Part[]): Field {
  return (x, y, z) => {
    let d = 1e9
    for (const p of parts) {
      const lb = hypot3(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      if (lb > d + p.k) continue
      d = smin(d, p.dist(x, y, z), p.k)
    }
    return d
  }
}

export function gradient(f: Field, x: number, y: number, z: number, e = 0.004): V3 {
  const gx = f(x + e, y, z) - f(x - e, y, z)
  const gy = f(x, y + e, z) - f(x, y - e, z)
  const gz = f(x, y, z + e) - f(x, y, z - e)
  // Math.hypot, not hypot3: the ulp it saves on the normal flips paint regions (carnero 109 tile voxels, burro 18)
  const l = Math.hypot(gx, gy, gz) || 1
  return [gx / l, gy / l, gz / l]
}

/** Walk from `from` along `dir` until the surface is crossed; returns the surface point and its normal. */
export function hitSurface(f: Field, from: V3, dir: V3, maxT = 2): { p: V3; n: V3 } {
  const l = Math.hypot(...dir)
  const d: V3 = [dir[0] / l, dir[1] / l, dir[2] / l]
  const at = (t: number): V3 => [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t]
  const inside0 = f(...from) < 0
  let lo = 0
  let hi = maxT
  for (let t = 0; t < maxT; t += 0.004)
    if (f(...at(t)) < 0 !== inside0) {
      hi = t
      lo = Math.max(0, t - 0.004)
      break
    }
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2
    if (f(...at(m)) < 0 === inside0) lo = m
    else hi = m
  }
  const p = at((lo + hi) / 2)
  return { p, n: gradient(f, ...p) }
}

// cube corners: bit 0 = +x, bit 1 = +y, bit 2 = +z
const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
]

/** Naive surface nets over [min, max] with cell size h. Vertices are snapped onto the surface; normals from the field gradient. */
export function surfaceNets(f: Field, min: V3, max: V3, h: number): THREE.BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1
  const ny = Math.ceil((max[1] - min[1]) / h) + 1
  const nz = Math.ceil((max[2] - min[2]) / h) + 1
  // the field only matters exactly near the surface: sample every other point first, and where the nearest of those
  // (≤ h·√3 away) puts the surface well clear, reuse its value — away from the surface only the sign is used
  const mx = Math.ceil(nx / 2)
  const my = Math.ceil(ny / 2)
  const mz = Math.ceil(nz / 2)
  const coarse = new Float32Array(mx * my * mz)
  for (let k = 0; k < mz; k++)
    for (let j = 0; j < my; j++)
      for (let i = 0; i < mx; i++) coarse[i + mx * (j + my * k)] = f(min[0] + 2 * i * h, min[1] + 2 * j * h, min[2] + 2 * k * h)
  const clear = 3.5 * h
  const vals = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = coarse[Math.min(mx - 1, Math.round(i / 2)) + mx * (Math.min(my - 1, Math.round(j / 2)) + my * Math.min(mz - 1, Math.round(k / 2)))]!
        vals[i + nx * (j + ny * k)] = Math.abs(c) > clear ? c : f(min[0] + i * h, min[1] + j * h, min[2] + k * h)
      }

  const cx = nx - 1
  const cy = ny - 1
  const cube = new Int32Array(cx * cy * (nz - 1)).fill(-1)
  const pos: number[] = []
  const v = new Float64Array(8)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          v[c] = vals[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + ((c >> 2) & 1)))]!
          if (v[c]! < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        for (const [a, b] of EDGES) {
          const va = v[a]!
          const vb = v[b]!
          if (va < 0 === vb < 0) continue
          const t = va / (va - vb)
          sx += (a & 1) + t * ((b & 1) - (a & 1))
          sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
          sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1))
          n++
        }
        cube[i + cx * (j + cy * k)] = pos.length / 3
        pos.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h)
      }

  const idx: number[] = []
  const P = (q: number): V3 => [pos[q * 3]!, pos[q * 3 + 1]!, pos[q * 3 + 2]!]
  const C = (i: number, j: number, k: number) => cube[i + cx * (j + cy * k)]!
  const quad = (axis: number, inside: boolean, q0: number, q1: number, q2: number, q3: number) => {
    const a = P(q0)
    const b = P(q1)
    const c = P(q2)
    const d = P(q3)
    // quad normal = (c - a) × (d - b)
    const u: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const w: V3 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]
    const nrm: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    // the field rises along +axis when the start point is inside, so the outward normal points along +axis
    if (nrm[axis]! * (inside ? 1 : -1) < 0) idx.push(q0, q3, q2, q0, q2, q1)
    else idx.push(q0, q1, q2, q0, q2, q3)
  }
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const p0 = vals[i + nx * (j + ny * k)]!
        const inside = p0 < 0
        if (i < nx - 1 && j >= 1 && k >= 1 && j < ny - 1 && k < nz - 1 && vals[i + 1 + nx * (j + ny * k)]! < 0 !== inside)
          quad(0, inside, C(i, j, k), C(i, j - 1, k), C(i, j - 1, k - 1), C(i, j, k - 1))
        if (j < ny - 1 && i >= 1 && k >= 1 && i < nx - 1 && k < nz - 1 && vals[i + nx * (j + 1 + ny * k)]! < 0 !== inside)
          quad(1, inside, C(i, j, k), C(i, j, k - 1), C(i - 1, j, k - 1), C(i - 1, j, k))
        if (k < nz - 1 && i >= 1 && j >= 1 && i < nx - 1 && j < ny - 1 && vals[i + nx * (j + ny * (k + 1))]! < 0 !== inside)
          quad(2, inside, C(i, j, k), C(i - 1, j, k), C(i - 1, j - 1, k), C(i, j - 1, k))
      }

  // snap vertices onto the surface (one Newton step, clamped to a cell) and take normals from the gradient
  const positions = new Float32Array(pos.length)
  const normals = new Float32Array(pos.length)
  for (let q = 0; q < pos.length / 3; q++) {
    let [x, y, z] = P(q)
    const d = f(x, y, z)
    const g = gradient(f, x, y, z, h * 0.5)
    const step = Math.max(-h, Math.min(h, d))
    x -= g[0] * step
    y -= g[1] * step
    z -= g[2] * step
    positions.set([x, y, z], q * 3)
    normals.set(gradient(f, x, y, z, h * 0.5), q * 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}
