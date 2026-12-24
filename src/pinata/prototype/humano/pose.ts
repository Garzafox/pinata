// PROTOTYPE — throwaway look test (see ./humano.ts): the humans' poses and clips, as pure functions of time.
// Bones rest unrotated, so a bone's local axes are the world's at rest: +x forward (the way they face), +y up,
// +z the figure's right. Rotating an arm or a leg about +z swings it forward; about −x lifts a right limb out to
// the side (+x for the left). Fingers curl about each hand's own axis (Humano.curl).
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'
import { CHARGE, type FightClip, type Golpe, SWING, swingDur } from '../mundo/bat'
import type { BodyClip } from '../mundo/guard'
import { BONES, handFrame } from './body'

export type Euler3 = [number, number, number]

export interface Pose {
  /** per bone name, a rotation (XYZ Euler, rad); missing = rest */
  rot: Record<string, Euler3>
  /** finger and thumb curl per side (0 open … 1 fist) */
  curl: { R: number; L: number }
  /** the pelvis's offset from rest (bob and sway) */
  lift: V3
}

export interface Amounts {
  arms: number
  legs: number
  body: number
  head: number
  hands: number
  rate: number
}

const REST: Pose = { rot: {}, curl: { R: 0.1, L: 0.1 }, lift: [0, 0, 0] }

/** a relaxed standing pose (screenshots) */
export const FROZEN: Pose = {
  rot: {
    upperarmR: [0.14, 0, 0.04],
    upperarmL: [-0.14, 0, 0.04],
    forearmR: [0, 0, 0.18],
    forearmL: [0, 0, 0.18],
  },
  curl: { R: 0.25, L: 0.25 },
  lift: [0, 0, 0],
}

const TAU = Math.PI * 2

/** Walking on the spot: legs swing from the hips with knees bending through the swing, arms counter-swing, the body
 * bobs twice per stride and twists a little. */
export function walkPose(t: number, a: Amounts): Pose {
  const ph = t * TAU * 0.9 * a.rate
  const rot: Record<string, Euler3> = {}
  for (const [n, off] of [['R', 0], ['L', Math.PI]] as const) {
    const p = ph + off
    const swing = Math.sin(p)
    // swing phase (moving forward): cos > 0 — lift the knee; stance: nearly straight
    const flex = Math.max(0, Math.cos(p))
    rot[`thigh${n}`] = [0, 0, (0.42 * swing + 0.12 * flex) * a.legs]
    rot[`shin${n}`] = [0, 0, -(0.06 + 0.75 * flex * flex) * a.legs]
    // keep the sole near level; push off with the toes at the back of the stride
    const back = Math.max(0, -swing)
    rot[`foot${n}`] = [0, 0, (-0.42 * swing * 0.6 + 0.5 * flex * flex - 0.25 * back) * a.legs]
    rot[`toes${n}`] = [0, 0, 0.3 * back * (1 - flex) * a.legs]
    // the opposite arm swings with this leg
    const arm = n === 'R' ? 'L' : 'R'
    const sideOut = arm === 'R' ? 0.1 : -0.1
    rot[`upperarm${arm}`] = [sideOut, 0, 0.38 * swing * a.arms]
    rot[`forearm${arm}`] = [0, 0, (0.25 + 0.2 * Math.max(0, swing)) * a.arms]
  }
  const bob = -0.018 * Math.abs(Math.cos(ph)) * a.body + 0.009 * a.body
  rot.pelvis = [0.03 * Math.sin(ph) * a.body, 0.1 * Math.sin(ph) * a.body, 0]
  rot.chest = [0, -0.14 * Math.sin(ph) * a.body, -0.03 * a.body]
  rot.head = [0, 0.04 * Math.sin(ph) * a.head, 0.02 * Math.sin(ph * 2) * a.head]
  return { rot, curl: { R: 0.35 * a.hands, L: 0.35 * a.hands }, lift: [0, bob, 0] }
}

/** Standing: breathing, a slow weight shift, the head looking about, fingers fidgeting. */
export function idlePose(t: number, a: Amounts): Pose {
  const b = Math.sin(t * TAU * 0.25)
  const shift = Math.sin(t * TAU * 0.11)
  const look = Math.sin(t * TAU * 0.07) + 0.4 * Math.sin(t * TAU * 0.19)
  return {
    rot: {
      pelvis: [0.035 * shift * a.body, 0, 0],
      spine: [-0.03 * shift * a.body, 0, 0.012 * b * a.body],
      chest: [0, 0.02 * shift * a.body, 0.02 * b * a.body],
      neck: [0, 0.2 * look * a.head, 0],
      head: [0.03 * Math.sin(t * TAU * 0.13) * a.head, 0.15 * look * a.head, 0.05 * Math.sin(t * TAU * 0.09) * a.head],
      upperarmR: [0.14 - 0.02 * b * a.arms, 0, 0.04 + 0.03 * shift * a.arms],
      upperarmL: [-0.14 + 0.02 * b * a.arms, 0, 0.04 - 0.03 * shift * a.arms],
      forearmR: [0, 0, (0.2 + 0.05 * b) * a.arms],
      forearmL: [0, 0, (0.2 + 0.05 * b) * a.arms],
      thighR: [0.02 * shift * a.legs, 0, 0],
      thighL: [0.02 * shift * a.legs, 0, 0],
    },
    curl: { R: (0.25 + 0.15 * Math.sin(t * TAU * 0.3)) * a.hands, L: (0.25 + 0.15 * Math.sin(t * TAU * 0.27 + 1)) * a.hands },
    lift: [0, 0.004 * b * a.body, 0.012 * shift * a.body],
  }
}

/** Waving hello with the right hand, the head tilting toward it. */
export function wavePose(t: number, a: Amounts): Pose {
  const w = Math.sin(t * TAU * 1.6 * a.rate)
  const idle = idlePose(t, { ...a, arms: 0.5 })
  return {
    rot: {
      ...idle.rot,
      // the upper arm out to the side and up, the forearm up, waving from the elbow; the hand flat to the front
      upperarmR: [-1.25 * a.arms, 0, 0.25 * a.arms],
      forearmR: [-(1.05 + 0.32 * w) * a.arms, 0, 0.35 * a.arms],
      handR: [0.12 * w * a.hands, -0.6 * a.hands, 0],
      head: [0.1 * a.head, 0.2 * a.head, 0],
      chest: [-0.06 * a.body, 0.08 * a.body, 0],
    },
    curl: { R: 0.02, L: idle.curl.L },
    lift: idle.lift,
  }
}

/** A joint check: forearms raised in front, wrists turning and bending, fingers opening and closing into fists
 * (the thumb with them), elbows and shoulders easing in and out. */
export function handsPose(t: number, a: Amounts): Pose {
  const s1 = Math.sin(t * TAU * 0.5 * a.rate)
  const s2 = Math.sin(t * TAU * 0.35 * a.rate + 1)
  const fist = 0.5 + 0.5 * Math.sin(t * TAU * 0.6 * a.rate)
  return {
    rot: {
      upperarmR: [0.05 * a.arms, 0, (0.35 + 0.15 * s2) * a.arms],
      upperarmL: [-0.05 * a.arms, 0, (0.35 - 0.15 * s2) * a.arms],
      forearmR: [0, 0.3 * s1 * a.arms, (1.25 + 0.2 * s2) * a.arms],
      forearmL: [0, -0.3 * s1 * a.arms, (1.25 - 0.2 * s2) * a.arms],
      handR: [0.5 * s1 * a.hands, 0, 0.35 * s2 * a.hands],
      handL: [-0.5 * s1 * a.hands, 0, -0.35 * s2 * a.hands],
      head: [0, 0, -0.18 * a.head],
    },
    curl: { R: fist * a.hands, L: (1 - fist) * a.hands },
    lift: [0, 0, 0],
  }
}

// ── the woodcutter's chop ────────────────────────────────────────────────────────────────────────────────────────
/** one chop, wind-up to ready again (s, at rate 1) */
export const CHOP_PERIOD = 1
/** when the axe meets the trunk, as a phase (0…1) of the chop: time the tree's shake, the leaves and the thunk to it */
export const CHOP_IMPACT = 0.6

// Both fists hold one handle, running along the thumb (the hand's e2, see body.ts handFrame) with the blade facing
// along the hand (e1). The fist's seat: along the hand and out of the palm (e3), in the hand bone's frame — the axe's
// grip point (../arboles/axe.ts AXE_GRIP is the same seat). The left fist holds GAP along the handle: below, at the butt.
const GRIP_ALONG = 0.056
const GRIP_OUT = 0.043
const GAP = -0.11
/** the handle runs across the fist on a slant, from the thumb toward the fingertips (rad), as a real grip does: with the
 * wrist's own give, it lets the forearms reach along the handle instead of square to it */
