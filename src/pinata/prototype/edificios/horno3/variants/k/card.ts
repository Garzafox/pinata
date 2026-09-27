// PROTOTYPE — Horno 3, variant K (cartón pintado): the card. A Card gathers painted pieces into one geometry with the
// attributes the paint reads (./paint.ts): position, normal, kcol (the ground colour) and pa (pattern, a random, u, v in
// metres). Pieces come in three ways, all generic and reusable for any landmark:
//   - soup(): any triangle soup (e.g. a massing.ts KINDS piece), painted flat per triangle: u runs across the face and
//     v up it (or across a top face), or round an axis for a round piece (roundMap)
//   - lathe(): a body of revolution from a [radius, y] profile, each profile segment its own folded band of card, with
//     raised rings pasted round it (the vessels' bands)
//   - tube(): a round pipe along a polyline, mitred at the bends, painted along its length
// Every vertex also carries the landmark effects' tags (aPart: the part it was cut for, aRole: the card's role), so
// the intros move it with its part and the night lights it.
// wobble() then presses the whole thing gently by hand: one smooth, low-frequency field moves every vertex, so parts
// that touch stay touching, and nothing near the ground lifts off it.
import * as THREE from 'three'
import { FX_PART, FX_ROLE } from '../../../fx/tag'
import type { V3 } from '../../blueprint'
import { noise3 } from '../c/noise'

export interface Paint {
  /** sRGB hex */
  color: string
  pat: number
  /** a random per piece (varies the pattern and the brush) */
  rnd?: number
}

/** the painting coordinates of a triangle's corners, given its normal */
export type Mapper = (tri: THREE.Vector3[], n: THREE.Vector3) => [number, number][]

const Y = new THREE.Vector3(0, 1, 0)
const X = new THREE.Vector3(1, 0, 0)

/** flat faces: u across the face (horizontal), v up it; a top face gets its plan (x, −z) */
export const faceMap: Mapper = (tri, n) => {
  const t = Math.abs(n.y) > 0.98 ? X.clone() : new THREE.Vector3().crossVectors(Y, n).normalize()
  const b = new THREE.Vector3().crossVectors(n, t)
  return tri.map((p) => [p.dot(t), p.dot(b)] as [number, number])
}

/** round an axis a → b (radius R for the arc length): u = the arc round it (unwrapped per triangle), v = along it */
export function roundMap(a: V3, b: V3, R: number): Mapper {
  const A = new THREE.Vector3(...a)
  const d = new THREE.Vector3(...b).sub(A).normalize()
  const e1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.95 ? Y : X).normalize()
  const e2 = new THREE.Vector3().crossVectors(d, e1)
  const r = new THREE.Vector3()
  const C = 2 * Math.PI * R
  return (tri) => {
    const out = tri.map((p) => {
      r.subVectors(p, A)
      return [Math.atan2(r.dot(e2), r.dot(e1)) * R, r.dot(d)] as [number, number]
    })
    for (let i = 1; i < 3; i++) {
      while (out[i]![0] - out[0]![0] > C / 2) out[i]![0] -= C
      while (out[0]![0] - out[i]![0] > C / 2) out[i]![0] += C
    }
    return out
  }
}

const col = new THREE.Color()

export class Card {
  pos: number[] = []
  nrm: number[] = []
  kcol: number[] = []
  pa: number[] = []
  /** the landmark effects' tags (../../../fx/tag.ts): every vertex takes the part being cut now and the card's role */
  parts: number[] = []
  roles: number[] = []
  /** the part index the next pieces belong to (set by whoever hands out the card) */
  part = -1

  /** role: the card's material role index in ROLES (aRole) */
  constructor(readonly role = 0) {}

  get triangles() {
    return this.pos.length / 9
  }

  private vert(p: THREE.Vector3, n: THREE.Vector3, paint: Paint, u: number, v: number) {
    col.set(paint.color)
    this.pos.push(p.x, p.y, p.z)
    this.nrm.push(n.x, n.y, n.z)
    this.kcol.push(col.r, col.g, col.b)
    this.pa.push(paint.pat, paint.rnd ?? 0.5, u, v)
    this.parts.push(this.part)
    this.roles.push(this.role)
  }

