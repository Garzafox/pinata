// PROTOTYPE — a screen-door hand-over between a landmark's two levels (the park's near and far versions): each material
// keeps the pixels on its side of a shared threshold, `uLod` (0 = all far … 1 = all near), with the same per-pixel
// noise, so while it runs the two together cover every pixel exactly once, and a level at 0 draws nothing. Added
// through onBeforeCompile ahead of the landmark effects (./fx/patch.ts keeps it as the material's own), with its own
// program key. `addSwap` is a second such door on the far side, handing the geometric far version to the baked impostor
// (./impostor.ts) once it's ready. `addSiteFade` is `addFade` with a threshold per site, for a landmark spread
// over sites (the chimneys, the gates).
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

/**
 * `addFade` with a threshold per site (a landmark spread over sites, ./sites.ts): the vertices carry their site in
 * `aSite` and `lods.value[site]` is that site's `uLod`, so each site hands over from near to far on its own distance,
 * dithered with the same per-pixel noise on both sides. One `lods` array serves the near and the far materials, and
 * every landmark's is as long (./sites.ts SITE_SLOTS: the program is made for its size, so they share it); the slots
 * after the sites stay 1, so what belongs to no site is kept near. Once per material, in place of `addFade`.
 */
export function addSiteFade(material: THREE.Material, lods: { value: number[] }, side: LodSide) {
  const m = material as Fadable
  if (m[FADED]) return
  Object.defineProperty(m, FADED, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  const n = lods.value.length
  const lod = 'uSiteLod[int(vSite + 0.5)]'
  const test = side === 'near' ? `fadeN >= ${lod}` : `fadeN < ${lod}`
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.uSiteLod = lods
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSite;\nflat varying float vSite;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSite = aSite;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSiteLod[${n}];\nflat varying float vSite;`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n{ float fadeN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (${test}) discard; }`,
      )
  }
  const k = `${key}|sitelod-${side}-${n}`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}

const SWAPPED = Symbol.for('edificios.swap')
type Swappable = THREE.Material & { [SWAPPED]?: true }

/**
 * A second screen door, for handing one far level to another (the geometric far version to the baked impostor once it's
 * ready): `swap` 0 all 'out' … 1 all 'in', on its own per-pixel noise (so it doesn't line up with the LOD's). Once per
 * material, after `addFade`.
 */
export function addSwap(material: THREE.Material, swap: { value: number }, side: 'in' | 'out') {
  const m = material as Swappable
  if (m[SWAPPED]) return
  Object.defineProperty(m, SWAPPED, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  const test = side === 'in' ? 'swapN >= uSwap' : 'swapN < uSwap'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.uSwap = swap
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSwap;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n{ float swapN = fract(52.9829189 * fract(dot(gl_FragCoord.yx + 13.0, vec2(0.06711056, 0.00583715)))); if (${test}) discard; }`,
      )
  }
  const k = `${key}|swap-${side}`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}
