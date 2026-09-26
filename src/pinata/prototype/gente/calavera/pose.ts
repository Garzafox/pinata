// PROTOTYPE — throwaway look test (see ./calavera.ts): the Calavera's own clip, "Serenata": a slow, swaying waltz.
// She sways side to side on a one-two-three, the free knee easing on each change of weight, the skirt swinging a
// little behind her hips; the veladora is held up in front of her and carried in a slow arc (a two-bone IK in the
// chest's frame, as ../../mariachi/pose.ts does), her wrist turned so the candle always hangs straight down; the head
// tilts sweetly, the torso turns toward the light, the left arm floats out.
import * as THREE from 'three'
import { joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { Motion } from '../special'
import { CANDLE } from './calavera'

const TAU = Math.PI * 2
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const toEuler = (q: THREE.Quaternion): Euler3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}
const Q = (r: Euler3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]))

/** two-bone IK for the right arm: the upper arm and forearm rotations that put the wrist at `target` (chest frame) */
function reachR(target: THREE.Vector3, pole: THREE.Vector3) {
  const j = joints(1)
  const S = V(j.shoulder)
  const E0 = V(j.elbow)
  const W0 = V(j.wrist)
  const a = E0.distanceTo(S)
  const b = W0.distanceTo(E0)
  const dir = target.clone().sub(S)
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
  dir.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  const W = S.clone().addScaledVector(dir, d)
  const q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S).normalize(), E.clone().sub(S).normalize())
  const foreNow = W0.clone().sub(E0).applyQuaternion(q1).normalize()
  const q12 = new THREE.Quaternion().setFromUnitVectors(foreNow, W.clone().sub(E).normalize()).multiply(q1)
  return { q1, q2: q1.clone().invert().multiply(q12) }
}

const DOWN = new THREE.Vector3(0, -1, 0)
const AXIS = V(CANDLE.down)

function serenata(t: number, a: Amounts): Pose {
  // two slow sways in the 8 s loop; the waltz's three beats ride on each half
  const ph = t * TAU * 0.25 * a.rate
  const sw = Math.sin(ph)
  const beat = Math.abs(Math.sin(ph * 1.5))
  // weight goes to the side she sways to; the other knee eases
  const shift = 0.034 * sw * a.body
  const freeL = Math.max(0, sw) ** 1.4
  const freeR = Math.max(0, -sw) ** 1.4
  // a slow turn of the whole figure toward the candle and back, the skirt swinging behind it
  const turn = 0.16 * Math.sin(ph - 0.4) * a.body
  const rot: Record<string, Euler3> = {
    pelvis: [0.035 * sw * a.body, turn, 0],
    spine: [-0.03 * sw * a.body, 0.3 * turn, 0.02 * a.body],
    chest: [-0.02 * sw * a.body, 0.35 * turn + 0.05 * Math.sin(ph * 2) * a.body, -0.04 * a.body],
    skirt: [0.05 * Math.sin(ph - 0.9) * a.body, -0.6 * turn + 0.07 * Math.sin(ph - 1.3) * a.body, 0.01 * Math.sin(ph * 2 - 1) * a.body],
    neck: [0.06 * Math.sin(ph - 0.5) * a.head, 0.1 * Math.sin(ph * 0.5) * a.head, 0.03 * a.head],
    // the head tilts sweetly toward the side she sways to, a little behind the body, and looks at the candle now and then
    head: [(0.16 * Math.sin(ph - 0.8) + 0.04) * a.head, (-0.18 + 0.14 * Math.sin(ph + 0.6)) * a.head, (-0.08 + 0.04 * beat) * a.head],
  }
  for (const [n, free, s] of [['R', freeR, 1], ['L', freeL, -1]] as const) {
    // feet stay planted under the swaying pelvis (see ../../humano/pose.ts for the axes)
    rot[`thigh${n}`] = [(shift / 0.66 - 0.035 * sw * a.body) + 0.02 * s * a.legs, 0, (0.14 * free) * a.legs]
    rot[`shin${n}`] = [0, 0, -0.34 * free * a.legs]
    rot[`foot${n}`] = [0, 0, 0.2 * free * a.legs]
    rot[`toes${n}`] = [0, 0, 0.12 * free * a.legs]
  }
  // the candle: held up in front at shoulder height, carried in a slow arc from her right toward the middle
  const arc = 0.5 + 0.5 * Math.sin(ph + 0.3)
  const target = new THREE.Vector3(0.27 + 0.04 * Math.sin(ph * 2), 1.22 + 0.06 * Math.sin(ph * 0.5 + 0.7) + 0.02 * beat, 0.37 - 0.27 * arc)
  const rest = V(joints(1).wrist)
  const R = reachR(rest.clone().lerp(target, a.arms), V([0.1, -1, 0.9]))
  // the wrist turns so the candle hangs straight down in the world, whatever the torso and arm are doing
  const W = Q(rot.pelvis!).multiply(Q(rot.spine!)).multiply(Q(rot.chest!)).multiply(R.q1).multiply(R.q2)
  const now = AXIS.clone().applyQuaternion(W)
  const fix = new THREE.Quaternion().setFromUnitVectors(now, DOWN)
  const hand = W.clone().invert().multiply(fix).multiply(W)
  rot.upperarmR = toEuler(R.q1)
  rot.forearmR = toEuler(R.q2)
  rot.handR = toEuler(hand)
  // the left arm floats out to the side, the hand soft, rising and falling with the sway
  rot.upperarmL = [(0.42 + 0.1 * sw) * a.arms, 0.15 * a.arms, (0.22 + 0.06 * Math.sin(ph + 1)) * a.arms]
  rot.forearmL = [0, 0, (0.4 - 0.12 * sw) * a.arms]
  rot.handL = [(0.15 + 0.1 * Math.sin(ph * 2)) * a.hands, 0, (0.1 + 0.1 * Math.sin(ph + 2)) * a.hands]
  return {
    rot,
    curl: { R: 0.8 * a.hands + 0.1, L: (0.25 + 0.1 * Math.sin(ph * 2 + 1)) * a.hands },
    lift: [0, -0.012 * (1 - beat) * a.body + 0.004, shift],
  }
}

export const MOTION: Motion = {
  special: { label: 'Serenata (candle waltz)', pose: serenata },
  stride: 0.7,
  grip: { R: 0.8 },
}
