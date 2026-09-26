// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option D · Antifaz. A kid in a costume, not a
// mask-creature: her own round face shows (a painted doll's: matte skin, big painted eyes that glance and blink, a
// button nose, rosy cheeks, a happy open smile), and she wears a small stiff monarch-wing eye mask (antifaz): the
// garden monarca's two forewings spread across her eyes and brow from a little black body on the bridge of her nose,
// eye holes rimmed black, riding a small gap off her face and hair (never cutting in), tied with a thin black ribbon
// round the back of her head in a bow with two notched tails. Dark hair with a strand texture and a centre parting,
// pulled back into two short braids behind her ears with orange bows on their front; a black headband with two wire
// antennae (pom tips) on the antR / antL bones. Everything else rides the head. Matte all over. Node-safe (baked).
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../../../paper/sdf'
import { NO_INFO, SIDES, add, cross, fieldWith, lerp3, mergeGeos, norm, smax, strands, sub } from '../../../humano/body'
import { simplifyMesh } from '../../../paper/simplify'
import { FORE, spline } from '../mariposa'
import type { MariposaHead } from './index'

type P2 = [number, number]

// ── the face ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the head's shapes (a child's: a big round cranium, full cheeks, a small chin) */
const CRANIUM = { c: [0.02, 1.575, 0] as V3, r: [0.172, 0.178, 0.178] as V3 }
function faceParts(): Part[] {
  return [
    ellipsoid('cranium', CRANIUM.c, CRANIUM.r, 0),
    ellipsoid('cheeks', [0.085, 1.465, 0], [0.116, 0.1, 0.148], 0.08),
    ellipsoid('chin', [0.105, 1.405, 0], [0.072, 0.048, 0.08], 0.05),
  ]
}
/** the paint's curve across the face: u = atan(z, x − cx) · R (arc length from the middle) */
export const D_FACE = {
  cx: 0.0,
  R: 0.195,
  /** the eyes' centres (u, y) and their painted oval */
  eye: { u: 0.07, y: 1.535, rx: 0.024, ry: 0.029 },
  /** the smile's middle */
  mouthY: 1.405,
}

/** the whole head is built at design size, then grown by s about c (a child's big head; the chin stays near the
 * neck); the paints map back with p = c + (p − c) / s */
export const D_GROW = { s: 1.1, c: [0.03, 1.5, 0] as V3 }
const GROW = new THREE.Matrix4()
  .makeTranslation(...D_GROW.c)
  .multiply(new THREE.Matrix4().makeScale(D_GROW.s, D_GROW.s, D_GROW.s))
  .multiply(new THREE.Matrix4().makeTranslation(-D_GROW.c[0], -D_GROW.c[1], -D_GROW.c[2]))

// ── the antifaz: the monarch's forewing plan laid on the face ────────────────────────────────────────────────────
/**
 * Plan (x toward the butterfly's head, s out from its body) → the face's (a, b): a = |u| − the body's half-width, b =
 * y − root. Scaled ka across and kb up (taller than wide, so an eye hole fits), turned up by phi (the apex toward the
 * temples).
 */
export const D_MASK = {
  ka: 0.2,
  kb: 0.3,
  phi: 0.2,
  rootY: 1.52,
  /** half the little body's width on the bridge (the wings' roots sit either side of it) */
  bodyW: 0.006,
  /** the body: an upright oval on the bridge */
  body: { b: 0.008, ra: 0.013, rb: 0.034 },
  /** the eye holes: ovals (u, y radii) round the painted eyes */
  hole: { ru: 0.031, ry: 0.036 },
  /** how far off the face (and hair) it rides, and how thick */
  gap: 0.009,
  th: 0.0065,
}
export function maskPlane(x: number, s: number): P2 {
  const xs = x - 0.03
  const ss = s - 0.1
  const c = Math.cos(D_MASK.phi)
  const sn = Math.sin(D_MASK.phi)
  return [D_MASK.ka * (ss * c - xs * sn), D_MASK.kb * (ss * sn + xs * c)]
}

