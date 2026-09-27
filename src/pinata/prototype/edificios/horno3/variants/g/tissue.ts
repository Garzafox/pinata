// PROTOTYPE — variant G's papel de china at building scale (after the árboles' variant B tissue): each row is one strip
// glued along its top edge and cut into a fringe below. The cuts are made in the shader, not the mesh: a strip's `fr`
// attribute carries where a pixel sits along the row (x, metres), down the strip (y, 0 at the glued edge → 1 at the free
// edge), where the cuts start (z) and the row's seed (w). Below z, slits open between strands, wider toward the tips,
// and each strand ends at its own length and takes its own shade. At a distance, where a strand is under a few pixels,
// the cuts close up (no shimmer from 570 m) and the row reads as a band of colour. The free edge flutters in the breeze.
import * as THREE from 'three'

export function tissueMaterial({ slit = 0.32, flutter = 0.07 }: { slit?: number; flutter?: number } = {}) {
  const uTime = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.93, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 fr;
        varying vec4 vFr;
        uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFr = fr;
        float freeG = clamp((fr.y - fr.z) / max(1.0 - fr.z, 0.01), 0.0, 1.0);
        transformed += objectNormal * sin(uTime * 1.9 + fr.x * 0.9 + fr.w * 6.28 + position.y * 0.35) * ${flutter.toFixed(3)} * freeG * freeG;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vFr;
        float hashG(float n) { return fract(sin(n) * 43758.5453); }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float xsG = vFr.x / ${slit.toFixed(4)};
        float strandG = floor(xsG);
        float acrossG = fract(xsG);
        float hG = hashG(strandG * 1.37 + vFr.w * 17.1);
        float freeF = clamp((vFr.y - vFr.z) / max(1.0 - vFr.z, 0.01), 0.0, 1.0);
        // strands per pixel: the cuts close up once a strand is too small to see
        float nearG = 1.0 - smoothstep(0.18, 0.45, fwidth(xsG));
        if (vFr.y > vFr.z && nearG > 0.0) {
          if (acrossG < (0.06 + 0.2 * freeF) * nearG) discard;
          if (vFr.y > 1.0 - hG * 0.2 * nearG) discard;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // strands catch the light a touch differently; tissue creases run down each one
        float cutG = step(vFr.z, vFr.y) * nearG;
        diffuseColor.rgb *= mix(1.0, 0.86 + 0.26 * hG, cutG) * (0.96 + 0.04 * sin(vFr.y * 41.0 + strandG * 2.1));`,
      )
  }
  material.customProgramCacheKey = () => `tissue-g-${slit}-${flutter}`
  material.onBeforeRender = () => {
    uTime.value = performance.now() / 1000
  }
  return material
}
