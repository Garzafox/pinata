// PROTOTYPE — throwaway look test (see ./humano.ts): the humans' poses and clips, as pure functions of time.
// Bones rest unrotated, so a bone's local axes are the world's at rest: +x forward (the way they face), +y up,
// +z the figure's right. Rotating an arm or a leg about +z swings it forward; about −x lifts a right limb out to
// the side (+x for the left). Fingers curl about each hand's own axis (Humano.curl).
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'

export type Euler3 = [number, number, number]

export interface Pose {
  /** per bone name, a rotation (XYZ Euler, rad); missing = rest */
  rot: Record<string, Euler3>
  /** finger and thumb curl per side (0 open … 1 fist) */
  curl: { R: number; L: number }
  /** the pelvis's offset from rest (bob and sway) */
  lift: V3
}

export interface Amounts {
  arms: number
  legs: number
  body: number
  head: number
  hands: number
  rate: number
}

const REST: Pose = { rot: {}, curl: { R: 0.1, L: 0.1 }, lift: [0, 0, 0] }

/** a relaxed standing pose (screenshots) */
export const FROZEN: Pose = {
  rot: {
    upperarmR: [0.14, 0, 0.04],
    upperarmL: [-0.14, 0, 0.04],
    forearmR: [0, 0, 0.18],
    forearmL: [0, 0, 0.18],
  },
  curl: { R: 0.25, L: 0.25 },
  lift: [0, 0, 0],
}

const TAU = Math.PI * 2

/** Walking on the spot: legs swing from the hips with knees bending through the swing, arms counter-swing, the body
 * bobs twice per stride and twists a little. */
export function walkPose(t: number, a: Amounts): Pose {
  const ph = t * TAU * 0.9 * a.rate
  const rot: Record<string, Euler3> = {}
  for (const [n, off] of [['R', 0], ['L', Math.PI]] as const) {
    const p = ph + off
    const swing = Math.sin(p)
    // swing phase (moving forward): cos > 0 — lift the knee; stance: nearly straight
    const flex = Math.max(0, Math.cos(p))
    rot[`thigh${n}`] = [0, 0, (0.42 * swing + 0.12 * flex) * a.legs]
    rot[`shin${n}`] = [0, 0, -(0.06 + 0.75 * flex * flex) * a.legs]
    // keep the sole near level; push off with the toes at the back of the stride
    const back = Math.max(0, -swing)
    rot[`foot${n}`] = [0, 0, (-0.42 * swing * 0.6 + 0.5 * flex * flex - 0.25 * back) * a.legs]
    rot[`toes${n}`] = [0, 0, 0.3 * back * (1 - flex) * a.legs]
    // the opposite arm swings with this leg
    const arm = n === 'R' ? 'L' : 'R'
    const sideOut = arm === 'R' ? 0.1 : -0.1
    rot[`upperarm${arm}`] = [sideOut, 0, 0.38 * swing * a.arms]
    rot[`forearm${arm}`] = [0, 0, (0.25 + 0.2 * Math.max(0, swing)) * a.arms]
  }
  const bob = -0.018 * Math.abs(Math.cos(ph)) * a.body + 0.009 * a.body
  rot.pelvis = [0.03 * Math.sin(ph) * a.body, 0.1 * Math.sin(ph) * a.body, 0]
  rot.chest = [0, -0.14 * Math.sin(ph) * a.body, -0.03 * a.body]
  rot.head = [0, 0.04 * Math.sin(ph) * a.head, 0.02 * Math.sin(ph * 2) * a.head]
  return { rot, curl: { R: 0.35 * a.hands, L: 0.35 * a.hands }, lift: [0, bob, 0] }
}

/** Standing: breathing, a slow weight shift, the head looking about, fingers fidgeting. */
export function idlePose(t: number, a: Amounts): Pose {
  const b = Math.sin(t * TAU * 0.25)
  const shift = Math.sin(t * TAU * 0.11)
  const look = Math.sin(t * TAU * 0.07) + 0.4 * Math.sin(t * TAU * 0.19)
  return {
    rot: {
      pelvis: [0.035 * shift * a.body, 0, 0],
      spine: [-0.03 * shift * a.body, 0, 0.012 * b * a.body],
      chest: [0, 0.02 * shift * a.body, 0.02 * b * a.body],
      neck: [0, 0.2 * look * a.head, 0],
      head: [0.03 * Math.sin(t * TAU * 0.13) * a.head, 0.15 * look * a.head, 0.05 * Math.sin(t * TAU * 0.09) * a.head],
      upperarmR: [0.14 - 0.02 * b * a.arms, 0, 0.04 + 0.03 * shift * a.arms],
      upperarmL: [-0.14 + 0.02 * b * a.arms, 0, 0.04 - 0.03 * shift * a.arms],
      forearmR: [0, 0, (0.2 + 0.05 * b) * a.arms],
      forearmL: [0, 0, (0.2 + 0.05 * b) * a.arms],
      thighR: [0.02 * shift * a.legs, 0, 0],
      thighL: [0.02 * shift * a.legs, 0, 0],
    },
    curl: { R: (0.25 + 0.15 * Math.sin(t * TAU * 0.3)) * a.hands, L: (0.25 + 0.15 * Math.sin(t * TAU * 0.27 + 1)) * a.hands },
    lift: [0, 0.004 * b * a.body, 0.012 * shift * a.body],
  }
}

