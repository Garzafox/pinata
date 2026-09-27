// PROTOTYPE — garden trees, variant B: each tree is a piñata. A papier-mâché body (one smooth implicit shape of blended
// tubes and ellipsoids), wrapped the way a piñata maker wraps one: rows of fringed papel de china glued on in bands from
// the bottom up, each row's fringe falling over the glued edge of the one below, the shades alternating row by row. The
// trunk and limbs are wrapped the same way in browns (or palo verde's green bark), like a piñata's legs. The rows follow
// each kind's silhouette: the sabino's tall drooping column (long, hanging fringe), the encino's broad dome on a thick
// trunk, the anacahuita's round grey-green bush with white paper flowers pinned on, and palo verde's thin green-banded
// zig-zag limbs carrying small puffs of yellow-green and yellow rows.
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, fieldOf, surfaceNets, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { sampleSurface, seeded } from '../../paper/flaps'
import type { TreeBuilt, TreeKind, TreeVariant } from '../types'
import { tissueMaterial } from './b/tissue'
import { type Wrap, axisLength, newStrips, stripGeometry, wrapRows } from './b/wrap'

type WrapPlan = Omit<Wrap, 'field' | 'seed' | 'from' | 'to'> & {
  parts: Part[]
  /** the body's colour under this part's paper (seen through the cuts) */
  body: string
  from?: number
  to?: number
}

interface Plan {
  wraps: WrapPlan[]
  box: [V3, V3]
  h: number
  slit: number
  flutter: number
  flowers?: { count: number; above: number; out: number }
}

