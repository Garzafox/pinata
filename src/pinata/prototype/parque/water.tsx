// PROTOTYPE — the park's water (Lago Aceración with its two islands, the fountains, Canal Santa Lucía, the pond by
// Expedición Amazonia) at the jardín's water line, one mesh, opaque: the lake bed and the paths under it no longer show.
// Its colour comes from the shore distance (groundMap.ts's areas map, G): the look's shallows by the shore, deeper toward
// the middle, a pale band at the edge. Two layers of slow ripples tilt its normal, fading by the pixel's footprint into
// glints far off; at a grazing look it takes the sky's colour (Fresnel, the fog's colour at the horizon), so from afar
// it glows with the time of day (../cielo).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CIELO } from '../cielo/uniforms'
import { WATER } from '../jardin/terrain'
import type { ParkData } from './data/types'
import { AREA_RANGE } from './fields'
import type { ParkGroundUniforms } from './groundMaterial'
import type { Look } from './looks/types'

function waterMaterial(uniforms: ParkGroundUniforms, look: Look) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAreas: uniforms.uAreas, uMapRect: uniforms.uMapRect, uClock: CIELO.uniforms.uClock })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    const need = (s: string, a: string) => {
      if (!s.includes(a)) throw new Error(`ParkWater: anchor ${a} not found`)
      return s
    }
    let f = need(shader.fragmentShader, '#include <common>')
    f = f.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vWPos;
      uniform sampler2D uAreas;
      uniform vec4 uMapRect;
      uniform float uClock;
      float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(wh(i), wh(i + vec2(1, 0)), u.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), u.x), u.y); }
      ${look.water}`,
    )
    f = need(f, '#include <color_fragment>').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 P = vWPos.xz;
      vec4 A = texture2D(uAreas, (P - uMapRect.xy) / uMapRect.zw);
      float shoreD = (A.g * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
      float px = max(length(vec2(dFdx(P.x), dFdy(P.x))), length(vec2(dFdx(P.y), dFdy(P.y)))) + 1e-4;
      diffuseColor.rgb = lookWater(P, shoreD, px, -shoreD);
      vec3 wN = vec3(0.0, 1.0, 0.0);`,
    )
    // ripples: two slow layers, as a tilt; faded as they shrink under a few pixels (far: calm, with glints from roughness)
    f = need(f, '#include <normal_fragment_maps>').replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        float t = uClock;
        vec2 q1 = P * 0.35 + vec2(t * 0.05, t * 0.03);
        vec2 q2 = P * 0.9 - vec2(t * 0.04, -t * 0.06);
        float e = 0.05;
        vec2 g1 = vec2(wn(q1 + vec2(e, 0.0)) - wn(q1 - vec2(e, 0.0)), wn(q1 + vec2(0.0, e)) - wn(q1 - vec2(0.0, e))) / (2.0 * e);
        vec2 g2 = vec2(wn(q2 + vec2(e, 0.0)) - wn(q2 - vec2(e, 0.0)), wn(q2 + vec2(0.0, e)) - wn(q2 - vec2(0.0, e))) / (2.0 * e);
        float k1 = smoothstep(0.6, 0.15, px * 0.35);
        float k2 = smoothstep(0.6, 0.15, px * 0.9);
        vec2 g = g1 * 0.06 * k1 + g2 * 0.03 * k2;
        wN = normalize(vec3(-g.x, 1.0, -g.y));
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
      }`,
    )
    // the sky at a grazing look: toward the fog's colour (the horizon's), by Fresnel on the rippled normal (so near
    // ripples show as the sky's colour catching their slopes; far, where they've faded, the water is a calm sheet)
    f = need(f, '#include <fog_fragment>').replace(
      '#include <fog_fragment>',
      `{
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - max(dot(V, wN), 0.0), 5.0);
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.1 + 0.55 * fres);
        #endif
      }
      #include <fog_fragment>`,
    )
    shader.fragmentShader = f
  }
  m.customProgramCacheKey = () => `parque-water-${look.name}`
  return m
}

export function ParkWater({ park, uniforms, look }: { park: ParkData; uniforms: ParkGroundUniforms; look: Look }) {
  const geometry = useMemo(() => {
    const gs = park.water.map((w) => {
      const shape = new THREE.Shape(w.ring.map(([x, z]) => new THREE.Vector2(x, -z)))
      shape.holes = w.holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
      const g = new THREE.ShapeGeometry(shape)
      g.rotateX(-Math.PI / 2)
      g.deleteAttribute('uv')
      return g
    })
    const g = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry()
    g.translate(0, WATER, 0)
    return g
  }, [park])
  const material = useMemo(() => waterMaterial(uniforms, look), [uniforms, look])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} receiveShadow raycast={() => null} userData={{ perf: 'water' }} />
}
