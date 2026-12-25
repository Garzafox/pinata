// PROTOTYPE — the park's ground maps (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §1), built from the
// park's data with the pure fields (fields.ts):
//   lines   RGBA8, 2 m over the map: the nearest path centreline's distance and half-width, the nearest avenue's
//   areas   RGBA8, 2 m over the map: signed distance to plazas and parking, to the shore; dry grass; tree shade (under
//           the trees actually placed, each crown a soft disk, so shade and bare ground are only where a tree stands)
//   crowns  RG8, 2 m over the trees' box (on the map's own texels): each crown's cover (a dome: 1 at its foot, 0 at its
//           rim) and its height (its top, carried two texels past its rim so a read between texels finds it), from
//           which the ground's shader marches toward the sun for the trees' painted shadows (groundMaterial.ts); like the
//           shade, from the placed trees, and redrawn round a tree that's taken away or put back (setTree), only the
//           texels it touches uploaded. GPU only: its bytes are made to upload and let go (a patch at a time after)
//   casters R8, a 96 m square round the sun's shadow patch: where the crowns of the trees casting real shadows are
//           (setCasters), so the painted shadows give way to the real ones inside the patch
//   room    R8, 2 m over the map: how deep the water gets at the middle of each channel (fields.ts' ridgeDepth), so
//           the looks' bands of water end cleanly where a channel narrows
//   height  R16F, 2 m over everything drawn (the city ring too): the ground itself (the roll, the water flat at the
//           water line with its banks, the pads), its texel centres on the terrain's finest vertices (cdlod.ts)
// and a walk grid a bit a metre, with a second one for the water that may be swum (swimMap.ts). The ground's shader draws them (groundMaterial.ts); the CPU reads the same bytes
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
  polygonInside,
  polygonSdf,
  ridgeDepth,
} from './fields'
import { LAND_CLEAR, swimCells } from './swimMap'
import { LEAF, PATCH, ROOT } from './cdlod'
import { type Rect, inside } from './geo'
import { type Pad, heightFn } from './height'
import { girthOf, hash } from './treePlace'

const CELL = 2
/** the step (m) a building's wall is walked in to block the 1 m walk cells it runs through */
const WALL_STEP = 0.25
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

/** a tree's shade radius (m): its kind's, scaled with the tree as treePlace.ts scales it */
const shadeRadius = (trees: readonly number[], t: number) => {
  const kind = KINDS[trees[t * 4 + 2]!]!
  return CROWN[kind] * girthOf(kind, trees[t * 4 + 3]! / HEIGHT[kind])
}
/** the shade (0–1) a tree r in radius, its foot d away, casts: a disk fading over its last CROWN_EDGE */
const shadeAt = (r: number, d: number) => {
  const e = Math.min(1, Math.max(0, (r - d) / CROWN_EDGE))
  return e * e * (3 - 2 * e)
}

/** the shade under the placed trees (four numbers a tree: x, z, kind, height), 0–1 a cell: each crown a disk of its
 * radius (the kind's, scaled with the tree as treePlace.ts scales it) fading over its last CROWN_EDGE, the nearest
 * crowns max-combined */
export function crownShade(g: Grid, trees: readonly number[]) {
  const out = new Float32Array(g.w * g.h)
  for (let t = 0; t < trees.length / 4; t++) {
    const x = trees[t * 4]!
    const z = trees[t * 4 + 1]!
    const r = shadeRadius(trees, t)
    const i0 = Math.max(0, Math.floor((x - r - g.x0) / g.cell))
    const i1 = Math.min(g.w - 1, Math.floor((x + r - g.x0) / g.cell))
    const j0 = Math.max(0, Math.floor((z - r - g.z0) / g.cell))
    const j1 = Math.min(g.h - 1, Math.floor((z + r - g.z0) / g.cell))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const v = shadeAt(r, Math.hypot(g.x0 + (i + 0.5) * g.cell - x, g.z0 + (j + 0.5) * g.cell - z))
        const k = j * g.w + i
        if (v > out[k]!) out[k] = v
      }
  }
  return out
}

