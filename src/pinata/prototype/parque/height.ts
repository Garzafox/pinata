// PROTOTYPE — the park's ground height. At the plot's edge it's exactly the jardín's hills (so the plot's heightfield,
// the collar and the grass meet it without a seam); within 20 m past the edge it eases into a gentle roll (Fundidora is a
// flat river terrace: never more than ~0.65 m, never below 0); where the ground map says water (its shore distance
// < 0) it's flat at the water line, the water's own surface (the ground's shader paints the water there, by the same
// map: groundMaterial.ts), and outside it the bank eases down to meet it over BANK metres, never below it.
// Under a landmark placed in the park (../edificios/landmarks.ts) it's a flat pad at the roll's height at its centre
// (`padFor`), easing back into the roll round it, so its plazas meet the lawn cleanly.
import * as THREE from 'three'
import { PLOT, WATER, hills, noise } from '../jardin/terrain'

export type Height = (x: number, z: number) => number
export type Normal = (x: number, z: number, out: THREE.Vector3, e?: number) => THREE.Vector3

/** how far from the water's edge the bank eases down to the water line (m) */
export const BANK = 1.5

export const gentle = (x: number, z: number) => noise(x * 0.02 + 11, z * 0.02) * 0.5 + noise(x * 0.07, z * 0.07 + 4) * 0.15

/** a flat pad: a rectangle (world x, z) at height y, easing into the ground over `ease` m round it */
export interface Pad {
  x0: number
  z0: number
  x1: number
  z1: number
  y: number
  ease: number
}

/** a pad over a rectangle, at the gentle roll's height at its centre */
export function padFor(x0: number, z0: number, x1: number, z1: number, ease = 18): Pad {
  return { x0, z0, x1, z1, y: gentle((x0 + x1) / 2, (z0 + z1) / 2), ease }
}

/** `shore(x, z)`: the signed distance to the nearest shore (m, < 0 in the water: the ground map's `shore`); `pads`:
 * flat pads under landmarks */
export function heightFn(shore: Height, pads: readonly Pad[] = []): Height {
  return (x, z) => {
    const d = shore(x, z)
    if (d <= 0) return WATER
    const past = Math.max(Math.abs(x), Math.abs(z)) - PLOT / 2
    const k = THREE.MathUtils.smoothstep(past, 4, 20)
    let base = k < 1 ? hills(x, z) * (1 - k) + gentle(x, z) * k : gentle(x, z)
    // each pad pulls with weight w / (1 − w) (w its ease, 1 on its rectangle): alone, the same ease as a plain blend;
    // where two landmarks' eases meet (Nave Lewis's west tip in the Arena's), each stays exactly flat on its own
    // rectangle and the ground between blends smoothly, rather than the later pad tilting the earlier one's plazas
    let sw = 0
    let sy = 0
    for (const p of pads) {
      // past its rectangle grown by its ease a pad can't reach, so the hypot is skipped (the margin keeps this reject
      // strictly outside the `d >= ease` cut below: it can only skip less than that cut, never more)
      const r = p.ease + 1e-3
      if (x < p.x0 - r || x > p.x1 + r || z < p.z0 - r || z > p.z1 + r) continue
      const d = Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1))
      if (d >= p.ease) continue
      const w = 1 - THREE.MathUtils.smoothstep(d, 0, p.ease)
      const W = w / Math.max(1 - w, 1e-6)
      sw += W
      sy += W * p.y
    }
    if (sw) base = (base + sy) / (1 + sw)
    // (the roll is never below 0, so the bank only ever rises from the water)
    return d >= BANK ? base : WATER + (base - WATER) * THREE.MathUtils.smoothstep(d, 0, BANK)
  }
}

/** the height's normal (central differences over e) */
export function normalFn(height: Height): Normal {
  return (x, z, out, e = 0.5) => out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize()
}

/** the park's ground as drawn: the map's height (the GPU draws the same half floats), except within 31 m of the plot's
 * centre, where the jardín's hills ease out (the collar and the plot are CPU meshes on the exact function) */
export function parkHeight(map: { heightAt: Height }, exact: Height): Height {
  return (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 31 ? exact(x, z) : map.heightAt(x, z))
}
