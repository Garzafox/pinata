// PROTOTYPE — the picked string lights (./bulbs.ts: C, Copa encendida, or B, Farolitos, with ?bulbs=B) on the park's
// string-lit trees (./lights.ts: the trees at the Santa Lucía arrival): each tree's bulbs sampled on its own kind's full
// garden tree (seeded by the tree, so no two match), carried to where the tree stands (treePlace.ts, the same matrix the
// full trees and impostors use), all in one Points layer drawn at every distance, depth-tested against full trees and
// impostors alike. Their crowns' warm glow is the light map's A channel (./useParkNight.ts). The park's trees can't be
// chopped yet (groundMap.setTree has no caller), so the bulbs never need hiding.
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { ParkData } from '../data/types'
import type { Height } from '../height'
import type { KindLevels } from '../treeLevels'
import { placeTrees } from '../treePlace'
import { BULB_LOOKS, type BulbKey, type Bulbs, bulbPoints, gateByDay, mergeBulbs, sampleBulbs } from './bulbs'
import { NOCHE } from './material'
import { type ParkLight, STRENGTH } from './noche'
import { useBulbScale } from './useBulbScale'

export function StringBulbs({ lights, park, height, kinds, look }: { lights: readonly ParkLight[]; park: ParkData; height: Height; kinds: KindLevels[] | null; look: BulbKey }) {
  const L = BULB_LOOKS[look]
  const points = useMemo(() => {
    const strings = lights.filter((l) => l.kind === 'string' && l.tree !== undefined)
    if (!kinds || !strings.length) return null
    const placed = placeTrees(park, height, kinds)
    const parts: Bulbs[] = []
    const on: number[] = []
    const m = new THREE.Matrix4()
    const v = new THREE.Vector3()
    for (const l of strings) {
      const t = l.tree!
      const b = sampleBulbs(kinds[placed.kind[t]!]!.levels[0], L, 101 + t)
      m.fromArray(placed.mats, t * 16)
      for (let i = 0; i < b.count; i++) {
        v.fromArray(b.positions, i * 3).applyMatrix4(m).toArray(b.positions, i * 3)
        on.push(l.on)
      }
      parts.push(b)
    }
    return bulbPoints(mergeBulbs(parts), L, Float32Array.from(on))
  }, [lights, park, height, kinds, L])
  useEffect(() => {
    NOCHE.uniforms.uNocheK.value.w = L.glow
    return () => {
      NOCHE.uniforms.uNocheK.value.w = STRENGTH.string
      if (points) (points.geometry.dispose(), (points.material as THREE.Material).dispose())
    }
  }, [points, L])
  useBulbScale(points)
  // (by day every bulb is size 0: not drawn until the cascade is near)
  const gate = useMemo(() => (points ? gateByDay(points) : null), [points])
  useFrame(() => gate?.())
  return points ? <primitive object={points} /> : null
}
