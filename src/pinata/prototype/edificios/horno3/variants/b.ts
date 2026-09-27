// PROTOTYPE — Horno 3, variant B: a card model kit. The blast furnace built like the printed card models of famous
// buildings sold in museum shops: every part a die-cut piece of card with its detail printed on (riveted plates and
// rust streaks, louvres, roof seams, grating), a thin white card edge where pieces meet, scored folds, folded
// polygonal tubes with their seams, mitred pipe elbows, lattice girders folded from cut-out strips, railings die-cut
// from one strip, zig-zag folded stairs, and the glue tabs showing where parts are stuck down, all on a printed card
// base cut to the museum's footprint. The pieces live in ./b/card.ts, the print in ./b/print.ts.
import * as THREE from 'three'
import type { BuildingVariant } from '../../types'
import { FOOTPRINT } from '../info'
import { type Ink, Kit, type P2, PR, UP, type V3, fillet, v3 } from './b/card'
import { cardMaterial } from './b/print'

const I = {
  hearth: { color: '#3f2c25', pattern: PR.STEEL, margin: 0.07 },
  bosh: { color: '#5d3b2a', pattern: PR.STEEL, margin: 0.07 },
  shell: { color: '#4e3427', pattern: PR.STEEL, margin: 0.07 },
  band: { color: '#2b2321', pattern: PR.RUST, margin: 0.04 },
  pipe: { color: '#2c2b2f', pattern: PR.PIPE, margin: 0.06 },
  pipeGrey: { color: '#45444a', pattern: PR.PIPE, margin: 0.06 },
  frame: { color: '#33251f', pattern: PR.RUST, margin: 0.04 },
  aframe: { color: '#2f2825', pattern: PR.STEEL, margin: 0.06 },
  stove: { color: '#3a3533', pattern: PR.STEEL, margin: 0.07 },
  dome: { color: '#4a3a33', pattern: PR.STEEL, margin: 0.06 },
  rust: { color: '#a34f27', pattern: PR.RUST, margin: 0.03 },
  rail: { color: '#cf6d2d', pattern: PR.RUST, margin: 0.012 },
  deck: { color: '#6a4330', pattern: PR.DECK, margin: 0 },
  bridgeDeck: { color: '#8a4424', pattern: PR.DECK, margin: 0.05 },
  tread: { color: '#8e4a2a', pattern: PR.DECK, margin: 0.02 },
  rim: { color: '#ece3d3', pattern: PR.EDGE, margin: 0 },
  deckRim: { color: '#4a3024', pattern: PR.RUST, margin: 0.05 },
  tab: { color: '#f4ecda', pattern: PR.TAB, margin: 0.025 },
  louvre: { color: '#4a4d54', pattern: PR.LOUVRE, margin: 0.14 },
  clere: { color: '#6a6e76', pattern: PR.LOUVRE, margin: 0.1 },
  roof: { color: '#585b62', pattern: PR.ROOF, margin: 0.14 },
  soffit: { color: '#34363b', pattern: PR.PLAIN, margin: 0.06 },
  glass: { color: '#8db2c6', pattern: PR.GLASS, margin: 0.06 },
  paving: { color: '#b9b1a4', pattern: PR.PAVING, margin: 0 },
  slab: { color: '#2f3034', pattern: PR.PLAIN, margin: 0.05 },
  sign: { color: '#111111', pattern: PR.SIGN, margin: 0.05 },
  wheel: { color: '#9a4520', pattern: PR.WHEEL, margin: 0 },
  hoist: { color: '#7d3e22', pattern: PR.ROOF, margin: 0.06 },
  skip: { color: '#d88a36', pattern: PR.RUST, margin: 0.03 },
  cable: { color: '#1d1c1e', pattern: PR.PLAIN, margin: 0 },
} satisfies Record<string, Ink>

const BANNERS = ['#e8487f', '#f2c12e', '#83c24f', '#f07a3a', '#3b82d0']

/** the base card's top */
const BASE = 0.3
/** the furnace's axis */
const C = v3(0, 0, 0)
const SIDES = 16

