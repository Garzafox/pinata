// PROTOTYPE — Horno 3, variant A: "Mosaico de piñata". The blast furnace built exactly the way the game's piñatas are:
// every big form is one smooth implicit surface of blended round parts (the vessel a stack of round cones, the horns
// and downcomer bent tubes, the top works and hoist house pillowed boxes, the A-frame legs tapered tubes, the museum a
// rounded, faceted hipped mass), meshed, simplified, and wrapped in the tile-mosaic paper with relief, painted by part:
// rust-brown and black plates on the furnace, charcoal on the pipes, rust-orange on the skip bridge, the railings and
// the stairs, dark-grey louvre bands on the pavilion, and an orange "horno³" board lettered in tiles. The thin
// steelwork (columns, decks, trusses, railings, stairs) is plain paper strips in the same mosaic. A giant, friendly
// piñata of the Gigante Durmiente.
//   furnace   vessel, bands, bustle pipe, tuyeres, top works, hoist house, horns, downcomer, dust catcher, A-frame legs
//   pavilion  a low faceted hall (hipped roof, cut flat) and a taller clerestory hall behind, blended into one mass
//   iron      tower columns and bracing, decks and their brackets, A-frame ties, the skip track and its bucket
//   orange    railings, the zig-zag stair tower, the skip bridge truss with its bent and walkway stair
//   sign      the orange board over the glazed entrance
import type * as THREE from 'three'
import { type Part, type V3, fieldOf, tube } from '../../../paper/sdf'
import type { BuildingVariant } from '../../types'
import { Kit, add, deck, lerp, mul, ngon, norm, railing, stair, sub, truss } from './a/kit'
import { type Mass, boxOf, cell, facets, massPart, meshParts, nearest, paint, paper, patchTiles, pipeRun, ring, roundBox, smooth, tris } from './a/shapes'
import { sign } from './a/sign'

const TAU = Math.PI * 2
const DEG = Math.PI / 180

// ── the furnace ───────────────────────────────────────────────────────────────────────────────────────────────────

