// PROTOTYPE — the garden in the park, fixed for now (editing it stays on /prototype/jardin until the two pages merge):
// the jardín's sculptable heightfield with a pond dug in it, three cempasúchil in bloom, a tree, a nopal and a comedero,
// on the jardín's 1 m grid, in the park's ground paper, with the jardín's water plane. The nopal is bare: its tunas hang
// on it as pickups (`spots.tunas`, back each dawn), and the comedero's maíz is the wild piñatas' game's (`spots.comedero`).
import { useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { GROW_S, Pieces, type Placed, pieceMatrix } from '../jardin/pieces'
import { NOPAL_TUNAS, type PropKey } from '../jardin/props'
import type { Pickup } from '../mundo/pickups'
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
      ['nopalLiso', -2, 5],
      ['comedero', -3, 2],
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
    // the tunas on the nopal's pads, and the comedero's middle, in the park's frame
    const m = new THREE.Matrix4()
    const v = new THREE.Vector3()
    const tunas: Pickup[] = pieces
      .filter((p) => p.key === 'nopalLiso')
      .flatMap((p) => {
        pieceMatrix(field, p, m)
        return NOPAL_TUNAS.map((c, i) => {
          v.set(...c).applyMatrix4(m)
          return { id: `tuna:${p.id}:${i}`, item: 'tuna' as const, x: v.x, y: v.y - field.at(v.x, v.z), z: v.z }
        })
      })
    const feeder = pieces.find((p) => p.key === 'comedero')
    const comedero = feeder ? (v.set(0, 0, 0).applyMatrix4(pieceMatrix(field, feeder, m)), { x: v.x, z: v.z }) : null
    return { field, pieces, blocked, spots: { tunas, comedero } }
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
