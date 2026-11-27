// PROTOTYPE — the rideable inclines on the stage (walk mode): a ride is a straight path for a level cabin between two
// stops, a boarding zone at each end, and the spot on the floor there the gardener hops out onto. Space in a zone
// hops the gardener in (a short arc) and the cabin carries it to the other end, where it hops out; if the cabin is at
// the far end, Space calls it first (it comes down empty) and the gardener boards when it arrives. The cabin keeps its
// floor level; its uphill underside runs just clear of the incline's lattice (on the top chords, or inside it). The
// ride holds the gardener through GardenerState.ride (the walker, ./walker.ts, rests while it's carried; its capsule
// follows). A hop plays the humans' jump clip (the spring, the tuck, a squash on landing). A jump (the walker's) that
// comes up against a parked cabin boards it too, from wherever it's jumped at. The boarding spots are found with the
// walker's physics queries (a floor under them, the body fitting there), and the cabins are colliders it bumps into.
//
// Horno 3 has two (HORNO3_RIDES): the skip bridge's glazed elevator, from the skip pit to the furnace's top deck (the
// cabin rides on the bridge's top chords, since the glass shaft ends under the deck), and the standalone conveyor
// truss, from its concrete foot into the head house at the end of the stair tower's arm (inside the lattice; the head
// house's floor is the landing, a room of its own).
import type { GardenerState } from '../../jardin/gardener'
import { JUMP } from '../../humano/pose'
import { type Part, type V2, type V3, memberAxes } from '../kit/parts'
import type { BuildingKey } from '../types'
import type { CabinBox } from './walker'

/** what the rides need of the walker */
export interface RideHost {
  /** the top of what's under (x, z) within reach of y, or null */
  floorNear(x: number, z: number, y: number): number | null
  /** whether the body fits standing on y at (x, z) */
  fits(x: number, z: number, y: number): boolean
  /** its feet's height */
  readonly feet: number
  /** in a jump's flight */
  readonly airborne: boolean
  /** a hop out has landed there: stand, and squash */
  land(x: number, y: number, z: number): void
  /** the capsule follows the carried gardener */
  carry(pos: GardenerState['pos']): void
  /** the cabins where they stand now */
  setCabins(boxes: CabinBox[]): void
}

/** the cabin: half its width (across the incline), half its depth (along it, level), its height */
export const CABIN = { hw: 1.1, hd: 0.85, h: 2.3 }
/** how far the cabin's floor stops over the floor it serves (m): parked on the pit's or the foot's top, or at a landing,
 *  its floor never lies in the same plane as theirs (those flickered, and striped the shadow) */
const FLOOR_LIFT = 0.06
/** a hop in or out (s at 1×) and its arc's rise over the straight line (m) */
const HOP_S = 0.75
const HOP_RISE = 1.7
/** a boarding zone's radius round its exit spot (m), and how far off its floor's level the walker may be */
const ZONE_R = 3.2
const ZONE_DY = 1.2
/** a jump boards a parked cabin when it comes within this of its sides (m), no lower than this under its floor */
const JUMP_IN = 0.7
const JUMP_IN_DY = 0.8

