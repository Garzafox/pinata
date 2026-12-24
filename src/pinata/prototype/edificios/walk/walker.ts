// PROTOTYPE — walk mode's character: a kinematic capsule run by Rapier's KinematicCharacterController among the
// blueprint's fixed colliders (./colliders.ts), driving the gardener as a puppet (GardenerState.ride: its walk, idle or
// jump clip). It owns the movement: the keys, relative to the camera (Shift runs), at the speed slider's pace; gravity;
// the jump (a crouch, about JUMP_RISE of rise, air control, timed by √speed like the gardener's own); falling off an
// unrailed edge. The controller slides it along walls, steps it up small steps (AUTOSTEP) and snaps it down them
// (SNAP), and climbs slopes up to MAX_SLOPE; on a flight it follows the ramp (the stair assist: the flight's rise is
// added to the stride, at the pace along the treads), whatever the flight's pitch. The ride cabins are colliders too,
// moved each frame; while a ride carries the gardener the controller rests and the capsule just follows it. Given the
// page's legs (the park's: ../../mundo/stamina.ts), it walks at their pace and Shift sprints on their stamina.
import * as THREE from 'three'
import type { RapierContext } from '@react-three/rapier'
import type { GardenerState } from '../../jardin/gardener'
import { JUMP } from '../../humano/pose'
import { shoveStep } from '../../mundo/guard'
import type { Legs } from '../../mundo/stamina'
import type { V2, V3 } from '../kit/parts'
import type { ColliderSpec, Room, StairSpan, WalkColliders } from './colliders'

type Rapier = RapierContext['rapier']
type RWorld = RapierContext['world']
type RCollider = ReturnType<RWorld['createCollider']>
type Controller = ReturnType<RWorld['createCharacterController']>

/** the capsule: radius, height (feet to crown), and the controller's skin (the gap it keeps round everything) */
export const BODY_R = 0.3
export const BODY_H = 1.7
const HALF = BODY_H / 2
const SKIN = 0.02
/** the camera's ball (m), and the pipes and posts thinner than this it looks past */
const CAMERA_R = 0.25
const THIN_R = 0.5
/** the controller: the tallest step it walks up, the furthest it snaps down, the steepest slope it climbs (off a flight) */
export const AUTOSTEP = 0.45
/** the room an autostep needs on top of the step (m) */
const STEP_WIDTH = 0.2
export const SNAP = 0.5
export const MAX_SLOPE = (45 * Math.PI) / 180
/** paces at 1× (m/s): the gardener's walk and run */
export const WALK = 2.2
export const RUN = 4.2
/** the jump at 1×: its rise (m), gravity (m/s², a little more on the way down), the fastest fall; at the speed
 *  slider's s× it rises as high, in 1/√s the time */
export const JUMP_RISE = 1.05
const GRAVITY = 16
const FALL = 1.25
const TERMINAL = 18
const LAUNCH = Math.sqrt(2 * GRAVITY * JUMP_RISE)
/** a fall longer than this (s at 1×) plays the jump's tuck, and lands with its squash */
const FALLING = 0.18

/** a jump or a fall under way (the jump clip's phases) */
interface Air {
  phase: 'crouch' | 'air' | 'land'
  /** seconds into the phase, at the jump's pace (√speed) */
  t: number
}

/** the ride cabins as the walker bumps into them: each one's floor centre and its uphill direction */
export interface CabinBox {
  c: V3
  uphill: V2
  hw: number
  hd: number
  h: number
}

