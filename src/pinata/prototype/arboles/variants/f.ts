// PROTOTYPE — garden trees, variant F: papel panal. Each crown is a cluster of Mexican fiesta honeycomb tissue pieces
// (balls, half-domes, teardrops, fans), their sheets fanned open round a spine so the ribbed, zig-zag cell lattice shows
// at every edge, set on tile-mosaic SDF limbs. See ./f/honeycomb.ts for the paper, ./f/limbs.ts for the wood.
//   sabino       a broad column of hanging blue-green teardrops and drooping fans round a stacked core, on a fluted,
//                buttressed trunk
//   encino       big dark-green half-domes spread wide on a stout trunk that splits into thick gnarled limbs
//   anacahuita   a round shrub of small grey-green balls starred with white paper trumpets, yellow in the throat
//   palo verde   small yellow and yellow-green puffs scattered airily over green zig-zag limbs
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, tube } from '../../paper/sdf'
import { seeded } from '../../paper/flaps'
import { HEIGHT, type TreeBuilt, type TreeKind, type TreeVariant } from '../types'
import { CombBuilder, ballProfile, bellProfile, dropProfile, lensProfile, fanProfile, norm, tissueMaterial } from './f/honeycomb'
import { cell, wood } from './f/limbs'

const pal = (...hexes: string[]) => hexes.map((h) => new THREE.Color(h))
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const horiz = (a: number, r = 1): V3 => [Math.cos(a) * r, 0, Math.sin(a) * r]
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
/** a direction tipped from `d` toward the horizontal direction at angle `a` by `t` (rad) */
const tip = (d: V3, a: number, t: number): V3 => norm(add(d, horiz(a), Math.tan(t)))

