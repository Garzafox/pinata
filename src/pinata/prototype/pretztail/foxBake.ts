// PROTOTYPE — the fox's baked form (see paper/bake.ts): its strips are an InstancedMesh with a custom material, so the
// bake ships their data and the page rebuilds the mesh. Kept apart from paper/bakers.ts so the page can load this
// without every other animal's builder.
import * as THREE from 'three'
import { stripMaterial, type Fox } from './fox'

type Strips = { geometry: THREE.BufferGeometry; matrix: Float32Array; color: Float32Array | null; count: number }

export const packFox = (f: Fox) => ({
  ...f,
  strips: f.strips && {
    geometry: f.strips.geometry,
    matrix: f.strips.instanceMatrix.array as Float32Array,
    color: (f.strips.instanceColor?.array as Float32Array | undefined) ?? null,
    count: f.strips.count,
  },
})

export function unpackFox(data: unknown): Fox {
  const d = data as Omit<Fox, 'strips'> & { strips: Strips | null }
  if (!d.strips) return { ...d, strips: null }
  const s = d.strips
  // allocate the full capacity the builder did, then use `count` of it (as the builder does)
  const mesh = new THREE.InstancedMesh(s.geometry, stripMaterial(), s.matrix.length / 16)
  mesh.instanceMatrix.array.set(s.matrix)
  if (s.color) mesh.instanceColor = new THREE.InstancedBufferAttribute(s.color, 3)
  mesh.count = s.count
  return { ...d, strips: mesh }
}
