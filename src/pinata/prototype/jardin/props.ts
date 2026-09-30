// PROTOTYPE — the garden's pieces, made the way the piñatas are: a shape (an implicit surface of blended round parts,
// or a lathe for the pot), wrapped in the same tile-mosaic paper with relief, and crepe fringe where it helps. Each is
// built once, the first time it's needed, and shared by every copy placed. The meshed ones are simplified as the
// piñatas are (the paper's tiles and relief are per pixel, so flat stretches don't need the mesher's even grid).
//   maceta     a Talavera pot (blue and white band, yellow rows), its cempasúchil grown separately (see Flowers)
//   árbol      a crepe-paper tree: a tiled trunk and canopy, fringed with hanging green cards
//   nopal      three pads with pale areoles and magenta tunas
//   comedero   a wooden trough of grain on legs, for the burro
import * as THREE from 'three'
import { type Part, type PartInfo, type V3, ellipsoid, fieldOf, surfaceNets, tube } from '../paper/sdf'
import { type Paper, RELIEF, type TileLook, type Tiles, tileMaterial } from '../paper/tileMaterial'
import { sampleSurface, seeded } from '../paper/flaps'
import { simplifyMesh } from '../paper/simplify'
import { type Card, buildCards, crepeMaterial } from './crepe'

export type Rgb = [number, number, number]
const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

/** '#rrggbb' → the paper's sRGB bytes (not through THREE.Color, which would hand back linear values) */
const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

/** Paints the region grid over [min, max]: `regionOf(p)` names a region per cell (only cells near the surface matter). */
function paint(min: V3, max: V3, vox: number, regions: readonly string[], regionOf: (p: V3) => string): Tiles {
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox]
        data[i + dims[0] * (j + dims[1] * k)] = Math.max(0, regions.indexOf(regionOf(p)))
      }
  return { data, min, dims }
}

/** the part nearest a point (for painting an implicit shape part by part) */
function nearest(parts: Part[], p: V3, info: PartInfo) {
  let best = Infinity
  let part = parts[0]!
  for (const q of parts) {
    const d = q.dist(...p)
    if (d < best) {
      best = d
      part = q
    }
  }
  part.info(...p, info)
  return part.name
}

export interface Built {
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
  triangles: number
}

function papered(geometry: THREE.BufferGeometry, tiles: Tiles, colors: Record<string, string>, regions: readonly string[], tileW: number, tileH: number, vox: number) {
  const paper: Paper = { colors: regions.map((r) => hex(colors[r]!)), tileW, tileH, vox }
  return { geometry, material: tileMaterial(tiles, LOOK, paper).material }
}

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

