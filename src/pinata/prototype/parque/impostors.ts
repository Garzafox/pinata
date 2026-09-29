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
// each sampled where the view actually meets the tree (one parallax step on the nearest frame's depth), so they line up
// instead of ghosting; lit by the scene's own lights and fog through MeshStandardMaterial's chunks with the atlas's
// normal (its averaged length kept, so a texel of scattered petals isn't lit as one flat face), as the paper is. On a
// multisampled canvas the cut-out's edge is alpha-to-coverage. A distance band hands each tree over between full and
// impostor: the two draw complementary halves of a 4×4 screen door, never a hole or a double.
import * as THREE from 'three'
import type { TreeBuilt, TreeKind } from '../arboles/types'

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

/** the band: x its near edge (m from the camera to a tree's foot), y its width; shared by every tree material */
export const BAND = { value: new THREE.Vector2(60, 8) }

/** the look, shared by the kinds' materials (tuned against the full trees; __trees.tune in dev): x the frames' blend
 * sharpness (weights to this power), y parallax on (1) or off, z the atlases' mip bias, w how much of the averaged
 * normal's shortness is kept (1: all, 0: renormalised) */
export const TUNE = { value: new THREE.Vector4(3, 1, -0.75, 1) }
/** more: x to y the coverage ramp (smoothstep), z a sun term for the normal's shortness (0: none) */
export const TUNE2 = { value: new THREE.Vector4(0.1, 0.5, 0, 0) }

/**
 * The full tree's half of the hand-over: in the band it draws the pixels the impostor leaves, the share of them falling
 * from all at the near edge to none at the far edge (by the camera's distance to the instance's foot, worked out the
 * same way as the impostor's). Outside instancing it draws whole.
 */
export function withBand<M extends THREE.Material>(m: M): M {
  if (m.userData.band) return m
  m.userData.band = true
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.uniforms.uBand = BAND
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uBand;\nvarying float vBandShare;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vBandShare = clamp((distance(cameraPosition, (modelMatrix * instanceMatrix)[3].xyz) - uBand.x) / uBand.y, 0.0, 1.0);
      #else
        vBandShare = 0.0;
      #endif`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vBandShare;\n${GLSL_SCREEN}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (impScreen(gl_FragCoord.xy) < vBandShare) discard;')
  }
  m.customProgramCacheKey = () => `${key()}-band`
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

/**
 * Bakes the four kinds' atlases, a pass per frame (albedo, then normals, per kind), so the page never stalls long.
 * `scale` per kind: the park's typical tree over the garden's; `count`: how many the park has. Each kind's share of
 * BUDGET goes as √(its area in the park × its count): the common kinds (encino, anacahuita: the groves, where the band
 * is drawn in closest) get more px per metre than the few big sabinos.
 */
