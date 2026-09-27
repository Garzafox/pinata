// PROTOTYPE — Horno 3, variant F (pop-up book): the card press. Every piece of the pop-up is a flat sheet of card with
// real thickness: its two faces carry the printed illustration (an Ink: which print, its base colour, its parameters),
// and the cut edge between them is plain white card, so every cut outline shows as a thin white line, as in a real
// pop-up book. A card is a 2D outline (with holes, for die-cut lattices) placed in 3D by a frame, or a flat 3D polygon.
// Folded closed forms (the pipes' V-folds) can use bare skins instead, since their inside is never seen.
// All cards go into one unindexed, vertex-attributed geometry per Press (one draw call).
import * as THREE from 'three'

export type P2 = [number, number]
export type V3 = THREE.Vector3
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const UP = V(0, 1, 0)

/** what is printed on a face: the print (see ./print.ts PRINT), its base colour, and up to three print parameters */
export interface Ink {
  print: number
  color: THREE.Color
  a: number
  b: number
  c: number
}
export const ink = (print: number, hex: string, a = 0, b = 0, c = 0): Ink => ({ print, color: new THREE.Color(hex), a, b, c })

/** where a card's 2D outline sits: point (x, y) of the outline is o + u·x + v·y; its front faces u × v */
export interface Frame {
  o: V3
  u: V3
  v: V3
}
/** a standing card: x runs along the horizontal `dir`, y straight up */
export const standing = (o: V3, dir: V3): Frame => ({ o: o.clone(), u: dir.clone().setY(0).normalize(), v: UP.clone() })
/** a card lying flat at height y, its front up: the outline's (x, y) is the world's (x, −z) */
export const lying = (y: number): Frame => ({ o: V(0, y, 0), u: V(1, 0, 0), v: V(0, 0, -1) })

export interface CardOpts {
  /** the card's thickness, m (it's centred on the frame's plane) */
  thick?: number
  /** the ink on the back face (default: the front's) */
  back?: Ink
  /** the ink on the cut edges (default: plain white card) */
  edge?: Ink
  /** print coordinates of a point on the card's mid-plane (default: its outline coordinates + uvOff) */
  uvOf?: (p: V3) => P2
  uvOff?: P2
}

export const EDGE = ink(0, '#fbf5e6')

const _e1 = V()
const _e2 = V()
const _n = V()

export class Press {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private ink: number[] = []

  get triangles() {
    return this.pos.length / 9
  }

  /** a triangle facing `n` (its winding is fixed to match), flat-shaded with normal n */
  tri(a: V3, b: V3, c: V3, n: V3, ua: P2, ub: P2, uc: P2, k: Ink) {
    _e1.subVectors(b, a)
    _e2.subVectors(c, a)
    _n.crossVectors(_e1, _e2)
    if (_n.lengthSq() < 1e-12) return
    if (_n.dot(n) < 0) {
      ;[b, c] = [c, b]
      ;[ub, uc] = [uc, ub]
    }
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    for (const u of [ua, ub, uc]) {
      this.nor.push(n.x, n.y, n.z)
      this.uv.push(u[0], u[1])
      this.col.push(k.color.r, k.color.g, k.color.b)
      this.ink.push(k.print, k.a, k.b, k.c)
    }
  }

  /** a bare skin quad a b c d (in order round it), facing away from `inside`; no thickness, no back */
  skin(a: V3, b: V3, c: V3, d: V3, inside: V3, ua: P2, ub: P2, uc: P2, ud: P2, k: Ink) {
    const n = V()
      .subVectors(c, a)
      .cross(V().subVectors(d, b))
      .normalize()
    const mid = V().add(a).add(b).add(c).add(d).multiplyScalar(0.25)
    if (n.dot(mid.sub(inside)) < 0) n.negate()
    this.tri(a, b, c, n, ua, ub, uc, k)
    this.tri(a, c, d, n, ua, uc, ud, k)
  }

