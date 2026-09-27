// PROTOTYPE — paint for the Curandera's parts (../parts/curandera.ts): her own specs (../../gente/curandera/paint.ts)
// with their main colours as settings. The sun mask has four: its clay (and the moon's), the paint in their incisions,
// the turquoise inlay, the braid ribbon.
import * as THREE from 'three'
import { type PaintedEyes, paintMaterial } from '../../humano/paint'
import { BLOUSE, FAJA, HAIR, MASK, MOON, REBOZO, SKIRT, SLEEVE } from '../../gente/curandera/paint'
import { type ColorUniforms, plainFrom, withColors } from './colors'
import type { PartLook } from './index'

const RED = 'vec3(0.72, 0.1, 0.14)'
/** the mask's turquoise inlay (irises and brow sun): see MASK's `paint` in ../../gente/curandera/paint.ts */
const TURQUOISE = 'vec3(0.2, 0.78, 0.74)'
/** the barro negro, on the mask and the moon */
const CLAY = 'vec3(0.3, 0.3, 0.32)'

export const CURANDERA_LOOKS: Record<string, PartLook> = {
  'curandera.sol': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const maskSpec = { ...MASK, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }
      const mask = withColors('sol', maskSpec, [
        [CLAY, 'uPrimary'],
        ['vec3(0.055, 0.052, 0.05)', 'uSecondary'],
        [TURQUOISE, 'uAccent'],
      ], u)
      const moon = withColors('sol moon', MOON, [
        [CLAY, 'uPrimary'],
        ['vec3(0.055)', 'uSecondary'],
      ], u)
      return {
        mats: {
          mask: paintMaterial(mask, env),
          moon: paintMaterial(moon, env),
          hair: paintMaterial(HAIR, env),
          ribbon: plainFrom('sol ribbon', u, 'uFourth', 0.55),
        },
        eyes,
      }
    },
  },
  'curandera.blusa': {
    paint(env, u) {
      const swap: [string, keyof ColorUniforms][] = [
        ['vec3(0.97, 0.96, 0.93)', 'uPrimary'],
        [RED, 'uSecondary'],
      ]
      return { mats: { blouse: paintMaterial(withColors('blusa', BLOUSE, swap, u), env), sleeve: paintMaterial(withColors('blusa sleeve', SLEEVE, swap, u), env) }, eyes: null }
    },
  },
  'curandera.enredo': {
    paint(env, u) {
      return {
        mats: {
          skirt: paintMaterial(withColors('enredo', SKIRT, [['vec3(0.13, 0.17, 0.38)', 'uPrimary']], u), env),
          faja: paintMaterial(withColors('faja', FAJA, [['vec3(0.72, 0.12, 0.14)', 'uSecondary'], ['vec3(0.97, 0.78, 0.25)', 'uAccent']], u), env),
        },
        eyes: null,
      }
    },
  },
  'curandera.rebozo': {
    paint(env, u) {
      return {
        mats: {
          rebozo: paintMaterial(withColors('rebozo', REBOZO, [
            ['vec3(0.78, 0.16, 0.44)', 'uPrimary'],
            ['vec3(0.97, 0.66, 0.8)', 'uSecondary'],
            ['vec3(0.42, 0.06, 0.22)', 'uAccent'],
          ], u), env),
        },
        eyes: null,
      }
    },
  },
}
