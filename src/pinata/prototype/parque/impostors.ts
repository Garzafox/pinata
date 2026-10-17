// PROTOTYPE — the park's trees past the full ones as impostors: each kind's garden tree photographed from GRID × GRID
// directions over the upper hemisphere (a hemi-octahedral grid, the horizon round its edge), into two atlases:
//   albedo  the paper's own base colour (the materials' diffuseColor, caught at the end of their own shaders, so the
//           tile mosaic, the crepe's vertex colours and crinkles, the petals' cut-outs all come through), premultiplied
//           by coverage, sRGB
//   normal  the materials' own shading normal (tile relief, the fringe's unflipped backs, the petals' lean out of the
//           pompom), in the tree's frame, premultiplied the same way; its alpha the depth toward the frame's camera
// Premultiplied, so neither mips nor bilinear filtering bleed the empty background into the cut-out's edges. Each frame
// is fitted to the tree as seen from its direction (so the horizon frames, the views walking, fill their cells), all
// in one render per atlas. Each tree is then one quad, turned to the camera in the tree's own frame (so its yaw and
// squash come out right), showing the three frames nearest the view blended by their barycentric weights (sharpened),
// each sampled where the view actually meets the tree in that frame (one parallax step on its own depth), so they line
// up instead of ghosting and nothing jumps as the view passes from one frame to the next; lit by the scene's own lights
// and fog through MeshStandardMaterial's chunks with the atlas's normal (its averaged length kept, so a texel of scattered
// petals isn't lit as one flat face), as the paper is. On a multisampled canvas the cut-out's edge is alpha-to-coverage.
// The bake draws the park's own patch on the tile-mosaic wood (treePaper.ts) at the park's typical scale per kind.
// A tree swapping between full and impostor (impostorTrees.tsx) cross-fades over a fraction of a second (withSwap): on a
// multisampled canvas by alpha-to-coverage, the one coming in fading in over the other while that's still whole, then the
// one going out fading off it, so there's never a hole; without multisampling (phones), complementary halves of a 4×4
// screen door.
import * as THREE from 'three'
import type { TreeBuilt, TreeKind } from '../arboles/types'
import { bakeScale, parkPaper } from './treePaper'

/** frames per side (GRID² in all) */
export const GRID = 6
/** each frame's empty border, a share of the tree's half-size, so the mips have room to blur into */
const MARGIN = 0.07
/** the quad's size over the tree's: the frames either side of the view project a little wider than it */
const PAD = 1.1
/** the atlases' GPU memory for the four kinds together, mips included (bytes) */
const BUDGET = 32 * 1024 * 1024
/** at most this many px an atlas side (phones) */
const MAX_SIDE = 2048
/** the frames' blend: their barycentric weights to this power (sharper: less ghosting between them, but a quicker hand
 * from one to the next as the view turns) */
const SHARP = 1.6
/** the atlases' mip bias (below 0: sharper, and more shimmer as the view moves) */
const MIP_BIAS = -0.25
/** how much of each frame's depth the parallax step takes (1: all) */
const PARALLAX = 0.85

// ── the grid ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** a direction on the upper hemisphere for a point of the grid's square (0–1 each way): the diamond |x| + |z| ≤ 1 turned
 * 45° onto the square, y = 1 − |x| − |z| */
export function hemiDir(u: number, v: number, out = new THREE.Vector3()) {
  const a = u * 2 - 1
  const b = v * 2 - 1
  const x = (a + b) / 2
  const z = (a - b) / 2
  return out.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize()
}

/** the frame's right and up, looking back along `d` (a camera at the tree + d): right is level, up the rest */
export function frameBasis(d: THREE.Vector3, r: THREE.Vector3, u: THREE.Vector3) {
  r.set(d.z, 0, -d.x)
  if (r.lengthSq() < 1e-8) r.set(1, 0, 0)
  r.normalize()
  u.crossVectors(d, r)
}

const GLSL_GRID = /* glsl */ `
vec3 impDir(vec2 uv) {
  vec2 o = uv * 2.0 - 1.0;
  float x = (o.x + o.y) * 0.5;
  float z = (o.x - o.y) * 0.5;
  return normalize(vec3(x, 1.0 - abs(x) - abs(z), z));
}
vec2 impUV(vec3 d) {
  d.y = max(d.y, 0.0);
  d /= abs(d.x) + d.y + abs(d.z);
  return vec2(d.x + d.z, d.x - d.z) * 0.5 + 0.5;
}
void impBasis(vec3 d, out vec3 r, out vec3 u) {
  r = vec3(d.z, 0.0, -d.x);
  r = dot(r, r) < 1e-8 ? vec3(1.0, 0.0, 0.0) : normalize(r);
  u = cross(d, r);
}`

