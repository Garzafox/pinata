// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option A · Papel. A sweet round papier-mâché
// girl's face (painted like a Celaya cartonería doll: big glancing eyes that blink, rosy cheek spots, a small open
// smile), dark hair with straight bangs and two high bunches tied with orange ribbon bows on their front side, and on
// her crown a big tissue-paper monarch bow: four fan-pleated tissue wings (painted with the garden monarca's pattern)
// with fringed edges, a small black body at the centre, on a thin black headband, and two fuzzy pipe-cleaner antennae
// curled at the tips on the antR / antL bones. Everything else rides the head. Matte all over. Node-safe (baked).
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { NO_INFO, SIDES, add, cross, grown, meshOf, norm, unionOf, within } from '../../../humano/body'
import { FORE, HIND, ROOT, spline, toPlane } from '../mariposa'
import type { MariposaHead } from './index'

type P2 = [number, number]

// ── the head ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the cranium: the painted strands and the bow are laid out from it */
export const A_CRANIUM = { c: [0.012, 1.566, 0] as V3, r: [0.202, 0.206, 0.212] as V3 }
/** the face paint's curve: u = atan(z, x − cx) · R */
export const A_FACE = { cx: 0.0, R: 0.215 }

function headParts(): Part[] {
  const { c, r } = A_CRANIUM
  return [
    ellipsoid('cranium', c, r, 0),
    // a child's full lower face: round cheeks and a small chin
    ellipsoid('jaw', [0.05, 1.452, 0], [0.165, 0.128, 0.172], 0.09),
    ...SIDES.map((s) => ellipsoid('cheek', [0.128, 1.442, s * 0.09], [0.074, 0.062, 0.072], 0.05)),
  ]
}

/** the hair's lower edge at a point on the head: straight bangs at the front (a soft wave), over the ears, the nape */
function hairline(x: number, y: number, z: number) {
  const { c } = A_CRANIUM
  const dx = x - c[0]
  const f = dx / (Math.hypot(dx, z) + 1e-6)
  // bangs: straight across the forehead, a little wave of strand tips
  const bangs = 1.6 + 0.12 * z * z + 0.004 * Math.cos(z * 95)
  const sides = 1.52
  const nape = 1.385
  const ss = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const y0 = nape + (sides - nape) * ss(-0.55, 0.0, f) + (bangs - sides) * ss(0.2, 0.62, f)
  return y0 - y
}

/** where the bunches are tied (right side; z mirrored), and the way they stick out */
export const A_TIE: V3 = [-0.035, 1.57, 0.218]
export const A_BUNCH_DIR: V3 = norm([-0.35, -0.5, 1])

function bunch(s: number): { hair: Part[]; bow: Part[] } {
  const T: V3 = [A_TIE[0], A_TIE[1], s * A_TIE[2]]
  const D: V3 = [A_BUNCH_DIR[0], A_BUNCH_DIR[1], s * A_BUNCH_DIR[2]]
  // two axes across the bunch
  const e1 = norm(cross(D, [1, 0, 0]))
  const e2 = norm(cross(D, e1))
  const hair: Part[] = []
  // a puff where the hair is gathered, then four locks fanning a little, the tips flicking up and forward
  hair.push(ellipsoid('puff', add(T, D, 0.014), [0.04, 0.04, 0.04], 0))
  const locks: [number, number, number][] = [
    [0.0, 0.0, 0.2],
    [1.0, 0.5, 0.17],
    [-0.9, 0.7, 0.18],
    [0.2, -1.0, 0.16],
    [-0.4, -0.2, 0.19],
  ]
  for (const [a, b, len] of locks) {
    const spread = add(scale3(e1, a * 0.022), e2, b * 0.022)
    const pts: V3[] = []
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      let p = add(T, D, 0.015 + len * t)
      p = add(p, spread, 0.3 + 1.1 * t)
      // the tips flick up and toward the front
      p = add(p, [0.012 * t * t, 0.03 * t * t * t, 0], 1)
      pts.push(p)
    }
    hair.push(tube('lock', pts, [0.033, 0.034, 0.029, 0.018, 0.003], 0.018))
  }
  // the ribbon: a band round the gathered hair, a knot and two loops on its front, two short tails
  const bow: Part[] = []
  bow.push(tube('band', [add(T, D, 0.014), add(T, D, 0.036)], [0.037, 0.035], 0))
  const front: V3 = norm([1, 0.05, -s * 0.25])
  const K = add(add(T, D, 0.03), front, 0.042)
  bow.push(ellipsoid('knot', K, [0.013, 0.017, 0.015], 0.006))
  for (const w of [1, -1]) {
    const dir = norm([-0.1, w, s * 0.42])
    const across = norm(cross(front, dir))
    const c = add(K, dir, 0.024)
    // a lobe widening from the knot, flattened against the bunch, its end rounded
    const lobe = tube('loop', [K, add(K, dir, 0.03), add(K, dir, 0.044)], [0.008, 0.024, 0.02], 0.01)
    bow.push(squashed(lobe, c, front, 0.42, { lateral: across, amount: 5 }))
  }
  for (const w of [1, -1]) bow.push(tube('tail', [K, add(K, [0.005, -0.034, s * w * 0.016]), add(K, [0.012, -0.06, s * w * 0.026])], [0.011, 0.01, 0.009], 0.006))
  return { hair, bow }
}
const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]