/** the furnace's profile, bottom to top: [y, r] and how the band from there up is printed */
const PROFILE: [number, number, Ink | null][] = [
  [0, 6.8, I.hearth],
  [24.8, 6.8, I.band],
  [24.8, 7.35, I.band],
  [25.3, 7.35, I.band],
  [25.3, 6.8, I.hearth],
  [26.4, 6.8, I.band],
  [26.4, 7.35, I.band],
  [26.9, 7.35, I.band],
  [26.9, 6.8, I.hearth],
  [27.4, 6.8, I.bosh],
  [32, 8.6, I.band],
  [33.4, 8.6, I.band],
  [33.4, 8.3, I.shell],
  [41, 7.1, I.shell],
  [49, 5.6, I.shell],
  [52, 3.6, I.hearth],
  [56, 3.6, I.band],
  [56, 3.2, I.shell],
  [58.5, 2.1, I.band],
  [58.5, 1.8, I.hearth],
  [62, 1.8, null],
]

/** the platforms: height, outline (x, z) and the hole round the furnace (its radius there, or 0) */
const ngon = (r: number, n: number, phase = 0): P2[] =>
  Array.from({ length: n }, (_, k) => [Math.cos(phase + (k / n) * Math.PI * 2) * r, Math.sin(phase + (k / n) * Math.PI * 2) * r])
const square = (h: number): P2[] => [[-h, -h], [h, -h], [h, h], [-h, h]]
const LEVELS: { y: number; outline: P2[]; hole: number; edge: number }[] = [
  { y: 33.4, outline: ngon(13, 8, Math.PI / 8), hole: 8.7, edge: 12.0 },
  { y: 41, outline: square(11), hole: 7.25, edge: 11 },
  { y: 49, outline: square(9.5), hole: 5.75, edge: 9.5 },
  { y: 56, outline: square(7.2), hole: 3.75, edge: 7.2 },
  { y: 63, outline: square(6.5), hole: 0, edge: 6.5 },
  { y: 70, outline: square(5.8), hole: 0, edge: 5.8 },
]

/** the skip bridge's top line, top to bottom */
const SKIP_TOP = v3(6.6, 67.6, 0)
const SKIP_FOOT = v3(45.5, BASE, 3.5)

// ── the base card ─────────────────────────────────────────────────────────────────────────────────────────────────

function base(k: Kit) {
  k.deck(FOOTPRINT, [], BASE, BASE, I.paving, I.rim)
}

// ── the museum pavilion ───────────────────────────────────────────────────────────────────────────────────────────

const PAVILION: P2[] = [
  [22, -6],
  [26, 10],
  [18, 26],
  [-2, 30],
  [-16, 24],
  [-22, 8],
  [-18, -8],
  [-6, -13],
  [8, -10],
]

