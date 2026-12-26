// PROTOTYPE — the gardener: who you are when exploring (in edit mode you're the cursor instead). Dressed in the
// outfit made in the Vestidor (../vestidor), held by the page (Garden) and passed down, so it can re-dress the
// gardener the moment the Vestidor closes. Tap or click the ground to walk there;
// on a keyboard WASD / the arrows walk too, relative to the camera (shift runs), and so does a joystick's push
// (GardenerState.stick, ../mundo/stick.ts: the park's on a phone, where taps don't walk). It keeps out of the water
// and off the pieces, and to the park round the plot (60 m out, or wherever the page's `world` allows). The camera
// follows it: whatever angle and distance you've orbited to, it keeps them as the gardener moves.
// JUMPING (optional, the `jump` prop; the edificios stage's walk mode): the page asks for a jump through
// GardenerState.wantJump. From the ground, it crouches, springs up about JUMP_RISE and comes down under gravity, steered
// in the air as on the ground; it lands on whatever floor the world's `air` gives under it (a ledge it has cleared, or
// a lower one off an edge), playing the humans' jump clip (../humano/pose.ts JUMP) as it goes. No double jumps.
// HAND ACTIONS (the park's feeding, ../parque): while GardenerState.act is set it stands still and plays that clip
// (pick, throw, shake, offer, sow) on the action's own clock, a one-shot clearing itself at its end; whatever the page puts
// in GardenerState.hold is carried in the right hand (the rig's handR bone). An act marked `free` lets a tap's goal
// stand, and a walk key or a goal sets GardenerState.wantMove for the page to end it. GardenerState.push moves it that
// far ahead, unless a sprint runs through the act. GardenerState.shove moves it a set distance in a set time. The
// obstacles that stop its walk also stop both.
// While something carries the gardener (the ride above: a landmark zone's walker) the action's clock still runs, so a
// one-shot still clears, and its clip shows over the ride's walk or idle (not over a jump); the held
// item still follows the hand. While GardenerState.noTap is set (the park's bat in hand: a press swings it) a tap's
// goal is dropped.
// LEGS (optional, the park's): a pace over the jardín's, and Shift or a full push sprints on the legs' stamina (../mundo/stamina.ts)
// rather than running freely.
// SWIMMING (optional, the world's `water`; the park's): it walks into open water, wades from the shore and swims where
// it is deeper (../mundo/swim.ts), playing the swim or the float, with nothing in its hand and no jump. Only the drawn
// body sinks: `pos` stays on the water, so the camera and what follows it stay above.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { ActClip } from '../mundo/feeding'
import type { Legs } from '../mundo/stamina'
import { MAX_MOVE, runSwing } from '../mundo/bat'
import { JUMP } from '../humano/pose'
import { type Shove, shoveStep } from '../mundo/guard'
import { type Stick, sprints, walkAxes } from '../mundo/stick'
import { SWIM_PACE, type Water, sinkAt, waterAt } from '../mundo/swim'
import { Dressed } from '../vestidor/Dressed'
import { BODIES, type Outfit, strideOf } from '../vestidor/outfit'
import { easeBoom } from './boom'
import { type Heightfield, SPAN, WATER, hills, inPlot } from './terrain'

const HALF = SPAN / 2
const REACH = 60
const WALK = 2.2
const RUN = 4.2
/** a jump at 1×: how high the feet rise (m), and gravity (m/s²: brisk, for a snappy papercraft hop; a little more on
 *  the way down). The speed slider speeds the whole jump up by √speed, so it rises as high and lasts 1/√speed as long */
const JUMP_RISE = 1.1
const GRAVITY = 16
const FALL = 1.25
const LAUNCH = Math.sqrt(2 * GRAVITY * JUMP_RISE)
/** the fastest it falls (m/s at 1×) */
const TERMINAL = 18
const SINK_SHARE_PER_SECOND = 8

const strokeSpeed = (gait: number, legsPace: number) => Math.sqrt(gait / (legsPace * SWIM_PACE))

/** a jump under way: the crouch, the flight, the landing */
export interface Jumping {
  phase: 'crouch' | 'air' | 'land'
  /** seconds into this phase, at 1× (the jump's pace) */
  t: number
  /** vertical speed (m/s) */
  vy: number
  /** the animation's own time when the jump began (the jump drives the clip's time; this is handed back after) */
  base: number
}

