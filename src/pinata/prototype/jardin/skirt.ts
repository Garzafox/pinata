// PROTOTYPE — the land round the shaped ground, out to the horizon: square rings of vertices, each loop sparser than
// the last (a quarter metre where it meets the heightfield, 64 m at the horizon), stitched loop to loop into a band of
// triangles. The first loop is the heightfield's own edge, vertex for vertex, and both follow `hills`, so they join
// without a crack. (Round 3's version was a grid whose quarter-metre lines ran all the way to the horizon: ~37k
// triangles, most of them slivers miles off; this is ~3k.) The ground patterns cover both, so there's no edge to see.
import * as THREE from 'three'
import { SPAN, hillNormal, hills } from './terrain'

/** the loops: half-width (m) and the spacing of their vertices (each side a whole number of steps) */
const LOOPS: [number, number][] = [
  [SPAN / 2, 0.25],
  [SPAN / 2 + 0.5, 0.5],
  [SPAN / 2 + 1.5, 0.5],
  [13, 1],
  [15, 1],
  [18, 2],
  [22, 2],
  [28, 4],
  [36, 4],
  [48, 8],
  [64, 8],
  [96, 16],
  [128, 16],
  [192, 32],
  [256, 32],
  [416, 64],
]

/** a square loop's points, counter-clockwise seen from above, starting at its (−d, −d) corner */
function loop(d: number, s: number): [number, number][] {
  const n = Math.round((2 * d) / s)
  const pts: [number, number][] = []
  for (let k = 0; k < n; k++) pts.push([-d + k * s, -d])
  for (let k = 0; k < n; k++) pts.push([d, -d + k * s])
  for (let k = 0; k < n; k++) pts.push([d - k * s, d])
  for (let k = 0; k < n; k++) pts.push([-d, d - k * s])
  return pts
}

/** the land round the shaped ground: the jardín's loops over its hills */
export function skirtGeometry() {
  return loopGeometry(LOOPS, hills, hillNormal)
}

/**
 * Square loops of vertices round the origin, each at its own half-width and spacing, stitched loop to loop, standing on
 * `height` with `normal`'s normals. The first loop at SPAN / 2 and 0.25 m meets the heightfield's edge vertex for vertex.
 * (The park, ../parque, builds its own collar with this.)
 */
export function loopGeometry(loops: [number, number][], height: (x: number, z: number) => number, normal: (x: number, z: number) => THREE.Vector3) {
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const rings = loops.map(([d, s]) => {
    const start = pos.length / 3
    const pts = loop(d, s)
    for (const [x, z] of pts) {
      pos.push(x, height(x, z), z)
      const n = normal(x, z)
      nor.push(n.x, n.y, n.z)
    }
    return { start, n: pts.length }
  })
  const tri = (a: number, b: number, c: number) => {
    // keep every triangle facing up
    const ux = pos[b * 3]! - pos[a * 3]!
    const uz = pos[b * 3 + 2]! - pos[a * 3 + 2]!
    const vx = pos[c * 3]! - pos[a * 3]!
    const vz = pos[c * 3 + 2]! - pos[a * 3 + 2]!
    if (uz * vx - ux * vz >= 0) idx.push(a, b, c)
    else idx.push(a, c, b)
  }
  // stitch each loop to the next, walking both round by how far along they are
  for (let l = 0; l < rings.length - 1; l++) {
    const A = rings[l]!
    const B = rings[l + 1]!
    let i = 0
    let j = 0
    while (i < A.n || j < B.n) {
      const ai = A.start + (i % A.n)
      const bj = B.start + (j % B.n)
      if (j >= B.n || (i < A.n && (i + 1) / A.n <= (j + 1) / B.n)) {
        tri(ai, bj, A.start + ((i + 1) % A.n))
        i++
      } else {
        tri(ai, bj, B.start + ((j + 1) % B.n))
        j++
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  // nothing out here has been dug or faced with stone
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}
