// PROTOTYPE — throwaway look test (see ./gente.ts): a character's pose this frame, from the animation panel — its own
// clip or a shared one, its stride and its grip. Shared by the figures and the reference model stood beside them
// (./RefModel.tsx), so both move the same.
import type { AnimControls } from '../paper/AnimPanel'
import { CLIPS, FROZEN, type HumanoClip, type Pose } from '../humano/pose'
import type { GenteVariant } from './gente'
import { MOTIONS } from './looks'

export function poseOf(variant: GenteVariant, anim: AnimControls, freeze: boolean): Pose {
  const v = anim.values
  // a long skirt or robe takes shorter steps, so the knees stay under it
  const motion = MOTIONS[variant]
  const amounts = { arms: v.arms ?? 1, legs: (v.legs ?? 1) * motion.stride, body: v.body ?? 1, head: v.head ?? 1, hands: v.hands ?? 1, rate: v.rate ?? 1 }
  const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
  const own = anim.clip === 'special' ? motion.special : null
  const pose = freeze ? (motion.stand ?? FROZEN) : own ? own.pose(anim.time, amounts) : CLIPS[clip](anim.time, amounts)
  // a hand holding a prop stays closed round it, whatever the clip does with the fingers
  const grip = motion.grip
  return grip ? { ...pose, curl: { R: Math.max(pose.curl.R, grip.R ?? 0), L: Math.max(pose.curl.L, grip.L ?? 0) } } : pose
}
