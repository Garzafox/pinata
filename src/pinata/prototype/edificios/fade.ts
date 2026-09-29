// PROTOTYPE — a screen-door hand-over between a landmark's two levels (the park's near and far versions): each material
// keeps the pixels on its side of a shared threshold, `uLod` (0 = all far … 1 = all near), with the same per-pixel
// noise, so while it runs the two together cover every pixel exactly once, and a level at 0 draws nothing. Added
// through onBeforeCompile ahead of the landmark effects (./fx/patch.ts keeps it as the material's own), with its own
// program key.
import type * as THREE from 'three'

export type LodSide = 'near' | 'far'

const FADED = Symbol.for('edificios.fade')
type Fadable = THREE.Material & { [FADED]?: true }

/** keeps a material's pixels on its side of `lod` (see the header); once per material */
export function addFade(material: THREE.Material, lod: { value: number }, side: LodSide) {
  const m = material as Fadable
  if (m[FADED]) return
  Object.defineProperty(m, FADED, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  const test = side === 'near' ? 'fadeN >= uLod' : 'fadeN < uLod'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.uLod = lod
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLod;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n{ float fadeN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (${test}) discard; }`,
      )
  }
  const k = `${key}|lod-${side}`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}
