// PROTOTYPE — grass tufts (the jardín's seven-blade paper tuft) in a 36 m window round the gardener, one per 1.6 m cell
// wherever the ground is grass: none on paving, water, the city, the plot's pond or dug soil, and fewer under trees.
// Each cell's tuft is fixed by the cell (a hash), so as the window moves with the gardener (every 6 m) tufts stay put;
// they're laid again when `version` changes (the garden edited: dug, sown, built on).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { tuftGeometry } from '../jardin/grass'

const CELL = 1.6
const REACH = 36
const SIDE = Math.ceil((REACH * 2) / CELL)
const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export function ParkGrass({
  focus,
  groundAt,
  bare,
  version,
}: {
  focus: THREE.Vector3
  groundAt: (x: number, z: number) => number
  /** no tuft here (a hash in 0–1 is passed, to thin tufts out by chance) */
  bare: (x: number, z: number, chance: number) => boolean
  /** changes when the ground or what stands on it does (the garden edited): the tufts are laid again */
  version?: () => number
}) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), SIDE * SIDE)
    m.receiveShadow = true
    m.frustumCulled = false
    m.count = 0
    return m
  }, [])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
      mesh.dispose()
    },
    [mesh],
  )
  const at = useRef<string>('')
  // a rebuilt mesh (Fast Refresh, or a `?variant=` look round) starts at count = 0; without this, `at.current` still
  // matches the gardener's window key and the new mesh never gets its tufts
  useEffect(() => void (at.current = ''), [mesh])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame(() => {
    const cx = Math.round(focus.x / 6) * 6
    const cz = Math.round(focus.z / 6) * 6
    const key = `${cx},${cz},${version?.() ?? 0}`
    if (key === at.current) return
    at.current = key
    let n = 0
    const i0 = Math.floor((cx - REACH) / CELL)
    const j0 = Math.floor((cz - REACH) / CELL)
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        const gi = i0 + i
        const gj = j0 + j
        const h1 = hash(gi, gj)
        const h2 = hash(gi + 7.1, gj - 3.3)
        const x = (gi + h1) * CELL
        const z = (gj + h2) * CELL
        if (Math.hypot(x - cx, z - cz) > REACH || bare(x, z, h2)) continue
        m4.compose(v.set(x, groundAt(x, z) - 0.01, z), q.setFromAxisAngle(up, h1 * 6.283), s.setScalar(0.8 + h2 * 0.8))
        mesh.setMatrixAt(n++, m4)
      }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} userData={{ perf: 'grass' }} />
}
