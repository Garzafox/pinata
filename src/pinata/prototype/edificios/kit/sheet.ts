// PROTOTYPE — the building kit's Sheet (moved out of Horno 3's variant L, which re-exports it, for the Arena): it collects
// flat triangles, each carrying its paper (./paint): the colour, the second colour and its share, and the tile size,
// drift and gap, as vertex attributes the mosaic material (./mosaic) reads. So one material paints every part of a
// sheet, and each sheet is one mesh (one draw call). Every vertex also carries the landmark effects' tags
// (../fx/tag.ts): the part it belongs to and its role (`tag`, `role`).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FX_PART, FX_ROLE, checkTag, tagAttribute } from '../fx/tag'
import { ROLES, type Role, type V3 } from './parts'
import type { Paint } from './paint'

const lin = (hex: string) => new THREE.Color(hex)
/** a linear channel as a normalised Uint16 (the attribute decodes it to within 7.6e-6: the same 8-bit colour) */
const u16 = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 65535)

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

export class Sheet {
  // (typed arrays that double when full, not number[] pushes: a number[] holds every value as an 8-byte double, twice the
  // Float32 and four times the Int16 it ends as; `cap` is in vertices)
  private n = 0
  private cap = 0
  private pos = new Float32Array(0)
  private col = new Uint16Array(0)
  private alt = new Float32Array(0)
  private mos = new Float32Array(0)
  private frm = new Float32Array(0)
  private parts = new Int16Array(0)
  private roles = new Int16Array(0)
  private part = -1
  private roleIx = 0
  /** vertices laid before any `tag` (should stay 0) */
  untagged = 0
  private paint: { c: [number, number, number]; a: THREE.Color; share: number; m: [number, number, number, number]; f: [number, number] } | null = null

  /** The paper the next faces are painted in. `yaw` squares the tile grid to a turned building (its rows then run
   * along its walls); `lock` keeps the tiles on one plane (0 x, 1 y, 2 z, in that turned frame): a roof's rows run
   * along the ridge instead of flipping between planes where the slope is near 45°. */
  use(p: Paint, yaw = 0, lock = -1) {
    const c = lin(p.color)
    this.paint = {
      c: [u16(c.r), u16(c.g), u16(c.b)],
      a: lin(p.alt ?? p.color),
      share: p.alt ? (p.share ?? 0.4) : 0,
      m: [p.tile[0], p.tile[1], p.spread ?? 0.08, p.gap ?? 0.75],
      f: [yaw, lock],
    }
    return this
  }

  /** the part (its index in PARTS) and role the next faces belong to */
  tag(part: number, role: Role) {
    this.part = checkTag(part)
    return this.role(role)
  }

  /** changes only the role of the next faces (a rail on a rust deck is 'accent'; a window band 'glass') */
  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  get currentRole(): Role {
    return ROLES[this.roleIx]!
  }

  private grow() {
    this.cap = Math.max(1024, this.cap * 2)
    const more = <T extends Float32Array | Uint16Array | Int16Array>(a: T, size: number) => {
      const b = new (a.constructor as new (n: number) => T)(this.cap * size)
      b.set(a)
      return b
    }
    this.pos = more(this.pos, 3)
    this.col = more(this.col, 3)
    this.alt = more(this.alt, 4)
    this.mos = more(this.mos, 4)
    this.frm = more(this.frm, 2)
    this.parts = more(this.parts, 1)
    this.roles = more(this.roles, 1)
  }

  private vert(p: V3) {
    const s = this.paint!
    if (this.part < 0) this.untagged++
    if (this.n === this.cap) this.grow()
    const i = this.n++
    this.parts[i] = this.part
    this.roles[i] = this.roleIx
    this.pos[i * 3] = p[0]
    this.pos[i * 3 + 1] = p[1]
    this.pos[i * 3 + 2] = p[2]
    this.col.set(s.c, i * 3)
    this.alt[i * 4] = s.a.r
    this.alt[i * 4 + 1] = s.a.g
    this.alt[i * 4 + 2] = s.a.b
    this.alt[i * 4 + 3] = s.share
    this.mos.set(s.m, i * 4)
    this.frm.set(s.f, i * 2)
  }