/** where the gardener is and where it's headed, shared with the page (the camera, the visitors' chips, the sun) */
export interface GardenerState {
  pos: THREE.Vector3
  goal: THREE.Vector3 | null
  yaw: number
  /** while set, something else carries the gardener (a ride, a hop into it): it skips its own walking and its
   *  easing onto the ground, stands where `pos` and `yaw` put it, and plays `clip` (idle by default) */
  ride?: {
    clip?: string
    /** the clip's time, when the carrier drives it (a hop plays the jump clip) */
    time?: number
    /** the clip's playback speed, when the carrier sets it (a puppet walked by the page: its stride to its pace) */
    speed?: number
  }
  /** the page asks for a jump (the `jump` prop): read and cleared on the next frame */
  wantJump?: boolean
  /** the jump under way, if any (the `jump` prop) */
  air?: Jumping
  /** a hand action under way: it stands still and plays `clip` on the action's clock `t` (s); a one-shot ends at `dur`
   *  and is cleared then, a held one (`dur: null`: holding food out) lasts until the page clears it; `free`: a tap's
   *  goal isn't dropped meanwhile; with `run` a sprint goes on through it, stopping short of those bodies and at water */
  act?: { clip: ActClip; t: number; dur: number | null; free?: boolean; run?: () => Iterable<{ x: number; z: number }> }
  /** m to move ahead, on top of any walking: read and cleared on the next frame, and dropped while a sprint runs through
   *  the act */
  push?: number
  /** the current movement from a dodge or a hit. It adds to the walk, and the same obstacles stop it */
  shove?: Shove | null
  /** a joystick's push; null or absent: none */
  stick?: Stick | null
  /** a walk key is down, the joystick is pushed or a tap's goal is set */
  wantMove?: boolean
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
  /** its body's scale on each axis (vestidor/outfit.ts BODIES), for what a page measures on its clips */
  size?: [number, number, number]
  /** taps don't walk it (the page's clicks do something else: swing the bat) */
  noTap?: boolean
  /** in the park's water; set by the Gardener each frame */
  water?: Water
}
/** where a new game starts, in the garden */
export const START = { x: 0, z: 6 }
export const newGardener = (): GardenerState => ({ pos: new THREE.Vector3(START.x, 0, START.z), goal: null, yaw: Math.PI / 2 })

/** the world past the plot, when the page has one (the park, ../parque): its ground's height, and where you may walk.
 * Without it, the jardín's hills, 60 m out. */
export interface World {
  ground: (x: number, z: number) => number
  walkable: (x: number, z: number) => boolean
  /** for jumping, where a body in the air may be (without it: the ground and `walkable`, at any height) */
  air?: AirWorld
  /** the water that may be swum, and how far into it a point is (m; 0 or less on land) */
  water?: { open: (x: number, z: number) => boolean; into: (x: number, z: number) => number }
}

/** the world as a jump sees it; `feet` is the height of the body's soles */
export interface AirWorld {
  /** whether it may move through the air from (x0, z0) to (x1, z1) */
  move: (x0: number, z0: number, x1: number, z1: number, feet: number) => boolean
  /** the floor it comes down on at (x, z) */
  floor: (x: number, z: number, feet: number) => number
  /** whether its head is clear there (rising into something stops the rise) */
  clear: (x: number, z: number, feet: number) => boolean
  /** it has landed on `y` at (x, z); where it stands then, if the world moves it (onto a ledge it caught the edge of) */
  land: (x: number, z: number, y: number) => [number, number] | null
}