/** the wood (trunk), the honeycomb (canopy) and, if any, the paper flowers glued on it (flowers) */
function finish(comb: CombBuilder, woodPart: ReturnType<typeof wood>, blooms?: CombBuilder): TreeBuilt {
  const meshes: TreeBuilt['meshes'] = [
    { ...woodPart.mesh, part: 'trunk' },
    { geometry: comb.geometry(), material: tissueMaterial(), part: 'canopy' },
  ]
  if (blooms?.triangles) meshes.push({ geometry: blooms.geometry(), material: tissueMaterial(), part: 'flowers' })
  return { meshes, triangles: Math.round(woodPart.triangles + comb.triangles + (blooms?.triangles ?? 0)) }
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const H = HEIGHT.sabino
  const rand = seeded(11)
  const parts: Part[] = [tube('trunk', [[0, -0.2, 0], [0.04, 1.2, 0.02], [0.08, 2.6, 0], [0.04, 3.6, 0.04]], [0.6, 0.48, 0.4, 0.32], 0)]
  // flutes up the trunk and buttress roots flaring out over the ground
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3
    parts.push(tube('flute', [add([0, -0.1, 0], horiz(a, 0.56)), add([0, 1.3, 0], horiz(a, 0.44)), add([0, 2.9, 0], horiz(a, 0.3))], [0.2, 0.13, 0.07], 0.14))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5
    const reach = 1.1 + rand() * 0.4
    parts.push(tube('root', [add([0, 0.7, 0], horiz(a, 0.35)), add([0, 0.12, 0], horiz(a, reach * 0.7)), add([0, -0.06, 0], horiz(a, reach))], [0.3, 0.16, 0.07], 0.3))
  }
  // limbs up into the column
  const limbEnds: V3[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5
    const y = 4.1 + (i % 3) * 1.1
    const end = add([0, y, 0], horiz(a, 1.05))
    limbEnds.push(end)
    parts.push(tube('limb', [[0, 3.1 + (i % 3) * 0.2, 0], add([0, y - 0.5, 0], horiz(a, 0.55)), end], [0.2, 0.13, 0.08], 0.2))
  }
  parts.push(tube('limb', [[0.04, 3.4, 0.04], [0.1, 5.5, -0.05], [0, 7.0, 0]], [0.3, 0.18, 0.08], 0.15))
  const trunk = wood({
    parts,
    min: [-1.9, -0.2, -1.9],
    max: [1.9, 7.2, 1.9],
    h: 0.065,
    error: 0.05,
    colors: { bark: '#7b5543', bark2: '#5e3f33', bark3: '#94705a', groove: '#4a3129' },
    regionOf: ([x, y, z]) => {
      // fluted: dark in the grooves between the flutes, streaky up the ribs
      const a = Math.atan2(z, x)
      const g = Math.cos((a - 0.3) * 7)
      if (y < 3 && g < -0.55) return 'groove'
      const n = cell(Math.floor(a * 3), Math.floor(y / 0.35), 1)
      return n < 0.5 ? 'bark' : n < 0.8 ? 'bark2' : 'bark3'
    },
    vox: 0.07,
    tile: [0.14, 0.11],
  })

  const comb = new CombBuilder()
  const blue = pal('#5d9c90', '#4f8c86', '#6fac9c', '#3f7b77', '#82b9a6')
  // the column: honeycomb bells stacked up the trunk, each skirt drooping over the one below
  const bells = [
    { y: 3.3, r: 2.2, h: 2.3 },
    { y: 4.7, r: 2.2, h: 2.2 },
    { y: 6.0, r: 2.0, h: 2.1 },
    { y: 7.2, r: 1.65, h: H - 7.2 },
  ]
  bells.forEach((b, i) =>
    comb.add({ origin: [0, b.y, 0], axis: tip(UP, i * 2.3, 0.05), ref: [1, 0, 0], profile: bellProfile(b.r, b.h, 12), arc: [0, Math.PI * 2], sheets: 28, colors: blue, rand }),
  )
  // the drooping sprays: teardrops hung from each skirt's rim, and fans between them
  bells.forEach((b, bi) => {
    const n = 6 - bi
    for (let i = 0; i < n; i++) {
      const a = ((i + (bi % 2) * 0.5) / n) * Math.PI * 2 + bi * 0.7 + (rand() - 0.5) * 0.25
      comb.add({
        origin: add([0, b.y + 0.15, 0], horiz(a, b.r * 0.86)),
        axis: tip(DOWN, a, 0.12 + rand() * 0.1),
        ref: horiz(a),
        profile: dropProfile(0.4 + rand() * 0.08, 1.25 + rand() * 0.35, 8),
        arc: [0, Math.PI * 2],
        sheets: 12,
        colors: blue,
        wedge: false,
        rand,
      })
    }
    for (let i = 0; i < 2; i++) {
      const a = ((i + 0.5 + (bi % 2) * 0.5) / 2) * Math.PI * 2 + bi * 0.7 + 0.35
      comb.add({
        origin: add([0, b.y + 0.35, 0], horiz(a, b.r * 0.86)),
        axis: norm(add(horiz(a), UP, 0.45)),
        ref: horiz(a + Math.PI / 2),
        profile: fanProfile(0.75, 0.22, 2),
        arc: [0, Math.PI],
        sheets: 20,
        colors: blue,
        rand,
      })
    }
  })
  return finish(comb, trunk)
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = seeded(23)
  const parts: Part[] = [tube('trunk', [[0, -0.15, 0], [0.1, 0.9, 0.04], [0.02, 1.65, -0.05]], [0.5, 0.38, 0.36], 0)]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4
    parts.push(tube('root', [add([0, 0.45, 0], horiz(a, 0.25)), add([0, -0.05, 0], horiz(a, 0.85 + rand() * 0.25))], [0.26, 0.08], 0.25))
  }
  // four thick limbs out and up, bent at a gnarled knob, and a leader
  const limbAngles = [0.3, 1.85, 3.35, 4.8]
  const tips: V3[] = []
  limbAngles.forEach((a, i) => {
    const k1 = add([0, 2.5 + (i % 2) * 0.2, 0], horiz(a + 0.2, 0.75))
    const k2 = add([0, 3.2, 0], horiz(a - 0.15, 1.6))
    const end = add([0, 3.55 + (i % 2) * 0.15, 0], horiz(a, 2.25))
    tips.push(end)
    parts.push(tube('limb', [[0, 1.55, 0], k1, k2, end], [0.3, 0.22, 0.15, 0.1], 0.22))
    parts.push(ellipsoid('knob', k1, [0.25, 0.2, 0.22], 0.14))
    // a side branch from the knee
    parts.push(tube('limb', [k2, add([0, 3.9, 0], horiz(a + 0.55, 1.5))], [0.12, 0.07], 0.12))
  })
  parts.push(tube('limb', [[0, 1.6, 0], [0.2, 2.8, 0.1], [0.05, 4.1, -0.05]], [0.28, 0.18, 0.1], 0.2))
  parts.push(ellipsoid('knob', [0.12, 1.2, 0.3], [0.16, 0.22, 0.12], 0.1))
  const trunk = wood({
    parts,
    min: [-2.6, -0.15, -2.6],
    max: [2.6, 4.4, 2.6],
    h: 0.06,
    error: 0.04,
    colors: { bark: '#5f4a3a', bark2: '#4a392e', bark3: '#76604b', lichen: '#8d9270' },
    regionOf: ([x, y, z]) => {
      const n = cell(Math.floor(x / 0.2), Math.floor(y / 0.12), Math.floor(z / 0.2))
      return n < 0.45 ? 'bark' : n < 0.8 ? 'bark2' : n < 0.94 ? 'bark3' : 'lichen'
    },
    vox: 0.06,
    tile: [0.12, 0.09],
  })

  const comb = new CombBuilder()
  const greens = pal('#2f5f2e', '#3a6d35', '#264f28', '#46793c', '#1f4424')
  // lenses: a big dome over a shallow underside, so standing under the tree there are cells overhead too
  const dome = (c: V3, r: number, axis: V3, sheets = 32) =>
    comb.add({ origin: c, axis, ref: [1, 0, 0], profile: lensProfile(r, 0.32, 0.88, 3, 8), arc: [0, Math.PI * 2], sheets, colors: greens, deep: 0.28, rand })
  // outer ring over the limbs' ends and side branches, tipped outward so the crown's edge rounds down
  tips.forEach((t, i) => {
    const a = limbAngles[i]!
    dome(add(t, [0, -0.15, 0]), 1.3 + rand() * 0.15, tip(UP, a, 0.45))
    const side = add([0, 3.75, 0], horiz(a + 0.62, 1.95))
    dome(side, 1.12 + rand() * 0.15, tip(UP, a + 0.62, 0.4))
  })
  // the middle and the top
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 1.1
    dome(add([0, 4.35, 0], horiz(a, 1.05)), 1.2, tip(UP, a, 0.22))
  }
  dome([0.05, 4.85, -0.05], 1.15, UP)
  return finish(comb, trunk)
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = seeded(37)
  const C: V3 = [0, 2.75, 0]
  const parts: Part[] = []
  // three stems from the base, spreading into the crown
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2
    parts.push(tube('stem', [[0, -0.1, 0], add([0, 0.9, 0], horiz(a, 0.2)), add([0, 1.8, 0], horiz(a + 0.2, 0.55)), add([0, 2.5, 0], horiz(a + 0.3, 0.85))], [0.15, 0.11, 0.08, 0.05], 0.15))
    parts.push(tube('stem', [add([0, 1.8, 0], horiz(a + 0.2, 0.55)), add([0, 2.9, 0], horiz(a - 0.5, 0.4))], [0.06, 0.04], 0.06))
  }
  parts.push(ellipsoid('base', [0, 0.05, 0], [0.24, 0.18, 0.24], 0.12))
  const trunk = wood({
    parts,
    min: [-1.2, -0.12, -1.2],
    max: [1.2, 3.1, 1.2],
    h: 0.035,
    error: 0.022,
    colors: { bark: '#7d6a58', bark2: '#65554a', bark3: '#958471' },
    regionOf: ([x, y, z]) => {
      const n = cell(Math.floor(x / 0.1), Math.floor(y / 0.08), Math.floor(z / 0.1))
      return n < 0.5 ? 'bark' : n < 0.8 ? 'bark2' : 'bark3'
    },
    vox: 0.04,
    tile: [0.07, 0.055],
  })

  const comb = new CombBuilder()
  const grey = pal('#9db59a', '#8ba888', '#b0c4aa', '#7f9b7d', '#c0d0b8')
  const balls: { c: V3; r: number }[] = []
  // a rounded shrub: balls over a squat shell, and a few inside to fill it
  const N = 22
  for (let i = 0; i < N; i++) {
    // a Fibonacci spiral over the upper ~85% of the shell
    const yy = 1 - ((i + 0.5) / N) * 1.7
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy))
    const a = i * 2.39996 + rand() * 0.3
    const c: V3 = [C[0] + Math.cos(a) * rr * 1.35, C[1] + yy * 0.95, C[2] + Math.sin(a) * rr * 1.35]
    balls.push({ c, r: 0.42 + rand() * 0.12 })
  }
  for (let i = 0; i < 4; i++) balls.push({ c: add(C, horiz(i * 1.6, 0.55), 1), r: 0.55 })
  balls.forEach(({ c, r }) =>
    comb.add({ origin: c, axis: tip(UP, rand() * 6.3, rand() * 0.5), ref: [1, 0, 0], profile: ballProfile(r, 12), arc: [0, Math.PI * 2], sheets: 16, colors: grey, deep: 0.42, rand }),
  )
  // white paper trumpets, yellow in the throat, in little bunches on the outer balls
  const white = new THREE.Color('#fbf8ee')
  const throat = new THREE.Color('#f2c23a')
  const blooms = new CombBuilder()
  for (const { c, r } of balls.slice(0, N)) {
    const out = norm([c[0] - C[0], c[1] - C[1] + 0.6, c[2] - C[2]])
    const bunch = 3 + Math.floor(rand() * 2)
    for (let k = 0; k < bunch; k++) {
      const d = norm([out[0] + (rand() - 0.5) * 1.3, out[1] + (rand() - 0.5) * 1.3, out[2] + (rand() - 0.5) * 1.3])
      flower(blooms, add(c, d, r + 0.03), d, 0.1 + rand() * 0.03, rand() * 6.3, white, throat)
    }
  }
  return finish(comb, trunk, blooms)
}