  tri(a: V3, b: V3, c: V3) {
    this.vert(a)
    this.vert(b)
    this.vert(c)
  }

  /** a flat convex face, wound so its normal agrees with `out` (if given) */
  face(vs: V3[], out?: V3) {
    if (out) {
      let n: V3 = [0, 0, 0]
      for (let i = 1; i < vs.length - 1; i++) n = add(n, cross(sub(vs[i]!, vs[0]!), sub(vs[i + 1]!, vs[0]!)))
      if (dot(n, out) < 0) vs = [...vs].reverse()
    }
    for (let i = 1; i < vs.length - 1; i++) this.tri(vs[0]!, vs[i]!, vs[i + 1]!)
  }

  /** a box of section w × d from a to b (w across, horizontal; d the other way) */
  bar(a: V3, b: V3, w: number, d: number, side?: V3) {
    const ax = norm(sub(b, a))
    let u = side ?? cross(ax, [0, 1, 0])
    if (len(u) < 1e-4) u = [1, 0, 0]
    u = norm(u)
    const v = norm(cross(u, ax))
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(u, (i! * w) / 2), mul(v, (j! * d) / 2)))
    const mid = lerp(a, b, 0.5)
    for (let k = 0; k < 4; k++) {
      const q = [add(a, c[k]!), add(a, c[(k + 1) % 4]!), add(b, c[(k + 1) % 4]!), add(b, c[k]!)]
      this.face(q, sub(lerp(q[0]!, q[2]!, 0.5), mid))
    }
    this.face(c.map((o) => add(a, o)), mul(ax, -1))
    this.face(c.map((o) => add(b, o)), ax)
  }

  /** any three.js geometry; with `outward`, each triangle is wound to face the way it gives at the triangle's centre */
  geometry(g: THREE.BufferGeometry, outward?: (c: V3) => V3) {
    const n = g.index ? g.toNonIndexed() : g
    const p = n.attributes.position as THREE.BufferAttribute
    for (let i = 0; i + 2 < p.count; i += 3) {
      const t: V3[] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3)
      if (outward) {
        const c = mul(add(add(t[0]!, t[1]!), t[2]!), 1 / 3)
        if (dot(cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)), outward(c)) < 0) t.reverse()
      }
      for (const q of t) this.vert(q)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }

  get triangles() {
    return this.n / 3
  }

  build() {
    const g = new THREE.BufferGeometry()
    const n = this.n
    // (position, alt, mosaic and tileFrame stay Float32: the tile hash and each tile's colour pick read them to the bit, so
    // a half float would reshuffle the mosaic. The colour is the exact packing: 16 bits a channel, normalised)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3, true))
    g.setAttribute('alt', new THREE.BufferAttribute(this.alt.slice(0, n * 4), 4))
    g.setAttribute('mosaic', new THREE.BufferAttribute(this.mos.slice(0, n * 4), 4))
    g.setAttribute('tileFrame', new THREE.BufferAttribute(this.frm.slice(0, n * 2), 2))
    g.setAttribute(FX_PART, tagAttribute(this.parts.slice(0, n)))
    g.setAttribute(FX_ROLE, tagAttribute(this.roles.slice(0, n)))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

/**
 * Sheets that share one material, built as one geometry (one draw call instead of one each). Their attributes and types
 * are the same by construction, so the merge can't come back null; the sheets' normals are per face, so the merged
 * ones are the same. Not for the layered sheets (a polygonOffset a layer, or a different side or paper): those are
 * separate materials by design. Returns null when none has a triangle.
 */
export function buildTogether(...sheets: Sheet[]) {
  const built = sheets.filter((s) => s.triangles).map((s) => s.build())
  if (built.length < 2) return built[0] ?? null
  const merged = mergeGeometries(built)
  if (!merged) throw new Error('sheets with the same material did not merge: their attributes differ')
  for (const g of built) g.dispose()
  merged.computeBoundingSphere()
  return merged
}
