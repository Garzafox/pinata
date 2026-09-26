// PROTOTYPE — throwaway look test (see ./index.ts): each head option's materials (browser side).
import type { HeadPaint } from './types'
import { paint as B } from './b.paint'
import { paint as C } from './c.paint'
import { paint as D } from './d.paint'
import { paint as E } from './e.paint'

export const HEAD_PAINTS: Record<'B' | 'C' | 'D' | 'E', HeadPaint> = { B, C, D, E }