/** a five-lobed paper trumpet: its throat sunk back into the ball, the lobes flaring out */
function flower(comb: CombBuilder, c: V3, n: V3, r: number, spin: number, petal: THREE.Color, throat: THREE.Color) {
  const t = norm(Math.abs(n[1]) < 0.9 ? [-n[2], 0, n[0]] : [1, 0, 0])
  const b: V3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]
  const ring: V3[] = []
  for (let i = 0; i < 10; i++) {
    const a = spin + (i / 10) * Math.PI * 2
    const lobe = i % 2 === 0
    const rr = lobe ? r : r * 0.62
    const lift = lobe ? r * 0.35 : r * 0.12
    ring.push(add(add(add(c, t, Math.cos(a) * rr), b, Math.sin(a) * rr), n, lift))
  }
  comb.fan({ centre: add(c, n, -r * 0.45), ring, centreColor: throat, ringColor: petal, n })
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

function paloVerde(): TreeBuilt {
  const rand = seeded(53)
  const parts: Part[] = [tube('trunk', [[0, -0.1, 0], [0.06, 0.55, 0.02], [0.1, 0.95, 0]], [0.2, 0.17, 0.15], 0)]
  parts.push(ellipsoid('base', [0, 0.02, 0], [0.3, 0.14, 0.3], 0.14))
  const ends: V3[] = []
  const along: V3[] = []
  /** a zig-zag branch: each segment kinks the other way round its heading */
  const zig = (from: V3, a: number, rise: number, n: number, seg: number, r0: number, r1: number, depth: number) => {
    const pts: V3[] = [from]
    const radii = [r0]
    let p = from
    for (let k = 0; k < n; k++) {
      const s = k % 2 === 0 ? 1 : -1
      const d = norm(add(add(horiz(a, 0.75), [0, rise, 0]), horiz(a + Math.PI / 2, s * 0.55)))
      p = add(p, d, seg * (0.85 + rand() * 0.3))
      pts.push(p)
      radii.push(r0 + (r1 - r0) * ((k + 1) / n))
      if (k < n - 1) along.push(p)
      if (depth > 0 && k >= 1 && k < n - 1 && rand() < 0.75) zig(p, a + s * (0.8 + rand() * 0.4), 0.7 + rand() * 0.4, 2 + Math.floor(rand() * 2), seg * 0.6, radii[k + 1]! * 0.8, 0.05, depth - 1)
    }
    ends.push(p)
    parts.push(tube('limb', pts, radii, Math.min(0.08, r0 * 0.7)))
  }
  const stems = 3
  for (let i = 0; i < stems; i++) zig([0.1, 0.9, 0], (i / stems) * Math.PI * 2 + 0.6 + rand() * 0.3, 1.25, 5, 0.75, 0.13, 0.055, 1)
  const trunk = wood({
    parts,
    min: [-2.8, -0.12, -2.8],
    max: [2.8, 4.6, 2.8],
    h: 0.04,
    error: 0.03,
    colors: { green: '#6f9c3b', green2: '#5d8a31', green3: '#86b04a', olive: '#7c8a45' },
    regionOf: ([x, y, z]) => {
      if (y < 0.6) return cell(Math.floor(x / 0.08), Math.floor(y / 0.06), Math.floor(z / 0.08)) < 0.5 ? 'olive' : 'green2'
      const n = cell(Math.floor(x / 0.09), Math.floor(y / 0.07), Math.floor(z / 0.09))
      return n < 0.5 ? 'green' : n < 0.8 ? 'green2' : 'green3'
    },
    vox: 0.035,
    tile: [0.065, 0.05],
  })

  const comb = new CombBuilder()
  const yellow = pal('#f5cf1d', '#f9dc3e', '#f0bd12', '#fbe56a')
  const lime = pal('#b8cf45', '#a3c03c', '#c9da5a', '#94b236')
  const puff = (c: V3, r: number) =>
    comb.add({
      origin: c,
      axis: tip(UP, rand() * 6.3, rand() * 0.6),
      ref: [1, 0, 0],
      profile: ballProfile(r, 6),
      arc: [0, Math.PI * 2],
      sheets: r > 0.2 ? 12 : 10,
      wedge: false,
      colors: rand() < 0.65 ? yellow : lime,
      deep: 0.55,
      rand,
    })
  // the haze: loose five-point paper stars scattered round the puffs
  const star = new THREE.Color('#ffd21f')
  const eye = new THREE.Color('#e0741c')
  const blooms = new CombBuilder()
  const haze = (c: V3, r: number) => {
    for (let k = 0; k < 2; k++) {
      const d = norm([rand() - 0.5, rand() * 0.8, rand() - 0.5])
      flower(blooms, add(c, d, r + 0.08 + rand() * 0.12), d, 0.07, rand() * 6.3, star, eye)
    }
  }
  // a bunch at each twig's end, and single puffs along the upper limbs
  for (const e of ends) {
    const r = 0.25 + rand() * 0.08
    puff(e, r)
    haze(e, r)
    for (let k = 0; k < 1; k++) {
      const a = rand() * 6.3
      const c = add(add(e, horiz(a, r * 1.05)), [0, (rand() - 0.3) * r, 0])
      puff(c, 0.15 + rand() * 0.05)
    }
  }
  for (const p of along)
    if (p[1] > 1.6 && rand() < 0.75) {
      const c = add(p, [(rand() - 0.5) * 0.25, 0.1, (rand() - 0.5) * 0.25])
      const r = 0.16 + rand() * 0.07
      puff(c, r)
      haze(c, r)
    }
  return finish(comb, trunk, blooms)
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Papel panal',
  blurb: 'Honeycomb tissue balls, domes, teardrops and fans, their zig-zag sheets fanned open round a spine, on tile-mosaic limbs',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