/** the vessel's profile: (height, radius), hearth → bosh → mantle → shaft → throat */
const PROFILE: [number, number][] = [
  [-1, 7], [9, 7], [14, 7.6], [21, 7.6], [25, 6.6], [27, 6.0], [44, 4.8], [48, 4.6], [51, 3.2],
]
const rAt = (y: number) => {
  for (let i = 1; i < PROFILE.length; i++) {
    const [y1, r1] = PROFILE[i]!
    const [y0, r0] = PROFILE[i - 1]!
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return PROFILE[PROFILE.length - 1]![1]
}

/** the A-frame legs: from the top works down to the ground on the east */
const LEG_TOP = (s: number): V3 => [5.2, 59, 4 * s]
const LEG_FOOT = (s: number): V3 => [33.5, -1, 8.6 * s]

function furnaceParts(): Part[] {
  const parts: Part[] = [tube('vessel', PROFILE.map(([y]) => [0, y, 0] as V3), PROFILE.map(([, r]) => r), 0)]
  // riveted bands round the vessel
  for (const y of [17, 22.2, 27.4, 32, 37, 42.5]) parts.push(ring('ridge', [0, y, 0], rAt(y) + 0.05, 0.45, 0.35))
  // the bustle pipe and its tuyere drops
  parts.push(ring('bustle', [0, 24.4, 0], 9.4, 1.0, 0.2))
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + 0.2
    const c = Math.cos(a)
    const s = Math.sin(a)
    parts.push(tube('tuyere', [[9.4 * c, 24, 9.4 * s], [9.6 * c, 21.5, 9.6 * s], [(rAt(18) + 0.3) * c, 18, (rAt(18) + 0.3) * s]], [0.5, 0.5, 0.45], 0.4))
  }
  // the top works and the hoist house on it
  parts.push(roundBox('top', [0, 58, 0], [4.4, 6.5, 4.4], 1.4, 2.2))
  parts.push(roundBox('house', [0.6, 67.6, 0], [3.2, 3.1, 3.0], 0.9, 0.8))
  // the horns: two uptakes rising from the throat, bending over like a gooseneck; the east one becomes the downcomer
  const hornW = smooth([[-2.4, 47, 1.4], [-3.2, 58, 1.4], [-3.7, 67, 1.4], [-5.0, 72.2, 1.4], [-7.8, 73.4, 1.4], [-10.2, 71.2, 1.4], [-11.0, 66.5, 1.4]], 3)
  parts.push(...pipeRun('pipe', hornW, () => 1.3, 1.0))
  const hornE = smooth([[2.4, 47, -1.4], [3.2, 58, -1.4], [3.7, 67, -1.4], [5.0, 72.2, -1.8], [7.8, 72.8, -3.2], [10.3, 69.5, -5.6], [13.5, 55, -11], [16.8, 39, -17.5], [19.2, 28.5, -21.4]], 3)
  parts.push(...pipeRun('pipe', hornE, (i) => (i < 12 ? 1.3 : 1.45), 1.0))
  // bleeder stacks on the goosenecks
  parts.push(tube('bleeder', [[-7.8, 73, 1.4], [-7.9, 79.5, 1.4]], [0.75, 0.55], 0.6))
  parts.push(tube('bleeder', [[7.8, 72.4, -3.2], [7.7, 78.5, -3.2]], [0.75, 0.55], 0.6))
  // the dust catcher the downcomer drops into
  parts.push(tube('dust', [[20, -1, -22], [20, 15, -22], [20, 21, -22], [19.4, 27.5, -21.5]], [4.3, 4.3, 4.3, 1.7], 1.2))
  // the A-frame: two big tapered legs braced back from the top works to the ground
  for (const s of [1, -1]) {
    parts.push(tube('leg', [LEG_TOP(s), LEG_FOOT(s)], [1.35, 1.75], 1.2))
    parts.push(roundBox('foot', [LEG_FOOT(s)[0], 0.6, LEG_FOOT(s)[2]], [2.4, 1.2, 2.4], 0.5, 0.8))
  }
  return parts
}

const FURNACE_REGIONS = ['rust', 'rust2', 'black', 'band', 'orange', 'pipe', 'pipe2', 'grey'] as const
const FURNACE_COLORS = {
  rust: '#7d4229', rust2: '#5f321f', black: '#2c2725', band: '#1c1918', orange: '#b8642f', pipe: '#2e3034', pipe2: '#43464c', grey: '#5d6065',
}

function furnace() {
  const parts = furnaceParts()
  const min: V3 = [-14, -1, -27.5]
  const max: V3 = [37, 80.5, 11.8]
  const { geometry, fine } = meshParts(parts, min, max, 0.48, 0.06)
  const vox = 0.5
  const tiles = paint(min, max, vox, FURNACE_REGIONS, (p) => {
    const [x, y, z] = p
    const n = cell(Math.floor(x / 2.4), Math.floor(y / 2.4), Math.floor(z / 2.4))
    switch (nearest(parts, p).name) {
      case 'vessel': {
        if (y < 27) {
          const row = Math.floor(y / 1.2)
          return row % 5 === 0 ? 'black' : n < 0.12 ? 'orange' : row % 2 ? 'rust' : 'rust2'
        }
        // the shaft's staves: a checker of plates, a black seam every fourth row
        const col = Math.floor((Math.atan2(z, x) / TAU + 0.5) * 18)
        const row = Math.floor(y / 1.8)
        return row % 4 === 0 ? 'black' : n < 0.1 ? 'orange' : (col + row) % 2 ? 'rust' : 'rust2'
      }
      case 'ridge':
        return 'band'
      case 'bustle':
      case 'tuyere':
        return 'pipe'
      case 'top': {
        const row = Math.floor(y / 1.2)
        return row % 4 === 0 ? 'black' : n < 0.18 ? 'orange' : row % 2 ? 'rust' : 'rust2'
      }
      case 'house':
        return y > 70 ? 'rust2' : n < 0.6 ? 'orange' : 'rust'
      case 'pipe': {
        // flange rings every 6 m up the pipe, patchy charcoal between
        if (Math.floor(y / 0.6) % 10 === 0) return 'band'
        return n < 0.35 ? 'pipe2' : 'pipe'
      }
      case 'bleeder':
        return y > 78 ? 'orange' : 'pipe2'
      case 'dust': {
        const row = Math.floor(y / 1.8)
        return row % 3 === 0 ? 'rust2' : n < 0.3 ? 'grey' : 'pipe2'
      }
      case 'leg':
        return n < 0.2 ? 'rust2' : 'black'
      default:
        return 'grey'
    }
  }, fine)
  return { geometry, material: paper(tiles, FURNACE_COLORS, FURNACE_REGIONS, 0.75, 0.6, vox) }
}

