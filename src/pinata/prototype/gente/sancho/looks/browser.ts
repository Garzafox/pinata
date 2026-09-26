// PROTOTYPE — throwaway look test (see ./index.ts): each Sancho option's materials and motion (browser side).
import type * as THREE from 'three'
import type { Materials, PaintedEyes } from '../../../humano/paint'
import type { Motion } from '../../special'
import { materials as paintB } from './b.paint'
import { MOTION as motionB } from './b.pose'
import { materials as paintC } from './c.paint'
import { MOTION as motionC } from './c.pose'
import { materials as paintD } from './d.paint'
import { MOTION as motionD } from './d.pose'
import type { LookKey } from './index'

type Paint = (env: THREE.Texture | null) => { mats: Materials; eyes: PaintedEyes | null }

export const LOOK_PAINTS: Record<LookKey, Paint> = { B: paintB, C: paintC, D: paintD }
export const LOOK_MOTIONS: Record<LookKey, Motion> = { B: motionB, C: motionC, D: motionD }
