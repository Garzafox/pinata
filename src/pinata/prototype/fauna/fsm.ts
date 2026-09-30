// PROTOTYPE — the state-machine brain, for comparing by feel with the utility brain (decision 1): fixed rules in a fixed
// order, thresholds set by the temperament, and a little hysteresis so a fleeing piñata keeps running until it's safe.
import { type Brain, type Decision, type Intent, threatOf } from './brain.ts'

const say = (intent: Intent, reason: string): Decision => ({ intent, scores: null, reason })

export const fsmBrain: Brain = {
  key: 'fsm',
  decide({ senses: s, temperament: t, current, inFor }) {
    const threat = threatOf(s)
    if (s.intruding && t.aggression > 0.5 && s.health > 0.4) return say('confront', 'rule: territory')
    if (threat > 0.2 + 0.6 * t.boldness) {
      return t.aggression > 0.6 && s.health > 0.5 ? say('confront', 'rule: threatened and aggressive') : say('flee', 'rule: threatened')
    }
    if (current === 'flee' && threat > 0.1) return say('flee', 'rule: still wary')
    if (s.ground > 0 && t.appetite > 0.4) return say('approach', 'rule: food on the ground')
    if (s.noticed && s.held === 'food' && t.appetite > 0.4) return say('approach', 'rule: food')
    if (s.noticed) return say('watch', 'rule: noticed')
    if ((current === 'graze' || current === 'wander') && inFor < 4 + 4 * (current === 'graze' ? t.appetite : t.curiosity)) return say(current, 'rule: keep going')
    return current === 'graze' ? say('wander', 'rule: time to move') : say('graze', 'rule: time to eat')
  },
}