function pavilion(k: Kit) {
  const radial = (p: V3) => v3(p.x - C.x, 0, p.z - C.z).normalize()
  const at = (p: P2, y: number, grow = 0) => {
    const d = v3(p[0], 0, p[1]).normalize()
    return v3(p[0] + d.x * grow, y, p[1] + d.z * grow)
  }
  const top = PAVILION.map((p) => {
    const d = v3(p[0], 0, p[1]).normalize().multiplyScalar(7.0)
    return v3(d.x, 24.2, d.z)
  })
  const eave = PAVILION.map((p) => at(p, 12.5, 1.3))
  const mid = eave.map((p, i) => p.clone().lerp(top[i]!, 0.45).setY(18.5))
  const rings = [
    PAVILION.map((p) => at(p, 0)),
    PAVILION.map((p) => at(p, 12.5)),
    eave,
    mid,
    mid.map((p) => p.clone().setY(21)),
    top,
  ]
  const facetMid = (b: number, f: number) => rings[b]![f]!.clone().add(rings[b]![(f + 1) % PAVILION.length]!).multiplyScalar(0.5)
  k.loft(
    rings,
    (b) => [I.louvre, I.soffit, I.roof, I.clere, I.roof][b]!,
    (b, f) => {
      const r = radial(facetMid(b, f))
      if (b === 1) return UP.clone().negate()
      if (b === 2 || b === 4) return r.multiplyScalar(0.6).add(UP)
      return r
    },
  )
  // glue tabs at the foot of every wall, splayed out onto the base
  PAVILION.forEach((p, i) => {
    const q = PAVILION[(i + 1) % PAVILION.length]!
    const a = v3(p[0], BASE + 0.02, p[1])
    const b = v3(q[0], BASE + 0.02, q[1])
    const out = radial(a.clone().add(b).multiplyScalar(0.5))
    const n = Math.max(2, Math.round(a.distanceTo(b) / 2.6))
    for (let j = 0; j < n; j++) {
      const t0 = (j + 0.12) / n
      const t1 = (j + 0.88) / n
      k.tab(a.clone().lerp(b, t0), a.clone().lerp(b, t1), out, 0.75, I.tab, UP)
    }
  })
  // the entrance on the south wall: a glazed box, the horno³ sign above it
  const s0 = v3(18, 0, 26)
  const s1 = v3(-2, 0, 30)
  const along = s1.clone().sub(s0).normalize()
  const out = v3(along.z, 0, -along.x)
  if (out.z < 0) out.negate()
  const c = s0.clone().lerp(s1, 0.5)
  const w = 5.5
  const dp = 3.6
  const hgt = 4.6
  const q = (u: number, d: number, y: number) => c.clone().addScaledVector(along, u).addScaledVector(out, d).setY(y)
  k.flat([q(-w, dp, BASE), q(w, dp, BASE), q(w, dp, hgt), q(-w, dp, hgt)], I.glass, { facing: out })
  k.flat([q(-w, 0, BASE), q(-w, dp, BASE), q(-w, dp, hgt), q(-w, 0, hgt)], I.glass, { facing: along.clone().negate() })
  k.flat([q(w, dp, BASE), q(w, 0, BASE), q(w, 0, hgt), q(w, dp, hgt)], I.glass, { facing: along })
  k.box(q(-w - 0.3, dp / 2 + 0.1, hgt + 0.2), q(w + 0.3, dp / 2 + 0.1, hgt + 0.2), dp + 0.9, 0.4, I.slab, { up: UP })
  k.flat([q(4.3, 0.12, 5.6), q(-4.3, 0.12, 5.6), q(-4.3, 0.12, 8.3), q(4.3, 0.12, 8.3)], I.sign, { facing: out })
  // banners on the south-east wall
  const b0 = v3(26, 0, 10)
  const b1 = v3(18, 0, 26)
  const bAlong = b1.clone().sub(b0).normalize()
  const bOut = v3(bAlong.z, 0, -bAlong.x)
  if (bOut.x < 0) bOut.negate()
  BANNERS.forEach((color, i) => {
    const p = b0.clone().lerp(b1, 0.2 + i * 0.14).addScaledVector(bOut, 0.14)
    k.flat(
      [p.clone().setY(3.4), p.clone().addScaledVector(bAlong, 1.7).setY(3.4), p.clone().addScaledVector(bAlong, 1.7).setY(8.8), p.clone().setY(8.8)],
      { color, pattern: PR.BANNER, margin: 0.05 },
      { facing: bOut },
    )
  })
}

// ── the furnace ───────────────────────────────────────────────────────────────────────────────────────────────────

function furnace(k: Kit) {
  const prof = PROFILE.map(([y, r]) => [y, r] as P2)
  k.lathe(C, prof, SIDES, (b) => PROFILE[b]![2], { cap: I.hearth })
  // where it's glued to the pavilion's roof: a ring of tabs splayed down the slope
  k.tabRing(v3(C.x, 24.25, C.z), 6.8, SIDES, 1.0, I.tab, { droop: 0.3, every: 1 })
  // the bustle pipe round the hearth, and the tuyere legs down to it
  const bustle = Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2 + 0.1
    return v3(Math.cos(a) * 10.4, 25.9, Math.sin(a) * 10.4)
  })
  k.pipe(bustle, 0.85, 8, I.pipe)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.1 + Math.PI / 10
    const d = v3(Math.cos(a), 0, Math.sin(a))
    k.pipe(
      fillet([d.clone().multiplyScalar(10.4).setY(25.9), d.clone().multiplyScalar(10.4).setY(24.6), d.clone().multiplyScalar(6.6).setY(24.6)], 0.6, 2),
      0.28,
      6,
      I.pipeGrey,
    )
  }
  // the charging top: the hopper cone and its bell rods
  k.lathe(v3(C.x, 62, C.z), [[0, 1.8], [0, 2.8], [1.6, 2.8], [1.6, 2.2]], 12, (b) => (b === 1 ? I.band : I.shell), { cap: I.band })
}

