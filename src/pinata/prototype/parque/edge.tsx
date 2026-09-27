// PROTOTYPE — the park's edges: its fence (a paper strip along the whole OSM polygon, 1.8 m), Zona Oriente behind a
// green restoration fence (2.4 m; kept free for later), and the avenues round and through it as flat grey paper strips.
// The walkable main body stops at the tail cut too, where there's no fence yet (the look rounds can add a hedge).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ParkData } from './data/types'
import type { Height } from './height'
import { ribbon, strip } from './shapes'

export function Edge({ park, height }: { park: ParkData; height: Height }) {
  const { fence, oriente, roads } = useMemo(() => {
    const roadGeos = park.roads.filter((r) => r.line.length > 1).map((r) => strip(r.line, r.width, height))
    return {
      fence: ribbon(park.fence, true, height, 1.8),
      oriente: ribbon(park.oriente, true, height, 2.4),
      roads: roadGeos.length ? mergeGeometries(roadGeos) : new THREE.BufferGeometry(),
    }
  }, [park, height])
  useEffect(
    () => () => {
      fence.dispose()
      oriente.dispose()
      roads.dispose()
    },
    [fence, oriente, roads],
  )
  return (
    <group userData={{ perf: 'edge' }}>
      <mesh geometry={fence} raycast={() => null}>
        <meshLambertMaterial color="#7d6b5d" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={oriente} raycast={() => null}>
        <meshLambertMaterial color="#4f8a4b" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roads} raycast={() => null} receiveShadow>
        <meshLambertMaterial color="#6b6663" polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  )
}
