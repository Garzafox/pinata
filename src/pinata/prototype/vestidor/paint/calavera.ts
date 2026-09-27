// PROTOTYPE — paint for the Calavera's parts (../parts/calavera.ts): her own specs (../../gente/calavera/paint.ts) with
// their main colours as settings. The skull has four: its sugar, the plum in the carved nose and sockets, the pink icing
// and the turquoise; the crown's flowers, leaves and petals, the foil heart and the braids' bows keep their own. The
// dress has four, the same in each of its specs: PURPLE, PINK, ORANGE and TURQ (the sash's yellow thread stays).
import * as THREE from 'three'
import { type PaintSpec, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { BODICE_SPEC, COLLAR_SPEC, HAIR_SPEC, ORANGE, PINK, PURPLE, SASH_SPEC, SKIRT_SPEC, SLEEVE_SPEC, SUGAR_SPEC, TURQ, eyeSpec, icing } from '../../gente/calavera/paint'
import { type ColorUniforms, plainFrom, withColors } from './colors'
import type { PartLook } from './index'

const SUGAR = 'vec3(0.985, 0.965, 0.935)'

export const CALAVERA_LOOKS: Record<string, PartLook> = {
  'calavera.calavera': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const mask = withColors('calavera', SUGAR_SPEC, [
        [SUGAR, 'uPrimary'],
        ['vec3(0.42, 0.14, 0.3)', 'uSecondary'],
      ], u)
      // the eyelid that blinks down over each eye is the skull's sugar too
      const eye = withColors('calavera eye', eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink }), [[SUGAR, 'uPrimary']], u)
      return {
        mats: {
          mask: paintMaterial(mask, env),
          eye: paintMaterial(eye, env),
          icingPink: paintMaterial(withColors('calavera icing', icing('vec3(0.95, 0.33, 0.6)'), [['vec3(0.95, 0.33, 0.6)', 'uAccent']], u), env),
          icingTurq: paintMaterial(withColors('calavera icing 2', icing('vec3(0.12, 0.7, 0.72)'), [['vec3(0.12, 0.7, 0.72)', 'uFourth']], u), env),
          foil: new THREE.MeshPhysicalMaterial({ color: '#e8b53a', metalness: 1, roughness: 0.28, envMap: env, envMapIntensity: 1.3 }),
          flower: plainMaterial('#f57c00', 0.7),
          leaf: plainMaterial('#3f8a36', 0.5),
          hair: paintMaterial(HAIR_SPEC, env),
          ribbon: plainMaterial('#f25c9c', 0.5),
        },
        eyes,
      }
    },
  },
  'calavera.vestido': {
    paint(env, u) {
      // each spec swaps only the dress colours it has (a literal asked for and not found is a miss)
      const dress = (name: string, spec: PaintSpec, swap: [string, keyof ColorUniforms][]) => paintMaterial(withColors(name, spec, swap, u), env)
      const skirt = dress('vestido skirt', SKIRT_SPEC, [
        [PURPLE, 'uPrimary'],
        [PINK, 'uSecondary'],
        [ORANGE, 'uAccent'],
        [TURQ, 'uFourth'],
      ])
      skirt.side = THREE.DoubleSide
      return {
        mats: {
          bodice: dress('vestido bodice', BODICE_SPEC, [
            [PURPLE, 'uPrimary'],
            [PINK, 'uSecondary'],
            [ORANGE, 'uAccent'],
            [TURQ, 'uFourth'],
          ]),
          sleeve: dress('vestido sleeve', SLEEVE_SPEC, [
            [PURPLE, 'uPrimary'],
            [PINK, 'uSecondary'],
            [TURQ, 'uFourth'],
          ]),
          skirt,
          sash: dress('vestido sash', SASH_SPEC, [
            [PINK, 'uSecondary'],
            [ORANGE, 'uAccent'],
          ]),
          collar: Object.assign(dress('vestido collar', COLLAR_SPEC, [
            [PINK, 'uSecondary'],
            [TURQ, 'uFourth'],
          ]), { side: THREE.DoubleSide }),
        },
        eyes: null,
      }
    },
  },
  'calavera.zapatos': {
    paint(_env, u) {
      // her shoes are a glossy physical black; here a plain one, so their colour can be set
      return { mats: { shoe: plainFrom('zapatos', u, 'uPrimary', 0.35) }, eyes: null }
    },
  },
}