// ── maceta ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const POT_REGIONS = ['terracotta', 'blue', 'white', 'yellow', 'soil', 'rim'] as const
export const POT_TOP = 0.44
function maceta(): Built {
  const profile = [
    [0.001, 0], [0.2, 0], [0.25, 0.04], [0.31, 0.16], [0.34, 0.28], [0.32, 0.38], [0.33, 0.45], [0.37, 0.5], [0.35, 0.53], [0.3, 0.49], [0.28, POT_TOP], [0.001, POT_TOP],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const geometry = new THREE.LatheGeometry(profile, 48)
  geometry.computeVertexNormals()
  const vox = 0.015
  const tiles = paint([-0.4, -0.02, -0.4], [0.4, 0.56, 0.4], vox, POT_REGIONS, ([x, y, z]) => {
    const r = Math.hypot(x, z)
    if (y > POT_TOP - 0.02 && r < 0.29) return 'soil'
    if (y > 0.44) return 'rim'
    if ((y > 0.12 && y < 0.15) || (y > 0.33 && y < 0.36)) return 'yellow'
    if (y >= 0.15 && y <= 0.33) {
      // a band of blue and white diamonds round the belly
      const a = (Math.atan2(z, x) / (Math.PI * 2) + 0.5) * 14
      const fa = Math.abs((a % 1) - 0.5) * 2
      const fy = Math.abs((y - 0.24) / 0.09)
      return fa + fy < 1 ? 'blue' : 'white'
    }
    return 'terracotta'
  })
  const colors = { terracotta: '#c0643a', blue: '#1f4fa3', white: '#f3ecdc', yellow: '#f2b51c', soil: '#5b3a24', rim: '#1f4fa3' }
  const m = papered(geometry, tiles, colors, POT_REGIONS, 0.05, 0.038, vox)
  return { meshes: [m], triangles: tris(geometry) }
}

// ── árbol ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const TREE_REGIONS = ['bark', 'bark2', 'leaf', 'leaf2', 'leaf3'] as const
const CANOPY: [V3, V3][] = [
  [[0, 2.0, 0], [0.8, 0.62, 0.8]],
  [[0.5, 1.78, 0.22], [0.52, 0.44, 0.52]],
  [[-0.46, 1.84, -0.16], [0.52, 0.46, 0.52]],
  [[0.1, 1.86, -0.52], [0.46, 0.42, 0.46]],
  [[0.05, 2.46, -0.05], [0.52, 0.42, 0.52]],
]
export const TREE_ROOST: V3 = [0.3, 2.75, 0.1]
function arbol(): Built {
  const parts: Part[] = [
    tube('trunk', [[0, -0.1, 0], [0.03, 0.8, 0.01], [0.08, 1.6, 0.03]], [0.17, 0.12, 0.1], 0),
    tube('branch', [[0.05, 1.2, 0], [0.45, 1.6, 0.15]], [0.07, 0.05], 0.08),
    ...CANOPY.map(([c, r], i) => ellipsoid(`canopy${i}`, c, r, 0.28)),
  ]
  const f = fieldOf(parts)
  const min: V3 = [-1.2, -0.05, -1.3]
  const max: V3 = [1.25, 3.0, 1.2]
  const fine = surfaceNets(f, min, max, 0.045)
  const geometry = simplifyMesh(fine, { error: 0.02, weights: { normal: 4 } })
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const vox = 0.05
  const tiles = paint(min, max, vox, TREE_REGIONS, (p) => {
    const name = nearest(parts, p, info)
    if (name === 'trunk' || name === 'branch') return Math.floor(p[1] / 0.14) % 3 === 0 ? 'bark2' : 'bark'
    const n = cell(Math.floor(p[0] / 0.2), Math.floor(p[1] / 0.2), Math.floor(p[2] / 0.2))
    return n < 0.45 ? 'leaf' : n < 0.8 ? 'leaf2' : 'leaf3'
  })
  const colors = { bark: '#8a5a33', bark2: '#6f4527', leaf: '#3f9a45', leaf2: '#2f7f3c', leaf3: '#7cc04e' }
  const body = papered(geometry, tiles, colors, TREE_REGIONS, 0.09, 0.07, vox)
  // crepe fringe hanging off the canopy
  const rand = seeded(5)
  const greens = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a'].map((c) => new THREE.Color(c))
  const cards: Card[] = sampleSurface(fine, 8, rand)
    .filter(({ p }) => p[1] > 1.35)
    .map(({ p, n }) => ({
      p,
      up: n,
      dir: [0, -1, 0],
      lift: 0.25 + rand() * 0.35,
      len: 0.3 + rand() * 0.14,
      wid: 0.13,
      color: greens[Math.floor(rand() * greens.length)]!.clone().multiplyScalar(0.9 + rand() * 0.2),
    }))
  const fringe = buildCards(cards)
  return { meshes: [body, { geometry: fringe.geometry, material: crepeMaterial().material }], triangles: tris(geometry) + fringe.count * 2 }
}

// ── nopal ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const NOPAL_REGIONS = ['nopal', 'nopal2', 'spot', 'tuna'] as const
const rotZ = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]
/** where the nopal's four tunas sit on its pads (in the piece's own frame): the park's plot hangs pickable ones there */
export const NOPAL_TUNAS: V3[] = [
  [0.33, 1.14, 0.02],
  [0.18, 1.14, 0.01],
  [-0.33, 1.14, -0.02],
  [0.03, 1.21, 0.03],
]
/** the nopal, with its tunas grown on (the jardín) or bare (the park's plot, whose tunas are pickups) */
function nopal(tunas = true): Built {
  const parts: Part[] = [
    ellipsoid('pad', [0, 0.36, 0], [0.27, 0.37, 0.075], 0),
    ellipsoid('pad', [0.24, 0.87, 0.02], [0.2, 0.27, 0.065], 0.05, rotZ(-0.45)),
    ellipsoid('pad', [-0.23, 0.9, -0.02], [0.19, 0.25, 0.065], 0.05, rotZ(0.5)),
    ellipsoid('pad', [0.02, 1.02, 0.03], [0.13, 0.17, 0.055], 0.04, rotZ(0.1)),
    ...(tunas ? NOPAL_TUNAS.map((c, i) => ellipsoid('tuna', c, i % 2 ? [0.05, 0.07, 0.05] : [0.055, 0.075, 0.055], 0.015)) : []),
  ]
  const f = fieldOf(parts)
  const min: V3 = [-0.55, -0.05, -0.16]
  const max: V3 = [0.55, 1.32, 0.18]
  const geometry = simplifyMesh(surfaceNets(f, min, max, 0.018), { error: 0.004, weights: { normal: 4 } })
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const vox = 0.02
  const tiles = paint(min, max, vox, NOPAL_REGIONS, (p) => {
    if (nearest(parts, p, info) === 'tuna') return 'tuna'
    const i = Math.floor(p[0] / 0.06)
    const j = Math.floor(p[1] / 0.06)
    if (cell(i, j, 3) < 0.16) return 'spot'
    return cell(Math.floor(p[0] / 0.18), Math.floor(p[1] / 0.18), 1) < 0.5 ? 'nopal' : 'nopal2'
  })
  const colors = { nopal: '#4f9a3f', nopal2: '#63ab4b', spot: '#d8e8a8', tuna: '#d6246e' }
  const m = papered(geometry, tiles, colors, NOPAL_REGIONS, 0.045, 0.034, vox)
  return { meshes: [m], triangles: tris(geometry) }
}

