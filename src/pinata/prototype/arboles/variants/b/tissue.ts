// PROTOTYPE — variant B's tissue paper (papel de china): each row is one strip glued along its top edge, cut into a
// fringe below. The cuts are made in the shader, not the mesh: a strip's `fr` attribute carries where a pixel sits along
// the row (x, metres) and down the strip (y, 0 at the glued edge → 1 at the free edge), where the cuts start (z) and the
// row's seed (w). Below z, thin slits open between strands, a little wider toward the tips, and each strand ends at its
// own length and takes its own shade, as hand-cut paper does. The free edge flutters in the breeze.
import * as THREE from 'three'

export function tissueMaterial({ slit = 0.035, flutter = 0.03 }: { slit?: number; flutter?: number } = {}) {
  const uTime = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 })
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
        float freeB = clamp((fr.y - fr.z) / max(1.0 - fr.z, 0.01), 0.0, 1.0);
        transformed += objectNormal * sin(uTime * 2.3 + fr.x * 2.1 + fr.w * 6.28 + position.y * 0.8) * ${flutter.toFixed(3)} * freeB * freeB;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vFr;
        float hashB(float n) { return fract(sin(n) * 43758.5453); }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float strandB = floor(vFr.x / ${slit.toFixed(4)});
        float acrossB = fract(vFr.x / ${slit.toFixed(4)});
        float hB = hashB(strandB * 1.37 + vFr.w * 17.1);
        float freeF = clamp((vFr.y - vFr.z) / max(1.0 - vFr.z, 0.01), 0.0, 1.0);
        if (vFr.y > vFr.z) {
          // the slit, opening toward the tip; each strand ends at its own length
          if (acrossB < 0.07 + 0.2 * freeF) discard;
          if (vFr.y > 1.0 - hB * 0.16) discard;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // strands catch the light a touch differently; tissue creases run down each one
        float cutB = step(vFr.z, vFr.y);
        diffuseColor.rgb *= mix(1.0, 0.9 + 0.2 * hB, cutB) * (0.97 + 0.03 * sin(vFr.y * 57.0 + strandB * 2.1));`,
      )
  }
  material.customProgramCacheKey = () => `tissue-b-${slit}-${flutter}`
  material.onBeforeRender = () => {
    uTime.value = performance.now() / 1000
  }
  return material
}
