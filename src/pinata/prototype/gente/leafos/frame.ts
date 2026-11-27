// PROTOTYPE — throwaway look test (see ./leafos.ts): what Leafos's builders share — the OBJ's units and frame, her
// skeleton as measured off the game's mesh, SDF shape helpers in those units, and the mesh record they fill.
import type * as THREE from 'three'
import { type Part, type V3, ellipsoid, tube } from '../../paper/sdf'

/** OBJ units → the kit's: 1.75 to the crown of her hair (the leaf stands above it) */
export const S = 0.035
/** the OBJ faces +z with y up and her right at −x; the kit faces +x with her right at +z */
export const K = (x: number, y: number, z: number): V3 => [z * S, y * S, -x * S]

/** her right side's joints in the OBJ's units (the left is the mirror, x → −x), measured off the mesh */
export const J = {
  shoulder: [-5.0, 31.0, -0.2],
  elbow: [-10.8, 31.0, -0.1],
  wrist: [-16.3, 31.1, -0.1],
  knuckle: [-19.3, 31.1, 0],
  fingertip: [-22.4, 31.1, 0],
  thumb: [-17.0, 30.8, 0.6],
  thumbTip: [-19.7, 30.5, 1.4],
  hip: [-2.1, 18.3, 0.3],
  knee: [-2.2, 10.2, 0.5],
  ankle: [-2.2, 2.4, 0.3],
  ball: [-2.2, 0.6, 4.3],
  toeTip: [-2.2, 0.4, 6.6],
} as const
export interface Obj {
  /** positions in the kit's frame, one per OBJ vertex */
  v: V3[]
  vt: [number, number][]
  vn: V3[]
  /** per material, its triangles as [v, vt, vn] index triples */
  groups: Map<string, [number, number, number][]>
  /** per vertex, a colour (linear rgb), for the pieces painted by vertex (the bare copy's one surface) */
  color?: Map<number, V3>
}

/** in the OBJ's units, as the measurements are */
export const objY = (p: V3) => p[1] / S
export const objZ = (p: V3) => p[0] / S
export const objX = (p: V3) => -p[2] / S

/** A mesh added to `o` under `key` (positions and normals in the kit's frame), coloured by vertex (linear rgb). */
/** (with `uv`, each vertex keeps its own texture coordinate; else they all share one) */
export function append(o: Obj, geo: THREE.BufferGeometry, key: string, color: V3[], uv?: [number, number][]) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  const v0 = o.v.length
  const n0 = o.vn.length
  const t0 = o.vt.length
  if (uv) o.vt.push(...uv)
  else o.vt.push([0, 0])
  o.color ??= new Map()
  for (let i = 0; i < pos.count; i++) {
    o.color.set(o.v.length, color[i]!)
    o.v.push([pos.getX(i), pos.getY(i), pos.getZ(i)])
    o.vn.push([nor.getX(i), nor.getY(i), nor.getZ(i)])
  }
  const tris = o.groups.get(key) ?? []
  const idx = geo.index!
  for (let i = 0; i < idx.count; i++) {
    const k = idx.getX(i)
    tris.push([v0 + k, uv ? t0 + k : t0, n0 + k])
  }
  o.groups.set(key, tris)
  geo.dispose()
}

/** the stand-ins' shapes, in the OBJ's units like the joints (x across, her right at −x; y up; z forward) */
export const E = (name: string, c: V3, r: V3, k: number): Part => ellipsoid(name, K(...c), [r[2] * S, r[1] * S, r[0] * S], k * S)
export const T = (name: string, a: V3, b: V3, r: [number, number], k: number): Part => tube(name, [K(...a), K(...b)], [r[0] * S, r[1] * S], k * S)
export const mirror = (f: (s: number) => Part) => [f(1), f(-1)]
