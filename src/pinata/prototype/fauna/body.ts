// PROTOTYPE — the body's small state machine under the brain (docs/pinata-logic-and-behaviour.md, decision 1): the
// brain says what it wants (an Intent), the body turns that into a state (which clip plays) and moves it over the
// walkable ground, stepping round what's in the way. It faces +x at yaw 0 and turns toward where it goes, as the jardín's
// visitors do (heading = atan2(-dz, dx)).
import type { Intent } from './brain.ts'
import type { Rng } from './rng.ts'

export type BodyState = 'idle' | 'walk' | 'run' | 'eat' | 'alert' | 'dazed'

export interface MoveWorld {
  walkable(x: number, z: number): boolean
}

export interface Point {
  x: number
  z: number
}

/** the moving part of a piñata */
export interface Mover {
  x: number
  z: number
  yaw: number
  state: BodyState
  /** where it's walking to while it wanders (null: pick one) */
  goal: Point | null
  /** s left standing about before it wanders on */
  pause: number
}

export interface Order {
  intent: Intent
  /** what it reacts to: the gardener, or the alarm it heard */
  from: Point
  /** where its group appeared: it wanders round there */
  home: Point
  /** m/s */
  walk: number
  run: number
  /** run to keep up (a tame piñata falling behind) */
  hurry?: boolean
  /** how far it stops from what it approaches or confronts (m) */
  keep: number
  /** how far from `from` it runs before it stops to look back (m) */
  safe: number
}

/** how far round home it wanders (m) */
export const ROAM = 10
/** the points round a body's rim that must be walkable too (a point test lets half the body into a wall) */
const RIM = 8

/** whether a body of radius `r` can stand at (x, z): its middle and RIM points round its rim are walkable */
export function clear(w: MoveWorld, x: number, z: number, r: number): boolean {
  if (!w.walkable(x, z)) return false
  if (r <= 0) return true
  for (let i = 0; i < RIM; i++) {
    const a = (i / RIM) * Math.PI * 2
    if (!w.walkable(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false
  }
  return true
}

/** the headings it tries, in order, when the straight way is blocked (rad off the wanted heading) */
const TRIES = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]
/** how far ahead it checks the ground (m) */
const PROBE = 0.6
/** the widest detour (rad off its aim) fleeing, confronting and approaching take: any wider and it would step back */
export const AHEAD = 1.3

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function turnTo(m: Mover, heading: number, dt: number) {
  m.yaw += wrap(heading - m.yaw) * Math.min(1, dt * 6)
}

/** one step toward (tx, tz) at `speed`, round obstacles; false when boxed in or already there. skips detours wider than `maxTurn` (rad) */
function stepToward(m: Mover, tx: number, tz: number, speed: number, dt: number, w: MoveWorld, maxTurn = Math.PI, radius = 0): boolean {
  const dx = tx - m.x
  const dz = tz - m.z
  const dist = Math.hypot(dx, dz)
  if (dist < 1e-3) return false
  const want = Math.atan2(-dz, dx)
  const step = Math.min(dist, speed * dt)
  for (const off of TRIES) {
    if (Math.abs(off) > maxTurn) continue
    const a = want + off
    const cx = Math.cos(a)
    const sz = -Math.sin(a)
    const nx = m.x + cx * step
    const nz = m.z + sz * step
    if (!clear(w, m.x + cx * PROBE, m.z + sz * PROBE, radius) || !clear(w, nx, nz, radius)) continue
    m.x = nx
    m.z = nz
    turnTo(m, a, dt)
    return true
  }
  return false
}

function face(m: Mover, p: Point, dt: number) {
  turnTo(m, Math.atan2(-(p.z - m.z), p.x - m.x), dt)
}

/** a walkable spot round home to wander to, or null after a few tries */
function pickGoal(home: Point, w: MoveWorld, r: Rng, radius = 0): Point | null {
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2
    const d = r() * ROAM
    const p = { x: home.x + Math.cos(a) * d, z: home.z + Math.sin(a) * d }
    if (clear(w, p.x, p.z, radius)) return p
  }
  return null
}

export function stepBody(m: Mover, o: Order, w: MoveWorld, dt: number, r: Rng, radius = 0) {
  const toFrom = Math.hypot(o.from.x - m.x, o.from.z - m.z)
  switch (o.intent) {
    case 'flee': {
      if (toFrom >= o.safe) {
        m.state = 'alert'
        face(m, o.from, dt)
        return
      }
      // away from the threat, a few metres ahead each step
      const ux = toFrom > 1e-3 ? (m.x - o.from.x) / toFrom : 1
      const uz = toFrom > 1e-3 ? (m.z - o.from.z) / toFrom : 0
      if (stepToward(m, m.x + ux * 4, m.z + uz * 4, o.run, dt, w, AHEAD, radius)) m.state = 'run'
      else {
        // cornered: it stops and faces what it fled from
        m.state = 'alert'
        face(m, o.from, dt)
      }
      return
    }
    case 'confront':
    case 'approach': {
      if (toFrom <= o.keep) {
        m.state = 'alert'
        face(m, o.from, dt)
        return
      }
      const speed = o.intent === 'confront' || o.hurry ? o.run : o.walk
      const moved = stepToward(m, o.from.x, o.from.z, Math.min(speed, (toFrom - o.keep) / Math.max(dt, 1e-3)), dt, w, AHEAD, radius)
      m.state = moved ? (o.intent === 'confront' || o.hurry ? 'run' : 'walk') : 'alert'
      return
    }
    case 'watch':
      m.state = 'alert'
      face(m, o.from, dt)
      return
    case 'graze':
      m.state = 'eat'
      return
    case 'wander': {
      if (m.pause > 0) {
        m.pause -= dt
        m.state = 'idle'
        return
      }
      if (!m.goal) m.goal = pickGoal(o.home, w, r, radius)
      const g = m.goal
      if (!g || Math.hypot(g.x - m.x, g.z - m.z) < 0.3 || !stepToward(m, g.x, g.z, o.walk, dt, w, Math.PI, radius)) {
        m.goal = null
        m.pause = 2 + r() * 4
        m.state = 'idle'
        return
      }
      m.state = 'walk'
      return
    }
  }
}
