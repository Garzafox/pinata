// PROTOTYPE — throwaway look test (see ./guardia1.ts): Background medieval guard 1's own clip, "Merienda" (8 s a loop), and his size.
// He eyes the half loaf in his right fist, brings it up with his mouth already open, bites (the head dips onto it, the
// carved jaw shuts), tears it off with a tug, and chews with the jaw working hard and the head bobbing while his left
// hand pats his belly; he swallows, can't resist a second bite, chews that one swaying contentedly, and settles. The
// jaw is Quijote's kind (a carved chin and beard on the 'jaw' bone, dropped by turning it about −z); the kettle hat
// rattles a little on its own bone as he chews. Both arms reach through the two-bone IK in ../../../mariachi/pose.ts
// (`reach`): a wrist target and the hand's wanted rotation in the chest's frame, blended with a relaxed hanging pose.
import * as THREE from 'three'
import { BONES, joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { V3 } from '../../paper/sdf'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { BREAD_AXIS, BREAD_C, BREAD_HALF, BREAD_UP, LIPS, SIZE, toKit } from './guardia1'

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

/** the rotation taking the frame (x0, y0) onto (x1, y1), each orthonormalised (y against x) */
function frameTo(x0: THREE.Vector3, y0: THREE.Vector3, x1: THREE.Vector3, y1: THREE.Vector3) {
  const basis = (x: THREE.Vector3, y: THREE.Vector3) => {
    const X = x.clone().normalize()
    const Y = y.clone().sub(X.clone().multiplyScalar(y.dot(X))).normalize()
    return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))
  }
  return new THREE.Quaternion().setFromRotationMatrix(basis(x1, y1).multiply(basis(x0, y0).transpose()))
}

// ── the arms at rest, and the hand's rotations he uses ───────────────────────────────────────────────────────────
const HANG: Record<'R' | 'L', { upper: Euler3; fore: Euler3 }> = {
  R: { upper: [0.12, 0, 0.06], fore: [0, 0, 0.22] },
  L: { upper: [-0.12, 0, 0.05], fore: [0, 0, 0.18] },
}
function fkWrist(s: 1 | -1, upper: Euler3, fore: Euler3): V3 {
  const j = joints(s)
  const e = V(j.elbow).sub(V(j.shoulder)).applyQuaternion(Q(upper))
  const w = V(j.wrist).sub(V(j.elbow)).applyQuaternion(Q(upper).multiply(Q(fore)))
  return V(j.shoulder).add(e).add(w).toArray() as V3
}
const HANG_W = { R: fkWrist(1, HANG.R.upper, HANG.R.fore), L: fkWrist(-1, HANG.L.upper, HANG.L.fore) }
const HANG_Q = { R: Q(HANG.R.upper).multiply(Q(HANG.R.fore)), L: Q(HANG.L.upper).multiply(Q(HANG.L.fore)) }

/** the hand turned so the loaf runs along `dir`, its crust toward `up` */
const breadTo = (dir: V3, up: V3) => frameTo(V(BREAD_AXIS), V(BREAD_UP), V(dir), V(up))
const WRIST_R = V(joints(1).wrist)
/** the bitten end of the loaf (rest) */
const BITE_END = V(BREAD_C).addScaledVector(V(BREAD_AXIS), BREAD_HALF - 0.004)
/** the right wrist that puts the loaf's bitten end at `at`, the hand turned by q */
const endTo = (at: THREE.Vector3, q: THREE.Quaternion) => at.clone().sub(BITE_END.clone().sub(WRIST_R).applyQuaternion(q))

// the mouth, in the chest's frame, as the neck and head turn
const MOUTH = V(toKit(LIPS))
function mouthAt(neck: Euler3, head: Euler3): THREE.Vector3 {
  const np = V(PIV.get('neck')!)
  const hp = V(PIV.get('head')!)
  const inHead = MOUTH.clone().sub(hp).applyQuaternion(Q(head))
  return inHead.add(hp).sub(np).applyQuaternion(Q(neck)).add(np)
}

// ── the keys ─────────────────────────────────────────────────────────────────────────────────────────────────────
interface Arm {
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
  /** the jaw held open (rad), and how hard he chews over it (0…1) */
  jaw: number
  chew: number
  /** the left hand patting the belly */
  pat: number
}

const hangR = (): Arm => ({ ik: 0, w: V(HANG_W.R), q: HANG_Q.R.clone(), pole: [-0.2, -0.6, 1] })
const hangL = (): Arm => ({ ik: 0, w: V(HANG_W.L), q: HANG_Q.L.clone(), pole: [-0.2, -0.6, -1] })

