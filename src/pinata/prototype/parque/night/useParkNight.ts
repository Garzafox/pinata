// PROTOTYPE — the park's night lights in the park (./lights.ts placeLights, fed the park's own ground, landmarks and
// garden plot) and the lamps as solid circles for the walkers.
import { useMemo } from 'react'
import { inPlot } from '../../jardin/terrain'
import type { Circle } from '../../mundo/collide'
import type { ParkData } from '../data/types'
import type { GroundMap } from '../groundMap'
import type { Height } from '../height'
import type { ParkLandmark } from '../load'
import { placeLights } from './lights'
import type { ParkLight } from './noche'

/** the landmarks whose forecourt trees are uplit */
const UPLIT = new Set(['horno3', 'naveLewis'])

export function useParkLights({ park, ground, height, landmarks }: { park: ParkData; ground: GroundMap; height: Height; landmarks: readonly ParkLandmark[] }): ParkLight[] {
  return useMemo(() => {
    const t0 = performance.now()
    const lights = placeLights({
      paths: park.paths,
      water: park.water,
      trees: park.trees,
      ground: height,
      blocked: (x, z) => !ground.walkable(x, z) || inPlot(x, z) || landmarks.some((l) => l.covers(x, z)),
      forecourts: landmarks.filter((l) => UPLIT.has(l.id)).flatMap((l) => l.zones.map((zn) => ({ x: zn.centre[0], z: zn.centre[1], radius: zn.radius }))),
    })
    if (import.meta.env.DEV) {
      const n = (k: string) => lights.filter((l) => l.kind === k).length
      console.info(`park night: ${n('path')} lamps, ${n('edge')} edge markers, ${n('string')} string trees, ${n('up')} uplit, placed in ${Math.round(performance.now() - t0)} ms`)
    }
    return lights
  }, [park, ground, height, landmarks])
}

/** the lamps' posts as solid circles (a path lamp's post, an edge marker's) */
export const lampCircles = (lights: readonly ParkLight[]): Circle[] =>
  lights.filter((l) => l.kind === 'path' || l.kind === 'edge').map((l) => ({ x: l.x, z: l.z, r: l.kind === 'path' ? 0.12 : 0.1 }))