/** the 4×4 Bayer screen door: a threshold in (0, 1) for each pixel */
export const GLSL_SCREEN = /* glsl */ `
float impScreen(vec2 p) {
  p = mod(floor(p), 4.0);
  float lo = mod(2.0 * mod(p.x, 2.0) + 3.0 * mod(p.y, 2.0), 4.0);
  float hi = mod(2.0 * floor(p.x / 2.0) + 3.0 * floor(p.y / 2.0), 4.0);
  return (4.0 * lo + hi + 0.5) / 16.0;
}`

// ── the hand-over ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A swap's share, per instance (`fade`): 1 whole; p in (0, 1) coming in, p of the way; 2 + p going out, p of the way; 0
 * (impostors only) hidden. With coverage (a multisampled canvas) the fragment's alpha, through alpha-to-coverage: the one
 * coming in over the first half, the one going out over the second, so one of the two is always whole. Without, the
 * complementary shares of a 4×4 screen door (p of the pixels in, the rest out).
 */
const GLSL_FADE = /* glsl */ `
float impFade(float f) {
  #ifdef IMP_A2C
    return f < 0.999 ? min(1.0, 2.0 * f) : f > 1.5 ? min(1.0, 6.0 - 2.0 * f) : 1.0;
  #else
    float s = impScreen(gl_FragCoord.xy);
    return f < 0.999 ? step(s, f - 1e-4) : f > 1.5 ? step(f - 2.0, s) : 1.0;
  #endif
}`

/**
 * The full tree's half of a swap: each instance's `fade` (see GLSL_FADE), on a geometry carrying it as an instanced
 * attribute. With `coverage`, alpha-to-coverage, the canvas's own alpha left alone. Outside instancing it draws whole.
 */
export function withSwap<M extends THREE.Material>(m: M, coverage: boolean): M {
  if (m.userData.swap) return m
  m.userData.swap = true
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  if (coverage) {
    m.alphaToCoverage = true
    m.blending = THREE.CustomBlending
    m.blendSrc = THREE.OneFactor
    m.blendDst = THREE.ZeroFactor
    m.blendSrcAlpha = THREE.ZeroFactor
    m.blendDstAlpha = THREE.OneFactor
  }
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSwap;\n#ifdef USE_INSTANCING\nattribute float fade;\n#endif').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vSwap = fade;
      #else
        vSwap = 1.0;
      #endif`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${coverage ? '#define IMP_A2C\n' : ''}#include <common>\nvarying float vSwap;\n${GLSL_SCREEN}\n${GLSL_FADE}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat swapA = impFade(vSwap);\nif (swapA <= 0.0) discard;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = swapA;')
  }
  m.customProgramCacheKey = () => `${key()}-swap${coverage ? '-a2c' : ''}`
  m.needsUpdate = true
  return m
}

// ── baking ────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Impostor {
  kind: TreeKind
  /** the tree's middle and half-size (right, up) in any view, at garden size (the quad's size) */
  centre: THREE.Vector3
  half: THREE.Vector2
  /** per frame (i + j·GRID): the middle (right, up, from the tree's) and half-size of the rect it shows, before the
   * margin — each frame fitted to the tree as seen from its direction, so it fills its cell */
  frames: THREE.Vector4[]
  /** the tree's bounding radius about its middle: the depth's scale */
  radius: number
  /** px per frame */
  frame: [number, number]
  albedo: THREE.WebGLRenderTarget
  normal: THREE.WebGLRenderTarget
  /** GPU memory, mips included */
  bytes: number
}

export interface Impostors {
  kinds: Impostor[]
  bytes: number
  /** ms of each stretch the bake held the main thread (scene set-up, then each pass) */
  stalls: number[]
  dispose: () => void
}