export interface RideDef {
  id: string
  name: string
  /** the part the cabin belongs to (its fx tag) */
  part: number
  /** the cabin's floor centre at the bottom and top stops */
  stops: [V3, V3]
  /** uphill, level (unit x, z) */
  uphill: V2
  /** the incline's angle (rad), for the cabin's carriage */
  angle: number
  /** where the gardener lands hopping out, at the bottom and the top */
  exits: [V3, V3]
  /** the ride's time at 1× (s) */
  seconds: number
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/**
 * A ride up an incline member (from → to, its lattice `depth` thick): the cabin rides `on` its top chords or `in`
 * it, from where its floor is at `bottomY` to `topY` (or where its carriage reaches the member's top end, on top).
 */
function inclineRide(world: RideHost, o: { id: string; name: string; part: number; from: V3; to: V3; depth: number; on: 'top' | 'inside'; bottomY: number; topY: number }): RideDef | null {
  const { a, w, n: n0, len } = memberAxes(o.from, o.to)
  void w
  const n: V3 = n0[1] < 0 ? [-n0[0], -n0[1], -n0[2]] : n0
  const hl = Math.hypot(a[0], a[2])
  const uphill: V2 = [a[0] / hl, a[2] / hl]
  const { hw, hd, h } = CABIN
  void hw
  // how far the level cabin reaches across the incline (from its centre, toward the lattice)
  const nHalf = hd * Math.hypot(n[0], n[2]) + (h / 2) * n[1]
  const off = o.on === 'top' ? o.depth / 2 + nHalf + 0.12 : -o.depth / 2 + nHalf + 0.1
  // the cabin's floor centre at s along the member
  const floor = (s: number): V3 => add(add(add(o.from, a, s), n, off), [0, -h / 2, 0])
  const sFor = (y: number) => (y - floor(0)[1]) / a[1]
  const s0 = sFor(o.bottomY)
  let s1 = sFor(o.topY)
  // on top, the carriage (the cabin's uphill underside) stays on the chords
  if (o.on === 'top') s1 = Math.min(s1, len + hd * hl + (h / 2) * a[1] - 0.3)
  const stops: [V3, V3] = [floor(s0), floor(s1)]
  // the exits: the first clear floor beyond each end of the cabin, at that end's level, and a step on
  const exit = (from: V3, dir: 1 | -1, y: number): V3 | null => {
    for (let d = hd + 0.4; d < hd + 8; d += 0.1) {
      const x = from[0] + uphill[0] * d * dir
      const z = from[2] + uphill[1] * d * dir
      // (the floor itself, within a step of the cabin's: not the top of something standing on it, a lattice's chord)
      const f = world.floorNear(x, z, y)
      if (f === null || Math.abs(f - y) > 0.25 || !world.fits(x, z, f)) continue
      // a step further, if that's clear too
      for (const more of [1.2, 0.8, 0.4, 0]) {
        const x2 = x + uphill[0] * more * dir
        const z2 = z + uphill[1] * more * dir
        const f2 = world.floorNear(x2, z2, f)
        if (f2 !== null && Math.abs(f2 - f) < 0.3 && world.fits(x2, z2, f2)) return [x2, f2, z2]
      }
    }
    return null
  }
  const down = exit(stops[0], -1, 0.12)
  const up = exit(stops[1], 1, o.topY)
  if (!down || !up) {
    console.warn(`[edificios walk] ${o.id}: no floor to step off at the ${down ? 'top' : 'bottom'}`)
    return null
  }
  const path = Math.hypot(stops[1][0] - stops[0][0], stops[1][1] - stops[0][1], stops[1][2] - stops[0][2])
  return { id: o.id, name: o.name, part: o.part, stops, uphill, angle: Math.asin(a[1]), exits: [down, up], seconds: Math.min(15, Math.max(10, path / 5.5)) }
}

/** Horno 3's two rides, from its blueprint */
function horno3Rides(parts: readonly Part[], world: RideHost): RideDef[] {
  const find = <K extends Part['kind']>(id: string, kind: K) => {
    const i = parts.findIndex((p) => p.id === id && p.kind === kind)
    return i < 0 ? null : { i, p: parts[i] as Extract<Part, { kind: K }> }
  }
  const out: RideDef[] = []
  const shaft = find('skip-elevator', 'beam')
  const bridge = find('skip-bridge', 'truss')
  const pit = find('skip-pit', 'box')
  const top = find('top-deck', 'deck')
  if (shaft && bridge && pit && top) {
    const r = inclineRide(world, { id: 'skip', name: 'the skip bridge', part: shaft.i, from: shaft.p.from, to: shaft.p.to, depth: bridge.p.depth, on: 'top', bottomY: pit.p.at[1] + pit.p.size[1] + FLOOR_LIFT, topY: top.p.y + FLOOR_LIFT })
    if (r) out.push(r)
  }
  const truss = find('lone-truss', 'truss')
  const foot = find('lone-foot', 'box')
  const head = find('conveyor-head-floor', 'deck')
  if (truss && foot && head) {
    const r = inclineRide(world, { id: 'conveyor', name: 'the conveyor', part: truss.i, from: truss.p.from, to: truss.p.to, depth: truss.p.depth, on: 'inside', bottomY: foot.p.at[1] + foot.p.size[1] + FLOOR_LIFT, topY: head.p.y + FLOOR_LIFT })
    if (r) out.push(r)
  }
  return out
}

export const RIDES: Record<BuildingKey, (parts: readonly Part[], world: RideHost) => RideDef[]> = { horno3: horno3Rides, naveLewis: () => [], arena: () => [], chimeneas: () => [], cintermex: () => [], auditorio: () => [], artes: () => [], papalote: () => [], prieto: () => [], naves: () => [], casaRosa: () => [], ninos: () => [], pista: () => [], oficinas: () => [], salon: () => [], grua: () => [], accesos: () => [] }

type Phase = { k: 'park' } | { k: 'move'; from: 0 | 1; to: 0 | 1; p: number; carry: boolean; board: boolean }

interface Hop {
  ride: number
  /** into the cabin at `end`, or out of it onto that end's exit */
  into: boolean
  end: 0 | 1
  from: V3
  to: V3
  t: number
}

const ease = (t: number) => t * t * (3 - 2 * t)
const yawOf = (x: number, z: number) => Math.atan2(-z, x)

/** the rides' state: where each cabin is, and the gardener's hop or ride */
export class Rides {
  defs: RideDef[] = []
  /** each cabin's place along its path, 0 bottom … 1 top */
  u: number[] = []
  phase: Phase[] = []
  hop: Hop | null = null
  /** the ride carrying the gardener, if any */
  riding = -1
  /** seconds since a hop landed (its squash plays out), or null */
  private landed: number | null = null
  /** the line the HUD shows */
  prompt = ''
  constructor(
    private world: RideHost,
    private g: GardenerState,
  ) {}

