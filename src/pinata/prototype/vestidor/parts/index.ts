// PROTOTYPE — every wardrobe part, by key (see ../contract.ts). Node-safe: the bake worker loads it.
import type { PartDef } from '../contract'
import { ALEBRIJERO } from './alebrijero'
import { CALAVERA } from './calavera'
import { CURANDERA } from './curandera'
import { LUCHADOR } from './luchador'
import { PINATERO } from './pinatero'
import { VIEJITO } from './viejito'

const LIST: PartDef[] = [...PINATERO, ...CURANDERA, ...LUCHADOR, ...CALAVERA, ...ALEBRIJERO, ...VIEJITO]

export const PARTS: Record<string, PartDef> = Object.fromEntries(LIST.map((p) => [p.key, p]))
