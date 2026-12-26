// PROTOTYPE — the things the gardener gathers, carries and throws, as small papercraft pieces (docs/
// pinata-logic-and-behaviour.md, decisions 32, 33 and 36), each a geometry and a material to draw by the dozen
// instanced, lying on the ground (base at y = 0): the encino's bellota and the palo verde's pod from the park's own
// trees (../arboles/pieces/fruit.ts); a tuna, a sprig of trébol, an ear of maíz and a zanahoria in the same tile-mosaic
// paper; a blank Lotería card; a paper pouch of seeds for each crop, its picture on the front; and the gardener's wooden
// bat. Built once each, on first use, and shown at SCALE of their built size.
import { BAT_LENGTH } from '../mundo/bat'
import * as THREE from 'three'
import { cell, paperPiece } from '../arboles/pieces/kit'
import { fruit } from '../arboles/pieces/fruit'
import type { ItemKey } from '../mundo/items'
import { type Part, type V3, ellipsoid, tube } from '../paper/sdf'

export interface FoodPiece {
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

/** each piece's size in the park, as a factor of its built size: a pickup reads from where the gardener stands, and
 *  the bellota and pod (built at ×3 of life already) stay a little under the trees' falling fruit */
export const SCALE: Record<ItemKey, number> = {
  bate: 1,
  bellota: 1.8,
  semillas: 2,
  tuna: 2.2,
  trebol: 2.4,
  maiz: 1.8,
  zanahoria: 1.8,
  semillaZanahoria: 1.3,
  semillaMaiz: 1.3,
  semillaCempasuchil: 1.3,
  carta: 1,
}

// a small SDF piece in the tile paper, at life size in metres (the ×SCALE comes when it's drawn)
function paper(parts: Part[], box: number, colors: Record<string, string>, regionOf: (p: V3) => string): FoodPiece {
  const m = paperPiece(parts, { min: [-box, -box, -box], max: [box, box, box], h: box / 28, budget: 300, colors, regionOf, vox: box / 40, tile: [box / 8, box / 10], ground: true })
  return { geometry: m.geometry, material: m.material }
}

/** a prickly pear lying on its side: an egg of magenta paper, darker at the areoles, a flat scar at the stalk end */
function tuna(): FoodPiece {
  const body = ellipsoid('skin', [0, 0.03, 0], [0.045, 0.03, 0.03], 0)
  const scar = ellipsoid('scar', [-0.043, 0.03, 0], [0.008, 0.016, 0.016], 0.004)
  return paper([body, scar], 0.06, { skin: '#d6246e', skin2: '#b81d5e', dot: '#f2c94c', scar: '#6b8f3a' }, (p) => {
    if (p[0] < -0.038) return 'scar'
    const c = cell(Math.floor(p[0] / 0.012), Math.floor(p[1] / 0.012), Math.floor(p[2] / 0.012))
    return c < 0.08 ? 'dot' : c < 0.5 ? 'skin' : 'skin2'
  })
}

/** a sprig of trébol: three round leaves on a short stalk, lying flat */
function trebol(): FoodPiece {
  const leaves: Part[] = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.3
    return ellipsoid('leaf', [Math.cos(a) * 0.012, 0.006, Math.sin(a) * 0.012], [0.011, 0.003, 0.011], 0.002)
  })
  const stalk = tube('stalk', [[0, 0.004, 0], [-0.03, 0.003, 0.004]], [0.0022, 0.0018], 0.001)
  return paper([...leaves, stalk], 0.04, { leaf: '#4f9a3a', leaf2: '#6db34a', mark: '#c8e6a0', stalk: '#3f7a2c' }, (p) => {
    if (Math.hypot(p[0], p[2]) > 0.022) return 'stalk'
    const r = Math.hypot(p[0], p[2])
    if (r > 0.009 && r < 0.013) return 'mark'
    return cell(Math.floor(p[0] / 0.004), 0, Math.floor(p[2] / 0.004)) < 0.5 ? 'leaf' : 'leaf2'
  })
}

/** an ear of maíz lying down: rows of yellow kernels, the green husk pulled back at one end */
function maiz(): FoodPiece {
  const ear = ellipsoid('kernel', [0.01, 0.022, 0], [0.06, 0.022, 0.022], 0)
  const husk = ellipsoid('husk', [-0.055, 0.022, 0], [0.03, 0.026, 0.026], 0.006)
  return paper([ear, husk], 0.09, { kernel: '#f2c94c', kernel2: '#e8b13a', husk: '#7aa84a', husk2: '#5f8f35' }, (p) => {
    if (p[0] < -0.035) return cell(Math.floor(p[0] / 0.01), Math.floor(p[1] / 0.006), Math.floor(p[2] / 0.006)) < 0.5 ? 'husk' : 'husk2'
    const a = Math.atan2(p[2], p[1] - 0.022)
    return (Math.floor(p[0] / 0.008) + Math.floor((a / Math.PI) * 8)) % 2 ? 'kernel' : 'kernel2'
  })
}

