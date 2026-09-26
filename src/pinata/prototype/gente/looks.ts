// PROTOTYPE — throwaway look test (see ./gente.ts): per character, its materials and its motion (browser side).
import type * as THREE from 'three'
import type { Materials, PaintedEyes } from '../humano/paint'
import type { GenteVariant, Look } from './gente'
import { LOOK_MOTIONS, LOOK_PAINTS } from './sancho/looks/browser'
import type { Motion } from './special'
import { materials as alebrijeroPaint } from './alebrijero/paint'
import { MOTION as alebrijeroMotion } from './alebrijero/pose'
import { materials as calaveraPaint } from './calavera/paint'
import { MOTION as calaveraMotion } from './calavera/pose'
import { materials as chineloPaint } from './chinelo/paint'
import { MOTION as chineloMotion } from './chinelo/pose'
import { materials as curanderaPaint } from './curandera/paint'
import { MOTION as curanderaMotion } from './curandera/pose'
import { materials as luchadorPaint } from './luchador/paint'
import { MOTION as luchadorMotion } from './luchador/pose'
import { materials as mariposaPaint } from './mariposa/paint'
import { MOTION as mariposaMotion } from './mariposa/pose'
import { materials as quijotePaint } from './quijote/paint'
import { MOTION as quijoteMotion } from './quijote/pose'
import { materials as pinateroPaint } from './pinatero/paint'
import { MOTION as pinateroMotion } from './pinatero/pose'
import { materials as viejitoPaint } from './viejito/paint'
import { MOTION as viejitoMotion } from './viejito/pose'

type Paint = (env: THREE.Texture | null, look?: Look) => { mats: Materials; eyes: PaintedEyes | null }

export const PAINTS: Record<GenteVariant, Paint> = {
  viejito: viejitoPaint,
  pinatero: pinateroPaint,
  chinelo: chineloPaint,
  curandera: curanderaPaint,
  alebrijero: alebrijeroPaint,
  calavera: calaveraPaint,
  quijote: quijotePaint,
  sancho: (env, look) => LOOK_PAINTS[look ?? 'B'](env),
  luchador: luchadorPaint,
  mariposa: mariposaPaint,
}

/** a character's motion, for its option when it has them */
export const motionOf = (variant: GenteVariant, look?: Look): Motion => (variant === 'sancho' ? LOOK_MOTIONS[look ?? 'B'] : MOTIONS[variant])

export const MOTIONS: Record<GenteVariant, Motion> = {
  viejito: viejitoMotion,
  pinatero: pinateroMotion,
  chinelo: chineloMotion,
  curandera: curanderaMotion,
  alebrijero: alebrijeroMotion,
  calavera: calaveraMotion,
  quijote: quijoteMotion,
  sancho: LOOK_MOTIONS.B,
  luchador: luchadorMotion,
  mariposa: mariposaMotion,
}