export class Walker {
  ready = false
  /** the capsule's centre */
  readonly at = new THREE.Vector3(8, 0.12 + HALF + SKIN, 40)
  yaw = Math.PI / 2
  vy = 0
  grounded = false
  air: Air | null = null
  /** set by the page (Space away from a cabin): read on the next update */
  wantJump = false
  /** how long it has been off the ground without jumping (s at the jump's pace) */
  private falling = 0
  /** how long a goal has been held up (s) */
  private stuck = 0
  /** the stair it's on, if any */
  stair: StairSpan | null = null
  rooms: Room[] = []
  stairs: StairSpan[] = []
  /** the colliders, by what they're for (for the report) */
  counts: Record<string, number> = {}
  /** the controller's cost: the last update's and a running mean (ms) */
  readonly cost = { last: 0, mean: 0 }
  private world: RWorld | null = null
  private rapier: Rapier | null = null
  private kcc: Controller | null = null
  /** the queries' ray and body shape (made once) */
  private ray: InstanceType<Rapier['Ray']> | null = null
  private shape: InstanceType<Rapier['Capsule']> | null = null
  /** the body a hair smaller than the capsule (the controller's skin less): what "overlapping something" tests */
  private core: InstanceType<Rapier['Capsule']> | null = null
  private body: RCollider | null = null
  private statics: RCollider[] = []
  private cabins: RCollider[] = []
  private readonly keys = new Set<string>()
  private readonly fwd = new THREE.Vector3()
  /** where the capsule last stood touching nothing */
  private readonly safe = new THREE.Vector3(8, 0.12 + HALF + SKIN, 40)
  /** colliders a query ignores: the capsule and the cabins */
  private readonly own = new Set<number>()
  /** each fixed collider's part and role, by handle (for `hits`) */
  private readonly names = new Map<number, string>()
  /** the handles of the floors and ramps: what it may be lifted up out of */
  private readonly floors = new Set<number>()
  /** the handles of what the camera looks past: the rails, and pipes and posts thinner than THIN_R */
  private readonly thin = new Set<number>()
  /** the camera's ball (made once) */
  private ball: InstanceType<Rapier['Ball']> | null = null
  /** what the controller ran into on the last update (dev) */
  hits: string[] = []
  private readonly notOwn = (c: RCollider) => !this.own.has(c.handle)
  private readonly blocksView = (c: RCollider) => !this.own.has(c.handle) && !this.thin.has(c.handle)

  /** puts the blueprint's colliders in the world, and the capsule and its controller */
  build(world: RWorld, rapier: Rapier, cols: WalkColliders) {
    this.dispose()
    this.world = world
    this.rapier = rapier
    this.stairs = cols.stairs
    this.rooms = cols.rooms
    this.counts = {}
    for (const c of cols.colliders) {
      const desc = this.desc(rapier, c)
      if (!desc) {
        console.warn(`[edificios walk] ${c.id}: its ${c.shape.k} collider is degenerate`)
        continue
      }
      desc.setTranslation(...c.at).setRotation({ x: c.rot[0], y: c.rot[1], z: c.rot[2], w: c.rot[3] })
      const col = world.createCollider(desc)
      this.statics.push(col)
      this.names.set(col.handle, `${c.role} ${c.id}`)
      if (c.role === 'floor' || c.role === 'ramp') this.floors.add(col.handle)
      if (c.role === 'rail' || ((c.shape.k === 'capsule' || c.shape.k === 'cylinder') && c.shape.r < THIN_R)) this.thin.add(col.handle)
      this.counts[c.role] = (this.counts[c.role] ?? 0) + 1
    }
    this.body = world.createCollider(rapier.ColliderDesc.capsule(HALF - BODY_R, BODY_R).setTranslation(this.at.x, this.at.y, this.at.z))
    this.own.add(this.body.handle)
    const k = world.createCharacterController(SKIN)
    k.setUp({ x: 0, y: 1, z: 0 })
    k.setSlideEnabled(true)
    k.enableAutostep(AUTOSTEP, STEP_WIDTH, true)
    k.enableSnapToGround(SNAP)
    k.setMaxSlopeClimbAngle(MAX_SLOPE)
    k.setMinSlopeSlideAngle(MAX_SLOPE + 0.1)
    k.setApplyImpulsesToDynamicBodies(false)
    this.kcc = k
    // the broad phase takes the new colliders in on a step (the queries need them before the page's first step)
    world.step()
    this.ready = true
  }

  private desc(rapier: Rapier, c: ColliderSpec) {
    const s = c.shape
    switch (s.k) {
      case 'cuboid':
        return rapier.ColliderDesc.cuboid(...s.half)
      case 'capsule':
        return rapier.ColliderDesc.capsule(s.half, s.r)
      case 'cylinder':
        return rapier.ColliderDesc.cylinder(s.half, s.r)
      case 'hull':
        return rapier.ColliderDesc.convexHull(s.points)
      case 'trimesh':
        return rapier.ColliderDesc.trimesh(s.vertices, s.indices)
    }
  }

