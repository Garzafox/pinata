// PROTOTYPE — variant I's trunks and limbs: one implicit surface (blended tubes, plus whatever carving a kind wants),
// meshed with surface nets, simplified, and wrapped in the piñatas' tile-mosaic paper with relief, painted by region.
import type * as THREE from 'three'
import { type Field, type V3, surfaceNets } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'

const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

/** '#rrggbb' → the paper's sRGB bytes */
export const hexBytes = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** a stable 0…1 hash of an integer cell */
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export interface BarkSpec {
  field: Field
  min: V3
  max: V3
  /** surface-nets cell (m) */
  h: number
  /** simplification error (m) */
  error: number
  /** region colours, '#rrggbb', indexed by regionOf's answer */
  colors: string[]
  regionOf: (x: number, y: number, z: number) => number
  tile: [number, number]
  vox: number
}

export function barkMesh(s: BarkSpec): { geometry: THREE.BufferGeometry; material: THREE.Material; triangles: number } {
  const fine = surfaceNets(s.field, s.min, s.max, s.h)
  const geometry = simplifyMesh(fine, { error: s.error, weights: { normal: 3 } })
  fine.dispose()
  const { min, max, vox } = s
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++)
        data[i + dims[0] * (j + dims[1] * k)] = s.regionOf(min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox)
  const tiles: Tiles = { data, min, dims }
  const material = tileMaterial(tiles, LOOK, { colors: s.colors.map(hexBytes), tileW: s.tile[0], tileH: s.tile[1], vox }).material
  const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position!.count) / 3
  return { geometry, material, triangles }
}
