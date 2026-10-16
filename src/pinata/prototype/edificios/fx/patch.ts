// PROTOTYPE — the landmark effects put together: `createFxRig` builds, for one building, the schedule texture
// (./assemble), the plaza lamps (./lamps) and the uniforms, and the paper map (./map) and gears (./gears) when an intro
// first asks for them; `patchFx`
// injects the assembly (vertex) and night (fragment) effects into any built-in lit material (Lambert, Phong, Standard,
// Physical) through onBeforeCompile, on top of a variant's own onBeforeCompile; `rig.depthFor(material)` is the
// matching customDepthMaterial, so the shadows follow the animation.
//
// For a custom ShaderMaterial, include the chunks yourself (FX_CHUNKS) and merge `fxUniforms(rig)` into its uniforms:
//   vertex:   FX_CHUNKS.vertexPars at the top; FX_CHUNKS.vertexNormal where `vec3 objectNormal` is set (it turns it);
//             FX_CHUNKS.vertexPosition where `vec3 transformed` (object space) is set and `position` is in scope, before
//             projecting (it moves it)
//   fragment: FX_CHUNKS.fragmentPars(rig) at the top; then `emissive += fxNight(albedo, worldNormal);` before output
//   shadows:  give the mesh `customDepthMaterial = rig.depthFor(material)`
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import type { FxVariantOptions } from '../types'
import { ASSEMBLE_NORMAL, ASSEMBLE_PARS, ASSEMBLE_POSITION, type Schedule, schedule, supportedStages } from './assemble'
import { gearMesh } from './gears'
import { type Lamps, lamps } from './lamps'
import { mapMesh, mapTexture } from './map'
import { NIGHT_EMISSIVE, NIGHT_VERTEX, NIGHT_VERTEX_PARS, nightFragmentPars } from './night'
import { type FxSource, LIGHT } from './plan'

export interface FxUniforms {
  uFxSched: { value: THREE.DataTexture }
  /** seconds into the intro */
  uFxT: { value: number }
  /** 0 at rest, 1 rise, 2 pop-up */
  uFxMode: { value: number }
  uFxLamps: { value: THREE.DataTexture }
  uFxLampGrid: { value: THREE.Vector4 }
  uFxFront: { value: THREE.Vector2 }
  /** where the building's own frame sits in the world (the stage's: the world's origin; the park moves it) */
  uFxOrigin: { value: THREE.Vector3 }
}

export interface FxRig {
  schedule: Schedule
  uniforms: FxUniforms
  roles: { glass: number; accent: number }
  /** the paper map (shown during an intro). Built on first read, never after `dispose`: only an intro shows it, so the
   *  park, which leaves intros out, never pays for its 2048² canvases */
  readonly map: THREE.Mesh
  /** the rise's gears. Built on first read like `map`, never after `dispose` */
  readonly gears: THREE.InstancedMesh
  lamps: Lamps
  /** the depth material that follows the animation, for a mesh's customDepthMaterial */
  depthFor: (material: THREE.Material) => THREE.Material
  dispose: () => void
}

const VERTEX_PARS = /* glsl */ `
attribute float aPart;
attribute float aRole;
${ASSEMBLE_PARS}
`

/** the GLSL for custom ShaderMaterials (see the header) */
export const FX_CHUNKS = {
  vertexPars: VERTEX_PARS + NIGHT_VERTEX_PARS,
  vertexNormal: ASSEMBLE_NORMAL,
  vertexPosition: NIGHT_VERTEX + ASSEMBLE_POSITION,
  fragmentPars: (rig: FxRig) => nightFragmentPars(rig.roles),
}

/** the uniforms a custom ShaderMaterial needs (the rig's and the sky's, by reference) */
export function fxUniforms(rig: FxRig) {
  return { ...rig.uniforms, ...CIELO.uniforms }
}

/** a material's handle on its current rig: its uniforms read through it, so re-patching (a new rig for the same
 *  materials, React's double effects) needs no recompile */
interface Link {
  rig: FxRig
}

/** uniforms whose values are read from whatever rig the link holds now */
function linkedUniforms(link: Link) {
  const u = {} as Record<keyof FxUniforms, { value: unknown }>
  for (const k of Object.keys(link.rig.uniforms) as (keyof FxUniforms)[]) u[k] = { get value() { return link.rig.uniforms[k].value } }
  return u
}

