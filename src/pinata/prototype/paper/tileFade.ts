// PROTOTYPE — the park's patch on a piñata's tile-mosaic paper (paper/tileMaterial.ts, left as it is: parque/treePaper.ts
// rewrites its lines word for word), for the piñatas drawn far away. A tile that is 1–2 px high has a random shade of its
// own, a grout line under a pixel wide and a tilt of its own: per pixel that is noise, and it shimmers as the piñata walks.
// So the tile's size on screen (the pixel's footprint on the rest-pose position, in tile heights) sets how much of the
// mosaic is drawn: all of it while a tile is K_PX[1] px high or more, the tile's AVERAGE at K_PX[0] px or less, everything
// that varies tile by tile going together: each tile's value, the grout's darkening (to its average share of the tile),
// the shingling, the lip's shade, the rounded edges' lean and the tile's tilt. The band colours are not touched: each tile
// still takes its centre's region, as up close (the trees' patch, parkPaper, softens the palette toward its mean as well:
// that is a tree look, a piñata's markings stay as they are). Idempotent; the lighter index levels (fauna/lod.ts) are only
// drawn once this has finished.
import type * as THREE from 'three'

/** the tile's height on screen (px) under which it's the tile's average, and over which it's the whole mosaic */
export const K_PX = [2, 5] as const

/** the tile-mosaic materials (paper/tileMaterial.ts), by their program key (as parque/treePaper.ts's isTiled) */
const isTiled = (m: THREE.Material) => m.customProgramCacheKey().startsWith('paper-tiles')

/** tileMaterial's lines this patch rewrites; each must be found, or the patch is skipped (and says so in dev) */
const swap = (src: string, from: string, to: string, missing: string[]) => {
  if (!src.includes(from)) missing.push(from)
  return src.replace(from, to)
}

/** materials whose shader the patch could not rewrite: left as built, and not patched again */
const broken = new WeakSet<THREE.Material>()

/** a faded material's own tile height (model units), read off its uniforms: `userData.tileFade.tileH` */
export const tileHeightOf = (m: THREE.Material) => (m.userData.tileFade as { tileH: number } | undefined)?.tileH

/** a faded material's programs with and without the fade, for the dev door's 'today' (fauna/lod.ts) */
const programs = new WeakMap<THREE.Material, { plain: Pick<THREE.Material, 'onBeforeCompile' | 'customProgramCacheKey'>; faded: Pick<THREE.Material, 'onBeforeCompile' | 'customProgramCacheKey'> }>()

/** dev only: a faded material back as it was built (`on` false) or faded again; it compiles the other program once. Needs
 * fadeTiles to have patched it; anything else is left alone. */
export function setTileFade(m: THREE.Material, on: boolean) {
  const p = programs.get(m)
  if (!p) return
  const to = on ? p.faded : p.plain
  if (m.onBeforeCompile === to.onBeforeCompile) return
  m.onBeforeCompile = to.onBeforeCompile
  m.customProgramCacheKey = to.customProgramCacheKey
  m.needsUpdate = true
}

/**
 * Fades a tile-mosaic material's per-tile detail to the tile's average by the tile's size on screen (see above); anything
 * else is handed back as it is. The material's own onBeforeCompile (the conejo's open mouth, the flat mouths) runs first,
 * and its program key gets '-fade'. Call it before the material's first compile, or it compiles twice (usePrecompile's
 * `prepare`, fauna/precompile.ts). A late part the park's night patch got to first (parque/night/material.ts) is wrapped
 * outside it: the stand-in has no fragment shader, which that patch leaves alone, and the real compile runs both.
 */
export function fadeTiles<M extends THREE.Material>(m: M): M {
  if (m.userData.tileFade || broken.has(m) || !isTiled(m)) return m
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  // the tile height is created inside tileMaterial's onBeforeCompile: caught by running it on a stand-in shader
  // (as treeLevels.ts reads the paper's uniforms)
  const stand = { uniforms: {} as Record<string, { value: { y: number } }>, vertexShader: '', fragmentShader: '' }
  try {
    base(stand as never, null as never)
  } catch {
    return m
  }
  if (!stand.uniforms.uTile) return m
  m.userData.tileFade = { tileH: stand.uniforms.uTile.value.y }
  const plain = { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey }
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    // a stand-in shader: nothing to patch
    if (!shader.fragmentShader) return
    const missing: string[] = []
    let f = shader.fragmentShader
    f = swap(f, '#include <common>', '#include <common>\nfloat fadeK = 1.0;', missing)
    // the pixel's footprint on the rest-pose position (the longer of its two sides) gives the tile's size on screen,
    // and so fadeK: 1 while a tile is K_PX[1] px high or more, 0 (the tile's average) at K_PX[0] px or less
    f = swap(
      f,
      'float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y;',
      `float fadePx = max(length(dFdx(vObjPos)), length(dFdy(vObjPos))) + 1e-6;
          fadeK = smoothstep(${K_PX[0].toFixed(2)}, ${K_PX[1].toFixed(2)}, uTile.y / fadePx);
          float v = 1.0 + (tileHash(tileId + 5.1) * 2.0 - 1.0) * uLook.y * fadeK;`,
      missing,
    )
    // the grout: its average share of the tile (the garden's line width over the tile's), as the trees' parkShare
    f = swap(
      f,
      'float shade = mix(uLook.x, 1.0, smoothstep(-0.001, 0.0045, edge));',
      `float fadeShare = min(1.0, 0.011 * (1.0 / (tw * uTile.x) + 1.0 / uTile.y));
          float shade = mix(uLook.x, 1.0, mix(1.0 - fadeShare, smoothstep(-0.001, 0.0045, edge), fadeK));`,
      missing,
    )
    // the shingling, the lip's shade and the rounded edges' lean: their averages as the tiles shrink
    f = swap(f, 'shade *= mix(1.05, 0.94, tf.y);', 'shade *= mix(0.995, mix(1.05, 0.94, tf.y), fadeK);', missing)
    if (f.includes('uRelief.w * smoothstep(0.6, 1.0, tf.y)')) {
      f = swap(f, 'g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z;', 'g -= sign(qt) * 6.0 * t * (1.0 - t) / uRelief.z * fadeK;', missing)
      f = swap(f, 'shade *= 1.0 - uRelief.w * smoothstep(0.6, 1.0, tf.y);', 'shade *= 1.0 - uRelief.w * mix(0.2, smoothstep(0.6, 1.0, tf.y), fadeK);', missing)
    }
    f = swap(f, '* uLook.z * (1.0 - inkMask)', '* uLook.z * fadeK * (1.0 - inkMask)', missing)
    if (missing.length && import.meta.env.DEV) console.warn(`fadeTiles: tileMaterial changed, not found:\n${missing.join('\n')}`)
    if (missing.length) {
      // (the shader stays as built, so the material is not faded: without this fauna/lod.ts, which gates the far level on
      // tileHeightOf, would draw the far mesh under the full per-tile noise)
      delete m.userData.tileFade
      broken.add(m)
      return
    }
    shader.fragmentShader = f
  }
  m.customProgramCacheKey = () => `${key()}-fade`
  if (import.meta.env.DEV) programs.set(m, { plain, faded: { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey } })
  m.needsUpdate = true
  return m
}
