// PROTOTYPE — the gardener's level and the wild piñatas' (docs/pinata-logic-and-behaviour.md, decisions 66, 73, 74, 80
// and 84). Experience comes from harvesting, taming, a resident's wants met for a day, catching, a visitor moving in,
// and (part 3) winning a fight; level n needs 100 × n more to reach n + 1. Each level lets one more garden kind be
// attracted, in ATTRACTS' order. A wild piñata's level comes from how far from the garden it lives and the gardener's
// level, give or take a few; each level adds a tenth to its body and takes 8% off the trust a bite gives. The tuning
// (WILD) is changed live from the panel. Pure.
import { ATTRACTS, type PinataKey } from '../fauna/pinatas.ts'
import type { Rng } from '../fauna/rng.ts'

/** experience for each deed (decision 84) */
export const XP = { harvest: 5, tame: 10, happyDay: 5, catch: 25, moveIn: 40, fightWin: 15 } as const
export type XpWhy = keyof typeof XP

/** the experience to go from level n to n + 1 */
export const toNext = (level: number) => 100 * level

/** a total of experience as a level, how far into it, and how much the level needs */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1
  let left = Math.max(0, Math.floor(xp))
  while (left >= toNext(level)) left -= toNext(level++)
  return { level, into: left, need: toNext(level) }
}

/** the garden kinds that may be attracted at a level: one more each level (decision 73) */
export const unlocked = (level: number): readonly PinataKey[] => ATTRACTS.slice(0, Math.max(0, level))

/** the wild level rule's tuning (decision 80): metres per level of distance, gardener levels per wild level, and the
 * random give or take */
export const WILD = { perDistance: 300, perGardener: 1, spread: 3 }

/** a wild piñata's level `dist` m from the garden, with the gardener at `gardener`: at least 1 */
export function wildLevel(dist: number, gardener: number, r: Rng): number {
  const base = 1 + Math.floor((gardener - 1) / WILD.perGardener) + Math.floor(dist / WILD.perDistance)
  return Math.max(1, base + Math.round((r() * 2 - 1) * WILD.spread))
}

/** the level of the ground `dist` m from the garden, without the gardener's level or chance (for what lies about) */
export const areaLevel = (dist: number) => 1 + Math.floor(dist / WILD.perDistance)

/** a level's body stats as a factor of level 1's (+10% a level), and its trust per bite (−8% a level, at least a fifth) */
export const bodyScale = (level: number) => 1 + 0.1 * (level - 1)
export const trustScale = (level: number) => Math.max(0.2, 1 - 0.08 * (level - 1))

/** the gardener's experience: gaining it says when a level is reached and which kind it lets come */
export class Progress {
  xp = 0

  get level() {
    return levelOf(this.xp).level
  }

  /** adds a deed's experience; the new level and the kind it unlocks, if a level was reached */
  gain(why: XpWhy, times = 1): { level: number; kind: PinataKey | null } | null {
    const before = this.level
    this.xp += XP[why] * times
    const after = this.level
    if (after === before) return null
    return { level: after, kind: unlocked(after)[after - 1] ?? null }
  }
}
