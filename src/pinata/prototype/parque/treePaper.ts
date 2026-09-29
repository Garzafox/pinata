// PROTOTYPE — the park's own patch on its trees' tile-mosaic wood (paper/tileMaterial.ts, shared with the piñatas, left
// as it is): the park draws each garden tree scaled up to its own height (treePlace.ts), which would scale the tiles with
// it (a 20 m sabino in bricks twice the garden's) and leave the grout between them far thinner than a pixel from a few
// metres off, where it aliases into bright seams (the rounded tile edges catching the sun). So, park only:
//   tiles   the tile grid is laid on the position scaled by the instance's own scale (its matrix's columns), so a tree
//           twice the garden's height has twice the rows, each tile the garden's real size; the region grid that picks
//           each tile's colour is still read in the tree's own frame, so the bark's strips and bands stay where they are
//   grout   the dark line and the rounded edge round each tile are filtered by the pixel's footprint on the paper
//           (fwidth): anti-aliased while they're a few pixels wide, fading into the tile's own colour (with the line's
//           average darkening) as they thin under a pixel; the rounded edges' lean is gentler than the garden's
//           (BEVEL), and the line itself is a deeper tone of the tile's bark (GROUT), never a light one
//   normals the relief's normal goes to view space through the inverse transpose of the instance's turn and scale
//           (non-uniform now: trees are scaled less wide than tall), not the matrix itself
// The impostor bake (impostors.ts) draws the same patched materials, a garden-size tree standing in for the park's
// typical one (`bakeScale`), so the photos match the full trees.
import * as THREE from 'three'

/** how much of the garden's rounded-edge lean the park's tiles keep */
const BEVEL = 0.55
/** how far the grout line goes toward its deeper bark tone (0: the tile's own darkened edge, as the garden has it) */
const GROUT = 0.6

/** the tile-mosaic materials (paper/tileMaterial.ts), by their program key */
export const isTiled = (m: THREE.Material) => m.customProgramCacheKey().startsWith('paper-tiles')

/** a patched material's scale when it isn't drawn instanced (the bake): x and z the girth, y the height */
export const bakeScale = (m: THREE.Material) => (m.userData.parkScale as { value: THREE.Vector3 } | undefined)?.value

/** tileMaterial's lines this patch rewrites; each must be found, or the patch is skipped (and says so in dev) */
const swap = (src: string, from: string, to: string, missing: string[]) => {
  if (!src.includes(from)) missing.push(from)
  return src.replace(from, to)
}

