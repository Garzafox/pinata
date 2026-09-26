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
}
