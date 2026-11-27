// PROTOTYPE — the gardener's side of a fight (docs/pinata-logic-and-behaviour.md, part 3: decisions 89, 94, 99, 102,
// 103, 110, 113 and 114): the bat, the candy lying about, and what a swing does to what it meets. A wild piñata is hurt
// (fauna/sim.ts `hit`: dazed at its line, burst at zero, its candy spilled where it stood and the win's experience
// earned); a resident is beaten (an unhappy day, its boldness down; the third in a day folds it into its card to rest
// until tomorrow); the day's visitor flees the garden. Every hit starts a hit-stop. Walking over candy picks it up.
// Pure: the page finds what the bat meets (./bat.ts sweptHits) and draws the rest.
import { PINATAS, type PinataKey } from '../fauna/pinatas.ts'
import { HIT_STOP, candyOf } from '../fauna/hurt.ts'
import type { Rng } from '../fauna/rng.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { Bat } from './bat.ts'
import { Candies } from './candies.ts'
import { type GardenLife, beaten } from './dwellers.ts'
import type { XpWhy } from './levels.ts'
import type { Partida } from './partida.ts'

/** what the bat met: a wild piñata, a resident (by its card's id), or the day's visitor */
export type Target = { kind: 'wild'; id: number } | { kind: 'resident'; id: number } | { kind: 'visitor' }

/** what a strike did, for the page to show: where, to which kind */
export interface Struck {
  what: 'hit' | 'dazed' | 'burst' | 'beaten' | 'folded' | 'fled'
  kind: PinataKey
  x: number
  z: number
}

export interface FightGame {
  sim: FaunaSim
  partida: Partida
  life: GardenLife
  /** where the gardener stands (a smash knocks away from there) */
  at: () => { x: number; z: number }
  /** where a resident or the visitor is (by card id; the visitor as null), if it's drawn */
  where: (id: number | null) => { x: number; z: number } | null
  /** the visitor was hit: it leaves the garden */
  shoo: () => void
  walkable: (x: number, z: number) => boolean
  say: (text: string) => void
  xp: (why: XpWhy) => void
  r: Rng
}

export class Fight {
  readonly game: FightGame
  readonly bat = new Bat()
  readonly candies = new Candies()
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0

  constructor(game: FightGame) {
    this.game = game
  }

  /** the bat meets `t` (once a swing: the page keeps to bat.hit); what it did, or null if it's gone */
  strike(t: Target): Struck | null {
    const g = this.game
    const key = t.kind === 'visitor' ? 'v' : `${t.kind[0]}:${t.id}`
    if (this.bat.hit.has(key)) return null
    if (t.kind === 'wild') {
      const r = g.sim.hit(t.id, this.bat.power(), { smash: this.bat.kind === 'smash', from: g.at() })
      if (!r) return null
      this.bat.hit.add(key)
      this.stop = HIT_STOP
      const name = PINATAS[r.wild].name
      if (r.kind === 'burst') {
        const n = candyOf(r.wild, r.level, g.r)
        this.candies.spill(r.x, r.z, n, g.sim.now, g.r, g.walkable)
        g.say(`¡${name} reventó! ${n} dulce${n === 1 ? '' : 's'}`)
        g.xp('fightWin')
      } else if (r.kind === 'dazed') g.say(`${name} is dazed: a card catches it now (R throws one, E up close)`)
      return { what: r.kind, kind: r.wild, x: r.x, z: r.z }
    }
    if (t.kind === 'visitor') {
      const v = g.life.visit
      const at = g.where(null)
      if (!v || !at) return null
      this.bat.hit.add(key)
      this.stop = HIT_STOP
      g.shoo()
      g.say(`${PINATAS[v.kind].name} fled the garden`)
      return { what: 'fled', kind: v.kind, ...at }
    }
    const at = g.where(t.id)
    if (!at || !g.life.has(t.id)) return null
    this.bat.hit.add(key)
    this.stop = HIT_STOP
    const b = g.life.beat(t.id)
    if (!b) return null
    const card = g.partida.deck.find((c) => c.id === t.id)
    if (card) beaten(card)
    const name = card?.name ?? PINATAS[b.resident.kind].name
    if (b.folded) {
      if (card) card.rest = g.partida.day + 1
      g.say(`${name} folded back into its card: it rests until tomorrow`)
    } else g.say(`${name} is hurt`)
    return { what: b.folded ? 'folded' : 'beaten', kind: b.resident.kind, ...at }
  }

  /** once a frame: the hit-stop runs out, the bat's clock moves on (not during the hit-stop), and the gardener at (x, z)
   * picks up the candy in reach (how many: added to the gardener's candy) */
  tick(dt: number, x: number, z: number): number {
    if (this.stop > 0) this.stop = Math.max(0, this.stop - dt)
    else this.bat.tick(dt)
    const n = this.candies.pickUp(x, z, this.game.sim.now)
    if (n) {
      this.game.partida.candy += n
      this.game.say(`+${n} dulce${n === 1 ? '' : 's'}`)
    }
    return n
  }
}
