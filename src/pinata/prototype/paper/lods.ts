// PROTOTYPE — lighter index levels for a baked piñata body, for the park, where a piñata past ~15 m has tiles 1–2 px
// wide and 25–50k triangles are worth a fraction of that. Each level is another index into LOD0's OWN vertices (the same
// positions, normals, ink, skin…), so the park draws a level by swapping the index and nothing else: no second set of
// buffers on the GPU, no second skeleton binding, and the kept vertices are exactly LOD0's (simplify.ts does the same
// for LOD0 itself, then compacts: here nothing is compacted, or the levels would stop sharing the vertices).
// This is its own module, not part of simplifyMesh, so the ~90 animals that don't draw far levels don't rebake.
// The simplifier is WebAssembly, ready after one await (as in simplify.ts).
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import type * as THREE from 'three'
import type { SimplifySettings } from './simplify.ts'

await MeshoptSimplifier.ready

/**
 * The mid and far levels: errors in model units, so the park can tell from `lodErrors` how far each reaches (the mid
 * level for where its error is a pixel or less, the far level beyond the tile fade). They bring a piñata's body to
 * 6–12k and 1.3–5.3k triangles. The normals weigh less than LOD0's (3–8): by mid the tiles have begun to fade into the
 * paper's average, and by far there is only colour. planeBias and the ink lines are left to the position error: at this
 * distance they're a fraction of a pixel (and the first level's `lock` keeps the ones that aren't).
 */
export const LODS: readonly [SimplifySettings, SimplifySettings] = [
  { error: 0.008, weights: { normal: 2 } },
  { error: 0.02, weights: { normal: 2 } },
]

/** a run of a LOD's index drawn with `materialIndex`, as a THREE group (start and count in index elements) */
export interface LodGroup {
  start: number
  count: number
  materialIndex: number
}

/**
 * `geo` with its coarser index levels in `userData`, in the order of `levels`: `lods` (the index arrays, Uint16 when the
 * vertices fit), `lodErrors` (the simplifier's error for each level, in model units: the surface's deviation plus the
 * weighed attributes', so an upper bound on how far the surface moved; a switch distance read from it is conservative)
 * and, for a geometry with material groups, `lodGroups` (each level's own groups: a level's runs can't reuse LOD0's
 * start and count).
 * Every level is simplified from LOD0 and indexes its vertices; LOD0 itself isn't touched. `lock[v]` = 1 pins vertex v
 * at the FIRST level only (ink lines and lips that must keep their spacing at the distance that level is for); the
 * others simplify freely. With groups, each group is simplified on its own over the shared vertices with its border
 * locked, so the seam between two materials stays closed instead of opening as a crack.
 */
export function addLods(geo: THREE.BufferGeometry, levels: readonly SimplifySettings[], lock: Uint8Array | null = null): THREE.BufferGeometry {
  const positions = geo.attributes.position!.array as Float32Array
  const count0 = positions.length / 3
  const index = new Uint32Array(geo.index!.array)
  const grouped = geo.groups.length > 0
  const runs = grouped ? geo.groups : [{ start: 0, count: index.length, materialIndex: 0 }]
  const flags: ('ErrorAbsolute' | 'RegularizeLight' | 'LockBorder')[] = grouped ? ['ErrorAbsolute', 'RegularizeLight', 'LockBorder'] : ['ErrorAbsolute', 'RegularizeLight']
  const lods: (Uint16Array | Uint32Array)[] = []
  const errors: number[] = []
  const groups: LodGroup[][] = []
  levels.forEach((s, level) => {
    // the weighed attributes, interleaved per vertex (as simplifyMesh does)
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
    const parts: Uint32Array[] = []
    const levelGroups: LodGroup[] = []
    let error = 0
    let at = 0
    for (const run of runs) {
      if (!run.count) continue
      const [out, err] = MeshoptSimplifier.simplifyWithAttributes(
        index.slice(run.start, run.start + run.count),
        positions,
        3,
        attrs,
        stride,
        weights,
        level === 0 ? lock : null,
        0,
        s.error,
        flags,
      )
      error = Math.max(error, err)
      parts.push(out)
      // (a group that simplified away to nothing has no run to draw)
      if (out.length) levelGroups.push({ start: at, count: out.length, materialIndex: run.materialIndex ?? 0 })
      at += out.length
    }
    const all = new Uint32Array(at)
    let to = 0
    for (const p of parts) {
      all.set(p, to)
      to += p.length
    }
    lods.push(count0 < 65536 ? new Uint16Array(all) : all)
    errors.push(error)
    groups.push(levelGroups)
  })
  // (a new object: a clone shares its source's userData, and the levels are this geometry's own)
  geo.userData = { ...geo.userData, lods, lodErrors: errors, ...(grouped && { lodGroups: groups }) }
  return geo
}
