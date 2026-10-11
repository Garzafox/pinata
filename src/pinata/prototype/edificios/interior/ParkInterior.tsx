// PROTOTYPE — an interior drawn in the park, inside its landmark (../Landmark.tsx draws it in the landmark's group, so
// in the building's own frame): its meshes, each ceiling hidden while the camera is above it and the gardener under it
// (the doll's house; a roof or a plaza walked on stays), the turning meshes on the landmark's clock, and its spots'
// markers and prompts (./Spots.tsx) for the gardener, measured in the building's frame.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../../jardin/gardener'
import type { Spin } from '../types'
import { SpotMarkers } from './Spots'
import type { BuildingInterior, InteriorBuilt } from './types'

type Mesh = InteriorBuilt['meshes'][number]

function Turning({ spin, clock, children }: { spin: Spin; clock: { t: number }; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const axis = useMemo(() => new THREE.Vector3(...spin.axis).normalize(), [spin])
  useFrame(() => void group.current?.quaternion.setFromAxisAngle(axis, (clock.t * spin.rate) % (Math.PI * 2)))
  return (
    <group ref={group} position={spin.pivot}>
      <group position={[-spin.pivot[0], -spin.pivot[1], -spin.pivot[2]]}>{children}</group>
    </group>
  )
}

function Ceiling({ mesh, camera, gardener }: { mesh: Mesh; camera: { pos: THREE.Vector3 }; gardener: { pos: THREE.Vector3 } }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const y = mesh.ceiling ?? Infinity
    if (ref.current) ref.current.visible = camera.pos.y < y || gardener.pos.y > y - 0.3
  })
  return <mesh ref={ref} geometry={mesh.geometry} material={mesh.material} receiveShadow raycast={() => null} />
}

export function ParkInterior({ interior, built, at, gardener, clock, onPrompt }: { interior: BuildingInterior; built: InteriorBuilt; at: THREE.Vector3; gardener: GardenerState; clock: { t: number }; onPrompt: (text: string) => void }) {
  // the camera and the gardener in the building's frame, each frame before the ceilings and the spots read them
  const cam = useMemo(() => ({ pos: new THREE.Vector3() }), [])
  const local = useMemo<GardenerState>(() => ({ pos: new THREE.Vector3(), goal: null, yaw: 0 }), [])
  useFrame(({ camera }) => {
    cam.pos.subVectors(camera.position, at)
    local.pos.subVectors(gardener.pos, at)
  }, -0.4)
  return (
    <group userData={{ perf: 'interior' }}>
      {built.meshes.map((m, k) => {
        const node = m.ceiling !== undefined ? <Ceiling key={k} mesh={m} camera={cam} gardener={local} /> : <mesh key={k} geometry={m.geometry} material={m.material} castShadow={m.shadow !== false} receiveShadow raycast={() => null} />
        return m.spin ? (
          <Turning key={k} spin={m.spin} clock={clock}>
            {node}
          </Turning>
        ) : (
          node
        )
      })}
      <SpotMarkers spots={interior.spots} show gardener={local} active onPrompt={onPrompt} />
    </group>
  )
}
