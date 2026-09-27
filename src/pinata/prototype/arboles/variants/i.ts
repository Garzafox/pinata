// PROTOTYPE — variant I, "Capas de papel": layered cut paper, the stacked-sheet paper-sculpture look. Each crown is a
// solid shape sliced into many horizontal sheets of card, each cut to the crown's section at its height with a leafy
// scalloped edge, stacked with small gaps and a little slide, lighter toward the top, so the tree reads as a paper
// topography (./i/layers.ts). Trunks and limbs are the piñatas' tile-mosaic paper over an implicit surface (./i/bark.ts).
//   sabino      a tall stack whose sheets droop at their edges, blue-green, on a fluted, buttressed trunk
//   encino      a wide dome of dark-green sheets on a stout, knotted trunk that splits into thick limbs
//   anacahuita  a small round grey-green stack with white paper trumpets tucked between the sheets
//   palo verde  small stacks on green zig-zag limbs, yellow sheets mixed in
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, fieldOf, tube } from '../../paper/sdf'
import { seeded } from '../../paper/flaps'
import type { TreeBuilt, TreeKind, TreeVariant } from '../types'
import { barkMesh, cell } from './i/bark'
import { trumpet } from './i/flowers'
import { type CutStyle, PaperStack, cardMaterial, ramp, shade, sliceCrown } from './i/layers'

type Mesh = TreeBuilt['meshes'][number]

function finish(stack: PaperStack, bark: ReturnType<typeof barkMesh>, extra: PaperStack | null = null): TreeBuilt {
  const meshes: Mesh[] = [
    { geometry: bark.geometry, material: bark.material },
    { geometry: stack.geometry(), material: cardMaterial() },
  ]
  let triangles = bark.triangles + stack.triangles
  if (extra) {
    meshes.push({ geometry: extra.geometry(), material: cardMaterial(THREE.DoubleSide) })
    triangles += extra.triangles
  }
  return { meshes, triangles }
}

/** each sheet cut from a slightly different paper: a touch of hue, saturation and value */
function paperOf(c: THREE.Color, rand: () => number, k = 1) {
  return c.offsetHSL((rand() - 0.5) * 0.03 * k, (rand() - 0.5) * 0.1 * k, (rand() - 0.5) * 0.04 * k)
}

