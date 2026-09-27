// PROTOTYPE — the garden in the park, fixed for now (editing it stays on /prototype/jardin until the two pages merge):
// the jardín's sculptable heightfield with a pond dug in it, three cempasúchil in bloom, a tree and a nopal, on the
// jardín's 1 m grid, in the park's ground paper, with the jardín's water plane.
import { useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { GROW_S, Pieces, type Placed } from '../jardin/pieces'
import type { PropKey } from '../jardin/props'
import { Heightfield, PLOT, WATER } from '../jardin/terrain'

export function usePresetPlot() {
  return useMemo(() => {
    const field = new Heightfield()
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    field.flush()
    const layout: [PropKey, number, number][] = [
      ['maceta', 1, -5],
      ['maceta', 2, -5],
      ['maceta', 1, -4],
      ['arbol', -6, 4],
      ['nopal', -2, 5],
    ]
    const occ = new Int32Array(PLOT * PLOT).fill(-1)
    const pieces: Placed[] = layout.map(([key, x, z], k) => {
      const tx = x + PLOT / 2
      const tz = z + PLOT / 2
      occ[tz * PLOT + tx] = k + 1
      return { id: k + 1, key, tx, tz, rot: k % 4, at: -GROW_S }
    })
    const blocked = (x: number, z: number) => {
      const tx = Math.floor(x + PLOT / 2)
      const tz = Math.floor(z + PLOT / 2)
      return tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] !== -1
    }
    return { field, pieces, blocked }
  }, [])
}

export function PresetPlot({ plot, material, onTap }: { plot: ReturnType<typeof usePresetPlot>; material: THREE.Material; onTap: (p: THREE.Vector3) => void }) {
  const clock = useRef(0)
  return (
    <group>
      <mesh
        geometry={plot.field.geometry}
        material={material}
        receiveShadow
        userData={{ perf: 'ground' }}
        onClick={(e: ThreeEvent<MouseEvent>) => e.delta <= 4 && onTap(e.point.clone())}
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
        <planeGeometry args={[PLOT, PLOT]} />
        <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
      </mesh>
      <Pieces pieces={plot.pieces} field={plot.field} clock={clock} onPick={(_, e) => e.stopPropagation()} />
    </group>
  )
}