const TILT = 0.7

/** a key of a two-handed swing (the chop's, the bat's): when, the tool's angle along the swing's arc, the fist, the body */
interface ToolKey {
  at: number
  /** the axe's angle along its arc (rad): 0 pointing at the trunk, growing up and back over the right shoulder */
  arc: number
  /** the right fist, in the turned body's frame (x forward, y up, z right) */
  grip: V3
  /** the torso's turn (+ to the left) and lean (+ back), the knees' bend, the hips' shift (forward, right) */
  turn: number
  lean: number
  bend: number
  shift: [number, number]
  /** the lower (left) fist's turn about the handle, from the right one's (rad): it rolls over through the swing */
  roll: number
  /** the hips risen off the ground (m): a jump */
  hop?: number
  /** this key's own arc plane, when it isn't the swing's (a charge going over from the tap's arc to the smash's): the
   *  tool's direction then turns from one key's to the next's */
  plane?: { a: THREE.Vector3; b: THREE.Vector3 }
}

/** a two-handed swing: its keys (`at` in s, or in a loop's phase) and the eases between them, and its arc's plane: `a`
 *  where the tool points at arc 0, `b` the way it rises from there (made square to `a`) */
interface ToolSwing {
  keys: ToolKey[]
  ease: ((x: number) => number)[]
  a: THREE.Vector3
  b: THREE.Vector3
}

/** an arc's plane from two directions in the turned body's frame: `a` as given, `b` made square to it */
function arcPlane(a: V3, b: V3): { a: THREE.Vector3; b: THREE.Vector3 } {
  const A = new THREE.Vector3(...a).normalize()
  const B = new THREE.Vector3(...b)
  B.addScaledVector(A, -B.dot(A)).normalize()
  return { a: A, b: B }
}
// ready → wind-up (slow, eased) → strike (fast, accelerating into the trunk) → recoil (a bounce off it) → settle
const CHOP_KEYS: ToolKey[] = [
  { at: 0, arc: 1.0, grip: [0.3, 0.98, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1.0 },
  { at: 0.45, arc: 2.1, grip: [0.28, 1.38, 0.19], turn: -0.75, lean: 0.25, bend: 0.06, shift: [-0.035, 0.025], roll: 0.2 },
  { at: CHOP_IMPACT, arc: 0, grip: [0.36, 0.98, 0], turn: 0.35, lean: -0.38, bend: 0.45, shift: [0.03, -0.02], roll: -1.75 },
  { at: 0.75, arc: 0.28, grip: [0.33, 1.01, 0.03], turn: 0.28, lean: -0.22, bend: 0.32, shift: [0.02, -0.01], roll: -1.75 },
  { at: 1, arc: 1.0, grip: [0.3, 0.98, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1.0 },
]
const easeInOut = (x: number) => x * x * (3 - 2 * x)
const CHOP_EASE = [easeInOut, (x: number) => x * x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]

// the arc's plane, in the turned body's frame: `ARC_A` points at the trunk (forward, a little down), `ARC_B` is the
// way the axe rises from there (up and to the right), so the blade comes down and across to the left-front
const ARC_A = new THREE.Vector3(0.98, -0.12, 0).normalize()
const ARC_B = new THREE.Vector3(0.13, 0.7, 0.7)
ARC_B.addScaledVector(ARC_A, -ARC_B.dot(ARC_A)).normalize()

// the arms at rest: pivots, bone directions and lengths, the hand's frame and the fist's seat in it
const pivot = (n: string) => new THREE.Vector3(...BONES.find((b) => b.name === n)!.pivot)
const ARM = ([1, -1] as const).map((s) => {
  const n = s > 0 ? 'R' : 'L'
  const [sh, el, wr] = [pivot(`upperarm${n}`), pivot(`forearm${n}`), pivot(`hand${n}`)]
  const { e1, e2, e3 } = handFrame(s)
  const u0 = el.clone().sub(sh).normalize()
  const f0 = wr.clone().sub(el).normalize()
  return {
    n,
    s,
    sh,
    u0,
    f0,
    n0: u0.clone().cross(f0).normalize(),
    l1: el.distanceTo(sh),
    l2: wr.distanceTo(el),
    // the axe in the fist, in the hand's rest frame: blade, handle (tilted from the thumb toward the fingers), e3
    frame: new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...e1).multiplyScalar(Math.cos(TILT)).addScaledVector(new THREE.Vector3(...e2), -Math.sin(TILT)),
      new THREE.Vector3(...e1).multiplyScalar(Math.sin(TILT)).addScaledVector(new THREE.Vector3(...e2), Math.cos(TILT)),
      new THREE.Vector3(...e3),
    ),
    seat: new THREE.Vector3(...e1).multiplyScalar(GRIP_ALONG).addScaledVector(new THREE.Vector3(...e3), GRIP_OUT),
  }
})
const PELVIS = pivot('pelvis')
const SPINE = pivot('spine')
const CHEST_AT = pivot('chest')

// scratch (the clip runs every frame): the chop's, and reach's own
const cq = [0, 1, 2, 3, 4, 5].map(() => new THREE.Quaternion())
const cv = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3())
const cm = [new THREE.Matrix4(), new THREE.Matrix4()]
const rv = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(() => new THREE.Vector3())
const rm = [new THREE.Matrix4(), new THREE.Matrix4()]
const rq = [0, 1, 2, 3, 4].map(() => new THREE.Quaternion())
/** the chest and belly (body.ts CHEST, BELLY), grown by an arm's thickness and a shirt */
const TORSO: [V3, V3][] = [
  [[0, 1.06, 0], [0.19, 0.23, 0.24]],
  [[0.012, 0.885, 0], [0.18, 0.19, 0.22]],
]
const POLES = [new THREE.Vector3(-0.2, -1, 0.7), new THREE.Vector3(0.2, -1, -0.5)]
const toEuler = (q: THREE.Quaternion): Euler3 => {
  eul.setFromQuaternion(q, 'XYZ')
  return [eul.x, eul.y, eul.z]
}

/** Two-bone reach: turns the upper arm, forearm and hand so the fist's seat lands on `grip` with the hand turned to
 * `hand` (world); the elbow bends toward `pole`, swivelled about the shoulder-to-wrist line by `swivel`; the forearm
 * takes the wrist's twist, the wrist only bends. Returns how far it bends (rad); writes the bones' turns into `rot`. */
