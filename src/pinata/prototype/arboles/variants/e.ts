// PROTOTYPE — variant E, "Papel plegado": the garden's trees folded from sheets of paper, origami and pop-up. Crowns
// are pleated lanterns and folding fans (many soft accordion pleats, so they read round, not faceted), trunks are
// folded-card tubes with a glue seam, and the small parts (leaves, lilies, stars) are plain coloured paper folded once
// or twice. Every facet is flat, so a pleat is two-tone (a lit face and a shadowed one); the mountain folds crack
// white, the valleys are inked dark, and cut edges show the white core. The big panels wear the tile-mosaic paper.
import * as THREE from 'three'
import { seeded } from '../../paper/flaps'
import { HEIGHT, type TreeBuilt, type TreeKind, type TreeVariant } from '../types'
import { type V3, Sheet, add, ball, cardTube, comb, cross, diamondLantern, fan, lantern, leaf, lily, mosaic, mul, norm, plainPaper, ribbon, star, sub, withFolds, WHITE } from './e/fold'

const C = (h: string) => new THREE.Color(h)
const pick = <T>(xs: T[], r: number) => xs[Math.min(xs.length - 1, Math.floor(r * xs.length))]!
const jit = (c: THREE.Color, r: number, amt = 0.08) => c.clone().multiplyScalar(1 - amt + r * amt * 2)
const NONE = C('#ffffff')

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material }

/** a folded sheet in the tile-mosaic paper (the big panels) */
function mosaicPart(
  s: Sheet,
  colors: string[],
  o: { tile: number; patch: number; pick?: (p: V3, r: number) => number; ridge: number; valley: number; hem: number; back?: boolean | THREE.Color; ridgeMix?: number },
): Part {
  const geometry = s.geometry()
  const m = mosaic(geometry, colors, {
    tileW: o.tile,
    tileH: o.tile * 0.76,
    vox: 0.08,
    patch: o.patch,
    pick: o.pick ?? ((_p, r) => Math.floor(r * colors.length) % colors.length),
  })
  withFolds(m as THREE.MeshStandardMaterial, { ridge: o.ridge, valley: o.valley, hem: o.hem, back: o.back === true ? WHITE : o.back || null, ridgeMix: o.ridgeMix })
  return { geometry, material: m }
}

/** a folded sheet in plain coloured paper (vertex colours) */
function plainPart(s: Sheet, o: { ridge: number; valley: number; hem: number; back?: THREE.Color | null; ridgeMix?: number; glow?: string }): Part {
  const material = plainPaper({ ...o, back: o.back ?? null })
  // bright paper (the yellow stars) keeps its colour in the shade
  if (o.glow) material.emissive = C(o.glow)
  return { geometry: s.geometry(), material }
}

const built = (parts: Part[]): TreeBuilt => ({
  meshes: parts,
  triangles: parts.reduce((n, p) => n + p.geometry.attributes.position!.count / 3, 0),
})

const outward = (a: number): V3 => [Math.cos(a), 0, Math.sin(a)]
const tangent = (a: number): V3 => [-Math.sin(a), 0, Math.cos(a)]

