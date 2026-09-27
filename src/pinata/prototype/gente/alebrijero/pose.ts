// PROTOTYPE — throwaway look test (see ./alebrijero.ts): the Alebrijero's own clip, "Carving". He holds the
// half-carved alebrije at chest height in his left hand and cuts into it with quick strokes of the gouge in his right;
// then lifts it to blow the shavings off, turns it to look at it, and goes back to carving (an 8 s loop). Both arms
// reach their tools with the two-bone IK from ../../mariachi/pose.ts, solved for the tool's wanted place and rotation
// (the tools ride the hand bones, see gougeRest / blockRest).
import * as THREE from 'three'
import { joints } from '../../humano/body'
import { type Amounts, type Euler3, type Pose, idlePose } from '../../humano/pose'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { blockRest, gougeRest } from './alebrijero'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const A = (p: readonly number[]) => V(p[0]!, p[1]!, p[2]!)
const sm = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

/** the rotation taking the frame (x0, y0) to (x1, y1) (each orthonormalised, y against x) */
function frameTo(x0: THREE.Vector3, y0: THREE.Vector3, x1: THREE.Vector3, y1: THREE.Vector3) {
  const basis = (x: THREE.Vector3, y: THREE.Vector3) => {
    const X = x.clone().normalize()
    const Y = y.clone().sub(X.clone().multiplyScalar(y.dot(X))).normalize()
    return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))
  }
  const m = basis(x1, y1).multiply(basis(x0, y0).transpose())
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

// the tools at rest (they ride the hands) and the wrists they hang from
const G = gougeRest()
const B = blockRest()
const WR = A(joints(1).wrist)
const WL = A(joints(-1).wrist)
const G_AT = A(G.at)
const G_AXIS = A(G.axis)
const G_UP = A(G.up)
const TIP_LEN = 0.128
const B_C = A(B.c)
const B_X = A(B.x)
const B_Z = A(B.z)

/** the wrist target (and the hand's rotation) that put a held point `at` (rest) at `to` with the tool turned by q */
function wristFor(rest: THREE.Vector3, wristRest: THREE.Vector3, to: THREE.Vector3, q: THREE.Quaternion) {
  return to.clone().sub(rest.clone().sub(wristRest).applyQuaternion(q))
}

interface Held {
  /** the gouge's tip, its axis (grip → tip) and the way back up the arm */
  tip: THREE.Vector3
  axis: THREE.Vector3
  up: THREE.Vector3
  /** the carving's centre, its length axis (toward its carved head) and the way out of the palm */
  c: THREE.Vector3
  x: THREE.Vector3
  z: THREE.Vector3
}

const mixV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t)
function mixHeld(a: Held, b: Held, t: number): Held {
  return { tip: mixV(a.tip, b.tip, t), axis: mixV(a.axis, b.axis, t).normalize(), up: mixV(a.up, b.up, t).normalize(), c: mixV(a.c, b.c, t), x: mixV(a.x, b.x, t).normalize(), z: mixV(a.z, b.z, t).normalize() }
}

const LOOP = 8

/** Carving: strokes, a blow, a turn and a look. */
function carving(t0: number, a: Amounts): Pose {
  const t = (((t0 * a.rate) % LOOP) + LOOP) % LOOP
  const idle = idlePose(t0, { ...a, arms: 0, hands: 0, head: 0 })

  // ── the carving at chest height, the gouge cutting across its top from the right, one quick stroke at a time
  const bc = V(0.3, 1.035, -0.035)
  const stroke = (t % 0.55) / 0.55
  const push = sm(0.0, 0.32, stroke) * (1 - sm(0.45, 1.0, stroke))
  const lift = sm(0.3, 0.5, stroke) * (1 - sm(0.8, 1.0, stroke))
  const row = Math.floor(t / 0.55) % 3
  const carve: Held = {
    tip: bc.clone().add(V(0.012 - 0.008 * row, 0.042 + 0.018 * lift, 0.052 - 0.05 * push)),
    axis: V(-0.12, -0.5, -1).normalize(),
    up: V(-0.6, -0.4, 0.75).normalize(),
    c: bc,
    x: V(1, 0, 0.25).normalize(),
    z: V(0.12, 1, 0.22).normalize(),
  }
  // ── the gouge lowered at the belly, the carving lifted to the snout to blow the shavings off
  const rest = { tip: V(0.33, 0.9, 0.16), axis: V(0.8, -0.5, -0.25).normalize(), up: V(-0.4, 0.3, 0.8).normalize() }
  const blow: Held = { ...rest, c: V(0.43, 1.24, -0.075), x: V(1, 0.1, 0.35).normalize(), z: V(-0.35, 1, 0.12).normalize() }
  // ── then turned in the hand and looked at
  const yaw = 1.25 * Math.sin(Math.PI * sm(5.9, 7.2, t)) - 0.5 * sm(6.6, 7.2, t) * (1 - sm(7.2, 7.6, t))
  const lookX = V(1, 0.15, 0.1).normalize().applyAxisAngle(V(0, 1, 0), yaw)
  const look: Held = { ...rest, c: V(0.33, 1.36, -0.3), x: lookX, z: V(-0.5, 0.8, 0.45).normalize() }

  const toBlow = sm(4.4, 5.0, t)
  const toLook = sm(5.85, 6.2, t)
  const back = sm(7.3, 7.95, t)
  let h = mixHeld(carve, blow, toBlow)
  h = mixHeld(h, look, toLook)
  h = mixHeld(h, carve, back)

  // the right hand: the gouge's grip where its tip wants it, turned to its axis
  const qR = frameTo(G_AXIS, G_UP, h.axis, h.up)
  const grip = h.tip.clone().addScaledVector(h.axis, -TIP_LEN)
  const R = reach(1, wristFor(G_AT, WR, grip, qR), V(-0.3, -1, 0.7), qR)
  // the left: the carving where it's wanted, lying in the palm
  const qL = frameTo(B_X, B_Z, h.x, h.z)
  const L = reach(-1, wristFor(B_C, WL, h.c, qL), V(-0.3, -1, -0.8), qL)

  // the head follows the work: down at the block, a quick puff (twice) at the snout, a cock of the head to look
  const carvingW = 1 - Math.max(toBlow * (1 - back), 0)
  const puff = Math.exp(-(((t - 5.2) / 0.07) ** 2)) + Math.exp(-(((t - 5.55) / 0.07) ** 2))
  const nod = carvingW * 0.03 * Math.sin((t / 0.55) * Math.PI * 2)
  const headDown = -0.36 * carvingW - 0.1 * toBlow * (1 - toLook) * (1 - back) - 0.02 * toLook * (1 - back)
  const tilt = 0.22 * Math.sin(Math.PI * sm(5.9, 7.3, t)) * (1 - back)
  const rot: Record<string, Euler3> = {
    ...idle.rot,
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: R.hand,
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: L.hand,
    neck: [0, 0.14 * toLook * (1 - back) * a.head, (-0.12 * carvingW - 0.06 * puff) * a.head],
    head: [tilt * a.head, (-0.1 * carvingW + 0.1 * toLook * (1 - back)) * a.head, (headDown - 0.12 * puff + nod) * a.head],
    chest: [0, 0.04 * carvingW * a.body, (-0.06 - 0.03 * puff) * a.body],
  }
  return { rot, curl: { R: 0.82, L: 0.5 }, lift: idle.lift }
}

export const MOTION: Motion = { special: { label: 'Carving', pose: carving }, stride: 1, grip: { R: 0.82, L: 0.5 } }
