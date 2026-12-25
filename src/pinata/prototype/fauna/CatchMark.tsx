import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { FaunaSim } from './sim.ts'
import type { Wild } from './wild.ts'

const SEGMENTS = 48
const SIZE = 1.5
const UP = new THREE.Vector3(0, 1, 0)

const flat = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false, fog: false })
const WHITE = flat('#fffaf0')
const INK = flat('#1b2a3d')

const CARD_EDGE = new THREE.PlaneGeometry(0.29, 0.39)
const CARD = new THREE.PlaneGeometry(0.21, 0.31)
const PIP = new THREE.CircleGeometry(0.075, 4)
const TRACK = new THREE.RingGeometry(0.26, 0.41, SEGMENTS)

const arc = () => new THREE.RingGeometry(0.29, 0.38, SEGMENTS, 1, Math.PI / 2).scale(-1, 1, 1)

export function CatchMark({ wild, sim, at }: { wild: Wild; sim: FaunaSim; at: number }) {
  const root = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Group>(null)
  const left = useMemo(arc, [])
  useEffect(() => () => left.dispose(), [left])
  useFrame(({ camera, clock }) => {
    const g = root.current
    if (!g) return
    const share = sim.catchLeft(wild)
    g.visible = share !== null
    if (share === null) return
    g.quaternion.setFromAxisAngle(UP, -wild.yaw).multiply(camera.quaternion)
    g.position.y = at + Math.abs(Math.sin(clock.elapsedTime * 3)) * 0.08
    if (ring.current) ring.current.visible = wild.dazed > 0
    left.setDrawRange(0, Math.ceil(share * SEGMENTS) * 6)
  })
  return (
    <group ref={root} position={[0, at, 0]} scale={SIZE} visible={false}>
      <group ref={ring}>
        <mesh geometry={TRACK} material={INK} />
        <mesh geometry={left} material={WHITE} position={[0, 0, 0.005]} />
      </group>
      <group rotation={[0, 0, -0.18]} position={[0, 0, 0.01]}>
        <mesh geometry={CARD_EDGE} material={INK} />
        <mesh geometry={CARD} material={WHITE} position={[0, 0, 0.005]} />
        <mesh geometry={PIP} material={INK} position={[0, 0, 0.01]} />
      </group>
    </group>
  )
}
