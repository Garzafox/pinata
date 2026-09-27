// PROTOTYPE — leaf chips: one small flat piece of a canopy's own paper (≤ 40 triangles), what drifts down off a tree
// when the wind takes it or an axe shakes it, so what falls reads as a piece of that canopy. Each is cut and coloured
// as its style's canopy is, for the kind (the palettes are the variants' own), with the style's material:
//   A  a snipped strip of crepe fringe, curled, crinkled across (variant A's fringe)
//   C  a crepe petal, cupped and curled, its frilled tip cut in the shader (variant C's pompoms)
//   D  a die-cut leaf in the kind's cut, folded down its midrib: the sabino's and the palo verde's are sprigs (variant D)
//   F  a torn-off wedge of honeycomb tissue, its cell lattice open on top (variant F)
// Laid on the ground (lowest point at y = 0), centred on the origin.
import * as THREE from 'three'
import type { TreeBuilt, TreeKind } from '../types'
import { fringeMaterial } from '../variants/a/kit'
import { petalMaterial } from '../variants/c/petals'
import { type Cut, Sheet, paperMaterial } from '../variants/d/sheet'
import { CombBuilder, fanProfile, tissueMaterial } from '../variants/f/honeycomb'
import { built, rng } from './kit'

export type ChipStyle = 'A' | 'C' | 'D' | 'F'
const col = (h: string) => new THREE.Color(h)

/** sets a geometry down on the ground, centred */
function settle(g: THREE.BufferGeometry) {
  g.computeBoundingBox()
  const b = g.boundingBox!
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  g.computeBoundingSphere()
  return g
}

// ── A: a crepe strip ───────────────────────────────────────────────────────────────────────────────────────────────

/** variant A's crepe rolls and strand sizes, per kind */
const STRIP: Record<TreeKind, { color: string; len: number; wid: number }> = {
  sabino: { color: '#6aa596', len: 0.5, wid: 0.15 },
  encino: { color: '#3c7a36', len: 0.34, wid: 0.11 },
  anacahuita: { color: '#98ab8d', len: 0.42, wid: 0.16 },
  paloVerde: { color: '#a8c35a', len: 0.3, wid: 0.065 },
}

