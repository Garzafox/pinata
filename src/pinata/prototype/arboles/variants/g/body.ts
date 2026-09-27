// PROTOTYPE — variant G's papered bodies: a trunk and limbs (or the backing the quills are glued to) as one implicit
// shape of blended tubes and ellipsoids, meshed with surface nets, simplified, and wrapped in the piñatas' tile-mosaic
// paper with relief, its colours painted by region.
import * as THREE from 'three'
import { type Part, type PartInfo, type V3, fieldOf, surfaceNets } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { type Paper, RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'

const LOOK: TileLook = { shingle: 0.7, value: 0.18, tilt: 0.22, roughness: 1, ...RELIEF }

/** '#rrggbb' → the paper's sRGB bytes */
export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** a cheap hash of a cell, 0…1 */
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export interface BodySpec {
  parts: Part[]
  min: V3
  max: V3
  /** surface-nets cell */
  h: number
  /** simplifier error (model units) */
  error: number
  /** region grid cell */
  vox: number
  tileW: number
  tileH: number
  /** region colours, '#rrggbb', index = region */
  colors: string[]
  /** the region at p, given its nearest part's name and where on it p sits */
  regionOf: (p: V3, part: string, info: PartInfo) => number
}

export interface Body {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  field: (x: number, y: number, z: number) => number
}

export function paperBody(s: BodySpec): Body {
  const field = fieldOf(s.parts)
  const fine = surfaceNets(field, s.min, s.max, s.h)
  const geometry = simplifyMesh(fine, { error: s.error, weights: { normal: 1 } })
  // paint only the cells near the surface (the rest are never looked up)
  const { min, max, vox } = s
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const band = vox * 2.5
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox]
        let best = Infinity
        let part: Part | null = null
        for (const q of s.parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > Math.min(best, band)) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part || Math.abs(best) > band * 2) continue
        part.info(...p, info)
        data[i + dims[0] * (j + dims[1] * k)] = s.regionOf(p, part.name, info)
      }
  const tiles: Tiles = { data, min, dims }
  const paper: Paper = { colors: s.colors.map(hex), tileW: s.tileW, tileH: s.tileH, vox }
  return { geometry, material: tileMaterial(tiles, LOOK, paper).material, field }
}

/**
 * The backing the quills are glued to: the shape alone, simplified hard (it's mostly hidden), in plain dark paper — it
 * reads as the shade between the pieces rather than a surface of its own.
 */
export function backingBody(parts: Part[], min: V3, max: V3, h: number, color: string): Body {
  const field = fieldOf(parts)
  const fine = surfaceNets(field, min, max, h)
  const geometry = simplifyMesh(fine, { error: h * 0.9, weights: { normal: 1 } })
  const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 1, metalness: 0 })
  return { geometry, material, field }
}
