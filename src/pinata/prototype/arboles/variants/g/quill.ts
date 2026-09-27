// PROTOTYPE — variant G's quilled paper: strips of paper standing on edge, rolled into coils and scrolls and pinched
// into teardrops and eyes, as in paper quilling. A shape is a flat curve (the strip's path, seen from above); each
// becomes a wall (the strip's face, one quad per step) and a cap (the strip's cut edge, a thin band along the top, a
// little lighter), so up close the spirals read as paper edges. Every piece of one tree goes into one merged geometry.
import * as THREE from 'three'
import type { V3 } from '../../../paper/sdf'

/** a flat path: x0, y0, x1, y1, … (model units) */
export type Curve = number[]

const TAU = Math.PI * 2

/**
 * A coil: an Archimedean spiral out from r0 to r1 over `turns`, ending at angle 0, then (with `ring`) one closed turn
 * at r1 — the glued outer loop that a teardrop or an eye is pinched from. Stepped by arc length `seg`, each step turning
 * between minStep and maxStep radians (small inner turns are a few facets, big outer ones smooth).
 */
export function coil(r0: number, r1: number, turns: number, seg: number, ring = false, maxStep = 0.8, minStep = 0.18): Curve {
  const out: Curve = []
  const th0 = -turns * TAU
  const r = (th: number) => r1 + ((r1 - r0) * th) / (turns * TAU)
  for (let th = th0; ; ) {
    const rr = r(th)
    out.push(rr * Math.cos(th), rr * Math.sin(th))
    if (th >= 0) break
    th = Math.min(0, th + Math.min(maxStep, Math.max(minStep, seg / Math.max(rr, 1e-3))))
  }
  if (ring) {
    // an even count, so an eye's two points (0 and π) are both on it
    const n = Math.max(8, 2 * Math.ceil((TAU * r1) / seg / 2))
    for (let i = 1; i <= n; i++) out.push(r1 * Math.cos((i / n) * TAU), r1 * Math.sin((i / n) * TAU))
  }
  return out
}

/**
 * Pinch a ringed coil (outer radius R) into a teardrop (point at +x) or an eye (points at ±x): the outer loop is pinched
 * fully, the turns inside less and less, and the inner turns slide toward the round end, as they do when you squeeze a
 * loose coil between your fingers.
 */
export function pinch(c: Curve, R: number, kind: 'tear' | 'eye', stretch = 1.25): Curve {
  const out: Curve = []
  for (let i = 0; i < c.length; i += 2) {
    const x = c[i]!
    const y = c[i + 1]!
    const rho = Math.min(1, Math.hypot(x, y) / R)
    const phi = Math.atan2(y, x)
    const w = rho * rho
    const f = kind === 'tear' ? Math.pow(Math.abs(Math.sin(phi / 2)), 1.1) : Math.pow(Math.abs(Math.sin(phi)), 0.9)
    let nx = x * stretch
    const ny = y * (1 - w + w * f)
    if (kind === 'tear') nx -= 0.35 * R * (1 - rho)
    out.push(nx, ny)
  }
  return out
}

/**
 * An S-scroll hanging from its top: an Euler spiral (curvature growing along the strip) whose ends curl opposite ways,
 * `topTurns` at the top and `endTurns` at the bottom, the middle running straight down. Translated so its highest point
 * is the origin.
 */
export function sScroll(L: number, topTurns: number, endTurns: number, seg: number, maxStep = 0.7, lean = 0): Curve {
  const half = L / 2
  const walk = (turns: number, dir: 1 | -1) => {
    const a = (2 * turns * TAU) / (half * half)
    const pts: [number, number][] = [[0, 0]]
    let x = 0
    let y = 0
    let s = 0
    // heading down, tipped a little by `lean`
    let th = -Math.PI / 2 + lean
    while (s < half) {
      const k = Math.max(a * s, 1e-3)
      const ds = Math.min(seg, maxStep / k, half - s)
      const mid = th + (dir * a * (s + ds / 2) * ds) / 2
      x += Math.cos(mid) * ds * dir
      y += Math.sin(mid) * ds * dir
      th += dir * a * (s + ds / 2) * ds
      s += ds
      pts.push([x, y])
    }
    return pts
  }
  // forward (down) curls one way; backward (up) runs the other way along the same heading and curls the other way
  const down = walk(endTurns, 1)
  const up = walk(topTurns, -1)
  const all = [...up.reverse(), ...down.slice(1)]
  let top = all[0]!
  for (const p of all) if (p[1] > top[1]) top = p
  const out: Curve = []
  for (const [x, y] of all) out.push(x - top[0], y - top[1])
  return out
}

