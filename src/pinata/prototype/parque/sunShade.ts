// PROTOTYPE — the buildings' painted shadows: the sun's view of the buildings alone (the park's prisms and chimneys, and
// each landmark as drawn), a depth map redrawn only when the sun or the view moves on, so every building's shadow lies
// on the ground and on the buildings from any height, where the real shadow map covers only a 60 m patch round the
// gardener (and the trees' painted shadows, groundMap.ts' crown map, are the trees' alone).
//
//   casters   meshes on layer SUN_CASTERS (`castSun`), drawn depth only (both faces) by an orthographic camera along
//             the key light, into a DEPTH16 map (plus the R8 colour a render target must have): 2048² on desktop,
//             1024² on phones (12 / 3 MB). The square it covers follows the view: ~4× the camera's height across
//             (300–1800 m), centred a little ahead of the camera toward where it looks, moved on in steps of a
//             sixteenth of it (so it's steady between steps: no crawl), snapped to its own texels.
//   receivers the park's ground (groundMaterial.ts: folded into its painted shadows) and any Lambert or Standard
//             material given `addSunShade` (the landmarks, the park's buildings): the key light's direct light takes
//             the darker of three's real shadow and the painted (to a cool shade, as the ground's painted shadows).
//             Two by two samples with a bilinear blend (a texel's soft edge), a normal offset and a depth bias against
//             self-shadowing, faded over the square's last 6%; inside the real shadow patch the painted give way to the
//             real ones (2–8 m in from its edge), where the same buildings cast real shadows.
//   uniforms  SUN_SHADE, one set shared by every receiver, written by <BuildingShadows> (sunShadows.tsx) each frame;
//             with none mounted (the edificios stage) it's off and the receivers draw exactly as before.
import * as THREE from 'three'

/** the layer the buildings' shadow casters are on */
export const SUN_CASTERS = 11

/** puts a caster on the sun's layer (as a mesh's onUpdate, or on an object made by hand) */
export const castSun = (o: THREE.Object3D) => void o.layers.enable(SUN_CASTERS)

// The casters' map is redrawn when the sun or the view moves on, and when what the casters draw has changed: whoever
// changes it (a landmark showing or hiding a level or a site, a version mounted or dropped; the park's prisms mounting)
// calls `markSunShade`, and <BuildingShadows> reads and clears the flag once a frame. The pass is depth only and ignores a
// fade's dither, so nothing between a fade's ends changes the map.
let dirty = true

/** what the casters draw has changed: the next frame draws the map again */
export const markSunShade = () => void (dirty = true)

/** whether it has since the last call (and clears it) */
export function takeSunShadeDirty() {
  const was = dirty
  dirty = false
  return was
}

/** a map standing in until the first draw (and with none mounted): depth 1 everywhere, nothing in shadow */
export const SHADE_EMPTY = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
SHADE_EMPTY.needsUpdate = true

export const SUN_SHADE = {
  uShadeMap: { value: SHADE_EMPTY as THREE.Texture },
  /** world → the map's uv and depth (0–1) */
  uShadeMat: { value: new THREE.Matrix4() },
  /** a texel on the ground (m), the depth's range (m), the map's px, on (0/1) */
  uShadeInfo: { value: new THREE.Vector4(1, 1, 1, 0) },
  /** toward the key light (world), and how strong its painted shadows are (0–1: gone as it sets, half by night) */
  uShadeKey: { value: new THREE.Vector3(0, 1, 0) },
  uShadePaint: { value: 0 },
  /** the key light's real shadow patch: its shadow matrix, its half-size (m), whether it's drawn (0/1) */
  uShadeReal: { value: new THREE.Matrix4() },
  uShadeRealInfo: { value: new THREE.Vector2(30, 0) },
}

/** the cool shade the painted shadows take the key light's direct light to (the ground's PARK_SHADE) */
export const SHADE_RGB = 'vec3(0.02, 0.035, 0.08)'

/** the uniforms and `parkBuildingShade(W, N)`: the buildings' painted shadow at a world point with its world normal
 *  (0–1), handed over to the real shadows inside their patch; explicit LOD only (safe in branches) */
