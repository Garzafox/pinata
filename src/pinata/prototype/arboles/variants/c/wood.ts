// PROTOTYPE — variant C's wood: trunk, limbs and twigs as one implicit surface (blended tubes, as the piñatas are),
// meshed with surface nets, simplified, and wrapped in the tile-mosaic paper with relief, painted per region.
import * as THREE from 'three'
import { type Field, type Part, type V3, smin, surfaceNets, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'

const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

export interface Limb {
  pts: V3[]
  radii: number[]
  /** blend with everything before it */
  k: number
}

/** a point `f` of the way along a limb (by length), with its radius there */
export function along(l: Limb, f: number): { p: V3; r: number } {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1]!
    const b = l.pts[i]!
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    seg.push(d)
    total += d
  }
  let want = Math.min(1, Math.max(0, f)) * total
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i]! || i === seg.length - 1) {
      const u = Math.min(1, want / (seg[i]! || 1))
      const a = l.pts[i]!
      const b = l.pts[i + 1]!
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], r: l.radii[i]! + (l.radii[i + 1]! - l.radii[i]!) * u }
    }
    want -= seg[i]!
  }
  return { p: l.pts[l.pts.length - 1]!, r: l.radii[l.radii.length - 1]! }
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

export interface WoodSettings {
  /** surface-nets cell (m) */
  h: number
  /** simplifier error (m) */
  error: number
  /** region grid cell (m) */
  vox: number
  tile: [number, number]
  colors: string[]
  /** region index at a point (only points near the surface matter) */
  region: (x: number, y: number, z: number) => number
}

/**
 * The limbs' field, fast: a coarse grid of cells, each listing (in order) only the limbs that come within `margin` of
 * it, so a point weighs a handful of limbs, not all of them. Past `margin` from every limb the field just says
 * "outside" (`margin`): surface nets only needs the sign there.
 */
function bucketed(limbs: Limb[], parts: Part[], min: V3, max: V3, size = 0.4, margin = 0.45): Field {
  const n = [0, 1, 2].map((a) => Math.max(1, Math.ceil((max[a]! - min[a]!) / size))) as V3
  const lists: (number[] | undefined)[] = new Array(n[0] * n[1] * n[2])
  const at = (v: number, a: number) => Math.min(n[a]! - 1, Math.max(0, Math.floor((v - min[a]!) / size)))
  limbs.forEach((l, pi) => {
    const pad = margin + l.k
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1]!
      const b = l.pts[i]!
      const r = Math.max(l.radii[i - 1]!, l.radii[i]!) + pad
      const lo = [0, 1, 2].map((q) => at(Math.min(a[q]!, b[q]!) - r, q))
      const hi = [0, 1, 2].map((q) => at(Math.max(a[q]!, b[q]!) + r, q))
      for (let z = lo[2]!; z <= hi[2]!; z++)
        for (let y = lo[1]!; y <= hi[1]!; y++)
          for (let x = lo[0]!; x <= hi[0]!; x++) {
            const c = x + n[0] * (y + n[1] * z)
            const list = (lists[c] ??= [])
            if (list[list.length - 1] !== pi) list.push(pi)
          }
    }
  })
  return (x, y, z) => {
    const list = lists[at(x, 0) + n[0] * (at(y, 1) + n[1] * at(z, 2))]
    if (!list) return margin
    let d = 1e9
    for (const i of list) {
      const p = parts[i]!
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > d + p.k) continue
      d = smin(d, p.dist(x, y, z), p.k)
    }
    return Math.min(d, margin)
  }
}

/** The limbs as one papered mesh. */
export function woodMesh(limbs: Limb[], s: WoodSettings) {
  const parts: Part[] = limbs.map((l, i) => tube(`limb${i}`, l.pts, l.radii, l.k))
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const l of limbs)
    l.pts.forEach((p, i) => {
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a]!, p[a]! - l.radii[i]! - 0.12)
        max[a] = Math.max(max[a]!, p[a]! + l.radii[i]! + 0.12)
      }
    })
  min[1] = Math.max(min[1], -0.06)
  const f = bucketed(limbs, parts, min, max)
  const fine = surfaceNets(f, min, max, s.h)
  const geometry = simplifyMesh(fine, { error: s.error, weights: { normal: 1 } })
  const { vox } = s
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++)
        data[i + dims[0] * (j + dims[1] * k)] = s.region(min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox)
  const tiles: Tiles = { data, min, dims }
  const material = tileMaterial(tiles, LOOK, { colors: s.colors.map(hex), tileW: s.tile[0], tileH: s.tile[1], vox }).material
  const triangles = geometry.index!.count / 3
  return { geometry: geometry as THREE.BufferGeometry, material: material as THREE.Material, triangles }
}

/** a cheap hash in [0, 1) of an integer cell */
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
