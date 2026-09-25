// PROTOTYPE — shared by the piñata studies: fewer triangles for a meshed body.
// surfaceNets lays one uniform grid over the whole animal, so a flat flank gets as many triangles as a nostril, and the
// paper's tiles and relief are worked out per pixel in the shader (tileMaterial.ts), so they don't need them either.
// This collapses the mesh wherever the surface stays within `error` (model units) of the original, weighing the
// field's normals so the shading holds too. Kept vertices keep every attribute exactly as it was computed on the fine
// mesh (ink, shade, skin weights…), and `lock` pins the ones that must not move at all: inked and carved features whose
// looks depend on the vertex spacing.
// The normals need real weight: tileMaterial picks each pixel's tile plane and band colour from the interpolated
// normal, so where a long triangle bends it off the true one, a tile at a seam or a band edge gets a notch of the
// neighbouring plane's paper.
// The simplifier is WebAssembly, ready after one await: this module waits for it at load, so builders stay synchronous.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as THREE from 'three'

await MeshoptSimplifier.ready

export interface SimplifySettings {
  /** how far (model units) the surface may move; the grid's cell is ~0.011, and its own bumps are ~0.001 */
  error: number
  /** how much each interpolated attribute counts against the position, by name (e.g. normal, planeBias): a change of
   * 1/weight in it weighs like `error`'s units moved (see meshoptimizer's attribute weights) */
  weights: Record<string, number>
}

/** The simplified copy of `geo` (indexed, with a `normal`), every attribute carried over; `lock[v]` = 1 pins vertex v. */
export function simplifyMesh(geo: THREE.BufferGeometry, s: SimplifySettings, lock: Uint8Array | null = null): THREE.BufferGeometry {
  const positions = geo.attributes.position!.array as Float32Array
  const count0 = positions.length / 3
  // the weighed attributes, interleaved per vertex
  const weighed = Object.entries(s.weights).map(([name, w]) => ({ a: geo.attributes[name] as THREE.BufferAttribute, w }))
  const stride = weighed.reduce((n, { a }) => n + a.itemSize, 0)
  const attrs = new Float32Array(count0 * stride)
  const weights: number[] = []
  let off = 0
  for (const { a, w } of weighed) {
    for (let v = 0; v < count0; v++) for (let k = 0; k < a.itemSize; k++) attrs[v * stride + off + k] = a.array[v * a.itemSize + k]!
    for (let k = 0; k < a.itemSize; k++) weights.push(w)
    off += a.itemSize
  }
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(geo.index!.array),
    positions,
    3,
    attrs,
    stride,
    weights,
    lock,
    0,
    s.error,
    // bones bend the mesh: evener triangles bend more cleanly
    ['ErrorAbsolute', 'RegularizeLight'],
  )
  // drop the vertices no triangle uses any more; compactMesh renumbers `indices` in place
  const [remap, count] = MeshoptSimplifier.compactMesh(indices)
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(geo.attributes) as [string, THREE.BufferAttribute][]) {
    const src = a.array
    const n = a.itemSize
    const dst = new (src.constructor as new (len: number) => typeof src)(count * n)
    for (let v = 0; v < remap.length; v++) {
      const to = remap[v]!
      if (to === 0xffffffff) continue
      for (let k = 0; k < n; k++) dst[to * n + k] = src[v * n + k]!
    }
    out.setAttribute(name, new THREE.BufferAttribute(dst, n, a.normalized))
  }
  out.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(indices) : indices, 1))
  out.computeBoundingSphere()
  return out
}
