// PROTOTYPE — throwaway look test (see ./index.ts): what a head option for Don Quijote provides.
import type * as THREE from 'three'
import type { Kit } from '../../../humano/body'
import type { Materials, PaintedEyes } from '../../../humano/paint'
import type { V3 } from '../../../paper/sdf'

/** what a head gets from the figure (read-only; import nothing from ../quijote.ts, which imports the heads) */
export interface HeadContext {
  /** the headgear's bone (helmet, hat): a child of 'head', pivot `hatPivot`; the knight's clip wobbles it */
  hatBone: 'basin'
  hatPivot: V3
  /** a bone off the headgear's crown for a plume or a feather; the clip swings it */
  plumeBone: 'plume'
  plumePivot: V3
  /** a jaw's bone (a child of 'head', hinged under the ears at `jawPivot`): a carved jaw rigid on it opens with the
   * syllables in the recite clip (rotating it about −z opens the mouth: the chin swings down and back) */
  jawBone: 'jaw'
  jawPivot: V3
  /** the head's centre in the kit (the neck joint is at y 1.38; the ruff's top at ~1.3) */
  headC: V3
}

/** one head: everything on the head bone and the headgear bones (face, eyes, hair, beard, helmet or hat) */
export interface QuijoteHead {
  name: string
  build(K: Kit, ctx: HeadContext): void
}

/** its materials: every piece key its build() makes; `eyes` are the stage-driven glance/blink uniforms, if it paints eyes */
export type HeadPaint = (env: THREE.Texture | null, eyes: PaintedEyes) => Materials
