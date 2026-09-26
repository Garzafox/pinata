// PROTOTYPE — throwaway look test (see ./b.ts): Sancho option B's motion. His own clip, "Merienda": he looks at the
// wedge of Manchego in his fist, brings it up, opens wide and bites the point off (the carved jaw drops on its hinge
// and snaps shut, as Quijote's does when he recites), then chews with his jaw working and his head bobbing, patting his
// belly with the other hand, swallows with a little lift of the chin, and lowers the cheese. 7 s a loop. The arms reach
// through the two-bone IK in ../../../mariachi/pose.ts (a wrist target and the hand's wanted rotation, in the chest's
// frame), blended with a relaxed hanging pose. Short and round on the stage (SIZE in ./b.ts).
import * as THREE from 'three'
import { BONES, handFrame, joints } from '../../../humano/body'
import type { Amounts, Euler3, Pose } from '../../../humano/pose'
import type { V3 } from '../../../paper/sdf'
import { reach } from '../../../mariachi/pose'
import type { Motion } from '../../special'
import { CHEESE, MOUTH_AT, SIZE, toKit } from './b'

const LOOP = 7
const TAU = Math.PI * 2
const PIV = new Map(BONES.map((b) => [b.name, b.pivot]))
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const eul = new THREE.Euler()
const Q = (e: Euler3) => new THREE.Quaternion().setFromEuler(eul.set(e[0], e[1], e[2]))
const toE = (q: THREE.Quaternion): Euler3 => {
  eul.setFromQuaternion(q, 'XYZ')
  return [eul.x, eul.y, eul.z]
}

/** the rotation taking the rest directions (a, u) onto the wanted ones (A, U): for a hand, in the chest's frame */
function turn(a: V3, u: V3, A: V3, U: V3): THREE.Quaternion {
  const basis = (x: V3, y: V3) => {
    const e1 = V(x).normalize()
    const e2 = V(y).addScaledVector(e1, -V(y).dot(e1)).normalize()
    return new THREE.Matrix4().makeBasis(e1, e2, e1.clone().cross(e2))
  }
  const from = basis(a, u)
  return new THREE.Quaternion().setFromRotationMatrix(basis(A, U).multiply(from.transpose()))
}

// ── the relaxed arms, and where the mouth is ─────────────────────────────────────────────────────────────────────
const HANG = { R: { upper: [0.13, 0, 0.05] as Euler3, fore: [0, 0, 0.22] as Euler3 }, L: { upper: [-0.13, 0, 0.05] as Euler3, fore: [0, 0, 0.2] as Euler3 } }
const MOUTH = toKit(MOUTH_AT)
/** the mouth in the chest's frame, for the neck's and head's rotations */
function mouthAt(neck: Euler3, head: Euler3): THREE.Vector3 {
  const np = V(PIV.get('neck')!)
  const hp = V(PIV.get('head')!)
  return V(MOUTH).sub(hp).applyQuaternion(Q(head)).add(hp).sub(np).applyQuaternion(Q(neck)).add(np)
}
const WRIST_R = V(joints(1).wrist)
/** the right wrist that puts the cheese's point at `at`, the hand turned by q */
const pointTo = (at: THREE.Vector3, q: THREE.Quaternion) => at.clone().sub(V(CHEESE.apex).sub(WRIST_R).applyQuaternion(q))

interface Arm {
  /** how far into the reach (0: hanging) */
  ik: number
  w: THREE.Vector3
  q: THREE.Quaternion
  pole: V3
}
const HL = handFrame(-1)
const hangArm = (s: 1 | -1): Arm => ({ ik: 0, w: V(s > 0 ? joints(1).wrist : joints(-1).wrist), q: new THREE.Quaternion(), pole: [-0.2, -0.6, s] })