// ── the steel: frame, platforms, railings, stairs ─────────────────────────────────────────────────────────────────

function steel(k: Kit) {
  // columns: four big ones to the third platform, four slimmer ones to the top
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    k.box(v3(8.3 * sx, 0, 8.3 * sz), v3(8.3 * sx, 49, 8.3 * sz), 1.1, 1.1, I.frame)
    k.box(v3(5.2 * sx, 49, 5.2 * sz), v3(5.2 * sx, 73.2, 5.2 * sz), 0.95, 0.95, I.frame)
  }
  // ring beams under the platforms, and zig-zag braces on each face between them
  const frameAt = (y: number) => (y <= 49 ? 8.3 : 5.2)
  const corners = (h: number, y: number) => [v3(-h, y, -h), v3(h, y, -h), v3(h, y, h), v3(-h, y, h)]
  const ys = [16, 25, ...LEVELS.map((l) => l.y)]
  for (const y of ys) {
    const h = frameAt(y)
    const cs = corners(h, y - 0.7)
    for (let i = 0; i < 4; i++) k.box(cs[i]!, cs[(i + 1) % 4]!, 0.5, 0.9, I.frame, { up: UP })
  }
  for (let j = 0; j + 1 < ys.length; j++) {
    const y0 = ys[j]!
    const y1 = ys[j + 1]!
    if (frameAt(y0) !== frameAt(y1 - 0.01) && y0 !== 49) continue
    const h = frameAt(y1 - 0.01)
    const lo = corners(h, y0 - 0.7)
    const hi = corners(h, y1 - 0.7)
    for (let i = 0; i < 4; i++) {
      const a = (i + j) % 2 ? lo[i]! : hi[i]!
      const b = (i + j) % 2 ? hi[(i + 1) % 4]! : lo[(i + 1) % 4]!
      k.box(a, b, 0.36, 0.36, I.frame)
    }
  }
  // the platforms, their railings and the tabs hanging under their rims
  for (const l of LEVELS) {
    const holes = l.hole > 0 ? [ngon(l.hole / Math.cos(Math.PI / SIDES), SIDES)] : []
    k.deck(l.outline, holes, l.y, 0.4, I.deck, I.deckRim)
    k.railing(l.outline.map(([x, z]) => v3(x, l.y, z)), I.rail, { closed: true })
  }
  // the tuyere deck: a ring walk over the bustle pipe
  k.deck(ngon(11.8, 8, Math.PI / 8), [ngon(7.25 / Math.cos(Math.PI / SIDES), SIDES)], 27.6, 0.35, I.deck, I.deckRim)
  k.railing(ngon(11.8, 8, Math.PI / 8).map(([x, z]) => v3(x, 27.6, z)), I.rail, { closed: true })
  // the stair tower on the south face: one flight per storey, zig-zagging, with a landing and a bridge at each level
  const Z = 13.2
  const X = 4
  for (let i = 0; i < LEVELS.length; i++) {
    const l = LEVELS[i]!
    const east = i % 2 === 1
    const x0 = east ? X : -X - 1.8
    const x1 = east ? X + 1.8 : -X
    k.deck(
      [[x0, l.edge - 0.6], [x1, l.edge - 0.6], [x1, Z + 0.9], [x0, Z + 0.9]],
      [],
      l.y - 0.03,
      0.3,
      I.deck,
      I.deckRim,
    )
    // the landing's rail round its outer sides (the flights arrive on its inner side)
    const xOut = east ? x1 : x0
    const xIn = east ? x0 : x1
    k.railing([v3(xIn, l.y, Z + 0.9), v3(xOut, l.y, Z + 0.9), v3(xOut, l.y, l.edge)], I.rail)
    const next = LEVELS[i + 1]
    if (next) {
      const from = v3(east ? X : -X, l.y, Z)
      const to = v3(east ? -X : X, next.y, Z)
      k.flight(from, to, 1.3, I.tread, I.frame, I.rail)
    }
  }
  // the top works: the hoist house and the sheave frame
  const y6 = LEVELS[5]!.y
  hoistHouse(k, v3(-0.6, y6, 3.5), 7.6, 4.2, 4.2)
  for (const z of [-1.1, 1.1]) {
    const top = v3(4.3, y6 + 3.4, z)
    k.strip(v3(3.1, y6, z), top, 0.3, v3(0, 0, 1), I.rust)
    k.strip(v3(5.5, y6, z), top, 0.3, v3(0, 0, 1), I.rust)
    k.disc(top.clone().setZ(z * 0.75), v3(0, 0, 1), 1.25, 16, I.wheel)
  }
  k.box(v3(4.3, y6 + 3.4, -1.3), v3(4.3, y6 + 3.4, 1.3), 0.22, 0.22, I.frame)
  // the skip cables down to the car
  const car = SKIP_TOP.clone().lerp(SKIP_FOOT, 0.42)
  for (const z of [-0.5, 0.5]) k.strip(v3(5.4, y6 + 3.4, z), car.clone().setY(car.y + 1.4).setZ(car.z + z), 0.07, v3(0, 0, 1), I.cable)
}

