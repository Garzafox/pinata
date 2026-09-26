// PROTOTYPE — throwaway look test (see ./luchador.ts): the Luchadorcito's own clip, "¡Lucha!". A kid's lucha routine
// in a 7 s loop: a dip, then the double-biceps flex (fists up beside the mask, chest puffed, showing off left and
// right), a quick spin on the spot with a hop (the cape flying out), a wind-up and the pretend flying cross-body — a
// hop forward with the body pitched, arms spread wide, legs trailing, the cape streaming — a crouched landing, then the
// fist pump (right fist punching the air, left fist on his hip) and a little victory bounce with both fists up. The
// arms reach their fists' places through the two-bone IK in ../../mariachi/pose.ts (targets in the chest's frame, so
// the body can lean and turn freely). The cape rides its own bone (see ./luchador.ts) and only ever swings back, off
// the tee.
import * as THREE from 'three'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { V3 } from '../../paper/sdf'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'

const LOOP = 7
const TAU = Math.PI * 2

interface Key {
  t: number
  /** knee bend (rad at the hip; the feet stay flat under him) */
  knee: number
  /** legs swung back from the hip, and the shins tucked (in the dive) */
  legBack: number
  tuck: number
  /** the whole body pitched forward about the pelvis (the dive) */
  pitch: number
  /** extra height (hops) */
  lift: number
  /** spine and chest lean (+ back, − forward) and turn (+ to his left) */
  lean: number
  yaw: number
  /** head turn, head tilt (+ up) */
  head: [number, number]
  /** the fists: wrist targets and where the elbows point, in the chest's frame */
  wR: V3
  pR: V3
  wL: V3
  pL: V3
  /** finger curl (0 open … 1 fist) */
  curl: number
  /** the cape: sideways, and back (≤ 0) */
  cape: [number, number]
}

// arms
const EASY = { wR: [0.05, 0.8, 0.3] as V3, pR: [-0.5, 0, 1] as V3, wL: [0.05, 0.8, -0.3] as V3, pL: [-0.5, 0, -1] as V3 }
const FLEX = { wR: [0.0, 1.43, 0.41] as V3, pR: [0, -0.25, 1] as V3, wL: [0.0, 1.43, -0.41] as V3, pL: [0, -0.25, -1] as V3 }
const FLEX_SQ = { wR: [0.03, 1.39, 0.38] as V3, pR: [0, -0.4, 1] as V3, wL: [0.03, 1.39, -0.38] as V3, pL: [0, -0.4, -1] as V3 }
const TUCK = { wR: [0.2, 1.05, 0.2] as V3, pR: [-0.3, -0.6, 1] as V3, wL: [0.2, 1.05, -0.2] as V3, pL: [-0.3, -0.6, -1] as V3 }
const BACK = { wR: [-0.22, 0.86, 0.3] as V3, pR: [0.4, 0, 1] as V3, wL: [-0.22, 0.86, -0.3] as V3, pL: [0.4, 0, -1] as V3 }
const SPREAD = { wR: [0.08, 1.24, 0.62] as V3, pR: [0, -1, 0.2] as V3, wL: [0.08, 1.24, -0.62] as V3, pL: [0, -1, -0.2] as V3 }
const BRACE = { wR: [0.3, 0.84, 0.3] as V3, pR: [-0.3, -0.2, 1] as V3, wL: [0.3, 0.84, -0.3] as V3, pL: [-0.3, -0.2, -1] as V3 }
const HIP_L = { wL: [-0.03, 0.9, -0.225] as V3, pL: [-0.6, 0.1, -1] as V3 }
const PUMP_UP = { wR: [0.1, 1.66, 0.27] as V3, pR: [-0.1, -0.5, 1] as V3, ...HIP_L }
const PUMP_DN = { wR: [0.16, 1.38, 0.31] as V3, pR: [-0.2, -0.6, 1] as V3, ...HIP_L }
const VICTORY = { wR: [0.08, 1.6, 0.44] as V3, pR: [-0.1, -0.5, 1] as V3, wL: [0.08, 1.6, -0.44] as V3, pL: [-0.1, -0.5, -1] as V3 }

const K0 = { knee: 0.05, legBack: 0, tuck: 0, pitch: 0, lift: 0, lean: 0, yaw: 0, head: [0, 0] as [number, number], curl: 0.3, cape: [0, 0] as [number, number] }