/** a closed polygon's signed distance (negative inside) */
function polySd(poly: P2[], px: number, py: number) {
  let d = Infinity
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]!
    const [bx, by] = poly[j]!
    const ex = bx - ax
    const ey = by - ay
    const wx = px - ax
    const wy = py - ay
    const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, Math.hypot(wx - ex * h, wy - ey * h))
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside ? -d : d
}
/** an ellipse's (approximate) signed distance */
const ellSd = (x: number, y: number, ra: number, rb: number) => (Math.hypot(x / ra, y / rb) - 1) * Math.min(ra, rb)

// ── the hair ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** where each braid leaves the head (behind the ear); the strands run toward it (the paint uses it) */
export const D_BUNCH = { x: -0.07, y: 1.49, z: 0.165 }
/** the hair: a cap round the cranium and the back of the head down to the nape, open over the face in an arch from
 * the parting down to the temples, its lower edge running from in front of the ears (tucked round them) to the nape */
function hairPart(): Part {
  const cap = ellipsoid('cap', [0.012, 1.58, 0], [0.19, 0.197, 0.195], 0)
  const nape = ellipsoid('nape', [-0.075, 1.475, 0], [0.12, 0.1, 0.15], 0.05)
  const U = fieldOf([cap, nape])
  const win = ellipsoid('face', [0.205, 1.44, 0], [0.2, 0.235, 0.148], 0)
  const ears = SIDES.map((s) => ellipsoid('ear', [0.0, 1.495, s * 0.18], [0.042, 0.052, 0.05], 0))
  return {
    name: 'hair',
    k: 0,
    bc: [0.0, 1.57, 0],
    br: 0.23,
    dist: (x, y, z) =>
      // soft edges (smax): a hard crease meshes into stairs
      smax(smax(smax(U(x, y, z), -win.dist(x, y, z), 0.006), (1.405 + 0.5 * Math.max(0, x + 0.1) - y) * 0.9, 0.01), -Math.min(ears[0]!.dist(x, y, z), ears[1]!.dist(x, y, z)), 0.008),
    info: NO_INFO,
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** a field meshed over a box (the pieces here are thin shells round the head; a bounding sphere would waste a cube) */
const boxMesh = (f: Field, lo: V3, hi: V3, h: number) => surfaceNets(f, lo, hi, h)
/** thinned harder than Kit's own pass (rigid pieces: safe to thin before weighting) */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.5 } })
  if (out !== geo) geo.dispose()
  return out
}
/** thin tubes kept as they are (Kit thins only meshes without uvs) */
function fine(paths: V3[][], r: number) {
  const g = strands(paths, r)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}