// ── comedero ───────────────────────────────────────────────────────────────────────────────────────────────────────

const FEED_REGIONS = ['wood', 'wood2', 'grain', 'leg'] as const
function comedero(): Built {
  const parts: Part[] = [
    ellipsoid('trough', [0, 0.42, 0], [0.46, 0.13, 0.26], 0),
    ellipsoid('grain', [0, 0.53, 0], [0.38, 0.05, 0.19], 0.03),
    tube('leg', [[-0.34, -0.05, -0.12], [-0.32, 0.36, -0.05]], [0.04, 0.035], 0.04),
    tube('leg', [[-0.34, -0.05, 0.12], [-0.32, 0.36, 0.05]], [0.04, 0.035], 0.04),
    tube('leg', [[0.34, -0.05, -0.12], [0.32, 0.36, -0.05]], [0.04, 0.035], 0.04),
    tube('leg', [[0.34, -0.05, 0.12], [0.32, 0.36, 0.05]], [0.04, 0.035], 0.04),
  ]
  const f = fieldOf(parts)
  const min: V3 = [-0.55, -0.05, -0.32]
  const max: V3 = [0.55, 0.62, 0.32]
  const geometry = simplifyMesh(surfaceNets(f, min, max, 0.016), { error: 0.004, weights: { normal: 4 } })
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const vox = 0.02
  const tiles = paint(min, max, vox, FEED_REGIONS, (p) => {
    const name = nearest(parts, p, info)
    if (name === 'grain') return 'grain'
    if (name === 'leg') return 'leg'
    return Math.floor((p[1] + 1) / 0.07) % 2 ? 'wood' : 'wood2'
  })
  const colors = { wood: '#a8733f', wood2: '#8f6034', grain: '#f2c94c', leg: '#5a4030' }
  const m = papered(geometry, tiles, colors, FEED_REGIONS, 0.05, 0.038, vox)
  return { meshes: [m], triangles: tris(geometry) }
}

// ── the catalogue ──────────────────────────────────────────────────────────────────────────────────────────────────

export type PropKey = 'maceta' | 'arbol' | 'nopal' | 'nopalLiso' | 'comedero'
const BUILDERS: Record<PropKey, () => Built> = { maceta, arbol, nopal: () => nopal(), nopalLiso: () => nopal(false), comedero }
const cache = new Map<PropKey, Built>()
/** the piece, built the first time it's asked for */
export function prop(key: PropKey): Built {
  let b = cache.get(key)
  if (!b) {
    b = BUILDERS[key]()
    cache.set(key, b)
  }
  return b
}
