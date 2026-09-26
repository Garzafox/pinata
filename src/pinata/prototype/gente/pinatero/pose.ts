// PROTOTYPE — throwaway look test (see ./pinatero.ts): the Piñatero's own clip, "Posada swing". The host shows a kid
// how to break the piñata: the palo up at his right, three big swings (a wind-up tilting it over his right shoulder,
// an arc up in front of the mask and a strike across to his left), knees bouncing on each beat; then he looks round
// for who's next, and laughs, the stick lowered, his left hand on his belly, his shoulders shaking. 7.6 s a loop.
// The right arm reaches through the two-bone IK in ../../mariachi/pose.ts: a wrist target and the stick's direction,
// in the chest's frame, so the torso can twist and bounce freely under the swing.
import * as THREE from 'three'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { V3 } from '../../paper/sdf'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { PALO_AXIS } from './pinatero'

const LOOP = 7.6
const SWING = 1.6

interface Key {
  t: number
  /** the right wrist (chest frame) */
  w: V3
  /** the way the palo points */
  d: V3
  /** the hand turned about the palo */
  roll: number
  /** where the right elbow points */
  pole: V3
  /** knee bend (rad at the hip) */
  knee: number
  /** chest turn (+ to his left) */
  yaw: number
  head: [number, number]
  /** left arm: out, forward, elbow */
  left: V3
  /** 0…1: the left hand on his belly (laughing) */
  belly: number
  /** 0…1: laughing */
  laugh: number
}

const READY = { w: [0.2, 1.34, 0.32] as V3, d: [0.12, 1, 0.3] as V3, roll: 0, pole: [-0.1, -0.4, 1] as V3 }
const swing = (t0: number, big: number): Key[] => [
  { t: t0, ...READY, knee: 0.08, yaw: 0, head: [0, 0.05], left: [0.45, 0.25, 0.5], belly: 0, laugh: 0 },
  // wind-up: the stick tilts over his right shoulder, the chest turns right, he rises
  { t: t0 + 0.5, w: [0.13, 1.46, 0.34], d: [-0.05, 0.62, 0.8 + 0.2 * big], roll: 0.1, pole: [-0.2, -0.3, 1], knee: 0.02, yaw: -0.2 - 0.08 * big, head: [-0.18, 0.18], left: [0.62, 0.2, 0.35], belly: 0, laugh: 0 },
  // the arc: up in front of the mask
  { t: t0 + 0.76, w: [0.3, 1.48, 0.26], d: [0.35, 1, 0.1], roll: 0, pole: [0, -0.5, 1], knee: 0.1, yaw: 0, head: [0, 0.15], left: [0.55, 0.3, 0.45], belly: 0, laugh: 0 },
  // the strike: across to his left, knees dipping
  { t: t0 + 0.9, w: [0.36, 1.16, 0.03], d: [0.75, -0.15, -0.65], roll: 0, pole: [0, -0.7, 1], knee: 0.3 + 0.06 * big, yaw: 0.22 + 0.06 * big, head: [0.12, -0.12], left: [0.7, 0.05, 0.25], belly: 0, laugh: 0 },
  // follow-through
  { t: t0 + 1.08, w: [0.3, 1.02, -0.05], d: [0.5, -0.62, -0.6], roll: 0, pole: [0, -0.8, 1], knee: 0.24, yaw: 0.24, head: [0.14, -0.16], left: [0.6, 0.1, 0.35], belly: 0, laugh: 0 },
  // round by his right hip and back up, a second little bounce on the way
  { t: t0 + 1.3, w: [0.2, 1.02, 0.32], d: [0.7, 0.35, 0.35], roll: 0, pole: [-0.2, -0.6, 1], knee: 0.16, yaw: 0.05, head: [0.02, 0], left: [0.5, 0.25, 0.45], belly: 0, laugh: 0 },
]

const KEYS: Key[] = [
  ...swing(0, 0),
  ...swing(SWING, 0.5),
  ...swing(2 * SWING, 1),
  // looking round for the next one: left, then right; the free hand asks "who's next?"
  { t: 4.8, ...READY, knee: 0.08, yaw: 0, head: [0, 0.05], left: [0.45, 0.25, 0.5], belly: 0, laugh: 0 },
  { t: 5.15, ...READY, w: [0.14, 1.28, 0.36], d: [0.05, 1, 0.42], knee: 0.12, yaw: 0.12, head: [0.55, 0.08], left: [0.75, 0.55, 0.9], belly: 0, laugh: 0 },
  { t: 5.45, ...READY, w: [0.14, 1.28, 0.36], d: [0.05, 1, 0.42], knee: 0.06, yaw: 0.1, head: [0.55, 0.02], left: [0.75, 0.55, 0.9], belly: 0, laugh: 0 },
  { t: 5.85, ...READY, w: [0.16, 1.3, 0.35], d: [0.05, 1, 0.4], knee: 0.12, yaw: -0.12, head: [-0.5, 0.06], left: [0.6, 0.45, 0.7], belly: 0, laugh: 0 },
  // the laugh: the stick lowered like a staff, the left hand on his belly, head back
  { t: 6.3, w: [0.2, 1.04, 0.3], d: [0.25, 1, 0.12], roll: 0, pole: [-0.2, -0.6, 1], knee: 0.12, yaw: 0, head: [0, 0.3], left: [0, 0, 0], belly: 1, laugh: 1 },
  { t: 7.1, w: [0.2, 1.06, 0.3], d: [0.25, 1, 0.12], roll: 0, pole: [-0.2, -0.6, 1], knee: 0.1, yaw: 0, head: [0.08, 0.24], left: [0, 0, 0], belly: 1, laugh: 1 },
  { t: LOOP, ...READY, knee: 0.08, yaw: 0, head: [0, 0.05], left: [0.45, 0.25, 0.5], belly: 0, laugh: 0 },
]

