// PROTOTYPE — the park's ground maps (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §1), built from the
// park's data with the pure fields (fields.ts):
//   lines   RGBA8, 2 m over the map: the nearest path centreline's distance and half-width, the nearest avenue's
//   areas   RGBA8, 2 m over the map: signed distance to plazas and parking, to the shore; dry grass; tree shade (under
//           the trees actually placed, each crown a soft disk, so shade and bare ground are only where a tree stands)
//   room    R8, 2 m over the map: how deep the water gets at the middle of each channel (fields.ts' ridgeDepth), so
//           the looks' bands of water end cleanly where a channel narrows
//   height  R16F, 2 m over everything drawn (the city ring too): the ground itself (the roll, the water flat at the
//           water line with its banks, the pads), its texel centres on the terrain's finest vertices (cdlod.ts)
// and a walk grid a bit a metre. The ground's shader draws them (groundMaterial.ts); the CPU reads the same bytes
// (`sample`, `shore`, `heightAt`, `walkable`), so what stands on the ground stands where the GPU draws it: `heightAt` is the
// finest terrain's own triangles, exactly.
import * as THREE from 'three'
import { HEIGHT, KINDS, type TreeKind } from '../arboles/types'
import type { ParkData } from './data/types'
import {
  AREA_RANGE,
  type Grid,
  LINE_RANGE,
  bilinear,
  bitAt,
  decodeSigned,
  decodeUnsigned,
  encodeSigned,
  encodeUnsigned,
  gridOnLattice,
  gridOver,
  halfGrid,
  heightGridBoxed,
  lineField,
  packBits,
  polygonSdf,
  ridgeDepth,
} from './fields'
import { LEAF, PATCH, ROOT } from './cdlod'
import { type Rect, inside } from './geo'
import { type Pad, heightFn } from './height'
import { girthOf } from './treePlace'

const CELL = 2
/** max half-widths the bytes hold: paths, avenues (m) */
export const PATH_HALF = 8
export const ROAD_HALF = 16
/** the beach: a band this wide (m) along every shore, outside the water's edge (the ground's shader draws it by the
 * shore distance; no grass grows on it) */
export const BEACH = 1.2

/** each kind's shade radius at the garden's height (m): 0.6 of its impostor's widest half (impostors.ts' fit, read
 * from the live park: sabino 3.71, encino 4.18, anacahuita 2.63, palo verde 3.99; that half is the widest of every
 * view, fringes and all), so from above the soil stays under the crown instead of ringing it */
const CROWN: Record<TreeKind, number> = { sabino: 2.2, encino: 2.5, anacahuita: 1.6, paloVerde: 2.4 }
/** the shade's soft edge, inside the crown's radius (m) */
const CROWN_EDGE = 1.5

/** the shade under the placed trees (four numbers a tree: x, z, kind, height), 0–1 a cell: each crown a disk of its
 * radius (the kind's, scaled with the tree as treePlace.ts scales it) fading over its last CROWN_EDGE, the nearest
 * crowns max-combined */
export function crownShade(g: Grid, trees: readonly number[]) {
  const out = new Float32Array(g.w * g.h)
  for (let t = 0; t < trees.length; t += 4) {
    const x = trees[t]!
    const z = trees[t + 1]!
    const kind = KINDS[trees[t + 2]!]!
    const r = CROWN[kind] * girthOf(kind, trees[t + 3]! / HEIGHT[kind])
    const i0 = Math.max(0, Math.floor((x - r - g.x0) / g.cell))
    const i1 = Math.min(g.w - 1, Math.floor((x + r - g.x0) / g.cell))
    const j0 = Math.max(0, Math.floor((z - r - g.z0) / g.cell))
    const j1 = Math.min(g.h - 1, Math.floor((z + r - g.z0) / g.cell))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - x, g.z0 + (j + 0.5) * g.cell - z)
        const e = Math.min(1, Math.max(0, (r - d) / CROWN_EDGE))
        const v = e * e * (3 - 2 * e)
        const k = j * g.w + i
        if (v > out[k]!) out[k] = v
      }
  }
  return out
}
/** coverage from a signed distance: 1 inside, 0 outside, over a metre */
const cover = (d: number) => Math.max(0, Math.min(1, 0.5 - d))

export interface CoverClasses {
  w: number
  h: number
  /** a class a 2 m cell: 0 lawn, 1 dry, 2 canopy, 3 paved (cover.png's red / 60) */
  classes: Uint8Array
}

export class GroundMap {
  private tex: { lines: THREE.DataTexture; areas: THREE.DataTexture; room: THREE.DataTexture; height: THREE.DataTexture } | null = null
  private readonly hAt: (x: number, z: number) => number
  constructor(
    readonly rect: Rect,
    readonly grid: Grid,
    readonly lines: Uint8Array,
    readonly areas: Uint8Array,
    readonly hgrid: Grid,
    readonly heights: Uint16Array,
    readonly walkGrid: Grid,
    readonly walk: Uint8Array,
    /** the water's depth at its channel's middle, a byte a texel of the map's grid (0–AREA_RANGE) */
    readonly room: Uint8Array = new Uint8Array(grid.w * grid.h),
  ) {
    this.hAt = halfGrid(hgrid, heights)
  }