/** a crown's lobes, as ellipsoids (radius `a` round, `b` up), for placing things on its outside */
type Lobe = { c: V3; a: number; b: number }
/** where a ray from `from` along `n` last leaves the lobes' union, and the surface's normal there */
function shellPoint(lobes: Lobe[], from: V3, n: V3): { p: V3; n: V3 } | null {
  let best: { p: V3; n: V3 } | null = null
  let far = -Infinity
  for (const l of lobes) {
    // scale to a unit sphere
    const o: V3 = [(from[0] - l.c[0]) / l.a, (from[1] - l.c[1]) / l.b, (from[2] - l.c[2]) / l.a]
    const d: V3 = [n[0] / l.a, n[1] / l.b, n[2] / l.a]
    const A = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
    const B = o[0] * d[0] + o[1] * d[1] + o[2] * d[2]
    const Cc = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1
    const disc = B * B - A * Cc
    if (disc <= 0) continue
    const t = (-B + Math.sqrt(disc)) / A
    if (t > far) {
      far = t
      const p = add(from, mul(n, t))
      best = { p, n: norm([(p[0] - l.c[0]) / (l.a * l.a), (p[1] - l.c[1]) / (l.b * l.b), (p[2] - l.c[2]) / (l.a * l.a)]) }
    }
  }
  return best
}
/** random unit directions with y ≥ minY */
function directions(rand: () => number, count: number, minY: number, maxY = 1) {
  const out: V3[] = []
  while (out.length < count) {
    const v: V3 = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]
    const l = Math.hypot(...v)
    if (l > 1 || l < 0.2) continue
    const n = mul(v, 1 / l)
    if (n[1] < minY || n[1] > maxY) continue
    out.push(n)
  }
  return out
}
/** a leaf lying on the crown like a shingle: rooted just under the surface, pointing down it, lifted a little */
function shingleLeaf(s: Sheet, rand: () => number, at: { p: V3; n: V3 }, o: { length: number; width: number; lift: number; color: THREE.Color }) {
  const n = at.n
  const down = norm(sub([0, -1, 0], mul(n, -n[1])))
  const side = cross(n, down)
  const dir = norm(comb([down, 1], [side, (rand() - 0.5) * 1.4], [n, o.lift]))
  leaf(s, { base: add(at.p, mul(n, -0.05)), dir, up: n, length: o.length, width: o.width, fold: 0.5, droop: 0.04, color: o.color })
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// A tall pleated column (a lantern stretched into a flame) wearing tiers of drooping folding fans: the feathery,
// weeping sprays. A fluted, buttressed card trunk.

function sabino(): TreeBuilt {
  const H = HEIGHT.sabino
  const rand = seeded(11)
  // trunk: seven flutes, flaring into buttresses at the ground
  const bark = new Sheet()
  const ys = [-0.1, 0.18, 0.5, 0.95, 1.6, 2.4, 3.3]
  cardTube(bark, {
    path: ys.map((y, k) => [0.03 * Math.sin(k * 1.3), y, 0.02 * k] as V3),
    radius: [1.02, 0.78, 0.6, 0.5, 0.44, 0.4, 0.34],
    flute: [0.42, 0.36, 0.28, 0.2, 0.14, 0.1, 0.08],
    sides: 7,
    seam: true,
    twist: 0.06,
    color: () => NONE,
  })
  // the column: widest low down, drawn up into a rounded flame
  const y0 = 2.15
  const R = 2.05
  const colH = H - y0
  const prof = (t: number): [number, number] => {
    // t = 0 top … 1 bottom
    // a superellipse: straight-sided, rounded at both ends, a little narrower at the top
    const u = Math.abs(2 * t - 1)
    const r = R * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 1 / 2.4) * (0.8 + 0.2 * t)
    return [r, y0 + colH * (1 - t)]
  }
  const crown = new Sheet()
  lantern(crown, {
    c: [0, 0, 0],
    axis: [0, 1, 0],
    shape: prof,
    pleats: 34,
    rings: 18,
    depth: 0.12,
    twist: 0.9,
    bump: (phi, t) => 1 + 0.05 * Math.sin(phi * 3 + t * 5) + 0.04 * Math.sin(phi * 5 - t * 7),
    color: () => NONE,
  })
  // tiers of drooping fans, rooted just inside the column
  const radiusAt = (y: number) => {
    const t = 1 - (y - y0) / colH
    return prof(Math.min(1, Math.max(0, t)))[0]
  }
  const tiers = [2.9, 3.6, 4.3, 5.0, 5.7, 6.4, 7.1, 7.8, 8.4]
  tiers.forEach((y, ti) => {
    const r = radiusAt(y)
    const count = Math.max(4, Math.round(r * 5.2))
    for (let k = 0; k < count; k++) {
      const a = ((k + (ti % 2) * 0.5) / count) * Math.PI * 2 + rand() * 0.25
      const d = outward(a)
      const len = 0.7 + 0.5 * (r / R) + rand() * 0.2
      const dir = norm(add(d, [0, 0.25, 0]))
      const side = tangent(a)
      fan(crown, {
        root: add(mul(d, r * 0.82), [0, y + (rand() - 0.5) * 0.2, 0]),
        dir,
        side,
        up: cross(side, dir),
        length: len,
        spread: 0.42 + rand() * 0.12,
        blades: 8,
        rows: 4,
        pleat: len * 0.13,
        droop: len * (0.75 + rand() * 0.25),
        pink: 0.1,
        curl: len * 0.06,
        color: () => NONE,
      })
    }
  })
  return built([
    mosaicPart(bark, ['#8a5a3c', '#9d6b47', '#76492f', '#a67552'], { tile: 0.07, patch: 0.3, ridge: 0.009, valley: 0.018, hem: 0.01 }),
    mosaicPart(crown, ['#4b8c79', '#3d7a69', '#5c9e88', '#6aac95', '#356d5f'], {
      tile: 0.085,
      patch: 0.35,
      pick: (p, r) => {
        // sunlit tops a shade lighter, the insides darker
        const hr = Math.hypot(p[0], p[2])
        const lift = (p[1] - 2) / 7 + hr / 3
        const k = Math.min(4, Math.max(0, Math.floor(r * 3 + lift * 1.2)))
        return [4, 1, 0, 2, 3][k]!
      },
      ridge: 0.009,
      valley: 0.012,
      hem: 0.012,
      back: C('#e8eee2'),
    }),
  ])
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// A broad dome of pleated panels: a core of diamond-folded lanterns (a big low one, a ring round it, one on top)
// shingled all over with broad folding fans lying down it, their pinked rims and white backs catching the light. A
// stout card trunk splitting into four gnarled limbs.

function encino(): TreeBuilt {
  const rand = seeded(23)
  const bark = new Sheet()
  cardTube(bark, {
    path: [
      [0, -0.1, 0],
      [0.02, 0.25, 0],
      [0.05, 0.8, 0.02],
      [0.03, 1.4, 0.05],
      [0, 1.85, 0.02],
    ],
    radius: [0.52, 0.4, 0.34, 0.33, 0.3],
    seam: true,
    twist: 0.05,
    color: () => NONE,
  })
  const limbs = 4
  for (let k = 0; k < limbs; k++) {
    const a = (k / limbs) * Math.PI * 2 + 0.4
    const d = outward(a)
    const s = tangent(a)
    const bend = (rand() - 0.5) * 0.5
    cardTube(bark, {
      path: [
        [d[0] * 0.05, 1.55, d[2] * 0.05],
        comb([d, 0.55], [s, bend], [[0, 1, 0], 2.25]),
        comb([d, 1.05], [s, -bend * 0.6], [[0, 1, 0], 2.8]),
        comb([d, 1.55], [s, bend * 0.3], [[0, 1, 0], 3.35]),
      ],
      radius: [0.22, 0.18, 0.15, 0.12],
      seam: k % 2 === 0,
      tip: 0.2,
      color: () => NONE,
    })
  }
  const crown = new Sheet()
  const lobes: Lobe[] = [{ c: [0, 3.95, 0], a: 2.2, b: 1.3 }]
  // the core: a big low lantern in the middle, a ring of smaller ones round it and one on top (mostly under the fans)
  diamondLantern(crown, { c: [0, 3.95, 0], axis: [0, 1, 0], shape: ball(2.2, 1.3, 0.35), around: 24, rings: 12, depth: 0.2, twist: 0.3, color: () => NONE })
  const ring = 6
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2 + 0.2
    const d = outward(a)
    const rr = 1.85 + (k % 2) * 0.2
    const y = 3.65 + (k % 2) * 0.45 + rand() * 0.15
    const r = 1.0 + rand() * 0.16
    lobes.push({ c: [d[0] * rr, y, d[2] * rr], a: r, b: r * 0.86 })
    diamondLantern(crown, { c: [d[0] * rr, y, d[2] * rr], axis: [0, 1, 0], shape: ball(r, r * 0.86, 0.2), around: 16, rings: 9, depth: 0.2, phase: rand(), color: () => NONE })
  }
  lobes.push({ c: [0.25, 4.85, -0.15], a: 1.25, b: 0.95 })
  diamondLantern(crown, { c: [0.25, 4.85, -0.15], axis: [0, 1, 0], shape: ball(1.25, 0.95), around: 18, rings: 9, depth: 0.2, color: () => NONE })
  // shingled all over with broad folding fans, each lying down the crown from its root: the dense oak leafage
  const fans = 108
  for (let k = 0; k < fans; k++) {
    // a Fibonacci spiral over the crown, thinned underneath
    const y = 1 - ((k + 0.5) / fans) * 1.6
    const rr = Math.sqrt(1 - y * y)
    const th = k * 2.399963 + rand() * 0.3
    const at = shellPoint(lobes, [0, 3.9, 0], [Math.cos(th) * rr, y, Math.sin(th) * rr])
    if (!at) continue
    const n = at.n
    let down = sub([0, -1, 0], mul(n, -n[1]))
    if (Math.hypot(...down) < 0.25) down = [Math.cos(th * 3), 0, Math.sin(th * 3)]
    down = norm(down)
    const dir = norm(comb([down, 0.9], [n, 0.3], [cross(n, down), (rand() - 0.5) * 0.5]))
    const side = norm(cross(n, dir))
    const len = 0.85 + rand() * 0.2
    fan(crown, {
      // the top ones sit higher, so the crown's crest is fanned too
      root: add(at.p, mul(n, n[1] > 0.4 ? -0.08 : -0.2)),
      dir,
      side,
      up: norm(cross(dir, side)),
      length: len,
      spread: 0.7 + rand() * 0.12,
      blades: 10,
      rows: 3,
      pleat: len * 0.13,
      // bending back over the crown, so the fans lie on it like shingles
      droop: len * (n[1] > 0.4 ? 0.22 : 0.32),
      sag: n,
      pink: 0.06,
      inner: 0.2,
      curl: 0.04,
      color: () => NONE,
    })
  }
  return built([
    mosaicPart(bark, ['#6e4a30', '#7d5638', '#5c3c26', '#8a6444'], { tile: 0.07, patch: 0.28, ridge: 0.009, valley: 0.015, hem: 0.01 }),
    mosaicPart(crown, ['#2d6634', '#387a3c', '#24552b', '#4a8b45', '#5c9a4c'], {
      tile: 0.085,
      patch: 0.35,
      pick: (p, r) => {
        const lift = (p[1] - 3.2) / 2.5
        const k = Math.min(4, Math.max(0, Math.floor(r * 3 + lift * 1.4)))
        return [2, 0, 1, 3, 4][k]!
      },
      ridge: 0.007,
      valley: 0.012,
      hem: 0.012,
      ridgeMix: 0.6,
      back: C('#e6ecd8'),
    }),
  ])
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────
// A small pleated ball (with four smaller ones round its waist) of soft grey-green, big folded leaves, and white
// origami lilies with yellow throats all over it. A short card trunk splitting into three stems.

function anacahuita(): TreeBuilt {
  const rand = seeded(37)
  const bark = new Sheet()
  cardTube(bark, {
    path: [
      [0, -0.1, 0],
      [0.02, 0.4, 0],
      [0.04, 0.85, 0.02],
    ],
    radius: [0.2, 0.15, 0.14],
    seam: true,
    color: () => NONE,
  })
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.7
    const d = outward(a)
    cardTube(bark, {
      path: [
        [d[0] * 0.03, 0.75, d[2] * 0.03],
        comb([d, 0.32], [[0, 1, 0], 1.3]),
        comb([d, 0.5], [[0, 1, 0], 1.9]),
      ],
      radius: [0.1, 0.08, 0.065],
      tip: 0.12,
      color: () => NONE,
    })
  }
  const crown = new Sheet()
  const main = { c: [0, 2.62, 0] as V3, a: 1.42, b: 1.38 }
  lantern(crown, { c: main.c, axis: [0, 1, 0], shape: ball(main.a, main.b, 0.25), pleats: 30, rings: 12, depth: 0.12, twist: 2.2, color: () => NONE })
  const lobes: { c: V3; r: number; axis: V3 }[] = []
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.3
    const d = outward(a)
    const r = 0.72 + rand() * 0.12
    const c: V3 = [d[0] * 1.08, 2.25 + (k % 2) * 0.35, d[2] * 1.08]
    const axis = norm(add(mul(d, 0.3), [0, 1, 0]))
    lobes.push({ c, r, axis })
    lantern(crown, { c, axis, shape: ball(r, r * 0.95), pleats: 18, rings: 9, depth: 0.14, twist: -1.8, phase: rand(), color: () => NONE })
  }
  const shell: Lobe[] = [{ c: main.c, a: main.a, b: main.b }, ...lobes.map((l) => ({ c: l.c, a: l.r, b: l.r * 0.95 }))]
  const surface = (n: V3) => shellPoint(shell, main.c, n)!
  const dirs = (count: number, minY: number) => directions(rand, count, minY)
  // big soft leaves, folded once
  const small = new Sheet()
  const greys = ['#8fa58c', '#a2b69c', '#7d967b', '#b0c2a8'].map(C)
  for (const n of dirs(40, -0.5)) {
    shingleLeaf(small, rand, surface(n), { length: 0.34 + rand() * 0.12, width: 0.22 + rand() * 0.06, lift: 0.45, color: jit(pick(greys, rand()), rand()) })
  }
  // origami lilies, in little bunches
  const flowers = new Sheet()
  const white = C('#fbf8ef')
  const throat = C('#f2bf2c')
  const calyx = C('#c9c48a')
  for (const n of dirs(40, -0.4)) {
    const { p, n: sn } = surface(n)
    const t1 = norm(cross(sn, [0.3, 1, 0.2]))
    const t2 = cross(sn, t1)
    const bunch = 2 + Math.floor(rand() * 2)
    for (let b = 0; b < bunch; b++) {
      const off = comb([t1, (rand() - 0.5) * 0.28], [t2, (rand() - 0.5) * 0.28])
      const axis = norm(add(add(sn, mul(off, 2.2)), [0, 0.2, 0]))
      lily(flowers, {
        base: add(add(p, off), mul(sn, -0.05)),
        axis,
        length: 0.25 + rand() * 0.06,
        mouth: 0.11 + rand() * 0.025,
        petals: 5,
        spin: rand() * 6,
        petal: jit(white, rand(), 0.03),
        throat,
        calyx,
      })
    }
  }
  return built([
    mosaicPart(bark, ['#7a6552', '#8a7560', '#65513f'], { tile: 0.06, patch: 0.2, ridge: 0.007, valley: 0.01, hem: 0.008 }),
    mosaicPart(crown, ['#7f977c', '#8ea68a', '#6f886d', '#9fb398', '#5f7a60'], {
      tile: 0.075,
      patch: 0.3,
      pick: (p, r) => {
        const lift = (p[1] - 2.2) / 1.8
        const k = Math.min(4, Math.max(0, Math.floor(r * 3 + lift * 1.2)))
        return [4, 2, 0, 1, 3][k]!
      },
      ridge: 0.006,
      valley: 0.011,
      hem: 0.01,
      ridgeMix: 0.6,
    }),
    plainPart(small, { ridge: 0.005, valley: 0.007, hem: 0.007, back: C('#c9d6bf') }),
    plainPart(flowers, { ridge: 0.003, valley: 0.004, hem: 0.004, ridgeMix: 0.3, glow: '#2e2c24' }),
  ])
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Green card tubes folded into zig-zags, spreading airy and open; tiny accordion-folded leaflets and a haze of folded
// yellow pop-up stars round the twigs.

