// PROTOTYPE — each kind's fruit, lying on the ground as it falls (base at y = 0), small enough to draw by the hundred
// instanced (≤ ~300 triangles): an SDF shape in the tile-mosaic paper, the tiny tiles making the scales and grain.
// The ones a few centimetres across are shown at ×3, so they still read from where the gardener stands.
//   anacahuita   a bunch of three ivory drupes on green stalks, each in a green star-shaped cap (calyx)
//   encino       an acorn lying on its side, its cup of rows of grey-brown scales over a glossy brown nut
//   palo verde   a slim flat bean pod, green at the stalk turning tan to the beak, bumped over its seeds
//   sabino       a round cone of wrinkled shield-shaped scales, green-tan, each with a small point in the middle
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, smin, squashed, tube } from '../../paper/sdf'
import type { TreeBuilt, TreeKind } from '../types'
import { built, cell, paperPiece } from './kit'

const X3 = 3
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** an orthonormal frame with its first axis along `a` */
const frame = (a: V3): [V3, V3, V3] => {
  const x = norm(a)
  const y = norm(cross(Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x))
  return [x, cross(x, y), y]
}

/** a part cut by a plane: only what's on the side of `n` below `c` along it is kept (a hard edge, as scissors leave) */
function cut(p: Part, c: V3, n: V3): Part {
  return { ...p, dist: (x, y, z) => Math.max(p.dist(x, y, z), (x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) }
}

// ── encino: an acorn ───────────────────────────────────────────────────────────────────────────────────────────────

function acorn(): TreeBuilt {
  // along its axis: the cup at u = 0, the tip at u = L; lying on its side, the heavier cup end a little raised
  const s = X3 * 0.01
  const tilt = -0.14
  const ax: V3 = [Math.cos(tilt), Math.sin(tilt), 0]
  const at = (u: number): V3 => [ax[0] * u * s, ax[1] * u * s, 0]
  const axes = frame(ax)
  const L = 2.5
  const nut = ellipsoid('nut', at(1.35), [1.12 * s, 0.74 * s, 0.74 * s], 0, axes)
  const tipCone = tube('tip', [at(1.9), at(L)], [0.42 * s, 0.07 * s], 0.18 * s)
  const cup = cut(ellipsoid('cup', at(0.72), [0.74 * s, 0.9 * s, 0.9 * s], 0, axes), at(1.0), ax)
  const stalk = tube('stalk', [at(0.1), at(-0.3)], [0.13 * s, 0.1 * s], 0.08 * s)
  const parts = [nut, tipCone, cup, stalk]
  const u = (p: V3) => dot(p, ax) / s
  return built([
    paperPiece(parts, {
      min: [-0.5 * s, -1.1 * s, -1.1 * s],
      max: [2.7 * s, 1.1 * s, 1.1 * s],
      h: 0.06 * s,
      budget: 300,
      colors: { nut: '#83522a', nut2: '#946032', pale: '#c49a5c', tip: '#4d321c', cup: '#8b7a53', cup2: '#a39064', cup3: '#6c5d3d', rim: '#574a30', stalk: '#5b4a30' },
      regionOf: (p) => {
        const uu = u(p)
        if (uu < 0.05) return 'stalk'
        const across = [p[0] - ax[0] * uu * s, p[1] - ax[1] * uu * s, p[2]] as V3
        const r = Math.hypot(...across) / s
        if (uu < 1.02 && r > 0.55) {
          // the cup: rows of scales, brick-offset, each its own shade; the lip darker
          if (uu > 0.92) return 'rim'
          const a = Math.atan2(dot(across, axes[2]), dot(across, axes[1]))
          const row = Math.floor(uu / 0.2)
          const v = cell(Math.floor((a / (Math.PI * 2)) * 11 + row * 0.5), row, 5)
          return v < 0.45 ? 'cup' : v < 0.8 ? 'cup2' : 'cup3'
        }
        if (uu < 1.12) return 'pale'
        if (uu > 2.25) return 'tip'
        // faint stripes down the nut
        const a = Math.atan2(dot(across, axes[2]), dot(across, axes[1]))
        return Math.floor((a / (Math.PI * 2)) * 14 + uu * 0.3) % 2 ? 'nut' : 'nut2'
      },
      vox: 0.04 * s,
      tile: [0.2 * s, 0.15 * s],
      ground: true,
    }),
  ])
}

// ── sabino: a round scaly cone ─────────────────────────────────────────────────────────────────────────────────────

function sabinoCone(): TreeBuilt {
  const s = X3 * 0.0125
  // shield scales round a small core: a Fibonacci spread of low domes, hard against each other so the grooves between
  // them are crisp, each with a small point (the umbo) in its middle, each cut from its own shade of paper
  const N = 11
  const centres: V3[] = []
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 2
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.399963 + 0.4
    centres.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  const parts: Part[] = [ellipsoid('ball', [0, 0, 0], [0.62 * s, 0.62 * s, 0.62 * s], 0)]
  for (const c of centres) {
    parts.push(ellipsoid('scale', add([0, 0, 0], c, 0.42 * s), [0.5 * s, 0.6 * s, 0.6 * s], 0, frame(c)))
    parts.push(tube('umbo', [add([0, 0, 0], c, 0.86 * s), add([0, 0, 0], c, 1.0 * s)], [0.11 * s, 0.03 * s], 0.06 * s))
  }
  // the stalk, where it snapped off the twig
  parts.push(tube('stalk', [[0, -0.8 * s, 0], [0.04 * s, -1.08 * s, 0.1 * s]], [0.1 * s, 0.07 * s], 0.05 * s))
  // lying a little on its side
  const rot = new THREE.Matrix4().makeRotationZ(0.9)
  const inv = rot.clone().invert()
  const v = new THREE.Vector3()
  const field = (x: number, y: number, z: number) => {
    v.set(x, y, z).applyMatrix4(inv)
    let d = 1e9
    for (const p of parts) d = smin(d, p.dist(v.x, v.y, v.z), p.k)
    return d
  }
  return built([
    paperPiece(field, {
      min: [-1.3 * s, -1.3 * s, -1.3 * s],
      max: [1.3 * s, 1.3 * s, 1.3 * s],
      h: 0.06 * s,
      budget: 300,
      normalWeight: 3,
      colors: { light: '#c3a66a', mid: '#9a7f48', dark: '#654f2c', gLight: '#aaa463', gMid: '#817e3f', gDark: '#57552b', stalk: '#5a4a2c' },
      regionOf: ([x, y, z]) => {
        v.set(x, y, z).applyMatrix4(inv)
        if (v.y < -0.84 * s) return 'stalk'
        const p = norm([v.x, v.y, v.z])
        // which scale: the nearest centre; each shield pale where it bulges in the middle, darker toward its creased
        // edges, some still green, so the shields read one by one
        let d1 = 9
        let k = 0
        centres.forEach((c, i) => {
          const d = 1 - dot(p, c)
          if (d < d1) {
            d1 = d
            k = i
          }
        })
        const g = k % 4 === 1 ? 'g' : ''
        const tone = d1 < 0.045 ? 'Light' : d1 < 0.12 ? 'Mid' : 'Dark'
        return g ? `g${tone}` : tone.toLowerCase()
      },
      vox: 0.03 * s,
      tile: [0.1 * s, 0.075 * s],
      ground: true,
    }),
  ])
}

// ── anacahuita: a bunch of drupes ──────────────────────────────────────────────────────────────────────────────────

function drupes(): TreeBuilt {
  const s = X3 * 0.01
  // three drupes on their own short stalks from one point, lying fanned out on the ground
  const root: V3 = [0, 0.62 * s, 0]
  const dirs: V3[] = [norm([1, -0.12, -0.95]), norm([1, -0.14, 0.02]), norm([0.62, -0.12, 1])]
  const len = [1.0, 1.06, 0.92]
  const parts: Part[] = [tube('stalk', [add(root, [-1.1, 0.2, -0.15], s), add(root, [-0.45, 0.06, 0], s), root], [0.11 * s, 0.1 * s, 0.09 * s], 0)]
  const cups: { base: V3; ax: V3; axes: [V3, V3, V3] }[] = []
  dirs.forEach((d, i) => {
    const base = add(root, d, 0.62 * s)
    const axes = frame(d)
    const k = len[i]!
    parts.push(tube('stem', [root, add(root, d, 0.35 * s), base], [0.08 * s, 0.07 * s, 0.07 * s], 0.05 * s))
    // the drupe: an egg drawn out to a point, away from the stalk
    parts.push(ellipsoid('drupe', add(base, d, 0.82 * k * s), [0.8 * k * s, 0.58 * k * s, 0.58 * k * s], 0, axes))
    parts.push(tube('point', [add(base, d, 1.2 * k * s), add(base, d, 1.78 * k * s)], [0.36 * k * s, 0.05 * s], 0.18 * s))
    // the calyx: a shallow cup round the stalk end, its lip standing a little proud of the drupe
    parts.push(cut(ellipsoid('calyx', add(base, d, 0.3 * s), [0.3 * s, 0.5 * s, 0.5 * s], 0.03 * s, axes), add(base, d, 0.44 * s), d))
    cups.push({ base, ax: d, axes })
  })
  return built([
    paperPiece(parts, {
      min: [-1.5 * s, -0.8 * s, -3 * s],
      max: [3 * s, 1.4 * s, 3 * s],
      h: 0.07 * s,
      budget: 300,
      colors: { ivory: '#f2ecd4', ivory2: '#e7dcb8', cream: '#faf6e8', cap: '#6a8b35', cap2: '#84a347', stem: '#6d7b3a' },
      regionOf: (p) => {
        // the nearest drupe's frame
        let best = 9
        let bi = 0
        cups.forEach((c, i) => {
          const q = add(c.base, c.ax, 0.8 * s)
          const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
          if (d < best) {
            best = d
            bi = i
          }
        })
        const c = cups[bi]!
        const rel: V3 = [p[0] - c.base[0], p[1] - c.base[1], p[2] - c.base[2]]
        const u = dot(rel, c.ax) / s
        if (u < 0.06) return 'stem'
        // the calyx: the green cup, up to its lip
        if (u < 0.44) return u < 0.25 ? 'cap' : 'cap2'
        const h = cell(Math.floor(p[0] / (0.25 * s)), Math.floor(p[1] / (0.25 * s)), Math.floor(p[2] / (0.25 * s)))
        return h < 0.5 ? 'ivory' : h < 0.8 ? 'ivory2' : 'cream'
      },
      vox: 0.04 * s,
      tile: [0.17 * s, 0.13 * s],
      ground: true,
    }),
  ])
}

// ── palo verde: a bean pod ─────────────────────────────────────────────────────────────────────────────────────────

function pod(): TreeBuilt {
  const L = 0.085
  const seeds = [0.22, 0.4, 0.57, 0.73]
  // the pod's line: a gentle curve in plan; its girth bulging over each seed, pinched between, drawn out to a beak
  const n = 26
  const pts: V3[] = []
  const radii: number[] = []
  const zc = (t: number) => Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 0.008 - 0.004
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([(t - 0.5) * L, 0, zc(t)])
    const bump = Math.max(...seeds.map((c) => Math.exp(-(((t - c) / 0.06) ** 2))))
    const ends = Math.min(1, t / 0.1) * Math.min(1, (1 - t) / 0.2) ** 1.4
    radii.push(0.0007 + (0.0034 + 0.0032 * bump) * Math.sqrt(ends))
  }
  // flat: squashed to under half its width top to bottom
  const flat = squashed(tube('pod', pts, radii, 0), [0, 0, 0], [0, 1, 0], 0.42)
  const stalk = tube('stalk', [pts[0]!, [-L / 2 - 0.01, 0.0005, -0.006]], [0.0013, 0.001], 0.001)
  return built([
    paperPiece([flat, stalk], {
      min: [-L / 2 - 0.013, -0.005, -0.013],
      max: [L / 2 + 0.004, 0.005, 0.012],
      h: 0.0009,
      budget: 300,
      normalWeight: 2.5,
      colors: { green: '#7fa441', green2: '#98b64e', olive: '#b4b562', tan: '#cfb47c', tan2: '#c2a468', seed: '#dcc995', suture: '#6f6a36', stalk: '#6a8638' },
      regionOf: ([x, y, z]) => {
        const t = x / L + 0.5
        if (t < 0.004) return 'stalk'
        const i = Math.round(Math.max(0, Math.min(1, t)) * n)
        // the seams along both edges
        if (Math.abs(z - zc(t)) > radii[i]! * 0.82) return 'suture'
        // green at the stalk ripening to tan toward the beak, the change ragged
        const h = cell(Math.floor(x / 0.004), Math.floor(z / 0.004), 2)
        const g = t + (h - 0.5) * 0.12
        const onSeed = seeds.some((c) => Math.abs(t - c) < 0.035) && y > 0.0012
        if (g < 0.36) return 'green'
        if (g < 0.5) return 'green2'
        if (g < 0.6) return 'olive'
        return onSeed ? 'seed' : h < 0.6 ? 'tan' : 'tan2'
      },
      vox: 0.0007,
      tile: [0.0036, 0.0028],
      ground: true,
    }),
  ])
}

const FRUIT: Record<TreeKind, () => TreeBuilt> = { anacahuita: drupes, encino: acorn, paloVerde: pod, sabino: sabinoCone }
/** One of the kind's fruit, lying on the ground (base at y = 0), to be drawn instanced. */
export const fruit = (kind: TreeKind): TreeBuilt => FRUIT[kind]()
