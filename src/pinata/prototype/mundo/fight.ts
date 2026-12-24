// PROTOTYPE — the gardener's side of a fight (docs/pinata-logic-and-behaviour.md, part 3: decisions 89, 94, 99, 102,
// 103, 110, 113 and 114): the bat, the candy lying about, and what a swing does to what it meets. A wild piñata is hurt
// (fauna/sim.ts `hit`: dazed at its line, burst at zero, its candy spilled where it stood and the win's experience
// earned); a resident is beaten (an unhappy day, its boldness down; the third in a day folds it into its card to rest
// until tomorrow); the day's visitor flees the garden. Every hit starts a hit-stop. Walking over candy picks it up.
// The gardener's side of being hit (decisions 18, 90, 100 and 106; ./guard.ts): a piñata's move that lands takes its
// power from their hearts unless a dodge keeps it off, knocks them back and drops one of the food they hold at their
// feet; at no hearts they faint, the stack in their hand (never the bat) left where they fell, and FAINT_FOR s later the
// page carries them to the garden an hour on, and they wake with every heart. A dodge ends a swing's recovery, and is
// refused in its wind-up and strike. Pure: the page finds what the bat meets (./bat.ts sweptHits), moves the gardener and
// draws the rest.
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

/** s a faint lasts before the gardener wakes at the garden */
export const FAINT_FOR = 2.6

/** hearts as the chip says them: whole, or with a half or a quarter */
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
  /** what's in the gardener's hand, and letting the hands catch up when the bag changed under them */
  hand?: () => ItemKey | null
  letGo?: () => void
  /** where a fainting gardener's stack is left */
  pickups?: Pickups
}

export class Fight {
  readonly game: FightGame
  readonly bat = new Bat()
  readonly candies = new Candies()
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0
  /** the gardener's hearts */
  readonly guard: Guard
  /** s since the gardener fainted (null: they're up) */
  down: number | null = null

  constructor(game: FightGame) {
    this.game = game
    this.guard = new Guard(heartsFor(game.partida.progress.level), game.partida.hearts ?? undefined)
  }

  /** a dodge, if the gardener is up, no swing is winding up or striking, and it's ready; it ends a swing's recovery */
  dodge(): boolean {
    if (this.down !== null || (this.bat.phase === 'swing' && !this.bat.recovering) || !this.guard.dodge()) return false
    this.bat.cancel()
    return true
  }

  /** a piñata's move met the gardener at `at` (fauna/sim.ts onStrike): what it did to them, and the knock to give them
   * (null: none) */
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
    // the food in hand drops at their feet, where a piñata may eat it (decision 18)
    const { partida, sim } = this.game
    const hand = this.game.hand?.()
    if (hand && isFood(hand) && takeItem(partida.bag, hand)) {
      sim.place(hand, at.x + u.x * 0.4, at.z + u.z * 0.4, 1)
      this.game.letGo?.()
    }
    this.game.say(`${PINATAS[s.kind].name}: −${hearts(s.power)} ♥`)
    return { what, knock }
  }

  /** no hearts left: the gardener faints at `at` */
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

  /** once a frame while the gardener is down: whether it's time to wake them (the page carries them to the garden an
   * hour on, then calls wake) */
  fainting(dt: number): boolean {
    if (this.down === null) return false
    this.down += dt
    return this.down >= FAINT_FOR
  }

  /** woken at the garden: every heart back, the piñatas free to fight again */
  wake() {
    this.down = null
    this.game.sim.down = false
    this.guard.revive()
    this.game.say('You woke up in your garden, an hour later')
  }

  /** `hours` game hours went by: out of a fight, hearts come back */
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