/** a little card house: corrugated walls, a pitched roof, white cut edges */
function hoistHouse(k: Kit, c: V3, w: number, d: number, h: number) {
  const p = (x: number, y: number, z: number) => v3(c.x + x, c.y + y, c.z + z)
  const hw = w / 2
  const hd = d / 2
  k.flat([p(-hw, 0, hd), p(hw, 0, hd), p(hw, h, hd), p(-hw, h, hd)], I.hoist, { facing: v3(0, 0, 1) })
  k.flat([p(hw, 0, -hd), p(-hw, 0, -hd), p(-hw, h, -hd), p(hw, h, -hd)], I.hoist, { facing: v3(0, 0, -1) })
  for (const s of [-1, 1]) {
    k.flat([p(s * hw, 0, -hd), p(s * hw, 0, hd), p(s * hw, h, hd), p(s * hw, h + 1.1, 0), p(s * hw, h, -hd)], I.hoist, { facing: v3(s, 0, 0), edges: null })
    k.flat([p(-hw - 0.4, h - 0.1, s * (hd + 0.4)), p(hw + 0.4, h - 0.1, s * (hd + 0.4)), p(hw + 0.4, h + 1.1, 0), p(-hw - 0.4, h + 1.1, 0)], I.roof, {
      facing: v3(0, 1, s),
    })
  }
  k.flat([p(-1.4, 0.02, hd + 0.01), p(0, 0.02, hd + 0.01), p(0, 2.1, hd + 0.01), p(-1.4, 2.1, hd + 0.01)], I.slab, { facing: v3(0, 0, 1) })
}

// ── the skip bridge, its trestle and the A-frame ──────────────────────────────────────────────────────────────────