  setDefs(defs: RideDef[]) {
    this.defs = defs
    this.u = defs.map(() => 0)
    this.phase = defs.map(() => ({ k: 'park' }))
    this.hop = null
    this.riding = -1
    if (this.g.ride) this.g.ride = undefined
  }

  /** a cabin's floor centre now */
  cabinAt(i: number): V3 {
    const d = this.defs[i]!
    return lerp(d.stops[0], d.stops[1], this.u[i]!)
  }

  /** the ride and end whose boarding zone the free gardener stands in */
  zone(): { ride: number; end: 0 | 1 } | null {
    if (this.hop || this.riding >= 0) return null
    const p = this.g.pos
    for (let i = 0; i < this.defs.length; i++)
      for (const end of [0, 1] as const) {
        const e = this.defs[i]!.exits[end]
        if (Math.hypot(p.x - e[0], p.z - e[2]) < ZONE_R && Math.abs(this.world.feet - e[1]) < ZONE_DY) return { ride: i, end }
      }
    return null
  }

  /** Space: jump in, or call the cabin */
  press() {
    const z = this.zone()
    if (!z) return
    const ph = this.phase[z.ride]!
    const at = this.u[z.ride]!
    if (ph.k === 'park' && at === z.end) this.hopIn(z.ride, z.end)
    else if (ph.k === 'park') this.phase[z.ride] = { k: 'move', from: at as 0 | 1, to: z.end, p: 0, carry: false, board: true }
    else if (ph.k === 'move' && !ph.carry && ph.to === z.end) ph.board = true
  }

  private hopIn(ride: number, end: 0 | 1) {
    const p = this.g.pos
    this.hop = { ride, into: true, end, from: [p.x, p.y, p.z], to: this.cabinAt(ride), t: 0 }
    this.g.goal = null
    this.g.ride = { clip: 'jump', time: JUMP.period + JUMP.takeoff }
  }

  /** a jump in the air beside a parked cabin: the ride and the end it's parked at */
  private jumpedAt(): { ride: number; end: 0 | 1 } | null {
    const g = this.g
    if (!this.world.airborne || this.hop || this.riding >= 0) return null
    for (let i = 0; i < this.defs.length; i++) {
      const u = this.u[i]!
      if (this.phase[i]!.k !== 'park' || (u !== 0 && u !== 1)) continue
      const c = this.cabinAt(i)
      const [ux, uz] = this.defs[i]!.uphill
      const dx = g.pos.x - c[0]
      const dz = g.pos.z - c[2]
      if (Math.abs(dx * ux + dz * uz) < CABIN.hd + JUMP_IN && Math.abs(-dx * uz + dz * ux) < CABIN.hw + JUMP_IN && g.pos.y > c[1] - JUMP_IN_DY && g.pos.y < c[1] + CABIN.h / 2) return { ride: i, end: u }
    }
    return null
  }