/** a zanahoria: an orange taper with a tuft of green leaves */
function zanahoria(): FoodPiece {
  const root = tube('root', [[0.05, 0.015, 0], [-0.04, 0.015, 0]], [0.004, 0.016], 0.003)
  const top = tube('top', [[-0.04, 0.015, 0], [-0.075, 0.03, 0.01]], [0.006, 0.002], 0.004)
  return paper([root, top], 0.09, { root: '#e8742a', root2: '#d86420', ring: '#b84f18', top: '#5f9a3a' }, (p) => {
    if (p[0] < -0.042) return 'top'
    const c = Math.floor(p[0] / 0.012)
    return c % 3 === 0 ? 'ring' : c % 2 ? 'root' : 'root2'
  })
}

/** a blank Lotería card lying face up: cream paper in a red frame (drawn once to a canvas) */
function carta(): FoodPiece {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#b8322a'
  g.fillRect(0, 0, 64, 96)
  g.fillStyle = '#f6ecd8'
  g.fillRect(5, 5, 54, 86)
  g.strokeStyle = '#b8322a'
  g.lineWidth = 2
  g.strokeRect(10, 10, 44, 76)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BoxGeometry(0.12, 0.004, 0.18)
  geometry.translate(0, 0.002, 0)
  return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: 0.9 }) }
}

/** a pouch of seeds lying face up: kraft paper, a folded-over top, the crop drawn in a circle on the front (drawn once
 *  to a canvas): `plant` the leaves, `crop` what it grows */
function sobre(plant: string, crop: string): FoodPiece {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 80
  const g = c.getContext('2d')!
  g.fillStyle = '#c9a36b'
  g.fillRect(0, 0, 64, 80)
  g.fillStyle = '#a8844f'
  g.fillRect(0, 0, 64, 14)
  g.fillStyle = '#f3e6c8'
  g.beginPath()
  g.arc(32, 46, 20, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = plant
  g.fillRect(29, 30, 6, 14)
  g.fillStyle = crop
  g.beginPath()
  g.arc(32, 50, 9, 0, Math.PI * 2)
  g.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BoxGeometry(0.1, 0.008, 0.125)
  geometry.translate(0, 0.004, 0)
  return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: 0.95 }) }
}

/** the wooden bat (decision 87): a knob at the butt, a slim handle wrapped in red paper where the fists hold it,
 *  swelling to the barrel, a band of pink paper near its end. Its origin is the right fist's grip, the handle running up
 *  +y, so it sits in the hand as the axe does (../arboles/axe.ts AXE_GRIP); BAT_TIP is how far up the barrel ends. */
export const BAT_TIP = BAT_LENGTH.to
function bate(): FoodPiece {
  const knob = ellipsoid('wrap', [0, -0.13, 0], [0.026, 0.014, 0.026], 0.006)
  const body = tube('wood', [[0, -0.13, 0], [0, 0.2, 0], [0, BAT_TIP - 0.03, 0]], [0.016, 0.019, 0.037], 0.012)
  const end = ellipsoid('wood', [0, BAT_TIP - 0.03, 0], [0.037, 0.03, 0.037], 0.01)
  const m = paperPiece([knob, body, end], {
    min: [-0.06, -0.17, -0.06],
    max: [0.06, BAT_TIP + 0.03, 0.06],
    h: 0.005,
    budget: 420,
    colors: { wood: '#d9a86a', grain: '#b98449', wrap: '#d7263d', wrap2: '#a81830', band: '#ff6fa8' },
    vox: 0.004,
    tile: [0.012, 0.016],
    regionOf: (p) => {
      if (p[1] < 0.08) return Math.floor((p[1] + Math.atan2(p[2], p[0]) * 0.01) / 0.012) % 2 ? 'wrap' : 'wrap2'
      if (p[1] > 0.52 && p[1] < 0.57) return 'band'
      return cell(Math.floor(p[0] / 0.01), Math.floor(p[1] / 0.05), Math.floor(p[2] / 0.01)) < 0.3 ? 'grain' : 'wood'
    },
  })
  return { geometry: m.geometry, material: m.material }
}

const fromTree = (kind: 'encino' | 'paloVerde'): FoodPiece => {
  const m = fruit(kind).meshes[0]!
  return { geometry: m.geometry, material: m.material }
}

const BUILD: Record<ItemKey, () => FoodPiece> = {
  bate,
  bellota: () => fromTree('encino'),
  semillas: () => fromTree('paloVerde'),
  tuna,
  trebol,
  maiz,
  zanahoria,
  semillaZanahoria: () => sobre('#5f9a3a', '#e8742a'),
  semillaMaiz: () => sobre('#6a9f3e', '#f2c94c'),
  semillaCempasuchil: () => sobre('#3f8a3c', '#ff9a14'),
  carta,
}

const built = new Map<ItemKey, FoodPiece>()

/** the piece for an item, built on first use */
export function foodPiece(k: ItemKey): FoodPiece {
  let p = built.get(k)
  if (!p) built.set(k, (p = BUILD[k]()))
  return p
}
