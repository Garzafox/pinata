// PROTOTYPE — throwaway look test (see ./mariposa.ts): Mariposa's own clip, "Flutter", and her size. A 7 s loop: she
// runs a little circle on tiptoe flapping her arms like wings (the costume wings flapping with them on their bones), slows
// to sniff a flower (bending forward, hands clasped in front, head tilted, three quick sniffs), then does a happy
// spin on her toes with her arms out and the wings open, and lands with a little bounce before running off again. The
// antennae bob a beat behind everything. Poses blend by smooth windows round the loop; the two turns (the circle and
// the spin) are each one whole turn, so the yaw is back to zero wherever two poses meet.
import * as THREE from 'three'
import { joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { Motion } from '../special'

const TAU = Math.PI * 2
const LOOP = 7
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** 1 inside [a, b] (seconds round the loop), easing over ±e at each end */
function win(t: number, a: number, b: number, e: number) {
  let w = 0
  for (const k of [-LOOP, 0, LOOP]) w = Math.max(w, sstep(a - e, a + e, t + k) * (1 - sstep(b - e, b + e, t + k)))
  return w
}
/** an angle brought into (−π, π] */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const toEuler = (q: THREE.Quaternion): Euler3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}

/** two-bone IK for arm s: the upper arm and forearm rotations that put the wrist at `target` (chest frame) */
function reach(s: number, target: THREE.Vector3, pole: THREE.Vector3): [Euler3, Euler3] {
  const j = joints(s)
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
  return [toEuler(q1), toEuler(q1.clone().invert().multiply(q12))]
}

type Rot = Record<string, Euler3>
interface Part {
  rot: Rot
  curl: number
  lift: [number, number, number]
}

/** tiptoe legs: feet pointed, toes bent up, knees soft; `step` the stepping phase, `amt` how big the steps are */
function tiptoe(rot: Rot, ph: number, amt: number, L: number) {
  for (const [n, off] of [['R', 0], ['L', Math.PI]] as const) {
    const p = ph + off
    const swing = Math.sin(p)
    const flex = Math.max(0, Math.cos(p))
    rot[`thigh${n}`] = [0, 0, (0.08 + (0.3 * swing + 0.22 * flex) * amt) * L]
    rot[`shin${n}`] = [0, 0, -(0.2 + 0.85 * flex * flex * amt) * L]
    rot[`foot${n}`] = [0, 0, (-0.5 + 0.12 * flex * amt) * L]
    rot[`toes${n}`] = [0, 0, 0.55 * L]
  }
}

/** the flapping arms: out to the sides, rising and falling from the shoulder, the wrists trailing; the wings with them */
function flapArms(rot: Rot, fph: number, a: Amounts, hi: number, depth: number) {
  const f = Math.sin(fph)
  const lag = Math.sin(fph - 0.9)
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    rot[`upperarm${n}`] = [-s * (hi + depth * f) * a.arms, 0, 0.12 * a.arms]
    rot[`forearm${n}`] = [-s * 0.12 * lag * a.arms, 0, (0.25 - 0.1 * f) * a.arms]
    rot[`hand${n}`] = [s * 0.45 * lag * a.hands, 0, 0]
  }
  // the wings close back as the arms come down, open as they rise (R turns back with a negative angle)
  const open = 0.5 + 0.5 * Math.sin(fph - 0.35)
  rot.wingR = [0, (-0.62 + 0.62 * open) * a.body, 0]
  rot.wingL = [0, (0.62 - 0.62 * open) * a.body, 0]
}

/** running a little circle on tiptoe, flapping */
function run(t: number, a: Amounts): Part {
  const rot: Rot = {}
  // once round the circle over the run, easing in and out; she faces the way she runs
  const u = sstep(-0.25, 2.75, t > 5 ? t - LOOP : t)
  const psi = TAU * u
  const speed = Math.sin(Math.PI * u)
  const r = 0.085
  tiptoe(rot, t * TAU * 1.7, 0.5 + 0.5 * speed, a.legs)
  flapArms(rot, t * TAU * 2.0, a, 0.72, 0.55)
  const bob = Math.abs(Math.sin(t * TAU * 1.7))
  rot.pelvis = [0.08 * speed * a.body, wrap(-psi), 0]
  rot.spine = [0.03 * speed * a.body, 0, -0.05 * a.body]
  rot.chest = [0, 0.06 * Math.sin(t * TAU * 1.7) * a.body, -0.02 * a.body]
  rot.head = [-0.08 * speed * a.head, 0.1 * Math.sin(t * TAU * 0.7) * a.head, 0.06 * a.head]
  rot.skirt = [-0.05 * speed * a.body, 0, 0.06 * Math.sin(t * TAU * 1.7 - 1.2) * a.body]
  return { rot, curl: 0.15, lift: [r * Math.sin(psi) * a.body, (0.03 + 0.022 * bob) * a.body, r * (1 - Math.cos(psi)) * a.body] }
}

