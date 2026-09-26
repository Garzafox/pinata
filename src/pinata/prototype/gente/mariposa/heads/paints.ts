// PROTOTYPE — throwaway look test (see ./index.ts): each head option's materials (browser side). A head's materials
// join the body's and may override its `skin`.
import type * as THREE from 'three'
import type { Materials, PaintedEyes } from '../../../humano/paint'
import type { HeadKey } from './index'
import { A_PAINTS } from './a.paint'
import { C_PAINTS } from './c.paint'

export type HeadPaint = (env: THREE.Texture | null, eyes: PaintedEyes) => Materials
export const HEAD_PAINTS: Record<HeadKey, HeadPaint> = { ...A_PAINTS, ...C_PAINTS }