  contains(x: number, z: number) {
    return x >= this.rect.x0 && z >= this.rect.z0 && x < this.rect.x1 && z < this.rect.z1
  }

  /** 0 paving (paths, avenues, plazas), 1 dry grass, 2 tree shade, 3 water: 0–1, bilinear; 0 outside the map */
  sample(ch: 0 | 1 | 2 | 3, x: number, z: number) {
    if (!this.contains(x, z)) return 0
    const g = this.grid
    if (ch === 1 || ch === 2) return bilinear(g, this.areas, 4, ch + 1, x, z) / 255
    if (ch === 3) return cover(decodeSigned(bilinear(g, this.areas, 4, 1, x, z), AREA_RANGE))
    const path = decodeUnsigned(bilinear(g, this.lines, 4, 0, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, this.lines, 4, 1, x, z), PATH_HALF)
    const road = decodeUnsigned(bilinear(g, this.lines, 4, 2, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, this.lines, 4, 3, x, z), ROAD_HALF)
    const area = decodeSigned(bilinear(g, this.areas, 4, 0, x, z), AREA_RANGE)
    return cover(Math.min(path, road, area))
  }

  /** the signed distance to the nearest shore (m, < 0 in the water; ± AREA_RANGE at most), bilinear; far outside the
   * map */
  shore(x: number, z: number) {
    if (!this.contains(x, z)) return AREA_RANGE
    return decodeSigned(bilinear(this.grid, this.areas, 4, 1, x, z), AREA_RANGE)
  }

  walkable(x: number, z: number) {
    const g = this.walkGrid
    const i = Math.floor((x - g.x0) / g.cell)
    const j = Math.floor((z - g.z0) / g.cell)
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return false
    return bitAt(this.walk, g.w, i, j)
  }

  /** the ground's height: linear on the finest terrain's triangles through the texels (fields.ts' halfGrid) */
  heightAt(x: number, z: number) {
    return this.hAt(x, z)
  }

  get textures() {
    if (!this.tex) {
      // no mipmaps: a mip averages distances (a thin path's centreline reads farther than it is, and fades or beads by
      // how it lies on the texels); the shader filters each edge by the pixel's own footprint instead
      const rgba = (data: Uint8Array, format: THREE.PixelFormat = THREE.RGBAFormat) => {
        const t = new THREE.DataTexture(data, this.grid.w, this.grid.h, format)
        t.magFilter = t.minFilter = THREE.LinearFilter
        t.generateMipmaps = false
        // rows are packed tight (a one-byte room map's rows are only 4-aligned when the map's width happens to be)
        t.unpackAlignment = 1
        t.needsUpdate = true
        return t
      }
      const height = new THREE.DataTexture(this.heights, this.hgrid.w, this.hgrid.h, THREE.RedFormat, THREE.HalfFloatType)
      height.magFilter = height.minFilter = THREE.LinearFilter
      height.generateMipmaps = false
      height.unpackAlignment = 1
      height.needsUpdate = true
      this.tex = { lines: rgba(this.lines), areas: rgba(this.areas), room: rgba(this.room, THREE.RedFormat), height }
    }
    return this.tex
  }

  get bytes() {
    const map = this.grid.w * this.grid.h * 4
    const h = this.hgrid.w * this.hgrid.h * 2
    const room = this.room.length
    return { gpu: map * 2 + room + h, cpu: map * 2 + room + h + this.walk.length }
  }

  dispose() {
    if (!this.tex) return
    for (const t of Object.values(this.tex)) t.dispose()
    this.tex = null
  }
}

/** cover.png's classes (browser: through a canvas) */
export function coverClasses(img: HTMLImageElement): CoverClasses {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const d = g.getImageData(0, 0, img.width, img.height).data
  const classes = new Uint8Array(img.width * img.height)
  for (let k = 0; k < classes.length; k++) classes[k] = Math.round(d[k * 4]! / 60)
  c.width = c.height = 0
  return { w: img.width, h: img.height, classes }
}

