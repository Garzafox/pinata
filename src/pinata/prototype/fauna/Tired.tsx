// PROTOTYPE — the signs of a tired piñata (breath.ts): paper drops fly off its head and paper puffs leave its mouth.
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { KindKey } from './kinds.ts'
import type { Wild } from './wild.ts'

/** how far the body tips nose down (rad), and how much and how fast it heaves as it pants */
export const DROOP = 0.3
export const HEAVE = 0.06
export const HEAVE_RATE = 9

/** where each kind's lowered head is: m ahead and m up */
const HEAD: Record<KindKey, readonly [number, number]> = { conejo: [0.3, 0.95], gallo: [0.35, 0.95], venado: [0.95, 1.5] }

const drop = (r: number) => {
  const s = new THREE.Shape()
  s.moveTo(0, r * 2)
  s.quadraticCurveTo(r, r * 0.4, r, 0)
  s.absarc(0, 0, r, 0, Math.PI, true)
  s.quadraticCurveTo(-r, r * 0.4, 0, r * 2)
  return new THREE.ShapeGeometry(s)
}
const DROP = drop(0.075)
const DROP_EDGE = drop(0.105)
const PUFF = new THREE.CircleGeometry(0.11, 7)
const PUFF_EDGE = new THREE.CircleGeometry(0.135, 7)
const paper = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
const WATER = paper('#8fd3ff')
const WHITE = paper('#fffaf0')
const INK = paper('#24405c')

/** the signs' size: they must read at 10 m from the play camera */
const SIZE = 1.6
const DROPS = [-1, 1, -0.45] as const
const PUFFS = [0, 0.5] as const
const yaw = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export function TiredSigns({ wild }: { wild: Wild }) {
  const root = useRef<THREE.Group>(null)
  const drops = useRef<(THREE.Group | null)[]>([])
  const puffs = useRef<(THREE.Group | null)[]>([])
  const [ahead, up] = HEAD[wild.kind]
  useFrame(({ camera, clock }) => {
    const g = root.current
    if (!g) return
    g.visible = wild.tired && wild.dazed <= 0
    if (!g.visible) return
    g.quaternion.copy(yaw.setFromAxisAngle(UP, wild.yaw).invert()).multiply(camera.quaternion)
    const t = clock.elapsedTime
    DROPS.forEach((side, i) => {
      const d = drops.current[i]
      if (!d) return
      const k = (t * 1.3 + i / DROPS.length) % 1
      d.position.set(side * (0.16 + k * 0.34), 0.12 + k * 0.5 - k * k * 0.62, 0.02 * i)
      d.rotation.z = -side * (0.4 + k * 1.4)
      d.scale.setScalar(1 - k * k * 0.6)
    })
    const side = Math.sign(Math.cos(wild.yaw - Math.atan2(camera.matrixWorld.elements[2]!, camera.matrixWorld.elements[0]!))) || 1
    PUFFS.forEach((lag, i) => {
      const p = puffs.current[i]
      if (!p) return
      const k = (t * 1.1 + lag) % 1
      p.position.set(side * (0.22 + k * 0.45), -0.2 + k * 0.16, 0.04)
      p.scale.setScalar(Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15)) * (0.6 + k * 0.6))
    })
  })
  return (
    <group position={[ahead, 0, 0]}>
      <group ref={root} position={[0, up, 0]} scale={SIZE} visible={false}>
        {DROPS.map((side, i) => (
          <group key={side} ref={(d) => void (drops.current[i] = d)}>
            <mesh geometry={DROP_EDGE} material={INK} position={[0, -0.004, -0.005]} />
            <mesh geometry={DROP} material={WATER} />
          </group>
        ))}
        {PUFFS.map((lag, i) => (
          <group key={lag} ref={(p) => void (puffs.current[i] = p)}>
            <mesh geometry={PUFF_EDGE} material={INK} position={[0, 0, -0.005]} />
            <mesh geometry={PUFF} material={WHITE} />
          </group>
        ))}
      </group>
    </group>
  )
}