/** Waving hello with the right hand, the head tilting toward it. */
export function wavePose(t: number, a: Amounts): Pose {
  const w = Math.sin(t * TAU * 1.6 * a.rate)
  const idle = idlePose(t, { ...a, arms: 0.5 })
  return {
    rot: {
      ...idle.rot,
      // the upper arm out to the side and up, the forearm up, waving from the elbow; the hand flat to the front
      upperarmR: [-1.25 * a.arms, 0, 0.25 * a.arms],
      forearmR: [-(1.05 + 0.32 * w) * a.arms, 0, 0.35 * a.arms],
      handR: [0.12 * w * a.hands, -0.6 * a.hands, 0],
      head: [0.1 * a.head, 0.2 * a.head, 0],
      chest: [-0.06 * a.body, 0.08 * a.body, 0],
    },
    curl: { R: 0.02, L: idle.curl.L },
    lift: idle.lift,
  }
}

/** A joint check: forearms raised in front, wrists turning and bending, fingers opening and closing into fists
 * (the thumb with them), elbows and shoulders easing in and out. */
export function handsPose(t: number, a: Amounts): Pose {
  const s1 = Math.sin(t * TAU * 0.5 * a.rate)
  const s2 = Math.sin(t * TAU * 0.35 * a.rate + 1)
  const fist = 0.5 + 0.5 * Math.sin(t * TAU * 0.6 * a.rate)
  return {
    rot: {
      upperarmR: [0.05 * a.arms, 0, (0.35 + 0.15 * s2) * a.arms],
      upperarmL: [-0.05 * a.arms, 0, (0.35 - 0.15 * s2) * a.arms],
      forearmR: [0, 0.3 * s1 * a.arms, (1.25 + 0.2 * s2) * a.arms],
      forearmL: [0, -0.3 * s1 * a.arms, (1.25 - 0.2 * s2) * a.arms],
      handR: [0.5 * s1 * a.hands, 0, 0.35 * s2 * a.hands],
      handL: [-0.5 * s1 * a.hands, 0, -0.35 * s2 * a.hands],
      head: [0, 0, -0.18 * a.head],
    },
    curl: { R: fist * a.hands, L: (1 - fist) * a.hands },
    lift: [0, 0, 0],
  }
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Painted eyes: a glance somewhere new every second or two (a quick slide), and a blink every few seconds. */
export function eyesAt(t: number, amount: number): { look: [number, number]; blink: number } {
  const SEG = 1.6
  const k = Math.floor(t / SEG)
  const target = (i: number): [number, number] => (hash(i) < 0.3 ? [0, 0] : [hash(i + 11) * 2 - 1, (hash(i + 23) * 2 - 1) * 0.7])
  const a = target(k - 1)
  const b = target(k)
  const m = Math.min(1, (t - k * SEG) / 0.12)
  const e = m * m * (3 - 2 * m)
  const look: [number, number] = [(a[0] + (b[0] - a[0]) * e) * amount, (a[1] + (b[1] - a[1]) * e) * amount]
  // blinks ~3.3 s apart, each 0.16 s, now and then a double
  const BL = 3.3
  const ph = t % BL
  const one = (x: number) => (x > 0 && x < 0.16 ? Math.sin((x / 0.16) * Math.PI) : 0)
  const blink = Math.min(1, one(ph) + (hash(Math.floor(t / BL)) < 0.3 ? one(ph - 0.3) : 0))
  return { look, blink: blink * Math.min(1, amount * 2) }
}

export const CLIPS = { walk: walkPose, idle: idlePose, wave: wavePose, hands: handsPose } as const
export type HumanoClip = keyof typeof CLIPS

const eul = new THREE.Euler()
const qa = new THREE.Quaternion()
const ax = new THREE.Vector3()

/** Set the bones (built from Humano.bones, in that order) to a pose. */
export function applyPose(bones: THREE.Bone[], names: string[], rest: THREE.Vector3[], pose: Pose, curl: { R: V3; L: V3 }) {
  bones.forEach((b, i) => {
    const n = names[i]!
    b.position.copy(rest[i]!)
    const r = pose.rot[n] ?? REST.rot[n]
    if (r) b.quaternion.setFromEuler(eul.set(r[0], r[1], r[2]))
    else b.quaternion.identity()
    const f = n.match(/^(fingers|thumb)([RL])$/)
    if (f) {
      const side = f[2] as 'R' | 'L'
      const c = pose.curl[side]
      ax.set(...curl[side])
      // fingers fold to ~100° at the knuckle; the thumb folds across the palm, less
      qa.setFromAxisAngle(ax, c * (f[1] === 'thumb' ? 0.8 : 1.7))
      b.quaternion.multiply(qa)
    }
    if (n === 'pelvis') b.position.add(ax.set(...pose.lift))
  })
}
