// PROTOTYPE — Papalote's interior: the naves' own frames. Both naves run at bearing 108.5° (../info.ts ALONG), so each is
// laid out in local coordinates: `a` along the nave (metres from its centre, + toward its east gable, the logo's end),
// `s` across it (+ south-south-west, ../info.ts ACROSS), y up. The museum nave is OSM 431291254 (34.5 × 13.6 m, the logo
// gable east), the IMAX nave OSM 431291252 (52.9 × 13.5 m); their centres and sizes are the exterior blueprint's
// (../blueprint.ts NAVES). A nave's local frame (a, y, s) is right-handed (ALONG × up = ACROSS), so local geometry
// built with x = a and z = s goes into the building's frame by a turn of yawX(ALONG) about y and the centre's offset.
import * as THREE from 'three'
import type { V2, V3 } from '../../kit/parts'
import { ACROSS, ALONG, park, uv, yawX } from '../info'

export type NaveKey = 'museo' | 'imax'

/** each nave: its centre (the building's frame), half its length (a) and width (s), its eaves; and the interior's inner
 *  faces (the walls are inset: their outer faces 0.3 m or more inside the brick), its ceiling's underside */
export const NAVE: Record<NaveKey, { c: V2; halfL: number; halfW: number; eaves: number; inL: number; inW: number; ceil: number }> = {
  // the logo nave: eaves 6.8 m; the walls' inner faces at a ±16.75 and s ±6.25, the ceiling at 6.45 (the brick's walls
  // are drawn at ±17.25 and ±6.8)
  museo: { c: park(-3.1, 477.3), halfL: 17.25, halfW: 6.8, eaves: 6.8, inL: 16.75, inW: 6.25, ceil: 6.45 },
  // the IMAX nave: eaves 8 m; the walls' inner faces at a ±25.95 and s ±6.2 (their outer faces 0.3 and 0.35 m inside the
  // brick at ±26.45 and ±6.75), the ceiling at 7.8
  imax: { c: uv(0, 0), halfL: 26.45, halfW: 6.75, eaves: 8, inL: 25.95, inW: 6.2, ceil: 7.8 },
}

/** the walls' thickness: their middle line is WALL/2 outside the inner face */
export const WALL = 0.2
/** every floor's top (the exterior's plaza is at 0.1: the interior's floors stand 7 cm over it) */
export const FLOOR = 0.17

/** the turn that takes a nave's local x (a) onto ALONG */
export const YAW = yawX(ALONG)
export const A3: V3 = [ALONG[0], 0, ALONG[1]]
export const S3: V3 = [ACROSS[0], 0, ACROSS[1]]

/** a nave's local point (a along, y up, s across) in the building's frame */
export const P = (n: NaveKey, a: number, y: number, s: number): V3 => {
  const c = NAVE[n].c
  return [c[0] + a * ALONG[0] + s * ACROSS[0], y, c[1] + a * ALONG[1] + s * ACROSS[1]]
}
/** a nave's local plan point (a, s) in the building's frame */
export const P2 = (n: NaveKey, a: number, s: number): V2 => {
  const c = NAVE[n].c
  return [c[0] + a * ALONG[0] + s * ACROSS[0], c[1] + a * ALONG[1] + s * ACROSS[1]]
}
/** a rectangle a0…a1 × s0…s1 in a nave, as a plan outline */
export const rect = (n: NaveKey, a0: number, a1: number, s0: number, s1: number): V2[] => [P2(n, a0, s0), P2(n, a1, s0), P2(n, a1, s1), P2(n, a0, s1)]

/** a geometry built in a nave's local frame (x = a, y up, z = s), moved into the building's frame */
export function toNave(n: NaveKey, g: THREE.BufferGeometry) {
  const c = NAVE[n].c
  return g.rotateY(YAW).translate(c[0], 0, c[1])
}

/** the yaw (a sign's or a person's: 0 faces +z) that faces a nave's local direction: +a (east, toward the logo gable),
 *  −a, +s (south), −s (north) */
export const FACE = {
  east: Math.atan2(ALONG[0], ALONG[1]),
  west: Math.atan2(-ALONG[0], -ALONG[1]),
  south: Math.atan2(ACROSS[0], ACROSS[1]),
  north: Math.atan2(-ACROSS[0], -ACROSS[1]),
}
/** the yaw facing a local direction (da, ds) */
export const faceTo = (da: number, ds: number) => Math.atan2(da * ALONG[0] + ds * ACROSS[0], da * ALONG[1] + ds * ACROSS[1])