const KEYS: Key[] = [
  { t: 0, ...K0, ...EASY },
  // a dip, then the flex: fists up beside the mask, chest out, chin up; showing it off to each side
  { t: 0.35, ...K0, ...EASY, knee: 0.28, lean: -0.08, curl: 0.6, cape: [0, -0.05] },
  { t: 0.75, ...K0, ...FLEX, knee: 0.1, lean: 0.1, head: [0, 0.14], curl: 1, cape: [0, -0.12] },
  { t: 1.15, ...K0, ...FLEX_SQ, knee: 0.22, lean: 0.13, yaw: 0.2, head: [0.25, 0.1], curl: 1, cape: [0.05, -0.06] },
  { t: 1.55, ...K0, ...FLEX, knee: 0.1, lean: 0.1, yaw: -0.2, head: [-0.25, 0.14], curl: 1, cape: [-0.05, -0.12] },
  { t: 1.8, ...K0, ...FLEX_SQ, knee: 0.18, lean: 0.12, yaw: 0, head: [0, 0.12], curl: 1, cape: [0, -0.08] },
  // the spin (see spinAt): tucked, rising on the hop
  { t: 2.05, ...K0, ...TUCK, knee: 0.3, lean: -0.05, curl: 0.9, cape: [0, -0.1] },
  { t: 2.45, ...K0, ...TUCK, knee: 0.08, curl: 0.9, head: [0, 0.05], cape: [0.25, -0.75] },
  { t: 2.9, ...K0, ...TUCK, knee: 0.26, curl: 0.9, cape: [-0.1, -0.35] },
  // the wind-up: a deep crouch, arms swung back, eyes on the target
  { t: 3.3, ...K0, ...BACK, knee: 0.5, lean: -0.3, head: [0, 0.3], curl: 0.4, cape: [0, -0.2] },
  // the flying cross-body: launched forward, body pitched, arms spread, legs trailing, the cape streaming
  { t: 3.62, ...K0, ...SPREAD, knee: 0.05, legBack: 0.3, tuck: 0.35, pitch: -0.75, lift: 0.2, lean: 0.12, head: [0, 0.5], curl: 0.05, cape: [0, -0.85] },
  { t: 4.0, ...K0, ...SPREAD, knee: 0.05, legBack: 0.42, tuck: 0.5, pitch: -0.9, lift: 0.13, lean: 0.15, head: [0, 0.55], curl: 0.05, cape: [0.1, -1.0] },
  // the landing: crouched, arms out front for balance, the cape falling back
  { t: 4.3, ...K0, ...BRACE, knee: 0.6, lean: -0.32, head: [0, 0.25], curl: 0.5, cape: [0, -0.3] },
  { t: 4.6, ...K0, ...BRACE, knee: 0.42, lean: -0.2, head: [0, 0.15], curl: 0.8, cape: [0, 0] },
  // the fist pump: the right fist punches the air, the left on his hip
  { t: 4.9, ...K0, ...PUMP_UP, knee: 0.12, lean: 0.06, yaw: 0.1, head: [0.1, 0.25], curl: 1, cape: [0, -0.1] },
  { t: 5.1, ...K0, ...PUMP_DN, knee: 0.24, lean: 0.02, yaw: 0.1, head: [0.1, 0.15], curl: 1, cape: [0, -0.03] },
  { t: 5.3, ...K0, ...PUMP_UP, knee: 0.1, lean: 0.06, yaw: 0.1, head: [0.1, 0.28], curl: 1, cape: [0, -0.12] },
  { t: 5.5, ...K0, ...PUMP_DN, knee: 0.24, lean: 0.02, yaw: 0.1, head: [0.1, 0.15], curl: 1, cape: [0, -0.03] },
  { t: 5.72, ...K0, ...PUMP_UP, knee: 0.1, lean: 0.06, yaw: 0.05, head: [0.05, 0.3], curl: 1, cape: [0, -0.12] },
  // the victory bounce (see bounceAt): both fists up
  { t: 6.05, ...K0, ...VICTORY, knee: 0.14, lean: 0.08, head: [0, 0.3], curl: 1, cape: [0, -0.1] },
  { t: 6.55, ...K0, ...VICTORY, knee: 0.14, lean: 0.08, head: [0, 0.26], curl: 1, cape: [0, -0.1] },
  { t: LOOP, ...K0, ...EASY },
]

