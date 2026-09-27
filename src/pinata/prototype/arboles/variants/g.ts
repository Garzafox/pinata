// PROTOTYPE — garden trees, variant G: quilled paper. The trunk and limbs are the piñatas' blended tubes in tile-mosaic
// paper; the foliage is paper quilling — strips standing on edge, rolled into tight coils and loose scrolls, pinched
// into teardrops — glued edge-down over a dark backing (the crown's shape), so up close every leaf cluster is a spiral
// of paper edges and the backing reads as the shade between them.
//   sabino       a buttressed, fluted trunk under a broad column draped in long blue-green S-scrolls, more of them
//                hanging free from its rim (its drooping sprays)
//   encino       a stout trunk splitting into thick limbs under a broad dome packed with dark-green tight coils
//   anacahuita   a shrubby round crown of grey-green teardrops, dotted with clusters of white quilled flowers (five
//                teardrop petals round a yellow coil, cupped like a trumpet)
//   palo verde   green zig-zag limbs, airy, with quilled sprigs: a stem strip, a small green coil or eye (a leaflet) and
//                a haze of tight yellow coils
import * as THREE from 'three'
import { sampleSurface, seeded } from '../../paper/flaps'
import { type Part, type V3, ellipsoid, tube } from '../../paper/sdf'
import type { TreeBuilt, TreeKind, TreeVariant } from '../types'
import { type Body, backingBody, cell, paperBody } from './g/body'
import { type Curve, Quills, Spacing, coil, frameAcross, pinch, quillMaterial, sScroll, stem } from './g/quill'

const TAU = Math.PI * 2
const UP: V3 = [0, 1, 0]
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** a palette pick, its value jittered */
function tint(rand: () => number, palette: string[], spread = 0.12) {
  return new THREE.Color(palette[Math.floor(rand() * palette.length)]!).multiplyScalar(1 - spread + rand() * spread * 2)
}

/** the curve moved: turned by a, then shifted by (dx, dy) */
function place(c: Curve, a: number, dx: number, dy: number): Curve {
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const out: Curve = []
  for (let i = 0; i < c.length; i += 2) out.push(c[i]! * ca - c[i + 1]! * sa + dx, c[i]! * sa + c[i + 1]! * ca + dy)
  return out
}

/** the plane across n with v pointing up the slope (so a piece drawn heading −v runs downhill) */
function downhill(n: V3, rand: () => number): [V3, V3] {
  const v = add(UP, n, -dot(UP, n))
  if (Math.hypot(...v) < 0.2) return frameAcross(n, rand() * TAU)
  const vv = norm(v)
  return [cross(vv, n), vv]
}

function built(bodies: Body[], quills: Quills): TreeBuilt {
  const q = quills.geometry()
  return {
    meshes: [...bodies.map((b) => ({ geometry: b.geometry, material: b.material })), { geometry: q, material: quillMaterial() }],
    triangles: bodies.reduce((n, b) => n + tris(b.geometry), 0) + quills.triangles,
  }
}

/** bark: two tones, laid in vertical strips (fibrous) or blocks (checked) */
function barkRegion(style: 'strips' | 'blocks') {
  return (p: V3) => {
    const a = Math.atan2(p[2], p[0])
    if (style === 'strips') return (Math.floor(a / 0.3) + Math.floor(p[1] / 1.3)) % 3 === 0 ? 1 : 0
    return cell(Math.floor(a / 0.5), Math.floor(p[1] / 0.28), 3) < 0.4 ? 1 : 0
  }
}

/** the field's gradient at p (the surface normal, on the surface) */
function gradientOf(f: (x: number, y: number, z: number) => number, p: V3, e = 0.01): V3 {
  return norm([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)])
}

