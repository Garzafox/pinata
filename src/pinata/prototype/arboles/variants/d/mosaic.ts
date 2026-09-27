// PROTOTYPE — variant D's solid parts (bark, and the canopy's core under the leaves): an implicit shape of blended tubes
// and ellipsoids, meshed, simplified and wrapped in the piñatas' tile-mosaic paper with relief.
import type * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Part, type V3, fieldOf, surfaceNets } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'

export const BARK: TileLook = { shingle: 0.68, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }
/** the core under the leaves: softer tiles, so it reads as deep foliage in the gaps rather than a wall */
export const DEEP: TileLook = { shingle: 0.92, value: 0.12, tilt: 0.35, roughness: 1, relief: 0.2, lift: 0.3, bevel: 0.12, lipShadow: 0.06 }

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** a stable hash of an integer cell, 0…1 */
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export interface Mosaic {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  triangles: number
}

/** the paper for a mesh: `regionOf` picks one of `colors` per point of a vox grid over [min, max] */
export function papered(
  geometry: THREE.BufferGeometry,
  min: V3,
  max: V3,
  paper: { colors: string[]; tileW: number; tileH: number; vox: number },
  regionOf: (x: number, y: number, z: number) => number,
  look: TileLook = BARK,
): Mosaic {
  const { vox } = paper
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++)
        data[i + dims[0] * (j + dims[1] * k)] = regionOf(min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox)
  const tiles: Tiles = { data, min, dims }
  const material = tileMaterial(tiles, look, { colors: paper.colors.map(hex), tileW: paper.tileW, tileH: paper.tileH, vox }).material
  geometry.computeBoundingSphere()
  return { geometry, material, triangles: geometry.index ? geometry.index.count / 3 : geometry.attributes.position!.count / 3 }
}

/**
 * Meshes `parts` over [min, max] (cell h), simplifies within `error` (m), and papers it: `regionOf` picks one of
 * `colors` per point of a vox grid.
 */
export function mosaic(
  parts: Part[],
  min: V3,
  max: V3,
  h: number,
  error: number,
  paper: { colors: string[]; tileW: number; tileH: number; vox: number },
  regionOf: (x: number, y: number, z: number) => number,
  look: TileLook = BARK,
  /** how much the normals hold the simplifier back */
  normalWeight = 1,
): Mosaic {
  const fine = surfaceNets(fieldOf(parts), min, max, h)
  const geometry = simplifyMesh(fine, { error, weights: { normal: normalWeight } })
  fine.dispose()
  return papered(geometry, min, max, paper, regionOf, look)
}

/**
 * `mosaic` for a sprawling, open shape: each group of parts meshed in its own tight box (a wide open crown's box is
 * mostly air, and every point of it would weigh up every part), the groups merged, and papered as one. The groups
 * don't blend where they meet, so split where a limb just goes into something thicker.
 */
export function mosaicGroups(
  groups: Part[][],
  h: number,
  error: number,
  paper: { colors: string[]; tileW: number; tileH: number; vox: number },
  regionOf: (x: number, y: number, z: number) => number,
  look: TileLook = BARK,
): Mosaic {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  const geos = groups.map((parts) => {
    const lo: V3 = [Infinity, Infinity, Infinity]
    const hi: V3 = [-Infinity, -Infinity, -Infinity]
    for (const p of parts)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, p.bc[k]! - p.br - 2 * h)
        hi[k] = Math.max(hi[k]!, p.bc[k]! + p.br + 2 * h)
      }
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, lo[k]!)
      max[k] = Math.max(max[k]!, hi[k]!)
    }
    const fine = surfaceNets(fieldOf(parts), lo, hi, h)
    const g = simplifyMesh(fine, { error, weights: { normal: 1 } })
    fine.dispose()
    return g
  })
  const geometry = mergeGeometries(geos)!
  for (const g of geos) g.dispose()
  return papered(geometry, min, max, paper, regionOf, look)
}
