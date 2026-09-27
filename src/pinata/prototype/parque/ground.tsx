// PROTOTYPE — the park's ground: the collar round the plot, the near and the mid chunks each merged into one mesh
// (rebuilt when levels change, from chunk geometries kept in a cache), and the far chunks as one mesh whose index is
// refilled. Four draw calls however far the park reaches. A tap on the near ground walks the gardener there.
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Chunk, chunkGeometry, farGround } from './chunks'
import { collarGeometry } from './collar'
import type { Height, Normal } from './height'
import type { Levels } from './levels'

/** chunk geometries kept for re-merging (a near chunk is ~65 KB) */
const CACHE = 400

export function ParkGround({
  chunks,
  levels,
  height,
  normal,
  material,
  onTap,
}: {
  chunks: Chunk[]
  levels: Levels
  height: Height
  normal: Normal
  material: THREE.Material
  onTap: (p: THREE.Vector3) => void
}) {
  const collar = useMemo(() => collarGeometry(height, normal), [height, normal])
  const far = useMemo(() => farGround(chunks, height), [chunks, height])
  const cache = useMemo(() => new Map<string, THREE.BufferGeometry>(), [height])
  const near = useRef<THREE.Mesh>(null)
  const mid = useRef<THREE.Mesh>(null)
  const seen = useRef(-1)
  // the geometry currently shown on the near/mid meshes, in a plain ref (not the mesh refs: React nulls those out on
  // unmount, in the mutation phase, before this effect's cleanup runs in the passive phase)
  const shown = useRef<{ near: THREE.BufferGeometry | null; mid: THREE.BufferGeometry | null }>({ near: null, mid: null })
  useEffect(() => () => cache.forEach((g) => g.dispose()), [cache])
  useEffect(() => void (seen.current = -1), [far, cache])
  useEffect(() => () => collar.dispose(), [collar])
  useEffect(() => () => far.geometry.dispose(), [far])
  useEffect(
    () => () => {
      shown.current.near?.dispose()
      shown.current.mid?.dispose()
    },
    [],
  )
  useFrame(() => {
    if (seen.current === levels.version) return
    seen.current = levels.version
    const sets: Chunk[][] = [[], [], []]
    for (const c of chunks) sets[levels.of.get(c.key) ?? 2]!.push(c)
    const merged = (level: 0 | 1) => {
      const geos = sets[level]!.map((c) => {
        const k = `${c.key}:${level}`
        let g = cache.get(k)
        if (g) cache.delete(k)
        else g = chunkGeometry(c, level, height)
        cache.set(k, g) // most recently used last
        return g
      })
      while (cache.size > CACHE) {
        const [k, g] = cache.entries().next().value!
        g.dispose()
        cache.delete(k)
      }
      return geos.length ? mergeGeometries(geos) : null
    }
    for (const [ref, key, level] of [
      [near, 'near', 0],
      [mid, 'mid', 1],
    ] as const) {
      const m = ref.current
      if (!m) continue
      const g = merged(level)
      m.geometry.dispose()
      m.geometry = shown.current[key] = g ?? new THREE.BufferGeometry()
      m.visible = !!g
    }
    const farSet = new Set(sets[2]!.map((c) => c.key))
    far.show((c) => farSet.has(c.key))
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta <= 4) onTap(e.point.clone())
  }
  return (
    <group userData={{ perf: 'ground' }}>
      <mesh geometry={collar} material={material} receiveShadow onClick={tap} />
      <mesh ref={near} material={material} receiveShadow onClick={tap} />
      <mesh ref={mid} material={material} receiveShadow raycast={() => null} />
      <mesh geometry={far.geometry} material={material} raycast={() => null} />
    </group>
  )
}