/** the tree's middle, how far it reaches right and up in any view, and each frame's own rect */
function fit(built: TreeBuilt) {
  const box = new THREE.Box3()
  const pts: number[] = []
  let total = 0
  for (const m of built.meshes) total += m.geometry.attributes.position!.count
  const step = Math.max(1, Math.floor(total / 40000))
  for (const m of built.meshes) {
    const p = m.geometry.attributes.position!.array as Float32Array
    for (let i = 0; i < p.length / 3; i += step) pts.push(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!)
    m.geometry.computeBoundingBox()
    box.union(m.geometry.boundingBox!)
  }
  const centre = box.getCenter(new THREE.Vector3())
  const d = new THREE.Vector3()
  const r = new THREE.Vector3()
  const u = new THREE.Vector3()
  let U = 0
  let V = 0
  const rect = (i: number, j: number, n: number) => {
    hemiDir(i / (n - 1), j / (n - 1), d)
    frameBasis(d, r, u)
    let u0 = Infinity
    let u1 = -Infinity
    let v0 = Infinity
    let v1 = -Infinity
    for (let k = 0; k < pts.length; k += 3) {
      const x = pts[k]! - centre.x
      const y = pts[k + 1]! - centre.y
      const z = pts[k + 2]! - centre.z
      const a = x * r.x + y * r.y + z * r.z
      const b = x * u.x + y * u.y + z * u.z
      u0 = Math.min(u0, a)
      u1 = Math.max(u1, a)
      v0 = Math.min(v0, b)
      v1 = Math.max(v1, b)
    }
    U = Math.max(U, -u0, u1)
    V = Math.max(V, -v0, v1)
    return new THREE.Vector4((u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2)
  }
  const frames: THREE.Vector4[] = []
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) frames.push(rect(i, j, GRID))
  // a finer grid than the frames', so the quad fits views between them too
  const N = GRID * 2 - 1
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) rect(i, j, N)
  // the cell: as big as the largest horizon frame (the views walking), which every other frame is squeezed into
  let cu = 0
  let cv = 0
  frames.forEach((f, k) => {
    const i = k % GRID
    const j = Math.floor(k / GRID)
    if (i === 0 || j === 0 || i === GRID - 1 || j === GRID - 1) {
      cu = Math.max(cu, f.z)
      cv = Math.max(cv, f.w)
    }
  })
  return { centre, half: new THREE.Vector2(U, V), frames, cell: new THREE.Vector2(cu, cv), radius: box.getBoundingSphere(new THREE.Sphere()).radius }
}

/** the bake's switch, shared by every patched material: 0 albedo, 1 normal and depth; and the depth's frame (the
 * camera's z, the tree's radius) */
const BAKE = { value: 0 }
const BAKE_DEPTH = { value: new THREE.Vector2() }

/** a garden tree's material, for the bake: ends its own shader with its base colour or its shading normal (in the
 * object's frame) instead of the lit colour; returns the undo */
