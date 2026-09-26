// PROTOTYPE — throwaway look test (see ./sancho.ts): Sancho's own clip, "Snack break", and his size. He eyes the bolillo
// in his fist, brings it up and takes a big bite (the head dips to it; the mask's mouth doesn't move), chews with his
// head bobbing happily while his left hand pats his belly, then gives a big stretch and a yawn, both arms up, before
// settling again. 7.6 s a loop. Both arms reach through the two-bone IK in ../../mariachi/pose.ts: a wrist target and
// the hand's wanted rotation in the chest's frame, blended (by quaternion) with a relaxed hanging pose.
import * as THREE from 'three'
import { BONES, handFrame, joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { V3 } from '../../paper/sdf'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { BREAD_TIP, MORSEL_HIDE, onMask } from './sancho'

const LOOP = 7.6
const TAU = Math.PI * 2
const PIV = new Map(BONES.map((b) => [b.name, b.pivot]))
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const eul = new THREE.Euler()
const Q = (e: Euler3) => new THREE.Quaternion().setFromEuler(eul.set(e[0], e[1], e[2]))
const toE = (q: THREE.Quaternion): Euler3 => {
  eul.setFromQuaternion(q, 'XYZ')
  return [eul.x, eul.y, eul.z]
}

// ── the hands' rest frames, and a rotation that takes one onto a wanted one ─────────────────────────────────────
/**
 * The hand's rotation (chest frame) that points it along E1 (from the wrist to the fingertips, as if open) with the
 * thumb toward E2; the palm follows.
 */
function orient(s: 1 | -1, E1: V3, E2: V3): THREE.Quaternion {
  const { e1, e2, e3 } = handFrame(s)
  const a1 = V(E1).normalize()
  const a2 = V(E2).addScaledVector(a1, -V(E2).dot(a1)).normalize()
  const a3 = s > 0 ? a2.clone().cross(a1) : a1.clone().cross(a2)
  const to = new THREE.Matrix4().makeBasis(a1, a2, a3)
  const from = new THREE.Matrix4().makeBasis(V(e1), V(e2), V(e3))
  return new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()))
}

/** the relaxed hanging arms (bones' local Eulers) */
const HANG: Record<'R' | 'L', { upper: Euler3; fore: Euler3 }> = {
  R: { upper: [0.1, 0, 0.05], fore: [0, 0, 0.2] },
  L: { upper: [-0.1, 0, 0.05], fore: [0, 0, 0.2] },
}
/** the wrist, in the chest's frame, for an arm's upper and forearm rotations */
function fkWrist(s: 1 | -1, upper: Euler3, fore: Euler3): V3 {
  const j = joints(s)
  const e = V(j.elbow).sub(V(j.shoulder)).applyQuaternion(Q(upper))
  const w = V(j.wrist).sub(V(j.elbow)).applyQuaternion(Q(upper).multiply(Q(fore)))
  return V(j.shoulder).add(e).add(w).toArray() as V3
}
const HANG_W = { R: fkWrist(1, HANG.R.upper, HANG.R.fore), L: fkWrist(-1, HANG.L.upper, HANG.L.fore) }
const HANG_Q = { R: Q(HANG.R.upper).multiply(Q(HANG.R.fore)), L: Q(HANG.L.upper).multiply(Q(HANG.L.fore)) }

// ── the mouth, as the head dips toward the bread ────────────────────────────────────────────────────────────────
const MOUTH: V3 = onMask([0.2, 1.404, 0])
/** the mouth in the chest's frame, for the neck's and head's rotations */
function mouthAt(neck: Euler3, head: Euler3): THREE.Vector3 {
  const np = V(PIV.get('neck')!)
  const hp = V(PIV.get('head')!)
  const inHead = V(MOUTH).sub(hp).applyQuaternion(Q(head))
  return inHead.add(hp).sub(np).applyQuaternion(Q(neck)).add(np)
}
const WRIST_R = V(joints(1).wrist)
/** the right wrist that puts the bread's bitten end at `at`, the hand turned by q */
const tipTo = (at: THREE.Vector3, q: THREE.Quaternion) => at.clone().sub(V(BREAD_TIP).sub(WRIST_R).applyQuaternion(q))

