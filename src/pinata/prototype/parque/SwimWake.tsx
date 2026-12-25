// PROTOTYPE — the paper ripples round the gardener in the water: RINGS flat rings on the water line that widen in turn,
// one instanced draw, only while in the water.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import { WATER } from '../jardin/terrain'

const RINGS = 3
const RING_SECONDS = 1.6
const RING_START_RADIUS = 0.35
const RING_END_RADIUS = 1.15

const ringHeight = (age: number) => WATER + 0.03 - 0.05 * age ** 4

export function SwimWake({ gardener }: { gardener: GardenerState }) {
  const mesh = useMemo(() => {
    const ring = new THREE.RingGeometry(0.9, 1, 28).rotateX(-Math.PI / 2)
    const m = new THREE.InstancedMesh(ring, new THREE.MeshLambertMaterial({ color: '#e8f6f4', transparent: true, opacity: 0.45, depthWrite: false }), RINGS)
    m.frustumCulled = false
    m.visible = false
    m.userData.perf = 'fx'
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
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const t = useRef(0)
  useFrame((_, dt) => {
    mesh.visible = !!gardener.water && gardener.water !== 'dry'
    if (!mesh.visible) return
    t.current += dt
    for (let i = 0; i < RINGS; i++) {
      const u = (t.current / RING_SECONDS + i / RINGS) % 1
      const r = RING_START_RADIUS + (RING_END_RADIUS - RING_START_RADIUS) * u
      mesh.setMatrixAt(i, m4.makeScale(r, 1, r).setPosition(gardener.pos.x, ringHeight(u), gardener.pos.z))
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} />
}
