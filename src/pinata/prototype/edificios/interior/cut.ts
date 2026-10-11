// PROTOTYPE — an interior's way through the exterior in the park (./types.ts `doors`, `rooms`): the exterior's near
// materials (../Landmark.tsx) discard their pixels inside the door boxes, always (from outside you see in through the
// real entrance), and inside the room boxes, grown by ROOM_PAD to take in the walls, while `inside` (the camera is in a
// room: the interior is the building then, its own walls, its ceilings hidden from above). The pixels are tested in the
// building's own frame (the near meshes' positions, at rest). Added through onBeforeCompile like the LOD's fade
// (../fade.ts), once per material, before the landmark effects; a material whose shader has no `void main() {` to hook
// is left whole.
import * as THREE from 'three'
import type { InteriorBox } from './types'

/** how far past a room's box its exterior is cut while the camera is inside (m): the walls between them */
export const ROOM_PAD = 1.2

export interface InteriorCuts {
  /** the boxes, doors first: [x, y, z, yaw] and [width, height, depth, pad] */
  a: THREE.Vector4[]
  b: THREE.Vector4[]
  doors: number
  /** 1 while the camera is in a room */
  inside: { value: number }
}

export function interiorCuts(doors: readonly InteriorBox[], rooms: readonly InteriorBox[]): InteriorCuts {
  const all = [...doors.map((d) => [d, 0] as const), ...rooms.map((r) => [r, ROOM_PAD] as const)]
  return {
    a: all.map(([x]) => new THREE.Vector4(x.at[0], x.at[1], x.at[2], x.yaw)),
    b: all.map(([x, pad]) => new THREE.Vector4(x.size[0], x.size[1], x.size[2], pad)),
    doors: doors.length,
    inside: { value: 0 },
  }
}

const CUT = Symbol.for('edificios.interior.cut')
type Cuttable = THREE.Material & { [CUT]?: true }

/** cuts the material by the boxes (see the header); once per material */
export function addCuts(material: THREE.Material, cuts: InteriorCuts) {
  const m = material as Cuttable
  const n = cuts.a.length
  if (m[CUT] || !n) return
  Object.defineProperty(m, CUT, { value: true, enumerable: false })
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (!shader.vertexShader.includes('void main() {') || !shader.fragmentShader.includes('void main() {')) return
    shader.uniforms.uCutA = { value: cuts.a }
    shader.uniforms.uCutB = { value: cuts.b }
    shader.uniforms.uCutInside = cuts.inside
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vCutP;\nvoid main() {\nvCutP = position;')
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `varying vec3 vCutP;
uniform vec4 uCutA[${n}];
uniform vec4 uCutB[${n}];
uniform float uCutInside;
bool cutIn(int i) {
  vec3 d = vCutP - uCutA[i].xyz;
  float c = cos(uCutA[i].w), s = sin(uCutA[i].w);
  vec3 l = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
  float p = uCutB[i].w;
  return abs(l.x) <= uCutB[i].x * 0.5 + p && l.y >= -p && l.y <= uCutB[i].y + p && abs(l.z) <= uCutB[i].z * 0.5 + p;
}
void main() {
  for (int i = 0; i < ${cuts.doors}; i++) if (cutIn(i)) discard;
  if (uCutInside > 0.5) for (int i = ${cuts.doors}; i < ${n}; i++) if (cutIn(i)) discard;`,
    )
  }
  const k = `${key}|cut-${cuts.doors}-${n}`
  material.customProgramCacheKey = () => k
  material.needsUpdate = true
}
