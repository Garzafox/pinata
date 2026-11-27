// PROTOTYPE — the park's buildings as plain paper prisms from their real footprints and heights (placeholders: their
// looks come in the look rounds): the park's own in card brown (one mesh), the four heroes in brick red (one mesh; Horno
// 3, Nave Lewis, Arena Monterrey), the city round the park in pale grey (one mesh), the gate canopies as thin roofs, and
// the seven chimneys as instanced cylinders. A hero with a finished landmark (`placed`: Horno 3, ../edificios/Landmark.tsx)
// has no prism. All of them cast the sun's painted shadows and take them (./sunShade.ts).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HeroKey, ParkData } from './data/types'
import type { Ring } from './geo'
import type { Height } from './height'
import { prism } from './shapes'
import { addSunShade, castSun, markSunShade } from './sunShade'

export function Buildings({ park, height, placed = [] }: { park: ParkData; height: Height; placed?: readonly HeroKey[] }) {
  const { own, heroes, city, chimneys } = useMemo(() => {
    const base = (r: Ring) => Math.min(...r.map(([x, z]) => height(x, z))) - 0.5
    const merge = (gs: THREE.BufferGeometry[]) => (gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry())
    const own = merge(
      park.buildings
        .filter((b) => !b.city && !b.hero)
        .map((b) => (b.kind === 'canopy' ? prism(b.ring, 0.5, base(b.ring) + 0.5 + 3.4) : prism(b.ring, b.height + 0.5, base(b.ring)))),
    )
    const heroes = merge(park.buildings.filter((b) => b.hero && !placed.includes(b.hero)).map((b) => prism(b.ring, b.height + 0.5, base(b.ring))))
    const city = merge(park.buildings.filter((b) => b.city && !b.hero).map((b) => prism(b.ring, b.height + 0.5, base(b.ring))))
    const stacks = park.points.filter((p) => p.kind === 'chimney')
    const chimneys = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.5, 1, 14).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#8a4f43' }), stacks.length)
    const m = new THREE.Matrix4()
    stacks.forEach((p, k) => {
      m.compose(new THREE.Vector3(p.at[0], height(p.at[0], p.at[1]) - 0.3, p.at[1]), new THREE.Quaternion(), new THREE.Vector3(1, p.height, 1))
      chimneys.setMatrixAt(k, m)
    })
    chimneys.castShadow = true
    castSun(chimneys)
    addSunShade(chimneys.material as THREE.Material)
    return { own, heroes, city, chimneys }
  }, [park, height, placed])
  // (the painted shadows are redrawn when the casters change: these are new ones)
  useEffect(markSunShade, [own, heroes, city, chimneys])
  useEffect(
    () => () => {
      own.dispose()
      heroes.dispose()
      city.dispose()
      chimneys.geometry.dispose()
      ;(chimneys.material as THREE.Material).dispose()
    },
    [own, heroes, city, chimneys],
  )
  return (
    <group userData={{ perf: 'buildings' }}>
      <mesh geometry={own} castShadow receiveShadow raycast={() => null} onUpdate={castSun}>
        <meshLambertMaterial color="#d8b48a" onUpdate={addSunShade} />
      </mesh>
      <mesh geometry={heroes} castShadow receiveShadow raycast={() => null} onUpdate={castSun}>
        <meshLambertMaterial color="#b5574b" onUpdate={addSunShade} />
      </mesh>
      <mesh geometry={city} raycast={() => null} onUpdate={castSun}>
        <meshLambertMaterial color="#cfc6bb" onUpdate={addSunShade} />
      </mesh>
      <primitive object={chimneys} raycast={() => null} />
    </group>
  )
}
