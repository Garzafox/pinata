import type * as THREE from 'three'
import { inBox } from './park'
import type { InteriorBox } from './types'

export const TIE_GAP = 0.005
const MIN_PATCH = 0.02
const SAMPLES = 12
const GROUND = 0.005

type P3 = [number, number, number]
type P2 = [number, number]

interface Face {
  mesh: number
  pts: P3[]
  n: P3
  d: number
  offset: string
  paint: string
  order: number
}

export interface Tie {
  exterior: number
  interior: number
  area: number
  at: P3
  normal: P3
}

type Mesh = { geometry: THREE.BufferGeometry; material: THREE.Material; spin?: unknown; ceiling?: number }

function faces(meshes: readonly Mesh[]): Face[] {
  const out: Face[] = []
  meshes.forEach((m, mesh) => {
    if (m.spin) return
    const p = m.geometry.attributes.position!
    const index = m.geometry.index
    const count = index ? index.count : p.count
    const mat = m.material
    const offset = mat.polygonOffset ? `${mat.polygonOffsetFactor}/${mat.polygonOffsetUnits}` : '0'
    for (let t = 0; t < count; t += 3) {
      const pts = [0, 1, 2].map((k): P3 => {
        const i = index ? index.getX(t + k) : t + k
        return [p.getX(i), p.getY(i), p.getZ(i)]
      })
      const [a, b, c] = pts as [P3, P3, P3]
      const u: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const l = Math.hypot(...n)
      if (l < 1e-4) continue
      n[0] /= l
      n[1] /= l
      n[2] /= l
      const colour = m.geometry.attributes.color
      const first = index ? index.getX(t) : t
      const paint = colour ? [colour.getX(first), colour.getY(first), colour.getZ(first)].map((q) => q.toFixed(2)).join('/') : ''
      out.push({ mesh, pts, n, d: n[0] * a[0] + n[1] * a[1] + n[2] * a[2], offset, paint, order: out.length })
    }
  })
  return out
}

function clip(subject: P2[], window: P2[]): P2[] {
  let out = subject
  for (let i = 0; i < window.length && out.length; i++) {
    const a = window[i]!
    const b = window[(i + 1) % window.length]!
    const side = (p: P2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    const input = out
    out = []
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!
      const q = input[(j + 1) % input.length]!
      const sp = side(p)
      const sq = side(q)
      if (sp >= 0) out.push(p)
      if (sp >= 0 !== sq >= 0) out.push([p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)])
    }
  }
  return out
}

const area = (q: P2[]) => q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length]![1] - q[(i + 1) % q.length]![0] * p[1], 0) / 2

function frame(n: P3): [P3, P3] {
  const up: P3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u: P3 = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]
  const l = Math.hypot(...u)
  u[0] /= l
  u[1] /= l
  u[2] /= l
  return [u, [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]]
}

const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Same-facing coplanar faces: depth round-off cannot order them, so they flicker. */
function ties(mine: readonly Face[], theirs: readonly Face[], doors: readonly InteriorBox[], self: boolean): Tie[] {
  const key = (n: P3) => n.map((x) => Math.round(x * 50)).join(',')
  const planes = new Map<string, Face[]>()
  for (const f of theirs) {
    const k = key(f.n)
    const list = planes.get(k)
    if (list) list.push(f)
    else planes.set(k, [f])
  }
  for (const list of planes.values()) list.sort((a, b) => a.d - b.d)
  const found = new Map<string, Tie>()
  for (const e of mine) {
    const list = planes.get(key(e.n))
    if (!list) continue
    let lo = 0
    let hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (list[mid]!.d < e.d - 0.1) lo = mid + 1
      else hi = mid
    }
    const [u, v] = frame(e.n)
    const flat = (p: P3): P2 => [dot(p, u), dot(p, v)]
    let ep: P2[] | null = null
    for (let k = lo; k < list.length && list[k]!.d <= e.d + 0.1; k++) {
      const i = list[k]!
      if (i.offset !== e.offset || dot(e.n, i.n) < 0.9999) continue
      if (self && (i.order <= e.order || i.paint === e.paint)) continue
      ep ??= e.pts.map(flat)
      let ip = i.pts.map(flat)
      if (area(ip) < 0) ip = ip.reverse()
      const over = clip(ep, ip)
      if (over.length < 3) continue
      const whole = Math.abs(area(over))
      if (whole < 1e-3) continue
      let seen = 0
      let gap = 0
      const at: P3 = [0, 0, 0]
      let total = 0
      for (let t = 1; t + 1 < over.length; t++) {
        const tri = [over[0]!, over[t]!, over[t + 1]!]
        for (let a = 0; a < SAMPLES; a++)
          for (let b = 0; a + b < SAMPLES; b++) {
            const wa = (a + 1 / 3) / SAMPLES
            const wb = (b + 1 / 3) / SAMPLES
            const w = [wa, wb, 1 - wa - wb]
            const x = tri.reduce((s, q, j) => s + q[0] * w[j]!, 0)
            const y = tri.reduce((s, q, j) => s + q[1] * w[j]!, 0)
            const p: P3 = [u[0] * x + v[0] * y + e.n[0] * e.d, u[1] * x + v[1] * y + e.n[1] * e.d, u[2] * x + v[2] * y + e.n[2] * e.d]
            const share = Math.abs(area(tri)) / ((SAMPLES * (SAMPLES + 1)) / 2)
            total += share
            const apart = i.d - dot(i.n, p)
            if (Math.abs(apart) > TIE_GAP) continue
            if (p[1] < GROUND || doors.some((door) => inBox(door, p[0], p[1], p[2]))) continue
            seen += share
            gap = Math.max(gap, Math.abs(apart))
            at[0] += p[0] * share
            at[1] += p[1] * share
            at[2] += p[2] * share
          }
      }
      if (!seen) continue
      const spot: P3 = [at[0] / seen, at[1] / seen, at[2] / seen]
      const id = `${e.mesh}|${i.mesh}|${key(e.n)}|${Math.round(e.d * 50)}`
      const tie = found.get(id)
      if (tie) {
        tie.at = tie.at.map((c, j) => (c * tie.area + spot[j]! * seen) / (tie.area + seen)) as P3
        tie.area += seen
      } else found.set(id, { exterior: e.mesh, interior: i.mesh, area: seen, at: spot, normal: e.n })
    }
  }
  return [...found.values()].filter((t) => t.area >= MIN_PATCH).sort((a, b) => b.area - a.area)
}

export const tiesBetween = (exterior: readonly Mesh[], interior: readonly Mesh[], doors: readonly InteriorBox[]) => ties(faces(exterior), faces(interior), doors, false)

export function tiesWithin(meshes: readonly Mesh[]) {
  const all = faces(meshes)
  return ties(all, all, [], true)
}