// ── the keys ─────────────────────────────────────────────────────────────────────────────────────────────────────
interface Arm {
  /** how much of the reach (0: hanging) */
  ik: number
  w: THREE.Vector3
  q: THREE.Quaternion
  pole: V3
}
interface Key {
  t: number
  R: Arm
  L: Arm
  spine: Euler3
  chest: Euler3
  neck: Euler3
  head: Euler3
  knee: number
  /** chewing (the head bobs, the tongue works), patting (the left hand), stretching (a tremble in the arms) */
  chew: number
  /** the bitten-off morsel in his mouth (0: out of sight inside the head) */
  eat: number
  pat: number
  stretch: number
}

const hangR = (): Arm => ({ ik: 0, w: V(HANG_W.R), q: HANG_Q.R.clone(), pole: [-0.2, -0.6, 1] })
const hangL = (): Arm => ({ ik: 0, w: V(HANG_W.L), q: HANG_Q.L.clone(), pole: [-0.2, -0.6, -1] })

// the bite: the fist below the right of the chin, the bolillo angled up across into the mouth
const BITE_Q = orient(1, [0.35, 0.85, -0.3], [-0.35, 0.25, -0.9])
function biteArm(neck: Euler3, head: Euler3, off: V3): Arm {
  const m = mouthAt(neck, head).add(V(off))
  return { ik: 1, w: tipTo(m, BITE_Q), q: BITE_Q, pole: [-0.3, -0.8, 0.6] }
}
// held up in front of the chest while he chews, the bread standing up
const HOLD_Q = orient(1, [0.75, 0.35, -0.2], [0.35, 0.9, -0.05])
const holdR = (): Arm => ({ ik: 1, w: V([0.24, 0.98, 0.25]), q: HOLD_Q, pole: [-0.3, -0.8, 0.6] })
// the left palm flat on the belly, fingers across it
const PAT_Q = orient(-1, [0.05, -0.45, 0.9], [0, 0.9, 0.45])
const PAT_PALM = new THREE.Vector3(0.252, 0.95, -0.075)
const PAT_E1 = V([0.05, -0.45, 0.9]).normalize()
const patL = (): Arm => ({ ik: 1, w: PAT_PALM.clone().addScaledVector(PAT_E1, -0.05), q: PAT_Q, pole: [-0.4, -0.5, -1] })
// the stretch: both fists up and out, palms in
const UP_Q = { R: orient(1, [0.05, 1, 0.35], [-1, 0, 0]), L: orient(-1, [0.05, 1, -0.35], [-1, 0, 0]) }
const upArm = (s: 1 | -1, y: number, out: number, x = 0.02): Arm => ({ ik: 1, w: V([x, y, s * out]), q: UP_Q[s > 0 ? 'R' : 'L'], pole: [-0.5, -0.2, s * 1] })

const still = { chew: 0, pat: 0, stretch: 0, eat: 0 }
const upright = { spine: [0, 0, 0] as Euler3, chest: [0, 0, 0] as Euler3, neck: [0, 0, 0] as Euler3 }
const BITE_NECK: Euler3 = [0, 0, -0.1]
const BITE_HEAD: Euler3 = [0, 0.04, -0.2]
const NEAR_HEAD: Euler3 = [0, 0, -0.08]