// ── the tissue bow ───────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The bow's wings lie on a plane per side across the crown (the right side's; the left is its mirror): `root` the wing
 * root beside the little body, `out` along the plane and `up`, swept back and leaning back a little; the plan laid on
 * it at size k turned up by phi (see toPlane).
 */
export const A_BOW = (() => {
  const sweep = 0.62
  const lean = 0.22
  const out = norm([-Math.sin(sweep), 0, Math.cos(sweep)])
  let up: V3 = [-Math.sin(lean), Math.cos(lean), 0]
  const d = up[0] * out[0] + up[1] * out[1] + up[2] * out[2]
  up = norm(add(up, out, -d))
  const n = norm(cross(out, up))
  return {
    root: [0.05, 1.815, 0.03] as V3,
    out,
    up,
    /** the plane's normal toward the front */
    n: (n[0] > 0 ? n : scale3(n, -1)) as V3,
    fore: { k: 0.37, phi: 0.36 },
    hind: { k: 0.37, phi: 0.8 },
    /** the forewings lie this far in front of the hindwings */
    gap: 0.007,
  }
})()

/** where a ray from the plan's root at angle a leaves the outline (the farthest crossing), or 0 */
function reach(poly: P2[], a: number) {
  const dx = Math.cos(a)
  const dy = Math.sin(a)
  let best = 0
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i]!
    const [bx, by] = poly[(i + 1) % poly.length]!
    const ex = bx - ax
    const ey = by - ay
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-9) continue
    const wx = ax - ROOT[0]
    const wy = ay - ROOT[1]
    const t = (wx * ey - wy * ex) / den
    const u = (wx * dy - wy * dx) / den
    if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t)
  }
  return best
}

/**
 * One tissue wing for side s: a fan of rays from the root to the outline, pleated like a paper fan (the folds radiate
 * from the root, deeper toward the rim) and cut into a fringe round the edge, each strip lifting a little. Flat
 * shaded, so every fold reads as a crisp crease.
 */
function tissueWing(plan: P2[], lay: { k: number; phi: number }, s: number, off: number, seed: number) {
  const poly = spline(plan, 6, true)
  // the rays that reach the outline
  const N = 720
  let lo = -1
  let hi = -1
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI
    if (reach(poly, a) > 0.05) {
      if (lo < 0) lo = a
      hi = a
    }
  }
  const PLEATS = 8
  const PER = 4
  const J = PLEATS * PER
  const rows = [0.05, 0.25, 0.45, 0.62, 0.76, 0.87]
  const FR = 0.87
  const fr = [FR, 0.94, 1.0]
  const B = A_BOW
  const o: V3 = add([B.root[0], B.root[1], s * B.root[2]], B.n, off)
  const out: V3 = [B.out[0], B.out[1], s * B.out[2]]
  const up: V3 = [B.up[0], B.up[1], s * B.up[2]]
  const n: V3 = [B.n[0], B.n[1], s * B.n[2]]
  let rnd = seed
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647)
  const at = (j: number, u: number, lift: number): V3 => {
    const a = lo + ((hi - lo) * j) / J
    const t = reach(poly, a) * u
    const [pa, pb] = toPlane(lay, ROOT[0] + Math.cos(a) * t, ROOT[1] + Math.sin(a) * t)
    const r = Math.hypot(pa, pb)
    // a fan fold: a triangle wave across the rays, as deep as the radius allows
    const ph = j / PER / 2
    const tri = Math.abs(((ph % 1) + 1) % 1 - 0.5) * 4 - 1
    const depth = 0.075 * r * tri + lift
    return add(add(add(o, out, pa), up, pb), n, depth)
  }
  const pos: number[] = []
  const quad = (a: V3, b: V3, c: V3, d: V3) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (let j = 0; j < J; j++)
    for (let i = 0; i + 1 < rows.length; i++) quad(at(j, rows[i]!, 0), at(j + 1, rows[i]!, 0), at(j + 1, rows[i + 1]!, 0), at(j, rows[i + 1]!, 0))
  // the fringe: strips two rays wide, each cut free of its neighbours, lifting (forward or back) toward its tip
  for (let j = 0; j < J; j += 2) {
    const L = (rand() - 0.35) * 0.02
    const lift = (u: number) => L * ((u - FR) / (1 - FR)) ** 2
    for (let i = 0; i + 1 < fr.length; i++)
      for (let jj = j; jj < Math.min(J, j + 2); jj++)
        quad(at(jj, fr[i]!, lift(fr[i]!)), at(jj + 1, fr[i]!, lift(fr[i]!)), at(jj + 1, fr[i + 1]!, lift(fr[i + 1]!)), at(jj, fr[i + 1]!, lift(fr[i + 1]!)))
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}

