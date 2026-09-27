// PROTOTYPE — variant F's trunks and limbs: made the way the piñatas are, one implicit surface of blended round cones
// (and knobs), meshed with surface nets, simplified, and wrapped in the tile-mosaic paper with relief, painted by region.
import * as THREE from 'three'
import { type Part, type V3, fieldOf, surfaceNets } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'

const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

/** '#rrggbb' → the paper's sRGB bytes */
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export interface Wood {
  parts: Part[]
  min: V3
  max: V3
  /** the mesher's cell */
  h: number
  /** how far simplifying may move the surface */
  error: number
  /** region names → colours; regionOf names one per point near the surface */
  colors: Record<string, string>
  regionOf: (p: V3) => string
  vox: number
  tile: [number, number]
  /** how much keeping the normals counts against moving the surface (the piñatas use 4) */
  normalWeight?: number
}

export function wood(w: Wood) {
  const f = fieldOf(w.parts)
  const fine = surfaceNets(f, w.min, w.max, w.h)
  const regions = Object.keys(w.colors)
  const { min, max, vox } = w
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  const done = new Uint8Array(data.length)
  // only the cells at the surface matter: paint those round each of the fine mesh's vertices
  const pos = fine.attributes.position!.array as Float32Array
  for (let v = 0; v < pos.length; v += 3) {
    const ci = Math.floor((pos[v]! - min[0]) / vox)
    const cj = Math.floor((pos[v + 1]! - min[1]) / vox)
    const ck = Math.floor((pos[v + 2]! - min[2]) / vox)
    for (let k = Math.max(0, ck - 1); k <= Math.min(dims[2] - 1, ck + 1); k++)
      for (let j = Math.max(0, cj - 1); j <= Math.min(dims[1] - 1, cj + 1); j++)
        for (let i = Math.max(0, ci - 1); i <= Math.min(dims[0] - 1, ci + 1); i++) {
          const c = i + dims[0] * (j + dims[1] * k)
          if (done[c]) continue
          done[c] = 1
          data[c] = Math.max(0, regions.indexOf(w.regionOf([min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox])))
        }
  }
  const geometry = simplifyMesh(fine, { error: w.error, weights: { normal: w.normalWeight ?? 1.5 } })
  fine.dispose()
  const tiles: Tiles = { data, min, dims }
  const material = tileMaterial(tiles, LOOK, { colors: regions.map((r) => hex(w.colors[r]!)), tileW: w.tile[0], tileH: w.tile[1], vox }).material
  const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position!.count) / 3
  return { mesh: { geometry, material: material as THREE.Material }, triangles }
}
