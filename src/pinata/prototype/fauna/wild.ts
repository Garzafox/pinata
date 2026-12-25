// PROTOTYPE — one wild piñata: its kind, sex, level and genes, its body (a Mover), what it's doing and why, and the log
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears. Hit (hurt.ts), it can be
// held still a moment by the hit-stop, and dazed. A kind that attacks also has its
// current move and the time before its next move (moves.ts).
import type { Mover, Point } from './body.ts'
import type { Breather } from './breath.ts'
import type { Brain, Decision, Intent } from './brain.ts'
import type { Kind, KindKey, Sex } from './kinds.ts'
import type { Doing } from './moves.ts'
import type { Rng } from './rng.ts'
import { bodyScale } from '../mundo/levels.ts'
import type { Self, Senses } from './senses.ts'
import { type Genes, TEMPERAMENT, clamp01, vary } from './stats.ts'

export interface Transition {
  /** when (s since the park's piñatas started) */
  t: number
  from: Intent
  to: Intent
  reason: string
}

export interface Wild extends Mover, Breather {
  id: number
  kind: KindKey
  sex: Sex
  /** its level (1 and up): harder to tame and to fight the higher it is */
  level: number
  genes: Genes
  /** its health now (hurt.ts; it heals over a game day) */
  hp: number
  /** s left dazed (0: not): it stands still, and a card catches it */
  dazed: number
  /** s left in which a hit does not hurt it, after its daze starts */
  guard: number
  /** s left held still by a hit's hit-stop */
  frozen: number
  /** the current move (moves.ts), and the time before the next move can start (s) */
  move: Doing | null
  moveIn: number
  /** where its group appeared */
  home: Point
  intent: Intent
  /** s in the current intent */
  since: number
  decision: Decision | null
  senses: Senses | null
  noticed: boolean
  panic: number
  /** where the loudest alarm it heard came from */
  scare: Point | null
  sinceHurt: number
  /** when it next thinks (s) */
  nextThink: number
  log: Transition[]
  /** its trust in the gardener (0–100; 100 is tame, and catchable) */
  trust: number
  /** it has turned tame once (the experience for it is given once, however often its trust falls and rises) */
  tamed: boolean
  /** fed, scared or hit by the gardener: remembered when it goes (decision 44) */
  touched: boolean
  /** s left of the bite it's eating (it stands still, playing its eat clip) */
  eating: number
  /** s until it may take another bite from the hand */
  biteIn: number
  /** just placed: its starting trust comes from its area's reputation on the next tick */
  fresh: boolean
}

/** transitions kept per piñata */
export const LOG = 30
/** s between thoughts */
export const THINK = 0.2

/** what's kept of a piñata the gardener has dealt with, once it's out of sight (decision 44) */
export interface Remembered {
  id: number
  kind: KindKey
  sex: Sex
  /** its level (a save from before levels has none: 1) */
  level?: number
  genes: Genes
  trust: number
  /** it has turned tame before (a save from before this has none: false) */
  tamed?: boolean
  /** its health when it went, if hurt (none: full; it's whole again at the next dawn, decision 118) */
  hp?: number
  home: Point
}

export const rememberOf = (w: Wild): Remembered => ({
  id: w.id,
  kind: w.kind,
  sex: w.sex,
  level: w.level,
  genes: w.genes,
  trust: w.trust,
  tamed: w.tamed,
  ...(w.hp < w.genes.body.health ? { hp: w.hp } : {}),
  home: w.home,
})

/** a remembered piñata back at its home: the same individual, trust and all */
export function revive(m: Remembered, kind: Kind, r: Rng): Wild {
  const w = newWild(m.id, kind, m.home, m.home, r)
  w.sex = m.sex
  w.level = m.level ?? 1
  w.genes = m.genes
  w.hp = Math.min(m.genes.body.health, m.hp ?? m.genes.body.health)
  w.trust = m.trust
  w.tamed = m.tamed ?? false
  w.touched = true
  w.fresh = false
  return w
}

/** a new wild piñata of `kind` at `level`: its sex and genes rolled, its body its sex's and grown by its level */
export function newWild(id: number, kind: Kind, at: Point, home: Point, r: Rng, level = 1): Wild {
  const sex = kind.sexes[Math.floor(r() * kind.sexes.length)] ?? 'macho'
  const shift = kind.bySex?.[sex] ?? {}
  const temperament = { ...kind.base.temperament }
  for (const k of TEMPERAMENT) temperament[k] = clamp01(temperament[k] + (shift[k] ?? 0))
  const body = { ...kind.base.body }
  for (const [k, f] of Object.entries(kind.bodyBySex?.[sex] ?? {}) as [keyof Genes['body'], number][]) body[k] *= f
  const genes = vary({ temperament, body }, r)
  for (const k of Object.keys(genes.body) as (keyof Genes['body'])[]) genes.body[k] *= bodyScale(level)
  return {
    id,
    kind: kind.key,
    sex,
    level,
    genes,
    hp: genes.body.health,
    dazed: 0,
    guard: 0,
    breath: 1,
    tired: false,
    unfollowed: 0,
    frozen: 0,
    move: null,
    moveIn: 0,
    home,
    x: at.x,
    z: at.z,
    yaw: r() * Math.PI * 2,
    state: 'idle',
    goal: null,
    pause: r() * 3,
    intent: 'wander',
    since: 0,
    decision: null,
    senses: null,
    noticed: false,
    panic: 0,
    scare: null,
    sinceHurt: Infinity,
    nextThink: r() * THINK,
    log: [],
    trust: 0,
    tamed: false,
    touched: false,
    eating: 0,
    biteIn: 0,
    fresh: true,
  }
}

export const selfOf = (w: Wild, territory: number): Self => ({
  x: w.x,
  z: w.z,
  genes: w.genes,
  noticed: w.noticed,
  panic: w.panic,
  sinceHurt: w.sinceHurt,
  home: w.home,
  territory,
  hp: w.hp,
  trust: w.trust,
})

/** asks the brain; on a change of mind logs it and resets the body's errand; whether it changed */
export function think(w: Wild, senses: Senses, brain: Pick<Brain, 'decide'>, now: number): boolean {
  w.senses = senses
  w.noticed = senses.noticed
  const d = brain.decide({ senses, temperament: w.genes.temperament, current: w.intent, inFor: w.since })
  w.decision = d
  if (d.intent === w.intent) return false
  w.log.push({ t: now, from: w.intent, to: d.intent, reason: d.reason })
  if (w.log.length > LOG) w.log.shift()
  w.intent = d.intent
  w.since = 0
  w.goal = null
  w.pause = 0
  return true
}