function reach(arm: (typeof ARM)[number], chestQ: THREE.Quaternion, chestP: THREE.Vector3, grip: THREE.Vector3, hand: THREE.Quaternion, pole: THREE.Vector3, swivel: number, rot: Record<string, Euler3> | null) {
  const [S, T, u, p, E, f] = rv as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  S.copy(arm.sh).sub(CHEST_AT).applyQuaternion(chestQ).add(chestP)
  T.copy(arm.seat).applyQuaternion(hand).negate().add(grip)
  u.copy(T).sub(S)
  const d = THREE.MathUtils.clamp(u.length(), Math.abs(arm.l1 - arm.l2) + 0.02, (arm.l1 + arm.l2) * 0.999)
  u.normalize()
  T.copy(S).addScaledVector(u, d)
  const cosA = (arm.l1 * arm.l1 + d * d - arm.l2 * arm.l2) / (2 * arm.l1 * d)
  p.copy(pole).addScaledVector(u, -pole.dot(u)).normalize().applyAxisAngle(u, swivel)
  E.copy(S).addScaledVector(u, arm.l1 * cosA).addScaledVector(p, arm.l1 * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  // how deep the elbow and forearm go into the chest and belly (they reach round them, not through)
  let inside = 0
  for (const k of [0, 0.5]) {
    const q = rv[8]!.copy(E).lerp(T, k).sub(chestP).applyQuaternion(rq[1]!.copy(chestQ).invert()).add(CHEST_AT)
    for (const [c, r] of TORSO) inside += Math.max(0, 1 - Math.hypot((q.x - c[0]) / r[0], (q.y - c[1]) / r[1], (q.z - c[2]) / r[2]))
  }
  const u1 = u.copy(E).sub(S).normalize()
  f.copy(T).sub(E).normalize()
  // the upper arm: its rest direction and bend plane onto the new ones
  const n1 = rv[6]!.copy(u1).cross(f)
  if (n1.lengthSq() < 1e-6) n1.copy(u1).cross(p).negate()
  n1.normalize()
  rm[0]!.makeBasis(arm.u0, arm.n0, rv[7]!.copy(arm.u0).cross(arm.n0))
  rm[1]!.makeBasis(u1, n1, E.copy(u1).cross(n1))
  const qUa = rq[0]!.setFromRotationMatrix(rm[1]!.multiply(rm[0]!.transpose()))
  // the forearm: swung from its rest direction onto the new one (in the upper arm's frame) …
  const fl = f.applyQuaternion(rq[1]!.copy(qUa).invert())
  const qFa = rq[2]!.setFromUnitVectors(arm.f0, fl)
  // … then twisted about itself as far as the hand turns about it, so the wrist only bends
  const qHand = rq[3]!.copy(qUa).multiply(qFa).invert().multiply(hand)
  const along = arm.f0.x * qHand.x + arm.f0.y * qHand.y + arm.f0.z * qHand.z
  const twist = rq[4]!.set(arm.f0.x * along, arm.f0.y * along, arm.f0.z * along, qHand.w).normalize()
  qFa.multiply(twist)
  qHand.premultiply(twist.invert())
  if (rot) {
    rot[`upperarm${arm.n}`] = toEuler(rq[1]!.copy(chestQ).invert().multiply(qUa))
    rot[`forearm${arm.n}`] = toEuler(qFa)
    rot[`hand${arm.n}`] = toEuler(qHand)
  }
  return 2 * Math.acos(Math.min(1, Math.abs(qHand.w))) + 4 * inside
}

/** reach, with the elbow swung round to where the wrist bends least (not far from `pole`) */
function reachEasiest(arm: (typeof ARM)[number], chestQ: THREE.Quaternion, chestP: THREE.Vector3, grip: THREE.Vector3, hand: THREE.Quaternion, pole: THREE.Vector3, rot: Record<string, Euler3>) {
  const cost = (sw: number) => reach(arm, chestQ, chestP, grip, hand, pole, sw, null) ** 2 + 0.25 * sw * sw
  let [best, bestC] = [0, Infinity]
  for (let j = -8; j <= 8; j++) {
    const c = cost(j * 0.2)
    if (c < bestC) [best, bestC] = [j * 0.2, c]
  }
  // refine between the neighbours (a parabola through three samples)
  const [lo, hi] = [cost(best - 0.2), cost(best + 0.2)]
  const den = lo - 2 * bestC + hi
  if (den > 1e-9) best += THREE.MathUtils.clamp((0.1 * (lo - hi)) / den, -0.2, 0.2)
  reach(arm, chestQ, chestP, grip, hand, pole, best, rot)
}

/** A two-handed woodcutter's chop at a trunk in front, at waist height: the axe rises back over the right shoulder as
 * the torso twists right and leans back onto the back foot; it comes down and across to the left-front, fast, the
 * torso turning into it and leaning forward, the knees giving; a bounce off the trunk; back to ready. One chop per
 * CHOP_PERIOD / rate, the impact at CHOP_IMPACT. The fists hold one handle (see ../arboles/axe.ts): the arms reach
 * for it each frame. */
export function chopPose(t: number, a: Amounts): Pose {
  return toolPose(CHOP, ((((t * a.rate) / CHOP_PERIOD) % 1) + 1) % 1, a)
}
const CHOP: ToolSwing = { keys: CHOP_KEYS, ease: CHOP_EASE, a: ARC_A, b: ARC_B }

/** A two-handed swing at `ph` (its keys' time): the body turns, leans and bends through the keys on planted feet (or
 *  rises off them, `hop`), and both fists reach each frame for one handle held along the swing's arc, the left GAP down
 *  it (see chopPose). Keys at or past the last hold it. */
function toolPose(sw: ToolSwing, ph: number, a: Amounts, out?: { grip: THREE.Vector3; dir: THREE.Vector3 }): Pose {
  const K = sw.keys
  let i = 0
  while (i < K.length - 2 && ph >= K[i + 1]!.at) i++
  const k0 = K[i]!
  const k1 = K[i + 1]!
  const e = sw.ease[i]!(Math.min(1, Math.max(0, (ph - k0.at) / (k1.at - k0.at))))
  const ready = K[0]!
  // a channel at this time, scaled toward the ready pose by its amount
  const at = (f: (k: ToolKey) => number, amt: number) => {
    const r = f(ready)
    return r + (f(k0) + (f(k1) - f(k0)) * e - r) * amt
  }
  const turn = at((k) => k.turn, a.body)
  const lean = at((k) => k.lean, a.body)
  const bend = at((k) => k.bend, a.legs)
  const arc = at((k) => k.arc, a.arms)
  const roll = at((k) => k.roll, a.arms)
  const lift = cv[0]!.set(at((k) => k.shift[0], a.body), 0, at((k) => k.shift[1], a.body))

  const rot: Record<string, Euler3> = {}
  // the twist and lean shared down the back: a little in the hips, most in the spine and chest
  rot.pelvis = [0, 0.2 * turn, 0.1 * lean]
  rot.spine = [0, 0.4 * turn, 0.45 * lean]
  rot.chest = [0, 0.4 * turn, 0.45 * lean]
  // the head keeps its eyes on the trunk
  rot.neck = [0, -0.25 * turn * a.head, -0.3 * lean * a.head]
  rot.head = [0, -0.25 * turn * a.head, -0.3 * lean * a.head]
  // the feet stay planted, apart, the right one back: the hips' turn, tilt and shift undone at the thighs, the knees
  // bending as the hips drop
  const L = 0.331
  const STANCE = 0.12
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    const pitch = -s * STANCE - lift.x / (2 * L)
    const splay = lift.z / (2 * L) - 0.07 * s
    rot[`thigh${n}`] = [splay, -rot.pelvis[1], pitch + bend - rot.pelvis[2]]
    rot[`shin${n}`] = [0, 0, -2 * bend]
    rot[`foot${n}`] = [-splay, 0, bend - pitch]
  }
  lift.y = -L * (2 - Math.cos(STANCE + bend) - Math.cos(STANCE - bend)) - 0.004 + at((k) => k.hop ?? 0, a.legs)

  // where the chest is, and how it's turned
  const [pq, sq, chestQ, yaw, hand] = cq as [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion]
  pq.setFromEuler(eul.set(...rot.pelvis))
  sq.copy(pq).multiply(cq[5]!.setFromEuler(eul.set(...rot.spine)))
  chestQ.copy(sq).multiply(cq[5]!.setFromEuler(eul.set(...rot.chest)))
  const chestP = cv[1]!.copy(CHEST_AT).sub(SPINE).applyQuaternion(sq)
  chestP.add(cv[2]!.copy(SPINE).sub(PELVIS).applyQuaternion(pq)).add(PELVIS).add(lift)
  // the axe: the right fist's place, the handle along its arc and the blade across it, in the body's turned frame
  yaw.setFromAxisAngle(cv[2]!.set(0, 1, 0), turn)
  const grip = cv[3]!.set(at((k) => k.grip[0], a.arms), at((k) => k.grip[1], a.arms), at((k) => k.grip[2], a.arms)).applyQuaternion(yaw).add(lift)
  const dir = cv[4]!
  const blade = cv[5]!
  if (k0.plane || k1.plane) {
    // keys on different planes: each key's handle and blade, the way between them turned through (not along an arc)
    const p0 = k0.plane ?? sw
    const p1 = k1.plane ?? sw
    dir.copy(p0.a).multiplyScalar(Math.cos(k0.arc)).addScaledVector(p0.b, Math.sin(k0.arc)).multiplyScalar(1 - e)
    dir.add(cv[6]!.copy(p1.a).multiplyScalar(Math.cos(k1.arc)).addScaledVector(p1.b, Math.sin(k1.arc)).multiplyScalar(e)).normalize()
    blade.copy(p0.a).multiplyScalar(Math.sin(k0.arc)).addScaledVector(p0.b, -Math.cos(k0.arc)).multiplyScalar(1 - e)
    blade.add(cv[6]!.copy(p1.a).multiplyScalar(Math.sin(k1.arc)).addScaledVector(p1.b, -Math.cos(k1.arc)).multiplyScalar(e))
    blade.addScaledVector(dir, -blade.dot(dir)).normalize()
    dir.applyQuaternion(yaw)
    blade.applyQuaternion(yaw)
  } else {
    dir.copy(sw.a).multiplyScalar(Math.cos(arc)).addScaledVector(sw.b, Math.sin(arc)).applyQuaternion(yaw)
    blade.copy(sw.a).multiplyScalar(Math.sin(arc)).addScaledVector(sw.b, -Math.cos(arc)).applyQuaternion(yaw)
  }
  if (out) {
    out.grip.copy(grip)
    out.dir.copy(dir)
  }
  for (const arm of ARM) {
    // the axe's frame in the fist onto (blade, handle, ∓ blade × handle); the left fist GAP along it, rolled
    cm[0]!.makeBasis(blade, dir, cv[6]!.copy(blade).cross(dir).multiplyScalar(-arm.s)).multiply(cm[1]!.copy(arm.frame).transpose())
    hand.setFromRotationMatrix(cm[0]!)
    if (arm.s < 0) hand.premultiply(cq[5]!.setFromAxisAngle(dir, roll))
    const g = cv[7]!.copy(grip).addScaledVector(dir, arm.s > 0 ? 0 : GAP)
    reachEasiest(arm, chestQ, chestP, g, hand, cv[2]!.copy(POLES[arm.s > 0 ? 0 : 1]!).applyQuaternion(chestQ), rot)
  }
  const fist = 0.85 * a.hands
  return { rot, curl: { R: fist, L: fist }, lift: [lift.x, lift.y, lift.z] }
}

