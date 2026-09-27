// PROTOTYPE — throwaway look test (see ./mariachi.ts): moving the guitar between front and back by hand. The guitar
// rides its own bone (GUITAR_BONE), turned half round the torso to hang on the back. A move takes SLING_TIME:
//   reach  (u 0 → 0.25)    the right hand goes to the neck by the heel, where the guitar hangs now
//   swing  (u 0.25 → 0.8)  the right hand carries it round the right side, lifting it past the hip; the left hand
//                          holds the body while the guitar is in front (it lets go as it leaves, catches it as it comes)
//   settle (u 0.8 → 1)     both hands let go, back to whatever the clip is doing (or onto the strings, for play)
// Everything is solved in the chest's frame, which the arms and the guitar both ride, so the clip's torso can move.
import * as THREE from 'three'
import { joints } from '../humano/body'
import { GUITAR, GUITAR_BONE, guitarFrame } from './mariachi'
import { reach } from './pose'

/** a move from one place to the other (s) */
export const SLING_TIME = 1.6

/** where the guitar is going: `at` is 0 in front, 1 on the back; u runs 0 → 1 over a move (1: settled at `to`) */
export interface Sling {
  from: number
  to: number
  u: number
}

export const newSling = (at: number): Sling => ({ from: at, to: at, u: 1 })

/** Moves the sling on by dt toward `want` (0 front, 1 back); a change of mind mid-move turns it round. */
export function stepSling(sl: Sling, want: number, dt: number, snap: boolean) {
  if (snap) {
    sl.from = sl.to = want
    sl.u = 1
    return
  }
  if (want !== sl.to) {
    if (sl.u >= 1) {
      sl.from = sl.to
      sl.u = 0
    } else {
      // turn round where it is: the way back is the same path
      sl.from = sl.to
      sl.u = 1 - sl.u
    }
    sl.to = want
  }
  sl.u = Math.min(1, sl.u + dt / SLING_TIME)
}

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** the guitar's place (0 front … 1 back) and how firmly each hand holds it (0 … 1), at this point of the move */
export function slingState(sl: Sling) {
  const e = sl.from + (sl.to - sl.from) * smooth(0.25, 0.8, sl.u)
  const moving = sl.from !== sl.to
  const grip = moving ? smooth(0, 0.25, sl.u) * (1 - smooth(0.8, 1, sl.u)) : 0
  // the left hand only reaches the guitar while it's in front of him
  return { e, right: grip, left: grip * (1 - smooth(0.2, 0.55, e)) }
}

const PIVOT = new THREE.Vector3(...GUITAR_BONE.pivot)
const Y = new THREE.Vector3(0, 1, 0)

/** the guitar bone's turn and lift at place e (0 front … 1 back) */
export function guitarPlace(e: number) {
  return { q: new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI * e), lift: new THREE.Vector3(0, 0.12 * Math.sin(Math.PI * e), 0) }
}

/** a point of the guitar (as built, slung in front) where it is at place e */
function placed(p: THREE.Vector3, e: number) {
  const { q, lift } = guitarPlace(e)
  return p.clone().sub(PIVOT).applyQuaternion(q).add(PIVOT).add(lift)
}

// the grips, in the guitar as built: the right hand round the neck just past the heel; the left hand on the body's
// rim where it's nearest that hand with the guitar in front
const frame = guitarFrame(GUITAR)
const TOP = GUITAR.span + GUITAR.upper
const NECK_GRIP = new THREE.Vector3(0, TOP + 0.05, GUITAR.depth * 0.6).applyMatrix4(frame)
const BODY_GRIP = (() => {
  const shoulder = new THREE.Vector3(...joints(-1).shoulder)
  let best = new THREE.Vector3()
  let bestD = Infinity
  for (const [cy, r] of [
    [0, GUITAR.lower],
    [GUITAR.span, GUITAR.upper],
  ] as const)
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      const p = new THREE.Vector3(Math.cos(a) * r, cy + Math.sin(a) * r, GUITAR.depth * 0.6).applyMatrix4(frame)
      const d = p.distanceTo(shoulder)
      if (d < bestD) [best, bestD] = [p, d]
    }
  return best
})()

/** the wrist sits a hand's length short of the grip, toward the shoulder, so the palm closes on it */
function wristFor(grip: THREE.Vector3, s: 1 | -1) {
  const shoulder = new THREE.Vector3(...joints(s).shoulder)
  return grip.clone().add(shoulder.sub(grip).normalize().multiplyScalar(0.075))
}

/** the arms' rotations (local quaternions) that hold the guitar at place e */
export function gripArms(e: number) {
  return {
    R: reach(1, wristFor(placed(NECK_GRIP, e), 1), new THREE.Vector3(-0.2, -0.6, 1)).q,
    L: reach(-1, wristFor(placed(BODY_GRIP, e), -1), new THREE.Vector3(0, -0.6, -1)).q,
  }
}