/** each kind's crown mass seen from above, for its painted shadow (m, at the garden's size): the radius holding 80% of
 * its canopy's points (arboles variant A, measured: the mass, its fringes aside; the shade's CROWN is 0.8 of it, so the
 * soil stays under the crown while the shadow is the crown's) */
const SHADOW_R: Record<TreeKind, number> = { sabino: 2.8, encino: 3.1, anacahuita: 1.9, paloVerde: 3.2 }
/** the crown map's height unit (m a step of its byte: 0–25.5 m) */
export const CROWN_STEP = 0.1
/** the crown's mass between these shares of its top (the canopies' mass starts 0.25–0.5 of the way up, by kind), as
 * an ellipsoid: at a texel whose cover is c (a dome, sqrt(1 − ρ²)), from MID − HALF·c to MID + HALF·c of its top */
export const CROWN_MID = 0.7
export const CROWN_HALF = 0.3
/** a tree's painted-shadow crown: its foot, radius and top (m), as placed (treePlace.ts: its girth and its ±15% width
 * and ±5% height, by its index) */
export function crownOf(trees: readonly number[], t: number) {
  const kind = KINDS[trees[t * 4 + 2]!]!
  const h = trees[t * 4 + 3]!
  const size = h / HEIGHT[kind]
  const wide = girthOf(kind, size) * (1 + 0.3 * (hash(t + 0.1) - 0.5))
  const tall = 1 + 0.1 * (hash(t + 0.2) - 0.5)
  return { x: trees[t * 4]!, z: trees[t * 4 + 1]!, r: SHADOW_R[kind] * wide, top: h * tall }
}
/** a crown's height reaches this many texels past its rim (so a read between a crown's texel and the next finds its
 * height, not the ground's 0, which would be a short tree along every crown's rim) */
const CROWN_CARRY = 2
/** a crown's radius's reach past the painted-shadow crown for the casters' mask (m): the crown map's bilinear fringe */
const CAST_PAD = 1.5

/** the trees bucketed on BUCKET-metre squares, for the restamps: a tree is in every square its reach overlaps */
const BUCKET = 16
function bucketTrees(g: Grid, trees: readonly number[], reach: (t: number) => number) {
  const w = Math.ceil((g.w * g.cell) / BUCKET) + 1
  const out = new Map<number, number[]>()
  for (let t = 0; t < trees.length / 4; t++) {
    const r = reach(t)
    const x = trees[t * 4]! - g.x0
    const z = trees[t * 4 + 1]! - g.z0
    for (let j = Math.floor((z - r) / BUCKET); j <= Math.floor((z + r) / BUCKET); j++)
      for (let i = Math.floor((x - r) / BUCKET); i <= Math.floor((x + r) / BUCKET); i++) {
        const k = j * w + i
        let b = out.get(k)
        if (!b) out.set(k, (b = []))
        b.push(t)
      }
  }
  return { w, out }
}

/** the texels of a grid within a box (inclusive ranges, clamped; empty when it misses) */
function texelBox(g: Grid, x0: number, z0: number, x1: number, z1: number) {
  return {
    i0: Math.max(0, Math.floor((x0 - g.x0) / g.cell)),
    i1: Math.min(g.w - 1, Math.floor((x1 - g.x0) / g.cell)),
    j0: Math.max(0, Math.floor((z0 - g.z0) / g.cell)),
    j1: Math.min(g.h - 1, Math.floor((z1 - g.z0) / g.cell)),
  }
}

/**
 * the crown map's texels in a box (two bytes a texel: cover 0–255, height CROWN_STEP a unit) from the trees standing
 * among `candidates`: the cover the most of any crown's there, the height the crown's reaching deepest in (or nearest,
 * past the rims, CROWN_CARRY texels at most); `out` is the box's own (its w × h texels, row by row)
 */
