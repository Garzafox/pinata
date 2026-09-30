// PROTOTYPE — what a piñata wants to do, and the one interface every way of deciding it sits behind (the strategy
// pattern; docs/pinata-logic-and-behaviour.md, decision 1). Utility scoring (utility.ts) is the default; a plain state
// machine (fsm.ts) runs on the same senses and the same body, switched live from the debug panel, so the two can be
// compared by feel. A behaviour tree would be one more Brain.
import type { Senses } from './senses.ts'
import type { Temperament } from './stats.ts'
import { clamp01 } from './stats.ts'

export const INTENTS = ['wander', 'graze', 'watch', 'approach', 'flee', 'confront'] as const
export type Intent = (typeof INTENTS)[number]
export type Scores = Record<Intent, number>

export interface Decision {
  intent: Intent
  /** each intent's score, for the panel (null for brains that don't score) */
  scores: Scores | null
  /** why, in a few words, for the panel's log */
  reason: string
}

export interface BrainInput {
  senses: Senses
  temperament: Temperament
  /** what it's doing now */
  current: Intent
  /** s it has been doing it */
  inFor: number
}

export type BrainKey = 'utility' | 'fsm'

export interface Brain {
  readonly key: BrainKey
  decide(input: BrainInput): Decision
}

/** how threatening the moment feels (0–1), shared by every brain: the gardener near and coming at it (less the more
 *  it trusts them), a bat in their hand, a recent hit, and its herd's alarm */
export function threatOf(s: Senses): number {
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const coming = clamp01(s.closing / 3)
  const hurt = s.sinceHurt < 10 ? 1 - s.sinceHurt / 10 : 0
  const bat = s.held === 'bat' ? 0.25 * near : 0
  return clamp01(near * (0.35 + 0.65 * coming) * (1 - s.trust) + bat + hurt + s.panic * 0.8)
}