function strip(kind: TreeKind) {
  const { color, len, wid } = STRIP[kind]
  const c = col(color)
  const pos: number[] = []
  const nor: number[] = []
  const cl: number[] = []
  const crk: number[] = []
  const idx: number[] = []
  const N = 5
  // along x, curled as crepe does once it's cut loose: the glued end flat, the strip arching up and over into a loose
  // curl at the tip, twisting a little about its length
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const a = t ** 1.6 * Math.PI * 0.95
    const r = len * 0.36
    pts.push(new THREE.Vector3(-len * 0.35 + Math.sin(a) * r + t * len * 0.3, (1 - Math.cos(a)) * r * 0.55, Math.sin(t * Math.PI) * len * 0.1))
  }
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const d = pts[Math.min(N, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize()
    const side = new THREE.Vector3(0, 0, 1).applyAxisAngle(d, (t - 0.3) * 0.7)
    const n = new THREE.Vector3().crossVectors(side, d).normalize()
    if (n.y < 0) n.negate()
    // the glued root dark, the cut tip light, as on the tree
    const b = 0.62 + t * 0.5
    const w = wid * (1 - 0.16 * t)
    for (const u of [-0.5, 0.5]) {
      // the tip snipped on the slant, as the fringe is cut
      const p = pts[i]!.clone().addScaledVector(side, w * u)
      if (i === N) p.addScaledVector(d, u * w * 0.9)
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
      cl.push(c.r * b, c.g * b, c.b * b)
      crk.push((t * len) / 0.028)
    }
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
  g.setAttribute('crinkle', new THREE.Float32BufferAttribute(crk, 1))
  g.setIndex(idx)
  return { geometry: settle(g), material: fringeMaterial() }
}

// ── C: a crepe petal ───────────────────────────────────────────────────────────────────────────────────────────────

/** variant C's pompom papers and petal sizes, per kind */
const PETAL: Record<TreeKind, { color: string; len: number; root: number; tip: number }> = {
  sabino: { color: '#6caa9b', len: 0.42, root: 0.07, tip: 0.16 },
  encino: { color: '#3f7540', len: 0.45, root: 0.1, tip: 0.32 },
  anacahuita: { color: '#95ab8c', len: 0.36, root: 0.06, tip: 0.28 },
  paloVerde: { color: '#ffe12e', len: 0.16, root: 0.03, tip: 0.08 },
}

function petal(kind: TreeKind) {
  const { color, len, root, tip } = PETAL[kind]
  const c = col(color)
  const pos: number[] = []
  const nor: number[] = []
  const cl: number[] = []
  const pet: number[] = []
  const out: number[] = []
  const idx: number[] = []
  const U = [-0.5, 0, 0.5]
  const V = [0, 0.3, 0.55, 0.78, 1]
  // cupped across (the edges rise), curled along (the tip lifts): a petal fallen face up
  const at = (u: number, v: number) => {
    const w = root + (tip - root) * v
    return new THREE.Vector3((v - 0.5) * len, 0.9 * w * u * u + len * 0.16 * v * v - len * 0.03 * Math.sin(v * Math.PI), u * w)
  }
  const e = 0.01
  for (const v of V)
    for (const u of U) {
      const p = at(u, v)
      const du = at(u + e, v).sub(at(u - e, v))
      const dv = at(u, v + e).sub(at(u, v - e))
      const n = new THREE.Vector3().crossVectors(dv, du).normalize()
      if (n.y < 0) n.negate()
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
      const sh = 0.42 + 0.58 * Math.min(1, v / 0.3)
      cl.push(c.r * sh, c.g * sh, c.b * sh)
      pet.push(u, v, 0.37)
      out.push(0, 1, 0)
    }
  for (let j = 0; j < V.length - 1; j++)
    for (let i = 0; i < U.length - 1; i++) {
      const a = j * U.length + i
      idx.push(a, a + 1, a + U.length + 1, a, a + U.length + 1, a + U.length)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
  g.setAttribute('petal', new THREE.Float32BufferAttribute(pet, 3))
  g.setAttribute('petalOut', new THREE.Float32BufferAttribute(out, 3))
  g.setIndex(idx)
  return { geometry: settle(g), material: petalMaterial() }
}

// ── D: a die-cut leaf ──────────────────────────────────────────────────────────────────────────────────────────────

/** variant D's cuts */
const OVAL: Cut = [
  [0.28, 0.95],
  [0.66, 0.72],
]
const ROUND: Cut = [
  [0.16, 0.78],
  [0.45, 1],
  [0.8, 0.72],
]

function dieCut(kind: TreeKind) {
  const sheet = new Sheet()
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
  // stalk at the origin, pointing +x, face up, folded down its midrib
  const b = V(0, 0.02, 0)
  const d = V(1, 0.06, 0).normalize()
  const s = V(0, 0, 1)
  const n = V().crossVectors(s, d).normalize()
  const three = (c: string, light: string, k: number) => {
    const body = col(c)
    return [body.clone().multiplyScalar(0.62), body, body.clone().lerp(col(light), k)] as const
  }
  if (kind === 'encino') {
    const [base, body, tip] = three('#3a7c3d', '#7fb35a', 0.25)
    sheet.leaf(b, d, s, n, 0.36, 0.36 * 0.3, 0.35, OVAL, base, body, tip)
  } else if (kind === 'anacahuita') {
    const [base, body, tip] = three('#86a57f', '#c9d6bf', 0.3)
    sheet.leaf(b, d, s, n, 0.46, 0.46 * 0.38, 0.22, ROUND, base, body, tip)
  } else if (kind === 'sabino') {
    // a needle spray, its midrib bowed up off the ground at the middle
    const [base, body, tip] = three('#6f9f8e', '#b7d6bf', 0.35)
    sheet.spray(b, d, s, n, 0.62, 0.62 * 0.26, -0.06, 4, base, body, tip)
  } else {
    // a sprig of tiny leaflets
    const [base, body, tip] = three('#b3d160', '#dfe98a', 0.4)
    sheet.spray(b, d, s, n, 0.42, 0.1, -0.04, 4, base, body, tip)
  }
  return { geometry: settle(sheet.geometry()), material: paperMaterial() }
}

// ── F: a honeycomb shred ───────────────────────────────────────────────────────────────────────────────────────────

/** variant F's tissue, per kind */
const TISSUE: Record<TreeKind, { colors: string[]; r: number }> = {
  sabino: { colors: ['#5d9c90', '#4f8c86', '#6fac9c'], r: 0.2 },
  encino: { colors: ['#2f5f2e', '#3a6d35', '#46793c'], r: 0.2 },
  anacahuita: { colors: ['#9db59a', '#8ba888', '#b0c4aa'], r: 0.18 },
  paloVerde: { colors: ['#f5cf1d', '#f9dc3e', '#f0bd12'], r: 0.14 },
}

function shred(kind: TreeKind) {
  const { colors, r } = TISSUE[kind]
  const comb = new CombBuilder()
  // a chunk torn from a ball: a few sheets still glued together, fanned open a little round a spine lying along x, so
  // the cells face up; lying on its side, the spine on the ground
  comb.add({
    origin: [0, 0, 0],
    axis: [1, 0, 0],
    ref: [0, 0.6, -0.8],
    profile: fanProfile(r * 0.5, r * 1.1, 2),
    arc: [0, 1.25],
    sheets: 4,
    // quads, not wedges: each cell a tube open to the spine, as the canopy's read up close
    wedge: false,
    colors: colors.map(col),
    deep: 0.3,
    rand: rng(7),
  })
  return { geometry: settle(comb.geometry()), material: tissueMaterial() }
}

const CHIP: Record<ChipStyle, (kind: TreeKind) => { geometry: THREE.BufferGeometry; material: THREE.Material }> = { A: strip, C: petal, D: dieCut, F: shred }

/** One leaf chip of a style's canopy for the kind, lying on the ground, to be drawn instanced. */
export function leafChip(style: ChipStyle, kind: TreeKind): TreeBuilt {
  return built([CHIP[style](kind)])
}
