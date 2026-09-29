// PROTOTYPE — the ground's far swatches (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §2), the impostor
// trick for the ground: at load, the ground's own near shader (groundMaterial.ts in bake mode: albedo only, one surface
// forced) is rendered on a flat square into a small target, read back, made seamless (the square's margin blended into
// its opposite edges) and packed as the layers of one mipmapped array texture. Past the near band the ground samples
// these instead of fading to one averaged colour, so a lawn far off still reads as paper leaves, a path as stones, all
// the way to the fog. The square is drawn at twice the swatch's resolution and averaged down (in linear colour), so a
// blade or a mortar line thinner than a swatch pixel is a softer line, not a broken one.
import * as THREE from 'three'

export const SURFACES = ['lawn', 'dry', 'shade', 'path', 'road', 'sand'] as const
export type Surface = (typeof SURFACES)[number]
/** px a side */
export const SWATCH = 256
/** m a side (5 cm a pixel) */
export const SWATCH_M = 12.8
/** px rendered past the swatch, for the seamless blend */
export const MARGIN = 64
/** the bake's supersampling: rendered at this many pixels a swatch pixel, each way */
const SUPER = 2
/** what the baked atlas holds: on the GPU its layers and their mips (a third more); in JS nothing once uploaded (the
 * bytes are let go then) */
export const SWATCH_BYTES = { gpu: Math.round(((SWATCH * SWATCH * 4 * SURFACES.length) * 4) / 3), cpu: 0 }

/** RGBA (size + margin)² → size², tiling without a seam: each of the first `margin` columns (rows) fades from the
 * source's column past the edge (size + i) to its own, so column 0 continues column size − 1 */
export function seamless(src: Uint8Array, size: number, margin: number) {
  const n = size + margin
  // horizontal: columns [0, margin) blend with [size, size + margin), on every source row
  const rows = new Uint8Array(size * n * 4)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < size; i++) {
      const t = i < margin ? i / margin : 1
      for (let c = 0; c < 4; c++) {
        const a = src[(j * n + i) * 4 + c]!
        const b = i < margin ? src[(j * n + i + size) * 4 + c]! : a
        rows[(j * size + i) * 4 + c] = Math.round(b * (1 - t) + a * t)
      }
    }
  // vertical: rows [0, margin) with [size, size + margin)
  const out = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    const t = j < margin ? j / margin : 1
    for (let i = 0; i < size; i++)
      for (let c = 0; c < 4; c++) {
        const a = rows[(j * size + i) * 4 + c]!
        const b = j < margin ? rows[((j + size) * size + i) * 4 + c]! : a
        out[(j * size + i) * 4 + c] = Math.round(b * (1 - t) + a * t)
      }
  }
  return out
}

// sRGB bytes ⇄ linear, for averaging the supersampled bake as light adds up
const TO_LINEAR = Float32Array.from({ length: 256 }, (_, v) => srgbToLinear(v / 255))
function srgbToLinear(c: number) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
function linearToSrgbByte(c: number) {
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, s)) * 255)
}

/** RGBA sRGB (n·f)² → n², each pixel the linear mean of its f × f block */
function shrink(src: Uint8Array, n: number, f: number) {
  const out = new Uint8Array(n * n * 4)
  const N = n * f
  const k = 1 / (f * f)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let r = 0
      let g = 0
      let b = 0
      for (let y = 0; y < f; y++)
        for (let x = 0; x < f; x++) {
          const o = ((j * f + y) * N + i * f + x) * 4
          r += TO_LINEAR[src[o]!]!
          g += TO_LINEAR[src[o + 1]!]!
          b += TO_LINEAR[src[o + 2]!]!
        }
      const o = (j * n + i) * 4
      out[o] = linearToSrgbByte(r * k)
      out[o + 1] = linearToSrgbByte(g * k)
      out[o + 2] = linearToSrgbByte(b * k)
      out[o + 3] = 255
    }
  return out
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** what each frame of the last bake cost on the main thread (ms), for the dev tools and the shots (dev only) */
export const bakeLog: { surface: Surface | 'compile'; ms: number; at: number }[] = []
const log = (e: (typeof bakeLog)[number]) => void (import.meta.env.DEV && bakeLog.push(e))

/** renders each surface (one a frame, read back without waiting on the GPU, so the page never stalls long), makes it
 * seamless and packs the array texture; null if the page moved on first */
export async function bakeSwatches(gl: THREE.WebGLRenderer, bakeMaterial: THREE.Material, setSurface: (k: number) => void, alive: () => boolean) {
  // (the page may have moved on, its material disposed, between the caller's frames and this one)
  if (!alive()) return null
  bakeLog.length = 0
  const n = SWATCH + MARGIN
  const N = n * SUPER
  const metres = (SWATCH_M * n) / SWATCH
  const target = new THREE.WebGLRenderTarget(N, N, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false })
  const scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(metres, metres).rotateX(-Math.PI / 2), bakeMaterial)
  // somewhere in the park's own range (the paper's hashes lose precision far from the origin), on dry land (the leaf
  // shader's sand is by height); the forced surface decides what's drawn, not the maps
  quad.position.set(160, 1, 160)
  const zero = new Float32Array(quad.geometry.attributes.position!.count)
  quad.geometry.setAttribute('dug', new THREE.BufferAttribute(zero, 1))
  quad.geometry.setAttribute('wall', new THREE.BufferAttribute(zero.slice(), 1))
  scene.add(quad)
  // straight down, world +x to the right and −z up: the read-back's first row is the square's +z edge
  const cam = new THREE.OrthographicCamera(-metres / 2, metres / 2, metres / 2, -metres / 2, 1, 100)
  cam.position.set(quad.position.x, quad.position.y + 50, quad.position.z)
  cam.up.set(0, 0, -1)
  cam.lookAt(quad.position)
  cam.updateMatrixWorld()
  const data = new Uint8Array(SWATCH * SWATCH * 4 * SURFACES.length)
  const px = new Uint8Array(N * N * 4)
  try {
    // compile the bake's program off the main thread first (its parameters are taken now, for this target)
    let t0 = performance.now()
    const was = gl.getRenderTarget()
    gl.setRenderTarget(target)
    const compiled = gl.compileAsync(scene, cam)
    gl.setRenderTarget(was)
    log({ surface: 'compile', ms: performance.now() - t0, at: t0 })
    await compiled
    if (!alive()) return null
    for (let k = 0; k < SURFACES.length; k++) {
      await nextFrame()
      if (!alive()) return null
      t0 = performance.now()
      const was = gl.getRenderTarget()
      setSurface(k)
      gl.setRenderTarget(target)
      gl.render(scene, cam)
      gl.setRenderTarget(was)
      let ms = performance.now() - t0
      await gl.readRenderTargetPixelsAsync(target, 0, 0, N, N, px)
      if (!alive()) return null
      t0 = performance.now()
      data.set(seamless(shrink(px, n, SUPER), SWATCH, MARGIN), k * SWATCH * SWATCH * 4)
      ms += performance.now() - t0
      log({ surface: SURFACES[k]!, ms, at: t0 })
    }
  } finally {
    target.dispose()
    quad.geometry.dispose()
  }
  const tex = new THREE.DataArrayTexture(data, SWATCH, SWATCH, SURFACES.length)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = gl.capabilities.getMaxAnisotropy()
  tex.needsUpdate = true
  // once on the GPU the JS copy goes (nothing uploads it again)
  tex.onUpdate = () => {
    ;(tex.image as { data: Uint8Array | null }).data = null
    tex.onUpdate = null
  }
  return tex
}