/** Pieces glued over a surface: candidate spots, each kept if it has room, until the triangle budget is spent. */
function glue(
  geo: THREE.BufferGeometry,
  rand: () => number,
  spacing: Spacing,
  quills: Quills,
  budget: number,
  density: number,
  piece: (p: V3, n: V3) => { r: number; at?: V3; gap?: number; draw: () => void } | null,
) {
  for (const { p, n } of sampleSurface(geo, density, rand)) {
    if (quills.triangles >= budget) break
    const it = piece(p, n)
    if (!it) continue
    const at = it.at ?? p
    if (!spacing.fits(at, it.r, it.gap ?? 1)) continue
    spacing.put(at, it.r)
    it.draw()
  }
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const rand = seeded(907)
  const bark: Part[] = [tube('trunk', [[0, -0.2, 0], [0.04, 1.4, 0.02], [0.1, 3.0, 0.06], [0.05, 4.8, 0], [0, 6.6, 0.05]], [0.62, 0.46, 0.36, 0.25, 0.14], 0)]
  // buttresses: the flutes of the base, flaring out to the ground
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + (rand() - 0.5) * 0.4
    const o = 1.05 + rand() * 0.3
    bark.push(tube('root', [[Math.cos(a) * o, -0.15, Math.sin(a) * o], [Math.cos(a) * 0.55, 0.45, Math.sin(a) * 0.55], [Math.cos(a) * 0.32, 2.0, Math.sin(a) * 0.32]], [0.2, 0.17, 0.06], 0.3))
  }
  // limbs up into the crown
  for (let i = 0; i < 6; i++) {
    const y = 2.6 + i * 0.5
    const a = i * 2.4
    const o = 1.1 + rand() * 0.3
    bark.push(tube('limb', [[0, y, 0], [Math.cos(a) * o * 0.55, y + 0.4, Math.sin(a) * o * 0.55], [Math.cos(a) * o, y + 0.9, Math.sin(a) * o]], [0.15, 0.1, 0.06], 0.12))
  }
  const trunk = paperBody({
    parts: bark,
    min: [-1.5, -0.2, -1.5],
    max: [1.7, 6.8, 1.7],
    h: 0.05,
    error: 0.035,
    vox: 0.06,
    tileW: 0.11,
    tileH: 0.08,
    colors: ['#80503a', '#63392a'],
    regionOf: barkRegion('strips'),
  })
  // the crown: a broad column, rings of blobs stacked close so its sides run nearly straight
  const blobs: Part[] = []
  for (let k = 0; k < 7; k++) {
    const y = 3.5 + k * 0.72
    const d = k < 5 ? 1.3 : k === 5 ? 1.05 : 0.7
    const r = k < 5 ? 0.95 : 0.85
    blobs.push(ellipsoid('crown', [0, y, 0], [d, 0.8, d], 0.5))
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + k * 0.7 + (rand() - 0.5) * 0.3
      const dd = d * (0.92 + rand() * 0.16)
      blobs.push(ellipsoid('crown', [Math.cos(a) * dd, y + (rand() - 0.5) * 0.2, Math.sin(a) * dd], [r, 0.78, r], 0.55))
    }
  }
  blobs.push(ellipsoid('crown', [0, 8.35, 0], [0.62, 0.6, 0.62], 0.5))
  const crown = backingBody(blobs, [-3.0, 2.4, -3.0], [3.0, 9.2, 3.0], 0.11, '#315f58')

  const quills = new Quills()
  const greens = ['#5f9f8e', '#4b8c7f', '#7fb7a2', '#3d7a70', '#94c3ab', '#6aa89a', '#58a39a']
  const spacing = new Spacing(0.8)
  const hang = (p: V3, L: number) => {
    const c = sScroll(L, 0.35 + rand() * 0.3, 0.9 + rand() * 0.5, 0.08, 0.8, (rand() - 0.5) * 0.3)
    const yaw = rand() * TAU
    quills.add(c, p, [Math.cos(yaw), 0, Math.sin(yaw)], UP, { h: 0.07, cap: 0.018, caps: 2, z0: -0.035, color: tint(rand, greens), foot: 0.85 })
  }
  // the drooping sprays: long S-scrolls hanging free from the crown's lower rim
  glue(crown.geometry, rand, spacing, quills, 2600, 10, (p, n) => {
    if (p[1] > 3.5 || n[1] > 0 || Math.hypot(p[0], p[2]) < 1.2) return null
    return { r: 0.16, draw: () => hang(add(p, n, -0.08), 0.8 + rand() * 0.7) }
  })
  // the column's face: S-scrolls draped down it, glued edge-down, packed side by side
  glue(crown.geometry, rand, spacing, quills, 9000, 30, (p, n) => {
    const L = 1.0 + rand() * 0.6
    const [u, v] = downhill(n, rand)
    return {
      r: 0.3,
      at: add(p, v, -L * 0.45),
      gap: 0.72,
      draw: () => {
        const c = sScroll(L, 0.6 + rand() * 0.3, 1.0 + rand() * 0.5, 0.11, 0.9, (rand() - 0.5) * 0.35)
        quills.add(rand() < 0.5 ? c : c.map((x, i) => (i % 2 === 0 ? -x : x)), p, u, v, { h: 0.12, cap: 0, lean: 0.2, color: tint(rand, greens), foot: 0.5, hug: crown.field })
      },
    }
  })
  return built([trunk, crown], quills)
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = seeded(4242)
  const bark: Part[] = [tube('trunk', [[0, -0.2, 0], [0.12, 0.9, 0.05], [0.02, 1.7, -0.04]], [0.52, 0.4, 0.36], 0)]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3
    bark.push(tube('root', [[Math.cos(a) * 0.85, -0.15, Math.sin(a) * 0.85], [Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3]], [0.16, 0.1], 0.25))
  }
  // a few thick limbs, each kinked (gnarled) on its way out
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + (rand() - 0.5) * 0.6
    const c = Math.cos(a)
    const s = Math.sin(a)
    const k1 = (rand() - 0.5) * 0.5
    bark.push(
      tube(
        'limb',
        [[0.02, 1.55, -0.04], [c * 0.75 - s * k1, 2.35, s * 0.75 + c * k1], [c * 1.55 + s * k1, 2.9, s * 1.55 - c * k1], [c * 2.2, 3.5, s * 2.2]],
        [0.3, 0.22, 0.15, 0.09],
        0.22,
      ),
    )
  }
  bark.push(tube('limb', [[0, 1.6, 0], [0.2, 2.6, 0.1], [-0.1, 3.6, 0.2]], [0.26, 0.18, 0.1], 0.2))
  const trunk = paperBody({
    parts: bark,
    min: [-2.6, -0.2, -2.6],
    max: [2.6, 3.9, 2.6],
    h: 0.055,
    error: 0.035,
    vox: 0.07,
    tileW: 0.12,
    tileH: 0.09,
    colors: ['#5e4a3d', '#43352c'],
    regionOf: barkRegion('blocks'),
  })
  // a broad, spreading dome
  const blobs: Part[] = [ellipsoid('crown', [0, 4.3, 0], [2.0, 1.25, 2.0], 0.5)]
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + (rand() - 0.5) * 0.4
    const d = 1.95 + rand() * 0.3
    blobs.push(ellipsoid('crown', [Math.cos(a) * d, 3.8 + rand() * 0.4, Math.sin(a) * d], [1.1, 0.8, 1.1], 0.55))
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.7
    blobs.push(ellipsoid('crown', [Math.cos(a) * 0.85, 4.95, Math.sin(a) * 0.85], [0.95, 0.8, 0.95], 0.55))
  }
  const crown = backingBody(blobs, [-3.7, 2.5, -3.7], [3.7, 6.1, 3.7], 0.11, '#1c3d22')

  const quills = new Quills()
  const greens = ['#2f6a33', '#3d7a38', '#25592e', '#4f8a3e', '#2e6340', '#5c8a38']
  const spacing = new Spacing(0.8)
  const tight = (R: number, n: V3, p: V3, turns: number) => {
    const c = coil(0.08 * R, R, turns, 0.13, false, 0.85)
    const [u, v] = frameAcross(n, rand() * TAU)
    quills.add(c, p, u, v, { h: 0.08 + R * 0.14, cap: 0, z0: -0.02, lean: -0.35, color: tint(rand, greens), foot: 0.45, hug: crown.field })
  }
  // big tight coils first, then small ones in the gaps
  glue(crown.geometry, rand, spacing, quills, 8000, 30, (p, n) => {
    const R = 0.34 + rand() * 0.12
    return { r: R, gap: 0.9, draw: () => tight(R, n, p, 2.5 + rand() * 0.5) }
  })
  glue(crown.geometry, rand, spacing, quills, 10200, 60, (p, n) => {
    const R = 0.16 + rand() * 0.06
    return { r: R, gap: 0.9, draw: () => tight(R, n, p, 1.7) }
  })
  return built([trunk, crown], quills)
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = seeded(3131)
  const bark: Part[] = [ellipsoid('base', [0, 0.05, 0], [0.26, 0.22, 0.26], 0)]
  // a shrubby few stems from the base
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + (rand() - 0.5) * 0.5
    const c = Math.cos(a)
    const s = Math.sin(a)
    bark.push(tube('stem', [[0, 0, 0], [c * 0.3, 0.9, s * 0.3], [c * 0.55 - s * 0.15, 1.6, s * 0.55 + c * 0.15], [c * 0.85, 2.3, s * 0.85]], [0.14, 0.11, 0.085, 0.06], 0.1))
  }
  const trunk = paperBody({
    parts: bark,
    min: [-1.2, -0.2, -1.2],
    max: [1.2, 2.5, 1.2],
    h: 0.035,
    error: 0.02,
    vox: 0.05,
    tileW: 0.08,
    tileH: 0.06,
    colors: ['#8a7862', '#6d5d4b'],
    regionOf: barkRegion('blocks'),
  })
  const blobs: Part[] = [ellipsoid('crown', [0, 2.65, 0], [1.35, 0.95, 1.35], 0.5)]
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + (rand() - 0.5) * 0.4
    blobs.push(ellipsoid('crown', [Math.cos(a) * 1.1, 2.35 + rand() * 0.5, Math.sin(a) * 1.1], [0.78, 0.7, 0.78], 0.5))
  }
  blobs.push(ellipsoid('crown', [0.1, 3.3, -0.05], [0.78, 0.66, 0.78], 0.5))
  const crown = backingBody(blobs, [-2.2, 1.3, -2.2], [2.2, 4.1, 2.2], 0.09, '#52695a')

  const quills = new Quills()
  const leaves = ['#8ea58a', '#9fb39a', '#7c937a', '#abbba2', '#869d86']
  const whites = ['#fbf8f0', '#f4efe2', '#fffdf7']
  const yellows = ['#f2c12e', '#f5b81f']
  const spacing = new Spacing(0.7)
  // white quilled flowers in twos and threes: five teardrop petals round a yellow coil, cupped up like a trumpet
  const PR = 0.08
  const petal = pinch(coil(0.02, PR, 0.75, 0.07, true, 1.1), PR, 'tear', 1.35)
  const tipX = PR * 1.35
  const flower = (at: V3, n: V3) => {
    const [u, v] = frameAcross(n, rand() * TAU)
    const white = tint(rand, whites, 0.03)
    for (let k = 0; k < 5; k++) {
      // the petal's point to the middle: turned half a turn, then out along its spoke
      const c = place(place(petal, Math.PI, tipX + 0.03, 0), (k / 5) * TAU, 0, 0)
      quills.add(c, at, u, v, { h: 0.05, cap: 0, bend: -2.6, color: white, foot: 0.72 })
    }
    quills.add(coil(0.005, 0.04, 1.4, 0.04, false, 1.2), at, u, v, { h: 0.06, cap: 0, color: tint(rand, yellows, 0.04), foot: 0.7 })
  }
  // the clusters spread evenly over the crown (a Fibonacci sphere, the underside left out), each dropped onto the
  // backing along its ray from the crown's middle
  const mid: V3 = [0, 2.7, 0]
  const N = 17
  for (let i = 0; i < N; i++) {
    const y = 0.95 - (i / (N - 1)) * 1.45
    const rr = Math.sqrt(1 - y * y)
    const th = i * 2.399963 + 0.4
    const dir: V3 = [Math.cos(th) * rr, y * 0.75, Math.sin(th) * rr]
    let t = 3
    while (t > 0 && crown.field(...add(mid, dir, t)) > 0) t -= 0.02
    const p = add(mid, dir, t + 0.01)
    const n = gradientOf(crown.field, p)
    spacing.put(p, 0.36)
    const [a, b] = frameAcross(n, rand() * TAU)
    const count = 2 + (rand() < 0.6 ? 1 : 0)
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * TAU + rand() * 0.5
      const off = add(add([0, 0, 0], a, Math.cos(ang) * 0.17), b, Math.sin(ang) * 0.17)
      let q = add(p, off)
      q = add(q, n, -crown.field(...q))
      flower(add(q, n, 0.03), norm(add(add(n, UP, 0.25), off, 1.6)))
    }
  }
  // grey-green teardrop leaves over the rest
  glue(crown.geometry, rand, spacing, quills, 10300, 50, (p, n) => {
    const R = 0.2 + rand() * 0.08
    return {
      r: R * 1.15,
      gap: 0.7,
      draw: () => {
        const c = pinch(coil(0.1 * R, R, 1.3, 0.1, true, 0.95), R, 'tear', 1.3)
        const [u, v] = frameAcross(n, rand() * TAU)
        quills.add(c, p, u, v, { h: 0.075, cap: 0, z0: -0.02, lean: -0.3, color: tint(rand, leaves, 0.08), foot: 0.5, hug: crown.field })
      },
    }
  })
  return built([trunk, crown], quills)
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

