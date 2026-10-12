// PROTOTYPE — the park's night lights in the park (./lights.ts placeLights, fed the park's own ground, landmarks and
// garden plot), the lamps as solid circles for the walkers, and the light map (./noche.ts paintLights over the ground's
// rectangle) handed to every material through ./material.ts.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { inPlot } from '../../jardin/terrain'
import type { Circle } from '../../mundo/collide'
import type { ParkData } from '../data/types'
import type { Rect } from '../geo'
import type { GroundMap } from '../groundMap'
import type { Height } from '../height'
import type { ParkLandmark } from '../load'
import { placeLights } from './lights'
import { clearNoche, setNocheHeight, setNocheMap } from './material'
import { paintLights, type ParkLight } from './noche'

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

/** the light map: every light painted at 2 m a texel over the ground map's rectangle (RGBA8, no mips), and the ground's
 * height texture for "how high over the ground" (both handed to every material through NOCHE) */
export function useParkLightMap(lights: readonly ParkLight[], rect: Rect, ground: GroundMap) {
  useEffect(() => {
    const cell = 2
    const grid = { x0: rect.x0, z0: rect.z0, cell, w: Math.ceil((rect.x1 - rect.x0) / cell), h: Math.ceil((rect.z1 - rect.z0) / cell) }
    const t0 = performance.now()
    const tex = new THREE.DataTexture(paintLights(lights, grid), grid.w, grid.h, THREE.RGBAFormat, THREE.UnsignedByteType)
    tex.magFilter = tex.minFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    setNocheMap(tex, { x0: grid.x0, z0: grid.z0, w: grid.w * cell, h: grid.h * cell })
    const g = ground.hgrid
    setNocheHeight(ground.textures.height, { x0: g.x0, z0: g.z0, w: g.w * g.cell, h: g.h * g.cell })
    if (import.meta.env.DEV) console.info(`park night: light map ${grid.w}×${grid.h} painted in ${Math.round(performance.now() - t0)} ms`)
    return () => {
      clearNoche()
      tex.dispose()
    }
  }, [lights, rect, ground])
}
