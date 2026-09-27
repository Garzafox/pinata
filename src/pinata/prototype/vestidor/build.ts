// PROTOTYPE — the Vestidor's baker (registered as 'vestidor' in ../paper/bakers.ts): builds one skin variant or one part
// into a Fragment, its pieces merged by key (one mesh per material). Node-safe.
import { Kit } from '../humano/body'
import { mergedByKey } from '../gente/gente'
import type { Fragment, PartDef } from './contract'
import { PARTS } from './parts'
import { buildSkin } from './skin'

export type VestidorRequest = { skin: { sleeve: number | null; legsFrom: number; legsTo: number | null } } | { part: string }

/** one part, its pieces merged by key; its own bones (if any) follow BONES in the order it declares them */
export function buildPart(def: PartDef): Fragment {
  const extraBones = (def.bones ?? []).map((b) => b.def)
  const K = new Kit(extraBones)
  def.build(K)
  return { pieces: mergedByKey(K.pieces), fringes: K.fringes, extraBones }
}

export function buildVestidor(req: VestidorRequest): Fragment {
  if ('skin' in req) {
    const f = buildSkin(req.skin.sleeve, req.skin.legsFrom, req.skin.legsTo ?? null)
    return { ...f, pieces: mergedByKey(f.pieces) }
  }
  const def = PARTS[req.part]
  if (!def) throw new Error(`vestidor: no part ${req.part}`)
  return buildPart(def)
}
