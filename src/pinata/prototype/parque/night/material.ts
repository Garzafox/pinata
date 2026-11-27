// PROTOTYPE — the park's night light on any MeshStandardMaterial (spec: docs/superpowers/specs/
// 2026-10-11-park-night-lighting-design.md): NOCHE, a module-level uniform object (like ../../cielo/uniforms.ts CIELO),
// and withNoche(material), which adds after three's lights the painted light (the light map, ./noche.ts paintLights)
// less the real pool's share (./LightPool.tsx), and, on a material flagged userData.nocheRim (the trees), a cool moon
// rim. The world position and normal come from three's own viewMatrix and vViewPosition, so it's right for any camera
// (the portraits' too). A shader without three's lights_fragment_end is left as it is. catchAll walks a scene and puts
// the patch on every standard, Lambert and Phong material it hasn't seen: nocheCatcher (./NocheFrame.tsx) runs it before
// every render of the scene, so a material is patched before its first compile, and a precompile calls catchNoche on its
// group first (a compileAsync runs before the render that would have caught it). Also here, because the park imports this
// before anything compiles: gatePointLights, three's point loop skips RE_Direct for a light that adds nothing (the pool's
// slots at intensity 0 are 6 lights of full GGX on every lit pixel by day otherwise).
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms.ts'
import { CASCADE, COLOR, COLOR_STORY, LAMP_H, MAP_MAX, POOL, STRENGTH } from './noche.ts'

const POINT_BLOCK = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'
const SPOT_BLOCK = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'
const POINT_RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
const POINT_GATE = `if ( directLight.visible ) ${POINT_RE}`

/** three's point-light loop with `if ( directLight.visible )` before RE_Direct, in the point block only. Exact:
 * getPointLightInfo sets visible = (colour != 0), false at intensity 0 and past the light's distance. The blocks after it
 * (spot, directional, …) are untouched, so groundMaterial's keyLight and sunShade's keyLoop, which rewrite the directional
 * block and keep what comes before it, take the gate along. Idempotent; throws if three's chunk changed */
export function gatePointLights() {
  const c = THREE.ShaderChunk.lights_fragment_begin
  const a = c.indexOf(POINT_BLOCK)
  const b = c.indexOf(SPOT_BLOCK)
  if (a < 0 || b < 0 || b < a) throw new Error('three changed lights_fragment_begin: the point and spot lights\' blocks not found')
  const block = c.slice(a, b)
  if (block.includes(POINT_GATE)) return
  if (block.split(POINT_RE).length !== 2) throw new Error('three changed lights_fragment_begin: the point lights\' RE_Direct call not found exactly once')
  THREE.ShaderChunk.lights_fragment_begin = c.slice(0, a) + block.replace(POINT_RE, POINT_GATE) + c.slice(b)
}
gatePointLights()

const tex = (data: Uint8Array | Float32Array, format: THREE.PixelFormat, type: THREE.TextureDataType) => {
  const t = new THREE.DataTexture(data, 1, 1, format, type)
  t.needsUpdate = true
  return t
}
const BLANK = tex(new Uint8Array(4), THREE.RGBAFormat, THREE.UnsignedByteType)
const FLAT = tex(new Float32Array(1), THREE.RedFormat, THREE.FloatType)

export const NOCHE = {
  uniforms: {
    uNocheMap: { value: BLANK as THREE.Texture },
    uNocheRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uNocheHeight: { value: FLAT as THREE.Texture },
    uNocheHRect: { value: new THREE.Vector4(-1e5, -1e5, 2e5, 2e5) },
    /** toward the key light (the moon at night), world */
    uNocheMoon: { value: new THREE.Vector3(0, 1, 0) },
    /** the real pool: x, z, radius, weight (./LightPool.tsx); empty to start (a Vector4's w defaults to 1, and a slot of
     * weight 1 and radius 0 is 0/0 in nochePool, a NaN that max() turns into no night light at all) */
    uNochePool: { value: Array.from({ length: POOL }, () => new THREE.Vector4(0, 0, 0, 0)) },
    /** each channel's strength: path, edge, up, string */
    uNocheK: { value: new THREE.Vector4(STRENGTH.path, STRENGTH.edge, STRENGTH.up, STRENGTH.string) },
  },
}

