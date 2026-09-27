// PROTOTYPE — the origin chunk: square loops from the plot's heightfield edge (11 m, a vertex every 0.25 m, exactly its
// edge) out to the chunk's border (32 m, every 2 m, the near chunks' grid), getting sparser as they go, like the
// jardín's skirt (../jardin/skirt.ts). The plot's heightfield fills the hole in the middle.
import * as THREE from 'three'
import { loopGeometry } from '../jardin/skirt'
import { SPAN } from '../jardin/terrain'
import { CHUNK } from './chunks'
import type { Height, Normal } from './height'

const LOOPS: [number, number][] = [
  [SPAN / 2, 0.25],
  [SPAN / 2 + 0.5, 0.5],
  [SPAN / 2 + 1.5, 0.5],
  [13, 1],
  [15, 1],
  [18, 2],
  [22, 2],
  [26, 2],
  [CHUNK / 2, 2],
]

export function collarGeometry(height: Height, normal: Normal) {
  const v = new THREE.Vector3()
  // e = 0.25, as the heightfield's own edge normals are worked out (hillNormal), so the seam shades the same
  return loopGeometry(LOOPS, height, (x, z) => normal(x, z, v, 0.25).clone())
}