/** a gently bowed straight strip along +x, 0 → L (a stem) */
export function stem(L: number, bow: number, n: number): Curve {
  const out: Curve = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push(t * L, Math.sin(t * Math.PI) * bow)
  }
  return out
}

export interface QuillLook {
  /** the strip's width: how far it stands off the backing */
  h: number
  /** the cut edge's width (the paper's thickness, exaggerated); 0 = no cap */
  cap: number
  /** caps on the top edge only (1) or on both edges (2, for pieces seen from both sides, like hanging scrolls) */
  caps?: 1 | 2
  /** where the strip starts along the axis (0 = on the backing; −h/2 centres it) */
  z0?: number
  /** the wall leans along the curve's left normal by lean·h (so it shows a sliver of face from straight above) */
  lean?: number
  /** 1/radius: + bends the piece down round a convex surface, − cups it up (a flower) */
  bend?: number
  color: THREE.Color
  /** colour at the wall's foot (in the shadow of its neighbours) */
  foot?: number
  /** the backing's distance field: each point of the strip's foot is pressed onto it along the axis (glued down) */
  hug?: (x: number, y: number, z: number) => number
}

/** Quilled pieces, merged: add() each, then geometry(). */
export class Quills {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private idx: number[] = []
  triangles = 0

  /** a curve drawn in the plane (u, v) at o, standing along n = u × v */
  add(c: Curve, o: V3, u: V3, v: V3, look: QuillLook) {
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const count = c.length / 2
    if (count < 2) return
    const { h, cap, caps = 1, z0 = 0, lean = 0, bend = 0, color, foot = 0.6, hug } = look
    const base = this.pos.length / 3
    const perPoint = cap > 0 ? 2 + 2 * caps : 2
    const W: V3[] = []
    const Tn: V3[] = []
    const M: V3[] = []
    for (let i = 0; i < count; i++) {
      const x = c[i * 2]!
      const y = c[i * 2 + 1]!
      const a = Math.max(0, i - 1)
      const b = Math.min(count - 1, i + 1)
      let tx = c[b * 2]! - c[a * 2]!
      let ty = c[b * 2 + 1]! - c[a * 2 + 1]!
      const tl = Math.hypot(tx, ty) || 1
      tx /= tl
      ty /= tl
      let z = -(bend * (x * x + y * y)) / 2
      const px = o[0] + u[0] * x + v[0] * y
      const py = o[1] + u[1] * x + v[1] * y
      const pz = o[2] + u[2] * x + v[2] * y
      if (hug)
        for (let it = 0; it < 3; it++) z -= Math.max(-0.35, Math.min(0.35, hug(px + n[0] * z, py + n[1] * z, pz + n[2] * z)))
      z += z0
      W.push([px + n[0] * z, py + n[1] * z, pz + n[2] * z])
      Tn.push([u[0] * tx + v[0] * ty, u[1] * tx + v[1] * ty, u[2] * tx + v[2] * ty])
      M.push([-u[0] * ty + v[0] * tx, -u[1] * ty + v[1] * tx, -u[2] * ty + v[2] * tx])
    }
    const r = color.r
    const g = color.g
    const bl = color.b
    const lift = 1.18
    for (let i = 0; i < count; i++) {
      const p = W[i]!
      const t = Tn[i]!
      const m = M[i]!
      const up: V3 = [n[0] * h + m[0] * lean * h, n[1] * h + m[1] * lean * h, n[2] * h + m[2] * lean * h]
      const top: V3 = [p[0] + up[0], p[1] + up[1], p[2] + up[2]]
      // wall normal = tangent × up (matches the winding below)
      let wx = t[1] * up[2] - t[2] * up[1]
      let wy = t[2] * up[0] - t[0] * up[2]
      let wz = t[0] * up[1] - t[1] * up[0]
      const wl = Math.hypot(wx, wy, wz) || 1
      wx /= wl
      wy /= wl
      wz /= wl
      this.pos.push(...p, ...top)
      this.nor.push(wx, wy, wz, wx, wy, wz)
      this.col.push(r * foot, g * foot, bl * foot, r, g, bl)
      if (cap > 0) {
        const hc = cap / 2
        // the top edge: normal n (tangent × left normal)
        this.pos.push(top[0] - m[0] * hc, top[1] - m[1] * hc, top[2] - m[2] * hc, top[0] + m[0] * hc, top[1] + m[1] * hc, top[2] + m[2] * hc)
        this.nor.push(...n, ...n)
        const cr = Math.min(1, r * lift + 0.03)
        const cg = Math.min(1, g * lift + 0.03)
        const cb = Math.min(1, bl * lift + 0.03)
        this.col.push(cr, cg, cb, cr, cg, cb)
        if (caps === 2) {
          this.pos.push(p[0] - m[0] * hc, p[1] - m[1] * hc, p[2] - m[2] * hc, p[0] + m[0] * hc, p[1] + m[1] * hc, p[2] + m[2] * hc)
          this.nor.push(-n[0], -n[1], -n[2], -n[0], -n[1], -n[2])
          this.col.push(cr, cg, cb, cr, cg, cb)
        }
      }
    }
    for (let i = 0; i < count - 1; i++) {
      const a = base + i * perPoint
      const b = a + perPoint
      // wall: foot a, top a+1
      this.idx.push(a, b, b + 1, a, b + 1, a + 1)
      if (cap > 0) {
        this.idx.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3)
        if (caps === 2) this.idx.push(a + 4, b + 5, b + 4, a + 4, a + 5, b + 5)
      }
      this.triangles += cap > 0 ? 2 + 2 * caps : 2
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.pos.length / 3 < 65536 ? new THREE.Uint16BufferAttribute(this.idx, 1) : new THREE.Uint32BufferAttribute(this.idx, 1))
    g.computeBoundingSphere()
    return g
  }
}