/** a fuzzy pipe-cleaner antenna for side s: from the crown up past the bow's body, out, and curled at the tip */
function antenna(s: number) {
  const pts: V3[] = [
    [0.03, 1.77, s * 0.05],
    [0.028, 1.84, s * 0.03],
    [0.036, 1.91, s * 0.026],
    [0.048, 2.0, s * 0.05],
    [0.058, 2.08, s * 0.09],
  ]
  // the curl: a flat spiral in the plane across, from where the stem arrives, out over the top and round
  const last = pts[pts.length - 1]!
  const r0 = 0.024
  const c: V3 = add(last, [0.004, -0.002, s * r0], 1)
  const turns = 1.3
  for (let i = 1; i <= 26; i++) {
    const t = i / 26
    const th = Math.PI - t * turns * Math.PI * 2
    const r = r0 * (1 - 0.6 * t)
    pts.push([c[0] + 0.004 * t, c[1] + r * Math.sin(th), c[2] + s * r * Math.cos(th)])
  }
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  // (a TubeGeometry carries uvs: Kit leaves it as it is)
  return new THREE.TubeGeometry(curve, 44, 0.0082, 5, false)
}

export const HEAD: MariposaHead = {
  name: 'Papel · tissue-paper monarch bow',
  build(K) {
    // the face: one smooth papier-mâché shell with a small button nose and little ears
    const parts = headParts()
    const nose = hitSurface(fieldOf(parts), [0.6, 1.478, 0], [-1, 0, 0], 1).p
    const ears = SIDES.map((s) => {
      const c: V3 = [-0.016, 1.462, s * 0.192]
      return squashed(ellipsoid('ear', c, [0.03, 0.04, 0.03], 0.02), c, [0, 0, 1], 0.62, { lateral: [1, 0, 0], amount: -6 * s })
    })
    K.rigid('aFace', meshOf([...parts, ellipsoid('nose', add(nose, [-0.01, 0, 0]), [0.024, 0.019, 0.026], 0.03), ...ears], { h: 0.005 }))

    // the hair: a cap over the head down to the bangs, the ears and the nape
    const head = unionOf('head', parts)
    const region: Part = { name: 'hairline', k: 0, bc: A_CRANIUM.c, br: 0.4, dist: hairline, info: NO_INFO }
    K.rigid('aHair', meshOf([within(grown(head, 0.014), region)], { h: 0.008 }))
    // the bunches, and their ribbons
    const bunches = SIDES.map((s) => bunch(s))
    K.rigid('aBunch', meshOf(bunches.flatMap((b) => b.hair), { h: 0.0045 }))
    K.rigid('aRibbon', meshOf(bunches.flatMap((b) => b.bow), { h: 0.0045 }))

    // the headband the bow and antennae are fixed to: a thin black band over the crown, ear to ear
    const band: Part = {
      name: 'headband',
      k: 0,
      bc: A_CRANIUM.c,
      br: 0.4,
      dist: (x, y) => Math.max(Math.abs(x - 0.03 + 0.1 * (y - 1.585)) - 0.011, 1.52 - y),
      info: NO_INFO,
    }
    K.rigid('aBand', meshOf([within(grown(head, 0.021), band)], { h: 0.008 }))

    // the tissue bow: hindwings behind, forewings in front, a small black body gathering them at the centre
    for (const s of SIDES) {
      K.rigid('aBowHind', tissueWing(HIND, A_BOW.hind, s, -A_BOW.gap / 2, s > 0 ? 11 : 23))
      K.rigid('aBowFore', tissueWing(FORE, A_BOW.fore, s, A_BOW.gap / 2, s > 0 ? 37 : 53))
    }
    const bx = A_BOW.root[0] + 0.004
    const by = A_BOW.root[1]
    K.rigid(
      'aBowBody',
      meshOf(
        [
          ellipsoid('abdomen', [bx - 0.004, by - 0.035, 0], [0.02, 0.05, 0.021], 0),
          ellipsoid('thorax', [bx, by + 0.02, 0], [0.027, 0.04, 0.028], 0.02),
          ellipsoid('head', [bx + 0.002, by + 0.068, 0], [0.021, 0.021, 0.022], 0.012),
        ],
        { h: 0.0035 },
      ),
    )

    // the pipe-cleaner antennae, one on each antenna bone
    for (const s of SIDES) K.rigid('aAntenna', antenna(s), s > 0 ? 'antR' : 'antL')
  },
}
