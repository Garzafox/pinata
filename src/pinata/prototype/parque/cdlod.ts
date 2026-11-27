// PROTOTYPE — the park's ground as one small patch drawn many times (CDLOD, Strugar 2010): a quadtree over everything
// drawn picks nodes, finest round the camera, each a PATCH × PATCH grid scaled to its size; the vertex shader lifts each
// vertex to the height map and slides it toward coarser grids as it nears the end of each level's range (`morph`, which
// the shader in groundMaterial.ts follows line for line). The slide cascades: a vertex past its own level's range goes on
// toward the next level's grid, and the next, so any two nodes meet exactly whatever their levels, and a node splitting
// into four (or four merging) changes nothing on screen. The origin chunk is the collar's and the plot's: the 12 leaves
// round it (the rim) are always leaves, their edge on it never slides (the collar's own vertices, every 2 m), and only
// they hang a skirt, for the odd seam when the camera is far. Pure: tested in Node.
import * as THREE from 'three'
import type { Rect } from './geo'

export const PATCH = 16 // quads a side
export const LEAF = 32 // m, the finest node
/** the origin chunk's half-size: the collar's square, left to the CPU meshes */
export const HOLE = 32
/** the quadtree's root: 4096 m, placed so the origin chunk and its rim are one level-2 node (−64 to 64 m), whose
 * forcing costs three nodes a level rather than twelve */
export const ROOT = { x0: -1984, z0: -704, size: 4096 }
/** RANGE[l]: a level-l node's vertices have slid all the way to the next level's grid by this distance (m), and a
 * level-(l + 1) node splits inside it */
export const RANGE: readonly number[] = [80, 160, 320, 640, 1280, 2560, 5120]
/** the ranges' scale for a view of this aspect (width / height): wider than 16:9 (an ultrawide), they shrink with it,
 * so the wider view holds no more triangles; narrower, they stay. `select`, `morph` and the shader's uRange all take
 * it, so the choice and the slide agree */
export const rangeScale = (aspect: number) => Math.min(1, 16 / 9 / aspect)
/** where in each range the slide starts (a fraction of it) */
export const MORPH = 0.7
/** how much the camera's height counts in its distance to the ground (`select` and `morph`, and so the shader): from
 * high up the ground below keeps a fine grid, as the old chunks by plan distance did (the lakes' shores need it: a
 * coarse grid's triangles cut across them, and the water shows the land's) */
export const EYE_HEIGHT = 0.25
/** how far the rim's skirt hangs (m): the basins' depth and the roll's, over */
export const SKIRT = 2
const LEVELS = Math.log2(ROOT.size / LEAF) // 7
/** the patch's index: the grid's triangles first, then the skirt's */
export const GRID_INDEX = PATCH * PATCH * 6
export const SKIRT_INDEX = PATCH * 4 * 6

export interface Node {
  x0: number
  z0: number
  size: number
  level: number
}

const overlaps = (n: Node, r: Rect) => n.x0 < r.x1 && n.x0 + n.size > r.x0 && n.z0 < r.z1 && n.z0 + n.size > r.z0
const inHole = (n: Node) => n.x0 >= -HOLE && n.x0 + n.size <= HOLE && n.z0 >= -HOLE && n.z0 + n.size <= HOLE
/** touches the origin chunk, even at an edge or a corner */
const touchesHole = (n: Node) => n.x0 <= HOLE && n.x0 + n.size >= -HOLE && n.z0 <= HOLE && n.z0 + n.size >= -HOLE
/** a rim leaf: one of the 12 round the origin chunk (they hang the skirt) */
export const rimmed = (n: Node) => n.level === 0 && touchesHole(n) && !inHole(n)
function dist(n: Node, c: { x: number; y: number; z: number }) {
  const dx = Math.max(n.x0 - c.x, 0, c.x - n.x0 - n.size)
  const dz = Math.max(n.z0 - c.z, 0, c.z - n.z0 - n.size)
  return Math.hypot(dx, c.y * EYE_HEIGHT, dz)
}

/** the nodes to draw this frame (the origin chunk's leaves skipped), `visible` culls by the frustum; `scale` the
 * ranges' (rangeScale) */
export function select(cam: { x: number; y: number; z: number }, bounds: Rect, visible: (n: Node) => boolean, out: Node[], scale = 1): Node[] {
  out.length = 0
  const visit = (n: Node) => {
    if (!overlaps(n, bounds) || inHole(n) || !visible(n)) return
    const split = n.level > 0 && (dist(n, cam) < RANGE[n.level - 1]! * scale || touchesHole(n))
    if (!split) {
      out.push(n)
      return
    }
    const h = n.size / 2
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) visit({ x0: n.x0 + i * h, z0: n.z0 + j * h, size: h, level: n.level - 1 })
  }
  visit({ ...ROOT, level: LEVELS })
  return out
}