export function Gardener({
  state,
  field,
  blocked,
  active,
  outfit,
  world,
  speed = 1,
  jump = false,
  legs,
}: {
  state: GardenerState
  field: Heightfield
  blocked: (x: number, z: number) => boolean
  /** exploring (it takes input); in edit mode it stands where it was */
  active: boolean
  /** what it wears, from the Vestidor (Garden holds it, reloading it when the Vestidor closes) */
  outfit: Outfit
  /** the park round the plot (see World) */
  world?: World
  /** scales its walking and running (1 by default) */
  speed?: number
  /** it jumps when the page sets `state.wantJump` (off by default: the request is ignored) */
  jump?: boolean
  /** its pace and sprint (the park's); without them it walks, and Shift runs, at the jardín's paces */
  legs?: Legs
}) {
  const group = useRef<THREE.Group>(null)
  const camera = useThree((st) => st.camera)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  const keys = useRef(new Set<string>())
  /** what's in the hand bone now */
  const held = useRef<THREE.Object3D | null>(null)
  useEffect(() => {
    const typing = () => document.activeElement instanceof HTMLInputElement
    const down = (e: KeyboardEvent) => void (!typing() && keys.current.add(e.key.toLowerCase()))
    const up = (e: KeyboardEvent) => void keys.current.delete(e.key.toLowerCase())
    const clear = () => keys.current.clear()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
    }
  }, [])

  const sink = useRef(0)
  const groundY = (x: number, z: number) => (Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : world ? world.ground(x, z) : hills(x, z))
  const passable = (x: number, z: number) =>
    (world ? world.walkable(x, z) || !!world.water?.open(x, z) : Math.hypot(x, z) < REACH) && !(inPlot(x, z) && field.at(x, z) < WATER + 0.04) && !blocked(x, z)
  const fwd = useMemo(() => new THREE.Vector3(), [])
  // the jump's view of the world: the page's, or the ground and the walkable test at any height
  const air: AirWorld = world?.air ?? { move: (_x0, _z0, x, z) => passable(x, z), floor: (x, z) => groundY(x, z), clear: () => true, land: () => null }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    if (!g) return
    const s = state
    const k = keys.current
    const ask = s.wantJump
    s.wantJump = false
    s.size = BODIES[outfit.body].size
    const push = s.push ?? 0
    s.push = 0
    const into = world?.water && s.air?.phase !== 'air' ? world.water.into(s.pos.x, s.pos.z) : 0
    const water = (s.water = waterAt(into, s.pos.y, s.water ?? 'dry'))
    if (legs) legs.water = water
    if (water === 'swim' && s.air) {
      anim.time = s.air.base
      s.air = undefined
    }
    const place = (moving: boolean) => {
      sink.current += (sinkAt(water, into, moving) * BODIES[outfit.body].size[1] - sink.current) * Math.min(1, dt * SINK_SHARE_PER_SECOND)
      g.position.set(s.pos.x, s.pos.y - sink.current, s.pos.z)
      g.rotation.y = s.yaw
    }
    // what the page put in the hand goes to the hand bone (the rig's bones exist once Dressed has mounted)
    const hand = g.getObjectByName('handR')
    const carried = water === 'swim' ? null : (s.hold ?? null)
    if (hand && held.current !== carried) {
      held.current?.removeFromParent()
      if (carried) hand.add(carried)
      held.current = carried
    }
    if ((s.act && !s.act.free) || s.noTap) s.goal = null
    s.wantMove = active && (!!s.goal || !!s.stick || ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].some((c) => k.has(c)))
    if (s.ride) {
      if (s.air) {
        anim.time = s.air.base
        s.air = undefined
      }
      anim.clip = s.ride.clip ?? 'idle'
      anim.speed = s.ride.speed ?? 1
      if (s.ride.time !== undefined) {
        anim.time = s.ride.time
        anim.speed = 0
      }
      const moving = anim.clip === 'walk'
      if (water === 'swim') {
        anim.clip = moving ? 'swim' : 'float'
        anim.speed = 1
      }
      // a hand action's clock still runs while carried, so a one-shot clears and the feeding is free; its clip shows over
      // the walker's walk or idle (a landmark zone stands it still meanwhile), not over a jump's flight
      if (s.act) {
        if (s.ride.clip !== 'jump') {
          anim.clip = s.act.clip
          anim.speed = 0
          anim.time = s.act.t
        }
        s.act.t += dt
        if (s.act.dur !== null && s.act.t >= s.act.dur) s.act = undefined
      }
      place(moving)
      return
    }
    let mx = 0
    let mz = 0
    const sprint = sprints(k, s.stick)
    const runs = s.act?.run
    const mayRun = !!runs && !!legs?.sprinting(true, active && sprint)
    if (active && (!s.act || mayRun)) {
      const { f, r } = walkAxes(k, s.stick)
      if (f || r) {
        camera.getWorldDirection(fwd)
        fwd.y = 0
        fwd.normalize()
        mx = fwd.x * f - fwd.z * r
        mz = fwd.z * f + fwd.x * r
        s.goal = null
      } else if (s.goal) {
        mx = s.goal.x - s.pos.x
        mz = s.goal.z - s.pos.z
        if (Math.hypot(mx, mz) < 0.15) {
          s.goal = null
          mx = mz = 0
        }
      }
    }
    const runningSwing = mayRun && (mx !== 0 || mz !== 0)
    const wet = (x: number, z: number) => !!world?.water && waterAt(world.water.into(x, z), groundY(x, z), 'dry') !== 'dry'
    const move = (dx: number, dz: number, dry = false) => {
      const nx = s.pos.x + dx
      const nz = s.pos.z + dz
      const flyingStep = (x: number, z: number) => air.move(s.pos.x, s.pos.z, x, z, s.pos.y)
      // put somewhere it couldn't have walked into (a landmark's walker handing it back, a teleport), any step is allowed
      // until it's out, or it would be stuck there for good
      const escapeStep = () => true
      const ok = s.air?.phase === 'air' ? flyingStep : passable(s.pos.x, s.pos.z) ? passable : escapeStep
      const to = dry ? (x: number, z: number) => ok(x, z) && !wet(x, z) : ok
      if (to(nx, nz)) s.pos.set(nx, s.pos.y, nz)
      else if (to(nx, s.pos.z)) s.pos.x = nx
      else if (to(s.pos.x, nz)) s.pos.z = nz
      else return false
      return true
    }
    for (let left = runningSwing ? 0 : push; left > 1e-6; left -= MAX_MOVE) {
      const d = Math.min(left, MAX_MOVE)
      move(Math.cos(s.yaw) * d, -Math.sin(s.yaw) * d)
    }
    const shoved = shoveStep(s.shove, dt)
    if (shoved) {
      const steps = Math.max(1, Math.ceil(Math.hypot(shoved.x, shoved.z) / MAX_MOVE))
      for (let i = 0; i < steps; i++) move(shoved.x / steps, shoved.z / steps)
    }
    const len = Math.hypot(mx, mz)
    // the legs step every frame on open ground (standing, they get their breath back)
    const gait = legs?.step(dt, len > 1e-4, active && sprint)
    // a jump: asked for on the ground (or as the last one lands), never in the air
    if (jump && ask && active && water !== 'swim' && (!s.air || s.air.phase === 'land')) s.air = { phase: 'crouch', t: 0, vy: 0, base: s.air?.base ?? anim.time }
    const a = jump ? s.air : undefined
    const flying = a?.phase === 'air'
    if (len > 1e-4) {
      const pace = (gait === undefined ? (sprint ? RUN : WALK) : WALK * gait) * speed
      const want = Math.atan2(-mz, mx)
      let turn = want - s.yaw
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      if (!runningSwing) s.yaw += turn * Math.min(1, dt * 10)
      const step = Math.min(pace * dt, s.goal ? len : Infinity)
      if (runningSwing) runSwing(step, s.pos, { x: mx / len, z: mz / len }, runs(), (dx, dz) => move(dx, dz, true))
      else if (!move((mx / len) * step, (mz / len) * step)) s.goal = null
      anim.clip = 'walk'
      // the walk clip's own stride covers WALK m/s at the average body's height; a shorter body or a shorter stride
      // (a long skirt) must step faster for the same ground speed, or the feet slide
      anim.speed = pace / (WALK * BODIES[outfit.body].size[1] * strideOf(outfit))
    } else {
      anim.clip = 'idle'
      anim.speed = 1
    }
    if (water === 'swim') {
      anim.clip = len > 1e-4 ? 'swim' : 'float'
      anim.speed = len > 1e-4 && gait !== undefined && legs ? strokeSpeed(gait, legs.pace) : 1
    }
    if (a) {
      const pace = Math.sqrt(speed)
      a.t += dt * pace
      if (a.phase === 'crouch' && a.t >= JUMP.takeoff) {
        a.phase = 'air'
        a.t = 0
        a.vy = LAUNCH * pace
      } else if (a.phase === 'air') {
        const was = s.pos.y
        a.vy = Math.max(-TERMINAL * pace, a.vy - GRAVITY * (a.vy < 0 ? FALL : 1) * pace * pace * dt)
        const y = was + a.vy * dt
        // rising into something overhead: the rise stops there
        if (a.vy > 0 && !air.clear(s.pos.x, s.pos.z, y)) a.vy = 0
        else s.pos.y = y
        // coming down onto a floor (the highest a step above where the feet were: a fast fall can't pass through one)
        const floor = air.floor(s.pos.x, s.pos.z, Math.max(was, s.pos.y))
        if (a.vy <= 0 && s.pos.y <= floor) {
          s.pos.y = Math.max(s.pos.y, Math.min(floor, was))
          const at = air.land(s.pos.x, s.pos.z, floor)
          if (at) s.pos.set(at[0], s.pos.y, at[1])
          a.phase = 'land'
          a.t = 0
        }
      } else if (a.phase === 'land' && (a.t >= JUMP.end - JUMP.land || (len > 1e-4 && a.t > 0.1))) {
        // stood up again (or, walking on, once past the squash): the walk's or the idle's own time again
        s.air = undefined
        anim.time = a.base + JUMP.end
      }
      if (s.air) {
        anim.clip = 'jump'
        anim.speed = 0
        // the clip's timeline, a period in (the clip loops on it; this keeps the eyes off their first blink)
        anim.time = JUMP.period + (a.phase === 'crouch' ? Math.min(a.t, JUMP.takeoff) : a.phase === 'air' ? Math.min(JUMP.takeoff + a.t, JUMP.air) : JUMP.land + a.t)
      }
    }
    // a hand action: its clip on its own clock, over the walk or idle just set
    if (s.act) {
      anim.clip = s.act.clip
      anim.speed = 0
      anim.time = s.act.t
      s.act.t += dt
      if (s.act.dur !== null && s.act.t >= s.act.dur) s.act = undefined
    }
    // on the ground (not in a jump's flight), it eases onto the floor under it
    if (a?.phase !== 'air') s.pos.y += (groundY(s.pos.x, s.pos.z) - s.pos.y) * Math.min(1, dt * 12)
    place(len > 1e-4)
  })

  return (
    <group ref={group} userData={{ perf: 'gardener' }}>
      <Dressed outfit={outfit} anim={anim} />
    </group>
  )
}

