// PROTOTYPE — the park's trees as placeholder paper cones (the tree look round replaces them), each kind in its colour
// and proportions: sabinos tall and narrow by the water, encinos broad, anacahuitas and palo verdes small. Instanced per
// level of detail (near: 12-sided cones with trunks, casting shadows; mid: 6-sided; far: 4-sided), rebuilt when chunk
// levels change.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chunkKey } from './chunks'
import type { ParkData } from './data/types'
import type { Height } from './height'
import type { Levels } from './levels'

/** by TREE_KINDS index: sabino, encino, anacahuita, palo verde */
const COLORS = ['#2f6b3a', '#3f8a3f', '#5aa04a', '#9ab84a'].map((c) => new THREE.Color(c))
const WIDTH = [0.8, 1, 0.8, 1.1]
const RADIAL = [12, 6, 4]

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geometry, material, Math.max(1, count))
  m.count = 0
  m.frustumCulled = false
  // allocated eagerly, not lazily on the first setColorAt: a lazy instanceColor on a mesh that shares its material with
  // others has shown up as black tree tops once (unreproduced; this closes the suspected cause)
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3), 3)
  return m
}

export function Trees({ park, levels, height }: { park: ParkData; levels: Levels; height: Height }) {
  const n = park.trees.length / 4
  const { crowns, trunks, base, papers } = useMemo(() => {
    // each level its own material (not shared), so one level's instanceColor can't be mistaken for another's
    const papers = RADIAL.map(() => new THREE.MeshLambertMaterial({ color: '#ffffff' }))
    const crowns = RADIAL.map((r, i) => mesh(new THREE.ConeGeometry(0.45, 0.8, r).translate(0, 0.6, 0), papers[i]!, n))
    crowns[0]!.castShadow = true
    const trunks = mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6).translate(0, 0.15, 0), new THREE.MeshLambertMaterial({ color: '#7a5230' }), n)
    trunks.castShadow = true
    const base = new Float32Array(n)
    for (let t = 0; t < n; t++) base[t] = height(park.trees[t * 4]!, park.trees[t * 4 + 1]!) - 0.2
    return { crowns, trunks, base, papers }
  }, [park, height, n])
  useEffect(
    () => () => {
      crowns.forEach((c) => {
        c.geometry.dispose()
        c.dispose()
      })
      papers.forEach((p) => p.dispose())
      trunks.geometry.dispose()
      ;(trunks.material as THREE.Material).dispose()
      trunks.dispose()
    },
    [crowns, trunks, papers],
  )
  const seen = useRef(-1)
  // the useMemo above rebuilds crowns/trunks (Fast Refresh, or a `?variant=` look round) without levels.version
  // changing, which would otherwise leave the new InstancedMeshes at count = 0 forever
  useEffect(() => void (seen.current = -1), [crowns, trunks])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame(() => {
    if (seen.current === levels.version) return
    seen.current = levels.version
    const counts = [0, 0, 0]
    for (let t = 0; t < n; t++) {
      const x = park.trees[t * 4]!
      const z = park.trees[t * 4 + 1]!
      const kind = park.trees[t * 4 + 2]!
      const h = park.trees[t * 4 + 3]!
      const key = chunkKey(x, z)
      const level = key === '0,0' ? 0 : (levels.of.get(key) ?? 2)
      const w = WIDTH[kind]!
      m4.compose(v.set(x, base[t]!, z), q.setFromAxisAngle(up, (t * 2.399) % 6.283), sc.set(h * w, h, h * w))
      const c = crowns[level]!
      c.setMatrixAt(counts[level]!, m4)
      c.setColorAt(counts[level]!, COLORS[kind]!)
      if (level === 0) trunks.setMatrixAt(counts[0]!, m4)
      counts[level]!++
    }
    crowns.forEach((c, l) => {
      c.count = counts[l]!
      c.instanceMatrix.needsUpdate = true
      if (c.instanceColor) c.instanceColor.needsUpdate = true
    })
    trunks.count = counts[0]!
    trunks.instanceMatrix.needsUpdate = true
  })
  return (
    <group userData={{ perf: 'trees' }}>
      {crowns.map((c, k) => (
        <primitive key={k} object={c} raycast={() => null} />
      ))}
      <primitive object={trunks} raycast={() => null} />
    </group>
  )
}