// the cheese: looked at (up in front of the chest, point forward), at the mouth, and held while he chews
const LOOK_Q = turn(CHEESE.a, CHEESE.u, [0.75, 0.55, -0.3], [0, 0.3, -1])
const lookR = (): Arm => ({ ik: 1, w: V([0.2, 0.9, 0.24]), q: LOOK_Q, pole: [-0.3, -0.8, 0.6] })
const BITE_Q = turn(CHEESE.a, CHEESE.u, [-0.62, 0.3, -0.72], [0, 1, 0.1])
const biteR = (neck: Euler3, head: Euler3, off: V3 = [0, 0, 0]): Arm => ({ ik: 1, w: pointTo(mouthAt(neck, head).add(V(off)), BITE_Q), q: BITE_Q, pole: [-0.3, -0.9, 0.5] })
const HOLD_Q = turn(CHEESE.a, CHEESE.u, [0.55, 0.75, -0.35], [0, 0.2, -1])
const holdR = (): Arm => ({ ik: 1, w: V([0.2, 0.98, 0.25]), q: HOLD_Q, pole: [-0.3, -0.8, 0.6] })
// the left palm flat on the belly, the fingers across it
const PAT_A: V3 = [0.12, -0.45, 0.88]
const PAT_U: V3 = [-1, 0, 0.15]
const PAT_Q = turn(HL.e1, HL.e3, PAT_A, PAT_U)
const PAT_AT = V([0.235, 0.93, -0.07])
const patL = (): Arm => ({ ik: 1, w: PAT_AT.clone().addScaledVector(V(PAT_U).normalize(), -0.024).addScaledVector(V(PAT_A).normalize(), -0.052), q: PAT_Q, pole: [-0.4, -0.5, -1] })

interface Key {
  t: number
  R: Arm
  L: Arm
  chest: Euler3
  neck: Euler3
  head: Euler3
  knee: number
  /** the jaw held open (0 … 1 wide), chewing (the jaw working), patting (the left hand) */
  open: number
  chew: number
  pat: number
}
const up0: Euler3 = [0, 0, 0]
const BITE_NECK: Euler3 = [0, 0, -0.06]
const BITE_HEAD: Euler3 = [0, 0.05, -0.12]
const KEYS: Key[] = [
  { t: 0, R: hangArm(1), L: hangArm(-1), chest: up0, neck: up0, head: [0, -0.1, -0.06], knee: 0.03, open: 0, chew: 0, pat: 0 },
  // up to look at it: the head turned down to it, a little smile of anticipation
  { t: 0.8, R: lookR(), L: hangArm(-1), chest: [0, -0.04, 0], neck: [0, -0.04, -0.05], head: [0.05, -0.2, -0.16], knee: 0.05, open: 0, chew: 0, pat: 0 },
  { t: 1.2, R: lookR(), L: hangArm(-1), chest: [0, -0.03, 0], neck: [0, -0.02, -0.03], head: [0.03, -0.12, -0.1], knee: 0.05, open: 0.15, chew: 0, pat: 0 },
  // to the mouth, opening wide
  { t: 1.6, R: biteR([0, 0, -0.03], [0, 0.02, -0.05], [0.04, -0.01, 0.01]), L: hangArm(-1), chest: [0, 0, -0.02], neck: [0, 0, -0.03], head: [0, 0.02, -0.05], knee: 0.06, open: 1, chew: 0, pat: 0 },
  // the bite: the head dips onto the point, the jaw snaps shut
  { t: 1.85, R: biteR(BITE_NECK, BITE_HEAD, [-0.03, 0.004, 0]), L: hangArm(-1), chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.09, open: 0.9, chew: 0, pat: 0 },
  { t: 2.0, R: biteR(BITE_NECK, BITE_HEAD, [-0.03, 0.004, 0]), L: hangArm(-1), chest: [0, 0, -0.04], neck: BITE_NECK, head: BITE_HEAD, knee: 0.09, open: 0, chew: 0, pat: 0 },
  // and tears it off: the head back, the cheese pulled away
  { t: 2.35, R: holdR(), L: hangArm(-1), chest: [0, 0, 0.02], neck: up0, head: [0.04, 0.1, 0.06], knee: 0.05, open: 0, chew: 0.6, pat: 0 },
  // chewing, pleased with himself: the jaw working, the head bobbing, the other hand patting the belly
  { t: 2.7, R: holdR(), L: patL(), chest: up0, neck: up0, head: [0.04, 0.06, 0.02], knee: 0.06, open: 0, chew: 1, pat: 1 },
  { t: 4.6, R: holdR(), L: patL(), chest: up0, neck: up0, head: [-0.05, 0.1, 0.04], knee: 0.06, open: 0, chew: 1, pat: 1 },
  // swallowed: a gulp, the chin lifting
  { t: 4.95, R: holdR(), L: patL(), chest: [0, 0, 0.02], neck: [0, 0, 0.05], head: [0, 0.04, 0.14], knee: 0.04, open: 0, chew: 0, pat: 0.4 },
  { t: 5.5, R: lookR(), L: hangArm(-1), chest: up0, neck: [0, 0, 0.02], head: [0.06, -0.08, 0.02], knee: 0.05, open: 0.1, chew: 0, pat: 0 },
  // and down again with a little bounce
  { t: 6.3, R: hangArm(1), L: hangArm(-1), chest: up0, neck: up0, head: [0, -0.06, -0.06], knee: 0.1, open: 0, chew: 0, pat: 0 },
  { t: LOOP, R: hangArm(1), L: hangArm(-1), chest: up0, neck: up0, head: [0, -0.1, -0.06], knee: 0.03, open: 0, chew: 0, pat: 0 },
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
    chest: mixE(a.chest, b.chest, k),
    neck: mixE(a.neck, b.neck, k),
    head: mixE(a.head, b.head, k),
    knee: mixN(a.knee, b.knee, k),
    open: mixN(a.open, b.open, k),
    chew: mixN(a.chew, b.chew, k),
    pat: mixN(a.pat, b.pat, k),
  }
}