const KEYS: Key[] = [
  { t: 0, R: hangR(), L: hangL(), ...upright, head: [0, -0.12, -0.05], knee: 0.03, ...still },
  // eyeing the bread: head turned down to his right fist
  { t: 0.7, R: { ...hangR(), ik: 0.25, w: V(HANG_W.R).add(V([0.06, 0.06, -0.02])) }, L: hangL(), ...upright, head: [0.06, -0.38, -0.2], knee: 0.05, ...still },
  // up to the mouth
  { t: 1.35, R: biteArm([0, 0, -0.04], NEAR_HEAD, [0.05, -0.02, 0.02]), L: hangL(), spine: [0, 0, -0.03], chest: [0, 0, -0.02], neck: [0, 0, -0.04], head: NEAR_HEAD, knee: 0.06, ...still },
  // the bite: the head dips onto it
  { t: 1.62, R: biteArm(BITE_NECK, BITE_HEAD, [-0.012, 0, 0]), L: hangL(), spine: [0, 0, -0.05], chest: [0, 0, -0.05], neck: BITE_NECK, head: BITE_HEAD, knee: 0.1, ...still },
  // and tears it off: the head back up, the bread pulled away
  { t: 1.92, R: biteArm([0, 0, 0], [0.05, 0.1, 0.06], [0.08, -0.06, 0.04]), L: hangL(), spine: [0, 0, 0], chest: [0, 0, 0.02], neck: [0, 0, 0], head: [0.05, 0.1, 0.06], knee: 0.05, ...still, eat: 1 },
  // chewing, pleased with himself: the bread held up, the other hand patting the belly
  { t: 2.3, R: holdR(), L: patL(), ...upright, head: [0.04, 0.06, 0.02], knee: 0.06, chew: 1, pat: 1, stretch: 0, eat: 1 },
  { t: 3.9, R: holdR(), L: patL(), ...upright, head: [-0.05, 0.12, 0.04], knee: 0.06, chew: 1, pat: 1, stretch: 0, eat: 1 },
  // swallowed: a little gulp, the head tipping up
  { t: 4.2, R: holdR(), L: patL(), ...upright, neck: [0, 0, 0.04], head: [0, 0.04, 0.12], knee: 0.05, chew: 0, pat: 0.6, stretch: 0, eat: 0 },
  // the stretch: arms up and out, the chest arching, the head back in a big yawn
  { t: 4.55, R: upArm(1, 1.32, 0.34, 0.08), L: upArm(-1, 1.32, 0.34, 0.08), spine: [0, 0, 0.02], chest: [0, 0, 0.03], neck: [0, 0, 0.02], head: [0, 0, 0.08], knee: 0.02, ...still },
  { t: 5.15, R: upArm(1, 1.56, 0.5, 0.06), L: upArm(-1, 1.56, 0.5, 0.06), spine: [0, 0, 0.07], chest: [0, 0, 0.1], neck: [0, 0, 0.1], head: [0, 0, 0.36], knee: 0, ...still, stretch: 1 },
  { t: 5.85, R: upArm(1, 1.58, 0.53, 0.04), L: upArm(-1, 1.58, 0.53, 0.04), spine: [0, 0, 0.08], chest: [0, 0, 0.12], neck: [0, 0, 0.12], head: [0, 0, 0.4], knee: 0, ...still, stretch: 1 },
  // and down again, settling with a little bounce
  { t: 6.6, R: hangR(), L: hangL(), spine: [0, 0, -0.02], chest: [0, 0, -0.02], neck: [0, 0, 0], head: [0, 0.05, -0.1], knee: 0.12, ...still },
  { t: 7.1, R: hangR(), L: hangL(), ...upright, head: [0, -0.04, -0.03], knee: 0.02, ...still },
  { t: LOOP, R: hangR(), L: hangL(), ...upright, head: [0, -0.12, -0.05], knee: 0.03, ...still },
]

const ease = (x: number) => x * x * (3 - 2 * x)
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mixE = (a: Euler3, b: Euler3, k: number): Euler3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]
const mixArm = (a: Arm, b: Arm, k: number): Arm => ({
  ik: mixN(a.ik, b.ik, k),
  w: a.w.clone().lerp(b.w, k),
  q: a.q.clone().slerp(b.q, k),
  pole: mixE(a.pole, b.pole, k),
})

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
    knee: mixN(a.knee, b.knee, k),
    chew: mixN(a.chew, b.chew, k),
    pat: mixN(a.pat, b.pat, k),
    stretch: mixN(a.stretch, b.stretch, k),
    eat: mixN(a.eat, b.eat, k),
  }
}