const part = (name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number): Part => ({ name, k: 0, bc, br, dist, info: NO_INFO })
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * A ribbon bow at c, facing `out`: a knot, two loops of ribbon (hoops, the ribbon's width along `out`) tilted a little
 * up, and two tails hanging down and out with their ends cut in a V. `w` the ribbon's width, `L` a loop's length, `T` a
 * tail's. Built as thin box sections (see boxStrip), a few hundred triangles.
 */
function bow(c: V3, out: V3, w: number, L: number, T: number, splay = 0.35, hug = 0): THREE.BufferGeometry {
  const up = norm(add([0, 1, 0], out, -out[1]))
  const ac = norm(cross(up, out))
  const TH = 0.0024
  const geos: THREE.BufferGeometry[] = []
  const knot = new THREE.SphereGeometry(1, 10, 8)
  knot.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...ac), new THREE.Vector3(...up), new THREE.Vector3(...out)).multiply(new THREE.Matrix4().makeScale(w * 0.52, w * 0.6, w * 0.42)).setPosition(...c))
  geos.push(knot)
  for (const s of [1, -1]) {
    // a loop: an oval hoop round o, its inner end in the knot
    const dir = norm(add(scale(ac, s), up, 0.28))
    const lu = norm(cross(out, dir))
    const o = add(c, dir, L * 0.5)
    const rows: V3[][] = []
    const N = 18
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      // an oval pinched toward the knot (narrower on the inner end)
      const pinch = 0.75 + 0.25 * Math.cos(a)
      const p = add(add(o, dir, Math.cos(a) * L * 0.5), lu, Math.sin(a) * L * 0.3 * pinch)
      const nIn = norm(add(scale(dir, Math.cos(a) / (L * 0.5)), lu, Math.sin(a) / (L * 0.3 * pinch)))
      rows.push(section(p, out, nIn, w * 0.5, -TH / 2, TH / 2))
    }
    geos.push(boxStrip(rows, true))
    // a tail, in two halves so its end is notched in a V
    const td = norm(add(add(scale(up, -1), ac, s * splay), out, -hug))
    const tn = norm(cross(td, out))
    for (const half of [1, -1]) {
      const rows: V3[][] = []
      for (let i = 0; i <= 4; i++) {
        const t = (i / 4) * T
        const hw = w * 0.42 * (1 + 0.25 * (t / T))
        // the outer edge runs the full length, the middle stops short: a V
        const tIn = Math.min(t, T - 0.4 * w)
        const pIn = add(c, td, tIn)
        const pOut = add(add(c, td, t), tn, half * hw)
        rows.push([add(pIn, out, -TH / 2), add(pOut, out, -TH / 2), add(pOut, out, TH / 2), add(pIn, out, TH / 2)])
      }
      geos.push(boxStrip(rows, false))
    }
  }
  return withUv(mergeGeos(geos))
}

/** a box section at p: `half` either side along `ac`, from `lo` to `hi` along `n` */
function section(p: V3, ac: V3, n: V3, half: number, lo: number, hi: number): V3[] {
  return [add(add(p, ac, -half), n, lo), add(add(p, ac, half), n, lo), add(add(p, ac, half), n, hi), add(add(p, ac, -half), n, hi)]
}

/**
 * A thin band through rows of four corners (a box section per row, corners going round): four faces along it, the
 * ends capped (or joined round when `closed`), wound to face out; smooth normals.
 */