export function buildGroundMap(park: ParkData, cov: CoverClasses, pads: readonly Pad[]): GroundMap {
  const rect: Rect = { x0: park.map.x0, z0: park.map.z0, x1: park.map.x1, z1: park.map.z1 }
  const g = gridOver(rect, CELL)
  const paths = lineField(g, park.paths.filter((p) => p.line.length > 1).map((p) => ({ line: p.line, half: p.width / 2 })), LINE_RANGE)
  const roads = lineField(g, park.roads.filter((r) => r.line.length > 1).map((r) => ({ line: r.line, half: r.width / 2 })), LINE_RANGE)
  const areas = polygonSdf(g, park.areas.map((a) => a.ring), AREA_RANGE)
  const waterRings = park.water.flatMap((w) => [w.ring, ...w.holes])
  const water = polygonSdf(g, waterRings, AREA_RANGE)
  const deep = ridgeDepth(g, waterRings, water, AREA_RANGE)
  const room = Uint8Array.from(deep, (d) => encodeUnsigned(d, AREA_RANGE))
  const shadeOf = crownShade(g, park.trees)
  // the cover's 2 m classes, smoothed a cell (a 3 × 3 box), as the dry fraction
  const cls = (i: number, j: number, c: number) => {
    const ci = Math.min(cov.w - 1, Math.max(0, Math.floor((g.x0 + (i + 0.5) * CELL - park.map.x0) / park.map.cover)))
    const cj = Math.min(cov.h - 1, Math.max(0, Math.floor((g.z0 + (j + 0.5) * CELL - park.map.z0) / park.map.cover)))
    return cov.classes[cj * cov.w + ci] === c ? 1 : 0
  }
  const lines = new Uint8Array(g.w * g.h * 4)
  const area = new Uint8Array(g.w * g.h * 4)
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      const k = j * g.w + i
      lines[k * 4] = encodeUnsigned(paths.dist[k]!, LINE_RANGE)
      lines[k * 4 + 1] = encodeUnsigned(paths.half[k]!, PATH_HALF)
      lines[k * 4 + 2] = encodeUnsigned(roads.dist[k]!, LINE_RANGE)
      lines[k * 4 + 3] = encodeUnsigned(roads.half[k]!, ROAD_HALF)
      area[k * 4] = encodeSigned(areas[k]!, AREA_RANGE)
      area[k * 4 + 1] = encodeSigned(water[k]!, AREA_RANGE)
      let dry = 0
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) dry += cls(i + di, j + dj, 1)
      area[k * 4 + 2] = Math.round((dry / 9) * 255)
      area[k * 4 + 3] = Math.round(shadeOf[k]! * 255)
    }
  // the height over everything drawn, from the exact function on these very bytes' shore distance
  const shoreAt = (x: number, z: number) =>
    x < rect.x0 || z < rect.z0 || x >= rect.x1 || z >= rect.z1 ? AREA_RANGE : decodeSigned(bilinear(g, area, 4, 1, x, z), AREA_RANGE)
  // its texel centres on the finest terrain's vertices (ROOT + k·2 m), so each vertex reads a texel as it is and
  // heightAt (the same triangles through those values) is the drawn ground; each texel the mean over its cell, so a
  // bank eases down to the water over a texel or two
  const hgrid = gridOnLattice(park.bounds, LEAF / PATCH, ROOT.x0, ROOT.z0)
  const heights = heightGridBoxed(hgrid, heightFn(shoreAt, pads))
  // walkable: the walk ring, less buildings (not the city's), water and avenues, a bit a metre. The ring by a scanline
  // pass and the buildings stamped over their own boxes only (a test of every building at every cell is 1.5 G checks)
  const wg = gridOver(rect, 1)
  const ring = polygonSdf(wg, [park.walk], 2)
  const built = new Uint8Array(wg.w * wg.h)
  for (const b of park.buildings) {
    if (b.city) continue
    const bb = b.ring.reduce((s, q) => ({ x0: Math.min(s.x0, q[0]), z0: Math.min(s.z0, q[1]), x1: Math.max(s.x1, q[0]), z1: Math.max(s.z1, q[1]) }), { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity })
    const i0 = Math.max(0, Math.floor(bb.x0 - wg.x0))
    const i1 = Math.min(wg.w - 1, Math.floor(bb.x1 - wg.x0))
    const j0 = Math.max(0, Math.floor(bb.z0 - wg.z0))
    const j1 = Math.min(wg.h - 1, Math.floor(bb.z1 - wg.z0))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside([wg.x0 + i + 0.5, wg.z0 + j + 0.5], b.ring)) built[j * wg.w + i] = 1
  }
  const walk = packBits(
    (i, j) => {
      const k = j * wg.w + i
      if (ring[k]! >= 0 || built[k]) return false
      const x = wg.x0 + i + 0.5
      const z = wg.z0 + j + 0.5
      // the whole cell on land (its centre over half its diagonal from the water): the water is painted to the shore
      // line exactly, so a cell reaching past it would let the gardener stand with its feet in the water
      if (decodeSigned(bilinear(g, area, 4, 1, x, z), AREA_RANGE) < 0.75) return false
      return decodeUnsigned(bilinear(g, lines, 4, 2, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, lines, 4, 3, x, z), ROAD_HALF) >= 0
    },
    wg.w,
    wg.h,
  )
  return new GroundMap(rect, g, lines, area, hgrid, heights, wg, walk, room)
}
