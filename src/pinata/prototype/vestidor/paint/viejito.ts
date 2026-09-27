// PROTOTYPE — paint for the Viejito's parts (../parts/viejito.ts): his own specs (../../gente/viejito/paint.ts) with
// their main colours as settings. The mask has four: its pink wood (the eyelids' too), the hat's straw, the hat band
// and the band's zigzag; the cheeks' rose, the grin, brows, teeth and eyeballs keep their own, and the ribbons their
// colours, baked into their vertices. The trousers have four: the manta, two of the embroidered flowers and the red
// edging (the third flower's green stays). The sarape has four: the first four of its six Saltillo stripes (the blue
// and purple stay).
import * as THREE from 'three'
import { type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { BROW, HAT_SPEC, MASK, PANTS, PINK, SARAPE_SPEC, eyeSpec, vec3 } from '../../gente/viejito/paint'
import { withColors } from './colors'
import type { PartLook } from './index'

/** the mask's pink wood as its paint has it: `vec3(PINK)` is the colour's linear value, 'vec3(0.9301, 0.6240, 0.5271)' */
const WOOD = vec3(PINK)

export const VIEJITO_LOOKS: Record<string, PartLook> = {
  'viejito.viejito': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const mask = withColors('viejito', MASK, [[WOOD, 'uPrimary']], u)
      // the heavy lids that squint and blink over each eye are the mask's pink wood too
      const eye = withColors('viejito eye', eyeSpec({ uLook: { value: eyes.look }, uBlink: eyes.blink }), [[WOOD, 'uPrimary']], u)
      const hat = withColors('viejito hat', HAT_SPEC, [
        ['vec3(0.93, 0.8, 0.5)', 'uSecondary'],
        ['vec3(0.86, 0.16, 0.45)', 'uAccent'],
        ['vec3(0.15, 0.6, 0.3)', 'uFourth'],
      ], u)
      return {
        mats: {
          mask: paintMaterial(mask, env),
          eye: paintMaterial(eye, env),
          tooth: plainMaterial('#f7f2e6', 0.45),
          brow: paintMaterial(BROW, env),
          hat: paintMaterial(hat, env),
          ribbon: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, envMap: env, envMapIntensity: 0.6 }),
        },
        eyes,
      }
    },
  },
  'viejito.calzon': {
    paint(env, u) {
      return {
        mats: {
          pants: paintMaterial(withColors('calzón', PANTS, [
            ['vec3(0.95, 0.93, 0.87)', 'uPrimary'],
            ['vec3(0.93, 0.33, 0.6)', 'uSecondary'],
            ['vec3(0.2, 0.45, 0.85)', 'uAccent'],
            ['vec3(0.8, 0.14, 0.2)', 'uFourth'],
          ], u), env),
        },
        eyes: null,
      }
    },
  },
  'viejito.sarape': {
    paint(env, u) {
      return {
        mats: {
          sarape: paintMaterial(withColors('sarape', SARAPE_SPEC, [
            ['vec3(0.84, 0.13, 0.33)', 'uPrimary'],
            ['vec3(0.95, 0.6, 0.1)', 'uSecondary'],
            ['vec3(0.98, 0.83, 0.2)', 'uAccent'],
            ['vec3(0.14, 0.55, 0.36)', 'uFourth'],
          ], u), env),
        },
        eyes: null,
      }
    },
  },
}
