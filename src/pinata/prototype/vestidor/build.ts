// PROTOTYPE — the Vestidor's baker (registered as 'vestidor' in ../paper/bakers.ts): builds one skin variant or one part
// into a Fragment, its pieces merged by key (one mesh per material); an extra asked for `over` a bottom or dress that
// declares what to clear (../contract.ts's `clear`) is built fitted to it. Node-safe.
import { Kit } from '../humano/body'
import { mergedByKey } from '../humano/merge'
import { type Fragment, type PartDef, fitOver } from './contract'
import { PARTS } from './parts'
import { buildSkin } from './skin'

export type VestidorRequest = { skin: { sleeve: number | null; legsFrom: number; legsTo: number | null } } | { part: string; over?: string }

/**
 * one part, its pieces merged by key; its own bones (if any) follow BONES in the order it declares them. `over`: the
 * bottom or dress it's worn over, whose clear parts an extra is fitted to (the others take no fit)
 */
export function buildPart(def: PartDef, over?: string): Fragment {
  const lower = over === undefined ? undefined : PARTS[over]
  if (over !== undefined && !lower) throw new Error(`vestidor: no part ${over}`)
  const extraBones = (def.bones ?? []).map((b) => b.def)
  const K = new Kit(extraBones)
  def.build(K, fitOver(lower?.clear))
  return { pieces: mergedByKey(K.pieces), fringes: K.fringes, extraBones }
}

export function buildVestidor(req: VestidorRequest): Fragment {
  if ('skin' in req) {
    const f = buildSkin(req.skin.sleeve, req.skin.legsFrom, req.skin.legsTo ?? null)
    return { ...f, pieces: mergedByKey(f.pieces) }
  }
  const def = PARTS[req.part]
  if (!def) throw new Error(`vestidor: no part ${req.part}`)
  return buildPart(def, req.over)
}
