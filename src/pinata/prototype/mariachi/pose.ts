// PROTOTYPE — throwaway look test (see ./mariachi.ts): the mariachi's clips. Idle, walk, wave and the hands joint
// check are the humans' own (../humano/pose.ts); `play` is new: the arms reach the instrument through a two-bone IK
// (reach), solved in the chest's frame, which the guitars ride, so the torso can sway while the hands stay on the
// strings. The trumpet rides the right hand: the hand's rotation is solved too, so the mouthpiece meets the mask.
import * as THREE from 'three'
import { joints } from '../humano/body'
import { type Amounts, type Euler3, type Pose, CLIPS as HUMAN_CLIPS, idlePose } from '../humano/pose'
import { GUITAR, GUITARRON, type GuitarSpec, type MariachiVariant, guitarFrame, trumpetFrame } from './mariachi'

const TAU = Math.PI * 2
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
const eul = (q: THREE.Quaternion): Euler3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}

/**
 * Two-bone IK for an arm (s = +1 right): the upper arm and forearm rotations (local, as the Pose wants them) that put
 * the wrist at `target`, the elbow bending toward `pole`; and, given the hand's wanted rotation in the chest's frame,
 * the hand's local rotation. Rest space: the bones rest unrotated, so the chest's frame is the rest pose's world.
 */
export function reach(s: 1 | -1, target: THREE.Vector3, pole: THREE.Vector3, hand?: THREE.Quaternion) {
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
  const q2 = q1.clone().invert().multiply(q12)
  const q3 = hand ? q12.clone().invert().multiply(hand) : new THREE.Quaternion()
  return { upper: eul(q1), fore: eul(q2), hand: eul(q3) }
}

/** the rotation taking the frame (x0, y0) onto (x1, y1) */
function frameTo(x0: THREE.Vector3, y0: THREE.Vector3, x1: THREE.Vector3, y1: THREE.Vector3) {
  const basis = (x: THREE.Vector3, y: THREE.Vector3) => {
    const xx = x.clone().normalize()
    const zz = xx.clone().cross(y).normalize()
    const yy = zz.clone().cross(xx)
    return new THREE.Matrix4().makeBasis(xx, yy, zz)
  }
  const m = basis(x1, y1).multiply(basis(x0, y0).transpose())
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

/** a point in the guitar's frame (x across, y up the neck, z out of the face; origin the lower bout's centre) */
const onGuitar = (g: GuitarSpec, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(guitarFrame(g))

/** Playing a guitar (or the guitarrón): the right hand strumming over the soundhole, the left hand on the neck. */
function strum(g: GuitarSpec, t: number, a: Amounts): Pose {
  const idle = idlePose(t, { ...a, arms: 0, hands: 0 })
  const beat = t * TAU * 1.6 * a.rate
  const flick = Math.sin(beat)
  const face = g.depth + 0.016
  // the right wrist rides above the lower bout's treble side, the hand falling across the soundhole
  const right = onGuitar(g, -g.lower * 0.2, g.span * 0.45 + 0.018 * flick * a.hands, face + 0.055)
  const R = reach(1, right, V([-0.2, -0.6, 0.8]))
  // the left hand under the neck, sliding between two chords every two bars
  const chord = Math.sin(t * TAU * 0.2 * a.rate) > 0 ? 0.3 : 0.5
  const left = onGuitar(g, 0.045, g.span + g.upper + g.neck * chord, face - 0.05)
  const L = reach(-1, left, V([-0.3, -0.8, -0.4]))
  const rot: Record<string, Euler3> = {
    ...idle.rot,
    upperarmR: R.upper,
    forearmR: R.fore,
    handR: [0.35 * flick * a.hands, 0.2, -0.25],
    upperarmL: L.upper,
    forearmL: L.fore,
    handL: [0, -0.3, 0.8],
    // nodding to the beat, a small sway
    head: [0.03 * Math.sin(beat / 2) * a.head, 0.1 * a.head, 0.05 * Math.abs(Math.sin(beat / 2)) * a.head - 0.03],
    chest: [0.03 * Math.sin(beat / 4) * a.body, 0, -0.02 * a.body],
    thighR: [0, 0, 0],
    thighL: [0, 0, 0],
  }
  return { rot, curl: { R: 0.25 + 0.15 * a.hands, L: 0.55 + 0.1 * Math.sin(t * TAU * 0.8) * a.hands }, lift: [0, 0.004 * Math.abs(Math.sin(beat / 2)) * a.body, 0] }
}

/** Playing the trumpet: the right hand turns it to the front and brings the mouthpiece to the mask's mouth. */
function blow(t: number, a: Amounts): Pose {
  const idle = idlePose(t, { ...a, arms: 0.4 })
  const phrase = Math.sin(t * TAU * 0.4 * a.rate)
  const tr = trumpetFrame()
  const m = new THREE.Matrix3().setFromMatrix4(tr.m)
  const x0 = new THREE.Vector3(1, 0, 0).applyMatrix3(m)
  const y0 = new THREE.Vector3(0, 1, 0).applyMatrix3(m)
  // the bell to the front, a little up on the long notes
  const tilt = (0.06 + 0.08 * phrase) * a.arms
  const q = frameTo(x0, y0, V([1, tilt, 0.05]), V([-tilt, 1, 0]))
  const mouth = V([0.225, 1.415, 0])
  const W = mouth.clone().sub(tr.mouthpiece.clone().sub(V(tr.wrist)).applyQuaternion(q))
  const R = reach(1, W, V([0, -0.5, 1]), q)
  return {
    rot: {
      ...idle.rot,
      upperarmR: R.upper,
      forearmR: R.fore,
      handR: R.hand,
      head: [0, 0, 0.06 + 0.05 * phrase * a.head],
      neck: [0, 0, 0],
      chest: [0, 0, -0.04 - 0.04 * phrase * a.body],
      spine: [0, 0, -0.02 * phrase * a.body],
    },
    curl: { R: 0.8, L: idle.curl.L },
    lift: idle.lift,
  }
}

export function playPose(variant: MariachiVariant) {
  return (t: number, a: Amounts): Pose => (variant === 'B' ? blow(t, a) : strum(variant === 'C' ? GUITARRON : GUITAR, t, a))
}

export type MariachiClip = keyof typeof HUMAN_CLIPS | 'play'
export const CLIP_KEYS: MariachiClip[] = ['idle', 'walk', 'wave', 'hands', 'play']

/** the clip at time t; the trumpeter keeps a fist round the trumpet in every clip */
export function clipPose(variant: MariachiVariant, clip: MariachiClip, t: number, a: Amounts): Pose {
  const pose = clip === 'play' ? playPose(variant)(t, a) : HUMAN_CLIPS[clip](t, a)
  if (variant === 'B') pose.curl = { ...pose.curl, R: 0.8 }
  return pose
}