// ── the museum pavilion ───────────────────────────────────────────────────────────────────────────────────────────

const LOWER: Mass = {
  poly: [[-20, -8], [-10, -15], [12, -15], [32, -10], [41, 4], [40, 24], [22, 31], [-12, 27], [-21, 12]],
  wall: 11,
  pitch: 30 * DEG,
  cap: 26,
  round: 1.4,
}
const UPPER: Mass = {
  poly: [[11, -9], [30, -8], [38, 5], [37, 21], [24, 26], [11, 23]],
  wall: 24,
  pitch: 36 * DEG,
  cap: 34,
  round: 1.4,
}
/** the entrance facade: LOWER's edge (22, 31) → (−12, 27) */
const SOUTH = 6

const PAV_REGIONS = ['louvre', 'louvre2', 'rib', 'plinth', 'roof', 'roof2', 'clere', 'clere2', 'glass', 'trim', 'b1', 'b2', 'b3', 'b4', 'b5'] as const
const PAV_COLORS = {
  louvre: '#555a62', louvre2: '#33373d', rib: '#b9bbb6', plinth: '#26282c', roof: '#6a6e75', roof2: '#50545b', clere: '#80858b', clere2: '#5c6168',
  glass: '#9fcbdb', trim: '#9a9ea3', b1: '#e2407b', b2: '#f2c230', b3: '#58b04a', b4: '#ef6f2a', b5: '#3b7fd0',
}

function pavilion() {
  const lower = massPart('lower', LOWER, 0)
  const upper = massPart('upper', UPPER, 0.8)
  const field = fieldOf([lower, upper])
  const min: V3 = [-23.5, -1, -17.5]
  const max: V3 = [43.5, 35.5, 33.5]
  const { geometry, fine } = meshParts(field, min, max, 0.6, 0.12)
  const vox = 0.4
  const band = (y: number, a: string, b: string) => (Math.floor(y / 1.2) % 2 ? a : b)
  const tiles = paint(min, max, vox, PAV_REGIONS, (p) => {
    const [x, y, z] = p
    const up = Math.abs(upper.dist(x, y, z)) < Math.abs(lower.dist(x, y, z))
    const m = up ? UPPER : LOWER
    const h = (up ? upper : lower).hit(x, y, z)
    if (h.kind !== 'wall') return band(y, 'roof', 'roof2')
    if (y > m.wall - 0.6) return 'trim'
    if (up) return band(y, 'clere', 'clere2')
    if (y < 1.2) return 'plinth'
    if (h.i === SOUTH) {
      if (y < 3.6 && h.u > 8.5 && h.u < 19.5) return Math.floor(h.u / 2.4) % 4 === 0 ? 'rib' : 'glass'
      for (let k = 0; k < 5; k++) if (h.u > 21 + 2.6 * k && h.u < 22.8 + 2.6 * k && y > 3.4 && y < 9.6) return `b${k + 1}`
    }
    return band(y, 'louvre', 'louvre2')
  }, fine)
  return { geometry, material: paper(tiles, PAV_COLORS, PAV_REGIONS, 0.8, 0.6, vox, { value: 0.1 }) }
}

