// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them, alarms spread, each piñata senses and thinks
// a few times a second (its Perception and Brain, both swappable), and its body moves every frame. Fauna.tsx draws it.
import { type Order, stepBody } from './body.ts'
import type { Brain } from './brain.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception } from './senses.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
}

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food held out, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, look: 3 }

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds (set from the debug panel until feeding and fighting exist) */
  held: Held = 'nothing'
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  tick(dt: number, gx: number, gz: number) {
    if (dt <= 0) return
    this.now += dt
    const g = this.gardener
    if (this.last) {
      // the gardener's velocity, smoothed over a few frames
      const k = Math.min(1, dt * 8)
      g.vx += ((gx - this.last.x) / dt - g.vx) * k
      g.vz += ((gz - this.last.z) / dt - g.vz) * k
    }
    this.last = { x: gx, z: gz }
    g.x = gx
    g.z = gz
    g.held = this.held
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      w.since += dt
      w.sinceHurt += dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        const senses = this.perception.sense(selfOf(w, kind.territory), g)
        if (think(w, senses, this.brain, this.now) && w.intent === 'flee') this.alarms.push(raise(w, this.now))
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
    }
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    const run = w.genes.body.speed
    const keep = w.intent === 'confront' ? KEEP.confront : this.held === 'food' ? KEEP.food : KEEP.look
    return { intent: w.intent, from, home: w.home, walk: run * kind.walkShare, run, keep, safe: (w.senses?.range ?? 20) * 1.3 }
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
