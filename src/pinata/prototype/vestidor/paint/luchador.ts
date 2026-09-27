// PROTOTYPE — paint for the Luchador's parts (../parts/luchador.ts): his own specs (../../gente/luchador/paint.ts) with
// their main colours as settings. The helmet is built smaller than his (MASK_SCALE), so its paint reads each position
// back in his frame first; his face behind the openings is the gardener's own skin.
import * as THREE from 'three'
import { type PaintedEyes, type PaintSpec, paintMaterial } from '../../humano/paint'
import { BLUE, BOOT, CAPE, CREST, FACE, GOLD, MASK, SHORTS, SKIN, SLEEVE, TEE, WHITE } from '../../gente/luchador/paint'
import { HEAD_PIVOT, MASK_SCALE } from '../parts/luchador'
import { type ColorUniforms, plainFrom, withColors, withEdits } from './colors'
import type { PartLook } from './index'

/** his helmet's frame: the scaled rest position `p0` mapped back to where it was on his own, bigger helmet */
const HEAD = `const vec3 HEAD = vec3(${HEAD_PIVOT.map((x) => x.toFixed(3)).join(', ')});`
const unscale = `vec3 p = HEAD + (p0 - HEAD) / ${MASK_SCALE};`
/** `spec` painted on the scaled helmet: its paint, and its bump and metal mask if it has them, read his frame */
function unscaled(name: string, spec: PaintSpec): PaintSpec {
  const open = (head: string, args: string) => [`${head}(vec3 p${args}) {`, `${head}(vec3 p0${args}) { ${unscale}`] as [string, string]
  const edit = (glsl: string, head: string, args: string) => withEdits(`${name} ${head}`, { paint: glsl }, [open(head, args)]).paint
  return {
    ...spec,
    paint: `${HEAD}\n${edit(spec.paint, 'vec4 paint', ', vec3 n')}`,
    bump: spec.bump && edit(spec.bump, 'float bump', ''),
    metalMask: spec.metalMask && edit(spec.metalMask, 'float metalMask', ''),
  }
}

/** the Vestidor's skin (skinMaterial's #a06a45 in ./index.ts), for his face behind the mask */
const GARDENER_SKIN = 'vec3(0.627, 0.416, 0.271)'

export const LUCHADOR_LOOKS: Record<string, PartLook> = {
  'luchador.mascara': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const mask = withColors('mascara', unscaled('mascara', MASK), [
        [BLUE, 'uPrimary'],
        [GOLD, 'uSecondary'],
        [WHITE, 'uAccent'],
      ], u)
      // the crest has no blue: only its gold is a setting
      const crest = withColors('mascara crest', unscaled('mascara crest', CREST), [[GOLD, 'uSecondary']], u)
      const face = unscaled('mascara face', withEdits('mascara face', { ...FACE, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }, [[SKIN, GARDENER_SKIN]]))
      return { mats: { mask: paintMaterial(mask, env), face: paintMaterial(face, env), crest: paintMaterial(crest, env) }, eyes }
    },
  },
  'luchador.camiseta': {
    paint(env, u) {
      // white is the tee and the print's eyes, blue the print's face and the collar: one colour idea each
      const swap: [string, keyof ColorUniforms][] = [
        [WHITE, 'uPrimary'],
        [BLUE, 'uSecondary'],
        [GOLD, 'uAccent'],
      ]
      return { mats: { tee: paintMaterial(withColors('camiseta', TEE, swap, u), env), sleeve: paintMaterial(withColors('camiseta sleeve', SLEEVE, swap, u), env) }, eyes: null }
    },
  },
  'luchador.short': {
    paint(env, u) {
      const spec = withColors('short', SHORTS, [
        ['vec3(0.12, 0.3, 0.8)', 'uPrimary'],
        [GOLD, 'uSecondary'],
        [WHITE, 'uAccent'],
      ], u)
      return { mats: { shorts: paintMaterial(spec, env) }, eyes: null }
    },
  },
  'luchador.botas': {
    paint(env, u) {
      const spec = withColors('botas', BOOT, [
        ['vec3(0.84, 0.12, 0.13)', 'uPrimary'],
        [WHITE, 'uSecondary'],
      ], u)
      return { mats: { boot: paintMaterial(spec, env) }, eyes: null }
    },
  },
  'luchador.capa': {
    paint(env, u) {
      const spec = withColors('capa', CAPE, [
        ['vec3(0.86, 0.1, 0.12)', 'uPrimary'],
        [GOLD, 'uSecondary'],
      ], u)
      return { mats: { cape: paintMaterial(spec, env), tie: plainFrom('capa tie', u, 'uAccent', 0.42) }, eyes: null }
    },
  },
}