function bridge(k: Kit) {
  const d = SKIP_FOOT.clone().sub(SKIP_TOP).normalize()
  const side = v3().crossVectors(d, UP).normalize()
  if (side.z < 0) side.negate()
  const width = 4.4
  const depth = 3.0
  k.girder(SKIP_TOP, SKIP_FOOT, side, width, depth, 3.1, I.rust, { top: I.bridgeDeck })
  let nUp = v3().crossVectors(side, d).normalize()
  if (nUp.y < 0) nUp.negate()
  // the skip track
  for (const s of [-0.85, 0.85]) {
    const o = side.clone().multiplyScalar(s).addScaledVector(nUp, 0.12)
    k.box(SKIP_TOP.clone().add(o), SKIP_FOOT.clone().add(o), 0.2, 0.22, I.frame, { up: nUp })
  }
  // the skip car, part-way up
  const car = SKIP_TOP.clone().lerp(SKIP_FOOT, 0.42).addScaledVector(nUp, 0.25)
  k.box(car, car.clone().addScaledVector(nUp, 1.6), 2.2, 2.6, I.skip, { up: d })
  // the stair up its south side
  const so = side.clone().multiplyScalar(width / 2 + 0.85)
  k.flight(SKIP_FOOT.clone().add(so).setY(BASE), SKIP_TOP.clone().add(so), 1.2, I.tread, I.frame, I.rail)
  // the trestle holding it up
  const f = 0.57
  const topLine = SKIP_TOP.clone().lerp(SKIP_FOOT, f)
  for (const s of [-1, 1]) {
    const under = topLine.clone().addScaledVector(side, (s * width) / 2).addScaledVector(nUp, -depth)
    const foot = v3(under.x - 0.5, 0, under.z + s * 2.2)
    k.box(foot, under, 0.8, 0.8, I.rust)
    k.footTabs(foot.clone().setY(BASE), 0.8, 0.8, 0.5, I.tab)
  }
  const tl = (s: number, y: number) => {
    const under = topLine.clone().addScaledVector(side, (s * width) / 2).addScaledVector(nUp, -depth)
    const foot = v3(under.x - 0.5, 0, under.z + s * 2.2)
    return foot.lerp(under, y)
  }
  for (const [a, b] of [[0.05, 0.5], [0.5, 0.95]] as const) {
    k.strip(tl(-1, a), tl(1, b), 0.3, v3(1, 0, 0), I.rust)
    k.strip(tl(1, a), tl(-1, b), 0.3, v3(1, 0, 0), I.rust)
    k.box(tl(-1, b), tl(1, b), 0.35, 0.35, I.rust)
  }
  // the A-frame: two plated legs braced back from the top to the ground on the far side
  const tops = [v3(-5.2, 66, -5.2), v3(-5.2, 66, 5.2)]
  const feet = [v3(-26, 0, -10), v3(-24, 0, 5)]
  for (let i = 0; i < 2; i++) {
    k.box(feet[i]!, tops[i]!, 2.4, 1.9, I.aframe, { up: UP })
    k.footTabs(feet[i]!.clone().setY(BASE), 2.4, 2.4, 0.9, I.tab)
  }
  for (const t of [0.3, 0.55, 0.8]) {
    k.box(feet[0]!.clone().lerp(tops[0]!, t), feet[1]!.clone().lerp(tops[1]!, t), 0.8, 0.8, I.aframe)
  }
  for (const [a, b] of [[0.3, 0.55], [0.55, 0.8]] as const) {
    k.box(feet[0]!.clone().lerp(tops[0]!, a), feet[1]!.clone().lerp(tops[1]!, b), 0.4, 0.4, I.frame)
  }
}

// ── the pipes: uptakes, bleeders, downcomer and dust catcher ──────────────────────────────────────────────────────

