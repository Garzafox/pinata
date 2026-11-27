// PROTOTYPE — the building kit's turning parts (the spin contract in ../types.ts): `splitSpin` moves the triangles of
// some parts (by their aPart tag, ../fx/tag.ts) out of a built variant's meshes into meshes of their own, each keeping
// its material, and gives them a `spin`: the stage turns them about the pivot, so a sculpture (Nave Lewis's corten
// globe) turns slowly while the rest stands. Style-independent: it works on any tagged meshes, after the build.
//
//   const meshes = splitSpin(built.meshes, PARTS, (p) => p.id.startsWith('globe-ring'), { period: 50 })
import * as THREE from 'three'
import { FX_PART } from '../fx/tag'
import type { BuildingBuilt, Spin } from '../types'
import type { Part, V3 } from './parts'

type Mesh = BuildingBuilt['meshes'][number]

export interface SplitSpinOptions {
  /** seconds a turn (default 50); or `rate` in radians a second */
  period?: number
  rate?: number
  /** what it turns about (default: up) */
  axis?: V3
  /** the point it turns about (default: the middle of the parts' bounds in x and z, at their foot) */
  pivot?: V3
}

/** a geometry's triangles whose part is (or isn't) in `ids`, as a new non-indexed geometry with every attribute */
function pick(g: THREE.BufferGeometry, ids: Set<number>, keep: boolean): THREE.BufferGeometry | null {
  const src = g.index ? g.toNonIndexed() : g
  const part = src.attributes[FX_PART] as THREE.BufferAttribute
  const tris: number[] = []
  for (let t = 0; t < part.count / 3; t++) if (ids.has(Math.round(part.getX(t * 3))) === keep) tris.push(t)
  if (!tris.length) return null
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(src.attributes) as [string, THREE.BufferAttribute][]) {
    const n = a.itemSize
    const arr = new (a.array.constructor as Float32ArrayConstructor)(tris.length * 3 * n)
    tris.forEach((t, i) => arr.set((a.array as Float32Array).subarray(t * 3 * n, (t + 1) * 3 * n), i * 3 * n))
    out.setAttribute(name, new THREE.BufferAttribute(arr, n, a.normalized))
  }
  if (src !== g) src.dispose()
  out.computeBoundingSphere()
  return out
}

/**
 * Splits the parts `which` picks (from `parts`, the building's PARTS: their indices are the meshes' aPart) out of `meshes`
 * into meshes of their own that turn (one per material they were on), and returns the new list: the rest as they were
 * (a mesh left with none of them untouched, the others rebuilt without them), then the turning ones.
 */
export function splitSpin(meshes: Mesh[], parts: Part[], which: (p: Part) => boolean, o: SplitSpinOptions = {}): Mesh[] {
  const ids = new Set<number>()
  parts.forEach((p, i) => which(p) && ids.add(i))
  const rest: Mesh[] = []
  const turning: Mesh[] = []
  for (const m of meshes) {
    const g = m.geometry
    const part = g.attributes[FX_PART] as THREE.BufferAttribute | undefined
    if (!part || m.spin) {
      rest.push(m)
      continue
    }
    const moving = pick(g, ids, true)
    if (!moving) {
      rest.push(m)
      continue
    }
    const staying = pick(g, ids, false)
    g.dispose()
    if (staying) rest.push({ ...m, geometry: staying })
    turning.push({ geometry: moving, material: m.material })
  }
  if (!turning.length) return meshes
  let pivot = o.pivot
  if (!pivot) {
    const box = new THREE.Box3()
    for (const m of turning) {
      m.geometry.computeBoundingBox()
      box.union(m.geometry.boundingBox!)
    }
    pivot = [(box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2]
  }
  const spin: Spin = { pivot, axis: o.axis ?? [0, 1, 0], rate: o.rate ?? (Math.PI * 2) / (o.period ?? 50) }
  return [...rest, ...turning.map((m) => ({ ...m, spin }))]
}
