// PROTOTYPE — Horno 3, variant E: papel picado. The steel's openwork is punched tissue: the skip bridge, the tower's
// columns, the A-frame's bracing, the headframe, every railing and every gallery's edge are flat paper sheets with
// cut-out steel-truss triangles, diamonds and flowers (one atlas, alpha-tested so the holes cut the shadows too), and
// the galleries' aprons are strings of fiesta flags. The solid parts (the furnace, the goose-neck pipes, the dust
// catcher, the A-frame's legs) are grained card that lets a little sun through; the museum pavilion is rows of cut
// card strips (louvre walls, shingled hipped roofs), with its banners, a cut "horno³" sign, and flag strings across
// the plaza. Built in a local frame (the skip bridge along +x) and turned to face the garden. Helpers: ./e/*.ts.
import * as THREE from 'three'
import type { BuildingVariant } from '../../types'
import { seeded } from '../../../paper/flaps'
import { type V2, type V3, Geo, Y, add, basis, beam, box, circle, cross, dist, hex, lathe, lerp, mul, norm, pipe, ringDeck, roundPath, shade, sub } from './e/geo'
import { cardGrain, papelAtlas, paperMaterial } from './e/paper'
import { type Sheets, apron, chamfered, festoon, platform, sheet, sheetQuad, stair, truss } from './e/steel'
import { fascia, louvres, mullions, shingles } from './e/cladding'

// ── palette ────────────────────────────────────────────────────────────────────────────────────────────────────
const C = {
  vessel: hex('#5e3a2c'),
  vessel2: hex('#6e4331'),
  band: hex('#3a2723'),
  rust: hex('#c9612a'),
  rustDark: hex('#7c3a1d'),
  column: hex('#a14c24'),
  rail: hex('#e2872f'),
  deck: hex('#5a3d30'),
  step: hex('#b65a28'),
  pipe: hex('#2d2c31'),
  pipe2: hex('#3d3c43'),
  leg: hex('#352c2a'),
  wall: hex('#6d717b'),
  wall2: hex('#5e626c'),
  roof: hex('#7d808a'),
  roof2: hex('#8a8d96'),
  mullion: hex('#d4d0c6'),
  glass: hex('#3a5263'),
  canopy: hex('#2c2e34'),
  sign: hex('#f28a1e'),
  signBack: hex('#26262b'),
}
/** fiesta tissue for the gallery aprons and the flags */
const FIESTA = ['#e2438a', '#27b0b3', '#f4bf28', '#6cc04a', '#9a5ccf', '#f07a2a', '#e2463f'].map(hex)
/** the entrance banners' colours (as in the photo) */
const BANNERS = ['#e0478e', '#f2cf3a', '#8cc63f', '#ee6b5b', '#3b7fd0'].map(hex)

// ── the furnace's profile (radius, height), local: the axis at the origin ─────────────────────────────────────────
const VESSEL: V2[] = [
  [7.0, 0], [7.0, 5], [7.0, 10], [7.05, 15], [7.8, 19], [8.0, 22], [8.0, 25], [7.6, 28], [6.9, 33], [6.3, 38], [5.7, 43],
  [5.3, 46], [4.8, 49], [3.2, 53], [2.4, 55], [0, 55.3],
]
/** the vessel's radius at height y */
function vr(y: number) {
  for (let k = 0; k + 1 < VESSEL.length; k++) {
    const [r0, y0] = VESSEL[k]!
    const [r1, y1] = VESSEL[k + 1]!
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0)
  }
  return 0
}

/** the galleries: height, half-size of the chamfered square, the radius they wrap */
const LEVELS: { y: number; S: number; inner: number }[] = [
  { y: 29, S: 11.5, inner: vr(29) + 0.25 },
  { y: 37, S: 10.2, inner: vr(37) + 0.25 },
  { y: 45, S: 9.2, inner: vr(45) + 0.25 },
  { y: 52, S: 8.6, inner: vr(52) + 0.25 },
  { y: 58, S: 9.2, inner: 2.45 },
  { y: 64, S: 6.6, inner: 2.75 },
  { y: 70, S: 5.2, inner: 1.0 },
]