const E = ellipsoid
const BARK = ['#7a4b2a', '#8b5a33', '#6b4024']

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): Plan {
  const trunk = tube('trunk', [[0, -0.1, 0], [0.04, 1.2, 0.02], [0.1, 2.6, 0.05], [0.12, 3.8, 0.05]], [0.62, 0.46, 0.4, 0.3], 0)
  // the buttresses: ridges flaring out at the foot, so the rows there go in and out like a fluted column
  const roots = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = i * 1.047 + 0.3
    return tube(`root${i}`, [[Math.cos(a) * 1.0, -0.1, Math.sin(a) * 1.0], [Math.cos(a) * 0.3, 1.1, Math.sin(a) * 0.3]], [0.2, 0.1], 0.28)
  })
  const crown: Part[] = [
    E('c0', [0.1, 3.9, 0], [1.75, 1.2, 1.7], 0.6),
    E('c1', [0.15, 5.2, 0.05], [1.95, 1.3, 1.85], 0.6),
    E('c2', [0.1, 6.5, 0], [1.7, 1.3, 1.6], 0.6),
    E('c3', [0.05, 7.8, 0.05], [1.2, 1.0, 1.15], 0.6),
    E('c4', [0.02, 8.55, 0.02], [0.6, 0.45, 0.6], 0.4),
  ]
  // drooping sprays round the column: lobes that bulge, so the rows hang off their undersides
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.5
    const y = 3.6 + (i % 5) * 0.95
    const r = y > 6.5 ? 1.35 : 1.7
    crown.push(E(`spray${i}`, [Math.cos(a) * r + 0.1, y, Math.sin(a) * r], [0.85, 0.7, 0.85], 0.5))
  }
  const blue = ['#3f8a7c', '#4d9a8a', '#357869']
  return {
    wraps: [
      { parts: [trunk, ...roots], body: '#5e3a20', axis: [[0, 0, 0], [0.04, 1.2, 0.02], [0.1, 2.6, 0.05], [0.12, 3.8, 0.05]], rMax: 1.5, from: 0.26, to: 3.6, pitch: 0.17, drop: 0.3, cut: 0.62, flare: 0.25, hang: 0.3, seg: 0.28, palette: BARK },
      {
        parts: crown,
        body: '#2c6259',
        axis: [[0.1, 2.6, 0], [0.05, 9.2, 0.02]],
        rMax: 3.2,
        from: 0.2,
        pitch: 0.24,
        // the lowest rows hang long, the sabino's weeping skirt
        drop: (t) => 0.5 + Math.max(0, 0.3 - t) * 1.6,
        cut: 0.74,
        flare: 0.16,
        hang: 0.85,
        seg: 0.3,
        palette: blue,
      },
    ],
    box: [[-2.8, -0.12, -2.8], [2.9, 9.1, 2.8]],
    h: 0.13,
    slit: 0.028,
    flutter: 0.035,
  }
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): Plan {
  const trunkAxis: V3[] = [[0, -0.1, 0], [0.06, 0.8, 0.02], [0.02, 1.5, 0.05]]
  const trunk = tube('trunk', trunkAxis, [0.5, 0.4, 0.36], 0)
  const roots = [0, 1, 2, 3].map((i) => {
    const a = i * 1.57 + 0.6
    return tube(`root${i}`, [[Math.cos(a) * 0.72, -0.1, Math.sin(a) * 0.72], [Math.cos(a) * 0.2, 0.7, Math.sin(a) * 0.2]], [0.17, 0.08], 0.2)
  })
  // the trunk splits into a few thick, crooked limbs
  const limbAxes: V3[][] = [
    [[0.02, 1.35, 0.05], [0.7, 2.0, 0.15], [0.95, 2.6, 0.5], [1.55, 3.2, 0.55]],
    [[0.02, 1.35, 0.05], [-0.55, 2.0, -0.2], [-0.8, 2.7, -0.7], [-1.45, 3.2, -0.8]],
    [[0.02, 1.4, 0.05], [0.2, 2.1, 0.6], [-0.2, 2.8, 1.0], [-0.3, 3.3, 1.35]],
    [[0.02, 1.4, 0.05], [-0.1, 2.3, -0.3], [0.35, 3.0, -0.7], [0.4, 3.5, -1.2]],
  ]
  const limbs = limbAxes.map((ax, i) => tube(`limb${i}`, ax, [0.27, 0.21, 0.16, 0.12], 0.22))
  const crown: Part[] = [
    E('c0', [0, 4.0, 0], [2.6, 1.25, 2.45], 0.55),
    E('c1', [1.8, 3.55, 0.5], [1.3, 1.05, 1.25], 0.55),
    E('c2', [-1.7, 3.95, -0.55], [1.3, 1.0, 1.3], 0.55),
    E('c3', [0.45, 3.6, -1.75], [1.25, 1.05, 1.15], 0.55),
    E('c4', [-0.6, 4.0, 1.7], [1.25, 0.95, 1.2], 0.55),
    E('c5', [0.15, 4.95, 0.05], [1.75, 1.0, 1.65], 0.55),
    E('c6', [1.1, 4.6, -0.9], [1.0, 0.8, 0.95], 0.5),
    E('c7', [-1.0, 4.65, 0.8], [1.0, 0.8, 1.0], 0.5),
  ]
  const greens = ['#2e6a34', '#3b7d3f', '#27592c']
  return {
    wraps: [
      { parts: [trunk, ...roots], body: '#553520', axis: [[0, 0, 0], [0.06, 0.8, 0.02], [0.02, 1.6, 0.05]], rMax: 1.2, from: 0.24, to: 1.5, pitch: 0.15, drop: 0.28, cut: 0.62, flare: 0.25, hang: 0.3, seg: 0.24, palette: BARK },
      ...limbs.map((l, i): WrapPlan => ({ parts: [l], body: '#553520', axis: limbAxes[i]!, rMax: 0.6, from: 0.2, pitch: 0.15, drop: 0.24, cut: 0.6, flare: 0.3, hang: 0.2, seg: 0.2, palette: BARK, flat: true })),
      { parts: crown, body: '#1f4a24', axis: [[0, 2.3, 0], [0.1, 6.1, 0.05]], rMax: 3.8, from: 0.15, pitch: 0.2, drop: 0.36, cut: 0.7, flare: 0.3, hang: 0.45, seg: 0.32, palette: greens },
    ],
    box: [[-3.7, -0.12, -3.4], [3.7, 6.1, 3.4]],
    h: 0.13,
    slit: 0.04,
    flutter: 0.03,
  }
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): Plan {
  const base = tube('base', [[0, -0.1, 0], [0.03, 0.45, 0]], [0.22, 0.18], 0)
  const stemAxes: V3[][] = [
    [[0.03, 0.4, 0], [0.3, 0.9, 0.15], [0.45, 1.5, 0.25]],
    [[0.03, 0.4, 0], [-0.25, 0.95, -0.05], [-0.45, 1.55, -0.1]],
    [[0.03, 0.4, 0], [0.1, 1.0, -0.3], [0.05, 1.6, -0.5]],
  ]
  const stems = stemAxes.map((ax, i) => tube(`stem${i}`, ax, [0.14, 0.11, 0.08], 0.14))
  const crown: Part[] = [
    E('c0', [0, 2.5, 0], [1.6, 1.25, 1.5], 0.45),
    E('c1', [0.95, 2.3, 0.4], [0.9, 0.8, 0.9], 0.45),
    E('c2', [-0.95, 2.4, -0.3], [0.9, 0.8, 0.9], 0.45),
    E('c3', [0.2, 2.35, -0.95], [0.85, 0.8, 0.85], 0.45),
    E('c4', [-0.3, 2.3, 0.95], [0.9, 0.8, 0.85], 0.45),
    E('c5', [0.05, 3.35, 0], [1.0, 0.62, 0.95], 0.45),
  ]
  const grey = ['#8a9e7c', '#9cb08d', '#7a8f6d']
  return {
    wraps: [
      { parts: [base], body: '#5a4030', axis: [[0, 0, 0], [0.03, 0.5, 0]], rMax: 0.6, from: 0.2, to: 0.45, pitch: 0.13, drop: 0.22, cut: 0.6, flare: 0.25, hang: 0.3, seg: 0.2, palette: ['#6e5845', '#7d6650'], flat: true },
      ...stems.map((l, i): WrapPlan => ({ parts: [l], body: '#5a4030', axis: stemAxes[i]!, rMax: 0.45, from: 0.15, pitch: 0.13, drop: 0.2, cut: 0.6, flare: 0.25, hang: 0.2, seg: 0.18, palette: ['#6e5845', '#7d6650', '#5f4a39'], flat: true })),
      { parts: crown, body: '#5d6e52', axis: [[0, 1.2, 0], [0.03, 4.02, 0]], rMax: 2.6, from: 0.12, pitch: 0.2, drop: 0.36, cut: 0.7, flare: 0.34, hang: 0.4, seg: 0.27, palette: grey },
    ],
    box: [[-2.2, -0.12, -2.1], [2.2, 4.05, 2.1]],
    h: 0.1,
    slit: 0.06,
    flutter: 0.03,
    flowers: { count: 46, above: 1.5, out: 0.05 },
  }
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

function paloVerde(): Plan {
  const trunkAxis: V3[] = [[0, -0.1, 0], [0.22, 0.9, 0.05], [-0.05, 1.7, 0.1]]
  const trunk = tube('trunk', trunkAxis, [0.2, 0.15, 0.13], 0)
  const limbAxes: V3[][] = [
    [[-0.05, 1.65, 0.1], [0.6, 2.35, 0.3], [0.45, 3.1, 0.5], [1.25, 3.8, 0.6]],
    [[-0.05, 1.65, 0.1], [-0.7, 2.25, -0.05], [-0.55, 2.95, -0.4], [-1.35, 3.55, -0.55]],
    [[-0.05, 1.7, 0.1], [0.15, 2.6, -0.5], [-0.3, 3.35, -0.8], [0.1, 4.05, -1.05]],
    [[-0.05, 1.7, 0.1], [-0.15, 2.65, 0.65], [0.3, 3.5, 0.85], [-0.05, 4.2, 1.0]],
    [[0.2, 0.95, 0.05], [0.85, 1.45, -0.25], [1.1, 2.05, -0.2], [1.75, 2.45, -0.35]],
  ]
  const limbs = limbAxes.map((ax, i) => tube(`limb${i}`, ax, [0.11, 0.085, 0.065, 0.05], 0.1))
  // small puffs of foliage on the limbs' ends and bends, with sky between them
  const puffs: [V3, V3][] = [
    [[1.35, 4.02, 0.62], [0.58, 0.4, 0.54]],
    [[-1.45, 3.78, -0.58], [0.56, 0.4, 0.52]],
    [[0.12, 4.38, -1.12], [0.54, 0.4, 0.5]],
    [[-0.08, 4.58, 1.02], [0.52, 0.38, 0.5]],
    [[1.85, 2.66, -0.38], [0.5, 0.36, 0.46]],
    [[0.5, 3.2, 0.52], [0.36, 0.28, 0.34]],
    [[-0.62, 3.05, -0.44], [0.34, 0.27, 0.33]],
    [[0.32, 3.72, 0.92], [0.32, 0.26, 0.3]],
  ]
  const bark = ['#78a948', '#88b954', '#6a9a3e']
  const leaf = ['#b4cc48', '#f0cf2a', '#a6c03e', '#e8c420']
  return {
    wraps: [
      { parts: [trunk], body: '#557a30', axis: [[0, 0, 0], [0.22, 0.9, 0.05], [-0.05, 1.7, 0.1]], rMax: 0.5, from: 0.2, pitch: 0.12, drop: 0.2, cut: 0.55, flare: 0.22, hang: 0.2, seg: 0.16, palette: bark, flat: true },
      ...limbs.map((l, i): WrapPlan => ({ parts: [l], body: '#557a30', axis: limbAxes[i]!, rMax: 0.35, from: 0.12, pitch: 0.14, drop: 0.16, cut: 0.55, flare: 0.16, hang: 0.1, seg: 0.13, palette: bark, flat: true })),
      ...puffs.map(([c, r], i): WrapPlan => ({
        parts: [E(`puff${i}`, c, r, 0)],
        body: '#86a032',
        axis: [[c[0], c[1] - r[1] - 0.02, c[2]], [c[0], c[1] + r[1] + 0.02, c[2]]],
        rMax: Math.max(r[0], r[2]) + 0.2,
        from: 0.08,
        pitch: 0.11,
        drop: 0.2,
        cut: 0.7,
        flare: 0.45,
        hang: 0.35,
        seg: 0.18,
        palette: leaf,
        flat: true,
      })),
    ],
    box: [[-2.4, -0.12, -1.9], [2.7, 5.1, 1.9]],
    h: 0.07,
    slit: 0.03,
    flutter: 0.03,
  }
}

const PLANS: Record<TreeKind, () => Plan> = { sabino, encino, anacahuita, paloVerde }

// ── building ───────────────────────────────────────────────────────────────────────────────────────────────────────

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

/** the papier-mâché body, tinted part by part (it shows only through the fringe's cuts and under the crown) */
function body(plan: Plan, core: Field, fields: Field[]) {
  // sunk a little under the paper, so the simplified body never pokes through a glued strip
  const fine = surfaceNets((x, y, z) => core(x, y, z) + 0.05, plan.box[0], plan.box[1], plan.h)
  const geo = simplifyMesh(fine, { error: 0.045, weights: { normal: 2 } })
  const pos = geo.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const tints = plan.wraps.map((w) => new THREE.Color(w.body))
  for (let v = 0; v < pos.count; v++) {
    let best = 0
    let d = Infinity
    fields.forEach((f, i) => {
      const e = f(pos.getX(v), pos.getY(v), pos.getZ(v))
      if (e < d) {
        d = e
        best = i
      }
    })
    const c = tints[best]!
    col.set([c.r, c.g, c.b], v * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return { geo, fine }
}

/** white paper trumpets with yellow throats, pinned on over the fringe */
function flowers(fine: THREE.BufferGeometry, spec: NonNullable<Plan['flowers']>) {
  const rand = seeded(11)
  const spots = sampleSurface(fine, 6, rand).filter(({ p, n }) => p[1] > spec.above && n[1] > -0.35 && n[1] < 0.8)
  // spread them out: skip any too near one already pinned
  const picked: { p: V3; n: V3 }[] = []
  for (const s of spots) {
    if (picked.length >= spec.count) break
    if (picked.every((q) => Math.hypot(q.p[0] - s.p[0], q.p[1] - s.p[1], q.p[2] - s.p[2]) > 0.42)) picked.push(s)
  }
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const white = new THREE.Color('#f7f3e6')
  const cream = new THREE.Color('#ece3c6')
  const yellow = new THREE.Color('#f2c230')
  const n = new THREE.Vector3()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const c = new THREE.Vector3()
  const push = (p: THREE.Vector3, k: THREE.Color) => {
    pos.push(p.x, p.y, p.z)
    col.push(k.r, k.g, k.b)
    return pos.length / 3 - 1
  }
  for (const { p, n: nn } of picked) {
    // tipped a little up and out, as if pinned into the paper
    n.set(nn[0], nn[1] + 0.35, nn[2]).normalize()
    e1.set(0, 1, 0).cross(n)
    if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0)
    e1.normalize()
    e2.crossVectors(n, e1)
    c.set(...p).addScaledVector(n, spec.out + 0.05)
    const size = 0.85 + rand() * 0.35
    const spin = rand() * Math.PI
    const at = (a: number, rad: number, h: number) =>
      c.clone().addScaledVector(e1, Math.cos(a) * rad * size).addScaledVector(e2, Math.sin(a) * rad * size).addScaledVector(n, h * size)
    // the throat: a shallow yellow cone
    const mid = push(c.clone().addScaledVector(n, 0.005), yellow)
    const rim: number[] = []
    for (let i = 0; i < 5; i++) rim.push(push(at(spin + (i * Math.PI * 2) / 5, 0.04, 0.04), yellow))
    for (let i = 0; i < 5; i++) idx.push(mid, rim[i]!, rim[(i + 1) % 5]!)
    // five petals flaring open from the rim
    for (let i = 0; i < 5; i++) {
      const a = spin + (i * Math.PI * 2) / 5 + Math.PI / 5
      const b0 = push(at(a - 0.55, 0.045, 0.04), cream)
      const b1 = push(at(a + 0.55, 0.045, 0.04), cream)
      const t1 = push(at(a + 0.42, 0.15, 0.085), white)
      const t0 = push(at(a - 0.42, 0.15, 0.085), white)
      const tip = push(at(a, 0.165, 0.09), white)
      idx.push(b0, b1, t1, b0, t1, t0, t0, t1, tip)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function build(kind: TreeKind): TreeBuilt {
  const plan = PLANS[kind]()
  const fields = plan.wraps.map((w) => fieldOf(w.parts))
  const core = fieldOf(plan.wraps.flatMap((w) => w.parts))
  const strips = newStrips()
  plan.wraps.forEach((w, i) => {
    const len = axisLength(w.axis)
    const wrap: Wrap = { ...w, field: fields[i]!, from: w.from ?? 0.15, to: w.to ?? len, seed: i + 1 }
    wrapRows(strips, wrap, core, fields.filter((_, j) => j !== i))
  })
  const paper = stripGeometry(strips)
  const { geo, fine } = body(plan, core, fields)
  const meshes: TreeBuilt['meshes'] = [
    { geometry: geo, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }) },
    { geometry: paper, material: tissueMaterial({ slit: plan.slit, flutter: plan.flutter }) },
  ]
  if (plan.flowers) {
    const fl = flowers(fine, plan.flowers)
    meshes.push({ geometry: fl, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }) })
  }
  return { meshes, triangles: meshes.reduce((n, m) => n + tris(m.geometry), 0) }
}

export default {
  name: 'Piñata de papel de china',
  blurb: 'a papier-mâché body wrapped bottom-up in rows of fringed tissue, shades alternating row by row, like a piñata',
  build,
} satisfies TreeVariant