const ease = (x: number) => x * x * (3 - 2 * x)
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mix3 = (a: V3, b: V3, k: number): V3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]
const mix2 = (a: [number, number], b: [number, number], k: number): [number, number] => [mixN(a[0], b[0], k), mixN(a[1], b[1], k)]

function keyAt(t: number): Key {
  let i = 0
  while (i + 2 < KEYS.length && KEYS[i + 1]!.t <= t) i++
  const a = KEYS[i]!
  const b = KEYS[i + 1]!
  const k = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))))
  return {
    t,
    knee: mixN(a.knee, b.knee, k),
    legBack: mixN(a.legBack, b.legBack, k),
    tuck: mixN(a.tuck, b.tuck, k),
    pitch: mixN(a.pitch, b.pitch, k),
    lift: mixN(a.lift, b.lift, k),
    lean: mixN(a.lean, b.lean, k),
    yaw: mixN(a.yaw, b.yaw, k),
    head: mix2(a.head, b.head, k),
    wR: mix3(a.wR, b.wR, k),
    pR: mix3(a.pR, b.pR, k),
    wL: mix3(a.wL, b.wL, k),
    pL: mix3(a.pL, b.pL, k),
    curl: mixN(a.curl, b.curl, k),
    cape: mix2(a.cape, b.cape, k),
  }
}

const smoother = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * c * (c * (c * 6 - 15) + 10)
}
/** one full turn on the spot, 2.1 → 2.95 s, and its hop */
const spinAt = (t: number) => TAU * smoother((t - 2.1) / 0.85)
const spinHop = (t: number) => (t > 2.2 && t < 2.85 ? 0.07 * Math.sin((Math.PI * (t - 2.2)) / 0.65) : 0)
/** the victory bounce: three little hops */
const bounceAt = (t: number) => (t > 5.95 && t < 6.85 ? 0.035 * Math.abs(Math.sin((Math.PI * (t - 5.95)) / 0.3)) : 0)

const V = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

function lucha(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(t)
  const knee = k.knee * a.legs
  const R = reach(1, V(k.wR), V(k.pR).normalize())
  const L = reach(-1, V(k.wL), V(k.pL).normalize())
  const sc = (e: Euler3, s: number): Euler3 => [e[0] * s, e[1] * s, e[2] * s]
  // the cape flutters while it flies, and never swings forward into his back
  const flutter = Math.sin(t * TAU * 3.2) * Math.min(1, -k.cape[1]) * 0.12
  const capeBack = Math.min(0, k.cape[1] + flutter) * a.body
  const bob = spinHop(t) + bounceAt(t)
  const rot: Record<string, Euler3> = {
    thighR: [0, 0, (knee - k.legBack) * a.legs],
    thighL: [0, 0, (knee - k.legBack * 0.7) * a.legs],
    shinR: [0, 0, (-2 * knee - k.tuck) * a.legs],
    shinL: [0, 0, (-2 * knee - k.tuck * 1.3) * a.legs],
    footR: [0, 0, (knee - 0.3 * k.tuck) * a.legs],
    footL: [0, 0, (knee - 0.3 * k.tuck) * a.legs],
    pelvis: [0, spinAt(t) * a.body, k.pitch * a.body],
    spine: [0, k.yaw * 0.4 * a.body, k.lean * 0.45 * a.body],
    chest: [0, k.yaw * 0.6 * a.body, k.lean * 0.55 * a.body],
    neck: [0, k.head[0] * 0.4 * a.head, k.head[1] * 0.35 * a.head],
    head: [0, k.head[0] * 0.6 * a.head, k.head[1] * 0.65 * a.head],
    upperarmR: sc(R.upper, a.arms),
    forearmR: sc(R.fore, a.arms),
    upperarmL: sc(L.upper, a.arms),
    forearmL: sc(L.fore, a.arms),
    handR: [0, 0, 0],
    handL: [0, 0, 0],
    cape: [k.cape[0] * a.body, 0, capeBack],
  }
  // the pelvis sinks as the knees bend (thigh and shin 0.33 each)
  const drop = 0.66 * (1 - Math.cos(knee))
  const curl = Math.min(1, k.curl) * a.hands
  return { rot, curl: { R: curl, L: curl }, lift: [0, (k.lift + bob) * a.body - drop, 0] }
}

/** a child: the adult kit scaled to stand about at a grown-up's chest (the mask is built big, see ./luchador.ts) */
export const MOTION: Motion = { special: { label: '¡Lucha!', pose: lucha }, stride: 1, size: [0.64, 0.64, 0.66] }
