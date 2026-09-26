// PROTOTYPE — throwaway look test (see ./index.ts): each head option's materials (browser side).
import type { HeadPaint } from './types'
import { paint as B } from './b.paint'
import { paint as C } from './c.paint'
import { paint as D } from './d.paint'
import { paint as E } from './e.paint'

// head B's nose options share its paint
export const HEAD_PAINTS: Record<'B' | 'B1' | 'B2' | 'B3' | 'B4' | 'C' | 'D' | 'E', HeadPaint> = { B, B1: B, B2: B, B3: B, B4: B, C, D, E }