/** an arm posed by the reach, blended with the hanging pose by `ik`, all scaled by the panel's amounts */
function arm(s: 1 | -1, A: Arm, arms: number, hands: number) {
  const n = s > 0 ? 'R' : 'L'
  const R = reach(s, A.w, V(A.pole).normalize(), A.q)
  const k = A.ik
  const up = Q(HANG[n].upper).slerp(R.q.upper, k)
  const fore = Q(HANG[n].fore).slerp(R.q.fore, k)
  const hand = new THREE.Quaternion().slerp(R.q.hand, k)
  const I = new THREE.Quaternion()
  return {
    upper: toE(I.clone().slerp(up, arms)),
    fore: toE(I.clone().slerp(fore, arms)),
    hand: toE(I.clone().slerp(hand, hands)),
  }
}

function snack(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(t)
  // chewing: a clear rhythm, the head nodding down on each bite of the jaw and rolling side to side (the food moves
  // from cheek to cheek), a slower happy sway over it
  const ph = t * TAU * 2.3
  const nod = Math.sin(ph) * k.chew
  const roll = Math.sin(ph * 0.5) * k.chew
  const sway = Math.sin(t * TAU * 0.9) * k.chew
  const bounce = Math.abs(Math.sin(t * TAU * 1.15)) * k.chew
  // patting: the palm lifts off the belly and comes back, twice a second or so
  const pat = Math.max(0, Math.sin(t * TAU * 2.6)) ** 2 * k.pat
  k.L.w.addScaledVector(V([-0.95, 0.1, 0.3]).normalize(), -0.035 * pat)
  // the stretch trembles at the top
  const tr = Math.sin(t * TAU * 6.5) * k.stretch * 0.008
  k.R.w.y += tr
  k.L.w.y -= tr
  const R = arm(1, k.R, a.arms, a.hands)
  const L = arm(-1, k.L, a.arms, a.hands)
  const knee = (k.knee + 0.04 * bounce) * a.legs
  const rot: Record<string, Euler3> = {
    thighR: [0, 0, knee],
    thighL: [0, 0, knee],
    shinR: [0, 0, -2 * knee],
    shinL: [0, 0, -2 * knee],
    footR: [0, 0, knee],
    footL: [0, 0, knee],
    pelvis: [0.03 * sway * a.body, 0, 0],
    spine: [k.spine[0] - 0.02 * sway * a.body, k.spine[1], k.spine[2] * a.body],
    chest: [k.chest[0] * a.body, k.chest[1] * a.body, k.chest[2] * a.body],
    neck: [k.neck[0] * a.head, k.neck[1] * a.head, k.neck[2] * a.head],
    head: [(k.head[0] + 0.07 * sway + 0.045 * roll) * a.head, (k.head[1] + 0.03 * roll) * a.head, (k.head[2] - 0.075 * nod) * a.head],
    // inside the still mouth: the tongue working with each chew (and lolling in the yawn), the morsel turned down into
    // the mouth and rolling about on it
    tongue: [0, 0.18 * roll, 0.3 * Math.max(0, nod) + 0.12 * k.stretch],
    morsel: [0.1 * roll * k.eat, 0.2 * roll * k.eat, (-MORSEL_HIDE + 0.12 * Math.max(0, Math.sin(ph + 0.6)) * k.chew) * k.eat],
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: R.hand,
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: L.hand,
  }
  // the pelvis sinks as the knees bend (thigh and shin ~0.33 each); the stretch lifts him a touch
  const drop = 0.66 * (1 - Math.cos(knee))
  return { rot, curl: { R: 0.85 * a.hands, L: (0.25 - 0.2 * k.pat + 0.5 * k.stretch) * a.hands }, lift: [0, -drop + 0.008 * k.stretch * a.body, 0] }
}

export const MOTION: Motion = { special: { label: 'Snack break', pose: snack }, stride: 0.8, grip: { R: 0.8 }, size: [1.14, 0.8, 1.18] }
