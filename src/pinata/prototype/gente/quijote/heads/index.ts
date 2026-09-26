// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: what should Don Quijote's head look like?
// Heads to pick from on /prototype/gente?variant=quijote&head=<key> (↑ / ↓ cycle them, view=heads shows all):
//   A · Gabriel      — the current head (in ../quijote.ts): a smooth animation head after the user's Ladybug_3D refs
//   B · Tallado      — a carved and painted folk figure (Guanajuato Quixote carvings): long planes, chisel facets
//   C · Doré         — the illustrated knight: a big curved-brim hat instead of the basin, a gaunt face, a wild beard
//   D · Caballero    — the film knight: a dented, weathered round morion helmet with cheek guards, a weary face
//   E · Piñata       — an oversized papier-mâché mask like the other gente masks, the mask as the character
// Each option lives in ./<key>.ts (build) and ./<key>.paint.ts (materials). Node-safe.
import type { QuijoteHead } from './types'
import { HEAD as B } from './b'
import { HEAD as C } from './c'
import { HEAD as D } from './d'
import { HEAD as E } from './e'

export type HeadKey = 'A' | 'B' | 'C' | 'D' | 'E'
export const HEAD_KEYS: HeadKey[] = ['A', 'B', 'C', 'D', 'E']

/** the options built outside ../quijote.ts (A is its own mask() + basin()) */
export const HEADS: Record<Exclude<HeadKey, 'A'>, QuijoteHead> = { B, C, D, E }

export const HEAD_NAMES: Record<HeadKey, string> = {
  A: 'Gabriel · smooth, basin',
  B: HEADS.B.name,
  C: HEADS.C.name,
  D: HEADS.D.name,
  E: HEADS.E.name,
}
