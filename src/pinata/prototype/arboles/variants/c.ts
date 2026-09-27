// PROTOTYPE — variant C, "Pompones de crepé": each tree a bouquet of crepe-paper pompoms (the garden's cempasúchil
// pompoms, cut as paper flowers) of several sizes, clustered at the ends of a tile-mosaic branching structure you can see
// between them. The kinds differ in how their limbs grow and how the pompoms hang off them:
//   sabino       a fluted, buttressed trunk and a column of level limbs, each dripping chains of small blue-green pompoms
//   encino       a stout gnarled trunk splitting into four thick limbs, seven separate clumps of big dark-green pompoms
//                in a broad dome, the limbs showing between them
//   anacahuita   a short shrubby tree of five clumps of large soft grey-green tufts, dotted with white trumpet flowers
//                (yellow throats)
//   palo verde   green zig-zag limbs, open and airy, with small yellow and yellow-green pompoms scattered along them
import * as THREE from 'three'
import { seeded } from '../../paper/flaps'
import type { V3 } from '../../paper/sdf'
import type { TreeBuilt, TreeKind, TreeVariant } from '../types'
import { type Petal, type PompomLook, add, cross, len, norm, petalGeometry, petalMaterial, petalsFor, pompom, randomUnit, scale, sub, trumpet } from './c/petals'
import { type Limb, type WoodSettings, along, cell, woodMesh } from './c/wood'

const pal = (...c: string[]) => c.map((h) => new THREE.Color(h))
const UP: V3 = [0, 1, 0]
/** a direction at azimuth `az` and elevation `el` (rad) */
const dirAz = (az: number, el: number): V3 => [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]
const TAU = Math.PI * 2

/** a bough from `start` along `dir`: n points, the inner ones knocked aside by up to `gnarl`, the whole rising by `rise` */
function bough(start: V3, dir: V3, L: number, radii: number[], k: number, gnarl: number, rise: number, rand: () => number): Limb {
  const n = radii.length
  const pts: V3[] = []
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1)
    let p = add(start, scale(dir, L * f))
    p = add(p, [0, rise * Math.sin(f * Math.PI * 0.5) * f, 0])
    if (i > 0 && i < n - 1) p = add(p, scale(randomUnit(rand), gnarl))
    pts.push(p)
  }
  return { pts, radii, k }
}

/** a unit vector at right angles to `d` (random roll) */
const across = (d: V3, rand: () => number) => norm(cross(d, randomUnit(rand)))

/** the wood (trunk), the pompoms (canopy) and, if any, the petals in `flowers` as their own mesh (flowers); each petal
 * keeps the frill it has in one merged geometry */
