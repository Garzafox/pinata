// PROTOTYPE — throwaway look test (see ./pirata1.ts): Background pirate 1's motion: his size, and his own clip, "Merienda". He
// eyes the manchego in his fist, brings it up with his mouth opening wide (the carved jaw on its hinge), bites — the jaw
// snaps shut, the head dips onto it and pulls the wedge away — and chews, the jaw working and the head bobbing, the
// morsel showing between his teeth, his left hand patting his belly; a gulp, then a big belly laugh, head back, jaw
// wide, the whole round body shaking; and he settles. 8 s a loop. The arms reach through the two-bone IK in
// ../../../mariachi/pose.ts (a wrist target, an elbow pole and the hand's wanted rotation, all in the chest's frame),
// blended with a relaxed hanging pose.
import * as THREE from 'three'
import { BONES, handFrame, joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import { reach } from '../../mariachi/pose'
import type { V3 } from '../../paper/sdf'
import type { Motion } from '../special'
import { MORSEL_HIDE, SIZE, WEDGE, toKit } from './pirata1'

const LOOP = 8
const TAU = Math.PI * 2
const PIV = new Map(BONES.map((b) => [b.name, b.pivot]))
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const eul = new THREE.Euler()
const Q = (e: Euler3) => new THREE.Quaternion().setFromEuler(eul.set(e[0], e[1], e[2]))
const toE = (q: THREE.Quaternion): Euler3 => {
  eul.setFromQuaternion(q, 'XYZ')
  return [eul.x, eul.y, eul.z]
}
const ease = (x: number) => x * x * (3 - 2 * x)
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mixE = (a: Euler3, b: Euler3, k: number): Euler3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]

/** the rotation taking a1 → b1 with a2 turned toward b2 (a frame onto a frame) */
function turn(a1: V3, a2: V3, b1: V3, b2: V3): THREE.Quaternion {
  const basis = (x: V3, y: V3) => {
    const X = V(x).normalize()
    const Y = V(y).addScaledVector(X, -V(y).dot(X)).normalize()
    return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))
  }
  const from = basis(a1, a2)
  return new THREE.Quaternion().setFromRotationMatrix(basis(b1, b2).multiply(from.transpose()))
}

// ── the arms ───────────────────────────────────────────────────────────────────────────────────────────────────
interface Arm {
  /** how much of the reach (0: hanging) */
  ik: number
  w: THREE.Vector3
  q: THREE.Quaternion
  pole: V3
}
const HANG: Record<'R' | 'L', { upper: Euler3; fore: Euler3 }> = {
  R: { upper: [0.12, 0, 0.06], fore: [0, 0, 0.26] },
  L: { upper: [-0.12, 0, 0.05], fore: [0, 0, 0.2] },
}
const hang = (s: 1 | -1): Arm => ({ ik: 0, w: V(joints(s).wrist), q: new THREE.Quaternion(), pole: [-0.2, -0.6, s] })
const W0R = V(joints(1).wrist)
/** the right arm holding the wedge's bitten tip at `tip`, pointing along `dir`, its flat face toward `face` */
function cheeseAt(tip: THREE.Vector3, dir: V3, face: V3, pole: V3 = [-0.3, -0.8, 0.6]): Arm {
  const q = turn(WEDGE.T, WEDGE.U, dir, face)
  const w = tip.clone().sub(V(WEDGE.tip).sub(W0R).applyQuaternion(q))
  return { ik: 1, w, q, pole }
}
// the left palm flat on the belly, fingers across it
const HL = handFrame(-1)
const PAT_Q = turn(HL.e3, HL.e1, [-1, 0, 0.15], [0.05, -0.4, 0.92])
const PALM = V(HL.c).add(V(HL.e3).multiplyScalar(0.024)).sub(V(joints(-1).wrist))
const BELLY_AT = V([0.232, 0.94, -0.03])
const patArm = (lift = 0): Arm => ({ ik: 1, w: BELLY_AT.clone().add(V([lift, lift * 0.3, 0])).sub(PALM.clone().applyQuaternion(PAT_Q)), q: PAT_Q, pole: [-0.3, -0.5, -1] })

// ── the mouth, as the neck and head turn ─────────────────────────────────────────────────────────────────────────
const MOUTH_K = V(toKit([0.172, 1.418, 0]))
function mouthAt(neck: Euler3, head: Euler3): THREE.Vector3 {
  const np = V(PIV.get('neck')!)
  const hp = V(PIV.get('head')!)
  return MOUTH_K.clone().sub(hp).applyQuaternion(Q(head)).add(hp).sub(np).applyQuaternion(Q(neck)).add(np)
}

