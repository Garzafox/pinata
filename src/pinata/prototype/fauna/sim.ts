// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them (the remembered ones back at their homes),
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. The gardener's bat hurts it (`hit`, by hurt.ts' rules): a hit-stop holds it a moment, at its
// daze line it's dazed (a card catches it, `catch`), and at zero it bursts. A dazed one that wakes uncaught flees,
// trusting the gardener not at all, and its area hears of it. Hurt, it heals over a game day (`heal`).
// A piñata that confronts the gardener starts a move when the gardener is in range (moves.ts).
// The simulation sends each hit that lands to the page through `onStrike`. A bat hit in the wind-up stops the move.
// No move starts while the gardener is down (`down`) or while `attacks` is false.
// Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
import type { FoodKey } from '../mundo/items.ts'
import { trustScale } from '../mundo/levels.ts'
import { RAID_TAG } from '../mundo/raid.ts'
import { type Order, type Point, clear, stepBody } from './body.ts'
import type { Brain, Decision } from './brain.ts'
import { CHASED_AFTER_HIT_SECONDS, breathSeconds, breathe } from './breath.ts'
import { appeal } from './diet.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind, type KindKey, type Sex } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception, Senses } from './senses.ts'
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { BURST, HITBOX, HIT_STOP, NO_HURT_AFTER_DAZE_SECONDS, WAKE_AREA, damageOf, thinChance } from './hurt.ts'
import { MOVES, type MoveKey, lands, landsAt, moveDur, phaseOf, pickMove } from './moves.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
  /** what each area thinks of the gardener (kept by the page, saved with the game) */
  areas?: Areas
  /** the level of a piñata appearing with its home at a point (decision 80; none: 1) */
  levelAt?: (home: Point, r: Rng) => number
  /** the gardener's pace over the jardín's (the park's legs: ../mundo/stamina.ts); its speed is heard over it, so a walk
   *  sounds like a walk and only a sprint like a run (none: 1) */
  pace?: number
}

/** what the gardener has in hand */
export type HandItem = FoodKey | 'bat' | null

/** a food on the ground: thrown there, or the comedero's grain */
export interface GroundFood {
  id: number
  food: FoodKey
  x: number
  z: number
  /** bites left: a thrown food is one, eaten whole; the comedero holds several */
  bites: number
  /** what it is, for the page to find it again ('comedero') */
  tag?: string
}

/** a caught piñata, for its card */
export interface Caught {
  id: number
  kind: KindKey
  sex: Sex
  level: number
  genes: Genes
  x: number
  z: number
  /** it was dazed in a fight when the card caught it (a win, decision 101) */
  fought: boolean
}

/** what a hit did: hurt it, dazed it, or burst it (gone: the page spills its candy where it stood) */
export interface HitResult {
  kind: 'hit' | 'dazed' | 'burst'
  id: number
  wild: KindKey
  level: number
  x: number
  z: number
}

/** a hit that lands on the gardener: `power` in hearts (the strength is included), `knock` in m, and `from`, the
 * position of the piñata */
export interface Strike {
  id: number
  kind: KindKey
  move: MoveKey
  power: number
  knock: number
  from: Point
}

/** how far off a ripe crop left out in the garden draws the wild piñatas that eat it (m; decision 82) */
export const RAID_RANGE = 60

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food it'll take from the hand, tame, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, tame: 2, look: 3 }
/** how close it must be to take a bite from the hand, and to eat a food on the ground (m) */
export const BITE_REACH = 1.5
export const EAT_REACH = 0.6
/** s between bites from the hand, and how long a bite takes */
export const BITE_EVERY = 1.5
export const BITE = 1.2
/** how close the gardener must be to throw a card at a tame piñata (m) */
export const CATCH_REACH = 3
/** the gardener's body, for bumping */
export const GARDENER = { r: 0.3, mass: 3 }