function paloVerde(): TreeBuilt {
  const rand = seeded(777)
  const bark: Part[] = [tube('trunk', [[0, -0.2, 0], [0.06, 0.6, 0.02], [0, 1.05, 0]], [0.2, 0.15, 0.13], 0)]
  /** where sprigs grow: a point on a twig and the way it points */
  const tips: { p: V3; d: V3; r: number }[] = []
  const zig = (from: V3, out: V3, up: number, len: number, n: number, r0: number, r1: number, swing: number) => {
    const side = norm(cross(out, UP))
    const pts: V3[] = [from]
    let p = from
    for (let k = 1; k <= n; k++) {
      const sw = (k % 2 ? 1 : -1) * swing * (0.8 + rand() * 0.4)
      p = add(add(add(p, out, len), UP, up * len), side, sw)
      pts.push(p)
    }
    bark.push(tube('limb', pts, pts.map((_, k) => r0 + ((r1 - r0) * k) / n), 0.08))
    return pts
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.5 + (rand() - 0.5) * 0.5
    const out: V3 = [Math.cos(a), 0, Math.sin(a)]
    const limb = zig([0, 1.0, 0], out, 1.25 - i * 0.08, 0.62, 4, 0.11, 0.06, 0.26)
    // twigs off the upper joints, zig-zagging on outward and up
    for (let k = 2; k <= 4; k++) {
      for (const turn of [-0.9, 0.9]) {
        const b = a + turn + (rand() - 0.5) * 0.5
        const tout: V3 = [Math.cos(b), 0, Math.sin(b)]
        const tw = zig(limb[k]!, tout, 0.8 + rand() * 0.5, 0.42, 2, 0.055, 0.05, 0.14)
        for (let j = 1; j < tw.length; j++) {
          tips.push({ p: tw[j]!, d: norm(add(tout, UP, 0.9)), r: 0.05 })
          tips.push({ p: add(tw[j - 1]!, add(tw[j]!, tw[j - 1]!, -1), 0.55), d: norm(add(tout, UP, 0.3)), r: 0.05 })
        }
      }
    }
    for (let k = 2; k <= 4; k++) tips.push({ p: limb[k]!, d: norm(add(out, UP)), r: 0.06 })
  }
  const trunk = paperBody({
    parts: bark,
    min: [-3.3, -0.2, -3.3],
    max: [3.3, 4.8, 3.3],
    h: 0.05,
    error: 0.045,
    vox: 0.08,
    tileW: 0.065,
    tileH: 0.05,
    colors: ['#78a83e', '#8fbd4c', '#5f8c33'],
    regionOf: (p) => {
      const c = cell(Math.floor(p[0] / 0.3), Math.floor(p[1] / 0.3), Math.floor(p[2] / 0.3))
      return c < 0.55 ? 0 : c < 0.85 ? 1 : 2
    },
  })

  const quills = new Quills()
  const leafy = ['#9cc04a', '#86b03e', '#b3cf5a']
  const yellows = ['#ffe03a', '#fff06a', '#ffd83a', '#ffe95a']
  // quilled sprigs out of the twigs: a stem strip, a small green coil or two low on it and a raceme of tight yellow
  // coils up its end; round after round over every twig, so the budget runs out evenly over the whole tree
  const order = tips.map((t) => ({ t, k: rand() }))
  order.sort((a, b) => a.k - b.k)
  const flat = { cap: 0, z0: -0.02, foot: 0.75 }
  for (let round = 0; round < 3; round++)
    for (const { t } of order) {
      if (quills.triangles > 8200) break
      const d = norm(add(t.d, [(rand() - 0.5) * 1.3, (rand() - 0.35) * 0.9, (rand() - 0.5) * 1.3]))
      // the sprig's plane holds d
      const [v] = frameAcross(d, rand() * TAU)
      const L = 0.35 + rand() * 0.3
      const o = add(t.p, d, t.r * 0.5)
      quills.add(stem(L, (rand() - 0.5) * 0.1, 3), o, d, v, { ...flat, h: 0.04, color: tint(rand, ['#6e9a34', '#7fa83a'], 0.05) })
      if (rand() < 0.7) {
        const R = 0.04 + rand() * 0.015
        const side = rand() < 0.5 ? 1 : -1
        // a small green coil, or an eye (a leaflet) angled off the stem
        const c =
          rand() < 0.5
            ? place(coil(0.005, R, 1.4, 0.035, false, 1.2), rand() * TAU, 0.3 * L, side * (R + 0.004))
            : place(pinch(coil(0.006, R, 0.8, 0.035, true, 1.2), R, 'eye', 1.7), side * 0.7, 0.3 * L + R * 1.2, side * (R * 1.2 + 0.004))
        quills.add(c, o, d, v, { ...flat, h: 0.04, color: tint(rand, leafy, 0.06) })
      }
      const blooms = 3 + Math.floor(rand() * 3)
      for (let k = 0; k < blooms; k++) {
        const R = 0.045 + rand() * 0.025
        const along = k === 0 ? L + R : L * (0.55 + 0.45 * (k / blooms))
        const side = k === 0 ? 0 : (k % 2 ? 1 : -1) * (R + 0.005)
        const c = place(coil(0.005, R, 2.0, 0.035, false, 1.2), rand() * TAU, along, side)
        quills.add(c, o, d, v, { ...flat, h: 0.045, color: tint(rand, yellows, 0.05) })
      }
    }
  return built([trunk], quills)
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Quilling',
  blurb: 'Quilled paper: strips on edge rolled into coils, S-scrolls and teardrops, glued over a dark backing on tile-mosaic limbs',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