// ── the bat ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The gardener's bat (../mundo/bat.ts), held two-handed like the axe, in three looks to pick from (decision 107,
// `?golpe=A|B|C` in the park): A an overhand diagonal down to the ground in front, B a low sweep from the right, knees
// bent, C a backhand from low on the left rising to the right. Each has a charge (held back, rising higher once
// charged), a tap swing and a smash on SWING's timelines: the bat is back at the wind-up's end, meets what's in front
// mid-strike, and follows through by the strike's end. The smashes: A an overhead slam, B a spinning sweep, C a jump
// and slam. The charge draws the bat back to the tap's start and holds it there, so a tap goes on from where the
// charge left it; once charged it turns over to the smash's start (feet on the ground: C leaps in the smash), so a smash
// does too. Every swing ends at READY: the fists in front, the bat as near UP (up and forward) as its arc's plane lets
// it point.
const READY: ToolKey = { at: 0, arc: 1.2, grip: [0.3, 1.0, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1 }
const UP = new THREE.Vector3(0.55, 0.8, 0.15).normalize()
/** READY on a plane: the arc pointing the bat nearest UP */
const readyOn = (pl: { a: THREE.Vector3; b: THREE.Vector3 }, at = 0): ToolKey => ({ ...READY, at, arc: Math.atan2(UP.dot(pl.b), UP.dot(pl.a)) })
const k = (at: number, arc: number, grip: V3, turn: number, lean: number, bend: number, hop = 0): ToolKey => ({ at, arc, grip, turn, lean, bend, shift: [0, 0], roll: -1, hop })
const TAP = SWING.tap
const SMASH_T = SWING.smash
/** the tap's moments: back at the wind-up's end, meeting mid-strike, followed through at the strike's end */
const T_BACK = TAP.wind
const T_HIT = TAP.wind + TAP.strike / 2
const T_THRU = TAP.wind + TAP.strike
const S_BACK = SMASH_T.wind
const S_HIT = SMASH_T.wind + SMASH_T.strike / 2
const S_THRU = SMASH_T.wind + SMASH_T.strike
/** the charge: from READY to the tap's start by CHARGE_BACK, held there, then over to the smash's start in CHARGED s
 *  once it's charged */
const CHARGE_BACK = 0.25
const CHARGED = 0.15
const swingEase = [easeInOut, (x: number) => x * x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]
const smashEase = [easeInOut, (x: number) => x * x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut, easeInOut]

interface BatLook {
  /** the tap's and the smash's arcs, and their keys between the start and READY */
  tap: { a: V3; b: V3; start: ToolKey; back: ToolKey; hit: ToolKey; thru: ToolKey }
  smash: { a: V3; b: V3; up: ToolKey; hit: ToolKey; thru: ToolKey }
}

const LOOKS: Record<Golpe, BatLook> = {
  A: {
    tap: {
      a: [0.8, -0.6, 0],
      b: [0.15, 0.7, 0.7],
      start: k(0, 1.6, [0.26, 1.15, 0.16], -0.35, 0.1, 0.12),
      back: k(T_BACK, 2.3, [0.22, 1.42, 0.22], -0.8, 0.25, 0.08),
      hit: k(T_HIT, 0.1, [0.4, 0.95, 0.02], 0.3, -0.35, 0.4),
      thru: k(T_THRU, -0.6, [0.42, 0.82, -0.12], 0.55, -0.45, 0.5),
    },
    smash: {
      a: [0.6, -0.8, 0],
      b: [0.8, 0.6, 0],
      up: k(S_BACK, 2.9, [0.0, 1.62, 0.05], -0.1, 0.35, 0.08),
      hit: k(S_HIT, 0.3, [0.42, 1.0, 0], 0.05, -0.4, 0.45),
      thru: k(S_THRU, -0.15, [0.45, 0.75, 0], 0.05, -0.55, 0.65),
    },
  },
  B: {
    tap: {
      a: [0.8, -0.5, 0.2],
      b: [0.1, 0.35, 0.93],
      start: k(0, 1.3, [0.3, 1.05, 0.2], -0.3, 0.05, 0.2),
      back: k(T_BACK, 1.9, [0.18, 1.1, 0.3], -1.0, 0.05, 0.3),
      hit: k(T_HIT, 0, [0.42, 0.88, 0], 0.1, -0.3, 0.45),
      thru: k(T_THRU, -1.3, [0.35, 0.78, -0.2], 0.8, -0.2, 0.45),
    },
    smash: {
      a: [0.85, -0.5, 0],
      b: [0, 0.3, 0.95],
      up: k(S_BACK, 2.4, [0.08, 1.3, 0.32], -1.5, 0.1, 0.28),
      hit: k(S_HIT, 0, [0.45, 0.88, 0], 0.2, -0.25, 0.45),
      thru: k(S_THRU, -1.6, [0.3, 1.0, -0.3], 1.2, -0.1, 0.35),
    },
  },
  C: {
    tap: {
      a: [0.85, -0.45, 0],
      b: [0.1, -0.35, -0.93],
      start: k(0, 1.4, [0.25, 0.95, -0.08], 0.3, 0.05, 0.2),
      back: k(T_BACK, 2.0, [0.2, 0.9, -0.15], 0.6, 0.1, 0.3),
      hit: k(T_HIT, 0, [0.4, 0.92, 0.05], -0.1, -0.1, 0.28),
      thru: k(T_THRU, -1.4, [0.3, 1.3, 0.25], -0.7, 0.1, 0.1),
    },
    smash: {
      a: [0.6, -0.8, 0],
      b: [0.8, 0.6, 0],
      up: k(S_BACK, 2.9, [0.0, 1.65, 0.05], -0.1, 0.3, 0.05, 0.18),
      hit: k(S_HIT, 0.4, [0.4, 1.05, 0], 0.05, -0.35, 0.3, 0.1),
      thru: k(S_THRU, -0.2, [0.45, 0.8, 0], 0.05, -0.55, 0.7),
    },
  },
}

/** a look's three swings, built once */
const BAT = Object.fromEntries(
  (Object.keys(LOOKS) as Golpe[]).map((g) => {
    const L = LOOKS[g]
    const tap = arcPlane(L.tap.a, L.tap.b)
    const sm = arcPlane(L.smash.a, L.smash.b)
    // the smash's start: its wind-up's pose with the feet on the ground
    const higher: ToolKey = { ...L.smash.up, at: CHARGE + CHARGED, hop: 0, plane: sm }
    const start: ToolKey = { ...L.tap.start, plane: tap }
    const charge: ToolSwing = { ...tap, keys: [{ ...readyOn(tap), plane: tap }, { ...start, at: CHARGE_BACK }, { ...start, at: CHARGE }, higher], ease: [easeInOut, easeInOut, easeInOut] }
    const swing: ToolSwing = { ...tap, keys: [L.tap.start, L.tap.back, L.tap.hit, L.tap.thru, readyOn(tap, swingDur('tap'))], ease: swingEase }
    const smash: ToolSwing = { ...sm, keys: [{ ...higher, at: 0, plane: undefined }, L.smash.up, L.smash.hit, L.smash.thru, { ...L.smash.thru, at: S_THRU + 0.25, arc: L.smash.thru.arc + 0.2 }, readyOn(sm, swingDur('smash'))], ease: smashEase }
    return [g, { charge, swing, smash }]
  }),
) as Record<Golpe, { charge: ToolSwing; swing: ToolSwing; smash: ToolSwing }>

const oneShot = (sw: ToolSwing) => (t: number, a: Amounts) => toolPose(sw, Math.max(0, t * a.rate), a)

/** Held back ready to swing the bat (the button held): to the tap's start by CHARGE_BACK, over to the smash's start
 *  once charged. */
export const chargePose = (g: Golpe) => oneShot(BAT[g].charge)
/** A tap swing of the bat (SWING.tap's timeline, played once). */
export const swingPose = (g: Golpe) => oneShot(BAT[g].swing)
/** A smash (SWING.smash's timeline, played once). */
export const smashPose = (g: Golpe) => oneShot(BAT[g].smash)

/** where the bat is at `t` into a bat clip, in the figure's frame (x forward, y up from the soles, z right): the right
 *  fist's grip and the handle's direction (for checking the swings reach what's in front) */
export function batLine(clip: FightClip, t: number): { grip: THREE.Vector3; dir: THREE.Vector3 } {
  const g = clip.slice(-1) as Golpe
  const sw = clip.startsWith('charge') ? BAT[g].charge : clip.startsWith('swing') ? BAT[g].swing : BAT[g].smash
  const out = { grip: new THREE.Vector3(), dir: new THREE.Vector3() }
  toolPose(sw, t, { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 }, out)
  return out
}

// ── the jump ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The jump's timeline (s, at rate 1): a crouch until `takeoff` (the feet leave the ground there), the spring (arms
 * flung up) into the airborne tuck, reached at `air`; the landing's squash from `land`, standing again at `end`. Played
 * on its own it loops every `period` (a hop on the spot, for the stages' panels). A walker that really jumps drives it
 * (../jardin/gardener.tsx): it holds `air` for as long as it's airborne, however long the fall, and jumps to `land`
 * when it touches down.
 */
export const JUMP = { takeoff: 0.12, air: 0.5, land: 0.5, end: 0.85, period: 1.2 } as const

/** the leg's two lengths (hip to knee, knee to ankle), as the chop's squat uses them */
const LEG = 0.331

interface JumpKey {
  at: number
  rot: Record<string, Euler3>
  curl: number
  /** the pelvis's rise (−: the squat's drop) */
  y: number
}

/** knees bent by `b` with both soles flat on the ground and the hips pitched forward by `lean`, the knees a little
 * apart: the legs' turns, and how far the hips drop for the feet to stay down */
function squat(rot: Record<string, Euler3>, b: number, lean: number, apart: number) {
  rot.pelvis = [0, 0, -lean]
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    rot[`thigh${n}`] = [-s * apart, 0, b + lean]
    rot[`shin${n}`] = [0, 0, -2 * b]
    rot[`foot${n}`] = [s * apart, 0, b]
  }
  return -2 * LEG * (1 - Math.cos(b)) * Math.cos(apart)
}

