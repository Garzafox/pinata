// PROTOTYPE — the utility brain: every intent scored from the piñata's temperament and senses, the best one wins. The
// current intent gets a small bonus and is held for a moment (so it doesn't flicker between two close scores), except
// that fleeing and confronting may interrupt anything.
import { type Brain, type Intent, INTENTS, type Scores, threatOf } from './brain.ts'
import type { Senses } from './senses.ts'
import type { Temperament } from './stats.ts'
import { clamp01 } from './stats.ts'

/** the current intent's bonus */
export const COMMIT = 0.08
/** s an intent is held before a calmer one may replace it */
export const DWELL = 1.5
/** s a calm intent runs before it starts to bore, scaled per piñata by 1.5 − curiosity: curious ones tire sooner */
export const BORED = 5
/** s over which boredom grows to full */
export const BORED_OVER = 6
/** how much full boredom takes off the current calm intent's score */
export const BOREDOM = 0.2
const URGENT: readonly Intent[] = ['flee', 'confront']
const CALM: readonly Intent[] = ['graze', 'wander']

export function score(s: Senses, t: Temperament): Scores {
  const threat = threatOf(s)
  const calm = 1 - threat
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const food = Math.max(s.held === 'food' ? near : 0, s.ground)
  return {
    flee: threat * (1 - t.boldness) * (0.7 + 0.3 * (1 - s.health)) + s.panic * t.sociability * 0.5,
    confront: (threat * t.aggression * t.boldness + (s.intruding ? 0.6 * t.aggression : 0)) * s.health,
    watch: s.noticed ? (0.25 + 0.35 * t.vigilance) * calm : 0,
    approach: (food * t.appetite * 1.2 + (s.noticed ? 0.45 * t.curiosity : 0)) * (1 - threat * (1 - t.boldness)),
    graze: 0.3 * t.appetite * calm * (s.noticed ? 0.6 : 1),
    wander: 0.2 * calm,
  }
}

function reasonFor(i: Intent, s: Senses, t: Temperament): string {
  const threat = threatOf(s).toFixed(2)
  switch (i) {
    case 'flee':
      return s.panic > 0.3 && !s.noticed ? `its herd panicked (${s.panic.toFixed(2)})` : `threat ${threat}, boldness ${t.boldness.toFixed(2)}`
    case 'confront':
      return s.intruding ? 'you are in its territory' : `threat ${threat}, aggression ${t.aggression.toFixed(2)}`
    case 'approach': {
      const foodTerm = Math.max(s.held === 'food' && s.noticed ? clamp01(1 - s.dist / s.range) : 0, s.ground) * t.appetite * 1.2
      const curiosityTerm = s.noticed ? 0.45 * t.curiosity : 0
      if (foodTerm < curiosityTerm) return `curious (${t.curiosity.toFixed(2)})`
      return s.ground > (s.held === 'food' && s.noticed ? clamp01(1 - s.dist / s.range) : 0) ? `food on the ground, appetite ${t.appetite.toFixed(2)}` : `food in your hand, appetite ${t.appetite.toFixed(2)}`
    }
    case 'watch':
      return `noticed you at ${s.dist.toFixed(0)} m`
    case 'graze':
      return 'calm and hungry'
    case 'wander':
      return 'nothing going on'
  }
}

export const utilityBrain: Brain = {
  key: 'utility',
  decide({ senses, temperament, current, inFor }) {
    const scores = score(senses, temperament)
    const bored = CALM.includes(current) ? BOREDOM * clamp01((inFor - BORED * (1.5 - temperament.curiosity)) / BORED_OVER) : 0
    const judged = (i: Intent) => scores[i] + (i === current ? COMMIT - bored : 0)
    let best: Intent = current
    for (const i of INTENTS) if (judged(i) > judged(best)) best = i
    if (best !== current && inFor < DWELL && !URGENT.includes(best)) best = current
    return { intent: best, scores, reason: reasonFor(best, senses, temperament) }
  },
}