// the bite: the fist at the right of the face, the loaf held across into the mouth from the side, crust up
const BITE_Q = breadTo([-0.3, 0.3, -0.9], [0.25, 0.95, 0.2])
function biteArm(neck: Euler3, head: Euler3, off: V3): Arm {
  return { ik: 1, w: endTo(mouthAt(neck, head).add(V([-0.014, 0.004, 0])).add(V(off)), BITE_Q), q: BITE_Q, pole: [-0.2, -0.9, 0.5] }
}
// held up before his chest while he chews, the bitten end up
const HOLD_Q = breadTo([0.35, 0.8, -0.35], [0.7, -0.2, 0.6])
const holdR = (): Arm => ({ ik: 1, w: V([0.25, 0.94, 0.24]), q: HOLD_Q, pole: [-0.3, -0.8, 0.6] })
// eyeing it: the fist up a little in front, the loaf turned toward him
const LOOK_Q = breadTo([0.6, 0.45, -0.55], [0.55, -0.1, 0.8])
const lookR = (): Arm => ({ ik: 0.85, w: V([0.2, 0.84, 0.3]), q: LOOK_Q, pole: [-0.3, -0.8, 0.6] })
// the left palm flat on the belly's front, fingers across it, thumb up
const PAT_Q = (() => {
  // the rest hand's frame (fingers e1 down, thumb e2 forward) onto (fingers across the belly, thumb up)
  const j = joints(-1)
  const e1 = V(j.wrist).sub(V(j.elbow)).normalize()
  return frameTo(e1, V([1, 0, 0]), V([0.12, -0.3, 0.95]), V([0.15, 0.95, 0.3]))
})()
const PAT_PALM = V([0.24, 0.9, -0.085])
const patL = (): Arm => ({ ik: 1, w: PAT_PALM.clone().addScaledVector(V([0.12, -0.3, 0.95]).normalize(), -0.06).add(V([0.02, 0, 0])), q: PAT_Q, pole: [-0.4, -0.6, -1] })

const upright = { spine: [0, 0, 0] as Euler3, chest: [0, 0, 0] as Euler3, neck: [0, 0, 0] as Euler3 }
const quiet = { jaw: 0, chew: 0, pat: 0 }
const NEAR_NECK: Euler3 = [0, 0, -0.03]
const NEAR_HEAD: Euler3 = [0, 0.03, -0.06]
const BITE_NECK: Euler3 = [0, 0, -0.08]
const BITE_HEAD: Euler3 = [0, 0.05, -0.16]

