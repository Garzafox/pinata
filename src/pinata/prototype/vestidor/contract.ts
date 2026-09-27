// PROTOTYPE — the Vestidor's fit contract (docs/superpowers/specs/2026-09-26-character-builder-design.md): what every
// wardrobe part agrees on so that any mask, top or dress, bottom, shoes and extra layer can be worn together on the one
// body kit (../humano/body.ts). Tops are tucked in: a top ends at TOP_HEM_Y and is grown no thicker than TOP_G_MAX; a
// bottom's waistband rises to WAIST_Y over it, grown WAIST_G. Extras (an apron, a rebozo) grow from the torso at
// EXTRA_G and, below the waist, from `bottomEnvelope`, the widest bottom's outline, so they clear trousers and a long
// skirt alike. A top declares its sleeve (where bare arms start), a bottom where bare legs start and its stride. A
// bottom or dress that carries something outside that outline (a sash's knot at the hip, a bow at the back) declares it
// too (`clear`), and an extra worn over it is built to go over that as well (its Fit).
import { type Part, squashed, tube } from '../paper/sdf'
import { type BoneDef, type Fringe, type Kit, type Piece, BELLY, CHEST, cut, shoulders, unionOf } from '../humano/body'
import type { Euler3, HumanoClip } from '../humano/pose'

export type Slot = 'mask' | 'top' | 'bottom' | 'dress' | 'shoes' | 'extra'
export const SLOTS: Slot[] = ['mask', 'top', 'bottom', 'dress', 'shoes', 'extra']

/** primary, secondary, accent and, for a part that has one, a fourth: '#rrggbb' */
export type Colors = [string, string, string, string?]

/** tops are grown from the torso no thicker than this */
export const TOP_G_MAX = 0.02
/** a top's hem: it tucks in under the bottom's waistband */
export const TOP_HEM_Y = 0.9
/** nothing a bottom wears rises above this (the enredo's faja reaches it); an extra's ties go round just over it */
export const BOTTOM_TOP_Y = 0.99
/** a bottom's waistband: up to here, grown this far from the belly (over any top) */
export const WAIST_Y = 0.935
export const WAIST_G = 0.032
/** extras grow from the torso this far (over any top) */
export const EXTRA_G = 0.03

/**
 * what every extra grows from: the torso grown EXTRA_G, blended below the waist into the widest bottom's outline grown
 * EXTRA_G (cut at BOTTOM_TOP_Y). Every top and bottom lies inside it where an extra hangs in front (the waistband, the
 * faja included), so an extra grown from it clears them all there. What a lower carries outside it at the side or the
 * back (the faja's knot, the dress's bow) the lower declares as `clear`, and `fitOver` adds it.
 */
export const extraUnder = (g = 0): Part =>
  unionOf('under', [torsoUnion(EXTRA_G + g), { ...cut(bottomEnvelope(EXTRA_G + g), [0, BOTTOM_TOP_Y, 0], [0, 1, 0]), k: 0.05 }])

/** what an extra grows from, fitted to the bottom or dress it's worn over (../build.ts makes it from the lower's `clear`) */
export interface Fit {
  under(g: number): Part
}
/** the fit over a lower that carries nothing outside the shared outline: most outfits, and one bake per extra */
export const DEFAULT_FIT: Fit = { under: extraUnder }
/**
 * how far a lower's clear parts are grown in what an extra grows from (before the extra's own g): enough for any extra
 * to stand clear of a knot or a bow by its own thickness. Not EXTRA_G, which stands an extra off the body over any top
 * and waistband: grown that far, a knot's rise spread into extras that only pass beside it (a ledge on the mandil's
 * ties and bib edge beside the faja's knot, the capa's hem kicked out over the dress's bow)
 */
export const CLEAR_G = 0.012
/** how softly a lower's clear parts blend into what an extra grows from, so the rise over a knot has no crease */
export const CLEAR_K = 0.03
/**
 * the fit over a lower that declares `clear`: what every extra grows from, with the lower's clear parts (grown CLEAR_G
 * + g) blended in, so an extra rises over a knot or a bow where it passes it
 */