  /**
   * A card: the outline (and holes) in the frame's plane, `thick` thick, both faces printed, the cut edges white.
   * Outline and holes may wind either way.
   */
  card(outline: P2[], holes: P2[][], f: Frame, front: Ink, o: CardOpts = {}) {
    const t = o.thick ?? 0.3
    const n = V().crossVectors(f.u, f.v).normalize()
    const out = outline.map(([x, y]) => new THREE.Vector2(x, y))
    if (THREE.ShapeUtils.isClockWise(out)) out.reverse()
    const hs = holes.map((h) => {
      const hv = h.map(([x, y]) => new THREE.Vector2(x, y))
      if (!THREE.ShapeUtils.isClockWise(hv)) hv.reverse()
      return hv
    })
    const faces = THREE.ShapeUtils.triangulateShape(out, hs)
    const all = out.concat(...hs)
    const mid = all.map((p) => f.o.clone().addScaledVector(f.u, p.x).addScaledVector(f.v, p.y))
    const F = mid.map((p) => p.clone().addScaledVector(n, t / 2))
    const B = mid.map((p) => p.clone().addScaledVector(n, -t / 2))
    const off = o.uvOff ?? [0, 0]
    const uvs: P2[] = o.uvOf ? mid.map((p) => o.uvOf!(p)) : all.map((p) => [p.x + off[0], p.y + off[1]])
    const back = o.back ?? front
    const nb = n.clone().negate()
    for (const face of faces) {
      const [a, b, c] = face as [number, number, number]
      this.tri(F[a]!, F[b]!, F[c]!, n, uvs[a]!, uvs[b]!, uvs[c]!, front)
      this.tri(B[a]!, B[b]!, B[c]!, nb, uvs[a]!, uvs[b]!, uvs[c]!, back)
    }
    // the cut edges: outward from the card's material (for the CCW outline and the CW holes alike, that's the right
    // of each edge)
    const edge = o.edge ?? EDGE
    let base = 0
    const en = V()
    for (const ring of [out, ...hs]) {
      let s = 0
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length
        const dx = ring[j]!.x - ring[i]!.x
        const dy = ring[j]!.y - ring[i]!.y
        const len = Math.hypot(dx, dy)
        if (len < 1e-6) continue
        en.set(0, 0, 0).addScaledVector(f.u, dy / len).addScaledVector(f.v, -dx / len)
        const a = base + i
        const b = base + j
        this.tri(F[a]!, F[b]!, B[b]!, en, [s, t], [s + len, t], [s + len, 0], edge)
        this.tri(F[a]!, B[b]!, B[a]!, en, [s, t], [s + len, 0], [s, 0], edge)
        s += len
      }
      base += ring.length
    }
  }

  /**
   * A flat card from a planar 3D polygon (its points in order round it), front facing toward `out` if given. Print
   * coordinates come from `uvOf` or, by default, the polygon's own plane (x along its first edge).
   */
  poly(pts: V3[], front: Ink, o: CardOpts & { out?: V3 } = {}) {
    const n = V()
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % pts.length]!
      n.x += (a.y - b.y) * (a.z + b.z)
      n.y += (a.z - b.z) * (a.x + b.x)
      n.z += (a.x - b.x) * (a.y + b.y)
    }
    if (n.lengthSq() < 1e-12) return
    n.normalize()
    if (o.out && n.dot(o.out) < 0) n.negate()
    const p0 = pts[0]!
    const u = V().subVectors(pts[1]!, p0)
    u.addScaledVector(n, -u.dot(n)).normalize()
    const v = V().crossVectors(n, u)
    const outline = pts.map((p): P2 => {
      const d = V().subVectors(p, p0)
      return [d.dot(u), d.dot(v)]
    })
    this.card(outline, [], { o: p0, u, v }, front, o)
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('puv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('ink', new THREE.Float32BufferAttribute(this.ink, 4))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}