function furnace(s: Sheets) {
  const { card } = s
  lathe(card, [0, 0, 0], VESSEL, 56, (k) => (k % 2 ? C.vessel2 : C.vessel))
  // cooling bands and staves: rings of darker card glued round
  for (const y of [10.5, 14.5, 18.2, 21.5, 30, 35, 40, 44.5, 48]) {
    const r = vr(y)
    lathe(card, [0, 0, 0], [[r - 0.05, y - 0.4], [r + 0.3, y - 0.3], [r + 0.3, y + 0.3], [r - 0.05, y + 0.4]], 56, () => C.band)
  }
  // a punched sleeve round the hearth (its staves, as X-braced paper), in two tiers
  const ring = circle([0, 0, 0], 7.6, 12)
  for (const y0 of [0.6, 5.4]) {
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!
      const b = ring[(k + 1) % ring.length]!
      sheet(s.cut, s.atlas.xbrace, [a[0], y0, a[2]], [b[0], y0, b[2]], Y, 4.4, C.rustDark, 1)
    }
  }
  // the bustle pipe and its tuyeres
  pipe(card, circle([0, 26.4, 0], 10.2, 40), 1.0, 10, C.pipe2, { closed: true })
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2
    const d: V3 = [Math.cos(a), 0, Math.sin(a)]
    pipe(card, roundPath([add([0, 25.6, 0], d, 10.2), add([0, 24.8, 0], d, 10.0), add([0, 24.3, 0], d, 7.9)], 0.5, 3), 0.22, 5, C.pipe)
  }
  // the top: charging top, receiving hopper, bell rod
  lathe(card, [0, 0, 0], [[2.4, 54.9], [2.2, 55.2], [2.2, 61], [1.4, 61.2], [3.1, 65.5], [2.85, 65.7]], 40, (k) => (k === 3 ? C.vessel2 : C.band))
  lathe(card, [0, 0, 0], [[0.8, 61], [0.8, 71.4], [0, 72]], 16, () => C.pipe2)
}

function tower(s: Sheets) {
  // four lattice columns up the furnace, to the charging floor
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    truss(s, [x * 6.4, 0, z * 6.4], [x * 6.4, 58, z * 6.4], 1.2, 1.2, C.column, C.rustDark, [1, 0, 0])
  }
  // the galleries, each with its apron of fiesta flags
  LEVELS.forEach((l, i) => {
    platform(s, {
      at: [0, l.y, 0],
      outline: chamfered(l.S, l.S * 0.3),
      inner: l.inner,
      deck: shade(C.deck, (i % 2) * 0.06),
      rail: C.rail,
      apron: FIESTA[i % FIESTA.length]!,
      apronH: l.y >= 64 ? 0.8 : 1.05,
    })
  })
  // zig-zag stairs up the south face, one flight per storey, alternating
  for (let i = 0; i + 1 < LEVELS.length; i++) {
    const lo = LEVELS[i]!
    const hi = LEVELS[i + 1]!
    const rise = hi.y - lo.y
    const run = Math.min(rise * 1.05, hi.S * 1.1)
    const z = hi.S - 0.95
    const dir = i % 2 ? -1 : 1
    stair(s, [(-dir * run) / 2, lo.y, z], [(dir * run) / 2, hi.y, z], 1.1, C.step, C.rail)
  }
  // the headframe over the top: four lattice columns, beams across, a sheave wheel
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    truss(s, [x * 3.2, 58, z * 3.2], [x * 3.2, 74.5, z * 3.2], 0.9, 0.9, C.rust, C.rustDark, [1, 0, 0])
  }
  for (const [a, b] of [
    [[3.2, 74.6, 3.2], [3.2, 74.6, -3.2]],
    [[-3.2, 74.6, 3.2], [-3.2, 74.6, -3.2]],
    [[3.2, 74.6, 3.2], [-3.2, 74.6, 3.2]],
    [[3.2, 74.6, -3.2], [-3.2, 74.6, -3.2]],
  ] as [V3, V3][]) {
    beam(s.card, a, b, 0.5, 0.6, C.rustDark)
    sheet(s.cut, s.atlas.truss, add(a, Y, -2.6), add(b, Y, -2.6), Y, 2.3, C.rust)
  }
  // the sheave wheel the skip's rope runs over, on two bearing posts
  const hub: V3 = [3.2, 76.2, 0]
  pipe(s.card, circle([0, 0, 0], 1.2, 20).map(([x, , z]): V3 => [hub[0] + x, hub[1] + z, 0]), 0.14, 5, C.pipe, { closed: true })
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 4
    const d: V3 = [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0]
    beam(s.card, sub(hub, d), add(hub, d), 0.09, 0.09, C.pipe, [0, 0, 1])
  }
  for (const z of [-0.45, 0.45]) beam(s.card, [hub[0], 74.9, z], [hub[0], hub[1] + 0.1, z], 0.25, 0.2, C.rustDark)
  beam(s.card, add(hub, [0, 0, -0.5]), add(hub, [0, 0, 0.5]), 0.18, 0.18, C.band)
}