  /** one triangle; normals per corner (smooth) or one flat one from its winding */
  tri(p: THREE.Vector3[], paint: Paint, map: Mapper = faceMap, ns?: THREE.Vector3[]) {
    const fn = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!))
    if (fn.lengthSq() < 1e-12) return
    fn.normalize()
    const uv = map(p, fn)
    for (let i = 0; i < 3; i++) this.vert(p[i]!, ns?.[i] ?? fn, paint, uv[i]![0], uv[i]![1])
  }

  /** any geometry as flat-painted triangles; paint may depend on the triangle's normal and centre */
  soup(g: THREE.BufferGeometry, paint: Paint | ((n: THREE.Vector3, c: THREE.Vector3) => Paint), map: Mapper = faceMap) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const n = idx ? idx.count : pos.count
    const at = (k: number) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(k) : k)
    for (let k = 0; k < n; k += 3) {
      const tri = [at(k), at(k + 1), at(k + 2)]
      if (typeof paint === 'function') {
        const fn = new THREE.Vector3().subVectors(tri[1]!, tri[0]!).cross(new THREE.Vector3().subVectors(tri[2]!, tri[0]!))
        if (fn.lengthSq() < 1e-12) continue
        const c = tri[0]!.clone().add(tri[1]!).add(tri[2]!).divideScalar(3)
        this.tri(tri, paint(fn.normalize(), c), map)
      } else this.tri(tri, paint, map)
    }
    g.dispose()
  }

  /** a quad a b c d (counter-clockwise seen from its front) */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, map: Mapper = faceMap, ns?: THREE.Vector3[]) {
    this.tri([a, b, c], paint, map, ns && [ns[0]!, ns[1]!, ns[2]!])
    this.tri([a, c, d], paint, map, ns && [ns[0]!, ns[2]!, ns[3]!])
  }

  /**
   * A body of revolution standing at `at`: profile [radius, y] bottom to top; each segment a band of card folded at
   * the profile's corners (smooth round it when sides > 10, flat facets otherwise); raised rings (`bands`, heights
   * from `at`) in their own paint; a gentle hand-made wobble of the radius.
   */
  lathe(at: V3, profile: [number, number][], sides: number, paint: Paint, o: { yaw?: number; bands?: number[]; band?: Paint; wobble?: number } = {}) {
    const yaw = o.yaw ?? 0
    const wob = o.wobble ?? 0.012
    const seed = Math.floor((paint.rnd ?? 0.5) * 997)
    const rMax = Math.max(...profile.map(([r]) => r))
    const map = roundMap(at, [at[0], at[1] + 1, at[2]], rMax)
    const smooth = sides > 10
    const ring = (r: number, y: number, k: number) => {
      const a = yaw + (k / sides) * Math.PI * 2
      const w = 1 + wob * (noise3(Math.cos(a) * 1.7, y * 0.18, Math.sin(a) * 1.7, seed) - 0.5) * 2
      return new THREE.Vector3(at[0] + Math.cos(a) * r * w, at[1] + y, at[2] - Math.sin(a) * r * w)
    }
    const band = (r0: number, y0: number, r1: number, y1: number, p: Paint) => {
      if (Math.abs(r0) < 1e-4 && Math.abs(r1) < 1e-4) return
      const dr = r1 - r0
      const dy = y1 - y0
      const L = Math.hypot(dr, dy) || 1
      for (let k = 0; k < sides; k++) {
        const a = ring(r0, y0, k)
        const b = ring(r0, y0, k + 1)
        const c = ring(r1, y1, k + 1)
        const d = ring(r1, y1, k)
        const nrm = (kk: number) => {
          const ang = yaw + (kk / sides) * Math.PI * 2
          return new THREE.Vector3(Math.cos(ang) * (dy / L), -dr / L, -Math.sin(ang) * (dy / L))
        }
        const ns = smooth ? [nrm(k), nrm(k + 1), nrm(k + 1), nrm(k)] : undefined
        this.quad(a, b, c, d, p, map, ns)
      }
    }
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      band(r0, y0, r1, y1, paint)
    }
    // the raised rings: a card strip 0.7 m tall standing 0.2 m proud, its top and bottom edges closed
    const rAt = (y: number) => {
      for (let i = 1; i < profile.length; i++) {
        const [r0, y0] = profile[i - 1]!
        const [r1, y1] = profile[i]!
        if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
      }
      return 0
    }
    for (const y of o.bands ?? []) {
      const r = rAt(y)
      if (r < 0.5) continue
      const h = 0.35
      const R = Math.max(rAt(y - h), rAt(y + h)) + 0.2
      const bp = o.band ?? paint
      band(r - 0.05, y - h, R, y - h, bp)
      band(R, y - h, R, y + h, bp)
      band(R, y + h, r - 0.05, y + h, bp)
    }
  }

  /** a round pipe of radius r along a polyline (closed: a ring), mitred at the bends; v runs along it */
  tube(points: V3[], r: number, paint: Paint, o: { sides?: number; closed?: boolean; caps?: boolean } = {}) {
    const sides = o.sides ?? 10
    const pts = points.map((p) => new THREE.Vector3(...p))
    const closed = !!o.closed
    const n = pts.length
    const seg = (i: number) => new THREE.Vector3().subVectors(pts[(i + 1) % n]!, pts[i]!).normalize()
    const tangents = pts.map((_, i) => {
      if (!closed && i === 0) return seg(0)
      if (!closed && i === n - 1) return seg(n - 2)
      return seg((i - 1 + n) % n).add(seg(i)).normalize()
    })
    const along: number[] = [0]
    for (let i = 1; i < n + (closed ? 1 : 0); i++) along.push(along[i - 1]! + pts[i % n]!.distanceTo(pts[i - 1]!))
    // parallel-transported frames, the ring at each corner stretched along the miter
    let a = new THREE.Vector3().crossVectors(tangents[0]!, Math.abs(tangents[0]!.y) < 0.95 ? Y : X).normalize()
    const rings: { p: THREE.Vector3; n: THREE.Vector3 }[][] = []
    const count = closed ? n + 1 : n
    for (let i = 0; i < count; i++) {
      const t = tangents[i % n]!
      a = a.sub(t.clone().multiplyScalar(a.dot(t))).normalize()
      const b = new THREE.Vector3().crossVectors(t, a)
      // the miter: stretch the ring along the bend by 1/cos(half the turn)
      let stretch = 1
      let bend = new THREE.Vector3()
      if (closed || (i > 0 && i < n - 1)) {
        const s0 = seg((i - 1 + n) % n)
        const cosh = Math.max(0.3, s0.dot(t))
        stretch = 1 / cosh
        bend = s0.clone().sub(t.clone().multiplyScalar(s0.dot(t)))
        if (bend.lengthSq() > 1e-8) bend.normalize()
      }
      const row: { p: THREE.Vector3; n: THREE.Vector3 }[] = []
      for (let k = 0; k <= sides; k++) {
        const th = (k / sides) * Math.PI * 2
        const nn = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th))
        const off = nn.clone().multiplyScalar(r)
        if (bend.lengthSq() > 0) off.addScaledVector(bend, off.dot(bend) * (stretch - 1))
        row.push({ p: pts[i % n]!.clone().add(off), n: nn })
      }
      rings.push(row)
    }
    for (let i = 0; i < count - 1; i++) {
      const v0 = along[i]!
      const v1 = along[i + 1]!
      for (let k = 0; k < sides; k++) {
        const A = rings[i]![k]!
        const B = rings[i]![k + 1]!
        const C = rings[i + 1]![k + 1]!
        const D = rings[i + 1]![k]!
        const u0 = (k / sides) * Math.PI * 2 * r
        const u1 = ((k + 1) / sides) * Math.PI * 2 * r
        const m1: Mapper = () => [[u0, v0], [u1, v0], [u1, v1]]
        const m2: Mapper = () => [[u0, v0], [u1, v1], [u0, v1]]
        this.tri([A.p, B.p, C.p], paint, m1, [A.n, B.n, C.n])
        this.tri([A.p, C.p, D.p], paint, m2, [A.n, C.n, D.n])
      }
    }
    if (!closed && o.caps !== false) {
      for (const [i, s] of [[0, -1], [n - 1, 1]] as const) {
        const c = pts[i]!
        const nn = tangents[i]!.clone().multiplyScalar(s)
        const row = rings[i]!
        for (let k = 0; k < sides; k++) {
          const tri = s > 0 ? [c, row[k]!.p, row[k + 1]!.p] : [c, row[k + 1]!.p, row[k]!.p]
          this.tri(tri, paint, faceMap, [nn, nn, nn])
        }
      }
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('kcol', new THREE.Float32BufferAttribute(this.kcol, 3))
    g.setAttribute('pa', new THREE.Float32BufferAttribute(this.pa, 4))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeBoundingSphere()
    return g
  }
}

/**
 * The hand's press: every vertex moved by one smooth field (amp metres sideways, half that up and down, at freq
 * 1/m), fading out near the ground so the footings and the plaza stay put. Coherent, so touching parts stay touching.
 */
export function wobble(g: THREE.BufferGeometry, amp = 0.2, freq = 0.08) {
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const lift = Math.min(1, Math.max(0, (y - 0.3) / 3))
    const dx = (noise3(x * freq, y * freq, z * freq, 11) - 0.5) * 2 * amp
    const dy = (noise3(x * freq, y * freq, z * freq, 23) - 0.5) * amp * lift
    const dz = (noise3(x * freq, y * freq, z * freq, 37) - 0.5) * 2 * amp
    pos.setXYZ(i, x + dx * (0.3 + 0.7 * lift), y + dy, z + dz * (0.3 + 0.7 * lift))
  }
  pos.needsUpdate = true
  g.computeBoundingSphere()
  return g
}