function forBake(m: THREE.Material) {
  const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer)
    shader.uniforms.uBake = BAKE
    shader.uniforms.uBakeDepth = BAKE_DEPTH
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBake;\nuniform vec2 uBakeDepth;\nuniform mat4 modelMatrix;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        // the depth: toward the frame's camera from the tree's middle, over its diameter, 0.5 at the middle
        gl_FragColor = uBake < 0.5
          ? vec4(diffuseColor.rgb, 1.0)
          : vec4(
              normalize(transpose(mat3(modelMatrix)) * inverseTransformDirection(normal, viewMatrix)) * 0.5 + 0.5,
              clamp((uBakeDepth.x - vViewPosition.z) / length(modelMatrix[0].xyz) / (2.0 * uBakeDepth.y) + 0.5, 0.0, 1.0)
            );`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-impostor-bake`
  m.needsUpdate = true
  return () => {
    if (own) m.onBeforeCompile = base
    else delete (m as Partial<THREE.Material>).onBeforeCompile
    if (ownKey) m.customProgramCacheKey = key
    else delete (m as Partial<THREE.Material>).customProgramCacheKey
    m.needsUpdate = true
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** each frame's scale into its cell (`cw` × `ch` px), after which its rect grows, along the axis with room to spare, to
 * the cell's (in place: the Impostor keeps them); and the largest scale, for the camera's depth */
function fitFrames(frames: THREE.Vector4[], [cw, ch]: [number, number]) {
  let top = 0
  const scales = frames.map((f) => {
    const sc = Math.min(cw / (2 * f.z * (1 + MARGIN)), ch / (2 * f.w * (1 + MARGIN)))
    f.z = cw / (2 * sc * (1 + MARGIN))
    f.w = ch / (2 * sc * (1 + MARGIN))
    top = Math.max(top, sc)
    return sc
  })
  return { scales, top }
}

interface Pass {
  input: { kind: TreeKind; built: TreeBuilt; scale: number; girth: number }[]
  fits: ReturnType<typeof fit>[]
  /** px per frame, per kind */
  sizes: [number, number][]
  scales: ReturnType<typeof fitFrames>[]
  /** what the bake draws with in place of each tree material: a copy of it as it was before the park patched it */
  stand: Map<THREE.Material, THREE.Material>
}

/**
 * Draws every kind's albedo and normals into the given targets (one pair per kind), a pass per frame, so the page never
 * stalls long; false if the page moved on, or the context was lost, first. Everything it makes besides the targets (the
 * multisampled scratch target, the copy's shader and quad, the trees' bake patches) it lets go of again, so the first
 * bake and each re-bake after a restore are the same run.
 */
async function drawAtlases(
  gl: THREE.WebGLRenderer,
  { input, fits, sizes, scales, stand }: Pass,
  targets: { albedo: THREE.WebGLRenderTarget; normal: THREE.WebGLRenderTarget }[],
  alive: () => boolean,
  stalls: number[],
) {
  const maxW = Math.max(...sizes.map((s) => s[0] * GRID))
  const maxH = Math.max(...sizes.map((s) => s[1] * GRID))
  const scratch = new THREE.WebGLRenderTarget(maxW, maxH, {
    samples: 4,
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: true,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  })
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, scale: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D src;\nuniform vec2 scale;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = texture(src, vUv * scale); }',
    depthTest: false,
    depthWrite: false,
  })
  const copyScene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat)
  quad.frustumCulled = false
  copyScene.add(quad)
  const copyCam = new THREE.OrthographicCamera()
  const was = { target: gl.getRenderTarget(), clear: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), autoClear: gl.autoClear }
  const restore = () => {
    gl.setRenderTarget(was.target)
    gl.setClearColor(was.clear, was.alpha)
    gl.autoClear = was.autoClear
  }
  // a context lost in the middle never settles three's compileAsync: the wait is raced against the loss, so the trees'
  // bake patches (below) come off again instead of staying on materials the park draws with. A run that starts on a
  // context already lost (a queued re-bake after a further loss, the first bake under one) hears no event: it starts
  // from the context's own state, so it ends at once instead of waiting for a compile that never settles
  let lost = gl.getContext().isContextLost()
  let wake = () => {}
  const loss = new Promise<void>((r) => (wake = r))
  const onLost = () => {
    lost = true
    wake()
  }
  gl.domElement.addEventListener('webglcontextlost', onLost)
  if (lost) wake()
  const live = () => alive() && !lost

  const d = new THREE.Vector3()
  const r = new THREE.Vector3()
  const u = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const m4 = new THREE.Matrix4()
  try {
    if (!live()) return false
    // the scratch target and the copy's shader made ready ahead, off the passes
    gl.initRenderTarget(scratch)
    await Promise.race([gl.compileAsync(copyScene, copyCam).catch(() => {}), loss])
    if (!live()) return false
    let t0 = performance.now()
    for (const [k, { built }] of input.entries()) {
      const { centre, frames, radius } = fits[k]!
      const [cw, ch] = sizes[k]!
      const W = cw * GRID
      const H = ch * GRID
      const { albedo, normal } = targets[k]!
      // one scene, all GRID² frames: a copy of the tree per frame, turned so that frame's view looks down −z and scaled
      // (evenly, so the materials' normals and their leans and tilts come out as they are) so its rect and margin fit its
      // cell of one orthographic view over the whole atlas, a unit a px
      const scene = new THREE.Scene()
      for (let i = 0; i < GRID; i++)
        for (let j = 0; j < GRID; j++) {
          hemiDir(i / (GRID - 1), j / (GRID - 1), d)
          frameBasis(d, r, u)
          // local → frame: x along r, y along u, z along d (toward the camera)
          basis.makeBasis(r, u, d).transpose()
          const f = frames[i + j * GRID]!
          const sc = scales[k]!.scales[i + j * GRID]!
          m4.makeTranslation((i + 0.5) * cw, (j + 0.5) * ch, 0)
            .multiply(new THREE.Matrix4().makeScale(sc, sc, sc))
            .multiply(new THREE.Matrix4().makeTranslation(-f.x, -f.y, 0))
            .multiply(basis)
            .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
          for (const part of built.meshes) {
            const mesh = new THREE.Mesh(part.geometry, stand.get(part.material)!)
            mesh.matrixAutoUpdate = false
            mesh.matrix.copy(m4)
            mesh.matrixWorld.copy(m4)
            mesh.frustumCulled = false
            scene.add(mesh)
          }
        }
      scene.matrixWorldAutoUpdate = false
      const camZ = radius * scales[k]!.top + 1
      const cam = new THREE.OrthographicCamera(0, GRID * cw, GRID * ch, 0, 0.01, camZ * 2)
      cam.position.set(0, 0, camZ)
      cam.updateMatrixWorld()
      const mats = [...new Set(built.meshes.map((m) => m.material))]
      for (const m of mats) bakeScale(parkPaper(m))?.set(input[k]!.girth, input[k]!.scale, input[k]!.girth)
      const undo = mats.map((m) => forBake(stand.get(m)!))
      try {
        scratch.viewport.set(0, 0, W, H)
        scratch.scissor.set(0, 0, W, H)
        scratch.scissorTest = true
        gl.setRenderTarget(scratch)
        // its parameters are taken now, for this target; left bound while it waits, the park's own
        // frames would draw into it and compile linear variants of every material
        const compiling = gl.compileAsync(scene, cam).catch(() => {})
        restore()
        stalls.push(performance.now() - t0)
        await Promise.race([compiling, loss])
        for (const [mode, target] of [
          [0, albedo],
          [1, normal],
        ] as const) {
          await nextFrame()
          if (!live()) throw new Error('stopped')
          t0 = performance.now()
          BAKE.value = mode
          BAKE_DEPTH.value.set(camZ, radius)
          gl.autoClear = false
          gl.setClearColor(0x000000, 0)
          // the bake scene has no lights: keep the park's pending shadow redraw for the park
          const shadows = gl.shadowMap.needsUpdate
          gl.shadowMap.needsUpdate = false
          gl.setRenderTarget(scratch)
          gl.clear(true, true, false)
          gl.render(scene, cam)
          gl.shadowMap.needsUpdate = shadows
          copyMat.uniforms.src!.value = scratch.texture
          ;(copyMat.uniforms.scale!.value as THREE.Vector2).set(W / maxW, H / maxH)
          gl.setRenderTarget(target)
          gl.render(copyScene, copyCam)
          restore()
          stalls.push(performance.now() - t0)
        }
        await nextFrame()
        t0 = performance.now()
      } catch {
        restore()
        undo.forEach((f) => f())
        return false
      }
      undo.forEach((f) => f())
    }
    return true
  } finally {
    gl.domElement.removeEventListener('webglcontextlost', onLost)
    stand.forEach((m) => m.dispose())
    scratch.dispose()
    copyMat.dispose()
    quad.geometry.dispose()
  }
}

