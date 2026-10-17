// PROTOTYPE — paint for the Piñatero's parts (../parts/pinatero.ts): his own specs (../../gente/pinatero/paint.ts) with
// their main colours as settings.
import * as THREE from 'three'
import { type Materials, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { APRON, CONE, OLLA_SPEC, PANTS, SHIRT, SLEEVE, STRINGS } from '../../gente/pinatero/paint'
import { POCKET_Y } from '../parts/pinatero'
import { type ColorUniforms, plainFrom, withColors, withEdits } from './colors'
import type { PartLook } from './index'

/**
 * the pocket's wood, bristles and scissors in one draw (../parts/pinatero.ts `tinted`): the colour is the vertices', and
 * so is the roughness (`roughnessAt`, not `roughness`: the fragment shader's uniform has that name), through a varying
 * into three's own roughnessFactor (the material's `roughness` stays 1). The rest is what plainMaterial makes of them: no
 * metal, the room's light at 0.6
 */
function toolsMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap: null, envMapIntensity: 0.6 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roughnessAt;\nvarying float vRough;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = roughnessAt;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRough;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vRough;')
  }
  m.customProgramCacheKey = () => 'vestidor-tools'
  return m
}

export const PINATERO_LOOKS: Record<string, PartLook> = {
  'pinatero.estrella': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const olla = withColors('estrella', { ...OLLA_SPEC, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }, [
        ['vec3(0.98, 0.76, 0.26)', 'uPrimary'],
        ['vec3(1.0, 0.45, 0.52)', 'uSecondary'],
        ['vec3(0.2, 0.11, 0.06)', 'uAccent'],
      ], u)
      const mats: Materials = {
        olla: paintMaterial(olla, env),
        cone: paintMaterial(CONE, env),
        streamer: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }),
      }
      return { mats, eyes }
    },
  },
  'pinatero.camisa': {
    paint(env, u) {
      const swap: [string, keyof ColorUniforms][] = [
        ['vec3(0.86, 0.26, 0.2)', 'uPrimary'],
        ['vec3(0.96, 0.92, 0.84)', 'uSecondary'],
        ['vec3(0.16, 0.2, 0.42)', 'uAccent'],
        ['vec3(0.8, 0.22, 0.17)', 'uPrimary'],
      ]
      return { mats: { shirt: paintMaterial(withColors('camisa', SHIRT, swap, u), env), sleeve: paintMaterial(withColors('camisa sleeve', SLEEVE, swap, u), env) }, eyes: null }
    },
  },
  'pinatero.pantalon': {
    paint(env, u) {
      const spec = withColors('pantalon', PANTS, [
        ['vec3(0.19, 0.24, 0.42)', 'uPrimary'],
        ['vec3(0.36, 0.44, 0.64)', 'uSecondary'],
      ], u)
      return { mats: { pants: paintMaterial(spec, env) }, eyes: null }
    },
  },
  'pinatero.mandil': {
    paint(env, u) {
      // the pocket sits higher on the bib than on the Piñatero's own apron (the ties go round above every bottom)
      const moved = withEdits('mandil pocket', APRON, [['sdBox2(vec2(p.y - 1.0, p.z + 0.035)', `sdBox2(vec2(p.y - ${POCKET_Y.toFixed(3)}, p.z + 0.035)`]])
      const apron = withColors('mandil', moved, [
        ['vec3(0.86, 0.8, 0.66)', 'uPrimary'],
        ['vec3(0.62, 0.2, 0.16)', 'uSecondary'],
        ['vec3(1.0, 0.25, 0.56)', 'uAccent'],
      ], u)
      return {
        mats: {
          apron: paintMaterial(apron, env),
          strings: paintMaterial(withColors('mandil strings', STRINGS, [['vec3(0.74, 0.3, 0.2)', 'uSecondary']], u), env),
          tools: toolsMaterial(),
          ferrule: plainMaterial('#c9c9c4', 0.3, 0.9, env, 1),
        },
        eyes: null,
      }
    },
  },
  'pinatero.huaraches': {
    paint(_env, u) {
      return { mats: { sole: plainFrom('huaraches sole', u, 'uPrimary', 0.7) }, eyes: null }
    },
  },
}