export function fitOver(clear?: (g: number) => Part[]): Fit {
  if (!clear) return DEFAULT_FIT
  return {
    under(g) {
      const base = extraUnder(g)
      const parts = clear(CLEAR_G + g).map((p) => ({ ...p, k: CLEAR_K }))
      // bounded by the sphere round the base's that takes the clear parts in too, not unionOf's (the sphere round the
      // box round the spheres, 1.7 times as wide): an extra is meshed over this bound, and the wider one cost 6 times
      const br = Math.max(base.br, ...parts.map((p) => Math.hypot(p.bc[0] - base.bc[0], p.bc[1] - base.bc[1], p.bc[2] - base.bc[2]) + p.br))
      return { ...unionOf('under', [base, ...parts]), bc: base.bc, br }
    },
  }
}

/** a bottom's waistband over a tucked-in top: the belly grown WAIST_G, from its foot up to WAIST_Y */
export const waistband = (): Part[] => [cut(cut(BELLY(WAIST_G), [0, WAIST_Y, 0], [0, 1, 0]), [0, 0.79, 0], [0, -1, 0])]

/** the widest bottom's outline (the long enredo skirt's), grown g: extras hanging below the waist grow from it */
export const bottomEnvelope = (g: number): Part =>
  squashed(tube('envelope', [[0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0]], [0.176 + g, 0.2 + g, 0.222 + g, 0.252 + g], 0), [0, 0.55, 0], [1, 0, 0], 0.9)

/** the torso a top covers (chest, belly, shoulders), grown g, as one part (to grow extras from) */
export const torsoUnion = (g: number): Part => unionOf('torso', [CHEST(g), BELLY(g), ...shoulders(g)])

/** a baked part or skin: its skinned pieces, its fringes, and bones of its own after BONES (a cape's) */
export interface Fragment {
  pieces: Piece[]
  fringes: Fringe[]
  extraBones: BoneDef[]
}

/** a bone of a part's own (a cape's, a skirt's, a hat ribbon's) and how it moves: its rotation (XYZ Euler, rad, in
 * the bone's rest frame, as ../humano/pose.ts's) at time `t` (s) of the clip being played, with the stride worn */
export interface PartBone {
  def: BoneDef
  move(t: number, clip: HumanoClip, stride: number): Euler3
}

/** a wardrobe part: how it's built (Node-safe; its paint is in ./paint) and what it declares to the contract */
export interface PartDef {
  /** unique, '<from>.<name>' */
  key: string
  slot: Slot
  /** shown on the Vestidor */
  name: string
  /** the character it was ported from */
  from: string
  /** its default colours */
  colors: Colors
  /** tops and dresses: where bare arms start (Kit.bareArms' `sleeve`), null for sleeveless */
  sleeve?: number | null
  /** bottoms and dresses: where bare legs start (Kit.bareLegs' `hem`) */
  legsFrom?: number
  /** bottoms and dresses: stride in the walk (a long skirt ~0.66) */
  stride?: number
  /** shoes: how far up the leg it covers (a boot's top); bare leg skin stops there */
  covers?: number
  /** how many of its colours its paint really swaps in, in order (the Vestidor shows only these) */
  tints: 1 | 2 | 3 | 4
  /** what each colour is on this part ('barro', 'listón'), shown on its swatches; else principal, segundo… */
  labels?: string[]
  /** bottoms and dresses: pieces outside the shared outline (a sash's knot, a bow) that any extra must also go over, as parts grown g */
  clear?: (g: number) => Part[]
  /** bones of its own, their parents in BONES; its pieces may be skinned to them (Kit.rigid on the bone's name) */
  bones?: PartBone[]
  /** add its pieces to K (all rigid on 'head' for a mask); an extra grows from `fit`, the one for the lower it's worn
   * over (DEFAULT_FIT when that carries nothing outside the shared outline) */
  build(K: Kit, fit?: Fit): void
}
