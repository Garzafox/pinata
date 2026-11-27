// PROTOTYPE — the park's own patch on its trees' tile-mosaic wood (paper/tileMaterial.ts, shared with the piñatas, left
// as it is): the park draws each garden tree scaled up to its own height (treePlace.ts), which would scale the tiles with
// it (a 20 m sabino in bricks twice the garden's), and its trunks are mostly seen from tens of metres, where the tiles are
// a few pixels and their grout far under one. Unfiltered, the grout aliases into bright seams; dropped alone, the tiles
// keep their random shades with no outline and the trunk reads as blotches. So, park only:
//   tiles   the tile grid is laid on the position scaled by the instance's own scale (its matrix's columns) to the power
//           ROWS, so a tree twice the garden's height has √2 times the rows, each tile √2 the garden's size: a readable
//           mosaic, neither the garden's bricks blown up nor a fine weave; the region grid that picks each tile's colour
//           is still read in the tree's own frame, so the bark's strips and bands stay where they are
//   fading  the tile's size on screen (the pixel's footprint on that grid) sets how much of the mosaic is drawn: all of
//           it while a tile is K_PX[1] px or more, the field's mean at K_PX[0] px or less, everything that varies tile by
//           tile going together: each tile's value and tilt, the shingling and the lip's shade, the grout line (never
//           thinner than about a pixel, anti-aliased, fading into its average darkening) and the band colour (from the
//           tile's centre to the pixel's own, so a band's edge stops being ragged); the rounded edges also flatten once
//           they're under a few pixels wide (where they'd only glint), and lean less than the garden's (BEVEL)
//   normals the relief's normal goes to view space through the inverse transpose of the instance's turn and scale
//           (non-uniform now: trees are scaled less wide than tall), not the matrix itself
// The impostor bake (impostors.ts) draws the same patched materials, a garden-size tree standing in for the park's
// typical one (`bakeScale`), so the photos match the full trees: at the hand-over both are at the field's mean.
import * as THREE from 'three'

/** how much of the garden's rounded-edge lean the park's tiles keep */
const BEVEL = 0.55
/** the rows multiply with the tree's scale to this power, so its tiles grow by the rest: 0.5, a tree twice the garden's
 * has √2 times the rows, each tile √2 the garden's size (1: the garden's real tile size on every tree, a fine weave on
 * the big ones; 0: the garden's bricks scaled with the tree) */
const ROWS = 0.5
/** the tile's height on screen (px) under which it's the field's mean (value, tilt, grout, shingling), and over which
 * it's the whole mosaic */
const K_PX = [2, 6] as const
/** the tile's height on screen (px) over which a trunk's bark bands are the garden's, and under which they're softened to
 * BAND_FAR of their contrast (toward the palette's mean): they soften from further out than the tiles fade */
const BAND_PX = [4, 16] as const
const BAND_FAR = 0.3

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
    f = swap(f, '#include <common>', '#include <common>\nvarying vec3 vParkS;\nfloat parkK = 1.0;\nfloat parkPx = 1.0;', missing)
    // the tiles on the position scaled by the instance's scale to the power ROWS (the plane picked by the scaled surface's
    // normal); each tile's centre back in the tree's own frame for its region. The pixel's footprint on that grid (the
    // longer of its two sides) gives the tiles' size on screen, and so parkK: 1 while a tile is a clear square of
    // K_PX[1] px or more, 0 (the field's mean) at K_PX[0] px or less
    f = swap(
      f,
      'vec3 an = abs(on);',
      `vec3 an = abs(normalize(on / vParkS));
          vec3 parkG = pow(vParkS, vec3(${ROWS.toFixed(3)}));
          vec3 parkP = vObjPos * parkG;
          parkPx = max(length(dFdx(parkP)), length(dFdy(parkP))) + 1e-6;
          parkK = smoothstep(${K_PX[0].toFixed(2)}, ${K_PX[1].toFixed(2)}, uTile.y / parkPx);`,
      missing,
    )
    f = swap(f, 'vec2 ci = brickCell(planeUv(a, vObjPos), f, w, ctr);', 'vec2 ci = brickCell(planeUv(a, parkP), f, w, ctr);\n            ctr /= planeUv(a, parkG);', missing)
    // each tile's own value: toward the mean as the tiles shrink
    f = swap(f, 'float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y;', 'float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y * parkK;', missing)
    // the grout: the garden's line, but never under about a pixel wide (half a pixel each side, anti-aliased over one), so
    // it stays a line instead of breaking into dashes; it fades with the tiles' own variation into its average share
    // (the garden's line width over the tile's), so a tile never keeps a random shade without its outline
    f = swap(
      f,
      'float shade = mix(uLook.x, 1.0, smoothstep(-0.001, 0.0045, edge));',
      `float parkLine = smoothstep(-0.001 - 0.5 * parkPx, max(0.0045, 0.5 * parkPx) + 0.5 * parkPx, edge);
          float parkShare = min(1.0, 0.011 * (1.0 / (tw * uTile.x) + 1.0 / uTile.y));
          float shade = mix(uLook.x, 1.0, mix(1.0 - parkShare, parkLine, parkK));`,
      missing,
    )
    // the shingling, the lip's shade and each tile's tilt: their averages as the tiles shrink
    f = swap(f, 'shade *= mix(1.05, 0.94, tf.y);', 'shade *= mix(0.995, mix(1.05, 0.94, tf.y), parkK);', missing)
    if (f.includes('uRelief.w * smoothstep(0.6, 1.0, tf.y)')) {
      // the rounded edges flatten once they're under a few pixels wide (they'd only glint), and with the tiles
      f = swap(
        f,
        'g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z;',
        `g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z * ${BEVEL.toFixed(3)} * parkK * smoothstep(1.0, 3.0, uRelief.z * uTile.y / parkPx);`,
        missing,
      )
      f = swap(f, 'shade *= 1.0 - uRelief.w * smoothstep(0.6, 1.0, tf.y);', 'shade *= 1.0 - uRelief.w * mix(0.2, smoothstep(0.6, 1.0, tf.y), parkK);', missing)
    }
    f = swap(f, '* uLook.z * (1.0 - inkMask)', '* uLook.z * parkK * (1.0 - inkMask)', missing)
    // the bark's bands: each tile takes its centre's, so a band's edge steps tile by tile, jittered by the bricks; as the
    // tiles shrink, the band at the pixel itself instead (the region grid's own steady edge, not a ragged one). And the
    // bands themselves soften toward the palette's mean (a trunk's palette is all its bark tones) as the trunk gets small
    // on screen, earlier than the tiles fade and keeping BAND_FAR of their contrast, so a grove reads calm: up close the
    // garden's bands, from afar an even bark (the user: "the tree trunk mosaic pattern now looks patchy")
    f = swap(
      f,
      'diffuseColor.rgb = uPal[region] * v * shade;',
      `vec3 parkBand = parkK < 1.0 ? mix(uPal[paperRegion(vObjPos)], uPal[region], parkK) : uPal[region];
          vec3 parkMean = vec3(0.0);
          for (int i = 0; i < uPal.length(); i++) parkMean += uPal[i];
          parkMean /= float(uPal.length());
          float parkB = smoothstep(${BAND_PX[0].toFixed(2)}, ${BAND_PX[1].toFixed(2)}, uTile.y / parkPx);
          diffuseColor.rgb = mix(parkMean, parkBand, mix(${BAND_FAR.toFixed(2)}, 1.0, parkB)) * v * shade;`,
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