export function stampCrowns(g: Grid, trees: readonly number[], standing: (t: number) => boolean, box: ReturnType<typeof texelBox>, candidates: Iterable<number>) {
  const w = box.i1 - box.i0 + 1
  const h = box.j1 - box.j0 + 1
  const out = new Uint8Array(Math.max(0, w * h * 2))
  if (w <= 0 || h <= 0) return { out, w: 0, h: 0 }
  const deep = new Float32Array(w * h).fill(-Infinity)
  const carry = CROWN_CARRY * g.cell
  for (const t of candidates) {
    if (!standing(t)) continue
    const c = crownOf(trees, t)
    const reach = c.r + carry
    const b = texelBox(g, c.x - reach, c.z - reach, c.x + reach, c.z + reach)
    const top = Math.min(255, Math.round(c.top / CROWN_STEP))
    for (let j = Math.max(b.j0, box.j0); j <= Math.min(b.j1, box.j1); j++)
      for (let i = Math.max(b.i0, box.i0); i <= Math.min(b.i1, box.i1); i++) {
        const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - c.x, g.z0 + (j + 0.5) * g.cell - c.z)
        if (d > reach) continue
        const k = (j - box.j0) * w + (i - box.i0)
        const cover = d < c.r ? Math.round(Math.sqrt(1 - (d / c.r) ** 2) * 255) : 0
        if (cover > out[k * 2]!) out[k * 2] = cover
        if (c.r - d > deep[k]!) {
          deep[k] = c.r - d
          out[k * 2 + 1] = top
        }
      }
  }
  return { out, w, h }
}

/** the crown map's grid: the trees' crowns' box, a texel or two to spare all round (the texels past it read as none,
 * clamped), on the map's own texels */
function crownGrid(map: Grid, trees: readonly number[]): Grid {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let t = 0; t < trees.length / 4; t++) {
    const c = crownOf(trees, t)
    x0 = Math.min(x0, c.x - c.r)
    z0 = Math.min(z0, c.z - c.r)
    x1 = Math.max(x1, c.x + c.r)
    z1 = Math.max(z1, c.z + c.r)
  }
  if (x0 > x1) return { x0: map.x0, z0: map.z0, cell: map.cell, w: 1, h: 1 }
  const i0 = Math.max(0, Math.floor((x0 - map.x0) / map.cell) - 2)
  const j0 = Math.max(0, Math.floor((z0 - map.z0) / map.cell) - 2)
  const i1 = Math.min(map.w - 1, Math.floor((x1 - map.x0) / map.cell) + 2)
  const j1 = Math.min(map.h - 1, Math.floor((z1 - map.z0) / map.cell) + 2)
  return { x0: map.x0 + i0 * map.cell, z0: map.z0 + j0 * map.cell, cell: map.cell, w: i1 - i0 + 1, h: j1 - j0 + 1 }
}

/** the casters' mask: CAST_N texels a side, CAST_CELL m each, round the sun's shadow patch */
const CAST_N = 128
const CAST_CELL = 0.75
/** it moves with the patch once the patch has moved this far from its middle (m) */
const CAST_MOVE = 4