/**
 * Bakes the four kinds' atlases, a pass per frame (albedo, then normals, per kind), so the page never stalls long.
 * `scale` per kind: the park's typical tree over the garden's, its height and its girth (treePlace.ts girthOf);
 * `count`: how many the park has. Each kind's share of BUDGET goes as √(its area in the park × its count): the common
 * kinds (encino, anacahuita: the groves, where the full trees are drawn in closest) get more px per metre than the few
 * big sabinos. The tile-mosaic wood is drawn with the park's patch (treePaper.ts) at the typical tree's scale, so its
 * tiles and grout come out as the full trees' do.
 * A lost WebGL context takes the atlases with it, and the park's materials hold on to their textures: when the context
 * comes back the same render targets (three allocates them anew at the first pass) are drawn again from the same
 * trees, which the tree set keeps until it disposes these, so the impostors light up without anyone rebuilding them.
 */
export async function bakeImpostors(
  gl: THREE.WebGLRenderer,
  input: { kind: TreeKind; built: TreeBuilt; scale: number; girth: number; count: number }[],
  alive: () => boolean,
): Promise<Impostors | null> {
  const fits = input.map((i) => fit(i.built))
  // each kind's atlas area at one px per park metre in its horizon frames (GRID² frames of 2U(1+m)·s by 2V(1+m)·s,
  // U and V the largest horizon frame's half-size), its density relative to the others ((count / area)^¼, so its
  // memory goes as √(area · count)), and the px per metre that fills the budget (2 atlases, 4 B a texel, mips 4/3)
  const areas = fits.map((f, k) => GRID * GRID * 4 * f.cell.x * f.cell.y * (1 + MARGIN) ** 2 * input[k]!.scale * input[k]!.girth)
  const dens = areas.map((a, k) => (Math.max(1, input[k]!.count) / a) ** 0.25)
  const total = areas.reduce((t, a, k) => t + a * dens[k]! ** 2, 0)
  const rho = Math.sqrt(BUDGET / (total * 2 * 4 * (4 / 3)))
  const sizes = fits.map((f, k) => {
    const s = Math.sqrt(input[k]!.scale * input[k]!.girth) * dens[k]! * rho
    let w = Math.floor(2 * f.cell.x * (1 + MARGIN) * s)
    let h = Math.floor(2 * f.cell.y * (1 + MARGIN) * s)
    const over = Math.max(1, (GRID * Math.max(w, h)) / MAX_SIDE)
    w = Math.floor(w / over)
    h = Math.floor(h / over)
    return [w, h] as [number, number]
  })
  // the bake draws copies of the tree materials, made now, while they are as the bake wants them (the park's patch on the
  // tile mosaic, nothing else): once the park has patched the originals (the swap's blending, its alpha, its fade) they
  // would not bake the same atlas, and the bake's own patch would show on the trees the park is drawing meanwhile
  const stand = new Map<THREE.Material, THREE.Material>()
  for (const { built } of input)
    for (const { material: m } of built.meshes)
      if (!stand.has(m)) {
        const c = parkPaper(m).clone()
        // (a copy keeps neither the shader's patches nor the uniforms the park's patch reads)
        c.onBeforeCompile = m.onBeforeCompile
        c.customProgramCacheKey = m.customProgramCacheKey
        c.userData = m.userData
        stand.set(m, c)
      }
  const pass: Pass = { input, fits, sizes, scales: fits.map((f, k) => fitFrames(f.frames, sizes[k]!)), stand }
  const kinds: Impostor[] = input.map(({ kind }, k) => {
    const { centre, half, frames, radius } = fits[k]!
    const [fw, fh] = sizes[k]!
    const albedo = new THREE.WebGLRenderTarget(fw * GRID, fh * GRID, {
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    const normal = new THREE.WebGLRenderTarget(fw * GRID, fh * GRID, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    const bytes = (albedo.width * albedo.height + normal.width * normal.height) * 4 * (4 / 3)
    return { kind, centre, half, frames, radius, frame: [fw, fh], albedo, normal, bytes }
  })
  let run = 0
  let gone = false
  let last: Promise<unknown> = Promise.resolve()
  const restored = () => {
    // each restore is its own run: a second loss in the middle of a re-bake leaves that one to the next, which waits
    // for it to unwind (it takes its patches off the trees' materials as it stops)
    const mine = ++run
    const current = () => alive() && !gone && mine === run
    last = last.then(() => current() && drawAtlases(gl, pass, kinds, current, [])).catch(() => {})
  }
  const dispose = () => {
    gone = true
    gl.domElement.removeEventListener('webglcontextrestored', restored)
    kinds.forEach((k) => (k.albedo.dispose(), k.normal.dispose()))
  }
  // the restore is heard from before the first draw: a context lost during it (the load's memory peak is when a phone's
  // GPU process is most likely to go) queues its re-bake behind that draw, and the set is kept, its targets empty until
  // then, rather than the park having no trees until a reload
  const stalls: number[] = []
  const first = drawAtlases(gl, pass, kinds, alive, stalls)
  last = first.catch(() => {})
  gl.domElement.addEventListener('webglcontextrestored', restored)
  const drawn = await first.catch((e) => (dispose(), Promise.reject(e)))
  if (!drawn && !alive()) {
    dispose()
    return null
  }
  const bytes = kinds.reduce((a, k) => a + k.bytes, 0)
  return { kinds, bytes, stalls: stalls.map(Math.round), dispose }
}

// ── drawing ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** one quad, facing +z, corners at ±1 */
export function impostorQuad() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  return g
}

/**
 * A kind's impostor material: MeshStandardMaterial (matte, as the paper is) whose quad turns to the camera and whose
 * colour and normal come from the atlases. Per instance: its matrix and tint (as the full trees'), and `fade` (see
 * GLSL_FADE): 0 hidden (it's a full tree; the quad collapses), 1 whole, or swapping with its full tree. With `coverage`
 * (a multisampled canvas), the cut-out's edge and the swap are alpha-to-coverage, the canvas's own alpha left alone.
 */
export function impostorMaterial(im: Impostor, coverage: boolean) {
  // with coverage, the atlas's own coverage is the fragment's (thin wisps stay as thin as the full tree's); without, cut
  // at half
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, alphaTest: coverage ? 0 : 0.5 })
  if (coverage) {
    m.alphaToCoverage = true
    m.blending = THREE.CustomBlending
    m.blendSrc = THREE.OneFactor
    m.blendDst = THREE.ZeroFactor
    m.blendSrcAlpha = THREE.ZeroFactor
    m.blendDstAlpha = THREE.OneFactor
  }
  const uniforms = {
    uAlbedo: { value: im.albedo.texture },
    uNormals: { value: im.normal.texture },
    uCentre: { value: im.centre },
    uHalf: { value: im.half },
    uFrames: { value: im.frames },
    uRadius: { value: im.radius },
    uGrid: { value: GRID },
    uInner: { value: 1 / (1 + MARGIN) },
    uPad: { value: PAD },
    uFramePx: { value: new THREE.Vector2(...im.frame) },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uCentre;
        uniform vec2 uHalf;
        uniform float uGrid;
        uniform float uPad;
        #define IMP_FRAMES ${GRID * GRID}
        uniform vec4 uFrames[IMP_FRAMES];
        vec4 impFrame(vec2 c) { return uFrames[int(c.x + 0.5) + int(c.y + 0.5) * ${GRID}]; }
        attribute float fade;
        varying vec2 vQ0;
        varying vec2 vQ1;
        varying vec2 vQ2;
        varying vec2 vC0;
        varying vec2 vC1;
        varying vec2 vC2;
        varying vec3 vW;
        varying vec3 vD;
        varying float vFade;
        varying mat3 vToView;
        ${GLSL_GRID}
        // where a point of the quad (p, from the middle) falls in the frame at grid cell c: along the view onto that
        // frame's plane, in its right and up over the tree's half-size
        vec2 impQ(vec3 p, vec2 c, vec3 d) {
          vec3 di = impDir(c / (uGrid - 1.0));
          vec3 r;
          vec3 u;
          impBasis(di, r, u);
          vec3 q = p - d * (dot(p, di) / max(dot(d, di), 0.2));
          vec4 f = impFrame(c);
          return (vec2(dot(q, r), dot(q, u)) - f.xy) / f.zw;
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        // the camera in the tree's own frame (its turn and its scale, wide × tall × wide, undone), so the view picked
        // and the quad's plane are the tree's as scaled
        `mat4 impWorld = modelMatrix * instanceMatrix;
        vec3 impCam = (inverse(impWorld) * vec4(cameraPosition, 1.0)).xyz;
        vec3 impD = normalize(impCam - uCentre);
        vec3 impR;
        vec3 impU;
        impBasis(impD, impR, impU);
        vec3 impP = (position.x * uHalf.x * impR + position.y * uHalf.y * impU) * uPad;
        vec3 transformed = fade < 0.0005 ? uCentre : uCentre + impP;
        vec2 impG = impUV(impD) * (uGrid - 1.0);
        vec2 impC = min(floor(impG), vec2(uGrid - 2.0));
        vec2 impF = impG - impC;
        if (impF.x + impF.y < 1.0) {
          vC0 = impC;
          vC1 = impC + vec2(1.0, 0.0);
          vC2 = impC + vec2(0.0, 1.0);
          vW = vec3(1.0 - impF.x - impF.y, impF.x, impF.y);
        } else {
          vC0 = impC + vec2(1.0, 1.0);
          vC1 = impC + vec2(0.0, 1.0);
          vC2 = impC + vec2(1.0, 0.0);
          vW = vec3(impF.x + impF.y - 1.0, 1.0 - impF.x, 1.0 - impF.y);
        }
        vQ0 = impQ(impP, vC0, impD);
        vQ1 = impQ(impP, vC1, impD);
        vQ2 = impQ(impP, vC2, impD);
        vD = impD;
        vFade = fade;
        vToView = mat3(viewMatrix) * transpose(inverse(mat3(impWorld)));`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `${coverage ? '#define IMP_A2C\n' : ''}#include <common>
        uniform sampler2D uAlbedo;
        uniform sampler2D uNormals;
        uniform float uRadius;
        #define IMP_FRAMES ${GRID * GRID}
        uniform vec4 uFrames[IMP_FRAMES];
        vec4 impFrame(vec2 c) { return uFrames[int(c.x + 0.5) + int(c.y + 0.5) * ${GRID}]; }
        uniform float uGrid;
        uniform float uInner;
        uniform vec2 uFramePx;
        varying vec2 vQ0;
        varying vec2 vQ1;
        varying vec2 vQ2;
        varying vec2 vC0;
        varying vec2 vC1;
        varying vec2 vC2;
        varying vec3 vW;
        varying vec3 vD;
        varying float vFade;
        varying mat3 vToView;
        ${GLSL_SCREEN}
        ${GLSL_FADE}
        ${GLSL_GRID}
        vec4 impTap(sampler2D t, vec2 c, vec2 q) {
          vec2 inside = step(abs(q), vec2(1.0));
          return texture(t, (c + 0.5 + 0.5 * clamp(q, -1.0, 1.0) * uInner) / uGrid, ${MIP_BIAS.toFixed(3)}) * inside.x * inside.y;
        }
        // one parallax step in the frame at grid cell c: where the view (v, toward the camera) crossing the frame's plane
        // at q meets the tree, by the frame's own depth there, back in the frame
        vec2 impStep(vec2 c, vec2 q, vec3 v) {
          vec3 d = impDir(c / (uGrid - 1.0));
          vec3 r;
          vec3 u;
          impBasis(d, r, u);
          float cover = impTap(uAlbedo, c, q).a;
          float h = cover > 0.02 ? (impTap(uNormals, c, q).a / cover - 0.5) * 2.0 * uRadius * ${PARALLAX.toFixed(3)} : 0.0;
          return q + h / max(dot(v, d), 0.2) * vec2(dot(v, r), dot(v, u)) / impFrame(c).zw;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 impW = pow(vW, vec3(${SHARP.toFixed(3)}));
        impW /= impW.x + impW.y + impW.z;
        vec3 impV = normalize(vD);
        // each frame stepped along the view on its own depth, so the three line up where the view meets the tree, and
        // as the view turns from one frame to the next nothing jumps
        vec2 impQ0 = impStep(vC0, vQ0, impV);
        vec2 impQ1 = impStep(vC1, vQ1, impV);
        vec2 impQ2 = impStep(vC2, vQ2, impV);
        vec4 impA = impW.x * impTap(uAlbedo, vC0, impQ0) + impW.y * impTap(uAlbedo, vC1, impQ1) + impW.z * impTap(uAlbedo, vC2, impQ2);
        float impSwap = impFade(vFade);
        if (impSwap <= 0.0 || impA.a < 0.02) discard;
        // the normals only for the pixels that stay: most of a crown's quad is empty air, and its three fetches would
        // go to the bin
        vec4 impN = impW.x * impTap(uNormals, vC0, impQ0) + impW.y * impTap(uNormals, vC1, impQ1) + impW.z * impTap(uNormals, vC2, impQ2);
        diffuseColor.rgb = impA.rgb / impA.a;
        // the cut-out's edge: soft where the atlas is minified (its mips' partial coverage is the tree's fine wisps), crisp
        // (a pixel's anti-aliasing) where it's magnified, so a near impostor's wide half-covered patches don't turn
        // into the coverage's dither
        float impTexels = length(fwidth(vQ0) * 0.5 * uInner * uFramePx);
        float impSoft = smoothstep(0.8, 2.0, impTexels);
        float impAw = max(fwidth(impA.a), 1e-3);
        diffuseColor.a = smoothstep(mix(0.3 - impAw, 0.1, impSoft), mix(0.3 + impAw, 0.5, impSoft), impA.a) * impSwap;
        vec3 impNormal = impN.rgb / impA.a * 2.0 - 1.0;
        float impLen = min(1.0, length(impNormal));`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `float faceDirection = 1.0;
        vec3 normal = normalize(vToView * impNormal) * impLen;
        vec3 nonPerturbedNormal = normal;`,
      )
  }
  m.customProgramCacheKey = () => `parque-impostor${coverage ? '-a2c' : ''}`
  return m
}