function inject(shader: THREE.WebGLProgramParametersWithUniforms, link: Link, night: boolean) {
  const rig = link.rig
  Object.assign(shader.uniforms, linkedUniforms(link))
  if (night) Object.assign(shader.uniforms, CIELO.uniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}${night ? NIGHT_VERTEX_PARS : ''}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${ASSEMBLE_NORMAL}`)
    .replace('#include <project_vertex>', `${night ? NIGHT_VERTEX : ''}${ASSEMBLE_POSITION}\n#include <project_vertex>`)
  if (night)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${nightFragmentPars(rig.roles)}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${NIGHT_EMISSIVE}`)
}

/** what patchFx keeps on a material: the variant's own onBeforeCompile and cache key, and its link to the rig. Kept on
 *  the material itself under a global symbol (not in a module-level map, and not in userData, which clone() copies
 *  and JSON can't hold), so a hot reload of this module finds a material it already wrapped and re-wraps the original
 *  instead of wrapping its own wrapper (which would inject everything twice: `'aPart' : redefinition`) */
interface Patched {
  compile: THREE.Material['onBeforeCompile']
  key: string
  link: Link
  /** the module load that wrapped it */
  epoch: string
}
const PATCHED = Symbol.for('edificios.fx.patched')
/** this module load: a hot reload gets a new one, so its materials re-wrap and recompile with the new code */
const EPOCH = Math.random().toString(36).slice(2, 8)
type Patchable = THREE.Material & { [PATCHED]?: Patched }

/**
 * Adds the assembly and the night to a built-in lit material (keeps the variant's own onBeforeCompile). Patching the
 * same material again for another rig replaces the first; patching it again for the same rig does nothing (also
 * across hot reloads). Every mesh drawn with it must carry aPart / aRole (an untagged one can be given aPart = −1:
 * see `tagRest`).
 */
export function patchFx(material: THREE.Material, rig: FxRig) {
  const mat = material as Patchable
  const had = mat[PATCHED]
  if (had) {
    const same = had.epoch === EPOCH && had.link.rig.roles.glass === rig.roles.glass && had.link.rig.roles.accent === rig.roles.accent
    had.link.rig = rig
    if (same) return
  }
  const link: Link = had?.link ?? { rig }
  let orig = had
  if (!orig) {
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? compile.toString() : material.customProgramCacheKey()
    orig = { compile, key, link, epoch: EPOCH }
  }
  const o = { compile: orig.compile, key: orig.key, link, epoch: EPOCH }
  Object.defineProperty(mat, PATCHED, { value: o, configurable: true, enumerable: false, writable: true })
  material.onBeforeCompile = function (shader, renderer) {
    o.compile.call(this, shader, renderer)
    inject(shader, link, true)
  }
  const key = `${o.key}|fx-${EPOCH}-${rig.roles.glass}-${rig.roles.accent}`
  material.customProgramCacheKey = () => key
  material.needsUpdate = true
}

/** marks every vertex of an untagged geometry as belonging to no part (it stays put and unlit when its material is patched) */
export function tagRest(geometry: THREE.BufferGeometry) {
  const n = geometry.attributes.position!.count
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(-1), 1))
  geometry.setAttribute('aRole', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
}

/** the effects for one building, from its tagged geometries and its source (./buildings), with the variant's own
 *  options (types.ts BuildingVariant.fx: `lamps: false` drops the shared plaza lamps) */
export function createFxRig(geometries: THREE.BufferGeometry[], source: FxSource, options: FxVariantOptions = {}): FxRig {
  const s = schedule(geometries, source)
  const stages = supportedStages(s.bounds, source)
  const stage = (p: number) => stages[p] ?? -1
  const lit = (p: number) => s.lights[p]?.light
  const lampSet = lamps(
    geometries,
    s,
    (p) => lit(p) === LIGHT.GROUND,
    (p) => lit(p) !== LIGHT.GROUND && (s.bounds[p]?.max.y ?? 0) > 0.6,
    source.lamps !== false && options.lamps !== false,
  )
  const uniforms: FxUniforms = {
    uFxSched: { value: s.texture },
    uFxT: { value: 0 },
    uFxMode: { value: 0 },
    uFxLamps: { value: lampSet.texture },
    uFxLampGrid: { value: lampSet.grid },
    uFxFront: { value: new THREE.Vector2(...(source.front ?? [0, 1])) },
    uFxOrigin: { value: new THREE.Vector3() },
  }
  const plan = { cx: s.center.x, cz: s.center.y, side: 2 * (s.radius + 25) }
  // built on first use (only the stage's FxLayer reads them): the park makes a rig for every landmark and never shows either
  let mapTex: THREE.Texture | null = null
  let map: THREE.Mesh | null = null
  let gears: THREE.InstancedMesh | null = null
  let disposed = false
  const roles = { glass: source.roles.indexOf('glass'), accent: source.roles.indexOf('accent') }
  const depth = new Map<THREE.Material, THREE.MeshDepthMaterial>()
  const rig: FxRig = {
    schedule: s,
    uniforms,
    roles,
    get map() {
      if (!map) {
        // a stray read (window.__fx.rig) after dispose would build a 2048² canvas that nothing frees
        if (disposed) throw new Error('fx rig: map read after dispose')
        mapTex = mapTexture(geometries, (p) => stage(p) === 0, plan)
        map = mapMesh(mapTex, plan)
        map.userData.perf = 'fx'
      }
      return map
    },
    get gears() {
      if (!gears) {
        if (disposed) throw new Error('fx rig: gears read after dispose')
        gears = gearMesh(s, uniforms)
      }
      return gears
    },
    lamps: lampSet,
    depthFor: (m) => {
      let d = depth.get(m)
      if (!d) {
        d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
        d.onBeforeCompile = (shader) => inject(shader, { rig }, false)
        d.customProgramCacheKey = () => `edificios-fx-depth-${EPOCH}`
        depth.set(m, d)
      }
      return d
    },
    dispose: () => {
      disposed = true
      s.texture.dispose()
      mapTex?.dispose()
      if (map) {
        map.geometry.dispose()
        ;(map.material as THREE.Material).dispose()
      }
      if (gears) {
        gears.geometry.dispose()
        ;(gears.material as THREE.Material).dispose()
        gears.dispose()
      }
      lampSet.dispose()
      for (const d of depth.values()) d.dispose()
    },
  }
  return rig
}
