// PROTOTYPE — every brain by its key, for the debug panel's switch and the park's ?brain=.
import type { Brain, BrainKey } from './brain.ts'
import { fsmBrain } from './fsm.ts'
import { utilityBrain } from './utility.ts'

export const BRAINS: Record<BrainKey, Brain> = { utility: utilityBrain, fsm: fsmBrain }