const STAND: JumpKey = { at: 0, rot: FROZEN.rot, curl: 0.25, y: 0 }
const CROUCH: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.1],
    chest: [0, 0, -0.06],
    neck: [0, 0, 0.14],
    head: [0, 0, 0.22],
    // arms swept back for the swing
    upperarmR: [0.22, 0, -0.75],
    upperarmL: [-0.22, 0, -0.75],
    forearmR: [0, 0, 0.35],
    forearmL: [0, 0, 0.35],
    handR: [0, 0, -0.25],
    handL: [0, 0, -0.25],
  }
  return { at: JUMP.takeoff, rot, curl: 0.55, y: squat(rot, 0.5, 0.25, 0.05) }
})()
// the spring: legs long and a little behind, toes pointed, the back arched, arms flung up in a V, hands open
const SPRING: JumpKey = {
  at: 0.22,
  rot: {
    pelvis: [0, 0, 0.05],
    spine: [0, 0, 0.08],
    chest: [0, 0, 0.06],
    neck: [0, 0, 0.08],
    head: [0, 0, 0.14],
    thighR: [-0.04, 0, -0.14],
    thighL: [0.04, 0, -0.1],
    shinR: [0, 0, -0.1],
    shinL: [0, 0, -0.16],
    footR: [0, 0, -0.6],
    footL: [0, 0, -0.55],
    // (overhead, +x tips a right arm out to its side)
    upperarmR: [0.42, 0, 2.55],
    upperarmL: [-0.42, 0, 2.55],
    forearmR: [0, 0, 0.3],
    forearmL: [0, 0, 0.3],
    handR: [0, 0, 0.2],
    handL: [0, 0, 0.2],
  },
  curl: 0.05,
  y: 0.035,
}
// the tuck: knees drawn up and apart, feet tucked under, arms out to the sides with the forearms forward, for balance
const TUCK: JumpKey = {
  at: JUMP.air,
  rot: {
    pelvis: [0, 0, -0.1],
    spine: [0, 0, -0.1],
    chest: [0, 0, -0.04],
    neck: [0, 0, 0.1],
    head: [0, 0, 0.16],
    thighR: [-0.14, 0, 1.2],
    thighL: [0.14, 0, 1.1],
    shinR: [0, 0, -1.6],
    shinL: [0, 0, -1.5],
    footR: [0.08, 0, -0.2],
    footL: [-0.08, 0, -0.25],
    upperarmR: [-1.4, 0, 0.45],
    upperarmL: [1.4, 0, 0.45],
    forearmR: [0, 0, 0.75],
    forearmL: [0, 0, 0.75],
    handR: [0, 0, 0.15],
    handL: [0, 0, 0.15],
  },
  curl: 0.35,
  y: 0,
}
// the landing's squash: a deep knee bend, the body folding forward over it, the arms down and out in front
const SQUASH: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.12],
    chest: [0, 0, -0.08],
    neck: [0, 0, 0.2],
    head: [0, 0, 0.26],
    upperarmR: [-0.6, 0, 0.55],
    upperarmL: [0.6, 0, 0.55],
    forearmR: [0, 0, 0.45],
    forearmL: [0, 0, 0.45],
    handR: [0, 0, 0.3],
    handL: [0, 0, 0.3],
  }
  return { at: JUMP.land + 0.08, rot, curl: 0.3, y: squat(rot, 0.72, 0.3, 0.08) }
})()
// crouch (eased) → spring (fast out of it) → tuck (eased in) → [held while airborne] → squash (fast) → stand (eased)
const JUMP_KEYS: JumpKey[] = [STAND, CROUCH, SPRING, TUCK, SQUASH, { ...STAND, at: JUMP.end }]
const JUMP_EASE = [easeInOut, (x: number) => 1 - (1 - x) * (1 - x), easeInOut, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]
const JUMP_GROUP: [RegExp, keyof Amounts][] = [
  [/^(upperarm|forearm|hand)/, 'arms'],
  [/^(thigh|shin|foot|toes)/, 'legs'],
  [/^(pelvis|spine|chest)/, 'body'],
  [/^(neck|head)/, 'head'],
]
const JUMP_BONES = [...new Set(JUMP_KEYS.flatMap((k) => Object.keys(k.rot)))].map((n) => ({ n, g: JUMP_GROUP.find(([re]) => re.test(n))![1] }))
const ZERO: Euler3 = [0, 0, 0]

/** Interpolate between key poses at phase `u`, scaling each bone by its group amount in `a`. */
function interpolatePose(keys: JumpKey[], ease: ((x: number) => number)[], u: number, a: Amounts): Pose {
  let i = 0
  while (i < keys.length - 2 && u >= keys[i + 1]!.at) i++
  const k0 = keys[i]!
  const k1 = keys[i + 1]!
  const e = k1.at > k0.at ? ease[i]!(Math.min(1, Math.max(0, (u - k0.at) / (k1.at - k0.at)))) : 1
  const names = new Set(keys.flatMap((k) => Object.keys(k.rot)))
  const rot: Record<string, Euler3> = {}
  for (const n of names) {
    const g = JUMP_GROUP.find(([re]) => re.test(n))![1]
    const s = STAND.rot[n] ?? ZERO
    const r0 = k0.rot[n] ?? s
    const r1 = k1.rot[n] ?? s
    rot[n] = [0, 1, 2].map((j) => s[j]! + (r0[j]! + (r1[j]! - r0[j]!) * e - s[j]!) * a[g]) as Euler3
  }
  const c = (k0.curl + (k1.curl - k0.curl) * e) * a.hands
  return { rot, curl: { R: c, L: c }, lift: [0, (k0.y + (k1.y - k0.y) * e) * a.legs, 0] }
}