/** the goose-neck uptakes (the horns), the downcomers, the dust catcher */
function pipes(s: Sheets) {
  const { card } = s
  const R = 1.2
  // two goose-necks rise off the top and arch out to either side (the horns); the east one comes down and runs
  // round the back of the galleries as a header into the west one, which drops as one big downcomer to the dust
  // catcher off to the north-west
  const Y0 = 59.5
  const east: V3[] = [[2.6, 54, 0], [2.6, 71, 0], [10.5, 71, -7], [10.5, Y0, -7], [10.5, Y0, -11], [-9.8, Y0, -11]]
  const west: V3[] = [[-2.6, 54, 0], [-2.6, 71, 0], [-10.5, 71, -7], [-10.5, Y0 + 2, -8], [-10.5, Y0, -11], [-19.6, 31.6, -22.6]]
  pipe(card, roundPath(east, 3.2, 8), R, 16, C.pipe)
  pipe(card, roundPath(west, 3.2, 8), R, 16, C.pipe2)
  // bleeders standing up off the necks, like the horns' tips
  for (const x of [-1, 1]) {
    const p: V3 = [x * 7.4, 71, -4.25]
    pipe(card, [add(p, Y, 0.5), add(p, Y, 5.5)], 0.42, 10, C.pipe2)
    lathe(card, add(p, Y, 5.5), [[0.62, 0], [0.62, 0.5], [0, 0.9]], 10, () => C.band)
  }
  // the dust catcher: a cone-bottomed drum on four legs, a cone top where the downcomers enter
  const dc: V3 = [-21, 0, -24]
  lathe(card, dc, [[0.8, 4], [4.6, 10], [4.6, 16], [4.6, 22], [2.2, 30], [2.2, 31.5], [0, 31.6]], 36, (k) => (k % 2 ? C.pipe2 : C.pipe))
  lathe(card, dc, [[4.65, 15.7], [4.9, 15.8], [4.9, 16.2], [4.65, 16.3]], 36, () => C.band)
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    beam(card, [dc[0] + x * 3.4, 0, dc[2] + z * 3.4], [dc[0] + x * 3.4, 11, dc[2] + z * 3.4], 0.7, 0.7, C.leg)
  }
  // lattice bracing between the dust catcher's legs
  for (const [a, b] of [[[1, 1], [1, -1]], [[-1, 1], [-1, -1]], [[1, 1], [-1, 1]], [[1, -1], [-1, -1]]] as const) {
    const pa: V3 = [dc[0] + a[0] * 3.4, 0.3, dc[2] + a[1] * 3.4]
    const pb: V3 = [dc[0] + b[0] * 3.4, 0.3, dc[2] + b[1] * 3.4]
    sheet(s.cut, s.atlas.xbrace, pa, pb, Y, 6.8, C.rust, 1)
  }
}

/** the skip bridge: a long box truss at ~60° from the top works to the ground, on a trestle, with a skip car */
function skipBridge(s: Sheets) {
  const top: V3 = [6.5, 65, 0]
  const foot: V3 = [6.5 + 66 / 1.7, -1, 0]
  const W = 4.2
  const D = 3.6
  truss(s, foot, top, W, D, C.rust, C.rustDark)
  const t = norm(sub(top, foot))
  const [side, up] = basis(t)
  // walkway railings along its top edges
  for (const k of [-1, 1]) {
    const o = add(mul(side, (k * W) / 2), up, D / 2)
    sheet(s.cut, s.atlas.rail, add(foot, o), add(top, o), Y, 1.1, C.rail)
  }
  // the skip car on its rails
  const at = add(lerp(foot, top, 0.58), up, D / 2 + 0.8)
  box(s.card, at, [side, up, t], [1.2, 0.8, 1.5], C.pipe2)
  for (const k of [-0.9, 0.9]) beam(s.card, add(add(foot, side, k), up, D / 2 + 0.1), add(add(top, side, k), up, D / 2 + 0.1), 0.2, 0.2, C.rustDark, up)
  // the trestle under it: two lattice legs and a punched brace between them
  const x = 29.5
  const under = add(foot, up, -D / 2)
  const h = under[1] + ((x - under[0]) / t[0]) * t[1]
  for (const z of [-3.4, 3.4]) truss(s, [x, 0, z], [x, h, z], 1.1, 1.1, C.rust, C.rustDark, [1, 0, 0])
  beam(s.card, [x, h + 0.2, -3.9], [x, h + 0.2, 3.9], 0.8, 0.6, C.rustDark, [1, 0, 0])
  for (let k = 0; k < 3; k++) {
    const y0 = (h * k) / 3
    const y1 = (h * (k + 1)) / 3
    sheetQuad(s.cut, s.atlas.xbrace, [x, y0, -3.4], [x, y0, 3.4], [x, y1, 3.4], [x, y1, -3.4], C.rust)
  }
}

