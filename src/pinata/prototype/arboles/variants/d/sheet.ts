// PROTOTYPE — variant D's cut paper: every leaf, spray, twig and flower is a few flat triangles of paper, merged into
// one geometry per tree (one draw call). Triangles are unshared, each with its own face normal, so a leaf folded down
// its midrib shows the crease as two flat facets catching the light differently, as a real folded paper leaf does.
import * as THREE from 'three'

export type Vec = THREE.Vector3
const v = () => new THREE.Vector3()

/** a leaf's cut: its half-width w (0…1 of the leaf's width) at points t (0 = stalk, 1 = tip) along the midrib, base to tip */
export type Cut = [number, number][]

export class Sheet {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private readonly e1 = v()
  private readonly e2 = v()
  private readonly n = v()

  get triangles() {
    return this.pos.length / 9
  }

  tri(a: Vec, b: Vec, c: Vec, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color) {
    this.e1.subVectors(b, a)
    this.e2.subVectors(c, a)
    this.n.crossVectors(this.e1, this.e2)
    if (this.n.lengthSq() < 1e-14) return
    this.n.normalize()
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    for (let k = 0; k < 3; k++) this.nor.push(this.n.x, this.n.y, this.n.z)
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b)
  }

  /**
   * A die-cut leaf from stalk point `b` along `d` (its face normal `n`, its right `s`, all unit and orthogonal),
   * folded along the midrib: the edges rise `fold` of their width toward n, so each half is a flat facet.
   */
  leaf(b: Vec, d: Vec, s: Vec, n: Vec, len: number, wid: number, fold: number, cut: Cut, base: THREE.Color, body: THREE.Color, tip: THREE.Color) {
    const tipP = v().copy(b).addScaledVector(d, len)
    for (const side of [1, -1]) {
      let prev = b
      let prevC = base
      for (const [t, w] of cut) {
        const p = v()
          .copy(b)
          .addScaledVector(d, t * len)
          .addScaledVector(s, side * w * wid)
          .addScaledVector(n, fold * w * wid)
        if (prev !== b) this.tri(b, side > 0 ? prev : p, side > 0 ? p : prev, base, side > 0 ? prevC : body, side > 0 ? body : prevC)
        prev = p
        prevC = body
      }
      this.tri(b, side > 0 ? prev : tipP, side > 0 ? tipP : prev, base, side > 0 ? body : tip, side > 0 ? tip : body)
    }
  }

  /**
   * A needle spray (sabino): a drooping midrib of `teeth` segments, each with a needle cut forward on either side, a
   * herringbone of paper. `droop` bends the midrib down along its length (m at the tip).
   */
  spray(b: Vec, d: Vec, s: Vec, n: Vec, len: number, wid: number, droop: number, teeth: number, base: THREE.Color, body: THREE.Color, tip: THREE.Color) {
    const mid: Vec[] = []
    for (let i = 0; i <= teeth; i++) {
      const t = i / teeth
      const p = v().copy(b).addScaledVector(d, t * len)
      p.y -= droop * t * t
      mid.push(p)
    }
    const fwd = v()
    const cm = new THREE.Color()
    for (let i = 0; i < teeth; i++) {
      const a = mid[i]!
      const c = mid[i + 1]!
      fwd.subVectors(c, a)
      const seg = fwd.length()
      fwd.normalize()
      const t = (i + 1) / teeth
      const w = wid * (1 - 0.55 * t) * (i === 0 ? 0.8 : 1)
      cm.copy(body).lerp(tip, t)
      for (const side of [1, -1]) {
        const needle = v()
          .copy(c)
          .addScaledVector(fwd, seg * 0.35)
          .addScaledVector(s, side * w)
          .addScaledVector(n, w * 0.3)
        if (side > 0) this.tri(a, c, needle, i === 0 ? base : body, cm, cm)
        else this.tri(a, needle, c, i === 0 ? base : body, cm, cm)
      }
    }
  }

  /** A twig: a paper-wrapped wire, a 3-sided prism from a (radius ra) to b (rb). */
  twig(a: Vec, b: Vec, ra: number, rb: number, c0: THREE.Color, c1: THREE.Color) {
    const ax = v().subVectors(b, a).normalize()
    const u = v().crossVectors(ax, Math.abs(ax.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
    const w = v().crossVectors(ax, u)
    const ring = (c: Vec, r: number) =>
      [0, 1, 2].map((k) => {
        const an = (k / 3) * Math.PI * 2
        return v().copy(c).addScaledVector(u, Math.cos(an) * r).addScaledVector(w, Math.sin(an) * r)
      })
    const A = ring(a, ra)
    const B = ring(b, rb)
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3
      this.tri(A[k]!, A[k2]!, B[k2]!, c0, c0, c1)
      this.tri(A[k]!, B[k2]!, B[k]!, c0, c1, c1)
    }
  }

  /** A five-petal flower (palo verde), cupped a little, facing n: 10 triangles fanned from its eye. */
  flower(c: Vec, n: Vec, r: number, spin: number, eye: THREE.Color, petal: THREE.Color) {
    const u = v().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
    const w = v().crossVectors(n, u)
    const rim: Vec[] = []
    for (let k = 0; k < 10; k++) {
      const an = spin + (k / 10) * Math.PI * 2
      const rr = k % 2 === 0 ? r : r * 0.42
      rim.push(v().copy(c).addScaledVector(u, Math.cos(an) * rr).addScaledVector(w, Math.sin(an) * rr).addScaledVector(n, rr * 0.35))
    }
    for (let k = 0; k < 10; k++) this.tri(c, rim[k]!, rim[(k + 1) % 10]!, eye, petal, petal)
  }

  /**
   * A paper trumpet (anacahuita): a narrow tube from its base `a` out along `ax`, flaring to a five-lobed mouth, with a
   * yellow star glued in its throat.
   */
  trumpet(a: Vec, ax: Vec, len: number, mouth: number, spin: number, calyx: THREE.Color, white: THREE.Color, throat: THREE.Color) {
    const u = v().crossVectors(ax, Math.abs(ax.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
    const w = v().crossVectors(ax, u)
    const at = (t: number, r: number, an: number, back = 0) =>
      v()
        .copy(a)
        .addScaledVector(ax, t * len - back)
        .addScaledVector(u, Math.cos(an) * r)
        .addScaledVector(w, Math.sin(an) * r)
    const neck: Vec[] = []
    for (let k = 0; k < 5; k++) neck.push(at(0.55, mouth * 0.3, spin + (k / 5) * Math.PI * 2))
    const lip: Vec[] = []
    for (let k = 0; k < 10; k++) {
      const lobe = k % 2 === 0
      lip.push(at(1, lobe ? mouth : mouth * 0.78, spin + (k / 10) * Math.PI * 2, lobe ? len * 0.12 : 0))
    }
    for (let k = 0; k < 5; k++) this.tri(a, neck[(k + 1) % 5]!, neck[k]!, calyx, white, white)
    for (let k = 0; k < 5; k++) {
      const m0 = neck[k]!
      const m1 = neck[(k + 1) % 5]!
      const l0 = lip[2 * k]!
      const l1 = lip[2 * k + 1]!
      const l2 = lip[(2 * k + 2) % 10]!
      this.tri(m0, l1, l0, white, white, white)
      this.tri(m0, l2, l1, white, white, white)
      this.tri(m0, m1, l2, white, white, white)
    }
    // the throat: a yellow star just inside the mouth
    const sc = at(0.72, 0, 0)
    const star: Vec[] = []
    for (let k = 0; k < 5; k++) star.push(at(0.72, mouth * 0.5, spin + ((k + 0.5) / 5) * Math.PI * 2))
    for (let k = 0; k < 5; k++) this.tri(sc, star[k]!, star[(k + 1) % 5]!, throat, throat, throat)
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/** Cut paper: matte, both faces, the vertex colours. */
export const paperMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })

/** Cut paper that glows a little in its own colour (flowers), so a white or yellow bloom still reads in the shade. */
export function bloomMaterial(glow: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, emissive: new THREE.Color(glow, glow, glow) })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;')
  }
  m.customProgramCacheKey = () => 'arboles-d-bloom'
  return m
}