function finish(limbs: Limb[], wood: WoodSettings, petals: Petal[], flowers?: Set<Petal>): TreeBuilt {
  const w = woodMesh(limbs, wood)
  petals.forEach((p, k) => (p.seed = (k * 0.618034) % 1))
  const leaves = flowers ? petals.filter((p) => !flowers.has(p)) : petals
  const blooms = flowers ? petals.filter((p) => flowers.has(p)) : []
  const meshes: TreeBuilt['meshes'] = [
    { geometry: w.geometry, material: w.material, part: 'trunk' },
    { geometry: petalGeometry(leaves), material: petalMaterial(), part: 'canopy' },
  ]
  if (blooms.length) meshes.push({ geometry: petalGeometry(blooms), material: petalMaterial(), part: 'flowers' })
  return { meshes, triangles: w.triangles + petals.length * 2 }
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const R = seeded(31)
  const limbs: Limb[] = []
  const petals: Petal[] = []
  limbs.push({
    pts: [[0, -0.1, 0], [0.05, 1.2, 0.02], [0, 3, 0.05], [-0.05, 5, 0], [0.02, 7, 0.03], [0, 8.4, 0]],
    radii: [0.6, 0.46, 0.35, 0.27, 0.18, 0.11],
    k: 0,
  })
  // buttresses: ridges flaring out at the foot and running up the trunk as its flutes
  for (let i = 0; i < 9; i++) {
    const a = ((i + (R() - 0.5) * 0.2) / 9) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    const out = 0.95 + R() * 0.3
    limbs.push({
      pts: [[c * out, -0.1, s * out], [c * 0.62, 0.35, s * 0.62], [c * 0.42, 1.4, s * 0.42], [c * 0.3, 2.8 + R() * 0.8, s * 0.3]],
      radii: [0.2, 0.16, 0.1, 0.05],
      k: 0.22,
    })
  }
  // a broad column: widest through the middle, rounding off at the top
  const crownR = (y: number) => 2.4 * Math.sqrt(Math.max(0, 1 - ((y - 4.9) / 4.4) ** 4)) * (1 - (0.12 * (y - 2)) / 7)
  const blue = pal('#5c9d92', '#6caa9b', '#4c8a82', '#86bba8', '#79b3a3', '#9ac6b1')
  // feathery: many narrow petals
  const feather: PompomLook = { core: 0.4, len: [0.6, 0.95], tip: [0.24, 0.36], splay: 0.5 }
  const puff = (c: V3, r: number, look: PompomLook = {}) => petals.push(...pompom(c, r, petalsFor(r, 42), blue, R, { ...feather, ...look }))
  let az = R() * TAU
  for (let y = 2.3; y < 7.9; y += 0.58) {
    az += 2.399963
    const L = crownR(y) * (0.8 + R() * 0.12)
    const d: V3 = [Math.cos(az), 0, Math.sin(az)]
    const start: V3 = [d[0] * 0.1, y, d[2] * 0.1]
    // each limb rises, runs level and arches down at its end
    const limb: Limb = {
      pts: [start, add(add(start, scale(d, L * 0.35)), [0, 0.42, 0]), add(add(start, scale(d, L * 0.75)), [0, 0.38, 0]), add(add(start, scale(d, L)), [0, 0.02, 0])],
      radii: [0.19, 0.14, 0.11, 0.09],
      k: 0.14,
    }
    limbs.push(limb)
    // hanging sprays: curtains of pompoms drooping off the limb, the outer ones longest
    for (const [h, f] of [1, 0.62 + R() * 0.08, 0.22 + R() * 0.06].entries()) {
      // the inner sprays only now and then, so the limbs show in the gaps
      if (h === 2 && R() < 0.5) continue
      const { p } = along(limb, f)
      let r = [0.56, 0.52, 0.5][h]! + R() * 0.06
      let c = add(add(p, scale(across([0, 1, 0], R), 0.1)), [0, -r * 0.25, 0])
      const n = [3, 2, 1][h]! + (R() < 0.35 ? 1 : 0) - (y > 6.8 && h < 2 ? 1 : 0)
      for (let j = 0; j < n; j++) {
        puff(c, r, { away: d, cut: -0.6 })
        const r2 = r * 0.84
        c = add(c, [(R() - 0.5) * 0.14 + d[0] * 0.05, -(r + r2) * 0.6, (R() - 0.5) * 0.14 + d[2] * 0.05])
        r = r2
      }
    }
  }
  // the crown's rounded top round the leader
  puff([0, 8.45, 0], 0.58)
  for (let i = 0; i < 5; i++) puff(add([0, 7.9, 0], scale(dirAz((i / 5) * TAU + R(), -0.1), 0.7)), 0.5)
  return finish(limbs, {
    h: 0.08,
    error: 0.07,
    vox: 0.06,
    tile: [0.13, 0.1],
    colors: ['#7d4c33', '#57321f', '#9a6443'],
    region: (x, y, z) => {
      const r = Math.hypot(x, z)
      if (y > 2.2 && r > 0.5) return cell(Math.floor(x / 0.3), Math.floor(y / 0.3), Math.floor(z / 0.3)) < 0.65 ? 0 : 2
      // fluting: dark grooves between the ridges (a ridge where the angle's fraction is ½)
      const a = (Math.atan2(z, x) / TAU + 0.5) * 9
      const f = a - Math.floor(a)
      return Math.abs(f - 0.5) > 0.33 ? 1 : cell(Math.floor(a), Math.floor(y / 0.6), 0) < 0.3 ? 2 : 0
    },
  }, petals)
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const R = seeded(7)
  const limbs: Limb[] = []
  const petals: Petal[] = []
  limbs.push({ pts: [[0, -0.15, 0], [0.08, 0.7, 0.03], [-0.06, 1.3, 0.09], [0.03, 1.8, 0.02]], radii: [0.5, 0.38, 0.35, 0.34], k: 0 })
  // root flare
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + R() * 0.4
    const c = Math.cos(a)
    const s = Math.sin(a)
    limbs.push({ pts: [[c * 0.2, 0.45, s * 0.2], [c * 0.6, 0.05, s * 0.6], [c * 1.0, -0.12, s * 1.0]], radii: [0.22, 0.13, 0.05], k: 0.25 })
  }
  // burls
  for (const p of [[0.3, 0.95, 0.12], [-0.2, 1.45, -0.26]] as V3[]) limbs.push({ pts: [p, add(p, [0, 0.05, 0])], radii: [0.13, 0.11], k: 0.12 })
  // the crown: seven separate clumps of pompoms in a broad dome, five round the rim at uneven heights and two over the
  // top, with gaps between them where the limbs show
  const az0 = R() * TAU
  const clumps: { c: V3; s: number }[] = []
  for (let i = 0; i < 5; i++) {
    const az = az0 + ((i + (R() - 0.5) * 0.25) / 5) * TAU
    const r = 2.65 + R() * 0.3
    clumps.push({ c: [Math.cos(az) * r, 3.65 + (i % 2) * 0.55 + R() * 0.2, Math.sin(az) * r], s: 1.08 + R() * 0.12 })
  }
  for (let i = 0; i < 2; i++) {
    const az = az0 + (i + 0.5) * Math.PI + (R() - 0.5) * 0.4
    clumps.push({ c: [Math.cos(az) * 0.95, 5.0 + R() * 0.15, Math.sin(az) * 0.95], s: 1.15 + R() * 0.1 })
  }
  // four thick gnarled limbs, each reaching toward the clumps round its side of the crown
  const mains: Limb[] = []
  for (let i = 0; i < 4; i++) {
    const az = az0 + ((i + 0.3) / 4) * TAU + (R() - 0.5) * 0.4
    const main = bough([0, 1.7, 0], dirAz(az, 0.6 + R() * 0.2), 2.0 + R() * 0.3, [0.28, 0.23, 0.19, 0.16], 0.2, 0.18, 0.15, R)
    limbs.push(main)
    mains.push(main)
  }
  const dark = pal('#34653a', '#3f7540', '#2c5a31', '#4f8645', '#5c9148')
  // a pompom, its petals facing into `from` (hidden by the pompoms round it) left out
  const puff = (c: V3, r: number, full: number, from: V3, cut: number) =>
    petals.push(...pompom(c, r, petalsFor(r, full), dark, R, { core: 0.55, len: [0.4, 0.7], tip: [0.34, 0.52], away: norm(sub(c, from)), cut }))
  for (const { c, s } of clumps) {
    const out = norm([c[0], 0, c[2]])
    // the bough: from the nearest main limb's end up into the clump's underside, on its trunk side
    let best = mains[0]!
    for (const m of mains) if (len(sub(m.pts[3]!, c)) < len(sub(best.pts[3]!, c))) best = m
    const from = best.pts[3]!
    const entry = add(c, [-out[0] * 0.25 * s, -0.3 * s, -out[2] * 0.25 * s])
    const dir = sub(entry, from)
    limbs.push(bough(from, norm(dir), len(dir), [0.15, 0.12, 0.1, 0.09], 0.1, 0.12, 0.12, R))
    // the clump: a big pompom on top, a ring of smaller ones round it (none on the trunk side, low down, where the
    // bough comes in) and one hanging below its outer edge, so its underside is uneven
    const mid = add(c, [0, 0.12 * s, 0])
    puff(add(c, [0, 0.28 * s, 0]), 0.72 * s, 90, add(mid, [0, -0.3, 0]), -0.45)
    const side = norm(cross(out, UP))
    const n = 5
    const off = R() * 0.5
    for (let j = 0; j < n; j++) {
      const a = ((j + off) / n) * TAU
      const hd = add(scale(out, Math.cos(a)), scale(side, Math.sin(a)))
      if (Math.cos(a) < -0.7) continue
      const p = add(add(c, scale(hd, 0.6 * s)), [0, (-0.18 + R() * 0.3) * s, 0])
      const r = (0.5 + R() * 0.1) * s
      puff(p, r, 72, mid, -0.3)
      // the twigs forking out of the bough to the pompoms
      if (Math.cos(a) > -0.2) limbs.push({ pts: [entry, add(scale(add(entry, p), 0.5), [0, 0.05, 0]), add(entry, scale(sub(p, entry), 0.8))], radii: [0.09, 0.08, 0.07], k: 0.05 })
    }
    puff(add(add(c, scale(out, 0.35 * s)), [0, -0.5 * s, 0]), 0.4 * s, 56, mid, -0.3)
  }
  return finish(limbs, {
    h: 0.07,
    error: 0.07,
    vox: 0.08,
    tile: [0.1, 0.075],
    colors: ['#6b5745', '#4f4033', '#83705b'],
    // blocky oak bark: plates of the lighter grey-brown in dark furrows
    region: (x, y, z) => {
      const n = cell(Math.floor(x / 0.16), Math.floor(y / 0.3), Math.floor(z / 0.16))
      return n < 0.28 ? 1 : n < 0.8 ? 0 : 2
    },
  }, petals)
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const R = seeded(19)
  const limbs: Limb[] = []
  const petals: Petal[] = []
  limbs.push({ pts: [[0, -0.1, 0], [0.05, 0.4, 0.02], [0.02, 0.72, 0]], radii: [0.2, 0.16, 0.15], k: 0 })
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + R()
    limbs.push({ pts: [[Math.cos(a) * 0.1, 0.25, Math.sin(a) * 0.1], [Math.cos(a) * 0.42, -0.1, Math.sin(a) * 0.42]], radii: [0.12, 0.05], k: 0.15 })
  }
  // three stems out of the short trunk
  const stems: Limb[] = []
  const az0 = R() * TAU
  for (let i = 0; i < 3; i++) {
    const az = az0 + (i / 3) * TAU + (R() - 0.5) * 0.4
    const stem = bough([0, 0.68, 0], dirAz(az, 0.95 + R() * 0.2), 1.35, [0.13, 0.1, 0.085], 0.1, 0.1, 0.05, R)
    limbs.push(stem)
    stems.push(stem)
  }
  // the crown: five rounded clumps, four round it and one on top, each at the end of a limb forking off a stem
  const clumps: { c: V3; s: number }[] = []
  for (let i = 0; i < 4; i++) {
    const az = az0 + ((i + 0.5 + (R() - 0.5) * 0.2) / 4) * TAU
    const r = 1.3 + R() * 0.15
    clumps.push({ c: [Math.cos(az) * r, 2.15 + (i % 2) * 0.35 + R() * 0.1, Math.sin(az) * r], s: 1 + R() * 0.1 })
  }
  clumps.push({ c: [Math.cos(az0) * 0.25, 3.2, Math.sin(az0) * 0.25], s: 1.08 })
  const grey = pal('#869d80', '#95ab8c', '#768d71', '#a6bb9d', '#8ea586')
  const white = pal('#fbfaf4', '#f3f1e7', '#ffffff', '#f7f3ea')
  const yellow = pal('#f5c832', '#eaae1f')
  // large soft leaves: broader cards than the other kinds', those facing into the clump left out
  const leaf = (c: V3, r: number, from: V3, cut: number) =>
    petals.push(...pompom(c, r, petalsFor(r, 56), grey, R, { core: 0.4, tip: [0.5, 0.75], len: [0.6, 0.9], splay: 0.45, away: norm(sub(c, from)), cut }))
  // trumpet flowers in little bunches, opening out and up
  const flowers = new Set<Petal>()
  const flower = (c: V3, r: number, out: V3) => {
    const t = trumpet(c, r, add(add(out, [0, 0.6, 0]), scale(randomUnit(R), 0.5)), white, yellow, R)
    for (const p of t) flowers.add(p)
    petals.push(...t)
  }
  for (const { c, s } of clumps) {
    const flat = len([c[0], 0, c[2]]) > 0.5
    const out: V3 = flat ? norm([c[0], 0, c[2]]) : dirAz(az0, 0)
    let best = stems[0]!
    for (const m of stems) if (len(sub(m.pts[2]!, c)) < len(sub(best.pts[2]!, c))) best = m
    const from = best.pts[2]!
    const entry = add(c, [-out[0] * 0.15 * s, -0.22 * s, -out[2] * 0.15 * s])
    const dir = sub(entry, from)
    limbs.push(bough(from, norm(dir), len(dir), [0.085, 0.07, 0.06], 0.06, 0.06, 0.08, R))
    const mid = add(c, [0, 0.08 * s, 0])
    leaf(add(c, [0, 0.18 * s, 0]), 0.5 * s, add(mid, [0, -0.25, 0]), -0.45)
    const side = norm(cross(out, UP))
    const off = R() * 0.5
    for (let j = 0; j < 4; j++) {
      const a = ((j + off) / 4) * TAU
      if (flat && Math.cos(a) < -0.75) continue
      const hd = add(scale(out, Math.cos(a)), scale(side, Math.sin(a)))
      const p = add(add(c, scale(hd, 0.42 * s)), [0, (-0.12 + R() * 0.22) * s, 0])
      leaf(p, (0.36 + R() * 0.06) * s, mid, -0.35)
      if (Math.cos(a) > -0.3) limbs.push({ pts: [entry, add(scale(add(entry, p), 0.5), [0, 0.04, 0]), add(entry, scale(sub(p, entry), 0.8))], radii: [0.06, 0.055, 0.05], k: 0.04 })
    }
    leaf(add(add(c, scale(out, 0.25 * s)), [0, -0.36 * s, 0]), 0.3 * s, mid, -0.3)
    // bunches of flowers over its outside and top, sitting on the leaves
    for (let b = 0; b < 4; b++) {
      const sw = b === 3 ? 0 : (b - 1) * 1.1
      const u = norm(add(add(scale(out, b === 3 ? 0.35 : 0.8), [0, b === 3 ? 1 : 0.2 + R() * 0.3, 0]), scale(side, sw + (R() - 0.5) * 0.4)))
      const bunch = add(mid, scale(u, 0.72 * s))
      const nf = 3 + Math.floor(R() * 2)
      for (let f = 0; f < nf; f++) flower(add(bunch, scale(randomUnit(R), 0.16)), 0.17 + R() * 0.05, u)
    }
  }
  return finish(limbs, {
    h: 0.05,
    error: 0.045,
    vox: 0.06,
    tile: [0.075, 0.056],
    colors: ['#7a6857', '#625343', '#91806c'],
    region: (x, y, z) => {
      const n = cell(Math.floor(x / 0.12), Math.floor(y / 0.18), Math.floor(z / 0.12))
      return n < 0.3 ? 1 : n < 0.82 ? 0 : 2
    },
  }, petals, flowers)
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a zig-zag limb: `segs` straight runs, each turned alternately to either side of `dir` */
function zigzag(start: V3, dir: V3, segs: number, seg: number, r0: number, r1: number, bendOut: number, rand: () => number) {
  let d = norm(dir)
  const side = norm(cross(d, UP))
  const flat = norm([d[0], 0, d[2]])
  const pts: V3[] = [start]
  const turns: number[] = []
  let p = start
  const first = rand() < 0.5 ? 1 : -1
  for (let i = 0; i < segs; i++) {
    const sign = i % 2 ? -first : first
    const run = norm(add(d, scale(side, sign * (0.5 + rand() * 0.2))))
    p = add(p, scale(run, seg * (0.85 + rand() * 0.3)))
    pts.push(p)
    turns.push(sign)
    d = norm(add(d, scale(flat, bendOut)))
  }
  const radii = pts.map((_, i) => r0 + ((r1 - r0) * i) / segs)
  return { limb: { pts, radii, k: 0.07 } as Limb, turns, side }
}