function paloVerde(): TreeBuilt {
  const rand = seeded(53)
  const H = HEIGHT.paloVerde
  const bark = new Sheet()
  const tips: { p: V3; d: V3 }[] = []
  const joints: { p: V3; d: V3 }[] = []
  // a zig-zag limb: `segs` straight runs, each bending ±zig across its general heading
  const limb = (from: V3, heading: V3, segs: number, seg: number, r0: number, r1: number, depth: number) => {
    const h = norm(heading)
    const side = norm(cross(h, [0, 1, 0.01]))
    const path: V3[] = [from]
    let p = from
    for (let k = 0; k < segs; k++) {
      const zig = (k % 2 ? 1 : -1) * (0.42 + rand() * 0.2)
      const d = norm(comb([h, 1], [side, zig], [[0, 1, 0], 0.08]))
      p = add(p, mul(d, seg * (0.85 + rand() * 0.3)))
      path.push(p)
    }
    const radius = path.map((_, k) => r0 + ((r1 - r0) * k) / segs)
    cardTube(bark, { path, radius, seam: depth === 0, tip: r1 * 2.5, color: () => NONE })
    const last = norm(sub(path[segs]!, path[segs - 1]!))
    tips.push({ p: path[segs]!, d: last })
    for (let k = 1; k < segs; k++) joints.push({ p: path[k]!, d: norm(sub(path[k]!, path[k - 1]!)) })
    return path
  }
  // the trunk, splitting low
  const trunk: V3[] = [
    [0, -0.1, 0],
    [0.04, 0.55, 0.02],
    [-0.04, 1.0, 0.03],
  ]
  cardTube(bark, { path: trunk, radius: [0.24, 0.19, 0.17], seam: true, color: () => NONE })
  const mains = 5
  for (let m = 0; m < mains; m++) {
    const a = (m / mains) * Math.PI * 2 + 0.5 + rand() * 0.4
    const d = outward(a)
    const heading = norm(add(mul(d, 1.45 - (m % 2) * 0.5), [0, 1, 0]))
    const path = limb([-0.03, 0.9, 0.03], heading, 5, 0.66 + (m % 2) * 0.12, 0.13, 0.045, 0)
    // side branches off the joints, zig-zagging out and up
    for (let k = 1; k < path.length - 1; k++) {
      if (rand() < 0.2) continue
      const out = norm(add(mul(d, 1), [(rand() - 0.5) * 0.9, 0.45 + rand() * 0.4, (rand() - 0.5) * 0.9]))
      const sub1 = limb(path[k]!, out, 3, 0.4, 0.05, 0.022, 1)
      // twigs
      if (rand() < 0.8) limb(sub1[2]!, norm(add(out, [(rand() - 0.5) * 1.2, 0.3, (rand() - 0.5) * 1.2])), 2, 0.3, 0.024, 0.014, 2)
    }
  }
  // clamp the crown under the tree's height
  const small = new Sheet()
  const leafGreens = ['#b4cf5c', '#a2c24a', '#c3d86e'].map(C)
  const around = [...tips, ...joints.filter(() => rand() < 0.6)]
  for (const t of around) {
    const n = 5 + Math.floor(rand() * 3)
    for (let k = 0; k < n; k++) {
      const dir = norm(add(t.d, [(rand() - 0.5) * 1.8, (rand() - 0.5) * 0.6 - 0.35, (rand() - 0.5) * 1.8]))
      ribbon(small, {
        base: add(t.p, mul(dir, 0.02)),
        dir,
        up: [0, 1, 0],
        length: 0.34 + rand() * 0.18,
        width: 0.07,
        folds: 4,
        pleat: 0.03,
        droop: 0.08,
        color: jit(pick(leafGreens, rand()), rand()),
      })
    }
  }
  // the haze of yellow stars round the twigs
  const stars = new Sheet()
  const yellows = ['#fff04d', '#ffe433', '#fff27a'].map(C)
  const orange = C('#f6b21c')
  for (const t of around) {
    const n = 6 + Math.floor(rand() * 5)
    for (let k = 0; k < n; k++) {
      const off: V3 = [(rand() - 0.5) * 0.8, (rand() - 0.3) * 0.55, (rand() - 0.5) * 0.8]
      const c = add(t.p, off)
      if (c[1] > H - 0.05) c[1] = H - 0.05 - rand() * 0.2
      star(stars, {
        c,
        n: norm([rand() - 0.5, 0.6 + rand(), rand() - 0.5]),
        r: 0.075 + rand() * 0.04,
        inner: 0.45,
        pop: 0.2,
        points: 5,
        spin: rand() * 6,
        color: jit(pick(yellows, rand()), rand(), 0.05),
        center: orange,
      })
    }
  }
  return built([
    mosaicPart(bark, ['#86bd4e', '#97c95a', '#74a843', '#a6d268'], { tile: 0.05, patch: 0.22, ridge: 0.005, valley: 0.008, hem: 0.006 }),
    plainPart(small, { ridge: 0.003, valley: 0.004, hem: 0.004, ridgeMix: 0.5 }),
    plainPart(stars, { ridge: 0.003, valley: 0.004, hem: 0.004, ridgeMix: 0.5, glow: '#6a5a00' }),
  ])
}

// ── the variant ────────────────────────────────────────────────────────────────────────────────────────────────────

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Papel plegado',
  blurb: 'folded from sheets: pleated lanterns and drooping folding fans for crowns, card-tube trunks with a glue seam, origami lilies and pop-up stars; white cracks on every mountain fold',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
