// PROTOTYPE — where each of the park's trees stands and how it's drawn, shared by both ways of drawing them (trees.tsx's
// four mesh levels and impostorTrees.tsx's impostors): each scaled to its height from the garden tree's (its girth only
// partly: girthOf), turned, squashed or stretched a little and tinted a little, so neighbours aren't clones, and sunk a
// little into the ground. The full trees, their shadows and the impostors all take this one matrix.
import * as THREE from 'three'
import { HEIGHT, KINDS, type TreeKind } from '../arboles/types'
import { chunkKey } from './chunks'
import type { ParkData } from './data/types'
import type { Height } from './height'

/** trees sink this far (at garden size) into the ground, so slopes don't show under their roots */
const SINK = 0.12

/** how much of the height's growth each kind's girth (crown and trunk, x and z) takes: a tree twice the garden's height
 * is 2^GIRTH times as wide, crowns widening with height as they do in life, just less than linearly, so the big sabinos
 * don't become tents on huge trunks; the spreading kinds (oaks, palo verde) keep more of it, so the groves stay full */
const GIRTH: Record<TreeKind, number> = { sabino: 0.5, encino: 0.75, anacahuita: 0.75, paloVerde: 0.8 }

/** a tree's girth scale (x and z) for its height scale (h / HEIGHT): the height's own for a tree no taller than the
 * garden's, less than it for a taller one */
export const girthOf = (kind: TreeKind, size: number) => (size <= 1 ? size : Math.min(size, size ** GIRTH[kind]))

export const hash = (x: number) => {
  const h = Math.sin(x * 12.9898) * 43758.5453
  return h - Math.floor(h)
}

export interface Placed {
  n: number
  /** per tree: its matrix (16: turned, then scaled wide × tall × wide), tint (3), bounding sphere (xyz and radius), chunk,
   * kind and lot (for thinning) */
  mats: Float32Array
  tints: Float32Array
  spheres: Float32Array
  keys: string[]
  kind: Uint8Array
  lot: Float32Array
}

/** every tree placed, from each kind's bounding sphere at garden size */
export function placeTrees(park: ParkData, height: Height, bounds: { centre: THREE.Vector3; radius: number }[]): Placed {
  const n = park.trees.length / 4
  const mats = new Float32Array(n * 16)
  const tints = new Float32Array(n * 3)
  const spheres = new Float32Array(n * 4)
  const keys: string[] = []
  const kind = new Uint8Array(n)
  const lot = new Float32Array(n)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let t = 0; t < n; t++) {
    const x = park.trees[t * 4]!
    const z = park.trees[t * 4 + 1]!
    const k = park.trees[t * 4 + 2]!
    const h = park.trees[t * 4 + 3]!
    const b = bounds[k]!
    const size = h / HEIGHT[KINDS[k]!]
    // ±15% wider or narrower, a touch taller or shorter
    const wide = girthOf(KINDS[k]!, size) * (1 + 0.3 * (hash(t + 0.1) - 0.5))
    const tall = size * (1 + 0.1 * (hash(t + 0.2) - 0.5))
    s.set(wide, tall, wide)
    q.setFromAxisAngle(up, hash(t + 0.3) * Math.PI * 2)
    v.set(x, height(x, z) - SINK * tall, z)
    m4.compose(v, q, s)
    m4.toArray(mats, t * 16)
    // a little lighter or darker, warmer or cooler
    const l = 0.93 + 0.14 * hash(t + 0.4)
    const w = 0.03 * (hash(t + 0.5) - 0.5) * 2
    tints.set([l * (1 + w), l, l * (1 - w)], t * 3)
    c.copy(b.centre).applyMatrix4(m4)
    spheres.set([c.x, c.y, c.z, b.radius * Math.max(wide, tall)], t * 4)
    keys.push(chunkKey(x, z))
    kind[t] = k
    lot[t] = hash(t + 0.6)
  }
  return { n, mats, tints, spheres, keys, kind, lot }
}