// ── the keys ─────────────────────────────────────────────────────────────────────────────────────────────────────
interface Key {
  t: number
  R: Arm
  L: Arm
  spine: Euler3
  chest: Euler3
  neck: Euler3
  head: Euler3
  jaw: number
  knee: number
  /** chewing, laughing, patting (0…1); the morsel shown in his mouth */
  chew: number
  laugh: number
  pat: number
  eat: number
}
const Z3: Euler3 = [0, 0, 0]
const calm = { chew: 0, laugh: 0, pat: 0, eat: 0 }
const INTO: V3 = [-0.55, 0.2, -0.81]
const FACE_OUT: V3 = [0.2, 1, 0.1]
const HOLD = () => cheeseAt(V([0.29, 1.02, 0.16]), [0.45, 0.85, -0.25], [0.3, 0, 1])
const NECK_BITE: Euler3 = [0, 0, -0.06]
const HEAD_BITE: Euler3 = [0, 0.05, -0.14]

const KEYS: Key[] = [
  { t: 0, R: hang(1), L: hang(-1), spine: Z3, chest: Z3, neck: Z3, head: [0, -0.08, -0.04], jaw: 0, knee: 0.03, ...calm },
  // eyeing the cheese, brought up in front of the belly
  { t: 0.75, R: cheeseAt(V([0.34, 0.92, 0.17]), [0.85, 0.45, -0.2], [0.2, 0.1, 1]), L: hang(-1), spine: Z3, chest: Z3, neck: [0, 0, -0.05], head: [0.1, -0.3, -0.24], jaw: 0.04, knee: 0.05, ...calm },
  // up to the mouth, opening wide
  { t: 1.3, R: cheeseAt(mouthAt([0, 0, -0.02], [0, 0.04, -0.04]).add(V([0.06, -0.025, 0.04])), INTO, FACE_OUT), L: hang(-1), spine: [0, 0, -0.02], chest: [0, 0, -0.02], neck: [0, 0, -0.02], head: [0, 0.04, -0.04], jaw: 0.32, knee: 0.06, ...calm },
  // in: the head dips onto it
  { t: 1.55, R: cheeseAt(mouthAt(NECK_BITE, HEAD_BITE).add(V([0.004, -0.004, 0.006])), INTO, FACE_OUT), L: hang(-1), spine: [0, 0, -0.04], chest: [0, 0, -0.04], neck: NECK_BITE, head: HEAD_BITE, jaw: 0.3, knee: 0.09, ...calm },
  // the bite: the jaw snaps shut
  { t: 1.7, R: cheeseAt(mouthAt(NECK_BITE, HEAD_BITE).add(V([0.006, -0.004, 0.006])), INTO, FACE_OUT), L: hang(-1), spine: [0, 0, -0.04], chest: [0, 0, -0.04], neck: NECK_BITE, head: HEAD_BITE, jaw: 0, knee: 0.09, ...calm, eat: 1 },
  // and tears it off: the head back up, the wedge pulled away
  { t: 2.05, R: cheeseAt(mouthAt(Z3, [0.04, 0.1, 0.06]).add(V([0.12, -0.1, 0.08])), [0.2, 0.6, -0.78], FACE_OUT), L: hang(-1), spine: Z3, chest: [0, 0, 0.02], neck: Z3, head: [0.04, 0.1, 0.06], jaw: 0, knee: 0.05, ...calm, eat: 1 },
  // chewing, pleased with himself: the wedge held up, the left hand patting the belly
  { t: 2.5, R: HOLD(), L: patArm(), spine: Z3, chest: Z3, neck: Z3, head: [0.04, 0.08, 0.02], jaw: 0, knee: 0.06, chew: 1, laugh: 0, pat: 1, eat: 1 },
  { t: 4.4, R: HOLD(), L: patArm(), spine: Z3, chest: Z3, neck: Z3, head: [-0.05, 0.12, 0.05], jaw: 0, knee: 0.06, chew: 1, laugh: 0, pat: 1, eat: 1 },
  // a gulp: the head tips up, the morsel gone
  { t: 4.75, R: HOLD(), L: patArm(), spine: Z3, chest: Z3, neck: [0, 0, 0.05], head: [0, 0.03, 0.12], jaw: 0, knee: 0.05, ...calm, pat: 0.4 },
  // and a big belly laugh: head back, jaw wide, the wedge waved out, the hand on the belly
  { t: 5.15, R: cheeseAt(V([0.26, 1.12, 0.3]), [0.3, 0.9, 0.2], [0.2, 0, 1]), L: patArm(), spine: [0, 0, 0.04], chest: [0, 0, 0.05], neck: [0, 0, 0.08], head: [0, 0, 0.22], jaw: 0.2, knee: 0.08, chew: 0, laugh: 1, pat: 0, eat: 0 },
  { t: 6.7, R: cheeseAt(V([0.27, 1.14, 0.31]), [0.3, 0.9, 0.2], [0.2, 0, 1]), L: patArm(), spine: [0, 0, 0.05], chest: [0, 0, 0.06], neck: [0, 0, 0.1], head: [0.05, -0.05, 0.26], jaw: 0.22, knee: 0.08, chew: 0, laugh: 1, pat: 0, eat: 0 },
  // settling, still smiling
  { t: 7.3, R: hang(1), L: hang(-1), spine: Z3, chest: Z3, neck: Z3, head: [0, 0.03, -0.02], jaw: 0.02, knee: 0.06, ...calm },
  { t: LOOP, R: hang(1), L: hang(-1), spine: Z3, chest: Z3, neck: Z3, head: [0, -0.08, -0.04], jaw: 0, knee: 0.03, ...calm },
]