/** A papercraft hop: a short crouch with the arms swept back, the spring with the arms flung up, the knees tucked in
 * the air, a squash on landing, and up again. Keyed on JUMP's timeline, looping every JUMP.period. */
export function jumpPose(t: number, a: Amounts): Pose {
  const ph = (((t * a.rate) % JUMP.period) + JUMP.period) % JUMP.period
  return interpolatePose(JUMP_KEYS, JUMP_EASE, ph, a)
}

// ── the gardener's hands at work: picking up, shaking a tree, holding food out, throwing ───────────────────────────
/**
 * The pick-up's timeline (s): it bends down on planted feet with the right hand reaching to the ground by `reach`,
 * the fingers close on it at `grab` (the thing is taken there), and it stands again by `end`. Played once.
 */
export const PICK = { reach: 0.38, grab: 0.48, end: 0.95 } as const
/** The throw's timeline (s): the arm swings back by `wind`, forward and up to let go at `release` (the thing leaves the
 * hand there), follows through, and it stands again by `end`. Played once, underarm. */
export const THROW = { wind: 0.3, release: 0.46, end: 0.9 } as const
/** The shake: both hands on the trunk, three shoves in `dur` (s); the fruit drops when it ends. */
export const SHAKE = { dur: 0.9, shoves: 3 } as const
/** Sowing's timeline (s): down on bent knees by `kneel` with the seeds in the closed right hand, the hand pressed into
 * the soil and opened at `plant` (the seeds go in there), and up again by `end`. Played once. */
export const SOW = { kneel: 0.4, plant: 0.75, end: 1.25 } as const

/** a keyed one-shot: from STAND through `keys` and back, clamped (not looped) to `end`, each bone scaled by its group */
function keyed(keys: JumpKey[], ease: ((x: number) => number)[], t: number, a: Amounts): Pose {
  const ph = Math.min(Math.max(0, t * a.rate), keys[keys.length - 1]!.at)
  return interpolatePose(keys, ease, ph, a)
}

// the pick-up: down on bent knees, the back bowed over, the right arm reaching down and forward, the head kept up
const PICK_DOWN: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.45],
    chest: [0, 0, -0.25],
    neck: [0, 0, 0.3],
    head: [0, 0, 0.35],
    upperarmR: [0.12, 0, 0.85],
    forearmR: [0, 0, 0.25],
    handR: [0, 0, -0.2],
    upperarmL: [-0.3, 0, 0.3],
    forearmL: [0, 0, 0.5],
  }
  return { at: PICK.reach, rot, curl: 0.05, y: squat(rot, 0.85, 0.35, 0.1) }
})()
const PICK_GRAB: JumpKey = { ...PICK_DOWN, at: PICK.grab, curl: 0.8 }
const PICK_KEYS: JumpKey[] = [STAND, PICK_DOWN, PICK_GRAB, { ...STAND, at: PICK.end, curl: 0.6 }]
const PICK_EASE = [easeInOut, easeInOut, easeInOut]

/** Bending down to pick something up and standing with it in the right hand (PICK's timeline, played once). */
export function pickPose(t: number, a: Amounts): Pose {
  return keyed(PICK_KEYS, PICK_EASE, t, a)
}

// the throw: weight back, the right arm swung behind; then forward and up past the hip, the hand opening; a follow-through
const THROW_WIND: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, -0.12, -0.05],
    chest: [0, -0.18, 0],
    upperarmR: [0.25, 0, -0.95],
    forearmR: [0, 0, 0.35],
    handR: [0, 0, -0.3],
    upperarmL: [-0.35, 0, 0.45],
    forearmL: [0, 0, 0.4],
  }
  return { at: THROW.wind, rot, curl: 0.6, y: squat(rot, 0.25, 0.05, 0.08) }
})()
const THROW_LET: JumpKey = {
  at: THROW.release,
  rot: {
    spine: [0, 0.08, 0],
    chest: [0, 0.12, 0.04],
    upperarmR: [0.12, 0, 1.25],
    forearmR: [0, 0, 0.15],
    handR: [0, 0, 0.25],
    upperarmL: [-0.3, 0, -0.2],
    forearmL: [0, 0, 0.3],
  },
  curl: 0.05,
  y: 0,
}
const THROW_FOLLOW: JumpKey = { ...THROW_LET, at: THROW.release + 0.14, rot: { ...THROW_LET.rot, upperarmR: [0.1, 0, 1.6], chest: [0, 0.16, 0.06] } }
const THROW_KEYS: JumpKey[] = [STAND, THROW_WIND, THROW_LET, THROW_FOLLOW, { ...STAND, at: THROW.end }]
const THROW_EASE = [easeInOut, (x: number) => x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]

/** An underarm throw with the right hand (THROW's timeline, played once). */
export function throwPose(t: number, a: Amounts): Pose {
  return keyed(THROW_KEYS, THROW_EASE, t, a)
}

/** Shaking a tree: both hands on the trunk at chest height, knees a little bent, shoving SHAKE.shoves times in
 * SHAKE.dur and looping, the body rocking with it. */
export function shakePose(t: number, a: Amounts): Pose {
  const w = Math.sin((t * a.rate * TAU * SHAKE.shoves) / SHAKE.dur)
  const rot: Record<string, Euler3> = {
    spine: [0, 0, (-0.12 - 0.06 * w) * a.body],
    chest: [0, 0, (-0.06 - 0.04 * w) * a.body],
    neck: [0, 0, 0.12 * a.head],
    head: [0, 0, 0.1 * a.head],
    upperarmR: [0.18 * a.arms, 0, (1.35 + 0.12 * w) * a.arms],
    upperarmL: [-0.18 * a.arms, 0, (1.35 + 0.12 * w) * a.arms],
    forearmR: [0, 0, (0.55 - 0.3 * w) * a.arms],
    forearmL: [0, 0, (0.55 - 0.3 * w) * a.arms],
    handR: [0, 0, -0.9 * a.hands],
    handL: [0, 0, -0.9 * a.hands],
  }
  const y = squat(rot, 0.22 * a.legs, 0.08, 0.08)
  return { rot, curl: { R: 0.7 * a.hands, L: 0.7 * a.hands }, lift: [0, y * a.legs, 0] }
}

// sowing: lower than a pick-up, knees wide, the back bowed and the head down to the tile, the right hand low and forward
// in a fist; then pressed a little further in and opened; held there a moment before standing
const SOW_DOWN: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.5],
    chest: [0, 0, -0.3],
    neck: [0, 0, 0.15],
    head: [0, 0, 0.3],
    upperarmR: [0.15, 0, 0.75],
    forearmR: [0, 0, 0.45],
    handR: [0, 0, -0.1],
    upperarmL: [-0.45, 0, 0.35],
    forearmL: [0, 0, 0.7],
  }
  return { at: SOW.kneel, rot, curl: 0.8, y: squat(rot, 1.1, 0.4, 0.2) }
})()
const SOW_PRESS: JumpKey = { ...SOW_DOWN, at: SOW.plant, rot: { ...SOW_DOWN.rot, upperarmR: [0.15, 0, 0.95], forearmR: [0, 0, 0.3] }, curl: 0.05 }
const SOW_KEYS: JumpKey[] = [STAND, SOW_DOWN, SOW_PRESS, { ...SOW_PRESS, at: SOW.plant + 0.15 }, { ...STAND, at: SOW.end }]
const SOW_EASE = [easeInOut, easeInOut, easeInOut, easeInOut]

/** Kneeling to sow on the tile ahead: down with the seeds in the right fist, pressed in and let go, up again (SOW's
 * timeline, played once). */
export function sowPose(t: number, a: Amounts): Pose {
  return keyed(SOW_KEYS, SOW_EASE, t, a)
}

/** Holding food out in the right hand at arm's length, the palm up, standing still and breathing, the rest idle. */
export function offerPose(t: number, a: Amounts): Pose {
  const idle = idlePose(t, a)
  const b = Math.sin(t * TAU * 0.25)
  return {
    rot: {
      ...idle.rot,
      upperarmR: [0.14 * a.arms, 0, (1.2 + 0.02 * b) * a.arms],
      forearmR: [0, 0, (0.3 + 0.03 * b) * a.arms],
      handR: [0, -1.3 * a.hands, -0.1 * a.hands],
      chest: [0, 0, -0.04 * a.body],
      head: [0, 0, -0.12 * a.head],
    },
    curl: { R: 0.3 * a.hands, L: idle.curl.L },
    lift: idle.lift,
  }
}

