// PROTOTYPE — the park's ground height. At the plot's edge it's exactly the jardín's hills (so the plot's heightfield,
// the collar and the grass meet it without a seam); within 20 m past the edge it eases into a gentle roll (Fundidora is a
// flat river terrace: never more than ~0.65 m, never below 0); and where the ground map says water, it sinks into a
// basin 1.4 m deep, well under the water line, with a sandy shore where it crosses it (the jardín's paper does that).
import * as THREE from 'three'
import { PLOT, hills, noise } from '../jardin/terrain'

export type Height = (x: number, z: number) => number
export type Normal = (x: number, z: number, out: THREE.Vector3, e?: number) => THREE.Vector3

const BASIN = 1.4

export const gentle = (x: number, z: number) => noise(x * 0.02 + 11, z * 0.02) * 0.5 + noise(x * 0.07, z * 0.07 + 4) * 0.15

/** `water(x, z)`: 0–1, how much of a place is water (the ground map's alpha) */
export function heightFn(water: Height): Height {
  return (x, z) => {
    const past = Math.max(Math.abs(x), Math.abs(z)) - PLOT / 2
    const k = THREE.MathUtils.smoothstep(past, 4, 20)
    const base = k < 1 ? hills(x, z) * (1 - k) + gentle(x, z) * k : gentle(x, z)
    return base - THREE.MathUtils.smoothstep(water(x, z), 0.15, 0.7) * BASIN
  }
}

/** the height's normal (central differences over e) */
export function normalFn(height: Height): Normal {
  return (x, z, out, e = 0.5) => out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize()
}
