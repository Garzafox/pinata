// PROTOTYPE — every wardrobe part's paint, by part key (see ../parts/index.ts), and the skin's material.
import type * as THREE from 'three'
import { type Materials, type PaintedEyes, plainMaterial } from '../../humano/paint'
import { ALEBRIJERO_LOOKS } from './alebrijero'
import { CALAVERA_LOOKS } from './calavera'
import type { ColorUniforms } from './colors'
import { CURANDERA_LOOKS } from './curandera'
import { LUCHADOR_LOOKS } from './luchador'
import { PINATERO_LOOKS } from './pinatero'
import { VIEJITO_LOOKS } from './viejito'

export interface PartLook {
  paint(env: THREE.Texture | null, colors: ColorUniforms): { mats: Materials; eyes: PaintedEyes | null }
}

export const LOOKS: Record<string, PartLook> = { ...PINATERO_LOOKS, ...CURANDERA_LOOKS, ...LUCHADOR_LOOKS, ...CALAVERA_LOOKS, ...ALEBRIJERO_LOOKS, ...VIEJITO_LOOKS }

export const skinMaterial = () => plainMaterial('#a06a45', 0.62)