/** the trees' painted shadows' data: the crown map, the trees it's drawn from and which of them stand */
export class Crowns {
  readonly present: Uint8Array
  private readonly buckets: ReturnType<typeof bucketTrees>
  constructor(
    /** the map's grid (the shade's), and the crown map's (the trees' box on its texels) */
    readonly map: Grid,
    readonly grid: Grid,
    /** four numbers a tree: x, z, kind, height (ParkData.trees, the landmarks' taken out) */
    readonly trees: readonly number[],
  ) {
    const n = trees.length / 4
    this.present = new Uint8Array(n).fill(1)
    this.buckets = bucketTrees(map, trees, (t) => Math.max(shadeRadius(trees, t), crownOf(trees, t).r + Math.max(CAST_PAD, CROWN_CARRY * map.cell)))
  }
  /** the whole crown map's bytes, from the trees standing (made to upload, then let go) */
  all() {
    const g = this.grid
    return stampCrowns(g, this.trees, (t) => this.present[t] === 1, { i0: 0, j0: 0, i1: g.w - 1, j1: g.h - 1 }, Array.from({ length: this.present.length }, (_, t) => t)).out
  }
  /** the trees whose reach overlaps a box (world), each once */
  near(x0: number, z0: number, x1: number, z1: number) {
    const { w, out } = this.buckets
    const g = this.map
    const found = new Set<number>()
    for (let j = Math.floor((z0 - g.z0) / BUCKET); j <= Math.floor((z1 - g.z0) / BUCKET); j++)
      for (let i = Math.floor((x0 - g.x0) / BUCKET); i <= Math.floor((x1 - g.x0) / BUCKET); i++) for (const t of out.get(j * w + i) ?? []) found.add(t)
    return found
  }
  /** a tree's reach: the larger of its shade and its crown with its height carried past its rim (m) */
  reach(t: number) {
    return Math.max(shadeRadius(this.trees, t), crownOf(this.trees, t).r + CROWN_CARRY * this.grid.cell)
  }
  /** the crown map's two bytes at a texel of its grid (cover, height), from the trees standing */
  texel(i: number, j: number) {
    const g = this.grid
    const x = g.x0 + (i + 0.5) * g.cell
    const z = g.z0 + (j + 0.5) * g.cell
    const { out } = stampCrowns(g, this.trees, (t) => this.present[t] === 1, { i0: i, j0: j, i1: i, j1: j }, this.near(x, z, x, z))
    return [out[0]!, out[1]!] as const
  }
}

export interface Casters {
  /** the mask: CAST_N × CAST_N bytes, 255 under a casting tree's crown */
  data: Uint8Array
  /** its corner (world x, z) and its middle's (the patch's, when it was last moved) */
  x0: number
  z0: number
  cx: number
  cz: number
  /** the trees casting real shadows */
  list: number[]
  dirty: boolean
}
/** coverage from a signed distance: 1 inside, 0 outside, over a metre */
const cover = (d: number) => Math.max(0, Math.min(1, 0.5 - d))

export interface CoverClasses {
  w: number
  h: number
  /** a class a 2 m cell: 0 lawn, 1 dry, 2 canopy, 3 paved (cover.png's red / 60) */
  classes: Uint8Array
}

interface MapTextures {
  lines: THREE.DataTexture
  areas: THREE.DataTexture
  room: THREE.DataTexture
  height: THREE.DataTexture
  crowns: THREE.DataTexture
  casters: THREE.DataTexture
}