const KEYS: Key[] = [
  { t: 0, R: hangR(), L: hangL(), ...upright, head: [0, -0.06, -0.04], knee: 0.03, ...quiet },
  // eyeing the loaf: the fist up in front, the head turned down to it
  { t: 0.6, R: lookR(), L: hangL(), ...upright, head: [0.06, -0.32, -0.2], knee: 0.04, ...quiet },
  // up to the mouth, the mouth opening wide
  { t: 1.2, R: biteArm(NEAR_NECK, NEAR_HEAD, [0.05, -0.03, 0.02]), L: hangL(), spine: [0, 0, -0.03], chest: [0, 0, -0.02], neck: NEAR_NECK, head: NEAR_HEAD, knee: 0.06, jaw: 0.3, chew: 0, pat: 0 },
  // the bite: the head dips onto it
  { t: 1.5, R: biteArm(BITE_NECK, BITE_HEAD, [0, 0, 0]), L: hangL(), spine: [0, 0, -0.05], chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.1, jaw: 0.32, chew: 0, pat: 0 },
  // and the jaw shuts on it
  { t: 1.72, R: biteArm(BITE_NECK, BITE_HEAD, [0, 0, 0]), L: hangL(), spine: [0, 0, -0.05], chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.1, jaw: 0.0, chew: 0, pat: 0 },
  // tears it off: the head back up, the loaf pulled away and down
  { t: 2.0, R: biteArm([0, 0, 0], [0.04, 0.08, 0.06], [0.1, -0.1, 0.05]), L: hangL(), ...upright, head: [0.04, 0.08, 0.06], knee: 0.05, jaw: 0.02, chew: 0, pat: 0 },
  // chewing, pleased with himself: the loaf held up, the other hand patting the belly
  { t: 2.35, R: holdR(), L: patL(), ...upright, head: [0.03, 0.05, 0.02], knee: 0.06, jaw: 0, chew: 1, pat: 1 },
  { t: 3.9, R: holdR(), L: patL(), ...upright, head: [-0.05, 0.1, 0.03], knee: 0.06, jaw: 0, chew: 1, pat: 1 },
  // a gulp, the head tipping up
  { t: 4.2, R: holdR(), L: patL(), ...upright, neck: [0, 0, 0.04], head: [0, 0.03, 0.12], knee: 0.05, jaw: 0, chew: 0, pat: 0.4 },
  // and a second bite, quicker
  { t: 4.65, R: biteArm(NEAR_NECK, NEAR_HEAD, [0.05, -0.03, 0.02]), L: hangL(), spine: [0, 0, -0.03], chest: [0, 0, -0.02], neck: NEAR_NECK, head: NEAR_HEAD, knee: 0.06, jaw: 0.3, chew: 0, pat: 0 },
  { t: 4.9, R: biteArm(BITE_NECK, BITE_HEAD, [0, 0, 0]), L: hangL(), spine: [0, 0, -0.05], chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.1, jaw: 0.32, chew: 0, pat: 0 },
  { t: 5.08, R: biteArm(BITE_NECK, BITE_HEAD, [0, 0, 0]), L: hangL(), spine: [0, 0, -0.05], chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.1, jaw: 0, chew: 0, pat: 0 },
  { t: 5.35, R: biteArm([0, 0, 0], [0.04, 0.08, 0.06], [0.1, -0.1, 0.05]), L: hangL(), ...upright, head: [0.04, 0.08, 0.06], knee: 0.05, jaw: 0.02, chew: 0, pat: 0 },
  // chewing that one, swaying, the loaf lowered
  { t: 5.7, R: lookR(), L: hangL(), ...upright, head: [-0.06, 0.04, 0.04], knee: 0.05, jaw: 0, chew: 1, pat: 0 },
  { t: 7.0, R: lookR(), L: hangL(), ...upright, head: [0.06, -0.04, 0.02], knee: 0.05, jaw: 0, chew: 1, pat: 0 },
  // settled again
  { t: 7.5, R: hangR(), L: hangL(), ...upright, head: [0, -0.04, -0.03], knee: 0.03, ...quiet },
  { t: LOOP, R: hangR(), L: hangL(), ...upright, head: [0, -0.06, -0.04], knee: 0.03, ...quiet },
]

const ease = (x: number) => x * x * (3 - 2 * x)
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mixE = (a: Euler3, b: Euler3, k: number): Euler3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]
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
    knee: mixN(a.knee, b.knee, k),
    jaw: mixN(a.jaw, b.jaw, k),
    chew: mixN(a.chew, b.chew, k),
    pat: mixN(a.pat, b.pat, k),
  }
}

/** an arm posed by the reach, blended with the hanging pose by `ik`, all scaled by the panel's amounts */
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
  // chewing: the jaw working in a clear rhythm, the head nodding down with each bite and rolling (the food moves from
  // cheek to cheek), a slower happy sway over it
  const ph = t * TAU * 2.4
  const chomp = 0.5 - 0.5 * Math.cos(ph)
  const roll = Math.sin(ph * 0.5) * k.chew
  const sway = Math.sin(t * TAU * 0.8) * k.chew
  const bounce = Math.abs(Math.sin(t * TAU * 1.2)) * k.chew
  const jaw = k.jaw + 0.2 * chomp * k.chew
  // patting: the palm lifts off the belly and comes back
  const pat = Math.max(0, Math.sin(t * TAU * 2.6)) ** 2 * k.pat
  k.L.w.addScaledVector(V([-0.95, 0.1, 0.3]).normalize(), -0.035 * pat)
  const R = arm(1, k.R, a.arms, a.hands)
  const L = arm(-1, k.L, a.arms, a.hands)
  const knee = (k.knee + 0.035 * bounce) * a.legs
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
    head: [(k.head[0] + 0.06 * sway + 0.04 * roll) * a.head, (k.head[1] + 0.03 * roll) * a.head, (k.head[2] - 0.05 * chomp * k.chew) * a.head],
    jaw: [0, 0, -jaw * a.head],
    // the tin hat rattles a touch on his head as he chews
    cap: [0.02 * roll * a.head, 0, 0.025 * chomp * k.chew * a.head],
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: R.hand,
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: L.hand,
  }
  const drop = 0.66 * (1 - Math.cos(knee))
  return { rot, curl: { R: 0.85 * a.hands, L: (0.25 - 0.2 * k.pat) * a.hands }, lift: [0, -drop, 0] }
}

export const MOTION: Motion = { special: { label: 'Merienda', pose: merienda }, stride: 0.78, grip: { R: 0.85 }, size: SIZE }