// ── in a fight: the dodge, a hit taken, fainting, eating ─────────────────────────────────────────────────────────
// The gardener's body in a fight (docs/pinata-logic-and-behaviour.md, decision 116), in the bat's three looks: the dodge
// (A a low dash, B a hop, C a forward roll), a hit taken (A snapped back, B doubled over, C twisted away), fainting (A
// falling back, B crumpling forward, C spun round onto a side, each ending lying down and held) and eating from the
// hand (A a bite, B tossed in with the head back, C nibbled in both hands). One-shots on these timelines (s):
/** the dodge, over by `end` (the dash itself moves the gardener, ../mundo/guard.ts DODGE) */
export const DASH = { end: 0.4 } as const
/** a hit taken, over by `end` */
export const STAGGER = { end: 0.45 } as const
/** fainting: lying down by `down`, and held */
export const FAINT = { down: 1.2 } as const
/** eating: the bite at `bite` (the food is eaten then), standing again by `end` */
export const EAT = { bite: 0.45, end: 0.9 } as const

/** a key with the knees bent `b` and the hips pitched `lean` (squat), on top of `rot` */
const bent = (at: number, rot: Record<string, Euler3>, b: number, lean: number, apart: number, curl: number): JumpKey => {
  const r = { ...rot }
  return { at, rot: r, curl, y: squat(r, b, lean, apart) }
}
const flat = (at: number, rot: Record<string, Euler3>, curl: number, y: number): JumpKey => ({ at, rot, curl, y })
const ease3 = [easeInOut, easeInOut, easeInOut]
const easeOut = (x: number) => 1 - (1 - x) * (1 - x)
/** lying down: the hips' drop from standing (the pelvis's pivot is 0.8 m up; the body lies about 0.12 m thick) */
const LIE = -0.68

const DODGE_KEYS: Record<Golpe, JumpKey[]> = {
  // a low dash: down and forward, the arms swept back, and up again
  A: [
    STAND,
    bent(0.07, { spine: [0, 0, -0.35], chest: [0, 0, -0.2], neck: [0, 0, 0.25], head: [0, 0, 0.3], upperarmR: [0.3, 0, -0.9], upperarmL: [-0.3, 0, -0.9], forearmR: [0, 0, 0.3], forearmL: [0, 0, 0.3] }, 0.65, 0.45, 0.06, 0.5),
    bent(0.25, { spine: [0, 0, -0.4], chest: [0, 0, -0.25], neck: [0, 0, 0.3], head: [0, 0, 0.35], upperarmR: [0.3, 0, -1.1], upperarmL: [-0.3, 0, -1.1], forearmR: [0, 0, 0.25], forearmL: [0, 0, 0.25] }, 0.8, 0.55, 0.06, 0.5),
    { ...STAND, at: DASH.end },
  ],
  // a hop: the jump's crouch, its tuck held high, its squash, and up
  B: [STAND, { ...CROUCH, at: 0.06 }, { ...TUCK, at: 0.18, y: 0.18 }, { ...SQUASH, at: 0.32 }, { ...STAND, at: DASH.end }],
  // a forward roll: tucked tight, turning over once about the hips, and up out of it
  C: (() => {
    const tuck = (at: number, turn: number, y: number): JumpKey =>
      flat(at, { pelvis: [0, 0, turn], spine: [0, 0, -0.4], chest: [0, 0, -0.3], neck: [0, 0, -0.2], head: [0, 0, -0.3], thighR: [-0.1, 0, 2.0], thighL: [0.1, 0, 2.0], shinR: [0, 0, -2.3], shinL: [0, 0, -2.3], footR: [0, 0, 0.3], footL: [0, 0, 0.3], upperarmR: [0.3, 0, 1.0], upperarmL: [-0.3, 0, 1.0], forearmR: [0, 0, 1.2], forearmL: [0, 0, 1.2] }, 0.8, y)
    return [
      STAND,
      bent(0.07, { spine: [0, 0, -0.3], head: [0, 0, -0.2], upperarmR: [0.2, 0, 1.2], upperarmL: [-0.2, 0, 1.2] }, 0.6, 0.5, 0.05, 0.5),
      tuck(0.15, -1.9, -0.42),
      tuck(0.25, -3.4, -0.4),
      tuck(0.33, -5.0, -0.45),
      { ...STAND, at: DASH.end, rot: { ...STAND.rot, pelvis: [0, 0, -Math.PI * 2] } },
    ]
  })(),
}
const DODGE_EASE: Record<Golpe, ((x: number) => number)[]> = {
  A: [easeOut, easeInOut, easeInOut],
  B: [easeInOut, easeOut, easeInOut, easeInOut],
  C: [easeInOut, (x) => x, (x) => x, (x) => x, easeOut],
}

const STAGGER_KEYS: Record<Golpe, JumpKey[]> = {
  // snapped back: the head and chest thrown back, the arms flung out, the knees giving a little
  A: [
    STAND,
    bent(0.08, { spine: [0, 0, 0.3], chest: [0, 0, 0.2], neck: [0, 0, 0.2], head: [0, 0, 0.35], upperarmR: [-0.9, 0, 0.4], upperarmL: [0.9, 0, 0.4], forearmR: [0, 0, 0.5], forearmL: [0, 0, 0.5] }, 0.15, -0.1, 0.08, 0.1),
    { ...STAND, at: STAGGER.end },
  ],
  // doubled over: folded forward round the middle, the hands to the belly
  B: [
    STAND,
    bent(0.1, { spine: [0, 0, -0.55], chest: [0, 0, -0.35], neck: [0, 0, 0.1], head: [0, 0, 0.2], upperarmR: [0.25, 0, 0.7], upperarmL: [-0.25, 0, 0.7], forearmR: [0, 0, 1.6], forearmL: [0, 0, 1.6] }, 0.3, 0.3, 0.06, 0.7),
    { ...STAND, at: STAGGER.end },
  ],
  // twisted away: the body turned from the hit, the arms flung out wide
  C: [
    STAND,
    (() => {
      const k = bent(0.12, { spine: [0, 0.5, 0.1], chest: [0, 0.4, 0.1], head: [0, 0.3, 0.2], upperarmR: [-1.2, 0, 0.2], upperarmL: [1.0, 0, -0.3], forearmR: [0, 0, 0.4], forearmL: [0, 0, 0.4] }, 0.2, 0, 0.08, 0.1)
      k.rot.pelvis = [0, 0.4, 0]
      return k
    })(),
    { ...STAND, at: STAGGER.end },
  ],
}

const FAINT_KEYS: Record<Golpe, JumpKey[]> = {
  // falling back: the knees buckle, it sits back, and lies on its back, arms out
  A: [
    STAND,
    bent(0.3, { spine: [0, 0, 0.15], head: [0, 0, 0.3], upperarmR: [0, 0, 0.1], upperarmL: [0, 0, 0.1] }, 0.5, -0.1, 0.1, 0.3),
    flat(0.7, { pelvis: [0, 0, 0.7], spine: [0, 0, 0.1], head: [0, 0, 0.2], thighR: [-0.1, 0, 0.8], thighL: [0.1, 0, 0.8], shinR: [0, 0, -1.0], shinL: [0, 0, -1.0], upperarmR: [-0.4, 0, -0.3], upperarmL: [0.4, 0, -0.3] }, 0.3, -0.5),
    flat(FAINT.down, { pelvis: [0, 0, 1.5], spine: [0, 0, 0.05], head: [0, 0, -0.2], thighR: [-0.12, 0, 0.05], thighL: [0.12, 0, 0.05], shinR: [0, 0, -0.1], shinL: [0, 0, -0.1], upperarmR: [-1.0, 0, 0.3], upperarmL: [1.0, 0, 0.3], forearmR: [0, 0, 0.2], forearmL: [0, 0, 0.2] }, 0.4, LIE),
  ],
  // crumpling forward: down onto the knees, then face down, the arms out ahead
  B: [
    STAND,
    bent(0.35, { spine: [0, 0, -0.2], head: [0, 0, -0.2], upperarmR: [0.1, 0, 0.2], upperarmL: [-0.1, 0, 0.2] }, 1.1, 0.2, 0.1, 0.3),
    flat(0.75, { pelvis: [0, 0, -0.9], spine: [0, 0, -0.2], head: [0, 0, 0.2], thighR: [0, 0, 1.4], thighL: [0, 0, 1.4], shinR: [0, 0, -2.2], shinL: [0, 0, -2.2], upperarmR: [0.2, 0, 1.2], upperarmL: [-0.2, 0, 1.2] }, 0.3, -0.5),
    flat(FAINT.down, { pelvis: [0, 0, -1.5], spine: [0, 0, -0.05], head: [0, 0, 0.25], thighR: [-0.1, 0, 0], thighL: [0.1, 0, 0], shinR: [0, 0, -0.1], shinL: [0, 0, -0.1], upperarmR: [0.3, 0, 2.6], upperarmL: [-0.3, 0, 2.6] }, 0.4, LIE),
  ],
  // spun round onto a side: a twist, a tilt, and lying on the right side, the knees drawn up
  C: [
    STAND,
    (() => {
      const k = bent(0.3, { spine: [0, 0.8, 0], chest: [0, 0.4, 0], head: [0, 0.3, 0], upperarmR: [-0.8, 0, 0.3], upperarmL: [0.8, 0, 0.3] }, 0.3, 0, 0.08, 0.3)
      k.rot.pelvis = [0, 0.4, 0]
      return k
    })(),
    flat(0.7, { pelvis: [0.6, 0.6, 0], spine: [0, 0.3, 0], head: [0.2, 0, 0], thighR: [0, 0, 0.5], thighL: [0, 0, 0.3], shinR: [0, 0, -0.7], shinL: [0, 0, -0.4], upperarmR: [-0.6, 0, 0.6], upperarmL: [0.6, 0, 0.3] }, 0.3, -0.35),
    flat(FAINT.down, { pelvis: [1.45, 0.4, 0], spine: [0, 0.1, 0], head: [0.3, 0, 0], thighR: [0, 0, 0.6], thighL: [0, 0, 0.3], shinR: [0, 0, -0.9], shinL: [0, 0, -0.5], upperarmR: [-0.4, 0, 1.2], upperarmL: [0.4, 0, 0.6], forearmR: [0, 0, 0.3], forearmL: [0, 0, 0.3] }, 0.4, -0.62),
  ],
}

