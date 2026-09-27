// PROTOTYPE — the park's sky and light: the jardín's (../jardin/common.tsx Lights), with haze that reaches much further
// (the park is 2 km across), and the sun, with the patch its shadows cover (~60 m), going with the gardener.
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SKY } from '../jardin/common'

export function ParkLights({ follow, shadows = true }: { follow: { pos: THREE.Vector3 }; shadows?: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    const l = sun.current
    if (!l) return
    const x = Math.round(follow.pos.x / 4) * 4
    const z = Math.round(follow.pos.z / 4) * 4
    l.position.set(x + 30, 36, z + 19)
    l.target.position.set(x, 0, z)
    l.target.updateMatrixWorld()
  })
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 160, 1300]} />
      <ambientLight intensity={0.38} />
      <hemisphereLight args={['#ffffff', '#ffc8a8', 0.6]} />
      <directionalLight
        ref={sun}
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  )
}