function paloVerde(): TreeBuilt {
  const R = seeded(23)
  const limbs: Limb[] = []
  const petals: Petal[] = []
  limbs.push({ pts: [[0, -0.1, 0], [0.05, 0.5, 0.02], [-0.02, 0.85, 0.03], [0.02, 1.15, 0]], radii: [0.21, 0.16, 0.15, 0.14], k: 0 })
  const yellow = pal('#ffe12e', '#ffec5e', '#ffd61a', '#fff27a')
  const green = pal('#bcd04e', '#a6c342', '#cfe06a', '#bcd04e', '#ffe040')
  const look: PompomLook = { core: 0.45, len: [0.5, 0.85], tip: [0.3, 0.46], splay: 0.5, shade: 0.75 }
  const puff = (c: V3, r: number) => petals.push(...pompom(c, r, petalsFor(r, 38), R() < 0.6 ? yellow : green, R, look))
  const az0 = R() * TAU
  for (let i = 0; i < 3; i++) {
    const az = az0 + (i / 3) * TAU + (R() - 0.5) * 0.5
    const lean = 0.42 + R() * 0.2
    const { limb, turns, side } = zigzag([0, 1.1, 0], dirAz(az, Math.PI / 2 - lean), 6, 0.62, 0.12, 0.055, 0.1, R)
    limbs.push(limb)
    const out: V3 = [Math.cos(az), 0, Math.sin(az)]
    // side branches from the joints, zig-zagging off on the outside of each turn
    for (let j = 1; j < limb.pts.length - 1; j++) {
      const at = limb.pts[j]!
      const sd = scale(side, turns[j - 1]!)
      const bdir = norm(add(add(scale(sd, 0.8), scale(out, 0.55)), [0, 0.35 + R() * 0.2, 0]))
      const b = zigzag(at, bdir, 2 + Math.floor(R() * 2), 0.42, 0.058, 0.044, 0.05, R)
      limbs.push(b.limb)
      b.limb.pts.slice(1).forEach((p, q, arr) => {
        const last = q === arr.length - 1
        puff(add(p, scale(randomUnit(R), 0.06)), (last ? 0.22 : 0.15) + R() * 0.06)
        // scattered: a small one off to the side now and then
        if (R() < 0.6) puff(add(p, scale(randomUnit(R), 0.3)), 0.12 + R() * 0.05)
      })
    }
    // the stem's top: a loose cluster
    const top = limb.pts[limb.pts.length - 1]!
    puff(top, 0.27)
    for (let s = 0; s < 3; s++) puff(add(top, scale(randomUnit(R), 0.3)), 0.16 + R() * 0.06)
  }
  return finish(limbs, {
    h: 0.042,
    error: 0.045,
    vox: 0.06,
    tile: [0.075, 0.056],
    colors: ['#6f9a3c', '#5b8431', '#88ae4d'],
    // smooth green bark in soft patches, a little browner at the foot
    region: (x, y, z) => {
      const n = cell(Math.floor(x / 0.14), Math.floor(y / 0.2), Math.floor(z / 0.14))
      return y < 0.35 ? (n < 0.5 ? 1 : 0) : n < 0.25 ? 1 : n < 0.85 ? 0 : 2
    },
  }, petals)
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Pompones de crepé',
  blurb: 'a bouquet of crepe-paper pompoms (frilled, crinkled petals) of several sizes, clustered at the ends of tile-mosaic limbs',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
