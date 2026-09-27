// PROTOTYPE — the Vestidor's bare skin: only what the clothes leave showing, cut to the top's sleeve, the bottom's hem
// and the shoes' top (skin under cloth pushes through at a bend, see Kit.bareArms / bareLegs), and the neck. One bake
// per sleeve-hem-shoe triple, shared by every outfit that wears them.
import { tube } from '../paper/sdf'
import { Kit, SIDES, cut, joints, meshOf, side } from '../humano/body'
import type { Fragment } from './contract'

/** how far skin runs on inside a hem or a boot (Kit's own COVERED) */
const COVERED = 0.03

/**
 * Bare thighs, for a bottom whose hem is above the knee (shorts): Kit.bareLegs starts at the knee, so without them the
 * leg between the hem and the knee isn't there at all. Hip to knee, narrowing to the shin's radius at the knee so the
 * two meet without a step; from just inside the hem down, and only down to just inside a boot that reaches this high.
 */
function bareThighs(K: Kit, hem: number, to: number | null) {
  if (to !== null && to >= hem) return
  for (const s of SIDES) {
    const j = joints(s)
    if (hem <= j.knee[1]) continue
    let thigh = cut(tube('thigh', [j.hip, j.knee], [0.07, 0.043], 0), [0, hem + COVERED, 0], [0, 1, 0])
    if (to !== null) thigh = cut(thigh, [0, to - COVERED, 0], [0, -1, 0])
    K.add('skin', meshOf([thigh], { h: 0.0055 }), side(s, 'thigh', 'shin'))
  }
}

export function buildSkin(sleeve: number | null, legsFrom: number, legsTo: number | null): Fragment {
  const K = new Kit()
  K.bareArms(sleeve ?? undefined)
  K.bareLegs(legsFrom, legsTo ?? undefined)
  bareThighs(K, legsFrom, legsTo)
  K.neck()
  return { pieces: K.pieces, fringes: K.fringes, extraBones: [] }
}
