// PROTOTYPE — Nave Lewis, variant D (cartón pintado): the card, after Horno 3's K. A Card gathers painted pieces into one
// geometry with the attributes the paint reads (./paint.ts): position, normal, kcol (the ground colour, linear) and pa
// (pattern, a random per piece, u, v in metres). Pieces come in as any triangle soup (a kit massing piece), convex faces
// wound to face a given way, bars and proud strips, bodies of revolution (upright or laid on an axis) and round tubes.
// Every vertex carries the landmark effects' tags (aPart: the part it's cut for, aRole: its material role), so the
// intros move it with its part and the night lights it (../../../fx/tag.ts). Generic: any blueprint's parts can be cut
// on it.
import * as THREE from 'three'
import { FX_PART, FX_ROLE } from '../../../fx/tag'
import { ROLES, type Role, type V3 } from '../../../kit/parts'
import { noise3 } from './noise'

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

/** flat faces: u across the face (horizontal), v up it (world y on a wall; up the slope on a roof); a top face gets
 *  its plan (x, −z) */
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

const COLORS = new Map<string, THREE.Color>()
const linear = (hex: string) => {
  let c = COLORS.get(hex)
  if (!c) COLORS.set(hex, (c = new THREE.Color(hex)))
  return c
}
const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

export class Card {
  private pos: number[] = []
  private nrm: number[] = []
  private kcol: number[] = []
  private pa: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  private part = -1
  private roleIx = 0
  /** vertices laid before any `tag` (should stay 0) */
  untagged = 0

  /** the part (its index in PARTS) and the role the next pieces belong to */
  tag(part: number, role: Role) {
    this.part = part
    return this.role(role)
  }

  /** only the role of the next pieces (a rail on a rust deck is 'accent'; the panes of a wall 'glass') */
  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  get triangles() {
    return this.pos.length / 9
  }

  private vert(p: THREE.Vector3, n: THREE.Vector3, paint: Paint, u: number, v: number) {
    const c = linear(paint.color)
    if (this.part < 0) this.untagged++
    this.pos.push(p.x, p.y, p.z)
    this.nrm.push(n.x, n.y, n.z)
    this.kcol.push(c.r, c.g, c.b)
    this.pa.push(paint.pat, paint.rnd ?? 0.5, u, v)
    this.parts.push(this.part)
    this.roles.push(this.roleIx)
  }