/** stopping to sniff a flower: bent forward, hands clasped in front, head tilted, three quick sniffs */
function sniff(t: number, a: Amounts): Part {
  const rot: Rot = {}
  const k = sstep(2.6, 3.2, t)
  const sn = t > 3.3 && t < 4.0 ? Math.max(0, Math.sin((t - 3.3) * TAU * 4.3)) : 0
  // the left foot back on its toes, the right knee soft
  rot.thighR = [0, 0, 0.18 * a.legs]
  rot.shinR = [0, 0, -0.22 * a.legs]
  rot.footR = [0, 0, 0.04 * a.legs]
  rot.thighL = [0, 0, -0.2 * a.legs]
  rot.shinL = [0, 0, -0.35 * a.legs]
  rot.footL = [0, 0, -0.35 * a.legs]
  rot.toesL = [0, 0, 0.5 * a.legs]
  rot.pelvis = [0, 0.18 * a.body, 0]
  rot.spine = [0.02 * a.body, 0.05 * a.body, -0.22 * a.body]
  rot.chest = [0.03 * a.body, 0.04 * a.body, -0.2 * a.body]
  rot.neck = [0.05 * a.head, 0, 0.1 * a.head]
  rot.head = [(0.24 + 0.04 * Math.sin(t * 3)) * a.head, -0.12 * a.head, (0.14 - 0.07 * sn) * a.head]
  // hands clasped in front of her tummy, arms straight-ish (a two-bone reach in the chest's frame)
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    const rest = V(joints(s).wrist)
    const target = new THREE.Vector3(0.25, 1.01, s * 0.032)
    const [q1, q2] = reach(s, rest.clone().lerp(target, a.arms), new THREE.Vector3(-0.6, -0.5, s))
    rot[`upperarm${n}`] = q1
    rot[`forearm${n}`] = q2
    rot[`hand${n}`] = [-s * 0.3 * a.hands, 0, 0.1 * a.hands]
  }
  // the wings ease back and breathe
  const w = 0.35 + 0.12 * Math.sin(t * TAU * 0.8)
  rot.wingR = [0, -w * a.body, 0]
  rot.wingL = [0, w * a.body, 0]
  rot.skirt = [0, -0.1 * a.body, 0.05 * a.body]
  return { rot, curl: 0.55 + 0.1 * k, lift: [-0.02 * a.body, -0.015 * a.body, 0] }
}

/** the happy spin on her toes, arms out, wings open */
function spin(t: number, a: Amounts): Part {
  const rot: Rot = {}
  const u = sstep(4.35, 5.75, t)
  const up = Math.sin(Math.PI * u)
  // on her toes, the right foot tucked up behind the left knee
  rot.thighL = [0, 0, 0.04 * a.legs]
  rot.shinL = [0, 0, -0.08 * a.legs]
  rot.footL = [0, 0, -0.55 * a.legs]
  rot.toesL = [0, 0, 0.6 * a.legs]
  rot.thighR = [0.12 * a.legs, 0, 0.3 * up * a.legs]
  rot.shinR = [0, 0, -1.2 * up * a.legs]
  rot.footR = [0, 0, -0.45 * a.legs]
  rot.toesR = [0, 0, 0.3 * a.legs]
  rot.pelvis = [0, wrap(-TAU * u), 0]
  rot.spine = [0, 0, 0.04 * up * a.body]
  rot.chest = [0, 0, 0.06 * up * a.body]
  // her head thrown back a little, laughing
  rot.head = [0.08 * Math.sin(t * 5) * a.head, 0, 0.16 * up * a.head]
  // arms out wide, a little up, hands open and trailing the turn
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    rot[`upperarm${n}`] = [-s * (1.2 + 0.15 * up) * a.arms, 0, -0.05 * a.arms]
    rot[`forearm${n}`] = [-s * 0.2 * a.arms, 0, 0.15 * a.arms]
    rot[`hand${n}`] = [s * 0.25 * up * a.hands, 0, -0.1 * a.hands]
  }
  // the wings wide open, fluttering fast
  const fl = 0.08 * Math.sin(t * TAU * 3)
  rot.wingR = [0, (0.08 + fl) * a.body, 0]
  rot.wingL = [0, (-0.08 - fl) * a.body, 0]
  // the skirt lags the turn
  rot.skirt = [0, 0.22 * up * a.body, 0.05 * up * a.body]
  return { rot, curl: 0.05, lift: [0, (0.035 + 0.02 * up) * a.body, 0] }
}

