// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: Mariposa's head, redone from scratch (the user
// didn't like the old one at all). Options on /prototype/gente?variant=mariposa&look=<key> (↑ / ↓ cycle them;
// view=options shows them side by side):
//   A · Papel     — a sweet round papier-mâché girl's face under a big tissue-paper monarch bow, pipe-cleaner antennae
//   B · Tallada   — a carved and painted wooden girl, like the Quijote family, monarch wings painted on a carved headband
//   C · Alebrije  — the head IS a monarch: a creature helmet-mask in Oaxacan alebrije paint, big round eyes, antennae
//   D · Antifaz   — a kid's own face (doll-like, matte) with a small monarch-wing eye-mask tied on, an antenna headband
// Each option is ./<key>.ts (build: everything on the head) and ./<key>.paint.ts (its materials). Node-safe here.
import type { Kit } from '../../../humano/body'
import { HEAD as A } from './a'
import { HEAD as B } from './b'
import { HEAD as C } from './c'
import { HEAD as D } from './d'

/** one head option: builds everything on the head (face, eyes, hair, antennae on the 'antR' / 'antL' bones) */
export interface MariposaHead {
  name: string
  build(K: Kit): void
}

export type HeadKey = 'A' | 'B' | 'C' | 'D'
export const HEAD_KEYS: HeadKey[] = ['A', 'B', 'C', 'D']
export const HEADS: Record<HeadKey, MariposaHead> = { A, B, C, D }
export const HEAD_NAMES: Record<HeadKey, string> = { A: A.name, B: B.name, C: C.name, D: D.name }
