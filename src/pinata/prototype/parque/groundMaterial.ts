// PROTOTYPE — the park's ground paper: the jardín's own (../jardin/leafGround.ts, Briznas or Flecos on the flat, soil on
// walls and where dug, sand at the water), with the ground map laid over it per pixel: dry grass takes straw colours,
// the ground under trees darkens and shows soil between the leaves, paving becomes cut stones (a placeholder until the
// paving look round), with ragged paper edges from noise; outside the map, the city's ground is plain grey card. The far
// colour (what everything fades to with distance) follows the map too, so paths still read from afar.
import * as THREE from 'three'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import type { GroundMap } from './groundMap'

const SURFACES = `
  {
    vec2 muv = (P - uMapRect.xy) / uMapRect.zw;
    float jit = (lnoise(P * 1.3) - 0.5) * 0.35;
    if (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      leafN = N;
      far = leafCol;
    } else {
      vec4 gm = texture2D(uGroundMap, muv);
      vec3 straw = vec3(1.35, 1.1, 0.6);
      leafCol = mix(leafCol, leafCol * straw, smoothstep(0.3, 0.7, gm.g + jit));
      far = mix(far, far * straw, gm.g);
      float shade = smoothstep(0.35, 0.8, gm.b + jit);
      leafCol = mix(leafCol, mix(leafCol * 0.7, soilAt(P, 0.0), 0.45), shade);
      far = mix(far, far * 0.75, gm.b);
      if (gm.r + jit * 0.6 > 0.5) {
        vec2 b;
        leafCol = stoneAt(P, 0.55, b) * vec3(0.95, 0.93, 0.9);
        leafN = normalize(N + vec3(b.x, 0.0, b.y) * 0.4 * (1.0 - fade));
      }
      far = mix(far, vec3(0.78, 0.7, 0.6), smoothstep(0.35, 0.65, gm.r));
    }
  }
`

export function parkGroundMaterial(flat: FlatKey, map: GroundMap) {
  const leaf = leafMaterial(flat)
  const m = leaf.material
  const base = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uGroundMap = { value: map.texture }
    shader.uniforms.uMapRect = { value: new THREE.Vector4(map.rect.x0, map.rect.z0, map.grid.w * map.grid.cell, map.grid.h * map.grid.cell) }
    // leafGround.ts (another session's file) owns these two anchors; if it renames or removes either one, `.replace`
    // finds nothing and would otherwise fail silently, quietly losing paving, dry grass, shade and the city ground
    const UNIFORM_ANCHOR = 'uniform vec3 uPal[8];'
    const withUniforms = shader.fragmentShader.replace(UNIFORM_ANCHOR, `${UNIFORM_ANCHOR}\nuniform sampler2D uGroundMap;\nuniform vec4 uMapRect;`)
    if (withUniforms === shader.fragmentShader) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(UNIFORM_ANCHOR)} not found in leafGround's fragment shader`)
    const SURFACES_ANCHOR = 'diffuseColor.rgb = mix(leafCol, far, fade);'
    const withSurfaces = withUniforms.replace(SURFACES_ANCHOR, `${SURFACES}\n${SURFACES_ANCHOR}`)
    if (withSurfaces === withUniforms) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(SURFACES_ANCHOR)} not found in leafGround's fragment shader`)
    shader.fragmentShader = withSurfaces
  }
  m.customProgramCacheKey = () => `parque-ground-${flat}`
  return leaf
}
