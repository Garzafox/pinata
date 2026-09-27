// PROTOTYPE — throwaway look test (see ./curandera.ts): the Curandera's own clip, the limpia (a cleansing). She sweeps
// the bundle of herbs in slow loops — raised high at her right, brushed down across her front to the left, swung out
// low and lifted again, the second loop up over the mask — the leaves trailing the stroke, while the left hand holds
// the sahumerio level in front of her and lifts it once a loop; the body sways with the herbs, the head is bowed.
// Both arms reach their targets with the two-bone IK in ../../mariachi/pose.ts (targets and the hands' rotations in
// the chest's frame, so the torso sways freely). One loop is 8 s at rate 1. Under the long enredo she takes a shorter
// stride in the shared walk.
import * as THREE from 'three'
import { joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { herbDir } from './curandera'

const TAU = Math.PI * 2
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const POLE_R = V([-0.25, -0.55, 0.8]).normalize()
const POLE_L = V([-0.3, -0.8, -0.45]).normalize()
const SHOULDER_R = V(joints(1).shoulder)
const HERBS = V(herbDir())
/** the sahumerio held level: the hand's rest rotation, in the chest's frame */
const LEVEL = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const scale = (e: Euler3, k: number): Euler3 => [e[0] * k, e[1] * k, e[2] * k]

/** the loop's keys: high at the right (low: beside the mask; high: up over it), across the chest, low left, out low right */
const HIGH_A = V([0.16, 1.5, 0.38])
const HIGH_B = V([0.2, 1.58, 0.2])
const KEYS = [V([0.33, 1.14, 0.08]), V([0.3, 0.82, 0.04]), V([0.14, 0.92, 0.42])]

/** a closed Catmull-Rom through the keys, u in [0, 1) */
function loop(keys: THREE.Vector3[], u: number, out: THREE.Vector3) {
  const n = keys.length
  const f = (((u % 1) + 1) % 1) * n
  const i = Math.floor(f)
  const t = f - i
  const p0 = keys[(i + n - 1) % n]!
  const p1 = keys[i]!
  const p2 = keys[(i + 1) % n]!
  const p3 = keys[(i + 2) % n]!
  const t2 = t * t
  const t3 = t2 * t
  return out.set(0, 0, 0)
    .addScaledVector(p0, -0.5 * t3 + t2 - 0.5 * t)
    .addScaledVector(p1, 1.5 * t3 - 2.5 * t2 + 1)
    .addScaledVector(p2, -1.5 * t3 + 2 * t2 + 0.5 * t)
    .addScaledVector(p3, 0.5 * t3 - 0.5 * t2)
}

const P = new THREE.Vector3()
const Pn = new THREE.Vector3()
const D = new THREE.Vector3()
const Q = new THREE.Quaternion()

function limpia(t: number, a: Amounts): Pose {
  const ph = (t / 8) * TAU * a.rate
  // two loops per 8 s; the first beside the mask, the second up over it
  const w = 0.5 - 0.5 * Math.cos(ph)
  const keys = [HIGH_A.clone().lerp(HIGH_B, w), ...KEYS]
  // lingering at the top, brushing down quicker
  const c = (2 * ph) / TAU
  const u = c - 0.045 * Math.sin(TAU * c)
  loop(keys, u, P)
  loop(keys, u + 0.01, Pn)
  const vel = Pn.sub(P).normalize()
  // the leaves point out from the shoulder and up, trailing the stroke
  D.copy(P).sub(SHOULDER_R).normalize().addScaledVector(UP, THREE.MathUtils.clamp(0.35 + 1.2 * (P.y - 1.0), 0, 1)).addScaledVector(vel, -0.7).normalize()
  Q.setFromUnitVectors(HERBS, D)
  const r = reach(1, P, POLE_R, Q)
  // the left: the sahumerio held level in front, lifted toward the face once a loop
  const lift = 0.5 - 0.5 * Math.cos(ph + 0.8)
  const L = V([0.26 + 0.03 * lift, 1.0 + 0.17 * lift + 0.012 * Math.sin(3 * ph), -0.24 + 0.04 * lift])
  const l = reach(-1, L, POLE_L, LEVEL)
  // the body follows the herbs: twists toward them, leans into the stroke
  const side = (P.z - 0.18) / 0.25
  const high = (P.y - 1.15) / 0.35
  const rot: Record<string, Euler3> = {
    upperarmR: scale(r.upper, a.arms),
    forearmR: scale(r.fore, a.arms),
    handR: scale(r.hand, a.arms * a.hands),
    upperarmL: scale(l.upper, a.arms),
    forearmL: scale(l.fore, a.arms),
    handL: scale(l.hand, a.arms),
    pelvis: [0.025 * side * a.body, 0.04 * side * a.body, 0],
    spine: [-0.02 * side * a.body, 0.03 * side * a.body, -0.03 * a.body],
    chest: [-0.035 * side * a.body, 0.08 * side * a.body, (-0.04 + 0.03 * high) * a.body],
    // the head bowed over the work, following the herbs a little
    neck: [0, 0.06 * side * a.head, -0.07 * a.head],
    head: [0.05 * side * a.head, 0.12 * side * a.head, (-0.17 + 0.07 * high) * a.head],
    thighR: [0.02 * side * a.legs, 0, 0],
    thighL: [0.02 * side * a.legs, 0, 0],
  }
  return { rot, curl: { R: 0.62 * a.hands, L: 0.58 * a.hands }, lift: [0, -0.006 * a.body, 0.012 * side * a.body] }
}

export const MOTION: Motion = { special: { label: 'Limpia', pose: limpia }, stride: 0.66, grip: { R: 0.62, L: 0.58 } }
