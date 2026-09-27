// PROTOTYPE — the Vestidor's bare skin: only what the clothes leave showing, cut to the top's sleeve, the bottom's hem
// and the shoes' top (skin under cloth pushes through at a bend, see Kit.bareArms / bareLegs), and the neck. One bake
// per sleeve-hem-shoe triple, shared by every outfit that wears them.
import { Kit } from '../humano/body'
import type { Fragment } from './contract'

export function buildSkin(sleeve: number | null, legsFrom: number, legsTo: number | null): Fragment {
  const K = new Kit()
  K.bareArms(sleeve ?? undefined)
  K.bareLegs(legsFrom, legsTo ?? undefined)
  K.neck()
  return { pieces: K.pieces, fringes: K.fringes, extraBones: [] }
}
