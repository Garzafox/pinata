// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: Mariposa's head, redone from scratch (the user
// didn't like the old one at all). Of four options they liked A and C and asked for variations of those (B · Tallada
// and D · Antifaz are in the history, commit 8a5be1b). Options on /prototype/gente?variant=mariposa&look=<key>
// (↑ / ↓ cycle them; view=options shows them side by side):
//   A1…A3 · a human girl's head (after VP's Leafos), natural skin, ears showing, no headgear  (./a.ts)
//   C1…C3 · the monarch alebrije creature mask, eyes closer, a shorter neck, a smaller ruff   (./c.ts)
// Each family is ./<a|c>.ts (build) and ./<a|c>.paint.ts (materials). Node-safe here.
import type { Kit } from '../../../humano/body'
import { A_HEADS } from './a'
import { C_HEADS } from './c'

/** one head option: builds everything on the head (face, eyes, hair, antennae on the 'antR' / 'antL' bones) */
export interface MariposaHead {
  name: string
  build(K: Kit): void
}

export type HeadKey = 'A1' | 'A2' | 'A3' | 'C1' | 'C2' | 'C3'
export const HEAD_KEYS: HeadKey[] = ['A1', 'A2', 'A3', 'C1', 'C2', 'C3']
export const HEADS: Record<HeadKey, MariposaHead> = { ...A_HEADS, ...C_HEADS }
export const HEAD_NAMES = Object.fromEntries(HEAD_KEYS.map((k) => [k, HEADS[k].name])) as Record<HeadKey, string>