/** landing: a little bounce, a pleased wiggle */
function land(t: number, a: Amounts): Part {
  const rot: Rot = {}
  const b = Math.sin(Math.max(0, t - 5.8) * TAU * 1.6)
  const give = Math.max(0, b)
  for (const n of ['R', 'L']) {
    rot[`thigh${n}`] = [0, 0, 0.2 * give * a.legs]
    rot[`shin${n}`] = [0, 0, -0.4 * give * a.legs]
    rot[`foot${n}`] = [0, 0, 0.2 * give * a.legs]
  }
  rot.pelvis = [0, 0, 0]
  rot.chest = [0.05 * b * a.body, 0, -0.05 * give * a.body]
  rot.head = [0.12 * Math.sin(t * TAU * 1.2) * a.head, 0, 0.05 * a.head]
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    rot[`upperarm${n}`] = [-s * (0.35 + 0.1 * b) * a.arms, 0, 0.1 * a.arms]
    rot[`forearm${n}`] = [0, 0, 0.35 * a.arms]
  }
  const w = 0.25 + 0.2 * Math.sin(t * TAU * 1.6)
  rot.wingR = [0, -w * a.body, 0]
  rot.wingL = [0, w * a.body, 0]
  return { rot, curl: 0.3, lift: [0, -0.03 * give * a.body, 0] }
}

function flutter(time: number, a: Amounts): Pose {
  const t = (((time * a.rate) % LOOP) + LOOP) % LOOP
  const parts: [Part, number][] = [
    [run(t, a), win(t, -0.4, 2.6, 0.3)],
    [sniff(t, a), win(t, 2.6, 4.3, 0.3)],
    [spin(t, a), win(t, 4.3, 5.8, 0.2)],
    [land(t, a), win(t, 5.8, 6.6, 0.2)],
  ]
  const total = parts.reduce((s, [, w]) => s + w, 0) || 1
  const rot: Rot = {}
  const names = new Set(parts.flatMap(([p]) => Object.keys(p.rot)))
  for (const n of names) {
    const r: Euler3 = [0, 0, 0]
    for (const [p, w] of parts) {
      const e = p.rot[n]
      if (e) for (let i = 0; i < 3; i++) r[i]! += (e[i]! * w) / total
    }
    rot[n] = r
  }
  const lift: [number, number, number] = [0, 0, 0]
  let curl = 0
  for (const [p, w] of parts) {
    for (let i = 0; i < 3; i++) lift[i]! += (p.lift[i]! * w) / total
    curl += (p.curl * w) / total
  }
  // the antennae bob a beat behind, more when she's running or spinning
  const busy = parts[0]![1] + parts[2]![1]
  for (const [n, s] of [['R', 1], ['L', -1]] as const) {
    const bob = Math.sin(t * TAU * 1.7 - 1.4 + (s > 0 ? 0 : 0.6))
    rot[`ant${n}`] = [s * (0.06 + 0.1 * busy) * Math.sin(t * TAU * 0.9 + s) * a.head, 0, (0.05 + 0.16 * busy) * bob * a.head]
  }
  return { rot, curl: { R: curl * a.hands, L: curl * a.hands }, lift }
}

export const MOTION: Motion = {
  special: { label: 'Flutter (run, sniff, spin)', pose: flutter },
  stride: 0.9,
  size: [0.6, 0.6, 0.6],
}