  /** one frame: the cabins move, the hop arcs, the carried gardener follows its cabin */
  update(dt: number, speed: number) {
    const g = this.g
    const j = this.jumpedAt()
    if (j) this.hopIn(j.ride, j.end)
    for (let i = 0; i < this.defs.length; i++) {
      const ph = this.phase[i]!
      if (ph.k !== 'move') continue
      const d = this.defs[i]!
      ph.p = Math.min(1, ph.p + (dt * speed) / d.seconds)
      this.u[i] = ph.from + (ph.to - ph.from) * ease(ph.p)
      if (ph.p < 1) continue
      this.u[i] = ph.to
      this.phase[i] = { k: 'park' }
      if (ph.carry) {
        // arrived: hop out onto the landing
        const c = this.cabinAt(i)
        this.riding = -1
        this.hop = { ride: i, into: false, end: ph.to, from: c, to: d.exits[ph.to], t: 0 }
      } else if (ph.board) {
        const z = this.zone()
        if (z && z.ride === i && z.end === ph.to) this.hopIn(i, ph.to)
      }
    }
    const h = this.hop
    if (h) {
      h.t = Math.min(1, h.t + (dt * Math.min(2, Math.max(1, speed))) / HOP_S)
      const q = lerp(h.from, h.to, h.t)
      g.pos.set(q[0], q[1] + HOP_RISE * 4 * h.t * (1 - h.t), q[2])
      // the jump clip: from the spring into the tuck, held till it's down
      if (g.ride) g.ride.time = JUMP.period + Math.min(JUMP.air, JUMP.takeoff + h.t * HOP_S * 1.2)
      const dx = h.to[0] - h.from[0]
      const dz = h.to[2] - h.from[2]
      if (Math.hypot(dx, dz) > 0.05) g.yaw = yawOf(dx, dz)
      if (h.t >= 1) {
        this.hop = null
        if (h.into) {
          // aboard: off to the other end
          const to = (1 - h.end) as 0 | 1
          this.riding = h.ride
          this.phase[h.ride] = { k: 'move', from: h.end, to, p: 0, carry: true, board: false }
          const d = this.defs[h.ride]!
          g.yaw = yawOf(d.uphill[0] * (to ? 1 : -1), d.uphill[1] * (to ? 1 : -1))
          this.landed = 0
        } else {
          // down on the landing: the walker takes over, playing the squash
          this.world.land(h.to[0], h.to[1], h.to[2])
        }
      }
    }
    if (this.riding >= 0) {
      const c = this.cabinAt(this.riding)
      g.pos.set(c[0], c[1], c[2])
      // aboard: the hop's squash, then standing
      if (this.landed !== null && g.ride) {
        this.landed += dt * Math.min(2, Math.max(1, speed))
        if (this.landed < JUMP.end - JUMP.land) g.ride.time = JUMP.period + JUMP.land + this.landed
        else {
          g.ride = { clip: 'idle' }
          this.landed = null
        }
      }
    }
    // a carried gardener's capsule goes with it; the cabins block the walker where they stand
    if (this.hop || this.riding >= 0) this.world.carry(g.pos)
    this.world.setCabins(this.defs.map((d, i) => ({ c: this.cabinAt(i), uphill: d.uphill, hw: CABIN.hw, hd: CABIN.hd, h: CABIN.h })))
    this.prompt = this.say()
  }

  private say() {
    if (this.riding >= 0) {
      const ph = this.phase[this.riding]!
      return `Riding ${ph.k === 'move' && ph.to === 1 ? 'up' : 'down'} ${this.defs[this.riding]!.name}…`
    }
    if (this.hop) return ''
    const z = this.zone()
    if (!z) return ''
    const d = this.defs[z.ride]!
    const ph = this.phase[z.ride]!
    if (ph.k === 'move') return `The cabin is coming ${ph.to === 1 ? 'up' : 'down'} ${d.name}…`
    if (this.u[z.ride] === z.end) return `Space: jump in (${d.name}, ${z.end ? 'down' : 'up'})`
    return `Space: call the cabin (${d.name})`
  }
}
