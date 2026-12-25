// PROTOTYPE — the gardener's side of a fight (docs/pinata-logic-and-behaviour.md, part 3: decisions 89, 94, 99, 102,
// 103, 110, 113 and 114): the bat, the candy lying about, and what a swing does to what it meets. A wild piñata is hurt
// (fauna/sim.ts `hit`: dazed at its line, burst at zero, its candy spilled where it stood and the win's experience
// earned); a resident is beaten (an unhappy day, its boldness down; the third in a day folds it into its card to rest
// until tomorrow); the day's visitor flees the garden. Every hit starts a hit-stop. Walking over candy picks it up.
// Piñatas also hit the gardener (decisions 18, 90, 100 and 106; ./guard.ts). A hit takes hearts, pushes the gardener back
// and drops one food from the hand. A dodge prevents the hit. With no hearts, the gardener faints and drops the full stack
// from the hand, but never the bat. After FAINT_FOR s, the page moves the gardener to the garden, one game hour later.
// The gardener then has all hearts. A dodge ends the recovery of a swing, but not its wind-up or its strike.
// Pure: the page finds what the bat meets (./bat.ts sweptHits), moves the gardener and draws the rest.
import { PINATAS, type PinataKey } from '../fauna/pinatas.ts'
import { HIT_STOP, WOOD, candyOf } from '../fauna/hurt.ts'
import type { Rng } from '../fauna/rng.ts'
import type { FaunaSim, Strike } from '../fauna/sim.ts'
import { Bat } from './bat.ts'
import { Candies } from './candies.ts'
import { type GardenLife, beaten } from './dwellers.ts'
import { Guard, type Hurt, heartsFor } from './guard.ts'
import { type ItemKey, isFood, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
import type { Partida } from './partida.ts'
import type { Pickups } from './pickups.ts'

/** the time from the faint until the gardener wakes at the garden (s) */
export const FAINT_FOR = 2.6

const hearts = (n: number) => `${Math.round(n * 100) / 100}`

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
  /** where a resident or the visitor is (by card id; the visitor as null), if it's drawn */
  where: (id: number | null) => { x: number; z: number } | null
  /** the visitor was hit: it leaves the garden */
  shoo: () => void
  walkable: (x: number, z: number) => boolean
  say: (text: string) => void
  xp: (why: XpWhy) => void
  r: Rng
  /** `hand` returns the item in the hand. `letGo` updates the hand after a change to the bag */
  hand?: () => ItemKey | null
  letGo?: () => void
  /** receives the stack that the gardener drops in a faint */
  pickups?: Pickups
}

export class Fight {
  readonly game: FightGame
  readonly bat = new Bat()
  readonly candies = new Candies()
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0
  readonly guard: Guard
  /** the time since the faint (s), or null while the gardener is up */
  down: number | null = null

  constructor(game: FightGame) {
    this.game = game
    this.guard = new Guard(heartsFor(game.partida.progress.level), game.partida.hearts ?? undefined)
  }

  /** starts a dodge and ends the recovery of a swing. Returns false while the gardener is down, in the wind-up or the
   * strike of a swing, or in the cooldown */
  dodge(): boolean {
    if (this.down !== null || (this.bat.phase === 'swing' && !this.bat.recovering) || !this.guard.dodge()) return false
    this.bat.cancel()
    return true
  }

  /** applies a hit (fauna/sim.ts onStrike) to the gardener at `at`. Returns the result and the push (m), or null for no
   * push */
  struck(s: Strike, at: { x: number; z: number }): { what: Hurt; knock: { x: number; z: number } | null } {
    if (this.down !== null) return { what: 'safe', knock: null }
    const what = this.guard.hurt(s.power)
    if (what === 'safe') return { what, knock: null }
    const d = Math.hypot(at.x - s.from.x, at.z - s.from.z)
    const u = d > 1e-6 ? { x: (at.x - s.from.x) / d, z: (at.z - s.from.z) / d } : { x: 1, z: 0 }
    const knock = { x: u.x * s.knock, z: u.z * s.knock }
    if (what === 'faint') {
      this.faint(at)
      return { what, knock }
    }
    const { partida, sim } = this.game
    const hand = this.game.hand?.()
    if (hand && isFood(hand) && takeItem(partida.bag, hand)) {
      sim.place(hand, at.x + u.x * 0.4, at.z + u.z * 0.4, 1)
      this.game.letGo?.()
    }
    this.game.say(`${PINATAS[s.kind].name}: −${hearts(s.power)} ♥`)
    return { what, knock }
  }

  private faint(at: { x: number; z: number }) {
    const { partida, sim, pickups } = this.game
    this.down = 0
    sim.down = true
    this.bat.cancel()
    const hand = this.game.hand?.()
    if (hand && hand !== 'bate' && partida.bag[hand] > 0 && pickups) {
      pickups.drop(hand, partida.bag[hand], at.x, at.z)
      partida.bag[hand] = 0
      this.game.letGo?.()
    }
    this.game.say('You fainted…')
  }

  /** advances the faint by `dt` s. Returns true when the page must move the gardener to the garden and call `wake` */
  fainting(dt: number): boolean {
    if (this.down === null) return false
    this.down += dt
    return this.down >= FAINT_FOR
  }

  /** ends the faint: all hearts come back, and the piñatas can attack again */
  wake() {
    this.down = null
    this.game.sim.down = false
    this.guard.revive()
    this.game.say('You woke up in your garden, an hour later')
  }

  /** gives hearts back for `hours` game hours, but not while the gardener is down */
  byTheHour(hours: number) {
    if (this.down === null) this.guard.tick(0, hours)
  }

  /** the bat meets `t` (once a swing: the page keeps to bat.hit); what it did, or null if it's gone */
  strike(t: Target): Struck | null {
    const g = this.game
    const key = t.kind === 'visitor' ? 'v' : `${t.kind[0]}:${t.id}`
    if (this.bat.hit.has(key)) return null
    if (t.kind === 'wild') {
      const r = g.sim.hit(t.id, WOOD)
      this.bat.hit.add(key)
      if (!r) return null
      if (r.kind === 'dazed') this.bat.dropQueuedPress()
      this.stop = HIT_STOP
      const name = PINATAS[r.wild].name
      if (r.kind === 'burst') {
        const n = candyOf(r.wild, r.level, g.r)
        this.candies.spill(r.x, r.z, n, g.sim.now, g.r, g.walkable)
        g.say(`¡${name} reventó! ${n} dulce${n === 1 ? '' : 's'}`)
        g.xp('fightWin')
      } else if (r.kind === 'dazed') g.say(g.partida.bag.carta > 0 ? `${name} is dazed: a card catches it now` : `${name} is dazed, but you have no blank card`)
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
    this.guard.tick(dt)
    if (this.stop > 0) this.stop = Math.max(0, this.stop - dt)
    else this.bat.tick(dt)
    if (this.down !== null) return 0
    const n = this.candies.pickUp(x, z, this.game.sim.now)
    if (n) {
      this.game.partida.candy += n
      this.game.say(`+${n} dulce${n === 1 ? '' : 's'}`)
    }
    return n
  }
}
