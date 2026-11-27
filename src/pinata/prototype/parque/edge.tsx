// PROTOTYPE — the park's edges: its fence (a paper strip along the whole OSM polygon, 1.8 m) and Zona Oriente behind a
// green restoration fence (2.4 m; kept free for later). The avenues round and through it are drawn by the ground's own
// shader now, from their distance field (groundMaterial.ts), which covers the map rectangle only: past it, in the city
// ring, they stay flat grey paper strips, cut off at the rectangle's edge. The walkable main body stops at the tail cut
// too, where there's no fence yet (the look rounds can add a hedge).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ParkData } from './data/types'
import type { Rect, XZ } from './geo'
import type { Height } from './height'
import { ribbon, strip } from './shapes'

/** the pieces of a line outside a rectangle (each segment clipped against it, Liang–Barsky) */
export function outside(line: XZ[], r: Rect): XZ[][] {
  const runs: XZ[][] = []
  let run: XZ[] = []
  const at = (a: XZ, b: XZ, t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const end = () => {
    if (run.length > 1) runs.push(run)
    run = []
  }
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1]!
    const b = line[k]!
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    // the part of the segment inside: t in [t0, t1]
    let t0 = 0
    let t1 = 1
    for (const [p, q] of [
      [-dx, a[0] - r.x0],
      [dx, r.x1 - a[0]],
      [-dz, a[1] - r.z0],
      [dz, r.z1 - a[1]],
    ] as const) {
      if (p === 0) {
        if (q < 0) t0 = 1
      } else if (p < 0) t0 = Math.max(t0, q / p)
      else t1 = Math.min(t1, q / p)
    }
    if (t0 >= t1) {
      // all outside
      if (!run.length) run.push(a)
      run.push(b)
      continue
    }
    if (t0 > 0) {
      if (!run.length) run.push(a)
      run.push(at(a, b, t0))
    }
    end()
    if (t1 < 1) run.push(at(a, b, t1), b)
  }
  end()
  return runs
}

export function Edge({ park, height }: { park: ParkData; height: Height }) {
  const { fence, oriente, roads } = useMemo(() => {
    const roadGeos = park.roads.flatMap((r) => outside(r.line, park.map).map((l) => strip(l, r.width, height)))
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