  /** takes everything out of the world again */
  dispose() {
    const w = this.world
    this.ready = false
    if (!w) return
    try {
      for (const c of [...this.statics, ...this.cabins]) w.removeCollider(c, false)
      if (this.body) w.removeCollider(this.body, false)
      if (this.kcc) w.removeCharacterController(this.kcc)
    } catch {
      // (the world went first)
    }
    this.statics = []
    this.cabins = []
    this.body = null
    this.kcc = null
    this.own.clear()
    this.names.clear()
    this.floors.clear()
    this.thin.clear()
    this.ray = null
    this.ball = null
    this.shape = null
    this.core = null
    this.world = null
  }

  get colliderCount() {
    return this.statics.length
  }

  /** the feet's height (the capsule's bottom) */
  get feet() {
    return this.at.y - HALF - SKIN
  }

  /** the keys it walks by (the page forwards them) */
  key(k: string, down: boolean) {
    if (down) this.keys.add(k)
    else this.keys.delete(k)
  }
  clearKeys() {
    this.keys.clear()
  }

  // ── queries (the rides' boarding spots, putting the walker down) ────────────────────────────────────────────────

  /** the top of what's under (x, z), from y + `above` down to y − `below`; null where there's nothing */
  floorNear(x: number, z: number, y: number, above = 0.7, below = 0.7): number | null {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return null
    const ray = (this.ray ??= new r.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }))
    ray.origin = { x, y: y + above, z }
    ray.dir = { x: 0, y: -1, z: 0 }
    const hit = w.castRay(ray, above + below, true, undefined, undefined, undefined, undefined, this.notOwn)
    return hit ? y + above - hit.timeOfImpact : null
  }

  /**
   * How far the camera may stand from `from` along the unit `dir`, out to `max` (m): a ball of CAMERA_R swept out to
   * the first wall, floor, roof or patch of ground it meets (it looks past the rails, the cabins and thin pipes; what it
   * starts touching it leaves). `max` when nothing is in the way.
   */
  viewReach(from: THREE.Vector3, dir: THREE.Vector3, max: number) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return max
    this.ball ??= new r.Ball(CAMERA_R)
    const hit = w.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.ball, 0, max, false, undefined, undefined, undefined, undefined, this.blocksView)
    return hit ? hit.time_of_impact : max
  }

  /** whether the body fits standing on y at (x, z), touching nothing */
  fits(x: number, z: number, y: number) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return false
    this.shape ??= new r.Capsule(HALF - BODY_R, BODY_R)
    return !w.intersectionWithShape({ x, y: y + HALF + SKIN + 0.04, z }, { x: 0, y: 0, z: 0, w: 1 }, this.shape, undefined, undefined, undefined, undefined, this.notOwn)
  }

  /**
   * Whether the body overlaps something where it stands now: the capsule less the controller's skin, in place (not
   * lifted, as `fits` is: under a lattice's sloping brace, lifted, it would touch the brace it's only standing under)
   */
  overlapping() {
    return this.overlapsAt(this.at.x, this.at.y, this.at.z)
  }

  /** whether what the body overlaps, its centre at (x, y, z), is all floors (it has sunk into, and may be lifted out of) */
  private inFloors(x: number, y: number, z: number) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return false
    this.core ??= new r.Capsule(HALF - BODY_R, BODY_R - SKIN)
    let floors = true
    w.intersectionsWithShape({ x, y: y + SKIN, z }, { x: 0, y: 0, z: 0, w: 1 }, this.core, (c) => (floors = this.floors.has(c.handle)), undefined, undefined, undefined, undefined, this.notOwn)
    return floors
  }

  /** whether the body, its centre at (x, y, z), overlaps something (as `overlapping`) */
  private overlapsAt(x: number, y: number, z: number) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return false
    this.core ??= new r.Capsule(HALF - BODY_R, BODY_R - SKIN)
    return !!w.intersectionWithShape({ x, y: y + SKIN, z }, { x: 0, y: 0, z: 0, w: 1 }, this.core, undefined, undefined, undefined, undefined, this.notOwn)
  }

  /** (dev) the colliders holding a point */
  whatAt(x: number, y: number, z: number) {
    const out: string[] = []
    this.world?.intersectionsWithPoint({ x, y, z }, (c) => {
      if (!this.own.has(c.handle)) out.push(this.names.get(c.handle) ?? '?')
      return true
    })
    return out
  }

  /** (dev) the first collider straight up from a point, within `max` m */
  above(x: number, y: number, z: number, max = 8) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return null
    const ray = (this.ray ??= new r.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }))
    ray.origin = { x, y, z }
    ray.dir = { x: 0, y: 1, z: 0 }
    const hit = w.castRay(ray, max, false, undefined, undefined, undefined, undefined, this.notOwn)
    return hit ? `${this.names.get(hit.collider.handle) ?? '?'} ${hit.timeOfImpact.toFixed(2)}` : null
  }

  /** puts the walker down at (x, z) on the floor under y + 1 (on top, if that's inside something; or at y if there's
   *  nothing under it) */
  place(x: number, y: number, z: number) {
    let f = this.floorNear(x, z, y, 1, 3)
    if (f !== null && f > y + 1 - 1e-3) f = this.floorNear(x, z, y, 120, 123)
    f ??= y
    this.at.set(x, f + HALF + SKIN, z)
    this.unstick()
    this.safe.copy(this.at)
    this.body?.setTranslation(this.at)
    this.vy = 0
    this.air = null
    this.falling = 0
    this.grounded = true
  }

  /** a capsule put down (or come to rest) overlapping something is lifted clear of it, a few cm at a time up to 0.6 m
   *  (the controller won't move a body out of a collider it starts in) */
  private unstick() {
    for (let k = 0; k < 12 && !this.fits(this.at.x, this.at.z, this.feet - 0.02); k++) this.at.y += 0.05
  }

  /** the capsule follows a carried gardener (feet at pos) */
  carry(pos: THREE.Vector3) {
    this.at.set(pos.x, pos.y + HALF + SKIN, pos.z)
    this.safe.copy(this.at)
    this.body?.setTranslation(this.at)
    this.vy = 0
    this.air = null
    this.falling = 0
  }

  /** a hop out of a cabin has landed at (x, y, z): standing there, the landing's squash */
  land(x: number, y: number, z: number) {
    this.place(x, y, z)
    this.air = { phase: 'land', t: 0 }
  }

  /** in a jump's (or a fall's) flight */
  get airborne() {
    return this.air?.phase === 'air'
  }

  /** the cabins where they are now */
  setCabins(boxes: CabinBox[]) {
    const w = this.world
    const r = this.rapier
    if (!w || !r) return
    while (this.cabins.length < boxes.length) {
      const b = boxes[this.cabins.length]!
      const c = w.createCollider(r.ColliderDesc.cuboid(b.hw, (b.h + 0.3) / 2, b.hd))
      this.own.add(c.handle)
      this.cabins.push(c)
    }
    boxes.forEach((b, i) => {
      const c = this.cabins[i]!
      c.setTranslation({ x: b.c[0], y: b.c[1] + (b.h - 0.3) / 2, z: b.c[2] })
      // (its x across the incline, its z uphill)
      const yaw = Math.atan2(b.uphill[0], b.uphill[1])
      c.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    })
  }

  /**
   * The flight under the walker at (x, z) with its feet at y: the flight, how far along it (m, plan), its length and
   * direction (plan), and its pitch (tan).
   */
  private stairAt(x: number, z: number, y: number): { s: StairSpan; t: number; len: number; dir: V2; m: number } | null {
    let best: { s: StairSpan; t: number; len: number; dir: V2; m: number } | null = null
    let bestDy = 0.35
    for (const s of this.stairs) {
      const dx = s.to[0] - s.from[0]
      const dz = s.to[2] - s.from[2]
      const len = Math.hypot(dx, dz)
      const dir: V2 = [dx / len, dz / len]
      const qx = x - s.from[0]
      const qz = z - s.from[2]
      const t = qx * dir[0] + qz * dir[1]
      if (t < -0.6 || t > len + 0.6 || Math.abs(-qx * dir[1] + qz * dir[0]) > s.half + 0.1) continue
      const m = (s.to[1] - s.from[1]) / len
      const dy = Math.abs(y - Walker.stairFeet(s, t, len, m))
      if (dy < bestDy) {
        bestDy = dy
        best = { s, t, len, dir, m }
      }
    }
    return best
  }

  /**
   * Where the capsule's feet ride over a flight at t along it: its round foot (and skin) rests on the pitch
   * (R + skin)·(1/cosθ − 1) above the treads' line (so it starts rising a little before the foot of the flight, where it
   * first touches the ramp), between the floors at its ends.
   */
  private static stairFeet(s: StairSpan, t: number, len: number, m: number) {
    const lift = (BODY_R + SKIN) * (Math.sqrt(1 + m * m) - 1)
    return s.from[1] + Math.max(0, Math.min(s.to[1] - s.from[1], m * t + lift))
  }

  /**
   * One frame of walking: the keys (when `active`; or the gardener's goal, a tap or a script's waypoint), the jump,
   * gravity, the controller's move, and the gardener put where the capsule is, playing the walk (at a stride matching
   * its pace: `clipStride` is the walk clip's metres a second at 1× for this body), the idle or the jump; `legs`, the
   * page's pace and sprint (without them, Shift runs freely), stepped only while `active`.
   */
  update(dt: number, speed: number, active: boolean, camera: THREE.Camera, g: GardenerState, clipStride: number, legs?: Legs) {
    const k = this.kcc
    const body = this.body
    if (!this.ready || !k || !body) return
    const t0 = performance.now()
    const root = Math.sqrt(speed)
    // overlapping something (it shouldn't, but the controller lets it settle a few cm into a floor, more now and then at
    // speed, and a thin collider met at speed can let it in): up out of a floor it has sunk into, else back to where it
    // last stood clear, else up out of whatever it's in
    const clear = () => !this.overlapping()
    if (!clear()) {
      const y0 = this.at.y
      // (only out of floors: lifted out of a wall it has grazed, it would climb it a few cm a frame)
      if (this.inFloors(this.at.x, this.at.y, this.at.z)) for (let k = 0; k < 4 && !clear(); k++) this.at.y += 0.04
      if (!clear()) {
        this.at.y = y0
        if (this.safe.distanceTo(this.at) < 3 && this.fits(this.safe.x, this.safe.z, this.safe.y - HALF - SKIN - 0.02)) this.at.copy(this.safe)
        else this.unstick()
      }
      body.setTranslation(this.at)
    } else this.safe.copy(this.at)
    const startClear = clear()
    // the keys, relative to where the camera looks
    let mx = 0
    let mz = 0
    let goalLeft = Infinity
    const keys = this.keys
    if (active) {
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
      const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0)
      if (f || r) {
        camera.getWorldDirection(this.fwd)
        this.fwd.y = 0
        this.fwd.normalize()
        mx = this.fwd.x * f - this.fwd.z * r
        mz = this.fwd.z * f + this.fwd.x * r
        const l = Math.hypot(mx, mz)
        mx /= l
        mz /= l
        g.goal = null
      } else if (g.goal) {
        // a goal (a tap, or a script's waypoint): straight at it, stopping on it (or where it can get no closer)
        mx = g.goal.x - this.at.x
        mz = g.goal.z - this.at.z
        const l = Math.hypot(mx, mz)
        if (l < 0.15 || this.stuck > 0.6) {
          g.goal = null
          this.stuck = 0
          mx = mz = 0
        } else {
          mx /= l
          mz /= l
          goalLeft = l
        }
      }
    }
    const moving = mx !== 0 || mz !== 0
    // (only the walker that has the gardener steps its legs: every woken zone's runs each frame)
    const gait = legs && (active ? legs.step(dt, moving, keys.has('shift')) : legs.pace)
    const pace = (gait === undefined ? (keys.has('shift') ? RUN : WALK) : WALK * gait) * speed
    if (moving) {
      let turn = Math.atan2(-mz, mx) - this.yaw
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      this.yaw += turn * Math.min(1, dt * 10)
    }
    // the jump: asked for on the ground (or as the last one lands), never in the air
    const ask = this.wantJump
    this.wantJump = false
    if (ask && active && (this.grounded || this.air?.phase === 'land') && this.air?.phase !== 'crouch' && this.air?.phase !== 'air') this.air = { phase: 'crouch', t: 0 }
    const a = this.air
    if (a) a.t += dt * root
    if (a?.phase === 'crouch' && a.t >= JUMP.takeoff) {
      this.air = { phase: 'air', t: 0 }
      this.vy = LAUNCH * root
      this.grounded = false
    }
    // gravity (the jump's, at the slider's pace)
    this.vy = Math.max(-TERMINAL * root, this.vy - GRAVITY * (this.vy < 0 ? FALL : 1) * speed * dt)
    const stride = Math.min(pace * dt, goalLeft)
    const push = g.push ?? 0
    g.push = 0
    const shoved = shoveStep(g.shove, dt)
    let hx = mx * stride + Math.cos(this.yaw) * push + (shoved?.x ?? 0)
    let hz = mz * stride - Math.sin(this.yaw) * push + (shoved?.z ?? 0)
    let dy = this.vy * dt
    // on a flight (not rising in a jump; coming down onto one lands on it): along its treads at the pace, rising (or
    // falling) with it, whatever its pitch
    const st = this.vy <= 0 && this.air?.phase !== 'crouch' ? this.stairAt(this.at.x, this.at.z, this.feet) : null
    this.stair = st?.s ?? null
    if (st) {
      const cos = 1 / Math.sqrt(1 + st.m * st.m)
      const along = hx * st.dir[0] + hz * st.dir[1]
      // (on the treads, kept in the flight's lane: it slides down its handrails, never presses into them; off its ends,
      // on the floors, it steps aside freely)
      let across = -hx * st.dir[1] + hz * st.dir[0]
      if (st.t > 0.05 && st.t < st.len - 0.05) {
        const lane = Math.max(0, st.s.half - BODY_R - 0.1)
        const l0 = -(this.at.x - st.s.from[0]) * st.dir[1] + (this.at.z - st.s.from[2]) * st.dir[0]
        across = Math.max(-lane, Math.min(lane, l0 + across)) - l0
      }
      const a2 = along * cos
      hx = st.dir[0] * a2 - st.dir[1] * across
      hz = st.dir[1] * a2 + st.dir[0] * across
      // (a hair over the ramp, so the controller only meets the rails and whatever's in the way)
      dy = Walker.stairFeet(st.s, st.t + a2, st.len, st.m) + 0.01 - this.feet
      this.vy = 0
      k.setMaxSlopeClimbAngle((80 * Math.PI) / 180)
      k.setMinSlopeSlideAngle((85 * Math.PI) / 180)
      k.disableSnapToGround()
    } else {
      k.setMaxSlopeClimbAngle(MAX_SLOPE)
      k.setMinSlopeSlideAngle(MAX_SLOPE + 0.1)
      if (this.vy > 0) k.disableSnapToGround()
      else k.enableSnapToGround(SNAP)
    }
    type Move = { x: number; y: number; z: number }
    const move = (f: number): Move => {
      k.computeColliderMovement(body, { x: hx * f, y: dy, z: hz * f }, undefined, undefined, this.notSelf)
      const m = k.computedMovement()
      return { x: m.x, y: m.y, z: m.z }
    }
    let mv = move(1)
    // the autostep, its round foot landing on an edge, can rise well over AUTOSTEP in a stride (0.69 m onto a hedge, onto
    // a bollard or a chain): a rise like that, off a flight and out of a jump's ascent, is taken without the step
    const overstep = !st && this.vy <= 0 && mv.y > AUTOSTEP + 0.03
    if (overstep) {
      k.disableAutostep()
      mv = move(1)
    }
    // the controller doesn't resolve the contacts it makes: sliding at speed along a wall (or into the corner where a
    // floor meets one) it can end a move a few cm inside, and the recovery above only puts it back where it last stood
    // clear, to make the same move again, for good. A move ending inside something, from clear, is taken shorter (up to
    // a few cm, as out of a floor it has settled into, it may lift out of it, but never out of a wall), or not at all
    if (startClear && this.overlapsAt(this.at.x + mv.x, this.at.y + mv.y, this.at.z + mv.z)) {
      const lift = (m: Move): Move | null => {
        if (!this.inFloors(this.at.x + m.x, this.at.y + m.y, this.at.z + m.z)) return null
        for (let j = 0; j <= 4; j++) if (!this.overlapsAt(this.at.x + m.x, this.at.y + m.y + j * 0.04, this.at.z + m.z)) return { x: m.x, y: m.y + j * 0.04, z: m.z }
        return null
      }
      let ok = lift(mv)
      for (const f of [0.5, 0.25]) if (!ok) ok = lift(move(f))
      mv = ok ?? { x: 0, y: Math.max(0, mv.y), z: 0 }
      if (!ok && this.overlapsAt(this.at.x, this.at.y + mv.y, this.at.z)) mv.y = 0
    }
    if (overstep) k.enableAutostep(AUTOSTEP, STEP_WIDTH, true)
    if (import.meta.env.DEV) {
      this.hits.length = 0
      for (let i = 0; i < k.numComputedCollisions(); i++) {
        const c = k.computedCollision(i)?.collider
        if (c) this.hits.push(this.names.get(c.handle) ?? (this.own.has(c.handle) ? 'cabin' : '?'))
      }
    }
    this.at.set(this.at.x + mv.x, this.at.y + mv.y, this.at.z + mv.z)
    // (walking at a goal but held up: it gives up on it after a while)
    this.stuck = g.goal && Math.hypot(mv.x, mv.z) < 0.25 * Math.hypot(hx, hz) ? this.stuck + dt : 0
    body.setTranslation(this.at)
    // bumped its head: the rise stops
    if (dy > 0 && mv.y < dy - 1e-3 && !st) this.vy = Math.min(this.vy, 0)
    this.grounded = (k.computedGrounded() || !!st) && this.vy <= 0
    if (this.grounded) {
      this.vy = 0
      if (this.air?.phase === 'air') this.air = { phase: 'land', t: 0 }
      this.falling = 0
    } else if (!this.air || this.air.phase === 'land') {
      // off an edge: after a moment, the jump's tuck
      this.falling += dt * root
      if (this.falling > FALLING) this.air = { phase: 'air', t: JUMP.air - JUMP.takeoff }
    }
    // the landing's squash plays out (walking on cuts it short)
    const l = this.air
    if (l?.phase === 'land' && (l.t >= JUMP.end - JUMP.land || (moving && l.t > 0.1))) this.air = null
    // the puppet: its feet on the floor under the capsule (it settles a few cm into it), on a flight on the treads' line
    // (under the capsule's round foot)
    let y = this.feet
    if (this.grounded && !st) {
      const f = this.floorNear(this.at.x, this.at.z, this.feet, 0.3, 0.1)
      if (f !== null) y = f
    }
    if (st) {
      const t = (this.at.x - st.s.from[0]) * st.dir[0] + (this.at.z - st.s.from[2]) * st.dir[1]
      y = Math.min(y, st.s.from[1] + Math.max(0, Math.min(st.s.to[1] - st.s.from[1], st.m * t)))
    }
    g.pos.set(this.at.x, y, this.at.z)
    g.yaw = this.yaw
    const air = this.air
    if (air) {
      const time = JUMP.period + (air.phase === 'crouch' ? Math.min(air.t, JUMP.takeoff) : air.phase === 'air' ? Math.min(JUMP.takeoff + air.t, JUMP.air) : JUMP.land + air.t)
      g.ride = { clip: 'jump', time }
    } else if (moving) {
      const along = st ? st.len / Math.hypot(st.len, st.s.to[1] - st.s.from[1]) : 1
      g.ride = { clip: 'walk', speed: (pace * (0.5 + 0.5 * along)) / clipStride }
    } else g.ride = { clip: 'idle' }
    const ms = performance.now() - t0
    this.cost.last = ms
    this.cost.mean += (ms - this.cost.mean) * 0.05
  }

  /** the controller moves among the fixed colliders and the cabins, never into its own capsule */
  private readonly notSelf = (c: RCollider) => c.handle !== this.body?.handle
}
