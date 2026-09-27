// PROTOTYPE — every wardrobe part, by key (see ../contract.ts). Node-safe: the bake worker loads it.
import type { PartDef } from '../contract'

const LIST: PartDef[] = []

export const PARTS: Record<string, PartDef> = Object.fromEntries(LIST.map((p) => [p.key, p]))