/** the A-frame: two dark legs braced back from the top works to the ground, punched bracing between; the jib */
function aFrame(s: Sheets) {
  const legs: [V3, V3][] = [-1, 1].map((k) => [[-44, 0, k * 11], [-3.6, 66, k * 3.6]] as [V3, V3])
  for (const [a, b] of legs) beam(s.card, a, b, 1.5, 1.25, C.leg, [0, 0, 1])
  const ts = [0.05, 0.24, 0.43, 0.62, 0.8, 0.95]
  for (let i = 0; i < ts.length; i++) {
    const p = lerp(legs[0]![0], legs[0]![1], ts[i]!)
    const q = lerp(legs[1]![0], legs[1]![1], ts[i]!)
    beam(s.card, p, q, 0.7, 0.7, C.leg, [1, 0, 0])
    if (i + 1 < ts.length) {
      const p1 = lerp(legs[0]![0], legs[0]![1], ts[i + 1]!)
      const q1 = lerp(legs[1]![0], legs[1]![1], ts[i + 1]!)
      sheetQuad(s.cut, s.atlas.xbrace, p, q, q1, p1, C.rust)
    }
  }
  // the jib out over the pavilion, and its tie back to the headframe
  truss(s, [-3.9, 61, 2.6], [-17, 61, 2.6], 2.2, 2.2, C.rust, C.rustDark)
  beam(s.card, [-3.4, 74.3, 2.6], [-17, 62.1, 2.6], 0.45, 0.45, C.rustDark)
  apron(s, [[-4.2, 59.9, 3.8], [-17, 59.9, 3.8]], 0.9, FIESTA[0]!)
  apron(s, [[-4.2, 59.9, 1.4], [-17, 59.9, 1.4]], 0.9, FIESTA[2]!)
}

// ── the museum pavilion ──────────────────────────────────────────────────────────────────────────────────────────

const oct = (cx: number, cz: number, rx: number, rz: number, y: number): V3[] =>
  Array.from({ length: 8 }, (_, k) => {
    const a = Math.PI / 8 + (k * Math.PI) / 4
    return [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz] as V3
  })
const outward = (a: V3, b: V3): V3 => norm(cross(Y, sub(b, a)))