function boxStrip(rows: V3[][], closed: boolean): THREE.BufferGeometry {
  const pos = rows.flat().flat()
  const idx: number[] = []
  const n = rows.length
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i++) {
    const j = (i + 1) % n
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k
      const b = i * 4 + ((k + 1) % 4)
      const a2 = j * 4 + k
      const b2 = j * 4 + ((k + 1) % 4)
      idx.push(a, b2, b, a, a2, b2)
    }
  }
  if (!closed) {
    const e = (n - 1) * 4
    idx.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3)
  }
  // wound outward: the first face's triangle must point away from the section's middle
  const P = (i: number): V3 => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!]
  const mid = scale(add(add(P(0), P(1)), add(P(2), P(3))), 0.25)
  const [a, b, c] = [idx[0]!, idx[1]!, idx[2]!]
  const fc = scale(add(add(P(a), P(b)), P(c)), 1 / 3)
  if (dot(cross(sub(P(b), P(a)), sub(P(c), P(a))), sub(fc, add(mid, sub(P(4), P(0)), 0.5))) < 0)
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** with a (dummy) uv, so Kit leaves a hand-built mesh as it is */
function withUv(g: THREE.BufferGeometry) {
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

// ── the head ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const HEAD: MariposaHead = {
  name: 'Antifaz · her face, a monarch eye-mask',
  build(K) {
    /** every piece is built at design size and grown about the chin (the paint undoes it: see D_GROW) */
    const put = (key: string, geo: THREE.BufferGeometry, bone = 'head') => K.rigid(key, geo.applyMatrix4(GROW), bone)
    const { cx, R } = D_FACE
    const face = faceParts()
    const plain = fieldOf(face)
    // a button nose and small ears, part of the face
    const nose = hitSurface(plain, [0.5, 1.472, 0], [-1, 0, 0])
    face.push(ellipsoid('nose', add(nose.p, [-0.003, 0, 0]), [0.017, 0.015, 0.019], 0.012))
    for (const s of SIDES) {
      const c: V3 = [-0.004, 1.5, s * 0.166]
      const ear = ellipsoid('ear', c, [0.03, 0.041, 0.03], 0.014, [norm([1, 0.25, 0]), norm([-0.25, 1, 0]), [0, 0, 1]])
      face.push(squashed(ear, c, [0, 0, 1], 0.62, { lateral: [1, 0, 0], amount: 5 * s }))
    }
    put('dFace', lean(boxMesh(fieldOf(face), [-0.17, 1.33, -0.21], [0.23, 1.77, 0.21], 0.005), 0.0022))

    // the hair: the cap, with the parting carved down the middle from the brow to the nape
    const hair = hairPart()
    const parting = part('parting', [0, 1.6, 0], 0.3, (x, y, z) => Math.max(Math.abs(z) - 0.0032, 1.47 - y))
    put('dHair', lean(boxMesh(fieldWith([hair], [parting], 0.007), [-0.22, 1.36, -0.22], [0.22, 1.8, 0.22], 0.005), 0.0036))
    /** what the mask, ribbon and band lie on: the face and the hair, blended smooth over the hairline (so the mask
     * doesn't step where the hair starts) */
    const faceF = fieldOf(face)
    const U: Field = (x, y, z) => smin(faceF(x, y, z), hair.dist(x, y, z), 0.028)

    // two braids from behind the ears, hanging down and out: lobes alternating side to side, a tuft at the end, an
    // orange bow on the front near the end
    const braid: Part[] = []
    const bows: THREE.BufferGeometry[] = []
    for (const s of SIDES) {
      const B = D_BUNCH
      const path: V3[] = [[B.x + 0.012, B.y + 0.012, s * (B.z - 0.012)], [B.x + 0.01, B.y - 0.04, s * (B.z + 0.035)], [B.x + 0.022, B.y - 0.1, s * (B.z + 0.062)], [B.x + 0.032, B.y - 0.15, s * (B.z + 0.072)]]
      let prev = path[0]!
      let n = 0
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!
        const b = path[i]!
        const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.022)
        for (let k = 1; k <= steps; k++) {
          const p = lerp3(a, b, k / steps)
          const dir = norm(sub(p, prev))
          const lr = n++ % 2 ? 1 : -1
          const sd = norm(cross(dir, [1, 0, 0]))
          const r = 0.024 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
          const c = add(p, sd, lr * 0.0075)
          braid.push({ ...squashed(ellipsoid('lobe', c, [r, r * 1.05, r], 0.006, [sd, dir, norm(cross(sd, dir))]), c, dir, 0.78), k: 0.006 })
          prev = p
        }
      }
      const end = path[path.length - 1]!
      const dir = norm(sub(end, path[path.length - 2]!))
      braid.push(tube('tuft', [add(end, dir, -0.01), add(end, dir, 0.038)], [0.017, 0.005], 0.01))
      // the bow: on the braid's front (+x), tied 0.03 above the tip
      const tie = add(end, dir, -0.03)
      braid.push(ellipsoid('wrap', tie, [0.02, 0.02, 0.02], 0.005))
      let out = norm(cross(dir, [0, 0, 1]))
      if (out[0] < 0) out = scale(out, -1)
      bows.push(bow(add(tie, out, 0.021), out, 0.019, 0.042, 0.048))
    }
    put('dBraid', lean(fieldMesh(braid, 0.0042), 0.0042))
    put('dBow', withUv(mergeGeos(bows)))

    // ── the antifaz ──────────────────────────────────────────────────────────────────────────────────────────────
    const M = D_MASK
    const E = D_FACE.eye
    const outline = spline(FORE, 8, true).map(([x, s]) => maskPlane(x, s))
    const maskF: Field = (x, y, z) => {
      const f = U(x, y, z)
      const shell = Math.abs(f - (M.gap + M.th / 2)) - M.th / 2
      if (shell > 0.012 || x < cx) return Math.max(shell, 0.004)
      const u = Math.atan2(z, x - cx) * R
      const a = Math.abs(u) - M.bodyW
      const b = y - M.rootY
      const wings = Math.min(polySd(outline, a, b), ellSd(u, b - M.body.b, M.body.ra, M.body.rb))
      const hole = ellSd(Math.abs(u) - E.u, y - E.y, M.hole.ru, M.hole.ry)
      // rounded rims (smax): a hard crease meshes into stairs
      return smax(smax(shell, wings, 0.003), -hole, 0.003)
    }
    put('dMask', lean(boxMesh(maskF, [0.02, 1.42, -0.215], [0.235, 1.7, 0.215], 0.0021), 0.0028))

    // the ribbon: a flat strip on the hair, from under the mask's tips round the back, a bow at the back
    const RY = 1.614
    const th0 = (0.19 + M.bodyW) / R
    put('dRibbon', strip(U, (t) => {
      const th = th0 + t * (Math.PI * 2 - 2 * th0)
      return { from: [cx + 0.5 * Math.cos(th), RY, 0.5 * Math.sin(th)], to: [cx, RY, 0] }
    }, 64, [0, 1, 0], 0.0068, 0.0012, 0.0042))
    const back = hitSurface(U, [-0.5, RY, 0], [1, 0, 0])
    put('dRibbon', bow(add(back.p, back.n, 0.01), back.n, 0.017, 0.048, 0.08, 0.3, 0.4))

    // ── the headband and antennae ────────────────────────────────────────────────────────────────────────────────
    const XB = 0.028
    put('dBand', strip(U, (t) => {
      const ps = (t * 2 - 1) * 1.72
      return { from: [XB, 1.575 + 0.5 * Math.cos(ps), 0.5 * Math.sin(ps)], to: [XB, 1.575, 0] }
    }, 40, [1, 0, 0], 0.0095, 0.0008, 0.0075))
    for (const s of SIDES) {
      const bone = `ant${s > 0 ? 'R' : 'L'}`
      const base: V3 = [0.03, 1.772, s * 0.05]
      const stalk: V3[] = [base, [0.032, 1.84, s * 0.066], [0.045, 1.9, s * 0.092], [0.068, 1.95, s * 0.118], [0.094, 1.978, s * 0.134]]
      put('dWire', fine([stalk], 0.0036), bone)
      // a small bead where it goes into the band
      const bead = new THREE.SphereGeometry(0.0085, 8, 6)
      bead.translate(base[0], base[1] + 0.012, base[2])
      put('dWire', bead, bone)
      const pom = new THREE.SphereGeometry(0.021, 12, 8)
      const tip = stalk[stalk.length - 1]!
      const td = norm(sub(tip, stalk[stalk.length - 2]!))
      const pc = add(tip, td, 0.014)
      pom.translate(pc[0], pc[1], pc[2])
      put('dPom', pom, bone)
    }
  },
}

/** parts meshed over their own bounds */
function fieldMesh(parts: Part[], h: number) {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br - 3 * h)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br + 3 * h)
    }
  return surfaceNets(fieldOf(parts), lo, hi, h)
}

/**
 * A flat band lying on a surface (a ribbon, a headband): at n samples t ∈ [0, 1] a ray `from` → `to` finds the
 * surface; the band runs `half` either side along `across` (kept square to the surface), from `lift` off it to
 * `lift + th`.
 */
function strip(f: Field, ray: (t: number) => { from: V3; to: V3 }, n: number, across: V3, half: number, lift: number, th: number) {
  const rows: V3[][] = []
  for (let i = 0; i <= n; i++) {
    const { from, to } = ray(i / n)
    const { p, n: nn } = hitSurface(f, from, sub(to, from), 0.6)
    rows.push(section(p, norm(add(across, nn, -dot(across, nn))), nn, half, lift, lift + th))
  }
  return withUv(boxStrip(rows, false))
}