/** the pavilion's pale trim as paper strips: the cladding's vertical ribs on every facet, and a canopy over the door */
function trim() {
  const kit = new Kit()
  for (const m of [LOWER, UPPER]) {
    const up = m === UPPER
    facets(m.poly).forEach((f, i) => {
      const n: V3 = [f.nx, 0, f.nz]
      const count = Math.max(1, Math.round((f.len - 4) / 6))
      for (let k = 0; k <= count; k++) {
        const u = 2 + ((f.len - 4) * k) / count
        // leave the entrance, the banners and the sign clear
        if (!up && i === SOUTH && u > 7.5 && u < 36) continue
        const x = f.ax + f.tx * u + f.nx * 0.1
        const z = f.az + f.tz * u + f.nz * 0.1
        kit.bar([x, up ? 15 : 1.2, z], [x, m.wall - 0.7, z], 0.5, 0.35, n)
      }
      if (!up && i === SOUTH) {
        const at = (u: number, out: number): V3 => [f.ax + f.tx * u + f.nx * out, 3.9, f.az + f.tz * u + f.nz * out]
        kit.bar(at(8.3, 1.1), at(19.7, 1.1), 2.2, 0.3)
        for (const u of [8.6, 19.4]) kit.bar(add(at(u, 2.0), [0, -3.9, 0]), at(u, 2.0), 0.22, 0.22, n)
      }
    })
  }
  const geometry = kit.geometry()
  const [min, max] = boxOf(geometry)
  const material = paper(patchTiles(min, max, 1.5, [0.7, 0.3], 11), { 0: '#c6c8c2', 1: '#aeb1ac' }, ['0', '1'], 0.4, 0.3, 1.5)
  return { geometry, material, triangles: kit.triangles }
}

// ── the steelwork ─────────────────────────────────────────────────────────────────────────────────────────────────

const sq = (h: number): [number, number][] => [[h, h], [-h, h], [-h, -h], [h, -h]]
/** the furnace's decks, bottom to top: octagons low down, squares higher, a small one on the hoist house */
const DECKS: { y: number; plan: [number, number][] }[] = [
  { y: 26, plan: ngon(8, 12, TAU / 16) },
  { y: 33, plan: sq(8.6) },
  { y: 40, plan: ngon(8, 11, TAU / 16) },
  { y: 47, plan: sq(8.6) },
  { y: 54, plan: sq(8.6) },
  { y: 61, plan: sq(8.6) },
  { y: 66.5, plan: sq(8.6) },
  { y: 70.9, plan: sq(4.1) },
]
const COL = 7.5

/** the skip bridge: from the top works down to the ground on the WNW, at 55° */
const SKIP_DIR = norm([-0.9, 0, -0.44])
const SKIP_TOP: V3 = [-4.6, 63.2, -0.5]
const SKIP_FOOT: V3 = add(SKIP_TOP, add(mul(SKIP_DIR, 62.4 / Math.tan(55 * DEG)), [0, -62.4, 0]))