const angle01 = (x: number, z: number) => Math.atan2(z, x) / (Math.PI * 2) + 0.5

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const rand = seeded(91)
  const parts: Part[] = [
    tube('trunk', [[0, -0.2, 0], [0.02, 0.7, 0.01], [0.05, 2.2, 0.03], [0.02, 4.6, 0], [0, 8.2, 0]], [0.92, 0.56, 0.45, 0.3, 0.1], 0),
    tube('limb', [[0.05, 2.25, 0.02], [0.8, 2.75, 0.35], [1.35, 2.95, 0.5]], [0.17, 0.11, 0.07], 0.12),
    tube('limb', [[0.02, 2.5, 0], [-0.7, 2.95, -0.45], [-1.2, 3.1, -0.7]], [0.16, 0.1, 0.06], 0.12),
    tube('limb', [[0.03, 2.7, 0.02], [0.1, 3.1, 0.9], [0.15, 3.3, 1.35]], [0.14, 0.09, 0.06], 0.12),
  ]
  const base = fieldOf(parts)
  // fluted all the way up the bole, deepest at the foot, and flared into five buttresses at the ground
  const field: Field = (x, y, z) => {
    let d = base(x, y, z)
    if (y < 3.4 && x * x + z * z < 2.6) {
      const a = Math.atan2(z, x)
      const w = 1 - Math.max(0, y) / 3.4
      d += 0.08 * w * Math.pow(0.5 + 0.5 * Math.cos(a * 11), 3)
      const b = Math.pow(Math.max(0, Math.cos(a * 5 + 0.4)), 5) * Math.pow(Math.max(0, 1 - Math.max(0, y) / 1.25), 2)
      d -= 0.4 * b
    }
    return d
  }
  const bark = barkMesh({
    field,
    min: [-1.5, -0.05, -1.5],
    max: [1.55, 8.3, 1.5],
    h: 0.07,
    error: 0.05,
    colors: ['#7b4a2e', '#95613d', '#5c3522', '#a9774c'],
    regionOf: (x, y, z) => {
      const stripe = Math.floor(angle01(x, z) * 26)
      const v = cell(stripe, Math.floor(y / 0.42 + stripe * 0.37), 3)
      return v < 0.4 ? 0 : v < 0.7 ? 1 : v < 0.88 ? 2 : 3
    },
    tile: [0.11, 0.085],
    vox: 0.06,
  })
  const crown = fieldOf([
    // a broad column with a rounded head (a capsule), bulging here and there
    tube('c', [[0, 5.0, 0], [0.1, 6.85, -0.05]], [2.3, 2.15], 0),
    ellipsoid('c', [1.0, 4.7, 0.5], [1.6, 1.6, 1.5], 0.6),
    ellipsoid('c', [-0.9, 5.7, -0.6], [1.6, 1.7, 1.6], 0.6),
    ellipsoid('c', [0.7, 7.0, -0.7], [1.5, 1.3, 1.5], 0.6),
  ])
  const style: CutStyle = { leaf: 0.44, depth: 0.24, shoulder: 0.72, minLeaves: 8, maxLeaves: 16, wobble: 0.05 }
  const stack = new PaperStack()
  const stops = ['#23524c', '#306f63', '#48907d', '#74b39c', '#b3dcc6']
  sliceCrown(
    stack,
    {
      field: crown,
      cx: 0,
      cz: 0,
      y0: 2.85,
      y1: 8.95,
      pitch: 0.3,
      thick: 0.045,
      rmax: 3.4,
      style,
      slide: 0.12,
      // the sprays hang: flat near the trunk, bending down harder toward the edge
      drop: (rho) => 0.55 * Math.pow(Math.max(0, rho - 0.5) / 2.0, 2),
      color: (t, i) => paperOf(shade(ramp(stops, t), i % 2 ? 0.93 : 1.03), rand),
    },
    rand,
  )
  return finish(stack, bark)
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = seeded(23)
  const parts: Part[] = [
    tube('trunk', [[0, -0.2, 0], [0.08, 0.8, 0.02], [0.02, 1.5, 0.06]], [0.56, 0.42, 0.4], 0),
    tube('root', [[0, 0.35, 0], [0.75, -0.05, 0.25]], [0.26, 0.12], 0.22),
    tube('root', [[0, 0.35, 0], [-0.6, -0.05, 0.5]], [0.24, 0.11], 0.22),
    tube('root', [[0, 0.35, 0], [-0.25, -0.05, -0.75]], [0.25, 0.11], 0.22),
    ellipsoid('knot', [0.33, 1.05, 0.27], [0.2, 0.24, 0.18], 0.18),
    ellipsoid('knot', [-0.32, 0.65, -0.22], [0.18, 0.2, 0.16], 0.18),
    tube('limb', [[0.02, 1.4, 0.05], [0.75, 2.15, 0.25], [1.5, 2.75, 0.35], [2.05, 3.25, 0.55]], [0.29, 0.22, 0.16, 0.1], 0.28),
    tube('limb', [[0, 1.45, 0], [-0.65, 2.3, -0.2], [-1.35, 2.85, -0.1], [-2.0, 3.25, -0.45]], [0.29, 0.22, 0.15, 0.1], 0.28),
    tube('limb', [[0, 1.5, 0], [0.15, 2.4, -0.7], [0.3, 3.1, -1.45]], [0.25, 0.18, 0.11], 0.26),
    tube('limb', [[0, 1.5, 0], [-0.1, 2.55, 0.65], [0.4, 3.3, 1.3]], [0.24, 0.17, 0.1], 0.26),
    tube('limb', [[0, 1.5, 0], [0.1, 3.1, 0.05], [0, 5.2, 0]], [0.25, 0.16, 0.07], 0.26),
  ]
  const bark = barkMesh({
    field: fieldOf(parts),
    min: [-2.35, -0.05, -1.85],
    max: [2.35, 5.35, 1.75],
    h: 0.065,
    error: 0.04,
    colors: ['#5a4838', '#6e5a47', '#40332a', '#80705d'],
    regionOf: (x, y, z) => {
      // blocky, fissured plates
      const v = cell(Math.floor(x / 0.2), Math.floor(y / 0.13), Math.floor(z / 0.2))
      return v < 0.38 ? 0 : v < 0.68 ? 1 : v < 0.86 ? 2 : 3
    },
    tile: [0.09, 0.07],
    vox: 0.06,
  })
  const crown = fieldOf([
    ellipsoid('c', [0, 4.1, 0], [3.0, 1.75, 2.8], 0),
    ellipsoid('c', [1.55, 3.95, 0.7], [1.7, 1.3, 1.6], 0.7),
    ellipsoid('c', [-1.65, 4.0, -0.4], [1.7, 1.35, 1.6], 0.7),
    ellipsoid('c', [0.45, 3.9, -1.6], [1.6, 1.2, 1.4], 0.7),
    ellipsoid('c', [-0.55, 3.85, 1.5], [1.5, 1.2, 1.4], 0.7),
    ellipsoid('c', [0.2, 5.05, 0.2], [1.95, 0.95, 1.8], 0.7),
  ])
  const style: CutStyle = { leaf: 0.62, depth: 0.28, shoulder: 0.8, minLeaves: 9, maxLeaves: 28, wobble: 0.06 }
  const stack = new PaperStack()
  const stops = ['#1a4424', '#245c2e', '#377b3b', '#5e9d4a', '#9cc865']
  sliceCrown(
    stack,
    {
      field: crown,
      cx: 0,
      cz: 0,
      y0: 2.6,
      y1: 5.97,
      pitch: 0.24,
      thick: 0.05,
      rmax: 3.8,
      style,
      slide: 0.14,
      drop: (rho) => 0.2 * Math.pow(rho / 3, 2),
      color: (t, i) => paperOf(shade(ramp(stops, t), i % 2 ? 0.92 : 1.04), rand),
    },
    rand,
  )
  return finish(stack, bark)
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = seeded(7)
  const parts: Part[] = [
    tube('stem', [[0, -0.2, 0], [0.15, 0.6, 0.05], [0.36, 1.3, 0.15], [0.5, 1.95, 0.2]], [0.18, 0.13, 0.1, 0.07], 0),
    tube('stem', [[0, -0.2, 0], [-0.12, 0.7, -0.05], [-0.36, 1.4, -0.1], [-0.55, 2.05, 0]], [0.17, 0.12, 0.09, 0.06], 0.1),
    tube('stem', [[0.02, 0.15, 0], [0.05, 0.9, -0.22], [0.06, 1.6, -0.42], [0, 2.3, -0.3]], [0.13, 0.1, 0.08, 0.06], 0.1),
    tube('stem', [[0.1, 0.9, 0.04], [0.05, 1.8, 0.45], [0.1, 2.5, 0.5]], [0.08, 0.065, 0.05], 0.08),
    tube('stem', [[0.02, 1.2, 0.02], [0.05, 2.4, 0.05], [0, 3.7, 0]], [0.08, 0.06, 0.04], 0.08),
  ]
  const bark = barkMesh({
    field: fieldOf(parts),
    min: [-0.75, -0.05, -0.65],
    max: [0.75, 3.8, 0.65],
    h: 0.035,
    error: 0.02,
    colors: ['#7a6a5a', '#8e7d69', '#5f5245', '#a19078'],
    regionOf: (x, y, z) => {
      const v = cell(Math.floor(x / 0.09), Math.floor(y / 0.22), Math.floor(z / 0.09))
      return v < 0.4 ? 0 : v < 0.7 ? 1 : v < 0.88 ? 2 : 3
    },
    tile: [0.05, 0.04],
    vox: 0.03,
  })
  const crown = fieldOf([
    ellipsoid('c', [0, 2.65, 0], [1.65, 1.3, 1.6], 0),
    ellipsoid('c', [0.7, 2.4, 0.45], [1.1, 0.95, 1.0], 0.5),
    ellipsoid('c', [-0.72, 2.5, -0.3], [1.1, 1.0, 1.1], 0.5),
    ellipsoid('c', [0.1, 3.3, -0.1], [1.2, 0.7, 1.2], 0.5),
  ])
  const style: CutStyle = { leaf: 0.46, depth: 0.14, shoulder: 0.88, minLeaves: 7, maxLeaves: 22, wobble: 0.08 }
  const stack = new PaperStack()
  const blooms = new PaperStack()
  const stops = ['#4a644d', '#637e66', '#86a083', '#aac2a5', '#d0dfc8']
  const pitch = 0.165
  const thick = 0.055
  const fl = new THREE.Vector3()
  const fn = new THREE.Vector3()
  sliceCrown(
    stack,
    {
      field: crown,
      cx: 0,
      cz: 0,
      y0: 1.5,
      y1: 3.95,
      pitch,
      thick,
      rmax: 2.2,
      style,
      slide: 0.09,
      drop: null,
      color: (t, i) => paperOf(shade(ramp(stops, t), i % 2 ? 0.93 : 1.03), rand),
      onSheet: (s) => {
        // trumpets tucked into the gap above this sheet, peeking out past its edge
        const N = s.radii.length
        const count = Math.round(0.6 + (N / 4) * 0.14 + rand())
        for (let k = 0; k < count; k++) {
          const i = Math.floor(rand() * N)
          const a = s.rot + (i / N) * Math.PI * 2
          const r = s.radii[i]!
          const up = 0.35 + rand() * 0.5
          fn.set(Math.cos(a), up, Math.sin(a)).normalize()
          fl.set(s.cx + Math.cos(a) * (r + 0.02), s.y + (pitch - thick) * 0.5, s.cz + Math.sin(a) * (r + 0.02))
          trumpet(blooms, fl, fn, 0.19 + rand() * 0.07, rand)
        }
      },
    },
    rand,
  )
  // a few more opening straight up from the top sheets
  for (let k = 0; k < 5; k++) {
    const a = rand() * Math.PI * 2
    const r = rand() * 0.55
    fl.set(Math.cos(a) * r, 3.97, Math.sin(a) * r)
    fn.set(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize()
    trumpet(blooms, fl, fn, 0.2 + rand() * 0.06, rand)
  }
  return finish(stack, bark, blooms)
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

function paloVerde(): TreeBuilt {
  const rand = seeded(55)
  const fork: V3 = [0.1, 0.95, 0.04]
  const parts: Part[] = [
    tube('trunk', [[0, -0.2, 0], [0.06, 0.5, 0.02], fork], [0.21, 0.18, 0.16], 0),
    // zig-zag limbs: each bend turns the other way
    tube('limb', [fork, [0.7, 1.6, 0.2], [0.5, 2.3, 0.35], [1.25, 2.9, 0.5], [1.3, 3.25, 0.6]], [0.13, 0.1, 0.085, 0.065, 0.05], 0.1),
    tube('limb', [fork, [-0.55, 1.7, -0.1], [-0.35, 2.4, -0.3], [-1.2, 3.05, -0.4], [-1.35, 3.5, -0.5]], [0.13, 0.1, 0.085, 0.065, 0.05], 0.1),
    tube('limb', [fork, [0.25, 1.8, -0.6], [-0.1, 2.6, -0.8], [0.3, 3.3, -1.15], [0.2, 3.85, -1.15]], [0.12, 0.095, 0.08, 0.06, 0.045], 0.1),
    tube('twig', [[0.5, 2.3, 0.35], [0.05, 3.05, 0.7], [0.45, 3.8, 1.0]], [0.075, 0.06, 0.045], 0.06),
    tube('twig', [[-0.1, 2.6, -0.8], [-0.75, 2.95, -1.15], [-0.95, 3.1, -1.4]], [0.07, 0.055, 0.04], 0.06),
    tube('twig', [[-0.35, 2.4, -0.3], [-0.1, 3.3, 0.05], [0.05, 4.35, 0.1]], [0.085, 0.065, 0.045], 0.06),
    tube('twig', [[0.7, 1.6, 0.2], [1.05, 2.0, -0.35], [0.95, 2.25, -0.55]], [0.07, 0.055, 0.04], 0.06),
  ]
  const pads: { c: V3; r: V3 }[] = [
    { c: [1.3, 3.35, 0.6], r: [0.78, 0.42, 0.72] },
    { c: [-1.35, 3.6, -0.5], r: [0.74, 0.42, 0.68] },
    { c: [0.2, 3.95, -1.15], r: [0.68, 0.4, 0.66] },
    { c: [0.45, 3.9, 1.0], r: [0.62, 0.38, 0.6] },
    { c: [-0.95, 3.15, -1.4], r: [0.5, 0.3, 0.5] },
    { c: [0.05, 4.5, 0.1], r: [0.8, 0.46, 0.76] },
    { c: [0.95, 2.3, -0.55], r: [0.46, 0.28, 0.46] },
  ]
  // a post up through each stack, the way a paper sculpture's sheets are threaded
  for (const { c, r } of pads) parts.push(tube('post', [[c[0], c[1] - r[1] * 0.4, c[2]], [c[0], c[1] + r[1] * 0.8, c[2]]], [0.045, 0.028], 0.05))
  const bark = barkMesh({
    field: fieldOf(parts),
    min: [-1.55, -0.05, -1.55],
    max: [1.5, 4.95, 1.15],
    h: 0.042,
    error: 0.028,
    colors: ['#6f9b3c', '#86b14b', '#5a8431', '#a0c55e'],
    regionOf: (x, y, z) => {
      const v = cell(Math.floor(x / 0.1), Math.floor(y / 0.16), Math.floor(z / 0.1))
      return v < 0.42 ? 0 : v < 0.72 ? 1 : v < 0.88 ? 2 : 3
    },
    tile: [0.045, 0.035],
    vox: 0.035,
  })
  const style: CutStyle = { leaf: 0.3, depth: 0.1, shoulder: 0.62, minLeaves: 7, maxLeaves: 13, wobble: 0.08 }
  const greens = ['#4f8a33', '#67a03c', '#84b84b', '#a6cf66']
  const yellows = ['#ffd21f', '#ffe040', '#fff075']
  const stack = new PaperStack()
  for (const { c, r } of pads) {
    const crown = fieldOf([ellipsoid('c', c, r, 0), ellipsoid('c', [c[0] + r[0] * 0.3, c[1] + r[1] * 0.25, c[2] - r[2] * 0.2], [r[0] * 0.6, r[1] * 0.7, r[2] * 0.6], 0.25)])
    sliceCrown(
      stack,
      {
        field: crown,
        cx: c[0],
        cz: c[2],
        y0: c[1] - r[1] * 0.82,
        y1: c[1] + r[1] * 0.96,
        pitch: 0.15,
        thick: 0.04,
        rmax: 1.2,
        style,
        slide: 0.05,
        drop: null,
        color: (t) => (rand() < 0.2 + 0.35 * t ? ramp(yellows, rand()) : paperOf(shade(ramp(greens, t), 0.94 + rand() * 0.1), rand)),
      },
      rand,
    )
  }
  return finish(stack, bark)
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Capas de papel',
  blurb: 'Layered cut paper: each crown sliced into stacked card sheets with leafy cut edges, lighter toward the top, on tile-mosaic trunks',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
