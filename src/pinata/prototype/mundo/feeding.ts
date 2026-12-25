// PROTOTYPE — the gardener's hands in the park (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54, 69 and
// 122): what's in the hand, and what the buttons do with it. E does the most useful thing within reach (controls.ts'
// chooseE): throws a blank card from the bag at a tame or dazed piñata, folds a piñata living in the garden back into its card (with nothing in hand),
// sows the seeds in hand on the garden's free tile ahead, picks up what lies there, harvests a ripe crop, takes the
// comedero's maíz, or shakes a food tree; R with the bat or a card in hand turns to a tame or dazed piñata ahead and
// throws a card at it; 1, 2 and 3 are the quick slots (the bat, the card, the last food); G throws the food in hand ahead; R, held, holds it out (a blank card in hand:
// R throws it straight ahead, decision 109, and it catches the first piñata it meets if that one is tame or dazed, or is
// spent); C eats the food in hand for hearts (decision 100); Q cycles what's in the hand, and X swaps straight to the
// bat and back (decision 87). Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment
// in the clip — the grab, the release, the planting, the shake's end — with the things flying
// meanwhile (motion.ts): picked-up food and a harvest hopping to the hand, thrown food arcing out, shaken fruit
// falling from the crown (hidden where it will lie until it lands). While the gardener swims (./swim.ts) the hands do
// nothing: what's held stays in the bag, unseen by the piñatas, until the shore. Pure: the page passes the timings, the
// gardener, the ground and the garden in, and draws `flights` and what's `hidden`.
import { type Card, tryCatch } from '../fauna/deck.ts'
import { PINATAS } from '../fauna/pinatas.ts'
import { CATCH_REACH, type FaunaSim } from '../fauna/sim.ts'
import type { Wild } from '../fauna/wild.ts'
import { type FightClip, SWING } from './bat.ts'
import type { BodyClip } from './guard.ts'
import type { Water } from './swim.ts'
import { REACH, THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf, nearestAhead } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { FOODS, type FoodKey, ITEM_INFO, type ItemKey, STACK, addItem, isFood, isSeed, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
import { type Arc, type Flight, type P3, fall, hop, step, toss } from './motion.ts'
import type { Partida } from './partida.ts'
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'

/** the times in the hand clips (s), from ../humano/pose.ts PICK, THROW, SHAKE, SOW and EAT */
export interface HandTimings {
  pick: { grab: number; end: number }
  throw: { release: number; end: number }
  shake: { dur: number }
  sow: { plant: number; end: number }
  eat?: { bite: number; end: number }
}

/** the clips a hand action plays (the bat's are ./bat.ts'): picking up, throwing, shaking, holding out, sowing, swinging */
export type ActClip = 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip | BodyClip

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
export interface Hands {
  pos: P3
  yaw: number
  act?: { clip: ActClip; t: number; dur: number | null }
  water?: Water
}

export interface FeedingGame {
  sim: FaunaSim
  pickups: Pickups
  partida: Partida
  gardener: Hands
  ground: (x: number, z: number) => number
  /** the plot's comedero, if the plot has one */
  comedero: { x: number; z: number } | null
  timings: HandTimings
  /** the garden to sow and harvest in, and the time on its clock (game hours); none: no sowing or harvesting */
  garden?: { plot: GardenPlot; now: () => number } | null
  /** the piñatas living in the garden and where they are, and folding one back into its card (returns true if folded, false if it went off; none: nothing to fold) */
  residents?: { near: () => readonly { id: number; x: number; z: number }[]; fold: (id: number) => boolean } | null
  /** experience earned by the hands: a harvest, a catch (levels.ts) */
  xp?: (why: XpWhy) => void
  /** eating (C): its clip in the look of the gardener, whether the hearts are full, and a food eaten (returns the hearts
   * it gave back) */
  eating?: { clip: BodyClip; full: () => boolean; eat: (food: FoodKey) => number }
  /** a piñata was caught: its new card */
  onCatch?: (card: Card, at: P3) => void
  /** E or R was pressed during a swing: forget the swing that waits to follow it */
  dropSwing?: () => void
}

/** the hand's height when it holds something (m above the feet), and how high shaken fruit starts (share of the tree) */
export const HAND_Y = 1
export const CROWN = 0.75
/** how far a thrown card flies (m), and how fast (m/s) */
export const CARD_RANGE = 8
export const CARD_SPEED = 14
export const NO_CARDS = 'No blank cards. New cards appear in the park each morning'
/** messages said within this many ms of each other are one chip, joined with JOIN */
const JOIN_MS = 50
const JOIN = ' · '
/** a dazed piñata stays dazed this long past the release of the card thrown at it (s) */
const DAZE_HOLD = 0.1

const nameOf = (w: Wild) => PINATAS[w.kind].name

/** a thing in the air: what it is, its flight, what happens when it lands */
export interface InFlight {
  id: string
  item: ItemKey
  flight: Flight
  land?: () => void
}

export class Feeding {
  readonly game: FeedingGame
  hand: ItemKey | null = null
  /** what was held before X swapped to the bat (X swaps back to it) */
  before: ItemKey | null = null
  offering = false
  /** E or R pressed late in a swing, to run when it ends */
  kept: 'e' | 'r' | null = null
  /** a blank card is out of the bag and not yet thrown */
  private cardOut = false
  private lastFood: FoodKey | null = null
  flights: InFlight[] = []
  /** pickups still falling (not drawn lying yet), and thrown food still in the air (not drawn on the ground yet) */
  hidden = new Set<string>()
  hiddenFood = new Set<number>()
  /** what the last button did, in a few words, for the chip */
  said = ''
  /** how many things have been said: bumped on every say, so the same words twice in a row are two messages */
  saidN = 0
  /** when the last thing was said, and the clock that says when (ms; a test's own to be exact) */
  private saidAt = 0
  clock: () => number = () => performance.now()
  /** the effect waiting for its moment in the clip under way */
  pending: { left: number; run: () => void } | null = null
  nextFlight = 1
  /** whether R is physically held down */
  private rHeld = false

  constructor(game: FeedingGame) {
    this.game = game
  }

  get swimming() {
    return this.game.gardener.water === 'swim'
  }

  get batOut() {
    return this.hand === 'bate' && !this.swimming
  }

  get busy() {
    return this.swimming || (!!this.game.gardener.act && this.game.gardener.act.clip !== 'offer')
  }

  /** what the gardener is drawn with in the hand */
  get shown(): ItemKey | null {
    return this.cardOut ? 'carta' : this.hand
  }

  /** what quick slot `n` holds: 1 the bat, 2 the blank card, 3 the last food held, or the first in the bag */
  slotItem(n: 1 | 2 | 3): ItemKey | null {
    const { bag } = this.game.partida
    if (n === 1) return 'bate'
    if (n === 2) return 'carta'
    return this.lastFood && bag[this.lastFood] > 0 ? this.lastFood : (FOODS.find((k) => bag[k] > 0) ?? null)
  }

  /** quick slot `n` (the bat's slot, with the bat in hand, goes back to what was held) */
  slot(n: 1 | 2 | 3) {
    if (n === 1) {
      if (this.hand !== 'bate') this.before = this.hand
      else return this.swapBat()
    }
    const k = this.slotItem(n)
    if (!k || this.game.partida.bag[k] < 1) return this.say(n === 2 ? NO_CARDS : n === 3 ? 'No food in the bag' : 'No bat')
    this.choose(k)
  }

  private catchables() {
    const { sim } = this.game
    return sim.wilds.filter((w) => sim.catchable(w))
  }

  private target(key: 'e' | 'r'): Wild | null {
    const g = this.game.gardener
    if (key === 'r') return this.hand === 'bate' || this.hand === 'carta' ? nearestAhead(g.pos, g.yaw, this.catchables(), CARD_RANGE) : null
    return this.catchables().find((w) => Math.hypot(w.x - g.pos.x, w.z - g.pos.z) <= REACH.catch) ?? null
  }

  private tiredNear(key: 'e' | 'r'): Wild | null {
    const { sim, gardener: g } = this.game
    const tired = sim.wilds.filter((w) => w.tired && !sim.catchable(w))
    if (key === 'e') return tired.find((w) => Math.hypot(w.x - g.pos.x, w.z - g.pos.z) <= CATCH_REACH) ?? null
    return nearestAhead(g.pos, g.yaw, tired, CARD_RANGE)
  }

  private sayTired(w: Wild, then = '') {
    this.say(`${nameOf(w)} is only tired: daze it first${then}`)
  }

  /** what to press to catch a piñata now, or why it cannot be done; null with no tame or dazed one to press at */
  prompt(): string | null {
    const clip = this.game.gardener.act?.clip
    if (this.swimming || (this.busy && !clip?.startsWith('swing'))) return null
    const e = this.target('e')
    const r = this.target('r')
    const w = r ?? e
    if (!w) return null
    if (this.game.partida.bag.carta < 1) return NO_CARDS
    const keys = [e && 'E', r && 'R'].filter(Boolean).join(' or ')
    return `${keys}: catch ${nameOf(w).toLowerCase()}`
  }

  /** keeps a press made after the swing's wind-up */
  private keep(key: 'e' | 'r'): boolean {
    const act = this.game.gardener.act
    if (this.swimming || !act?.clip.startsWith('swing') || act.t < SWING.wind) return false
    this.kept = key
    this.game.dropSwing?.()
    return true
  }

  /** takes a card from the bag and throws it at `w`, which stays dazed until the card is let go */
  private throwAt(w: Wild) {
    const { sim, partida, timings } = this.game
    this.face(w.x, w.z)
    if (w.dazed > 0) w.dazed = Math.max(w.dazed, timings.throw.release + DAZE_HOLD)
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      this.cardOut = false
      const from = this.handAt()
      const at = { x: w.x, z: w.z }
      const r = tryCatch(sim, partida.bag, partida.deck, w.id, partida.day, CARD_RANGE + 1)
      if (r.ok) {
        const to = { x: at.x, y: this.game.ground(at.x, at.z) + 0.5, z: at.z }
        this.fly('carta', { kind: 'arc', from, to, t: 0, dur: Math.max(0.15, Math.hypot(to.x - from.x, to.z - from.z) / CARD_SPEED), rise: 0.25 })
        this.caught(r.card, r.fought, at)
        this.sayIfNoCards()
      } else this.say(r.why === 'no-card' ? NO_CARDS : 'It slipped away')
      this.hand = handOf(partida.bag, this.hand)
      this.sync()
    })
    this.cardOut = true
  }

  /** the next thing in the bag to hold (Q) */
  cycle() {
    this.hand = cycleHand(this.game.partida.bag, this.hand)
    this.sync()
  }

  /** hold this (the inventory) */
  choose(k: ItemKey | null) {
    this.hand = k
    this.sync()
  }

  /** turns the gardener to face (x, z) */
  face(x: number, z: number) {
    const g = this.game.gardener
    g.yaw = Math.atan2(-(z - g.pos.z), x - g.pos.x)
  }

  act(clip: Exclude<ActClip, 'offer'>, dur: number, at: number, run: () => void) {
    this.offering = false
    this.sync()
    this.game.gardener.act = { clip, t: 0, dur }
    this.pending = { left: at, run }
  }

  /** says `text` on the chip (each call is a new message, even when the words are the same as last time; what's said within JOIN_MS of the last is joined to it) */
  say(text: string) {
    const at = this.clock()
    // said in the same moment as the last (a catch and its level-up): joined, in the order said, not replaced
    if (this.said && at - this.saidAt < JOIN_MS) {
      if (!this.said.split(JOIN).includes(text)) this.said += JOIN + text
    } else this.said = text
    this.saidAt = at
    this.saidN++
  }

  /** E: the most useful thing within reach */
  pressE(): void {
    if (this.busy) return void this.keep('e')
    const { sim, pickups, partida, gardener: g, comedero, timings } = this.game
    const at = { x: g.pos.x, z: g.pos.z }
    const trees: { x: number; z: number; t: number }[] = []
    const T = pickups.world.trees
    for (let t = 0; t < T.length / 4; t++) {
      if (!TREE_FOOD[TREE_KINDS[T[t * 4 + 2]!] ?? 'sabino']) continue
      const x = T[t * 4]!
      const z = T[t * 4 + 1]!
      if (Math.abs(x - at.x) < 3 && Math.abs(z - at.z) < 3) trees.push({ x, z, t })
    }
    const garden = this.game.garden
    const now = garden?.now() ?? 0
    // the garden's ripe crops near, and the free tile ahead if seeds are in hand
    const crops = (garden?.plot.crops ?? [])
      .filter((c) => ripe(c, now) && Math.abs(tileCentre(c.tx) - at.x) < 3 && Math.abs(tileCentre(c.tz) - at.z) < 3)
      .map((c) => ({ id: c.id, x: tileCentre(c.tx), z: tileCentre(c.tz), food: CROPS[c.kind].food !== null }))
    const ahead = { tx: tileOf(at.x + Math.cos(g.yaw) * SOW_AHEAD), tz: tileOf(at.z - Math.sin(g.yaw) * SOW_AHEAD) }
    const sow = garden && this.hand && isSeed(this.hand) && garden.plot.free(ahead.tx, ahead.tz) ? { ...ahead, x: tileCentre(ahead.tx), z: tileCentre(ahead.tz) } : null
    const a = chooseE({
      at,
      hand: this.hand,
      cards: partida.bag.carta,
      pickups: pickups.near(at.x, at.z, REACH.card).filter((p) => !this.hidden.has(p.id)),
      catchable: this.catchables().map((w) => ({ id: w.id, x: w.x, z: w.z })),
      trees,
      comedero: comedero ? { ...comedero, left: partida.comedero.left } : null,
      crops,
      sow,
      residents: this.game.residents?.near() ?? [],
    })
    if (!a) {
      const tired = this.tiredNear('e')
      if (partida.bag.carta < 1 && this.target('e')) this.say(NO_CARDS)
      else if (tired) this.sayTired(tired)
      else this.say('Nothing within reach')
      return
    }
    if (a.kind === 'catch') {
      this.throwAt(sim.wilds.find((x) => x.id === a.id)!)
    } else if (a.kind === 'fold') {
      const r = this.game.residents!.near().find((x) => x.id === a.id)!
      this.face(r.x, r.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const folded = this.game.residents!.fold(a.id)
        this.say(folded ? 'Back in the deck' : 'It went off')
      })
    } else if (a.kind === 'sow') {
      const seed = this.hand
      if (!garden || !seed || !isSeed(seed)) return
      this.face(tileCentre(a.tx), tileCentre(a.tz))
      this.act('sow', timings.sow.end, timings.sow.plant, () => {
        // the seed is spent only if it goes in (the tile may have been taken meanwhile)
        if (!takeItem(partida.bag, seed)) return this.say('No seeds left')
        const c = garden.plot.sow(CROP_OF[seed], a.tx, a.tz, garden.now())
        if (!c) {
          addItem(partida.bag, seed)
          this.say('Something is there already')
        } else this.say(`Sowed ${CROPS[c.kind].name.toLowerCase()}`)
        this.hand = handOf(partida.bag, seed)
        this.sync()
      })
    } else if (a.kind === 'harvest') {
      const c = garden!.plot.crops.find((q) => q.id === a.id)!
      // a full stack of what it gives would lose the crop's yield: the crop stays for later
      if (partida.bag[CROPS[c.kind].food ?? CROPS[c.kind].seed] >= STACK) {
        this.say('The bag is full of those')
        return
      }
      const x = tileCentre(c.tx)
      const z = tileCentre(c.tz)
      this.face(x, z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const h = garden!.plot.harvest(a.id, garden!.now())
        if (!h) return this.say('Not ripe yet')
        const got = h.food ? addItem(partida.bag, h.food, h.n) : 0
        const seeds = addItem(partida.bag, h.seed, h.seeds)
        const full = got < h.n || seeds < h.seeds ? ' (the bag is full)' : ''
        const seedName = ITEM_INFO[h.seed].name.toLowerCase()
        this.say(h.food ? `Harvested ${got} ${ITEM_INFO[h.food].name.toLowerCase()}, ${seeds} ${seedName}${full}` : `${seeds} ${seedName}${full}`)
        this.game.xp?.('harvest')
        // only what went into the bag flies to the hand
        const went = h.food && got > 0 ? h.food : seeds > 0 ? h.seed : null
        if (went) this.fly(went, hop({ x, y: this.game.ground(x, z), z }, this.handAt()))
      })
    } else if (a.kind === 'pick') {
      const p = pickups.near(at.x, at.z, REACH.card).find((q) => q.id === a.id)!
      if (partida.bag[p.item] >= STACK) {
        this.say('The bag is full of those')
        return
      }
      this.face(p.x, p.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const item = pickups.take(p.id)
        if (!item) return
        const count = p.n ?? 1
        const n = addItem(partida.bag, item, count)
        if (n < count) pickups.drop(item, count - n, p.x, p.z)
        this.say(`Picked up ${n > 1 ? `${n} ` : ''}${ITEM_INFO[item].name.toLowerCase()}`)
        const from = { x: p.x, y: this.game.ground(p.x, p.z) + (p.y ?? 0), z: p.z }
        this.fly(item, hop(from, this.handAt()))
      })
    } else if (a.kind === 'comedero') {
      this.face(comedero!.x, comedero!.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const n = sim.takeTagged('comedero')
        partida.comedero.left = 0
        addItem(partida.bag, 'maiz', n)
        this.say(n ? `Took ${n} maíz` : 'The comedero is empty')
      })
    } else {
      const t = a.tree
      this.face(T[t * 4]!, T[t * 4 + 1]!)
      this.act('shake', timings.shake.dur, timings.shake.dur, () => {
        const drops = pickups.shake(t)
        this.say(drops.length ? `Shook down ${drops.length}` : 'Already shaken today')
        const crown = { x: T[t * 4]!, y: this.game.ground(T[t * 4]!, T[t * 4 + 1]!) + T[t * 4 + 3]! * CROWN, z: T[t * 4 + 1]! }
        for (const d of drops) {
          this.hidden.add(d.id)
          this.fly(d.item, fall(crown, { x: d.x, y: this.game.ground(d.x, d.z), z: d.z }), () => this.hidden.delete(d.id))
        }
      })
    }
  }

  /** cancels the current hand action. If R is still held, the offer starts again later */
  interrupt(): void {
    this.pending = null
    this.kept = null
    this.cardOut = false
    this.offering = false
    this.sync()
  }

  /** G: throws the food in hand ahead */
  pressG(): void {
    if (this.busy) return
    const { sim, partida, gardener: g, timings } = this.game
    const hand = this.hand
    if (!hand || !isFood(hand) || partida.bag[hand] < 1) {
      this.say('Hold a food to throw')
      return
    }
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      const to = { x: g.pos.x + Math.cos(g.yaw) * THROW_DIST, z: g.pos.z - Math.sin(g.yaw) * THROW_DIST }
      const id = sim.throwFood(hand, to.x, to.z)
      if (id === null) {
        this.say('Nowhere for it to land')
        return
      }
      takeItem(partida.bag, hand)
      this.say(`Threw ${hand}`)
      const f = sim.groundFood.find((x) => x.id === id)!
      this.hiddenFood.add(id)
      this.fly(hand, toss(this.handAt(), { x: f.x, y: this.game.ground(f.x, f.z), z: f.z }), () => this.hiddenFood.delete(id))
      this.hand = handOf(partida.bag, hand)
      this.sync()
    })
  }

  /** a card caught a piñata: said, the experience (a catch, and a win if it was dazed in a fight: decision 101), and its
   * card flies to the deck */
  caught(card: Card, fought: boolean, at: { x: number; z: number }) {
    this.say(`Caught: ${card.name}`)
    this.game.xp?.('catch')
    if (fought) this.game.xp?.('fightWin')
    this.game.onCatch?.(card, { x: at.x, y: this.game.ground(at.x, at.z), z: at.z })
  }

  private sayIfNoCards() {
    if (this.game.partida.bag.carta < 1) this.say(NO_CARDS)
  }

  /** R with the bat in hand: a card for a tame or dazed piñata ahead; with none, nothing is spent */
  private batR(): void {
    const w = this.target('r')
    if (w) return this.game.partida.bag.carta < 1 ? this.say(NO_CARDS) : this.throwAt(w)
    const tired = this.tiredNear('r')
    if (tired) this.sayTired(tired)
  }

  /** R with a blank card in hand and no tame or dazed piñata ahead: it's thrown straight ahead, flying up to CARD_RANGE; the first piñata on its line is
   * caught if it's tame or dazed, and otherwise the card is spent (decision 119) */
  throwCard(): void {
    if (this.busy) return
    const { sim, partida, gardener: g, timings } = this.game
    if (partida.bag.carta < 1) {
      this.say(NO_CARDS)
      return
    }
    const target = this.target('r')
    if (target) return this.throwAt(target)
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      const dir = { x: Math.cos(g.yaw), z: -Math.sin(g.yaw) }
      const w = sim.cardAlong({ x: g.pos.x, z: g.pos.z }, dir, CARD_RANGE)
      const far = w ? Math.hypot(w.x - g.pos.x, w.z - g.pos.z) : CARD_RANGE
      const to = { x: g.pos.x + dir.x * far, z: g.pos.z + dir.z * far }
      const from = this.handAt()
      const flight: Arc = { kind: 'arc', from, to: { x: to.x, y: this.game.ground(to.x, to.z) + (w ? 0.5 : 0), z: to.z }, t: 0, dur: Math.max(0.15, far / CARD_SPEED), rise: 0.25 }
      const r = w && sim.catchable(w) ? tryCatch(sim, partida.bag, partida.deck, w.id, partida.day, far + 1) : null
      if (r?.ok) {
        this.fly('carta', flight)
        this.caught(r.card, r.fought, w!)
      } else {
        takeItem(partida.bag, 'carta')
        this.fly('carta', { ...flight, to: { ...flight.to, y: this.game.ground(to.x, to.z) } })
        if (w?.tired) this.sayTired(w, ': the card is spent')
        else this.say(w ? 'It shrugged the card off: the card is spent' : 'Missed: the card is spent')
      }
      this.sayIfNoCards()
      this.hand = handOf(partida.bag, this.hand)
      this.sync()
    })
  }

  /** C: eats the food in hand (decision 100). The hearts come back at the bite. Full hearts prevent it */
  eat(): void {
    if (this.busy) return
    const { partida, timings, eating } = this.game
    const hand = this.hand
    if (!eating || !timings.eat) return
    if (!hand || !isFood(hand) || partida.bag[hand] < 1) return this.say('Hold a food to eat')
    if (eating.full()) return this.say('Your hearts are full')
    this.act(eating.clip, timings.eat.end, timings.eat.bite, () => {
      if (!takeItem(partida.bag, hand)) return
      const got = eating.eat(hand)
      this.say(`Ate ${ITEM_INFO[hand].name.toLowerCase()}: +${got} ♥`)
      this.hand = handOf(partida.bag, hand)
      this.sync()
    })
  }

  /** X: straight to the bat, or back to what was held before */
  swapBat(): void {
    if (this.busy) return
    if (this.hand === 'bate') this.hand = this.before && this.game.partida.bag[this.before] > 0 ? this.before : null
    else {
      this.before = this.hand
      this.hand = 'bate'
    }
    this.sync()
  }

  /** R held (true) or let go (false): holding the food in hand out; with a blank card in hand, pressing R throws it */
  holdR(on: boolean): void {
    const g = this.game.gardener
    if (on && this.busy && this.keep('r')) return
    if (on && this.hand === 'bate' && !this.busy) return this.batR()
    if (on && this.hand === 'carta') return this.throwCard()
    if (on && !this.hand) this.sayIfNoCards()
    this.rHeld = on
    if (!on) {
      this.offering = false
      if (g.act?.clip === 'offer') g.act = undefined
    } else if (on && !!this.hand && isFood(this.hand) && !this.busy) {
      this.offering = true
      if (g.act?.clip !== 'offer') g.act = { clip: 'offer', t: 0, dur: null }
    }
    this.sync()
  }

  /** where the hand is, near enough, for things flying to and from it */
  handAt(): P3 {
    const g = this.game.gardener
    return { x: g.pos.x + Math.cos(g.yaw) * 0.25, y: g.pos.y + HAND_Y, z: g.pos.z - Math.sin(g.yaw) * 0.25 }
  }

  fly(item: ItemKey, flight: Flight, land?: () => void) {
    this.flights.push({ id: `f${this.nextFlight++}`, item, flight, land })
  }

  /** the simulation holds what the hand does: food held out, the bat, or nothing */
  sync() {
    const { sim, partida } = this.game
    this.hand = handOf(partida.bag, this.hand)
    if (this.hand && isFood(this.hand)) this.lastFood = this.hand
    if (this.offering && !(this.hand && isFood(this.hand))) this.holdR(false)
    sim.swimming = this.swimming
    sim.hand = this.swimming ? null : this.hand && isFood(this.hand) ? this.hand : this.hand === 'bate' ? 'bat' : null
    sim.offering = this.offering
  }

  private stow() {
    const g = this.game.gardener
    this.pending = null
    this.kept = null
    this.cardOut = false
    this.offering = false
    if (g.act && !/^(stagger|faint)/.test(g.act.clip)) g.act = undefined
  }

  /** once a frame: the effect waiting for its moment, the flights, the hand kept to what the bag has */
  tick(dt: number) {
    if (this.swimming) this.stow()
    if (this.pending && (this.pending.left -= dt) <= 0) {
      const run = this.pending.run
      this.pending = null
      run()
    }
    if (this.kept && !this.busy && !this.pending) {
      const key = this.kept
      this.kept = null
      if (key === 'e') this.pressE()
      else {
        this.holdR(true)
        this.holdR(false)
      }
    }
    this.flights = this.flights.filter((f) => {
      if (!step(f.flight, dt)) return true
      f.land?.()
      return false
    })
    // the comedero's maíz as the gallos have left it; with the comedero taken off the plot, what is left is kept for when
    // it is placed again
    if (this.game.comedero) {
      const c = this.game.sim.tagged('comedero')
      this.game.partida.comedero.left = c ? c.bites : 0
    }
    // re-raise the offer when the one-shot ends and R is still held
    if (this.rHeld && !this.busy && !!this.hand && isFood(this.hand) && !this.offering) {
      this.offering = true
      this.game.gardener.act = { clip: 'offer', t: 0, dur: null }
    }
    this.sync()
  }
}
