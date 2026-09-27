// PROTOTYPE — the Vestidor's bare skin: only what the clothes leave showing, cut to the top's sleeve and the bottom's hem
// (skin under cloth pushes through at a bend, see Kit.bareArms / bareLegs), and the neck. One bake per sleeve-and-hem
// pair, shared by every outfit that wears them.
import { Kit } from '../humano/body'
import type { Fragment } from './contract'

export function buildSkin(sleeve: number | null, legsFrom: number): Fragment {
  const K = new Kit()
  K.bareArms(sleeve ?? undefined)
  K.bareLegs(legsFrom)
  K.neck()
  return { pieces: K.pieces, fringes: K.fringes, extraBones: [] }
}