const ease = (x: number) => x * x * (3 - 2 * x)
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mix3 = (a: V3, b: V3, k: number): V3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]

function keyAt(t: number): Key {
  let i = 0
  while (i + 2 < KEYS.length && KEYS[i + 1]!.t <= t) i++
  const a = KEYS[i]!
  const b = KEYS[i + 1]!
  const k = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))))
  return {
    t,
    w: mix3(a.w, b.w, k),
    d: mix3(new THREE.Vector3(...a.d).normalize().toArray() as V3, new THREE.Vector3(...b.d).normalize().toArray() as V3, k),
    roll: mixN(a.roll, b.roll, k),
    pole: mix3(a.pole, b.pole, k),
    knee: mixN(a.knee, b.knee, k),
    yaw: mixN(a.yaw, b.yaw, k),
    head: [mixN(a.head[0], b.head[0], k), mixN(a.head[1], b.head[1], k)],
    left: mix3(a.left, b.left, k),
    belly: mixN(a.belly, b.belly, k),
    laugh: mixN(a.laugh, b.laugh, k),
  }
}

const A0 = new THREE.Vector3(...PALO_AXIS)
const BELLY_AT = new THREE.Vector3(0.19, 0.92, -0.05)
const BELLY_POLE = new THREE.Vector3(-0.3, -0.4, -1)

function posada(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(t)
  // the laugh: quick little shakes of the shoulders and head, bouncing knees
  const shake = Math.sin(t * Math.PI * 2 * 5.5) * k.laugh
  const hop = Math.abs(Math.sin(t * Math.PI * 2 * 2.75)) * k.laugh
  const knee = (k.knee + 0.05 * hop) * a.legs
  // the right arm: wrist to its target, the fist turned so the palo points along d
  const D = new THREE.Vector3(...k.d).normalize()
  const hand = new THREE.Quaternion().setFromAxisAngle(D, k.roll).multiply(new THREE.Quaternion().setFromUnitVectors(A0, D))
  const R = reach(1, new THREE.Vector3(...k.w), new THREE.Vector3(...k.pole).normalize(), hand)
  const L = reach(-1, BELLY_AT, BELLY_POLE.clone().normalize())
  const sc = (e: Euler3, s: number): Euler3 => [e[0] * s, e[1] * s, e[2] * s]
  const blend = (x: Euler3, y: Euler3, m: number): Euler3 => [mixN(x[0], y[0], m), mixN(x[1], y[1], m), mixN(x[2], y[2], m)]
  const leftFree: Euler3 = [k.left[0], 0, k.left[1]]
  const rot: Record<string, Euler3> = {
    // knees bend: thighs forward, shins back, feet level
    thighR: [0, 0, knee],
    thighL: [0, 0, knee],
    shinR: [0, 0, -2 * knee],
    shinL: [0, 0, -2 * knee],
    footR: [0, 0, knee],
    footL: [0, 0, knee],
    pelvis: [0, k.yaw * 0.3 * a.body, 0],
    spine: [0.015 * shake * a.body, k.yaw * 0.3 * a.body, -0.02 * k.laugh * a.body],
    chest: [0.045 * shake * a.body, k.yaw * 0.4 * a.body, (-0.05 * k.laugh + 0.03 * shake) * a.body],
    neck: [0, k.head[0] * 0.4 * a.head, 0],
    head: [0.04 * shake * a.head, k.head[0] * 0.6 * a.head, (k.head[1] + 0.05 * shake) * a.head],
    upperarmR: sc(R.upper, a.arms),
    forearmR: sc(R.fore, a.arms),
    handR: sc(R.hand, a.hands),
    upperarmL: sc(blend(leftFree, L.upper, k.belly), a.arms),
    forearmL: sc(blend([0, -0.3 * (1 - k.belly), k.left[2]], L.fore, k.belly), a.arms),
    handL: sc([0, 0.4 * (1 - k.belly), -0.15 * k.belly], a.hands),
  }
  // the pelvis sinks as the knees bend (thigh and shin 0.33 each)
  const drop = 0.66 * (1 - Math.cos(knee))
  return { rot, curl: { R: 0.95 * a.hands, L: (0.15 + 0.2 * k.belly) * a.hands }, lift: [0, -drop, 0] }
}

export const MOTION: Motion = { special: { label: 'Posada swing', pose: posada }, stride: 1, grip: { R: 0.9 } }
