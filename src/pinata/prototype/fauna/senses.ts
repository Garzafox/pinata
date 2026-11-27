// PROTOTYPE — what a piñata notices (docs/pinata-logic-and-behaviour.md, decision 7): how far the gardener is, how fast
// they're coming, what they hold, and its own kind panicking. Perception is a strategy (the Perception interface), so a
// sight cone or sneaking can replace the all-round sense later without touching the brains.
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'

export type Held = 'nothing' | 'food' | 'bat'

/** the gardener as the piñatas see them */
export interface Gardener {
  x: number
  z: number
  /** velocity (m/s) */
  vx: number
  vz: number
  held: Held
}

/** what one piñata perceives this moment */
export interface Senses {
  /** m to the gardener */
  dist: number
  /** m/s the gardener closes on it (below 0: going away) */
  closing: number
  /** how far it notices the gardener from right now (m): its vigilance, and louder when the gardener runs */
  range: number
  noticed: boolean
  held: Held
  /** alarm from others nearby (0–1, herd.ts) */
  panic: number
  /** s since the gardener last hurt it (Infinity: never) */
  sinceHurt: number
  /** the gardener stands in the territory it defends */
  intruding: boolean
  /** its health as a share of its full health (0–1) */
  health: number
  /** how much it trusts the gardener (0–1: its trust out of 100) */
  trust: number
  /** food it likes lying on the ground: 1 at its feet, 0 at its range or none (the simulation fills it in) */
  ground: number
}

/** the piñata's side of perceiving */
export interface Self {
  x: number
  z: number
  genes: Genes
  /** whether it had noticed the gardener at its last look (it keeps them noticed a little further) */
  noticed: boolean
  panic: number
  sinceHurt: number
  home: { x: number; z: number }
  territory: number
  hp: number
  /** its trust in the gardener (0–100) */
  trust: number
}

export interface Perception {
  readonly key: string
  sense(self: Self, g: Gardener): Senses
}

/** the gardener's running pace (m/s, the jardín's gardener.tsx RUN; the park's sprint is heard as this, see sim.ts's
 *  pace): running is as loud as it gets */
export const RUN = 4.2
/** once noticed, the gardener stays noticed out to this many times the range */
export const KEEP = 1.6

/** notices all round, at a range set by its vigilance (8–30 m), 55% of that when the gardener stands still */
export const allRound: Perception = {
  key: 'all-round',
  sense(self, g) {
    const dx = self.x - g.x
    const dz = self.z - g.z
    const dist = Math.hypot(dx, dz)
    const closing = dist > 1e-6 ? (g.vx * dx + g.vz * dz) / dist : 0
    const loud = clamp01(Math.hypot(g.vx, g.vz) / RUN)
    const range = (8 + 22 * self.genes.temperament.vigilance) * (0.55 + 0.45 * loud)
    const noticed = dist < range || (self.noticed && dist < range * KEEP)
    const intruding = self.territory > 0 && Math.hypot(g.x - self.home.x, g.z - self.home.z) < self.territory
    return {
      dist,
      closing,
      range,
      noticed,
      held: g.held,
      panic: self.panic,
      sinceHurt: self.sinceHurt,
      intruding,
      health: clamp01(self.hp / self.genes.body.health),
      trust: clamp01(self.trust / 100),
      ground: 0,
    }
  },
}