/** The park's patch on a tile-mosaic material (see above); anything else is handed back as it is. Idempotent. */
export function parkPaper<M extends THREE.Material>(m: M): M {
  if (m.userData.parkPaper || !isTiled(m)) return m
  m.userData.parkPaper = true
  const scale = { value: new THREE.Vector3(1, 1, 1) }
  m.userData.parkScale = scale
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.uniforms.uParkS = scale
    // a stand-in shader (treeLevels.ts reads the paper's uniforms that way): nothing to patch
    if (!shader.vertexShader) return
    const missing: string[] = []
    let v = shader.vertexShader
    v = swap(v, '#include <common>', '#include <common>\nuniform vec3 uParkS;\nvarying vec3 vParkS;', missing)
    v = swap(
      v,
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
      #ifdef USE_INSTANCING
        vParkS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      #else
        vParkS = uParkS;
      #endif`,
      missing,
    )
    // M = R·S turns normals by R·S⁻¹ = M·S⁻²
    if (v.includes('varying mat3 vObjToView;'))
      v = swap(
        v,
        'vObjToView = normalMatrix;',
        `#ifdef USE_INSTANCING
          vObjToView = normalMatrix * mat3(instanceMatrix) * mat3(1.0 / (vParkS.x * vParkS.x), 0.0, 0.0, 0.0, 1.0 / (vParkS.y * vParkS.y), 0.0, 0.0, 0.0, 1.0 / (vParkS.z * vParkS.z));
        #else
          vObjToView = normalMatrix;
        #endif`,
        missing,
      )
    let f = shader.fragmentShader
    f = swap(f, '#include <common>', '#include <common>\nvarying vec3 vParkS;\nfloat parkTileRes = 1.0;', missing)
    // the tiles on the scaled position (the plane picked by the scaled surface's normal); each tile's centre back in the
    // tree's own frame for its region
    f = swap(f, 'vec3 an = abs(on);', 'vec3 an = abs(normalize(on / vParkS));', missing)
    f = swap(f, 'vec2 ci = brickCell(planeUv(a, vObjPos), f, w, ctr);', 'vec2 ci = brickCell(planeUv(a, vObjPos * vParkS), f, w, ctr);\n            ctr /= planeUv(a, vParkS);', missing)
    f = swap(
      f,
      'float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y;',
      `// the pixel's footprint on the paper (m); how well the grout (its line and rounded edge) and the tiles themselves
          // are resolved (1: a few px wide, 0: under one)
          float parkPx = length(fwidth(vObjPos * vParkS)) + 1e-6;
          float parkRes = smoothstep(0.6, 2.5, (0.0045 + uRelief.z * uTile.y) / parkPx);
          parkTileRes = smoothstep(1.2, 4.0, uTile.y / parkPx);
          // each tile's own value, calmer where the tiles are down to a pixel or two (where it would only crawl)
          float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y * mix(0.4, 1.0, parkTileRes);`,
      missing,
    )
    f = swap(
      f,
      'float shade = mix(uLook.x, 1.0, smoothstep(-0.001, 0.0045, edge));',
      `// the grout line anti-aliased while it's resolved, its average share of the tile once it's under a pixel; its
          // rounded edges flatten the same way
          float parkLine = smoothstep(-0.001 - 0.5 * parkPx, 0.0045 + 0.5 * parkPx, edge);
          float parkShare = min(1.0, 0.011 * (1.0 / (tw * uTile.x) + 1.0 / uTile.y));
          float parkGrout = (1.0 - parkLine) * parkRes;
          float shade = mix(uLook.x, 1.0, mix(1.0 - parkShare, parkLine, parkRes));`,
      missing,
    )
    // the shingling, the lip's shade and each tile's tilt: their averages once the tiles are down to a pixel or two
    f = swap(f, 'shade *= mix(1.05, 0.94, tf.y);', 'shade *= mix(1.0, mix(1.05, 0.94, tf.y), parkTileRes);', missing)
    if (f.includes('uRelief.w * smoothstep(0.6, 1.0, tf.y)')) {
      f = swap(f, 'g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z;', `g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z * parkRes * ${BEVEL.toFixed(3)};`, missing)
      f = swap(f, 'shade *= 1.0 - uRelief.w * smoothstep(0.6, 1.0, tf.y);', 'shade *= 1.0 - uRelief.w * mix(0.2, smoothstep(0.6, 1.0, tf.y), parkTileRes);', missing)
    }
    f = swap(f, '* uLook.z * (1.0 - inkMask)', '* uLook.z * parkTileRes * (1.0 - inkMask)', missing)
    f = swap(
      f,
      'diffuseColor.rgb = uPal[region] * v * shade;',
      `diffuseColor.rgb = uPal[region] * v * shade;
          // the grout line a deeper tone of the tile's bark
          diffuseColor.rgb = mix(diffuseColor.rgb, uPal[region] * vec3(0.46, 0.4, 0.36), parkGrout * ${GROUT.toFixed(3)});`,
      missing,
    )
    if (missing.length && import.meta.env.DEV) console.warn(`parkPaper: tileMaterial changed, not found:\n${missing.join('\n')}`)
    if (missing.length) return
    shader.vertexShader = v
    shader.fragmentShader = f
  }
  m.customProgramCacheKey = () => `${key()}-park`
  m.needsUpdate = true
  return m
}