/** an arm posed by the reach, blended from the hanging pose by `ik`, scaled by the panel's amounts */
function arm(s: 1 | -1, A: Arm, arms: number, hands: number) {
  const h = HANG[s > 0 ? 'R' : 'L']
  const I = new THREE.Quaternion()
  if (A.ik < 1e-3) return { upper: toE(I.clone().slerp(Q(h.upper), arms)), fore: toE(I.clone().slerp(Q(h.fore), arms)), hand: [0, 0, 0] as Euler3 }
  const R = reach(s, A.w, V(A.pole).normalize(), A.q)
  const up = Q(h.upper).slerp(R.q.upper, A.ik)
  const fore = Q(h.fore).slerp(R.q.fore, A.ik)
  const hand = new THREE.Quaternion().slerp(R.q.hand, A.ik)
  return { upper: toE(I.clone().slerp(up, arms)), fore: toE(I.clone().slerp(fore, arms)), hand: toE(I.clone().slerp(hand, hands)) }
}

/** how far the jaw drops at its widest (rad about −z) */
const JAW_MAX = 0.34

function merienda(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(t)
  // chewing: the jaw working twice a second or so, the head nodding with each chomp and rolling a little side to side
  const ph = t * TAU * 2.1
  const chomp = (0.5 - 0.5 * Math.cos(ph)) * k.chew
  const roll = Math.sin(ph * 0.5) * k.chew
  const sway = Math.sin(t * TAU * 0.8) * k.chew
  // patting: the palm lifting off the belly and coming back
  const pat = Math.max(0, Math.sin(t * TAU * 2.4)) ** 2 * k.pat
  k.L.w.addScaledVector(V([1, 0.1, -0.2]).normalize(), 0.035 * pat)
  const R = arm(1, k.R, a.arms, a.hands)
  const L = arm(-1, k.L, a.arms, a.hands)
  const knee = (k.knee + 0.025 * Math.abs(sway)) * a.legs
  const jaw = Math.min(1, k.open + 0.72 * chomp)
  const rot: Record<string, Euler3> = {
    thighR: [0, 0, knee],
    thighL: [0, 0, knee],
    shinR: [0, 0, -2 * knee],
    shinL: [0, 0, -2 * knee],
    footR: [0, 0, knee],
    footL: [0, 0, knee],
    pelvis: [0.03 * sway * a.body, 0, 0],
    spine: [-0.02 * sway * a.body, 0, 0],
    chest: [k.chest[0] * a.body, k.chest[1] * a.body, k.chest[2] * a.body],
    neck: [k.neck[0] * a.head, k.neck[1] * a.head, k.neck[2] * a.head],
    head: [(k.head[0] + 0.05 * sway + 0.04 * roll) * a.head, (k.head[1] + 0.03 * roll) * a.head, (k.head[2] - 0.05 * chomp) * a.head],
    jaw: [0, 0, -JAW_MAX * jaw * a.head],
    // the hat rocks a touch with the chomps
    hat: [0.015 * roll * a.head, 0, 0.012 * chomp * a.head],
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: R.hand,
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: L.hand,
  }
  const drop = 0.66 * (1 - Math.cos(knee))
  return { rot, curl: { R: 0.85 * a.hands, L: (0.2 - 0.12 * k.pat) * a.hands }, lift: [0, -drop, 0] }
}

export const MOTION: Motion = { special: { label: 'Merienda (a wedge of Manchego)', pose: merienda }, stride: 0.82, grip: { R: 0.82 }, size: SIZE }