  /** one triangle; normals per corner (smooth) or one flat one from its winding */
  tri(p: THREE.Vector3[], paint: Paint, map: Mapper = faceMap, ns?: THREE.Vector3[]) {
    const fn = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!))
    if (fn.lengthSq() < 1e-12) return
    fn.normalize()
    const uv = map(p, fn)
    for (let i = 0; i < 3; i++) this.vert(p[i]!, ns?.[i] ?? fn, paint, uv[i]![0], uv[i]![1])
  }

  /** a quad a b c d (counter-clockwise seen from its front) */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, map: Mapper = faceMap, ns?: THREE.Vector3[]) {
    this.tri([a, b, c], paint, map, ns && [ns[0]!, ns[1]!, ns[2]!])
    this.tri([a, c, d], paint, map, ns && [ns[0]!, ns[2]!, ns[3]!])
  }

  /** a flat convex face (a fan), wound so it faces `out` */
  face(pts: V3[], paint: Paint, out?: V3, map: Mapper = faceMap) {
    if (pts.length < 3) return
    let vs = pts.map(v3)
    if (out) {
      const n = new THREE.Vector3()
      for (let i = 1; i < vs.length - 1; i++) n.add(new THREE.Vector3().subVectors(vs[i]!, vs[0]!).cross(new THREE.Vector3().subVectors(vs[i + 1]!, vs[0]!)))
      if (n.dot(v3(out)) < 0) vs = [...vs].reverse()
    }
    for (let i = 1; i < vs.length - 1; i++) this.tri([vs[0]!, vs[i]!, vs[i + 1]!], paint, map)
  }

  /**
   * Any geometry as flat-painted triangles; the paint may depend on the triangle's normal and centre. With `orient`, each
   * triangle is wound to face the way it gives (null leaves it as it is).
   */
  soup(g: THREE.BufferGeometry, paint: Paint | ((n: THREE.Vector3, c: THREE.Vector3) => Paint), map: Mapper = faceMap, orient?: (c: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3 | null) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const n = idx ? idx.count : pos.count
    const at = (k: number) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(k) : k)
    for (let k = 0; k + 2 < n; k += 3) {
      let tri = [at(k), at(k + 1), at(k + 2)]
      const fn = new THREE.Vector3().subVectors(tri[1]!, tri[0]!).cross(new THREE.Vector3().subVectors(tri[2]!, tri[0]!))
      if (fn.lengthSq() < 1e-12) continue
      fn.normalize()
      const c = tri[0]!.clone().add(tri[1]!).add(tri[2]!).divideScalar(3)
      const want = orient?.(c, fn)
      if (want && fn.dot(want) < 0) {
        tri = [tri[0]!, tri[2]!, tri[1]!]
        fn.negate()
      }
      this.tri(tri, typeof paint === 'function' ? paint(fn, c) : paint, map)
    }
    g.dispose()
  }

  /** a box of section w × d from a to b (w across, horizontal unless `side` turns it; d the other way); `ends` caps it */
  bar(a: V3, b: V3, w: number, d: number, paint: Paint, side?: V3, ends = true) {
    const A = v3(a)
    const B = v3(b)
    const ax = B.clone().sub(A).normalize()
    let u = side ? v3(side) : new THREE.Vector3().crossVectors(ax, Y)
    if (u.lengthSq() < 1e-8) u = X.clone()
    u.normalize()
    const v = new THREE.Vector3().crossVectors(u, ax).normalize()
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => u.clone().multiplyScalar((i! * w) / 2).addScaledVector(v, (j! * d) / 2))
    for (let k = 0; k < 4; k++) {
      const q: V3[] = [A.clone().add(c[k]!), A.clone().add(c[(k + 1) % 4]!), B.clone().add(c[(k + 1) % 4]!), B.clone().add(c[k]!)].map((p) => p.toArray() as V3)
      const o = c[k]!.clone().add(c[(k + 1) % 4]!)
      this.face(q, paint, [o.x, o.y, o.z])
    }
    if (ends) {
      this.face(c.map((o) => A.clone().add(o).toArray() as V3), paint, ax.clone().negate().toArray() as V3)
      this.face(c.map((o) => B.clone().add(o).toArray() as V3), paint, ax.toArray() as V3)
    }
  }

  /**
   * A flat card strip from a to b, `width` wide, standing `proud` off a surface whose outward normal is `n`: its face,
   * and its two long edges folded back to the surface (so it never floats).
   */
  strip(a: V3, b: V3, width: number, n: V3, proud: number, paint: Paint) {
    const A = v3(a)
    const B = v3(b)
    const N = v3(n).normalize()
    const s = new THREE.Vector3().crossVectors(N, B.clone().sub(A)).normalize().multiplyScalar(width / 2)
    const off = N.clone().multiplyScalar(proud)
    const [a0, a1, b0, b1] = [A.clone().sub(s), A.clone().add(s), B.clone().sub(s), B.clone().add(s)]
    const t = (p: THREE.Vector3, k = 1) => p.clone().addScaledVector(off, k).toArray() as V3
    this.face([t(a0), t(b0), t(b1), t(a1)], paint, N.toArray() as V3)
    this.face([t(a0, 0), t(b0, 0), t(b0), t(a0)], paint, s.clone().negate().toArray() as V3)
    this.face([t(a1, 0), t(b1, 0), t(b1), t(a1)], paint, s.toArray() as V3)
  }

  /**
   * A body of revolution at `at`: profile [radius, y] bottom to top (y along `axis`, default up), each segment a band of
   * card folded at the profile's corners (smooth round it when sides > 10, flat facets otherwise); raised rings pasted
   * round it at `bands` (heights from `at`) in their own paint; a gentle hand-made wobble of the radius.
   */
  lathe(at: V3, profile: [number, number][], sides: number, paint: Paint, o: { yaw?: number; bands?: number[]; band?: Paint; wobble?: number; axis?: [V3, V3, V3] | null; smooth?: boolean } = {}) {
    const yaw = o.yaw ?? 0
    const wob = o.wobble ?? 0.01
    const seed = Math.floor((paint.rnd ?? 0.5) * 997)
    const rMax = Math.max(...profile.map(([r]) => r))
    // the frame: x, y (the axis), z; upright by default
    const [fx, fy, fz] = (o.axis ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]).map(v3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
    const P = (lx: number, ly: number, lz: number) => v3(at).addScaledVector(fx, lx).addScaledVector(fy, ly).addScaledVector(fz, lz)
    const D = (lx: number, ly: number, lz: number) => new THREE.Vector3().addScaledVector(fx, lx).addScaledVector(fy, ly).addScaledVector(fz, lz)
    const map = roundMap(at, P(0, 1, 0).toArray() as V3, rMax)
    const smooth = o.smooth ?? sides > 10
    const ring = (r: number, y: number, k: number) => {
      const a = yaw + (k / sides) * Math.PI * 2
      const w = 1 + wob * (noise3(Math.cos(a) * 1.7, y * 0.18, Math.sin(a) * 1.7, seed) - 0.5) * 2
      return P(Math.cos(a) * r * w, y, -Math.sin(a) * r * w)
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
          return D(Math.cos(ang) * (dy / L), -dr / L, -Math.sin(ang) * (dy / L))
        }
        const ns = smooth ? [nrm(k), nrm(k + 1), nrm(k + 1), nrm(k)] : undefined
        if (Math.abs(r0) < 1e-4) this.tri([a, c, d], p, map, ns && [ns[0]!, ns[2]!, ns[3]!])
        else if (Math.abs(r1) < 1e-4) this.tri([a, b, c], p, map, ns && [ns[0]!, ns[1]!, ns[2]!])
        else this.quad(a, b, c, d, p, map, ns)
      }
    }
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      band(r0, y0, r1, y1, paint)
    }
    // the raised rings: a card strip 0.5 m tall standing 0.14 m proud, its top and bottom edges closed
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
      if (r < 0.3) continue
      const h = 0.25
      const R = Math.max(rAt(y - h), rAt(y + h)) + 0.14
      const bp = o.band ?? paint
      band(r - 0.05, y - h, R, y - h, bp)
      band(R, y - h, R, y + h, bp)
      band(R, y + h, r - 0.05, y + h, bp)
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