export class GroundMap {
  private tex: MapTextures | null = null
  private readonly hAt: (x: number, z: number) => number
  /** the casters' mask (setCasters, moveCasters) */
  readonly casters: Casters = { data: new Uint8Array(CAST_N * CAST_N), x0: 0, z0: 0, cx: Infinity, cz: Infinity, list: [], dirty: true }
  /** the crown map's patches waiting to be uploaded (flushCrowns), and the last one made (for the checks) */
  private pending: { i0: number; j0: number; w: number; h: number; out: Uint8Array }[] = []
  lastPatch: { i0: number; j0: number; w: number; h: number; out: Uint8Array } | null = null
  readonly castGrid = { n: CAST_N, cell: CAST_CELL }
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
    /** the trees' crowns, for their shade and painted shadows (none: a map without trees) */
    readonly crowns: Crowns = new Crowns(grid, { x0: grid.x0, z0: grid.z0, cell: grid.cell, w: 1, h: 1 }, []),
    /** the walk grid's cells that swimming adds, a bit a cell */
    readonly swim: Uint8Array = new Uint8Array(walk.length),
  ) {
    this.hAt = halfGrid(hgrid, heights)
  }

  /**
   * Takes tree `t` (its index in the park's trees, as trees.tsx and impostorTrees.tsx number them) away, or puts it
   * back: the shade under it (the areas map's, which sample(2) and bare() read) and the crown map round it are redrawn
   * from the trees still standing, and only what it touches is uploaded (the shade's rows; the crown map's patch, at
   * the next flushCrowns: sun.tsx's, before the frame is drawn), so its shadow and its patch of soil go (or come back)
   * the next frame drawn. The tree's own mesh is the trees' to hide: a chop would call this, then drop the tree from
   * Trees' buffers (its impostor's fade and its full slot).
   */
  setTree(t: number, present: boolean) {
    const c = this.crowns
    if (t < 0 || t >= c.present.length || !!c.present[t] === present) return
    c.present[t] = present ? 1 : 0
    const { x, z } = crownOf(c.trees, t)
    const r = c.reach(t) + this.grid.cell
    const standing = (u: number) => c.present[u] === 1
    // (the trees reaching a texel centre up to a cell past the box too)
    const q = r + 2 * this.grid.cell
    const around = c.near(x - q, z - q, x + q, z + q)
    // the shade: the areas map's alpha, each texel the strongest shade of the trees standing round it
    const g = this.grid
    const sb = texelBox(g, x - r, z - r, x + r, z + r)
    for (let j = sb.j0; j <= sb.j1; j++)
      for (let i = sb.i0; i <= sb.i1; i++) {
        const px = g.x0 + (i + 0.5) * g.cell
        const pz = g.z0 + (j + 0.5) * g.cell
        let v = 0
        for (const u of around) if (standing(u)) v = Math.max(v, shadeAt(shadeRadius(c.trees, u), Math.hypot(px - c.trees[u * 4]!, pz - c.trees[u * 4 + 1]!)))
        this.areas[(j * g.w + i) * 4 + 3] = Math.round(v * 255)
      }
    // the crown map's patch round it
    const cb = texelBox(c.grid, x - r, z - r, x + r, z + r)
    const patch = { i0: cb.i0, j0: cb.j0, ...stampCrowns(c.grid, c.trees, standing, cb, around) }
    this.lastPatch = patch
    if (patch.w > 0 && patch.h > 0) this.pending.push(patch)
    // (a caster taken away leaves the mask)
    if (!present && this.casters.list.includes(t)) this.setCasters(this.casters.list.filter((u) => u !== t))
    if (!this.tex) return
    // the shade's rows touched, each its own range
    if (sb.i0 <= sb.i1 && sb.j0 <= sb.j1) {
      for (let j = sb.j0; j <= sb.j1; j++) this.tex.areas.addUpdateRange((j * g.w + sb.i0) * 4, (sb.i1 - sb.i0 + 1) * 4)
      this.tex.areas.needsUpdate = true
    }
  }

  /** uploads the crown map's waiting patches (setTree's) into its texture, each as a sub-image; true if there were any */
  flushCrowns(gl: THREE.WebGLRenderer) {
    if (!this.pending.length || !this.tex) return false
    const at = new THREE.Vector2()
    for (const p of this.pending) {
      const src = new THREE.DataTexture(p.out, p.w, p.h, THREE.RGFormat)
      src.unpackAlignment = 1
      gl.copyTextureToTexture(src, this.tex.crowns, null, at.set(p.i0, p.j0))
      src.dispose()
    }
    this.pending.length = 0
    return true
  }

  /** the trees casting real shadows (the full trees in the sun's shadow patch: impostorTrees.tsx), whose painted
   * shadows give way to the real ones there; drawn into the mask at the next flushCasters */
  setCasters(list: ArrayLike<number>) {
    const k = this.casters
    const next = Array.from(list).filter((t) => this.crowns.present[t] === 1)
    if (next.length === k.list.length && next.every((t, i) => t === k.list[i])) return
    k.list = next
    k.dirty = true
  }

  /** the sun's shadow patch's middle (world x, z): the mask follows it once it's moved CAST_MOVE m */
  moveCasters(x: number, z: number) {
    const k = this.casters
    if (Math.hypot(x - k.cx, z - k.cz) < CAST_MOVE) return
    k.cx = x
    k.cz = z
    k.x0 = Math.round(x / CAST_CELL) * CAST_CELL - (CAST_N * CAST_CELL) / 2
    k.z0 = Math.round(z / CAST_CELL) * CAST_CELL - (CAST_N * CAST_CELL) / 2
    k.dirty = true
  }

  /** redraws the mask if the casters or the patch changed: 1 under each caster's crown (its painted-shadow crown and
   * CAST_PAD more, the crown map's bilinear fringe), fading over the last metre; true if it did */
  flushCasters() {
    const k = this.casters
    if (!k.dirty) return false
    k.dirty = false
    k.data.fill(0)
    const g: Grid = { x0: k.x0, z0: k.z0, cell: CAST_CELL, w: CAST_N, h: CAST_N }
    for (const t of k.list) {
      const c = crownOf(this.crowns.trees, t)
      const r = c.r + CAST_PAD
      const b = texelBox(g, c.x - r, c.z - r, c.x + r, c.z + r)
      for (let j = b.j0; j <= b.j1; j++)
        for (let i = b.i0; i <= b.i1; i++) {
          const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - c.x, g.z0 + (j + 0.5) * g.cell - c.z)
          const v = Math.round(Math.min(1, Math.max(0, r - d)) * 255)
          if (v > k.data[j * CAST_N + i]!) k.data[j * CAST_N + i] = v
        }
    }
    if (this.tex) this.tex.casters.needsUpdate = true
    return true
  }

  /** the crown map at the texel holding a point: its cover (0–1) and height (m), from the trees standing (what the
   * texture holds there); none outside it */
  crownAt(x: number, z: number) {
    const g = this.crowns.grid
    const i = Math.floor((x - g.x0) / g.cell)
    const j = Math.floor((z - g.z0) / g.cell)
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return { cover: 0, height: 0 }
    const [c, h] = this.crowns.texel(i, j)
    return { cover: c / 255, height: h * CROWN_STEP }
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

  swimmable(x: number, z: number) {
    const g = this.walkGrid
    const i = Math.floor((x - g.x0) / g.cell)
    const j = Math.floor((z - g.z0) / g.cell)
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return false
    return bitAt(this.swim, g.w, i, j)
  }

  /** the ground's height: linear on the finest terrain's triangles through the texels (fields.ts' halfGrid) */
  heightAt(x: number, z: number) {
    return this.hAt(x, z)
  }

  get textures() {
    if (!this.tex) {
      // no mipmaps: a mip averages distances (a thin path's centreline reads farther than it is, and fades or beads by
      // how it lies on the texels); the shader filters each edge by the pixel's own footprint instead
      const rgba = (data: Uint8Array, format: THREE.PixelFormat = THREE.RGBAFormat, w = this.grid.w, h = this.grid.h) => {
        const t = new THREE.DataTexture(data, w, h, format)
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
      const cg = this.crowns.grid
      this.tex = {
        lines: rgba(this.lines),
        areas: rgba(this.areas),
        room: rgba(this.room, THREE.RedFormat),
        height,
        crowns: rgba(this.crowns.all(), THREE.RGFormat, cg.w, cg.h),
        casters: rgba(this.casters.data, THREE.RedFormat, CAST_N, CAST_N),
      }
      this.letGoOfCrowns()
    }
    return this.tex
  }

  /** the crown map's bytes go once uploaded (patches are uploaded straight into it after: flushCrowns) */
  private letGoOfCrowns() {
    const crowns = this.tex!.crowns
    crowns.onUpdate = () => {
      ;(crowns.image as { data: Uint8Array | null }).data = null
      crowns.onUpdate = null
    }
    this.pending.length = 0
  }

  /** after a lost WebGL context comes back (sun.tsx listens): the crown map is made again from the trees standing and
   * uploaded, then let go again (the other maps keep their bytes, so three uploads them itself) */
  restoreCrowns() {
    if (!this.tex) return
    const crowns = this.tex.crowns
    ;(crowns.image as { data: Uint8Array | null }).data = this.crowns.all()
    crowns.needsUpdate = true
    this.letGoOfCrowns()
  }

  get bytes() {
    const map = this.grid.w * this.grid.h * 4
    const h = this.hgrid.w * this.hgrid.h * 2
    const room = this.room.length
    // the crown map on the GPU only (its bytes let go once uploaded), the casters' mask on both
    const crowns = this.crowns.grid.w * this.crowns.grid.h * 2
    const mask = this.casters.data.length
    return { gpu: map * 2 + room + h + crowns + mask, cpu: map * 2 + room + h + this.walk.length + this.swim.length + mask + this.crowns.present.length }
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
  const crowns = new Crowns(g, crownGrid(g, park.trees), park.trees)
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
  // pass (its crossings only, no distances: a cell is in or out) and the buildings stamped over their own boxes only (a
  // test of every building at every cell is 1.5 G checks)
  const wg = gridOver(rect, 1)
  const ring = polygonInside(wg, [park.walk])
  const built = new Uint8Array(wg.w * wg.h)
  for (const b of park.buildings) {
    if (b.city) continue
    const bb = b.ring.reduce((s, q) => ({ x0: Math.min(s.x0, q[0]), z0: Math.min(s.z0, q[1]), x1: Math.max(s.x1, q[0]), z1: Math.max(s.z1, q[1]) }), { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity })
    const i0 = Math.max(0, Math.floor(bb.x0 - wg.x0))
    const i1 = Math.min(wg.w - 1, Math.floor(bb.x1 - wg.x0))
    const j0 = Math.max(0, Math.floor(bb.z0 - wg.z0))
    const j1 = Math.min(wg.h - 1, Math.floor(bb.z1 - wg.z0))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside([wg.x0 + i + 0.5, wg.z0 + j + 0.5], b.ring)) built[j * wg.w + i] = 1
    // and every cell a wall runs through: a cell whose centre is just outside could hold 0.7 m of the building, and the
    // gardener and the piñatas stood in it (walked along the wall's line in WALL_STEP steps)
    for (let e = 0; e < b.ring.length; e++) {
      const [ax, az] = b.ring[e]!
      const [bx, bz] = b.ring[(e + 1) % b.ring.length]!
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / WALL_STEP))
      for (let s = 0; s <= steps; s++) {
        const i = Math.floor(ax + ((bx - ax) * s) / steps - wg.x0)
        const j = Math.floor(az + ((bz - az) * s) / steps - wg.z0)
        if (i >= 0 && j >= 0 && i < wg.w && j < wg.h) built[j * wg.w + i] = 1
      }
    }
  }
  const walk = packBits(
    (i, j) => {
      const k = j * wg.w + i
      if (!ring[k] || built[k]) return false
      const x = wg.x0 + i + 0.5
      const z = wg.z0 + j + 0.5
      // the whole cell on land (its centre over half its diagonal from the water): the water is painted to the shore
      // line exactly, so a cell reaching past it would let the gardener stand with its feet in the water
      if (decodeSigned(bilinear(g, area, 4, 1, x, z), AREA_RANGE) < LAND_CLEAR) return false
      return decodeUnsigned(bilinear(g, lines, 4, 2, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, lines, 4, 3, x, z), ROAD_HALF) >= 0
    },
    wg.w,
    wg.h,
  )
  const swum = swimCells(wg, g, park.water, (k) => !!ring[k] && !built[k], (i, j) => bitAt(walk, wg.w, i, j))
  const swim = packBits((i, j) => swum[j * wg.w + i] === 1, wg.w, wg.h)
  return new GroundMap(rect, g, lines, area, hgrid, heights, wg, walk, room, crowns, swim)
}
