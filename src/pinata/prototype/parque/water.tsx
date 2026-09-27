// PROTOTYPE — the park's water surfaces at the jardín's water line (Lago Aceración with its two islands, the fountains,
// the canal and the pond by Expedición Amazonia), one mesh; the ground sinks into basins under them (height.ts).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WATER } from '../jardin/terrain'
import type { ParkData } from './data/types'

export function ParkWater({ park }: { park: ParkData }) {
  const geometry = useMemo(() => {
    const gs = park.water.map((w) => {
      const shape = new THREE.Shape(w.ring.map(([x, z]) => new THREE.Vector2(x, -z)))
      shape.holes = w.holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
      const g = new THREE.ShapeGeometry(shape)
      g.rotateX(-Math.PI / 2)
      g.deleteAttribute('uv')
      return g
    })
    const g = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry()
    g.translate(0, WATER, 0)
    return g
  }, [park])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null} userData={{ perf: 'water' }}>
      <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
    </mesh>
  )
}
