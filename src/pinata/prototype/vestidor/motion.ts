// PROTOTYPE — helpers for how a part's own bones move (contract.ts's PartBone.move): the walk clip's phase, so a cape
// or a skirt keeps time with the legs, and a swing about any axis as the XYZ Euler the pose code takes. Node-safe.
import * as THREE from 'three'
import type { Euler3 } from '../humano/pose'
import type { V3 } from '../paper/sdf'

/** no rotation: a bone at rest (a still pose, or a clip it doesn't move in) */
export const REST: Euler3 = [0, 0, 0]

/** the walk clip's phase at time t (../humano/pose.ts walkPose: 0.9 strides a second, the right leg forward at π/2) */
export const walkPhase = (t: number) => t * Math.PI * 2 * 0.9

const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
/** a turn of `angle` (rad) about the unit `axis` (in the bone's rest frame), as XYZ Euler */
export function axisAngle(axis: V3, angle: number): Euler3 {
  e.setFromQuaternion(q.setFromAxisAngle(v.set(axis[0], axis[1], axis[2]), angle))
  return [e.x, e.y, e.z]
}