function pavilion(s: Sheets, rand: () => number) {
  const g = s.card
  const WALL = 10
  const EAVE2 = 17.5
  const CLER = 20
  const TOP = 23.5
  const outer = oct(-11, 9, 31, 24, 0)
  const mid = oct(-5, 4, 19.5, 17, 0)
  const top = oct(0, 0, 9.4, 9.4, 0)
  const at = (p: V3, y: number): V3 => [p[0], y, p[2]]
  const wallCols = [C.wall, C.wall2, shade(C.wall, 0.05), C.wall2]
  const roofCols = [C.roof, C.roof2, shade(C.roof, -0.04)]
  const ENTRANCE = 1
  for (let k = 0; k < 8; k++) {
    const a = outer[k]!
    const b = outer[(k + 1) % 8]!
    const o = outward(a, b)
    const entrance = k === ENTRANCE
    // walls
    louvres(g, a, b, entrance ? 4.6 : 0, WALL, o, wallCols, 0.55, 0.42)
    mullions(g, a, b, 0, WALL, o, [0, 0.25, 0.5, 0.75], C.mullion)
    fascia(g, a, b, WALL + 0.3, 0.7, o, shade(C.roof, 0.12))
    // roof, first tier
    const m0 = mid[k]!
    const m1 = mid[(k + 1) % 8]!
    shingles(g, at(a, WALL), at(b, WALL), at(m1, EAVE2), at(m0, EAVE2), 16, roofCols)
    // clerestory band
    const om = outward(m0, m1)
    louvres(g, m0, m1, EAVE2, CLER, om, wallCols, 0.4, 0.22)
    mullions(g, m0, m1, EAVE2, CLER, om, [0, 0.33, 0.66], C.mullion, 0.2)
    fascia(g, m0, m1, CLER + 0.25, 0.5, om, shade(C.roof, 0.12))
    // roof, second tier, up to the collar round the furnace
    const t0 = top[k]!
    const t1 = top[(k + 1) % 8]!
    shingles(g, at(m0, CLER), at(m1, CLER), at(t1, TOP), at(t0, TOP), 8, roofCols)
  }
  // the collar deck between the roof and the furnace
  ringDeck(g, [0, TOP, 0], top.map(([x, , z]): V2 => [x, z]), vr(TOP) - 0.1, 0.3, shade(C.roof, -0.1), 4)

  // the entrance facet: glazing, a canopy, the cut sign, banners
  const a = outer[ENTRANCE]!
  const b = outer[ENTRANCE + 1]!
  const o = outward(a, b)
  const along = norm(sub(b, a))
  const L = dist(a, b)
  const P = (t: number, y: number, out = 0): V3 => add([a[0] + along[0] * t, y, a[2] + along[2] * t], o, out)
  g.card(P(0, 0, -0.2), P(L, 0, -0.2), P(L, 4.6, -0.2), P(0, 4.6, -0.2), C.glass)
  for (let t = 0; t <= L; t += 2.2) beam(g, P(t, 0, -0.1), P(t, 4.6, -0.1), 0.14, 0.2, C.mullion)
  box(g, P(L / 2, 4.75, 1.6), [along, Y, o], [L / 2 - 1, 0.15, 1.9], C.canopy)
  // the sign: dark board, the orange sheet with its letters cut out in front (u runs against `along`, to read from outside)
  const s0 = 1.6
  box(g, P(s0 + 4.2, 6.3, 0.55), [along, Y, o], [4.4, 1.25, 0.12], C.signBack)
  sheetQuad(s.cut, s.atlas.sign, P(s0 + 8.0, 5.3, 0.72), P(s0 + 0.4, 5.3, 0.72), P(s0 + 0.4, 7.2, 0.72), P(s0 + 8.0, 7.2, 0.72), C.sign)
  // the banners: stacks of three flags on rods
  BANNERS.forEach((col, i) => {
    const t = L - 1.6 - i * 1.95
    beam(g, P(t - 0.8, 9.75, 0.7), P(t + 0.8, 9.75, 0.7), 0.1, 0.1, C.canopy)
    for (let j = 0; j < 3; j++) {
      const y1 = 9.7 - j * 1.22
      sheetQuad(s.cut, s.atlas.flower, P(t - 0.7, y1 - 1.1, 0.7), P(t + 0.7, y1 - 1.1, 0.7), P(t + 0.7, y1, 0.7), P(t - 0.7, y1, 0.7), shade(col, j * 0.06))
    }
  })
  // two poles in the plaza and flag strings to the facade
  const poleA: V3 = [-1, 0, 47]
  const poleB: V3 = [-22, 0, 46]
  for (const p of [poleA, poleB]) {
    beam(g, p, add(p, Y, 7.6), 0.22, 0.22, C.canopy)
    lathe(g, add(p, Y, 7.6), [[0.25, 0], [0, 0.4]], 8, () => C.sign)
  }
  const tipA = add(poleA, Y, 7.3)
  const tipB = add(poleB, Y, 7.3)
  festoon(s, tipA, tipB, 0.9, FIESTA, rand)
  for (const [p, t] of [[tipA, 3.5], [tipA, 9], [tipB, 13], [tipB, 18.5], [tipA, 15], [tipB, 6]] as [V3, number][]) {
    festoon(s, p, P(t, 9.9, 0.4), 0.7, FIESTA.slice(p === tipA ? 2 : 4).concat(FIESTA), rand)
  }
}

function build() {
  const rand = seeded(23)
  const atlas = papelAtlas()
  const s: Sheets = { cut: new Geo(), card: new Geo(), atlas }
  furnace(s)
  tower(s)
  pipes(s)
  skipBridge(s)
  aFrame(s)
  pavilion(s, rand)
  // turn the local frame (skip bridge along +x) so the bridge and the A-frame stand side-on to the garden, and move
  // the furnace a little north-east of the footprint's centre, the pavilion wrapping its foot toward the plaza
  const place = new THREE.Matrix4().makeRotationY(0.25).setPosition(6, 0, -6)
  const cardGeo = s.card.geometry().applyMatrix4(place)
  const cutGeo = s.cut.geometry().applyMatrix4(place)
  return {
    meshes: [
      { geometry: cardGeo, material: paperMaterial(cardGrain(), { glow: 0.05, through: 0.08 }) },
      { geometry: cutGeo, material: paperMaterial(atlas.texture, { cut: true, glow: 0.1, through: 0.35 }) },
    ],
    triangles: s.card.triangles + s.cut.triangles,
  }
}

export default {
  name: 'Papel picado',
  blurb: 'The steel openwork (skip bridge, columns, bracing, railings, gallery edges) punched from tissue like papel picado; the furnace and pipes in grained card; the pavilion in rows of cut card strips.',
  build,
} satisfies BuildingVariant