/**
 * where the shader puts a node's grid vertex: (px, pz) its place on a level-`level` node's grid, returned slid toward
 * the coarser grids by the camera's distance. At each level from the node's own, the distance (to the ground plane,
 * the camera's height counting EYE_HEIGHT, as `select` measures it) sets how far the level's odd vertices have slid
 * onto their even neighbours; once all the way, the vertex is on the next level's grid and goes on from there.
 * Measured from where the vertex has got to, so every node sharing a place slides it the same. Three levels up at most
 * (a node's grid never leaves its own square), and the origin chunk's edge never slides. `out.c` is the grid's spacing
 * there, as slid (m). `scale` the ranges' (rangeScale), as `select` took them.
 */
export function morph(px: number, pz: number, level: number, cam: { x: number; y: number; z: number }, out: { x: number; z: number; c: number }, scale = 1) {
  out.x = px
  out.z = pz
  let c = (LEAF / PATCH) * 2 ** level
  out.c = c
  if (Math.abs(Math.max(Math.abs(px), Math.abs(pz)) - HOLE) < 0.01) return out
  const top = Math.min(level + 3, RANGE.length - 1)
  for (let l = level; l <= top; l++) {
    const r = RANGE[l]! * scale
    const d = Math.hypot(out.x - cam.x, cam.y * EYE_HEIGHT, out.z - cam.z)
    const m = Math.min(1, Math.max(0, (d - MORPH * r) / ((1 - MORPH) * r)))
    out.c = c * (1 + m)
    if (m <= 0) break
    out.x -= (((Math.round((out.x - ROOT.x0) / c) % 2) + 2) % 2) * m * c
    out.z -= (((Math.round((out.z - ROOT.z0) / c) % 2) + 2) % 2) * m * c
    if (m < 1) break
    c *= 2
  }
  return out
}

/** the patch: (PATCH + 1)² grid vertices at integer (i, j) in x and z, y = 0; then the border again with y = 1 (the
 * skirt, lowered in the shader); dug and wall zero (the jardín's ground paper reads them). The index is the grid's
 * triangles (GRID_INDEX), then the skirt's (SKIRT_INDEX), each facing out of the patch */
export function patchGeometry(): THREE.BufferGeometry {
  const V = PATCH + 1
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) pos.push(i, 0, j)
  for (let j = 0; j < PATCH; j++)
    for (let i = 0; i < PATCH; i++) {
      const v = j * V + i
      idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  // the border, anticlockwise seen from above (+x along the near edge, then +z, back along the far edge, then −z)
  const border: number[] = []
  for (let i = 0; i < PATCH; i++) border.push(i)
  for (let j = 0; j < PATCH; j++) border.push(j * V + PATCH)
  for (let i = PATCH; i > 0; i--) border.push(PATCH * V + i)
  for (let j = PATCH; j > 0; j--) border.push(j * V)
  const base = pos.length / 3
  for (const v of border) pos.push(pos[v * 3]!, 1, pos[v * 3 + 2]!)
  const m = border.length
  for (let k = 0; k < m; k++) {
    const a = border[k]!
    const b = border[(k + 1) % m]!
    idx.push(a, b, base + k, b, base + ((k + 1) % m), base + k)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  const n = pos.length / 3
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setIndex(idx)
  return g
}

/** the lowest and highest of a half-float height grid (m), without decoding it all: halfs order like their unsigned
 * bits when positive, backwards when negative */
export function heightRange(halfs: Uint16Array) {
  let posLo = 0x7fff
  let posHi = -1
  let negLo = 0xffff
  let negHi = -1
  for (let k = 0; k < halfs.length; k++) {
    const h = halfs[k]!
    if (h < 0x8000) {
      if (h < posLo) posLo = h
      if (h > posHi) posHi = h
    } else {
      if (h < negLo) negLo = h
      if (h > negHi) negHi = h
    }
  }
  const f = THREE.DataUtils.fromHalfFloat
  return { min: negHi >= 0 ? f(negHi) : f(posLo), max: posHi >= 0 ? f(posHi) : f(negLo) }
}

/** where a ray first meets the ground (2 m steps, then bisection), or null within `max` m */
export function rayMarch(o: THREE.Vector3, d: THREE.Vector3, height: (x: number, z: number) => number, max: number) {
  let prev = 0
  const at = (t: number) => o.y + d.y * t - height(o.x + d.x * t, o.z + d.z * t)
  if (at(0) < 0) return null
  for (let t = 2; t <= max; t += 2) {
    if (at(t) <= 0) {
      let a = prev
      let b = t
      for (let k = 0; k < 24; k++) {
        const m = (a + b) / 2
        if (at(m) > 0) a = m
        else b = m
      }
      return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b).setY(height(o.x + d.x * b, o.z + d.z * b))
    }
    prev = t
  }
  return null
}
