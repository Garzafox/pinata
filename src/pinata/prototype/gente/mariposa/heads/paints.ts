// PROTOTYPE — throwaway look test (see ./index.ts): each head option's materials (browser side). A head's materials
// join the body's and may override its `skin` (a carved head wants wooden hands).
import type * as THREE from 'three'
import type { Materials, PaintedEyes } from '../../../humano/paint'
import type { HeadKey } from './index'
import { paint as A } from './a.paint'
import { paint as B } from './b.paint'
import { paint as C } from './c.paint'
import { paint as D } from './d.paint'

export type HeadPaint = (env: THREE.Texture | null, eyes: PaintedEyes) => Materials
export const HEAD_PAINTS: Record<HeadKey, HeadPaint> = { A, B, C, D }