const mixArm = (a: Arm, b: Arm, k: number): Arm => ({ ik: mixN(a.ik, b.ik, k), w: a.w.clone().lerp(b.w, k), q: a.q.clone().slerp(b.q, k), pole: mixE(a.pole, b.pole, k) })
function keyAt(t: number): Key {
  let i = 0
  while (i + 2 < KEYS.length && KEYS[i + 1]!.t <= t) i++
  const a = KEYS[i]!
  const b = KEYS[i + 1]!
  const k = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))))
  return {
    t,
    R: mixArm(a.R, b.R, k),
    L: mixArm(a.L, b.L, k),
    spine: mixE(a.spine, b.spine, k),
    chest: mixE(a.chest, b.chest, k),
    neck: mixE(a.neck, b.neck, k),
    head: mixE(a.head, b.head, k),
    jaw: mixN(a.jaw, b.jaw, k),
    knee: mixN(a.knee, b.knee, k),
    chew: mixN(a.chew, b.chew, k),
    laugh: mixN(a.laugh, b.laugh, k),
    pat: mixN(a.pat, b.pat, k),
    eat: mixN(a.eat, b.eat, k),
  }
}

/** an arm posed by the reach, blended with the hanging pose by `ik`, scaled by the panel's amounts */
function arm(s: 1 | -1, A: Arm, arms: number, hands: number) {
  const n = s > 0 ? 'R' : 'L'
  const R = reach(s, A.w, V(A.pole).normalize(), A.q)
  const up = Q(HANG[n].upper).slerp(R.q.upper, A.ik)
  const fore = Q(HANG[n].fore).slerp(R.q.fore, A.ik)
  const hand = new THREE.Quaternion().slerp(R.q.hand, A.ik)
  const I = new THREE.Quaternion()
  return { upper: toE(I.clone().slerp(up, arms)), fore: toE(I.clone().slerp(fore, arms)), hand: toE(I.clone().slerp(hand, hands)) }
}

function merienda(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(t)
  // chewing: the jaw working in a steady rhythm, the head nodding with it and rolling a little (cheek to cheek)
  const ph = t * TAU * 2.2
  const bite = 0.5 + 0.5 * Math.sin(ph)
  const chewJaw = k.chew * (0.02 + 0.2 * bite * bite)
  const roll = Math.sin(ph * 0.5) * k.chew
  // laughing: ha-ha-ha, the jaw bouncing, the belly and shoulders shaking, the head rocking back
  const ha = Math.abs(Math.sin(t * TAU * 3.4))
  const shake = Math.sin(t * TAU * 6.8) * k.laugh
  // patting: the palm lifts off the belly and comes back
  const pat = Math.max(0, Math.sin(t * TAU * 2.4)) ** 2 * k.pat
  k.L = mixArm(k.L, patArm(0.035), pat)
  const R = arm(1, k.R, a.arms, a.hands)
  const L = arm(-1, k.L, a.arms, a.hands)
  const knee = (k.knee + 0.03 * k.laugh * ha) * a.legs
  const rot: Record<string, Euler3> = {
    thighR: [0, 0, knee],
    thighL: [0, 0, knee],
    shinR: [0, 0, -2 * knee],
    shinL: [0, 0, -2 * knee],
    footR: [0, 0, knee],
    footL: [0, 0, knee],
    pelvis: [0.012 * shake * a.body, 0, 0],
    spine: [k.spine[0] * a.body, k.spine[1] * a.body, (k.spine[2] + 0.02 * shake) * a.body],
    chest: [k.chest[0] * a.body, k.chest[1] * a.body, (k.chest[2] + 0.025 * shake) * a.body],
    neck: [k.neck[0] * a.head, k.neck[1] * a.head, k.neck[2] * a.head],
    head: [(k.head[0] + 0.04 * roll) * a.head, (k.head[1] + 0.03 * roll) * a.head, (k.head[2] - 0.05 * k.chew * bite + 0.06 * k.laugh * ha) * a.head],
    // the jaw drops the chin rotating about −z
    jaw: [0, 0, -(k.jaw + chewJaw + 0.12 * k.laugh * ha) * a.head],
    // the morsel: brought down into the mouth after the bite, rolling about as he chews
    morsel: [0, 0.15 * roll * k.eat, (-MORSEL_HIDE + 0.08 * bite * k.chew) * k.eat],
    hat: [0.02 * shake * a.head, 0, -0.03 * k.laugh * ha * a.head],
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: R.hand,
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: L.hand,
  }
  const drop = 0.66 * (1 - Math.cos(knee))
  return { rot, curl: { R: 0.85 * a.hands, L: (0.25 - 0.15 * k.pat) * a.hands }, lift: [0, -drop + 0.006 * k.laugh * ha * a.body, 0] }
}

export const MOTION: Motion = { special: { label: 'Merienda (cheese, chew, laugh)', pose: merienda }, stride: 0.82, grip: { R: 0.8 }, size: SIZE }