function steel() {
  const iron = new Kit()
  const orange = new Kit()

  // the tower's four columns and their cross bracing between the big decks
  const corners: V3[] = [[COL, 0, COL], [-COL, 0, COL], [-COL, 0, -COL], [COL, 0, -COL]]
  for (const c of corners) iron.bar([c[0], 15, c[2]], [c[0], 66.5, c[2]], 0.9, 0.9, [1, 0, 0])
  const bays = [26, 40, 54, 66.5]
  for (let b = 0; b < bays.length - 1; b++)
    for (let i = 0; i < 4; i++) {
      const a = corners[i]!
      const c = corners[(i + 1) % 4]!
      const y0 = bays[b]! - 0.6
      const y1 = bays[b + 1]! - 0.8
      iron.bar([a[0], y0, a[2]], [c[0], y1, c[2]], 0.4, 0.4)
      iron.bar([c[0], y0, c[2]], [a[0], y1, a[2]], 0.4, 0.4)
    }

  // decks with their brackets back to the vessel, and orange railings round them
  for (const { y, plan } of DECKS) {
    const rim = deck(iron, plan, y)
    railing(orange, rim, true)
    if (y > 68) continue
    for (const [x, z] of plan) {
      const d = norm([x, 0, z])
      const r = y < 50 ? rAt(y - 4.5) : 4.4
      iron.bar([d[0] * r, y - 4.5, d[2] * r], [x * 0.93, y - 0.8, z * 0.93], 0.4, 0.4)
    }
  }

  // the zig-zag stair tower on the south-east face: flights in two lanes, landings at each deck, from the museum roof
  const levels = [21.5, ...DECKS.filter((d) => d.y < 68).map((d) => d.y)]
  const lanes = [
    [11.6, 13.0],
    [13.2, 14.6],
  ]
  const X0 = 1
  const X1 = 8.6
  for (let i = 0; i < levels.length - 1; i++) {
    const y0 = levels[i]!
    const y1 = levels[i + 1]!
    const lane = lanes[i % 2]!
    const z = (lane[0]! + lane[1]!) / 2
    const east = i % 2 === 0
    stair(orange, [east ? X0 : X1, y0, z], [east ? X1 : X0, y1, z], lane[1]! - lane[0]! - 0.1)
    // the landing at the top, reaching back to the deck
    const xa = east ? X1 : X0
    const xb = east ? X1 + 1.6 : X0 - 1.6
    const inner = y1 === 26 ? 11.0 : y1 === 40 ? 10.1 : 8.6
    deck(iron, [[Math.min(xa, xb), inner], [Math.max(xa, xb), inner], [Math.max(xa, xb), 14.7], [Math.min(xa, xb), 14.7]], y1, 0.3)
    railing(orange, [[xa, y1, 14.7], [xb, y1, 14.7], [xb, y1, inner]], false)
    // a post holding the landing up
    iron.bar([xb, y1 - 7, 14.6], [xb, y1 - 0.3, 14.6], 0.4, 0.4, [1, 0, 0])
  }
  // the first landing, on the museum roof
  deck(iron, [[X0 - 1.8, 11.4], [X0, 11.4], [X0, 14.8], [X0 - 1.8, 14.8]], levels[0]!, 1.6)

  // the A-frame's ties and cross bracing between the legs
  const leg = (s: number, t: number) => lerp(LEG_TOP(s), LEG_FOOT(s), t)
  const ties = [0.22, 0.48, 0.74]
  for (const t of ties) iron.bar(leg(1, t), leg(-1, t), 0.75, 0.9)
  for (let i = 0; i < ties.length - 1; i++) {
    iron.bar(leg(1, ties[i]!), leg(-1, ties[i + 1]!), 0.5, 0.5)
    iron.bar(leg(-1, ties[i]!), leg(1, ties[i + 1]!), 0.5, 0.5)
  }
  // the gantry beam over the top, from the skip bridge's head to the legs
  iron.bar([-6.5, 65, 0], [6.5, 65, 0], 1.0, 1.2)

  // the skip bridge: a long rust-orange box truss at 55°, one support bent, a walkway stair along its south side
  const up: V3 = [0, 1, 0]
  const W = 4.2
  const tr = truss(orange, add(SKIP_FOOT, [0, 1.0, 0]), SKIP_TOP, up, W, 3.4, 4.4, 0.55, 0.32)
  const side = tr.v[2] > 0 ? tr.v : mul(tr.v, -1)
  // the skip track inside, and a skip bucket halfway up
  for (const s of [-0.9, 0.9]) iron.bar(add(add(SKIP_FOOT, [0, 1.35, 0]), mul(tr.v, s)), add(add(SKIP_TOP, [0, 0.35, 0]), mul(tr.v, s)), 0.25, 0.25, tr.u)
  const bucket = lerp(add(SKIP_FOOT, [0, 1.0, 0]), SKIP_TOP, 0.58)
  const bd = norm(sub(SKIP_TOP, SKIP_FOOT))
  iron.bar(add(add(bucket, mul(bd, -1.2)), mul(tr.u, 1.35)), add(add(bucket, mul(bd, 1.2)), mul(tr.u, 1.35)), 2.2, 1.9, tr.u)
  // the bent: two legs from the bottom chords to the ground, tied and crossed
  const bentT = 0.3
  const feet: V3[] = []
  for (const [a, b] of tr.corners.slice(0, 2)) {
    const p = lerp(a, b, bentT)
    const foot: V3 = [p[0], 0, p[2]]
    feet.push(foot)
    orange.bar(p, foot, 0.7, 0.7, [1, 0, 0])
  }
  const [bentL, bentR] = tr.corners.slice(0, 2).map(([a, b]) => lerp(a, b, bentT)) as [V3, V3]
  for (const f of [0.3, 0.65]) orange.bar(lerp(feet[0]!, bentL, f), lerp(feet[1]!, bentR, f), 0.4, 0.4)
  orange.bar(lerp(feet[0]!, bentL, 0.3), lerp(feet[1]!, bentR, 0.65), 0.35, 0.35)
  orange.bar(lerp(feet[1]!, bentR, 0.3), lerp(feet[0]!, bentL, 0.65), 0.35, 0.35)
  // the walkway stair outside the south chord
  const walkOff = mul(side, W / 2 + 0.75)
  stair(orange, add(add(SKIP_FOOT, walkOff), [0, 0.2, 0]), add(add(SKIP_TOP, walkOff), [0, 0.2, 0]), 1.2, 0.3)

  // the patchy papers: iron is charcoal-brown with rust patches, the orange is three weathered oranges
  const ironGeo = iron.geometry()
  const orangeGeo = orange.geometry()
  const [imin, imax] = boxOf(ironGeo)
  const [omin, omax] = boxOf(orangeGeo)
  const ironMat = paper(patchTiles(imin, imax, 1.4, [0.55, 0.3, 0.15], 3), { 0: '#3b2d27', 1: '#56392a', 2: '#29252a' }, ['0', '1', '2'], 0.45, 0.34, 1.4)
  const orangeMat = paper(patchTiles(omin, omax, 1.2, [0.5, 0.3, 0.2], 7), { 0: '#c4642b', 1: '#a44f22', 2: '#dc7b38' }, ['0', '1', '2'], 0.4, 0.3, 1.2)
  return [
    { geometry: ironGeo, material: ironMat, triangles: iron.triangles },
    { geometry: orangeGeo, material: orangeMat, triangles: orange.triangles },
  ]
}

// ── the variant ───────────────────────────────────────────────────────────────────────────────────────────────────

export default {
  name: 'Mosaico de piñata',
  blurb: 'The furnace as a giant piñata: blended round forms (vessel, horns, legs, the faceted museum) in tile-mosaic paper with relief, the steelwork in paper strips',
  build: () => {
    const meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = []
    let triangles = 0
    for (const m of [furnace(), pavilion()]) {
      meshes.push(m)
      triangles += tris(m.geometry)
    }
    for (const m of [...steel(), trim()]) {
      meshes.push({ geometry: m.geometry, material: m.material })
      triangles += m.triangles
    }
    // the orange board over the entrance, on the south facade
    const along = norm([34, 0, 4])
    const board = sign({
      text: 'horno³',
      c: [8, 5.9, 29.35 + 0.55],
      along,
      size: [11.6, 3.1, 0.5],
      px: 0.3,
      colors: { board: '#f08a24', ink: '#2a2320', edge: '#f6e7cf' },
    })
    meshes.push({ geometry: board.geometry, material: board.material })
    triangles += board.triangles
    return { meshes, triangles }
  },
} satisfies BuildingVariant
