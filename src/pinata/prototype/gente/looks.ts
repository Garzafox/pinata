// PROTOTYPE — throwaway look test (see ./gente.ts): per character, its materials and its motion (browser side).
import type * as THREE from 'three'
import type { Materials, PaintedEyes } from '../humano/paint'
import type { GenteVariant, Look } from './gente'
import { materials as guardia1Paint } from './guardia1/paint'
import { MOTION as guardia1Motion } from './guardia1/pose'
import { materials as pirata1Paint } from './pirata1/paint'
import { MOTION as pirata1Motion } from './pirata1/pose'
import { materials as sanchoPaint } from './sancho/paint'
import { MOTION as sanchoMotion } from './sancho/pose'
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
  sancho: sanchoPaint,
  luchador: luchadorPaint,
  mariposa: (env, look) => mariposaPaint(env, look),
  pirata1: pirata1Paint,
  guardia1: guardia1Paint,
}

export const MOTIONS: Record<GenteVariant, Motion> = {
  viejito: viejitoMotion,
  pinatero: pinateroMotion,
  chinelo: chineloMotion,
  curandera: curanderaMotion,
  alebrijero: alebrijeroMotion,
  calavera: calaveraMotion,
  quijote: quijoteMotion,
  sancho: sanchoMotion,
  luchador: luchadorMotion,
  mariposa: mariposaMotion,
  pirata1: pirata1Motion,
  guardia1: guardia1Motion,
}
