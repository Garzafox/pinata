// PROTOTYPE — throwaway look test (see ./viejito.ts): the Viejito's own clip, the Danza de los Viejitos. He stands
// hunched over his cane, knees bent, trembling and shuffling like a frail old man; then, all of a sudden, a burst of
// lively zapateado, the knees high and the feet stamping, the cane tapping along; then he's frail again. The right
// hand stays on the cane through a two-bone IK (../../mariachi/pose.ts `reach`): the cane's foot is planted on the
// ground (a fixed point in the world), solved in the chest's frame from the torso's own pose, so the body can bend
// and bounce while the cane stays put. The feet stay on the ground: the pelvis drops to the lower foot.
import * as THREE from 'three'
import { BONES } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { RIBBON_BONES, caneFrame } from './viejito'

const TAU = Math.PI * 2
/** one loop: frail, the burst of zapateado, frail again */
const LOOP = 7.2
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
const mixE = (a: Euler3 | undefined, b: Euler3 | undefined, t: number): Euler3 => {
  const p = a ?? [0, 0, 0]
  const q = b ?? [0, 0, 0]
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
}

const PIV = new Map(BONES.map((b) => [b.name, b.pivot]))
const piv = (n: string) => PIV.get(n)!

// ── legs: 2D (x, y) forward kinematics, to keep the lower foot on the ground ──────────────────────────────────────
const rot2 = (v: [number, number], a: number): [number, number] => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)]
const HIP_OFF: [number, number] = [piv('thighR')[0] - piv('pelvis')[0], piv('thighR')[1] - piv('pelvis')[1]]
const THIGH_V: [number, number] = [piv('shinR')[0] - piv('thighR')[0], piv('shinR')[1] - piv('thighR')[1]]
const SHIN_V: [number, number] = [piv('footR')[0] - piv('shinR')[0], piv('footR')[1] - piv('shinR')[1]]
/** the ankle, relative to the pelvis's pivot, for a pelvis pitch and the thigh's and shin's own */
function ankle(pz: number, thigh: number, shin: number): [number, number] {
  const h = rot2(HIP_OFF, pz)
  const k = rot2(THIGH_V, pz + thigh)
  const a = rot2(SHIN_V, pz + thigh + shin)
  return [h[0] + k[0] + a[0], h[1] + k[1] + a[1]]
}
const ANKLE0 = ankle(0, 0, 0)
/** the knee, relative to the pelvis's rest pivot (add the pelvis's lift) */
function knee(pz: number, thigh: number): [number, number] {
  const h = rot2(HIP_OFF, pz)
  const k = rot2(THIGH_V, pz + thigh)
  const p = piv('pelvis')
  return [p[0] + h[0] + k[0], p[1] + h[1] + k[1]]
}

/** a leg bent at the knee, the foot kept level (its world pitch `toe` below level) */
function leg(rot: Record<string, Euler3>, n: 'R' | 'L', pz: number, thighWorld: number, shin: number, toe = 0) {
  rot[`thigh${n}`] = [0, 0, thighWorld - pz]
  rot[`shin${n}`] = [0, 0, shin]
  rot[`foot${n}`] = [0, 0, -(thighWorld + shin) + toe]
}

// ── the cane: planted at a point on the ground, the hand reaching it ─────────────────────────────────────────────
const CANE = caneFrame()
const WRIST0 = new THREE.Vector3(...piv('handR'))
const TIP0 = new THREE.Vector3(...CANE.tip)

/** the chest's world matrix for a pose (pelvis → spine → chest; bones at their pivots) */
function chestMatrix(rot: Record<string, Euler3>, lift: [number, number, number]) {
  const m = new THREE.Matrix4()
  const t = new THREE.Matrix4()
  const r = new THREE.Matrix4()
  const e = new THREE.Euler()
  let prev: readonly number[] = [0, 0, 0]
  for (const n of ['pelvis', 'spine', 'chest']) {
    const p = piv(n)
    const off: readonly number[] = n === 'pelvis' ? lift : [0, 0, 0]
    t.makeTranslation(p[0] - prev[0]! + off[0]!, p[1] - prev[1]! + off[1]!, p[2] - prev[2]! + off[2]!)
    const x = rot[n] ?? [0, 0, 0]
    r.makeRotationFromEuler(e.set(x[0], x[1], x[2]))
    m.multiply(t).multiply(r)
    prev = p
  }
  return m
}