function pipes(k: Kit) {
  // the uptakes: four big pipes up from the top cone, merging in pairs over the top
  const nodes = [v3(1.9, 67, 0), v3(-1.9, 67, 0)]
  for (const [sx, node] of [[1, nodes[0]!], [-1, nodes[1]!]] as const) {
    for (const sz of [-1, 1]) {
      k.pipe(fillet([v3(2.6 * sx, 50.2, 2.6 * sz), v3(2.6 * sx, 63.6, 2.6 * sz), node.clone()], 1.6, 4), 1.35, 10, I.pipe, { tabs: I.tab })
    }
  }
  // the bleeders: the horns on top, with their hats
  for (const [x, tip] of [[1.9, 80], [-1.9, 77.6]] as const) {
    k.pipe([v3(x, 66, 0), v3(x, tip, 0)], 0.95, 10, I.pipeGrey, { phase: 0.2 })
    k.lathe(v3(x, tip, 0), [[0, 0.95], [0, 1.45], [0.5, 1.45], [1.5, 0.3]], 10, (b) => (b === 2 ? I.band : I.pipe), { cap: I.band })
    k.tabRing(v3(x, LEVELS[5]!.y + 0.02, 0), 0.95, 10, 0.45, I.tab, { every: 2 })
  }
  // the downcomer: up out of the west pair, over the gooseneck and down the diagonal into the dust catcher
  const dc = v3(-30, 0, -26)
  const run = fillet(
    [nodes[1]!.clone(), v3(-1.9, 72.2, -0.4), v3(-7.8, 72.2, -3.6), v3(-11, 66, -7), v3(-29, 27.5, -25), v3(dc.x, 23.4, dc.z)],
    2.6,
    4,
  )
  k.pipe(run, 1.6, 12, I.pipe, { tabs: I.tab })
  // the dust catcher: a riveted drum on four legs, cones top and bottom
  k.lathe(dc, [[5.5, 0.9], [9.5, 4.8], [17.5, 4.8], [17.5, 5.1], [18.1, 5.1], [18.1, 4.8], [21, 1.8], [23.6, 1.8]], 14, (b) =>
    b === 0 ? I.shell : b === 1 ? I.hearth : b <= 4 ? I.band : I.shell,
  )
  k.tabRing(dc.clone().setY(23.6), 1.8, 14, 0.5, I.tab, { every: 2 })
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const f = v3(dc.x + Math.cos(a) * 4.6, 0, dc.z + Math.sin(a) * 4.6)
    k.box(f, v3(dc.x + Math.cos(a) * 3.9, 10.5, dc.z + Math.sin(a) * 3.9), 0.7, 0.7, I.frame)
    k.footTabs(f.clone().setY(BASE), 0.7, 0.7, 0.45, I.tab)
  }
  k.pipe([dc.clone().setY(5.8), dc.clone().setY(2.2), dc.clone().setY(2.2).add(v3(3, 0, 0))], 0.5, 6, I.pipeGrey)
  // a hot-blast stove: a tall riveted drum under a dome of card gores, its main running over the roof to the bustle pipe
  const st = v3(30, 0, -8.5)
  const R = 4.3
  const dome: P2[] = [[0, R], [27, R]]
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    dome.push([27 + Math.sin(a) * R * 0.9, Math.cos(a) * R])
  }
  k.lathe(st, dome, 14, (b) => (b === 0 ? I.stove : I.dome), { phase: 0.3 })
  k.lathe(st, [[4, R], [4, R + 0.35], [4.5, R + 0.35], [4.5, R]], 14, () => I.band, { phase: 0.3 })
  k.lathe(st, [[15, R], [15, R + 0.35], [15.5, R + 0.35], [15.5, R]], 14, () => I.band, { phase: 0.3 })
  k.tabRing(st.clone().setY(BASE + 0.02), R, 14, 0.7, I.tab)
  k.pipe(fillet([v3(st.x - R * 0.8, 22.5, st.z + 1.5), v3(13.8, 22.5, -3.8), v3(10.1, 25.9, -2.6)], 2, 3), 0.9, 8, I.pipeGrey, { tabs: I.tab })
  // risers up the west face of the frame
  for (const z of [-2.5, 2.5]) {
    k.pipe(fillet([v3(-10.2, 15, z), v3(-10.2, 44, z), v3(-7.2, 47.5, z * 0.6), v3(-4.6, 47.5, z * 0.6)], 1.2, 3), 0.45, 6, I.pipeGrey)
  }
}

export default {
  name: 'Maqueta de cartón',
  blurb: 'a card model kit: die-cut printed card pieces, white cut edges, scored folds, folded tubes and lattice strips, glue tabs, on its base',
  build: () => {
    const material = cardMaterial()
    const parts = [base, pavilion, furnace, steel, bridge, pipes].map((f, i) => {
      const k = new Kit(17 + i * 31)
      f(k)
      return k
    })
    const meshes = parts.map((k) => ({ geometry: k.geometry(), material: material as THREE.Material }))
    return { meshes, triangles: parts.reduce((n, k) => n + k.triangles, 0) }
  },
} satisfies BuildingVariant
