// PROTOTYPE — Casa Rosa y Archivo Histórico's blueprint (a stub: its parts come from the anatomy next).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import type { Part } from '../kit/parts'

export const GROUPS: Record<string, string> = { A1: 'the house and the archive' }

export const PARTS: Part[] = [{ kind: 'box', id: 'stub', group: 'A1', role: 'rust', at: [0, 0, 0], size: [20, 8, 20] }]

export const SPEC: BlueprintSpec = { groups: GROUPS, required: [], site: { x: [-150, 150], z: [-150, 150] }, crossings: [], rules: [], coplanar: true }

export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
