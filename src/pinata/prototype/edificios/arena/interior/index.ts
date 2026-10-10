// PROTOTYPE — Arena Monterrey's interior (docs/reference/places/fundidora/arena-interior.md), on the stage at
// /prototype/edificios?b=arena&inside=1: the ~17,600-seat bowl under the barrel vault, its floor set for the game's card
// PvP arena (Fuerza Regia's court with the card-battle dais and table at centre court, the concert stage at the east
// end), the suites' ring, the Balcón, the centre-hung video cube, and the concourse round it all with its stands.
// The parts and spots are ./blueprint.ts, the build ./build.ts.
import type { BuildingInterior } from '../../interior/types'
import { N, P, YAW_U } from '../info'
import { PARTS, PISO, SPOTS, U0, UIW, V0 } from './blueprint'
import { buildInterior } from './build'

const [cx, cz] = P(U0, V0)

export default {
  name: 'Arena Monterrey',
  blurb: 'The bowl under the vault: Fuerza Regia’s court with the card-duel table at centre court, the suites’ ring, the Balcón, the video cube, the concourse’s stands',
  parts: PARTS,
  // just inside the west glass, on the plaza's middle line, facing down the event tunnel to centre court
  spawn: { at: N(UIW + 2.2, PISO, V0 + 1.5), yaw: YAW_U },
  views: {
    close: { cam: N(UIW + 1.2, 1.7, V0 + 0.6), target: N(U0 - 10, 3.2, V0) },
    mid: { cam: N(U0 - 24, 11.5, V0 - 31), target: N(U0 + 4, 1.5, V0 + 3) },
    far: { cam: N(U0 - 105, 105, V0 - 95), target: N(U0, 0, V0) },
    drone: { cam: [cx, 250, cz + 0.01], target: [cx, 0, cz] },
  },
  spots: SPOTS,
  build: buildInterior,
} satisfies BuildingInterior