/** a world point in the chest's rest frame (what reach wants) */
function toChest(rot: Record<string, Euler3>, lift: [number, number, number], p: THREE.Vector3) {
  return p.clone().applyMatrix4(chestMatrix(rot, lift).invert()).add(new THREE.Vector3(...piv('chest')))
}

/** set the right arm so the cane's foot stands at `ground`, the cane leaning `lean` (rad, top back toward him) */
function onCane(rot: Record<string, Euler3>, lift: [number, number, number], ground: THREE.Vector3, lean: number, amount: number) {
  const qw = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, lean))
  const wrist = ground.clone().sub(TIP0.clone().sub(WRIST0).applyQuaternion(qw))
  const M = chestMatrix(rot, lift)
  const target = toChest(rot, lift, wrist)
  const rc = new THREE.Quaternion().setFromRotationMatrix(M)
  const hand = rc.invert().multiply(qw)
  const R = reach(1, target, new THREE.Vector3(-0.5, -0.1, 0.9), hand)
  rot.upperarmR = mixE([0.14, 0, 0.04], R.upper, amount)
  rot.forearmR = mixE([0, 0, 0.18], R.fore, amount)
  rot.handR = mixE([0, 0, 0], R.hand, amount)
}

const qa = new THREE.Quaternion()
const ea = new THREE.Euler()
const va = new THREE.Vector3()
/** a ribbon sector swung out about the brim's tangent by `angle` */
function ribbonSwing(axis: readonly number[], angle: number): Euler3 {
  ea.setFromQuaternion(qa.setFromAxisAngle(va.set(axis[0]!, axis[1]!, axis[2]!), angle))
  return [ea.x, ea.y, ea.z]
}

// ── the dance ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the stamping foot's lift through its beat (0…1 of the cycle): up quickly, a moment high, then down hard */
function stampLift(u: number) {
  if (u < 0.3) return Math.sin((u / 0.3) * (Math.PI / 2))
  if (u < 0.42) return 1 - ((u - 0.3) / 0.12) ** 2
  return 0
}