export async function bakeImpostors(
  gl: THREE.WebGLRenderer,
  input: { kind: TreeKind; built: TreeBuilt; scale: number; count: number }[],
  alive: () => boolean,
): Promise<Impostors | null> {
  const fits = input.map((i) => fit(i.built))
  // each kind's atlas area at one px per park metre in its horizon frames (GRID² frames of 2U(1+m)·s by 2V(1+m)·s,
  // U and V the largest horizon frame's half-size), its density relative to the others ((count / area)^¼, so its
  // memory goes as √(area · count)), and the px per metre that fills the budget (2 atlases, 4 B a texel, mips 4/3)
  const areas = fits.map((f, k) => GRID * GRID * 4 * f.cell.x * f.cell.y * (1 + MARGIN) ** 2 * input[k]!.scale ** 2)
  const dens = areas.map((a, k) => (Math.max(1, input[k]!.count) / a) ** 0.25)
  const total = areas.reduce((t, a, k) => t + a * dens[k]! ** 2, 0)
  const rho = Math.sqrt(BUDGET / (total * 2 * 4 * (4 / 3)))
  const sizes = fits.map((f, k) => {
    const s = input[k]!.scale * dens[k]! * rho
    let w = Math.floor(2 * f.cell.x * (1 + MARGIN) * s)
    let h = Math.floor(2 * f.cell.y * (1 + MARGIN) * s)
    const over = Math.max(1, (GRID * Math.max(w, h)) / MAX_SIDE)
    w = Math.floor(w / over)
    h = Math.floor(h / over)
    return [w, h] as [number, number]
  })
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
  const kinds: Impostor[] = []
  const dropAll = () => {
    scratch.dispose()
    copyMat.dispose()
    quad.geometry.dispose()
  }
  const dispose = () => kinds.forEach((k) => (k.albedo.dispose(), k.normal.dispose()))
  const was = { target: gl.getRenderTarget(), clear: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), autoClear: gl.autoClear }
  const restore = () => {
    gl.setRenderTarget(was.target)
    gl.setClearColor(was.clear, was.alpha)
    gl.autoClear = was.autoClear
  }

  const d = new THREE.Vector3()
  const r = new THREE.Vector3()
  const u = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const m4 = new THREE.Matrix4()
  const stalls: number[] = []
  // the scratch target and the copy's shader made ready ahead, off the passes
  gl.initRenderTarget(scratch)
  await gl.compileAsync(copyScene, copyCam).catch(() => {})
  if (!alive()) {
    dropAll()
    return null
  }
  let t0 = performance.now()
  for (const [k, { kind, built }] of input.entries()) {
    const { centre, half, frames } = fits[k]!
    const [fw, fh] = sizes[k]!
    const W = fw * GRID
    const H = fh * GRID
    // one scene, all GRID² frames: a copy of the tree per frame, turned so that frame's view looks down −z and scaled
    // (evenly, so the materials' normals and their leans and tilts come out as they are) so its rect and margin fit its
    // cell of one orthographic view over the whole atlas, a unit a px; the frame's rect then grows, along the axis with
    // room to spare, to the cell's
    const cw = fw
    const ch = fh
    const radius = fits[k]!.radius
    const scene = new THREE.Scene()
    let top = 0
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        hemiDir(i / (GRID - 1), j / (GRID - 1), d)
        frameBasis(d, r, u)
        // local → frame: x along r, y along u, z along d (toward the camera)
        basis.makeBasis(r, u, d).transpose()
        const f = frames[i + j * GRID]!
        const sc = Math.min(cw / (2 * f.z * (1 + MARGIN)), ch / (2 * f.w * (1 + MARGIN)))
        f.z = cw / (2 * sc * (1 + MARGIN))
        f.w = ch / (2 * sc * (1 + MARGIN))
        top = Math.max(top, sc)
        m4.makeTranslation((i + 0.5) * cw, (j + 0.5) * ch, 0)
          .multiply(new THREE.Matrix4().makeScale(sc, sc, sc))
          .multiply(new THREE.Matrix4().makeTranslation(-f.x, -f.y, 0))
          .multiply(basis)
          .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
        for (const part of built.meshes) {
          const mesh = new THREE.Mesh(part.geometry, part.material)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(m4)
          mesh.matrixWorld.copy(m4)
          mesh.frustumCulled = false
          scene.add(mesh)
        }
      }
    scene.matrixWorldAutoUpdate = false
    const camZ = radius * top + 1
    const cam = new THREE.OrthographicCamera(0, GRID * cw, GRID * ch, 0, 0.01, camZ * 2)
    cam.position.set(0, 0, camZ)
    cam.updateMatrixWorld()
    const undo = [...new Set(built.meshes.map((m) => m.material))].map(forBake)
    const albedo = new THREE.WebGLRenderTarget(W, H, {
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    const normal = new THREE.WebGLRenderTarget(W, H, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    const bytes = (albedo.width * albedo.height + normal.width * normal.height) * 4 * (4 / 3)
    kinds.push({ kind, centre, half, frames, radius, frame: [fw, fh], albedo, normal, bytes })
    try {
      scratch.viewport.set(0, 0, W, H)
      scratch.scissor.set(0, 0, W, H)
      scratch.scissorTest = true
      gl.setRenderTarget(scratch)
      const compiling = gl.compileAsync(scene, cam).catch(() => {})
      stalls.push(performance.now() - t0)
      await compiling
      restore()
      for (const [mode, target] of [
        [0, albedo],
        [1, normal],
      ] as const) {
        await nextFrame()
        if (!alive()) throw new Error('stopped')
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
      dropAll()
      dispose()
      return null
    }
    undo.forEach((f) => f())
  }
  dropAll()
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
 * colour and normal come from the atlases. Per instance: its matrix and tint (as the full trees'), and `state`: 0 hidden
 * (it's a full tree, well inside the band), 1 sharing the band with its full tree, 2 alone (drawn whole). With
 * `coverage` (a multisampled canvas), the cut-out's edge is alpha-to-coverage, the canvas's own alpha left alone.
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
    uBand: BAND,
    uTune: TUNE,
    uTune2: TUNE2,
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
        uniform vec2 uBand;
        attribute float state;
        varying vec2 vQ0;
        varying vec2 vQ1;
        varying vec2 vQ2;
        varying vec2 vC0;
        varying vec2 vC1;
        varying vec2 vC2;
        varying vec3 vW;
        varying vec3 vD;
        varying float vShare;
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
        `mat4 impWorld = modelMatrix * instanceMatrix;
        vec3 impCam = (inverse(impWorld) * vec4(cameraPosition, 1.0)).xyz;
        vec3 impD = normalize(impCam - uCentre);
        vec3 impR;
        vec3 impU;
        impBasis(impD, impR, impU);
        vec3 impP = (position.x * uHalf.x * impR + position.y * uHalf.y * impU) * uPad;
        vec3 transformed = state < 0.5 ? uCentre : uCentre + impP;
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
        vShare = state > 1.5 ? 1.0 : clamp((distance(cameraPosition, impWorld[3].xyz) - uBand.x) / uBand.y, 0.0, 1.0);
        vToView = mat3(viewMatrix) * transpose(inverse(mat3(impWorld)));`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uAlbedo;
        uniform sampler2D uNormals;
        uniform vec4 uTune;
        uniform vec4 uTune2;
        uniform float uRadius;
        #define IMP_FRAMES ${GRID * GRID}
        uniform vec4 uFrames[IMP_FRAMES];
        vec4 impFrame(vec2 c) { return uFrames[int(c.x + 0.5) + int(c.y + 0.5) * ${GRID}]; }
        uniform float uGrid;
        uniform float uInner;
        varying vec2 vQ0;
        varying vec2 vQ1;
        varying vec2 vQ2;
        varying vec2 vC0;
        varying vec2 vC1;
        varying vec2 vC2;
        varying vec3 vW;
        varying vec3 vD;
        varying float vShare;
        varying mat3 vToView;
        ${GLSL_SCREEN}
        ${GLSL_GRID}
        vec4 impTap(sampler2D t, vec2 c, vec2 q) {
          vec2 inside = step(abs(q), vec2(1.0));
          return texture(t, (c + 0.5 + 0.5 * clamp(q, -1.0, 1.0) * uInner) / uGrid, uTune.z) * inside.x * inside.y;
        }
        // a point (from the tree's middle) in the frame at grid cell c, over the tree's half-size
        vec2 impAt(vec3 x, vec2 c) {
          vec3 r;
          vec3 u;
          impBasis(impDir(c / (uGrid - 1.0)), r, u);
          vec4 f = impFrame(c);
          return (vec2(dot(x, r), dot(x, u)) - f.xy) / f.zw;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 impW = pow(vW, vec3(uTune.x));
        impW /= impW.x + impW.y + impW.z;
        // where the view meets the tree: the nearest frame's depth where the view crosses its plane, one parallax step
        // along the view to it, and that point found in each of the three frames, so they line up instead of ghosting
        vec2 impCn = vC0;
        vec2 impQn = vQ0;
        if (vW.y > vW.x && vW.y >= vW.z) { impCn = vC1; impQn = vQ1; }
        else if (vW.z > vW.x && vW.z > vW.y) { impCn = vC2; impQn = vQ2; }
        vec3 impDn = impDir(impCn / (uGrid - 1.0));
        vec3 impRn;
        vec3 impUn;
        impBasis(impDn, impRn, impUn);
        vec3 impV = normalize(vD);
        float impCover = impTap(uAlbedo, impCn, impQn).a;
        float impDepth = impTap(uNormals, impCn, impQn).a;
        float impH = uTune.y > 0.5 && impCover > 0.02 ? (impDepth / impCover - 0.5) * 2.0 * uRadius : 0.0;
        vec4 impFn = impFrame(impCn);
        vec2 impQh = impQn + impH / max(dot(impV, impDn), 0.2) * vec2(dot(impV, impRn), dot(impV, impUn)) / impFn.zw;
        vec2 impPh = impQh * impFn.zw + impFn.xy;
        vec3 impX = impPh.x * impRn + impPh.y * impUn + impH * impDn;
        vec2 impQ0 = impAt(impX, vC0);
        vec2 impQ1 = impAt(impX, vC1);
        vec2 impQ2 = impAt(impX, vC2);
        vec4 impA = impW.x * impTap(uAlbedo, vC0, impQ0) + impW.y * impTap(uAlbedo, vC1, impQ1) + impW.z * impTap(uAlbedo, vC2, impQ2);
        vec4 impN = impW.x * impTap(uNormals, vC0, impQ0) + impW.y * impTap(uNormals, vC1, impQ1) + impW.z * impTap(uNormals, vC2, impQ2);
        if (impScreen(gl_FragCoord.xy) >= vShare) discard;
        if (impA.a < 0.02) discard;
        diffuseColor.rgb = impA.rgb / impA.a;
        diffuseColor.a = smoothstep(uTune2.x, uTune2.y, impA.a);
        vec3 impNormal = impN.rgb / impA.a * 2.0 - 1.0;
        float impLen = min(1.0, length(impNormal));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          totalEmissiveRadiance += (1.0 - impLen) * uTune2.z * directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI;
        #endif`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `float faceDirection = 1.0;
        vec3 normal = normalize(vToView * impNormal) * mix(1.0, impLen, uTune.w);
        vec3 nonPerturbedNormal = normal;`,
      )
  }
  m.customProgramCacheKey = () => `parque-impostor${coverage ? '-a2c' : ''}`
  return m
}
