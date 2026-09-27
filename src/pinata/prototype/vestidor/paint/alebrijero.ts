// PROTOTYPE — paint for the Alebrijero's parts (../parts/alebrijero.ts): his own specs (../../gente/alebrijero/paint.ts)
// with their main colours as settings. The mask's colours are his PALETTE's constants, used by name across the mask,
// horns, topper, fins, rims and eyes in different roles, so a colour follows its constant everywhere (the orange ground
// is orange on the topper's curl and the eyelids too): ORANGE, TURQ, YEL and, for the fourth, WHT (his MAG is only the
// carving's, a prop left out). BLK stays, the lines and pits; so do the eye whites and the fangs' bone.
import * as THREE from 'three'
import { type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { eyeSpec, fin, horn, mask, pants, rim, shirt, sleeve, topper } from '../../gente/alebrijero/paint'
import { type ColorUniforms, withColors, withEdits } from './colors'
import type { PartLook } from './index'

/** his palette's four settable constants, their literals and the uniform each becomes */
const PALETTE_SWAP: [string, string, keyof ColorUniforms][] = [
  ['ORANGE', 'vec3(0.95, 0.4, 0.1)', 'uPrimary'],
  ['TURQ', 'vec3(0.07, 0.64, 0.63)', 'uSecondary'],
  ['YEL', 'vec3(0.99, 0.77, 0.16)', 'uAccent'],
  ['WHT', 'vec3(0.97, 0.94, 0.86)', 'uFourth'],
]

/**
 * `spec` with the palette's constants as settings: a global const can't be set from a uniform, so each declaration
 * becomes a #define first, then its literal the uniform (every use by name, `hornLike`'s arguments too, follows)
 */
function palette(name: string, spec: PaintSpec, u: ColorUniforms): PaintSpec {
  const defined = withEdits(name, spec, PALETTE_SWAP.map(([k, lit]) => [`const vec3 ${k} = ${lit};`, `#define ${k} ${lit}`]))
  return withColors(name, defined, PALETTE_SWAP.map(([, lit, uni]) => [lit, uni]), u)
}

/** the plaid's four stripes: the ground, the navy bars, the two thin threads */
const PLAID_SWAP: [string, keyof ColorUniforms][] = [
  ['vec3(0.23, 0.44, 0.72)', 'uPrimary'],
  ['vec3(0.08, 0.13, 0.3)', 'uSecondary'],
  ['vec3(0.97, 0.88, 0.5)', 'uAccent'],
  ['vec3(0.9, 0.25, 0.2)', 'uFourth'],
]

export const ALEBRIJERO_LOOKS: Record<string, PartLook> = {
  'alebrijero.alebrije': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const P = (name: string, spec: PaintSpec) => paintMaterial(palette(name, spec, u), env)
      return {
        mats: {
          mask: P('alebrije', mask),
          eye: P('alebrije eye', eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink })),
          rim: P('alebrije rim', rim),
          fang: plainMaterial('#f5efe0', 0.5),
          horn: P('alebrije horn', horn),
          fin: P('alebrije fin', fin),
          topper: P('alebrije topper', topper),
        },
        eyes,
      }
    },
  },
  'alebrijero.camisa': {
    paint(env, u) {
      return { mats: { shirt: paintMaterial(withColors('camisa de cuadros', shirt, PLAID_SWAP, u), env), sleeve: paintMaterial(withColors('camisa de cuadros sleeve', sleeve, PLAID_SWAP, u), env) }, eyes: null }
    },
  },
  'alebrijero.pantalon': {
    paint(env, u) {
      return { mats: { pants: paintMaterial(withColors('pantalón de trabajo', pants, [['vec3(0.37, 0.26, 0.18)', 'uPrimary']], u), env) }, eyes: null }
    },
  },
}