export function viejitoDance(t: number, a: Amounts): Pose {
  const T = (((t * a.rate) % LOOP) + LOOP) % LOOP
  // how much of the zapateado: none while frail, a quick rise into it, and a slower sag back out
  const Z = smooth(2.6, 3.0, T) * (1 - smooth(5.4, 6.1, T))
  const F = 1 - Z
  // the old man's tremble: a few fast, small, uneven shakes
  const tr = (f: number, ph: number) => Math.sin(t * TAU * f + ph) * 0.6 + Math.sin(t * TAU * f * 1.73 + ph * 2.1) * 0.4
  const shake = F * 1 + Z * 0.25

  const rot: Record<string, Euler3> = {}
  // ── the torso: hunched over when frail, lifting a little while he stamps
  const shuffle = T * TAU * 0.75
  const beat = T * TAU * 1.3
  const bounce = Z * Math.abs(Math.sin(beat))
  const pz = (-0.12 * F - 0.04 * Z) * a.body
  rot.pelvis = [0.04 * Math.sin(Z > 0.5 ? beat : shuffle) * a.body, 0.06 * Math.sin(shuffle) * F * a.body, pz]
  rot.spine = [0, 0, (-0.27 * F - 0.08 * Z + 0.012 * tr(6.1, 0) * shake) * a.body]
  rot.chest = [0.02 * Math.sin(shuffle) * F * a.body, 0.05 * Math.sin(beat) * Z * a.body, (-0.36 * F - 0.12 * Z + 0.05 * bounce) * a.body]
  rot.neck = [0, 0, (0.26 * F + 0.08 * Z) * a.head]
  rot.head = [(0.04 * tr(5.3, 1) * shake + 0.05 * Math.sin(shuffle * 0.5)) * a.head, (0.12 * Math.sin(T * TAU * 0.21) * F + 0.1 * Math.sin(beat * 0.5) * Z) * a.head, (0.24 * F + 0.06 * Z + 0.03 * tr(4.7, 2) * shake - 0.08 * bounce) * a.head]

  // ── the legs: knees bent and shuffling when frail; knees high and stamping in the zapateado
  for (const [n, off] of [['R', 0], ['L', Math.PI]] as const) {
    // shuffling: each foot in turn lifts a hair and settles
    const sh = Math.max(0, Math.sin(shuffle + off)) ** 2
    const fThigh = 0.42 + 0.16 * sh
    const fShin = -0.82 - 0.26 * sh + 0.04 * tr(6.5, off) * shake
    // stamping
    const u = (((beat + off) / TAU) % 1 + 1) % 1
    const L = stampLift(u)
    const zThigh = 0.3 + 1.2 * L
    const zShin = -0.62 - 1.25 * L
    leg(rot, n, pz, (fThigh * F + zThigh * Z) * a.legs, (fShin * F + zShin * Z) * a.legs, 0.25 * L * Z * a.legs)
  }
  // the pelvis drops so the lower foot stands on the ground, and shifts so it stays where it was
  const aR = ankle(pz, rot.thighR![2], rot.shinR![2])
  const aL = ankle(pz, rot.thighL![2], rot.shinL![2])
  const low = aR[1] < aL[1] ? aR : aL
  // a little hop off the standing foot as the other comes up
  const hop = Z * 0.022 * Math.max(0, Math.sin(beat * 2 - 0.6)) ** 2 * a.legs
  const lift: [number, number, number] = [(ANKLE0[0] - low[0]) * 0.8, ANKLE0[1] - low[1] + hop, 0.01 * Math.sin(shuffle) * F * a.body]

  // the ribbons: swaying a little as he shuffles, flung out with every stamp, each sector a beat behind the last
  for (const [k, r] of RIBBON_BONES.entries()) {
    const out = F * (0.03 * Math.sin(shuffle + k * 0.9) + 0.012 * tr(5.5, k)) + Z * (0.14 + 0.5 * Math.max(0, Math.sin(beat * 2 - 1.1 - k * 0.35)) ** 2)
    rot[r.def.name] = ribbonSwing(r.axis, out * a.body)
  }

  // ── the left arm: the hand propped on the left knee when frail, flung out for balance while he stamps
  const kneeL = knee(pz, rot.thighL![2])
  const onKnee = reach(-1, toChest(rot, lift, new THREE.Vector3(kneeL[0] + lift[0] - 0.035, kneeL[1] + lift[1] + 0.135, -0.155 + 0.004 * tr(5.9, 3))), new THREE.Vector3(-0.2, 0.1, -1))
  const out: Euler3[] = [[0.75, 0, 0.35 + 0.35 * Math.sin(beat)], [0, 0, 0.9 + 0.2 * Math.sin(beat + 1)]]
  rot.upperarmL = mixE(onKnee.upper, out[0], Z).map((v) => v * a.arms) as Euler3
  rot.forearmL = mixE(onKnee.fore, out[1], Z).map((v) => v * a.arms) as Euler3
  rot.handL = [0.08 * tr(7.2, 1) * shake * a.hands, 0, (0.1 + 0.06 * tr(6.8, 0) * shake) * a.hands]

  // ── the right hand on the cane: planted a little ahead and to the side; it taps along with the stamping
  const tap = Z * Math.max(0, Math.sin(beat * 2)) ** 3 * 0.05
  const ground = new THREE.Vector3(0.26 + 0.04 * Z, tap + 0.004 * tr(6.3, 0.5) * shake, 0.27)
  onCane(rot, lift, ground, 0.14 - 0.06 * Z, a.arms)

  return {
    rot,
    curl: { R: 0.95, L: (0.35 + 0.1 * tr(3.1, 0) * shake) * a.hands + 0.2 * Z },
    lift,
  }
}

export const MOTION: Motion = { special: { label: 'Danza de los Viejitos', pose: viejitoDance }, stride: 1, grip: { R: 0.85 } }
