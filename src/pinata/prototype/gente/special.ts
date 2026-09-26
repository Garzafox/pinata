// PROTOTYPE — throwaway look test (see ./gente.ts): what each character's ./<name>/pose.ts exports.
import type { Amounts, Pose } from '../humano/pose'

/** a character's own clip (the Viejito's dance, the Chinelo's brinco…), shown as "special" in the animation panel */
export interface Special {
  label: string
  pose: (t: number, a: Amounts) => Pose
}

/** a character's motion: its own clip, and how long a stride it takes in the shared walk (a long skirt: ~0.7) */
export interface Motion {
  special: Special | null
  stride: number
  /** the least each hand stays closed in every clip, for a hand holding a prop (0 open … 1 fist) */
  grip?: { R?: number; L?: number }
  /**
   * the figure's scale on the stage, [depth, height, width] (x forward, y up, z across): the body kit is one adult, so a
   * tall thin man, a short round one or a child is the same figure scaled (build everything, paint and IK in the kit's
   * coordinates; the stage scales the whole figure, mask included)
   */
  size?: [number, number, number]
  /** the relaxed standing pose for stills (?freeze=1), when the shared one won't do (a lance planted, not swinging) */
  stand?: Pose
  /** more clips of its own, by the panel's clip key (Don Quijote's 'recite') */
  more?: Record<string, Special>
}