/**
 * The camera between the modes. Exploring, it follows the gardener: each frame the orbit's target and the camera move
 * by as much as the gardener did (so your orbit is kept), and the target eases onto the gardener's chest. Switching
 * mode glides it: down behind the gardener to explore, up over the plot to edit. With `view` (how far the camera may
 * stand from the target along a direction: the page's buildings), exploring, it stops in front of what's between it
 * and the gardener, and eases back out once that's gone; the orbit keeps its own distance meanwhile (put back before
 * the controls run each frame, so a zoom or a turn starts from where you left it).
 */
export function Follow({
  state,
  explore,
  controls,
  view,
}: {
  state: GardenerState
  explore: boolean
  controls: React.RefObject<{ target: THREE.Vector3; update: () => void; minDistance: number; maxDistance: number } | null>
  view?: (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number
}) {
  const camera = useThree((st) => st.camera)
  const last = useRef(state.pos.clone())
  const glide = useRef<{ cam: THREE.Vector3; target: THREE.Vector3; t: number } | null>(null)
  // the orbit's distance and the one shown (pulled in by `view`), and a scratch direction
  const boom = useRef<{ want: number; shown: number } | null>(null)
  const dir = useMemo(() => new THREE.Vector3(), [])
  // (before the controls' update, at −1)
  useFrame(() => {
    const c = controls.current
    const b = boom.current
    if (!c || !b || b.shown >= b.want) return
    camera.position.sub(c.target).setLength(b.want).add(c.target)
  }, -3)
  const pull = (c: { target: THREE.Vector3 }, dt: number) => {
    if (!view || !explore) return void (boom.current = null)
    dir.subVectors(camera.position, c.target)
    const want = dir.length()
    if (want < 1e-3) return
    dir.divideScalar(want)
    const reach = Math.max(0.3, view(c.target, dir, want))
    const b = (boom.current ??= { want, shown: want })
    b.want = want
    b.shown = easeBoom(b.shown, want, reach, dt)
    if (b.shown < want) camera.position.copy(c.target).addScaledVector(dir, b.shown)
  }
  useEffect(() => {
    const c = controls.current
    if (c) {
      c.minDistance = explore ? 2.5 : 4
      c.maxDistance = explore ? 18 : 60
    }
    const p = state.pos
    glide.current = explore
      ? { target: new THREE.Vector3(p.x, p.y + 1.1, p.z), cam: new THREE.Vector3(p.x - Math.cos(state.yaw) * 6.5, p.y + 4, p.z + Math.sin(state.yaw) * 6.5), t: 0 }
      : { target: new THREE.Vector3(0, 0, 0), cam: new THREE.Vector3(15, 11, 21), t: 0 }
    last.current.copy(state.pos)
  }, [explore, controls, state])
  useFrame((_, raw) => {
    const c = controls.current
    if (!c) return
    const dt = Math.min(raw, 0.1)
    const gl = glide.current
    if (gl) {
      const k = 1 - Math.exp(-4 * dt)
      gl.t += dt
      if (explore) gl.target.set(state.pos.x, state.pos.y + 1.1, state.pos.z)
      camera.position.lerp(gl.cam, k)
      c.target.lerp(gl.target, k)
      c.update()
      if (gl.t > 1.6) glide.current = null
      last.current.copy(state.pos)
      pull(c, dt)
      return
    }
    if (!explore) return void (boom.current = null)
    const d = state.pos.clone().sub(last.current)
    last.current.copy(state.pos)
    camera.position.add(d)
    c.target.add(d)
    c.target.lerp(new THREE.Vector3(state.pos.x, state.pos.y + 1.1, state.pos.z), 1 - Math.exp(-3 * dt))
    c.update()
    pull(c, dt)
  })
  return null
}