export const SUN_SHADE_GLSL = /* glsl */ `
  uniform sampler2D uShadeMap;
  uniform mat4 uShadeMat;
  uniform vec4 uShadeInfo;
  uniform vec3 uShadeKey;
  uniform float uShadePaint;
  uniform mat4 uShadeReal;
  uniform vec2 uShadeRealInfo;
  float parkBuildingShade(vec3 W, vec3 N) {
    if (uShadeInfo.w < 0.5) return 0.0;
    float nl = clamp(dot(N, uShadeKey), 0.0, 1.0);
    // off the surface by a texel or so, more where the light grazes it
    vec3 P = W + N * uShadeInfo.x * (1.0 + 1.5 * (1.0 - nl));
    vec3 s = (uShadeMat * vec4(P, 1.0)).xyz;
    vec2 e = min(s.xy, 1.0 - s.xy);
    float edge = smoothstep(0.0, 0.06, min(e.x, e.y));
    if (edge <= 0.0 || s.z >= 1.0) return 0.0;
    float z = s.z - (0.3 + 0.5 * uShadeInfo.x) / uShadeInfo.y;
    vec2 t = s.xy * uShadeInfo.z - 0.5;
    vec2 f = fract(t);
    vec2 b = (floor(t) + 0.5) / uShadeInfo.z;
    float px = 1.0 / uShadeInfo.z;
    float o00 = step(textureLod(uShadeMap, b, 0.0).r, z);
    float o10 = step(textureLod(uShadeMap, b + vec2(px, 0.0), 0.0).r, z);
    float o01 = step(textureLod(uShadeMap, b + vec2(0.0, px), 0.0).r, z);
    float o11 = step(textureLod(uShadeMap, b + vec2(px), 0.0).r, z);
    float occ = mix(mix(o00, o10, f.x), mix(o01, o11, f.x), f.y) * edge;
    // inside the real shadow patch (in the light's frame, as its map is drawn) the real shadows take over
    if (uShadeRealInfo.y > 0.5) {
      vec4 r = uShadeReal * vec4(W, 1.0);
      vec3 ru = r.xyz / r.w;
      float d = min(min(ru.x, 1.0 - ru.x), min(ru.y, 1.0 - ru.y)) * 2.0 * uShadeRealInfo.x;
      occ *= 1.0 - smoothstep(2.0, 8.0, d) * step(0.0, ru.z) * step(ru.z, 1.0);
    }
    return occ;
  }
`

const SHADED = Symbol.for('parque.sunShade')
type Shadeable = THREE.Material & { [SHADED]?: true }

/** three's lights' loop with the key light taking the darker of its real shadow and the buildings' painted one;
 *  anchored on three 0.186's chunk (null if it changed: the material is left as it is) */
function keyLoop(): string | null {
  const c = THREE.ShaderChunk.lights_fragment_begin
  const at = c.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )')
  if (at < 0) return null
  let dir = c.slice(at)
  const info = 'getDirectionalLightInfo( directionalLight, directLight );'
  const shadow =
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;'
  const re = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
  for (const a of [info, shadow, re]) if (!dir.includes(a)) return null
  dir = dir
    .replace(info, `${info}\n\t\tshadeReal = 1.0;`)
    .replace(shadow, shadow.replace('directLight.color *=', 'shadeReal ='))
    .replace(re, `shadeKey( directLight, directionalLight.direction, shadeReal, normal );\n\t\t${re}`)
  return `float shadeReal = 1.0;\n${c.slice(0, at)}${dir}`
}

/**
 * The buildings' painted shadows on a built-in lit material (Lambert, Phong, Standard, Physical), on top of its own
 * onBeforeCompile; once per material. Put it on before the landmark effects (../edificios/fx patchFx keeps whatever
 * the material had as its own).
 */
export function addSunShade(material: THREE.Material) {
  const m = material as Shadeable
  if (m[SHADED]) return
  const loop = keyLoop()
  if (!loop) return
  Object.defineProperty(m, SHADED, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (!shader.fragmentShader.includes('#include <lights_fragment_begin>')) return
    Object.assign(shader.uniforms, SUN_SHADE)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShadeW;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 w = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
        w = batchingMatrix * w;
        #endif
        #ifdef USE_INSTANCING
        w = instanceMatrix * w;
        #endif
        vShadeW = (modelMatrix * w).xyz;
      }`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vShadeW;
        ${SUN_SHADE_GLSL}
        float shadeOcc = -1.0;
        void shadeKey(inout IncidentLight l, vec3 dir, float real, vec3 n) {
          vec3 key = normalize((viewMatrix * vec4(uShadeKey, 0.0)).xyz);
          if (uShadePaint > 0.0 && dot(dir, key) > 0.999) {
            if (shadeOcc < 0.0) shadeOcc = parkBuildingShade(vShadeW, inverseTransformDirection(n, viewMatrix));
            l.color *= min(vec3(real), mix(${SHADE_RGB}, vec3(1.0), 1.0 - uShadePaint * shadeOcc));
          } else l.color *= real;
        }`,
      )
      .replace('#include <lights_fragment_begin>', loop)
  }
  const k = `${key}|sun-shade`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}