type Rect = { x0: number; z0: number; w: number; h: number }
export function setNocheMap(texture: THREE.Texture, r: Rect) {
  NOCHE.uniforms.uNocheMap.value = texture
  NOCHE.uniforms.uNocheRect.value.set(r.x0, r.z0, r.w, r.h)
}
export function setNocheHeight(texture: THREE.Texture, r: Rect) {
  NOCHE.uniforms.uNocheHeight.value = texture
  NOCHE.uniforms.uNocheHRect.value.set(r.x0, r.z0, r.w, r.h)
}
export function clearNoche() {
  setNocheMap(BLANK, { x0: 0, z0: 0, w: 1, h: 1 })
  setNocheHeight(FLAT, { x0: -1e5, z0: -1e5, w: 2e5, h: 2e5 })
  for (const p of NOCHE.uniforms.uNochePool.value) p.set(0, 0, 0, 0)
  NOCHE.uniforms.uNocheK.value.set(STRENGTH.path, STRENGTH.edge, STRENGTH.up, STRENGTH.string)
}

/** a colour as GLSL, in three's working (linear) space, as THREE.Color holds it */
const vec3 = (hex: number, k = 1) => {
  const c = new THREE.Color(hex)
  return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`
}
const f = (x: number) => x.toFixed(4)

/** ./noche.ts in GLSL, line for line: nocheOn, nochePool; then noche(world position, world normal) → the painted light's
 * radiance and the string lights' crown glow, from one fetch of the map and one of the heights. Nothing is lit below
 * CASCADE.start (a light's `on` is never under it), so uNocheNight under that returns before any fetch, and the pool
 * loop tests a lamp's reach (nochePool is 0 past it) before the maths */
const NOCHE_GLSL = /* glsl */ `
uniform sampler2D uNocheMap;
uniform vec4 uNocheRect;
uniform sampler2D uNocheHeight;
uniform vec4 uNocheHRect;
uniform vec3 uNocheMoon;
uniform vec4 uNochePool[${POOL}];
uniform vec4 uNocheK;
uniform float uNocheNight;
uniform float uNocheLook;
float nocheOn(vec2 xz) { return ${f(CASCADE.start)} + ${f(CASCADE.span)} * min(1.0, distance(xz, vec2(${f(CASCADE.x)}, ${f(CASCADE.z)})) / ${f(CASCADE.reach)}); }
float nochePool(float d, float h, float r) {
  float r3 = max(length(vec2(d, h)), 1e-3);
  float R = length(vec2(r, h));
  float x = clamp(1.0 - pow(r3 / R, 4.0), 0.0, 1.0);
  float x0 = 1.0 - pow(h / R, 4.0);
  return x * x * (h / r3) / (r3 * r3) * h * h / (x0 * x0);
}
// light: the path, edge and uplight pools (the map's R, G, B); str: the string lights' crown glow (the map's A), kept
// apart so it isn't just albedo-multiplied (the green crepe would turn mint): it goes up in the crowns (nothing on the
// lawn under them) and APPLY mixes the albedo toward its grey before it takes it
void noche(vec3 w, vec3 n, out vec3 light, out vec3 str) {
  light = vec3(0.0);
  str = vec3(0.0);
  vec2 uv = (w.xz - uNocheRect.xy) / uNocheRect.zw;
  if (uNocheNight <= ${f(CASCADE.start)} || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return;
  vec4 m = texture2D(uNocheMap, uv) * ${f(MAP_MAX)};
  float white = m.r;
  for (int i = 0; i < ${POOL}; i++) {
    vec4 p = uNochePool[i];
    float d = distance(w.xz, p.xy);
    if (p.w > 0.0 && p.z > 0.0 && d < p.z) white -= p.w * nochePool(d, ${f(LAMP_H)}, p.z);
  }
  float y = max(0.0, w.y - textureLod(uNocheHeight, (w.xz - uNocheHRect.xy) / uNocheHRect.zw, 0.0).r);
  float low = clamp(1.0 - y / ${f(2 * LAMP_H)}, 0.25, 1.0);
  float down = clamp(0.5 - 0.5 * n.y, 0.0, 1.0);
  float upFade = clamp(1.0 - y / 12.0, 0.0, 1.0);
  float on = nocheOn(w.xz);
  float gate = smoothstep(on, on + 0.04, uNocheNight);
  vec3 cool = mix(${vec3(COLOR.path)}, ${vec3(COLOR_STORY.path)}, uNocheLook);
  vec3 lit = white * low * uNocheK.x * cool
    + m.g * low * uNocheK.y * ${vec3(COLOR.edge)}
    + m.b * down * upFade * uNocheK.z * ${vec3(COLOR.up)};
  // (white can dip below 0 by a lamp's foot while its real light is pooled: ./noche.ts handedWhite; APPLY clamps the sum
  // of three's light and this, so a dip only takes light away that is there)
  light = lit * gate * mix(1.0, 0.75, uNocheLook);
  str = m.a * uNocheK.w * ${vec3(COLOR.string)} * (smoothstep(1.5, 4.0, y) + 0.1) * gate * mix(1.0, 0.75, uNocheLook);
}
`

const ANCHOR = '#include <lights_fragment_end>'
const APPLY = /* glsl */ `
{
  mat3 nocheR = transpose(mat3(viewMatrix));
  vec3 nocheW = nocheR * (-vViewPosition - viewMatrix[3].xyz);
  vec3 nocheN = normalize(nocheR * normal);
  vec3 nocheLit, nocheGlow;
  noche(nocheW, nocheN, nocheLit, nocheGlow);
  reflectedLight.directDiffuse = max(reflectedLight.directDiffuse + diffuseColor.rgb * nocheLit, vec3(0.0));
  reflectedLight.directDiffuse += mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), 0.45) * nocheGlow;
  #ifdef NOCHE_RIM
    float nocheFres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
    float nocheBack = 0.4 + 0.6 * max(0.0, dot(nocheN, uNocheMoon));
    reflectedLight.directDiffuse += mix(diffuseColor.rgb, vec3(1.0), 0.5) * uNocheNight * nocheFres * nocheBack * mix(${vec3(0x9fb4ff, 0.35)}, ${vec3(0xc8d4ff, 0.22)}, uNocheLook);
  #endif
}
`

/** the fragment shader with the night light added after three's lights (and the rim, if asked), or null if it has no
 * lights_fragment_end to add it after. The patch owns its uniform names (uNocheNight, uNocheLook, always declared here):
 * materials of the project's own shaders already declare their own uNight / uLook (some as vec2 or vec3), which are left alone */
export function nocheFragment(src: string, rim: boolean): string | null {
  if (!src.includes(ANCHOR) || !src.includes('void main()')) return null
  return src.replace('void main()', `${rim ? '#define NOCHE_RIM\n' : ''}${NOCHE_GLSL}\nvoid main()`).replace(ANCHOR, `${ANCHOR}\n${APPLY}`)
}

/** whether the material's program still carries the night patch: a wrapper put on after it keeps it (its key wraps
 * ours), but one that rebuilds the chain from an older onBeforeCompile drops it (edificios/fx/patch.ts re-patching for
 * another rig, or after a hot reload), and the building is then drawn in its day look with userData.noche still set */
function carriesNoche(m: THREE.Material) {
  return m.customProgramCacheKey().includes('-noche')
}

/** a material marked as patched whose program changed since (its version moved) and lost the patch on the way; the
 * check runs once per version change, not every frame */
function lostNoche(m: THREE.Material) {
  if (m.version === m.userData.nocheVersion) return false
  m.userData.nocheVersion = m.version
  return !carriesNoche(m)
}

/** the night patch on a standard material (see above); idempotent, and put back if a later wrapper dropped it; never on
 * one flagged userData.nocheSkip */
export function withNoche<M extends THREE.Material>(m: M): M {
  if (m.userData.nocheSkip || (m.userData.noche && carriesNoche(m))) return m
  m.userData.noche = true
  const rim = !!m.userData.nocheRim
  // a material with no key of its own is keyed by its onBeforeCompile's text: keep the original's, or every patched
  // material would share our wrapper's text and so one program
  const plain = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
  const prior = plain ? m.onBeforeCompile.toString() : null
  const key = m.customProgramCacheKey.bind(m)
  const base = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    if (!shader.fragmentShader) return
    const out = nocheFragment(shader.fragmentShader, rim)
    if (!out) {
      if (import.meta.env?.DEV) console.warn(`withNoche: no ${ANCHOR} in ${m.type} "${m.name}"; drawn without the night light`)
      return
    }
    Object.assign(shader.uniforms, NOCHE.uniforms, { uNocheNight: CIELO.uniforms.uNight, uNocheLook: CIELO.uniforms.uLook })
    shader.fragmentShader = out
  }
  m.customProgramCacheKey = () => `${prior ?? key()}-noche${rim ? '-rim' : ''}`
  m.needsUpdate = true
  m.userData.nocheVersion = m.version
  return m
}

/** walks o: the night patch on every standard, Lambert or Phong material not yet seen (the real pool's lamps light Lambert and Phong surfaces too) (with the rim under a `perf: 'trees'` group), and
 * the first shadow-casting directional light into `found`. Run before every render of the scene by nocheCatcher, and by
 * catchNoche before a precompile: a material has to carry the patch before its first compile, or its plain program is
 * compiled and thrown away */
export function catchAll(o: THREE.Object3D, trees: boolean, found: { light: THREE.DirectionalLight | null }) {
  const inTrees = trees || o.userData.perf === 'trees'
  if (!found.light && (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) found.light = o as THREE.DirectionalLight
  const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
  if (mat)
    for (const m of Array.isArray(mat) ? mat : [mat])
      if (
        ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
          (m as THREE.MeshLambertMaterial).isMeshLambertMaterial ||
          (m as THREE.MeshPhongMaterial).isMeshPhongMaterial) &&
        (!m.userData.noche || lostNoche(m))
      ) {
        if (inTrees) m.userData.nocheRim = true
        withNoche(m)
      }
  for (const c of o.children) catchAll(c, inTrees, found)
}

/** scenes with a catcher: how many NocheFrames hold it, and the key light of the last walk */
const catchers = new WeakMap<THREE.Object3D, { users: number; found: { light: THREE.DirectionalLight | null } }>()

/** the night patch kept on everything `scene` draws: before each render of it, catchAll walks it (about 0.05 ms over
 * ~400 objects) and the moon is pointed at the key light, so a material is patched before its first compile. Returns the
 * release. The wrapper on scene.onBeforeRender goes on once and is never taken off (it does nothing at 0 users): under
 * StrictMode's mount, unmount, mount, putting `prev` back could drop ../terrain.tsx's wrapper or leave a stale one. It
 * relies on being installed (NocheFrame's layout effect) before terrain's passive wrap, whose cleanup restores its own
 * `prev`, which then is this one; a catcher installed after terrain's wrap would be dropped by terrain's cleanup. */
export function nocheCatcher(scene: THREE.Scene): () => void {
  let c = catchers.get(scene)
  if (!c) {
    const own = { users: 0, found: { light: null as THREE.DirectionalLight | null } }
    catchers.set(scene, (c = own))
    const prev = scene.onBeforeRender
    scene.onBeforeRender = function (this: THREE.Scene, ...args: Parameters<THREE.Scene['onBeforeRender']>) {
      prev.apply(this, args)
      if (own.users === 0) return
      own.found.light = null
      catchAll(scene, false, own.found)
      const l = own.found.light as THREE.DirectionalLight | null
      if (l) NOCHE.uniforms.uNocheMoon.value.subVectors(l.position, l.target.position).normalize()
    }
  }
  const held = c
  held.users++
  let open = true
  return () => {
    if (open) held.users--
    open = false
  }
}

/** the patch on `o` and what is under it right now, ahead of a compileAsync of it: a precompile runs before the render
 * that would catch it. Only in a scene with a catcher (the park's, the arboles page's): the jardín, the stages and the
 * portraits stay unpatched */
export function catchNoche(o: THREE.Object3D, scene: THREE.Object3D) {
  if (!catchers.get(scene)?.users) return
  let trees = false
  for (let p = o.parent; p && !trees; p = p.parent) trees = p.userData.perf === 'trees'
  catchAll(o, trees, { light: null })
}