/** the right hand at the mouth, the elbow fully bent */
const TO_MOUTH: Record<string, Euler3> = { upperarmR: [0.45, 0, 0.75], forearmR: [0, 0, 2.2], handR: [0, 0, -0.2] }
const EAT_KEYS: Record<Golpe, JumpKey[]> = {
  // a bite: the hand to the mouth, the head down to it at the bite, a chew, and down again
  A: [
    STAND,
    flat(0.25, { ...TO_MOUTH, head: [0, 0, -0.05] }, 0.7, 0),
    flat(EAT.bite, { ...TO_MOUTH, head: [0, 0, -0.15], neck: [0, 0, -0.05] }, 0.7, 0),
    flat(0.6, { ...TO_MOUTH, forearmR: [0, 0, 1.6], head: [0, 0, 0] }, 0.6, 0),
    { ...STAND, at: EAT.end },
  ],
  // tossed in: the hand up over the face, the head back, the food dropped in at the bite
  B: [
    STAND,
    flat(0.3, { upperarmR: [0.3, 0, 2.4], forearmR: [0, 0, 0.8], head: [0, 0, 0.45], neck: [0, 0, 0.2] }, 0.6, 0),
    flat(EAT.bite, { upperarmR: [0.3, 0, 2.2], forearmR: [0, 0, 1.2], head: [0, 0, 0.5], neck: [0, 0, 0.2] }, 0.1, 0),
    flat(0.65, { upperarmR: [0.2, 0, 0.6], forearmR: [0, 0, 0.6], head: [0, 0, -0.1] }, 0.3, 0),
    { ...STAND, at: EAT.end },
  ],
  // nibbled: both hands at the mouth, the head bobbing at it
  C: (() => {
    const both = (at: number, head: number): JumpKey => flat(at, { ...TO_MOUTH, upperarmL: [-0.45, 0, 0.75], forearmL: [0, 0, 2.2], handL: [0, 0, -0.2], head: [0, 0, head] }, 0.7, 0)
    return [STAND, both(0.25, 0), both(0.35, -0.12), both(EAT.bite, 0), both(0.55, -0.12), both(0.65, 0), { ...STAND, at: EAT.end }]
  })(),
}
const easeAll = (keys: JumpKey[]) => keys.slice(1).map(() => easeInOut)

/** Dodging, in a look (DASH's timeline, played once). */
export const dodgePose = (g: Golpe) => (t: number, a: Amounts) => keyed(DODGE_KEYS[g], DODGE_EASE[g], t, a)
/** A hit taken (STAGGER's timeline, played once). */
export const staggerPose = (g: Golpe) => (t: number, a: Amounts) => keyed(STAGGER_KEYS[g], easeAll(STAGGER_KEYS[g]), t, a)
/** Fainting: down by FAINT.down, and lying there. */
export const faintPose = (g: Golpe) => (t: number, a: Amounts) => keyed(FAINT_KEYS[g], ease3, t, a)
/** Eating from the hand (EAT's timeline, played once). */
export const eatPose = (g: Golpe) => (t: number, a: Amounts) => keyed(EAT_KEYS[g], easeAll(EAT_KEYS[g]), t, a)

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Painted eyes: a glance somewhere new every second or two (a quick slide), and a blink every few seconds. */
export function eyesAt(t: number, amount: number): { look: [number, number]; blink: number } {
  const SEG = 1.6
  const k = Math.floor(t / SEG)
  const target = (i: number): [number, number] => (hash(i) < 0.3 ? [0, 0] : [hash(i + 11) * 2 - 1, (hash(i + 23) * 2 - 1) * 0.7])
  const a = target(k - 1)
  const b = target(k)
  const m = Math.min(1, (t - k * SEG) / 0.12)
  const e = m * m * (3 - 2 * m)
  const look: [number, number] = [(a[0] + (b[0] - a[0]) * e) * amount, (a[1] + (b[1] - a[1]) * e) * amount]
  // blinks ~3.3 s apart, each 0.16 s, now and then a double
  const BL = 3.3
  const ph = t % BL
  const one = (x: number) => (x > 0 && x < 0.16 ? Math.sin((x / 0.16) * Math.PI) : 0)
  const blink = Math.min(1, one(ph) + (hash(Math.floor(t / BL)) < 0.3 ? one(ph - 0.3) : 0))
  return { look, blink: blink * Math.min(1, amount * 2) }
}

export const CLIPS = {
  walk: walkPose,
  idle: idlePose,
  wave: wavePose,
  hands: handsPose,
  chop: chopPose,
  jump: jumpPose,
  pick: pickPose,
  throw: throwPose,
  shake: shakePose,
  offer: offerPose,
  sow: sowPose,
  chargeA: chargePose('A'),
  chargeB: chargePose('B'),
  chargeC: chargePose('C'),
  swingA: swingPose('A'),
  swingB: swingPose('B'),
  swingC: swingPose('C'),
  smashA: smashPose('A'),
  smashB: smashPose('B'),
  smashC: smashPose('C'),
  dodgeA: dodgePose('A'),
  dodgeB: dodgePose('B'),
  dodgeC: dodgePose('C'),
  staggerA: staggerPose('A'),
  staggerB: staggerPose('B'),
  staggerC: staggerPose('C'),
  faintA: faintPose('A'),
  faintB: faintPose('B'),
  faintC: faintPose('C'),
  eatA: eatPose('A'),
  eatB: eatPose('B'),
  eatC: eatPose('C'),
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand and bat clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip | BodyClip>

const eul = new THREE.Euler()
const qa = new THREE.Quaternion()
const ax = new THREE.Vector3()

/** Set the bones (built from Humano.bones, in that order) to a pose. */
export function applyPose(bones: THREE.Bone[], names: string[], rest: THREE.Vector3[], pose: Pose, curl: { R: V3; L: V3 }) {
  bones.forEach((b, i) => {
    const n = names[i]!
    b.position.copy(rest[i]!)
    const r = pose.rot[n] ?? REST.rot[n]
    if (r) b.quaternion.setFromEuler(eul.set(r[0], r[1], r[2]))
    else b.quaternion.identity()
    const f = n.match(/^(fingers|thumb)([RL])$/)
    if (f) {
      const side = f[2] as 'R' | 'L'
      const c = pose.curl[side]
      ax.set(...curl[side])
      // fingers fold to ~100° at the knuckle; the thumb folds across the palm, less
      qa.setFromAxisAngle(ax, c * (f[1] === 'thumb' ? 0.8 : 1.7))
      b.quaternion.multiply(qa)
    }
    if (n === 'pelvis') b.position.add(ax.set(...pose.lift))
  })
}