/** Quilling paper: matte, both faces, the vertex colours. */
export function quillMaterial() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })
}

// ── placing pieces ──────────────────────────────────────────────────────────────────────────────────────────────────

/** an orthonormal (u, v) spanning the plane across n, turned by `spin` */
export function frameAcross(n: V3, spin: number): [V3, V3] {
  const a: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  // u0 = normalize(a × n), v0 = n × u0
  let ux = a[1] * n[2] - a[2] * n[1]
  let uy = a[2] * n[0] - a[0] * n[2]
  let uz = a[0] * n[1] - a[1] * n[0]
  const l = Math.hypot(ux, uy, uz)
  ux /= l
  uy /= l
  uz /= l
  const vx = n[1] * uz - n[2] * uy
  const vy = n[2] * ux - n[0] * uz
  const vz = n[0] * uy - n[1] * ux
  const c = Math.cos(spin)
  const s = Math.sin(spin)
  // u × v = n (u0 × v0 = u0 × (n × u0) = n)
  return [
    [ux * c + vx * s, uy * c + vy * s, uz * c + vz * s],
    [-ux * s + vx * c, -uy * s + vy * c, -uz * s + vz * c],
  ]
}

/** Dart throwing: keeps a point if it's at least (r + r')·gap from every kept one. */
export class Spacing {
  private cells = new Map<string, { p: V3; r: number }[]>()
  constructor(private cell: number) {}
  private key(i: number, j: number, k: number) {
    return `${i},${j},${k}`
  }
  fits(p: V3, r: number, gap = 1) {
    const i0 = Math.floor(p[0] / this.cell)
    const j0 = Math.floor(p[1] / this.cell)
    const k0 = Math.floor(p[2] / this.cell)
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        for (let k = k0 - 1; k <= k0 + 1; k++)
          for (const q of this.cells.get(this.key(i, j, k)) ?? []) {
            if (Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) < (r + q.r) * gap) return false
          }
    return true
  }
  put(p: V3, r: number) {
    const key = this.key(Math.floor(p[0] / this.cell), Math.floor(p[1] / this.cell), Math.floor(p[2] / this.cell))
    const list = this.cells.get(key)
    if (list) list.push({ p, r })
    else this.cells.set(key, [{ p, r }])
  }
}
