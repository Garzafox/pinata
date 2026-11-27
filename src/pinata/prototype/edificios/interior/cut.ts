// PROTOTYPE — an interior's way through the exterior in the park (./types.ts `doors`, `rooms`): the exterior's near
// materials (../Landmark.tsx) discard their pixels inside the door boxes, always (from outside you see in through the
// real entrance), and inside the room boxes, grown by ROOM_PAD to take in the walls, while `inside` (the camera is in a
// room: the interior is the building then, its own walls, its ceilings hidden from above). The pixels are tested in the
// building's own frame (the near meshes' positions, at rest). Added through onBeforeCompile like the LOD's fade
// (../fade.ts), once per material, before the landmark effects; a material whose shader has no `void main() {` to hook
// is left whole. The boxes and their counts are uniforms (up to MAX_CUTS) and the shader text has no building's numbers
// in it, so every landmark's cut materials share one program per material kind (the key is `|cut`, not one per
// building's counts: 8 variants of each, every one linked on a visible frame). The near/far bit and the role ids don't
// fork programs, so they stay.
import * as THREE from 'three'
import type { InteriorBox } from './types'

/** how far past a room's box its exterior is cut while the camera is inside (m): the walls between them */
export const ROOM_PAD = 1.2

/** the boxes a material cuts by at most: an array uniform has one size for every landmark (the largest interior has 27) */
export const MAX_CUTS = 32

export interface InteriorCuts {
  /** the boxes, doors first, padded with zeros to MAX_CUTS (three's array uniform throws on a shorter array):
   *  [x, y, z, cos yaw] and [width, height, depth, sin yaw]; the pad (0 for a door, ROOM_PAD for a room) is told in the
   *  shader by `doors` */
  a: THREE.Vector4[]
  b: THREE.Vector4[]
  /** how many of the boxes are doors */
  doors: number
  /** how many boxes there are (≤ MAX_CUTS) */
  count: number
  /** 1 while the camera is in a room */
  inside: { value: number }
}

export function interiorCuts(doors: readonly InteriorBox[], rooms: readonly InteriorBox[]): InteriorCuts {
  let all = [...doors, ...rooms]
  if (all.length > MAX_CUTS) {
    console.warn(`[interior cut] ${doors.length} doors and ${rooms.length} rooms: only the first ${MAX_CUTS} boxes cut the exterior (raise MAX_CUTS)`)
    all = all.slice(0, MAX_CUTS)
  }
  const a = all.map((x) => new THREE.Vector4(x.at[0], x.at[1], x.at[2], Math.cos(x.yaw)))
  const b = all.map((x) => new THREE.Vector4(x.size[0], x.size[1], x.size[2], Math.sin(x.yaw)))
  const count = all.length
  while (a.length < MAX_CUTS) a.push(new THREE.Vector4(0, 0, 0, 0))
  while (b.length < MAX_CUTS) b.push(new THREE.Vector4(0, 0, 0, 0))
  return { a, b, doors: Math.min(doors.length, count), count, inside: { value: 0 } }
}

const CUT = Symbol.for('edificios.interior.cut')
type Cuttable = THREE.Material & { [CUT]?: true }

/** cuts the material by the boxes (see the header); once per material */
export function addCuts(material: THREE.Material, cuts: InteriorCuts) {
  const m = material as Cuttable
  if (m[CUT] || !cuts.count) return
  Object.defineProperty(m, CUT, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (!shader.vertexShader.includes('void main() {') || !shader.fragmentShader.includes('void main() {')) return
    shader.uniforms.uCutA = { value: cuts.a }
    shader.uniforms.uCutB = { value: cuts.b }
    shader.uniforms.uCutDoors = { value: cuts.doors }
    shader.uniforms.uCutN = { value: cuts.count }
    shader.uniforms.uCutInside = cuts.inside
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vCutP;\nvoid main() {\nvCutP = position;')
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `varying vec3 vCutP;
uniform vec4 uCutA[${MAX_CUTS}];
uniform vec4 uCutB[${MAX_CUTS}];
uniform int uCutDoors;
uniform int uCutN;
uniform float uCutInside;
bool cutIn(int i) {
  vec3 d = vCutP - uCutA[i].xyz;
  float c = uCutA[i].w, s = uCutB[i].w;
  vec3 l = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
  float p = i < uCutDoors ? 0.0 : ${ROOM_PAD.toFixed(2)};
  return abs(l.x) <= uCutB[i].x * 0.5 + p && l.y >= -p && l.y <= uCutB[i].y + p && abs(l.z) <= uCutB[i].z * 0.5 + p;
}
void main() {
  int cutN = uCutInside > 0.5 ? uCutN : uCutDoors;
  for (int i = 0; i < ${MAX_CUTS}; i++) {
    if (i >= cutN) break;
    if (cutIn(i)) discard;
  }`,
    )
  }
  const k = `${key}|cut`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}