/** a tame piñata's mind: it follows the gardener while it can see them, and never flees them */
const tameBrain: Pick<Brain, 'decide'> = {
  decide: ({ senses }): Decision =>
    senses.noticed ? { intent: 'approach', scores: null, reason: 'tame: follows you' } : { intent: 'wander', scores: null, reason: 'tame: lost sight of you' },
}

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  readonly areas: Areas
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds; `offering` while they hold it out (R) */
  hand: HandItem = null
  offering = false
  /** food thrown to the ground, still uneaten */
  groundFood: GroundFood[] = []
  nextFood = 1
  /** a piñata just became tame, by a bite (the page gives experience for it) */
  onTame: (w: Wild) => void = () => {}
  /** runs when a hit lands on the gardener. The page removes the hearts */
  onStrike: (s: Strike) => void = () => {}
  /** true while the gardener is down after a faint. No move starts and no hit lands */
  down = false
  /** whether piñatas can start moves. The page sets it from ../mundo/guard.ts attacksOn */
  attacks = true
  /** true while the gardener swims. No move starts */
  swimming = false
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** how far the piñatas shoved the gardener this frame (the page moves them by it) */
  readonly push = { x: 0, z: 0 }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  /** see SimOptions.pace */
  readonly pace: number
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.pace = o.pace ?? 1
    this.areas = o.areas ?? new Areas()
    const thin = (k: KindKey, x: number, z: number) => thinChance(this.areas.get(k, x, z))
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING, levelAt: o.levelAt, thin }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  /** what the piñata makes of the gardener's hand: food only if it's a food this kind eats */
  heldFor(kind: KindKey): Held {
    if (this.hand === 'bat') return 'bat'
    return this.hand && appeal(kind, this.hand) > 0 ? 'food' : 'nothing'
  }

  /** the food on the ground it wants most: nearest within its range (a ripe crop in the garden from RAID_RANGE), and
   * how strongly it draws it (0–1) */
  groundFor(w: Wild, range: number): { food: GroundFood | null; pull: number } {
    let best: GroundFood | null = null
    let pull = 0
    for (const f of this.groundFood) {
      if (!appeal(w.kind, f.food)) continue
      const reach = f.tag === RAID_TAG ? Math.max(range, RAID_RANGE) : range
      const p = clamp01(1 - Math.hypot(f.x - w.x, f.z - w.z) / reach)
      if (p > pull) {
        pull = p
        best = f
      }
    }
    return { food: best, pull }
  }

  tick(dt: number, gx: number, gz: number) {
    if (dt <= 0) {
      this.push.x = this.push.z = 0
      return
    }
    this.now += dt
    const g = this.gardener
    if (this.last) {
      // the gardener's velocity, smoothed over a few frames (as the piñatas hear it: over its legs' pace)
      const k = Math.min(1, dt * 8)
      g.vx += ((gx - this.last.x) / dt / this.pace - g.vx) * k
      g.vz += ((gz - this.last.z) / dt / this.pace - g.vz) * k
    }
    this.last = { x: gx, z: gz }
    g.x = gx
    g.z = gz
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      if (w.fresh) {
        // a new piñata starts from half of what its area thinks of the gardener
        w.trust = clampTrust(this.areas.get(w.kind, w.home.x, w.home.z) * 0.5)
        w.fresh = false
      }
      w.since += dt
      w.sinceHurt += dt
      w.biteIn -= dt
      w.noHurtSeconds -= dt
      w.moveIn -= dt
      // held still by a hit's hit-stop; dazed where it stands until it wakes
      if (w.frozen > 0) {
        w.frozen -= dt
        continue
      }
      if (w.dazed > 0) {
        w.state = 'dazed'
        if ((w.dazed -= dt) <= 0) this.wake(w)
        continue
      }
      if (w.move) {
        this.doMove(w, dt)
        continue
      }
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        g.held = this.heldFor(w.kind)
        const senses: Senses = this.perception.sense(selfOf(w, kind.territory), g)
        senses.ground = this.groundFor(w, senses.range).pull
        const brain = w.trust >= TAME ? tameBrain : this.brain
        if (think(w, senses, brain, this.now) && w.intent === 'flee') {
          // fleeing the gardener it has noticed costs trust, unless a hit (already charged) set it off
          if (w.noticed && w.sinceHurt >= 10) this.scared(w, SCARE)
          this.alarms.push(raise(w, this.now))
        }
      }
      this.spendBreath(w, kind, dt)
      if (w.eating > 0) {
        w.eating -= dt
        w.state = 'eat'
        continue
      }
      if (this.startMove(w)) continue
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r, kind.radius)
      this.feed(w)
    }
    this.bump(dt)
  }

  safeDistance(w: Wild) {
    return (w.senses?.range ?? 20) * 1.3
  }

  spendBreath(w: Wild, kind: Kind, dt: number) {
    const g = this.gardener
    if (w.trust >= TAME) {
      w.breath = 1
      w.tired = false
      return
    }
    breathe(
      w,
      {
        fleeing: w.intent === 'flee',
        running: w.state === 'run',
        fromGardener: w.noticed || w.sinceHurt < CHASED_AFTER_HIT_SECONDS,
        closing: w.senses?.closing ?? 0,
        sinceHurt: w.sinceHurt,
        dist: Math.hypot(g.x - w.x, g.z - w.z),
      },
      breathSeconds(kind.breathSeconds, w.level),
      kind.restSeconds,
      dt,
    )
  }

  /** starts a move if the piñata confronts the gardener, is not tame, is ready and is in range. Returns true if a move
   * starts */
  startMove(w: Wild): boolean {
    if (!this.attacks || this.down || this.swimming || w.intent !== 'confront' || w.trust >= TAME || w.moveIn > 0) return false
    const g = this.gardener
    const key = pickMove(w.kind, Math.hypot(g.x - w.x, g.z - w.z))
    if (!key) return false
    w.move = { key, t: 0, landed: 0 }
    w.state = 'alert'
    w.yaw = Math.atan2(-(g.z - w.z), g.x - w.x)
    return true
  }

  /** advances the current move by `dt` s. The piñata turns to the gardener only in the wind-up. A leap stops before it
   * touches the gardener or enters blocked ground */
  doMove(w: Wild, dt: number) {
    const d = w.move!
    const m = MOVES[d.key]
    const g = this.gardener
    d.t += dt
    w.state = 'alert'
    const phase = phaseOf(m, d.t)
    if (phase === 'wind') w.yaw = Math.atan2(-(g.z - w.z), g.x - w.x)
    const strikeDt = Math.min(d.t, m.wind + m.strike) - Math.max(d.t - dt, m.wind)
    if (m.leap > 0 && strikeDt > 0) {
      const step = (m.leap / m.strike) * strikeDt
      const x = w.x + Math.cos(w.yaw) * step
      const z = w.z - Math.sin(w.yaw) * step
      const r = KINDS[w.kind].radius
      if (Math.hypot(g.x - x, g.z - z) > GARDENER.r + r && clear(this.ground, x, z, r)) {
        w.x = x
        w.z = z
      }
    }
    while (d.landed < m.hits && d.t >= landsAt(m, d.landed)) {
      d.landed++
      if (!this.down && lands(m, w, g, GARDENER.r)) this.onStrike({ id: w.id, kind: w.kind, move: m.key, power: m.power * w.genes.body.strength, knock: m.knock, from: { x: w.x, z: w.z } })
    }
    if (d.t >= moveDur(m)) {
      w.move = null
      w.moveIn = m.cooldown
    }
  }

  /** eats what's in reach: the food on the ground it's after, or a bite from the gardener's hand (a tame piñata eats nothing: it follows) */
  feed(w: Wild) {
    if (w.intent !== 'approach' || w.trust >= TAME) return
    const g = this.gardener
    const { food } = this.groundFor(w, 1e9)
    if (food && Math.hypot(food.x - w.x, food.z - w.z) < EAT_REACH) {
      // a bite of it: gone with its last one
      if (--food.bites <= 0) this.groundFood = this.groundFood.filter((f) => f !== food)
      this.ate(w, food.food, false)
      return
    }
    const hand = this.hand
    if (!this.offering || !hand || hand === 'bat' || !appeal(w.kind, hand) || w.biteIn > 0) return
    if (w.trust < handTrust(w.genes.temperament) || Math.hypot(g.x - w.x, g.z - w.z) > BITE_REACH) return
    if (!this.spend(hand)) {
      this.hand = null
      return
    }
    w.biteIn = BITE_EVERY
    this.ate(w, hand, true)
  }

  /** a bite eaten: its trust grows (less the higher its level), and so does that of the others of its kind who saw, and its area's reputation, by the witnesses' share */
  ate(w: Wild, food: FoodKey, fromHand: boolean) {
    const a = appeal(w.kind, food)
    if (!a) return
    const gain = biteTrust(w.kind, w.genes.temperament, a, fromHand) * trustScale(w.level)
    const was = w.trust
    w.trust = clampTrust(w.trust + gain)
    if (was < TAME && w.trust >= TAME && !w.tamed) {
      w.tamed = true
      this.onTame(w)
    }
    w.touched = true
    w.eating = BITE
    this.witness(w, gain * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, gain * WITNESS)
  }

  /** the gardener frightened or hurt it: it loses `cost` trust, its kind round it see it, its area remembers by the witnesses' share */
  scared(w: Wild, cost: number) {
    w.trust = clampTrust(w.trust - cost)
    w.touched = true
    this.witness(w, -cost * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, -cost * WITNESS)
  }

  /** the others of its kind that can see it take `delta` */
  witness(w: Wild, delta: number) {
    for (const o of this.population.wilds) {
      if (o === w || o.kind !== w.kind) continue
      const sees = o.senses?.range ?? 0
      if (Math.hypot(o.x - w.x, o.z - w.z) < sees) o.trust = clampTrust(o.trust + delta)
    }
  }

  /** the gardener and the piñatas ease apart where they overlap; the gardener's share of it is left in `push` */
  bump(dt: number) {
    const g = this.gardener
    const me: Soft = { x: g.x, z: g.z, ...GARDENER }
    const bodies: (Soft & { w?: Wild })[] = [me]
    for (const w of this.population.wilds) bodies.push({ x: w.x, z: w.z, r: KINDS[w.kind].radius, mass: KINDS[w.kind].mass, w })
    // the gardener's own walking keeps it off walls; the piñatas' whole bodies are kept off them here too
    separate(bodies, (x, z, r) => clear(this.ground, x, z, r), dt)
    for (const b of bodies) {
      if (!b.w) continue
      b.w.x = b.x
      b.w.z = b.z
    }
    this.push.x = me.x - g.x
    this.push.z = me.z - g.z
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    const run = w.genes.body.speed
    const order = (from: { x: number; z: number }, keep: number): Order => ({
      intent: w.intent,
      from,
      home: w.home,
      walk: run * kind.walkShare,
      run: w.tired && w.intent === 'flee' ? run * kind.tiredRunShare : run,
      keep,
      safe: this.safeDistance(w),
    })
    if (w.intent === 'approach') {
      // after the food on the ground if that draws it more than the gardener's hand
      const { food, pull } = this.groundFor(w, w.senses?.range ?? 20)
      const hand = this.heldFor(w.kind) === 'food' && w.noticed ? clamp01(1 - Math.hypot(g.x - w.x, g.z - w.z) / (w.senses?.range ?? 20)) : 0
      if (food && pull >= hand && w.trust < TAME) return order(food, 0.3)
      if (w.trust >= TAME) return { ...order(g, KEEP.tame), hurry: Math.hypot(g.x - w.x, g.z - w.z) > KEEP.tame + 1.5 }
      const takes = this.heldFor(w.kind) === 'food' && w.trust >= handTrust(w.genes.temperament)
      return order(g, takes ? KEEP.food : KEEP.look)
    }
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    return order(from, w.intent === 'confront' ? KEEP.confront : KEEP.look)
  }

  /** a food thrown toward (x, z): it lands at the last walkable point on the way from the gardener (checked every 0.25 m), or nowhere (null) if there's none */
  throwFood(food: FoodKey, x: number, z: number): number | null {
    const g = this.gardener
    const dist = Math.hypot(g.x - x, g.z - z)
    const steps = Math.ceil(dist / 0.25)
    for (let i = 0; i <= steps; i++) {
      const k = steps ? i / steps : 1
      const px = x + (g.x - x) * k
      const pz = z + (g.z - z) * k
      if (!this.ground.walkable(px, pz)) continue
      const id = this.nextFood++
      this.groundFood.push({ id, food, x: px, z: pz, bites: 1 })
      return id
    }
    return null
  }

  /** food set down at (x, z) with `bites` bites and a `tag` (the comedero's grain); its id */
  place(food: FoodKey, x: number, z: number, bites: number, tag?: string): number {
    const id = this.nextFood++
    this.groundFood.push({ id, food, x, z, bites, tag })
    return id
  }

  /** the food with `tag` still on the ground (none: null) */
  tagged(tag: string): GroundFood | null {
    return this.groundFood.find((f) => f.tag === tag) ?? null
  }

  /** one bite off the food with `tag` (gone with its last); false if there's none */
  biteTagged(tag: string): boolean {
    const f = this.tagged(tag)
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** eats one untagged `food` lying where `where` says (a resident's food thrown into the garden); false if none */
  eatGround(food: FoodKey, where: (x: number, z: number) => boolean): boolean {
    const f = this.groundFood.find((g) => g.food === food && !g.tag && where(g.x, g.z))
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** takes the food with `tag` off the ground; how many bites it had (0 if none) */
  takeTagged(tag: string): number {
    const f = this.tagged(tag)
    if (!f) return 0
    this.groundFood = this.groundFood.filter((g) => g !== f)
    return f.bites
  }

  /** the day's end: uneaten food on the ground is gone */
  clearGround() {
    this.groundFood = []
  }

  /**
   * The gardener's bat meets piñata `id` with `power`: its health drops by the damage (hurt.ts), and it's charged a
   * hit's trust, seen by its kind. At or under its kind's daze line (and not dazed already) it's dazed; at zero it
   * bursts: gone, never remembered, and those of its kind that saw it, and its area, think far worse of the gardener.
   * Null if it isn't there (or already burst), or if its daze only just started (NO_HURT_AFTER_DAZE_SECONDS).
   */
  hit(id: number, power: number): HitResult | null {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w || w.hp <= 0 || w.noHurtSeconds > 0) return null
    const kind = KINDS[w.kind]
    const line = w.genes.body.health * kind.catching.dazeAt
    w.hp = Math.max(0, w.hp - damageOf(power, w.genes.body.toughness))
    w.frozen = HIT_STOP
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
    if (w.move && phaseOf(MOVES[w.move.key], w.move.t) === 'wind') {
      w.moveIn = MOVES[w.move.key].cooldown
      w.move = null
    }
    const res = (k: HitResult['kind']): HitResult => ({ kind: k, id: w.id, wild: w.kind, level: w.level, x: w.x, z: w.z })
    if (w.hp <= 0) {
      this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
      this.population.memory.delete(w.id)
      this.version++
      this.witness(w, -BURST.seen)
      this.areas.add(w.kind, w.home.x, w.home.z, -BURST.area)
      return res('burst')
    }
    if (w.dazed <= 0 && w.hp <= line) {
      w.dazed = kind.catching.dazeSeconds
      w.noHurtSeconds = NO_HURT_AFTER_DAZE_SECONDS
      w.state = 'dazed'
      w.move = null
      return res('dazed')
    }
    return res('hit')
  }

  /** a dazed piñata comes to, uncaught: it trusts the gardener not at all, flees, and its area hears of it */
  wake(w: Wild) {
    w.dazed = 0
    w.trust = 0
    w.sinceHurt = 0
    w.nextThink = this.now
    w.touched = true
    this.areas.add(w.kind, w.home.x, w.home.z, -WAKE_AREA)
    this.alarms.push(raise(w, this.now))
  }

  /** `share` of a game day has passed: each hurt piñata heals that share of its health */
  heal(share: number) {
    for (const w of this.population.wilds) if (w.hp > 0) w.hp = Math.min(w.genes.body.health, w.hp + w.genes.body.health * share)
  }

  /** as if the gardener had just hit it (the panel's button): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
  }

  /** the first piñata a card thrown from `from` along `dir` (a unit vector) meets within `range` m: the nearest whose
   * body (HITBOX, seen from above) the card's line passes through; null if it meets none */
  cardAlong(from: Point, dir: Point, range: number): Wild | null {
    let best: Wild | null = null
    let near = range
    for (const w of this.population.wilds) {
      const dx = w.x - from.x
      const dz = w.z - from.z
      const along = dx * dir.x + dz * dir.z
      if (along < 0 || along > near) continue
      const off = Math.abs(dx * dir.z - dz * dir.x)
      if (off > HITBOX[w.kind].r) continue
      near = along
      best = w
    }
    return best
  }

  /** whether a card catches it now: tame, or dazed in a fight */
  catchable(w: Wild) {
    return w.trust >= TAME || w.dazed > 0
  }

  catchLeft(w: Wild): number | null {
    if (!this.catchable(w)) return null
    return w.dazed > 0 ? Math.min(1, w.dazed / KINDS[w.kind].catching.dazeSeconds) : 1
  }

  /** a card meets piñata `id` within `reach` of the gardener (E: CATCH_REACH; a thrown card: however far it flew): it's
   * caught (gone from the park) and returned for its card; null if it isn't tame or dazed, or is too far */
  catch(id: number, reach = CATCH_REACH): Caught | null {
    const w = this.population.wilds.find((x) => x.id === id)
    const g = this.gardener
    if (!w || !this.catchable(w) || Math.hypot(g.x - w.x, g.z - w.z) > reach) return null
    this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
    this.version++
    return { id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, x: w.x, z: w.z, fought: w.dazed > 0 }
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
