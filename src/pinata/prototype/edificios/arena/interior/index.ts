// PROTOTYPE — Arena Monterrey's interior (docs/reference/places/fundidora/arena-interior.md), on the stage at
// /prototype/edificios?b=arena&inside=1: the ~17,600-seat bowl under the barrel vault, its floor set for the game's card
// PvP arena (Fuerza Regia's court with the card-battle dais and table at centre court, the concert stage at the east
// end), the suites' ring, the Balcón, the centre-hung video cube, and the concourse round it all with its stands.
// The parts and spots are ./blueprint.ts, the build ./build.ts.
import type { BuildingInterior, InteriorBox } from '../../interior/types'
import { UGE, UGW } from '../blueprint'
import { HALL_U, HEIGHT, N, P, YAW_U } from '../info'
import { C_ARCH, DOORWAYS, DOOR_H, PARTS, PISO, SPOTS, U0, UIE, UIW, V0 } from './blueprint'
import { buildInterior } from './build'

const [cx, cz] = P(U0, V0)

// ── in the park (../../interior/park.ts, cut.ts) ────────────────────────────────────────────────────────────────
// The barrel vault is one shell over everything: the bowl and the concourse round it. The rooms are five boxes
// stepped under it like the arch's section, each between the glass end walls (0.05 m inside the exterior's glass) and
// reaching about 12 m over the roof above its outer edge, so the follow camera over the vault still counts as in.
// The widest stays inside v ±56.5, short of the vault's feet, so the kerb fences along them (v ±61) stay. The doors
// are the four glass doorways either side of the two fronts' Taquilla booths (./blueprint.ts DOORWAYS), each box on
// the threshold, through the exterior's glass line, as wide and tall as the doorway, standing 12 cm up so the plaza's
// paving under it keeps its collider.

/** the vault's outer surface over a plan point (the exterior's arch: ../blueprint.ts, 1.8 m over the soffit) */
const R_OUT = HEIGHT - C_ARCH
const roofOut = (d: number) => Math.sqrt(R_OUT * R_OUT - d * d) + C_ARCH
/** a box on the arena's plan rectangle u0…u1 × v0…v1, from y0 to y1 */
const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, yaw = YAW_U): InteriorBox => {
  const w = yaw === YAW_U ? [u1 - u0, v1 - v0] : [v1 - v0, u1 - u0]
  return { at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw, size: [w[0]!, y1 - y0, w[1]!] }
}
const ROOMS: InteriorBox[] = [56.5, 50, 38, 24, 10].map((d) => box(UIW - 0.25, UIE + 0.25, V0 - d, V0 + d, 0, Math.min(HEIGHT, roofOut(d)) + 12))
const DOORS: InteriorBox[] = DOORWAYS.map((d) => {
  const u = d.end === 'w' ? UGW : UGE
  return box(u - 1.2, u + 1.2, d.v[0], d.v[1], 0.12, 0.12 + DOOR_H, HALL_U)
})

export default {
  name: 'Arena Monterrey',
  blurb: 'The bowl under the vault: Fuerza Regia’s court with the card-duel table at centre court, the suites’ ring, the Balcón, the video cube, the concourse’s stands',
  parts: PARTS,
  rooms: ROOMS,
  doors: DOORS,
  // just inside the west front's south doors, facing in
  spawn: { at: N(UIW + 2.0, PISO, -6.85), yaw: YAW_U },
  views: {
    close: { cam: N(UIW + 0.9, 1.7, -8.2), target: N(UIW + 12, 3.4, 4) },
    mid: { cam: N(U0 - 24, 11.5, V0 - 31), target: N(U0 + 4, 1.5, V0 + 3) },
    far: { cam: N(U0 - 105, 105, V0 - 95), target: N(U0, 0, V0) },
    drone: { cam: [cx, 250, cz + 0.01], target: [cx, 0, cz] },
  },
  spots: SPOTS,
  build: buildInterior,
} satisfies BuildingInterior
