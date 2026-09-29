// PROTOTYPE — Nave Lewis, variant B: its Sheet. The kit's Sheet (../../../kit/sheet.ts), copied and taught B's papers:
// each vertex carries its paper (colour, second colour and share, tile size, drift and gap) as the kit's does, plus the
// weave (which paper, and its numbers), the finish (roughness, how much sky it mirrors) and each triangle's
// barycentrics (the foil's seams), all read by B's material (./paper). One sheet is one mesh; every vertex carries the
// landmark effects' tags (../../../fx/tag.ts).
import * as THREE from 'three'
import { FX_PART, FX_ROLE } from '../../../fx/tag'
import { ROLES, type Role, type V3 } from '../../../kit/parts'
import { add, cross, dot, sub } from '../../../kit/sheet'
import type { Paint } from '../../../kit/paint'
import { WEAVE, type WeaveKind } from './paper'

export { add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'

/** one of B's papers: the kit's Paint, plus its weave, its numbers and its finish */
export interface BPaint extends Paint {
  weave?: WeaveKind
  /** the weave's numbers (see ./paper): ribs' pitch and depth, holes' pitch and radius, speckles' cell, share and
   *  strength; the brick's mortar colour goes in `mortar` */
  w?: [number, number, number]
  mortar?: string
  /** roughness (default 0.95) */
  rough?: number
  /** how much painted sky it mirrors (default 0) */
  env?: number
}

const lin = (hex: string) => new THREE.Color(hex)

export class Sheet {
  private pos: number[] = []
  private col: number[] = []
  private alt: number[] = []
  private mos: number[] = []
  private frm: number[] = []
  private wv: number[] = []
  private fin: number[] = []
  private bar_: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  private part = -1
  private roleIx = 0
  untagged = 0
  private paint: {
    c: THREE.Color
    a: THREE.Color
    share: number
    m: [number, number, number, number]
    f: [number, number]
    w: [number, number, number, number]
    fin: [number, number]
  } | null = null

  /** the paper the next faces are painted in; `yaw` squares the tiles to the nave; `lock` keeps them on one plane */
  use(p: BPaint, yaw = 0, lock = -1) {
    const k = WEAVE[p.weave ?? 'tile']
    const mortar = p.mortar ? lin(p.mortar) : null
    this.paint = {
      c: lin(p.color),
      a: lin(p.alt ?? p.color),
      share: p.alt ? (p.share ?? 0.4) : 0,
      m: [p.tile[0], p.tile[1], p.spread ?? 0.08, p.gap ?? 0.75],
      f: [yaw, lock],
      w: mortar ? [k, mortar.r, mortar.g, mortar.b] : [k, ...(p.w ?? [0, 0, 0])],
      fin: [p.rough ?? 0.95, p.env ?? 0],
    }
    return this
  }

  tag(part: number, role: Role) {
    this.part = part
    return this.role(role)
  }

  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  private vert(p: V3, b: number) {
    const s = this.paint!
    if (this.part < 0) this.untagged++
    this.parts.push(this.part)
    this.roles.push(this.roleIx)
    this.pos.push(p[0], p[1], p[2])
    this.col.push(s.c.r, s.c.g, s.c.b)
    this.alt.push(s.a.r, s.a.g, s.a.b, s.share)
    this.mos.push(...s.m)
    this.frm.push(...s.f)
    this.wv.push(...s.w)
    this.fin.push(...s.fin)
    this.bar_.push(b === 0 ? 1 : 0, b === 1 ? 1 : 0, b === 2 ? 1 : 0)
  }

  tri(a: V3, b: V3, c: V3) {
    this.vert(a, 0)
    this.vert(b, 1)
    this.vert(c, 2)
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

  /** a box of section w × d from a to b (w across, horizontal or along `side`; d the other way); `caps` its ends */
  bar(a: V3, b: V3, w: number, d: number, side?: V3, caps = true) {
    const ax = norm3(sub(b, a))
    let u: V3 = side ?? cross(ax, [0, 1, 0])
    if (Math.hypot(...u) < 1e-4) u = [1, 0, 0]
    u = norm3(u)
    const v = norm3(cross(u, ax))
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(scale(u, (i! * w) / 2), scale(v, (j! * d) / 2)))
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    for (let k = 0; k < 4; k++) {
      const q = [add(a, c[k]!), add(a, c[(k + 1) % 4]!), add(b, c[(k + 1) % 4]!), add(b, c[k]!)]
      const m: V3 = [(q[0]![0] + q[2]![0]) / 2, (q[0]![1] + q[2]![1]) / 2, (q[0]![2] + q[2]![2]) / 2]
      this.face(q, sub(m, mid))
    }
    if (!caps) return
    this.face(c.map((o) => add(a, o)), scale(ax, -1))
    this.face(c.map((o) => add(b, o)), ax)
  }

  /** any three.js geometry; with `outward`, each triangle wound to face the way it gives at its centre */
  geometry(g: THREE.BufferGeometry, outward?: (c: V3) => V3) {
    const n = g.index ? g.toNonIndexed() : g
    const p = n.attributes.position as THREE.BufferAttribute
    for (let i = 0; i + 2 < p.count; i += 3) {
      const t: V3[] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3)
      if (outward) {
        const c: V3 = [(t[0]![0] + t[1]![0] + t[2]![0]) / 3, (t[0]![1] + t[1]![1] + t[2]![1]) / 3, (t[0]![2] + t[1]![2] + t[2]![2]) / 3]
        if (dot(cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)), outward(c)) < 0) t.reverse()
      }
      this.tri(t[0]!, t[1]!, t[2]!)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }

  get triangles() {
    return this.pos.length / 9
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('alt', new THREE.Float32BufferAttribute(this.alt, 4))
    g.setAttribute('mosaic', new THREE.Float32BufferAttribute(this.mos, 4))
    g.setAttribute('tileFrame', new THREE.Float32BufferAttribute(this.frm, 2))
    g.setAttribute('weave', new THREE.Float32BufferAttribute(this.wv, 4))
    g.setAttribute('finish', new THREE.Float32BufferAttribute(this.fin, 2))
    g.setAttribute('bary', new THREE.Float32BufferAttribute(this.bar_, 3))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const norm3 = (a: V3): V3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1))
