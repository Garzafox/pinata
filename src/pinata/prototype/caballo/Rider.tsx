// PROTOTYPE — a plain boxy rider for the caballo (?rider=1): a scale reference, not a character. It is built to real
// human proportions for a horse of this height (a person stands about 1.1× a horse's withers), sits on the saddle point
// the model reports (see `saddleOf` in ./caballo.ts), straddles the barrel with its knees against the flanks, holds the
// reins forward, and rides the root bone, its upper body counter-swinging the horse's pitch so it stays upright through
// the canter's rock.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'
import type { Saddle } from './caballo'

/** a person's height, in the horse's withers heights */
const HUMAN = 1.1
/** body proportions, as fractions of the person's height (an eight-head figure, seated) */
const BODY = {
  hip: 0.05,
  hipZ: 0.085,
  torso: 0.3,
  shoulderZ: 0.125,
  torsoW: 0.24,
  torsoD: 0.13,
  neck: 0.035,
  head: 0.13,
  thigh: 0.245,
  shin: 0.235,
  foot: 0.14,
  upperArm: 0.186,
  forearm: 0.16,
  limb: 0.07,
}
/** how much of the horse's pitch the upper body takes back out (1: stays upright) */
const COUNTER = 0.75
/** how much of the horse's bob the upper body adds on top of riding it (the seat lifting off the back and settling) */
const BOUNCE = 0.6

const COLORS = { skin: '#c99a73', shirt: '#f3efe6', pants: '#34466e', boots: '#4a2d1e', hat: '#e3c27a', band: '#b8322e' }

type Mat = keyof typeof COLORS

/** A box from a to b (its long axis), w wide and d deep. */
function limb(a: V3, b: V3, w: number, d: number, mat: THREE.Material) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const len = va.distanceTo(vb)
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat)
  m.position.copy(va).add(vb).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
  return m
}
function box(c: V3, size: V3, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat)
  m.position.set(...c)
  return m
}

/** The rider, in rest-pose horse space (+x forward). `upper` hinges at the seat and is turned each frame (see useRider). */
function buildRider(s: Saddle) {
  const H = HUMAN * s.withers
  const mats = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })])) as unknown as Record<Mat, THREE.Material>
  const root = new THREE.Group()
  root.position.set(...s.seat)
  const upper = new THREE.Group()
  root.add(upper)
  const L = BODY.limb * H

  // legs: each thigh runs a little forward and down to a knee against the flank, the shin down and a little back to the
  // foot in its stirrup, the heel under the hip (lengths kept exact; only the directions are chosen), so the leg hangs
  // over the blanket and the flank, not forward on the shoulder
  for (const side of [1, -1]) {
    const hip: V3 = [0, BODY.hip * H, BODY.hipZ * H * side]
    const kneeZ = (s.flank + L * 0.6) * side
    const kx = 0.06 * H
    const ky = hip[1] - Math.sqrt(Math.max(0, (BODY.thigh * H) ** 2 - kx ** 2 - (kneeZ - hip[2]) ** 2))
    const knee: V3 = [kx, ky, kneeZ]
    const ax = kx - 0.05 * H
    const ankle: V3 = [ax, ky - Math.sqrt((BODY.shin * H) ** 2 - (kx - ax) ** 2), kneeZ - 0.01 * H * side]
    root.add(limb(hip, knee, L * 1.1, L * 1.15, mats.pants))
    root.add(limb(knee, ankle, L * 0.95, L, mats.pants))
    root.add(box([ankle[0] + BODY.foot * H * 0.3, ankle[1] - L * 0.35, ankle[2]], [BODY.foot * H, L * 0.7, L * 0.9], mats.boots))
  }

  // pelvis, torso, neck and head (with a boxy sombrero)
  upper.add(box([0, BODY.hip * H, 0], [BODY.torsoD * H, 0.1 * H, 0.2 * H], mats.pants))
  const shoulder = (BODY.hip + BODY.torso) * H
  upper.add(limb([0, BODY.hip * H + 0.03 * H, 0], [0.015 * H, shoulder, 0], BODY.torsoW * H, BODY.torsoD * H, mats.shirt))
  const headY = shoulder + BODY.neck * H + (BODY.head * H) / 2
  upper.add(box([0.02 * H, shoulder + (BODY.neck * H) / 2, 0], [0.06 * H, BODY.neck * H, 0.06 * H], mats.skin))
  upper.add(box([0.02 * H, headY, 0], [BODY.head * H * 0.85, BODY.head * H, BODY.head * H * 0.8], mats.skin))
  const hatY = headY + BODY.head * H * 0.45
  upper.add(box([0.02 * H, hatY, 0], [0.34 * H, 0.012 * H, 0.34 * H], mats.hat))
  upper.add(box([0.02 * H, hatY + 0.045 * H, 0], [0.12 * H, 0.09 * H, 0.12 * H], mats.hat))
  upper.add(box([0.02 * H, hatY + 0.012 * H, 0], [0.125 * H, 0.018 * H, 0.125 * H], mats.band))

  // arms: down from the shoulders to elbows by the ribs, forearms reaching forward and a little down to the hands, low
  // over the withers (where a rider's hands hold the reins, not up by the crest)
  for (const side of [1, -1]) {
    const sh: V3 = [0.015 * H, shoulder - 0.02 * H, BODY.shoulderZ * H * side]
    const elbow: V3 = [sh[0] + 0.07 * H, sh[1] - Math.sqrt((BODY.upperArm * H) ** 2 - (0.07 * H) ** 2 - (0.01 * H) ** 2), (BODY.shoulderZ + 0.01) * H * side]
    const hand: V3 = [elbow[0] + Math.sqrt((BODY.forearm * H) ** 2 - (0.03 * H) ** 2 - (0.05 * H) ** 2), elbow[1] - 0.03 * H, (BODY.shoulderZ - 0.04) * H * side]
    upper.add(limb(sh, elbow, L * 0.85, L * 0.85, mats.shirt))
    upper.add(limb(elbow, hand, L * 0.75, L * 0.75, mats.shirt))
    upper.add(box(hand, [L * 0.9, L * 0.8, L * 0.6], mats.skin))
  }

  const dispose = () => {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    for (const m of Object.values(mats)) m.dispose()
  }
  return { root, upper, dispose }
}

/** The rider on the saddle, under `parent` (the root bone's attach group, in rest-pose coordinates). Returns a
 * per-frame update: `pitch` is the horse's pitch (rad, + = front up), `bob` its bounce. */
export function useRider(saddle: Saddle, parent: THREE.Object3D, on: boolean) {
  const rider = useMemo(() => (on ? buildRider(saddle) : null), [saddle, on])
  useEffect(() => {
    if (!rider) return
    parent.add(rider.root)
    return () => {
      parent.remove(rider.root)
      rider.dispose()
    }
  }, [rider, parent])
  return (pitch: number, bob: number) => {
    if (!rider) return
    // the upper body stays near upright as the barrel rocks, and bounces with the stride: lifted a little at the top
    // of each canter stride, sinking a touch into each landing
    rider.upper.rotation.z = -COUNTER * pitch
    rider.upper.position.y = bob * BOUNCE
  }
}
