// PROTOTYPE — any landmark past its full range as an impostor baked from its own built meshes (the near version, as
// drawn: its paper, its tiles faded to their average at the atlas's size, its lattices, its rails, its sign), after the
// park trees' (../parque/impostors.ts) but for one big building seen mostly from near the horizon:
//
//   views   rings of frames round the building (RINGS: elevation, how many round, their share of px per metre), the
//           most resolution and the most frames at the horizon (every view walking, the garden's), fewer and coarser up
//           to one straight down (the fly-over), and one ring looking up from below the building's middle (a walker's
//           view of the upper parts), which leaves out the lowest FLOOR m (only a ray going up uses it, and it would look
//           through the plaza's underside). Each frame is an orthographic view fitted to the building's silhouette from
//           that direction, packed into shelves (the rings in order).
//   atlases albedo  the materials' own base colour (caught at the end of their own shaders), premultiplied, sRGB, full size
//           normal  the shading normal in the frame's right and up (its toward-the-camera part rebuilt), the depth toward
//                   the frame's camera, and coverage; half size
//           glow ×2 the landmark effects' night light (../fx: patchFx) at full night, one per night look (photo,
//                   storybook), √-encoded over GLOW_MAX; alpha: the part's switch-on point (the cascade); half size
//           Premultiplied, so neither the mips nor bilinear filtering bleed the empty background into the edges.
//   drawing the building's bounding box (its back faces, so it works with the camera anywhere), each pixel casting its
//           own ray: the four frames nearest the ray's direction (two rings × two round each), each marched along the
//           ray through its own depth (front to back, then refined) to where the ray first gets behind a surface in that
//           frame, either just behind it or having crossed it since the last step (so they line up and nothing ghosts
//           as the view turns, however far the parts stand from the middle, and the ray slipping behind a lattice member
//           from the side doesn't count), blended by their bilinear weights (sharpened), a frame that saw the surface
//           far more edge-on than the camera does counting for less, and a frame the ray misses the building in counting
//           for less than one it meets it in. The hit point writes the depth (a little toward the camera: the trees in
//           front and behind and the ground at its foot come out right), sets the fog and the light's view direction;
//           the albedo and normal are lit by the scene's own lights through MeshStandard's chunks (noon, golden hour,
//           moonlight), the glow added as emissive, scaled by the sky's uNight per texel at its part's switch-on point
//           and eased between the looks by uLook. On a multisampled canvas the edge is alpha-to-coverage; without,
//           cut at half.
//   memory  every atlas's px from one density (px per metre at the horizon ring, the rest by their ring's share) that
//           fills BUDGET (mips included) at MAX_SIDE px wide, but no denser than PHONE_DENSITY on a phone (a small building
//           would otherwise be baked at 5 px/m, finer than the screen can tell at 250 m), and all the atlases together
//           within CEILING (the last ones to bake get the room that is left, or none).
//   bake    the landmark's meshes are drawn with cloned materials (the originals are never touched), a strip of shelves
//           at a time into a small multisampled target, one strip and one layer a frame, so the page never stalls.
import * as THREE from 'three'
import { CIELO, CIELO_GLSL } from '../cielo/uniforms'
import { isPhone } from '../jardin/quality'
import { frameBasis } from '../parque/impostors'
import { NIGHT_EMISSIVE } from './fx/night'

export interface Ring {
  /** elevation (degrees) */
  el: number
  /** frames round */
  n: number
  /** its share of the horizon ring's px per metre */
  w: number
}

/** the views: most at the horizon, where every walking view is, one ring looking up from below the middle (a walker's
 * view of the upper parts), from low to high; views from further below take the lowest ring */
export const RINGS: readonly Ring[] = [
  { el: -15, n: 20, w: 0.85 },
  { el: 0, n: 20, w: 1 },
  { el: 9, n: 16, w: 0.75 },
  { el: 22, n: 12, w: 0.6 },
  { el: 42, n: 9, w: 0.5 },
  { el: 66, n: 5, w: 0.42 },
  { el: 90, n: 1, w: 0.42 },
]
/** all the atlases' GPU memory, mips included (bytes) */
export const BUDGET = 24 * 2 ** 20
/** the densest a phone's atlas is baked (px per metre at the horizon ring). The budget fills a small building whatever
 *  its size: Niños came to 5.02 px/m, the pista 4.55 and the Casa Rosa 3.34, against Cintermex's 0.97, and the three
 *  held 69 MB of the 324 (now 47). The buildings under 3.2 keep what they have; not lower, since a 1.8 px/m Horno 3 was
 *  too soft (Landmark.tsx, 409c758) */
export const PHONE_DENSITY = 3.2
/** all the landmarks' atlases together (bytes): a guard for the next landmark, which would otherwise take 24 MB more on
 *  a phone that is already near its limit. Today's 14 come to 301 MB under the density cap (324 without), and the ceiling
 *  leaves them all what they have, with a little to spare for an edited building: not the 250 or 160 that would make
 *  the last ones to bake softer */
export const CEILING = 320 * 2 ** 20
/** a bake with less room than this under the ceiling doesn't happen (the far version stays): the atlas would be too soft to use */
const MIN_ROOM = 8 * 2 ** 20
/** the atlases baked and not yet disposed (bytes). Bakes run one at a time (./queue.ts), so what a bake finds here is what
 *  the others took */
let bakedBytes = 0
/** the albedo atlas's width (the others are half) */
const MAX_SIDE = 2048
/** each frame's empty border (px at full size), so the mips have room; frames sit on a grid of ALIGN px */
const PAD = 4
const ALIGN = 4
/** bytes per albedo texel: albedo 4, plus normal and two glows at a quarter the texels, 4 each; mips 4/3 */
const BYTES = (4 + 3) * (4 / 3)
/** the glow's range (it's √-encoded in 8 bits over this) */
const GLOW_MAX = 4
/** the frames' bilinear weights to this power (sharper: less ghosting, a quicker hand from one to the next); a
 * uniform, `IMPOSTOR_TUNING.sharp`, so a page can try others live */
export const IMPOSTOR_TUNING = { sharp: { value: 1.5 } }
const MIP_BIAS = -0.25
/** the frames looking up leave out the building's lowest this many metres (below a walker's camera) */
const FLOOR = 2.5
/** steps through a frame's depth to find where the ray meets the building (then five halvings); fewer on phones */
const MARCH = 32
const MARCH_PHONE = 16
/** a surface in a frame counts as this thick (m), plus a step, when the ray only just got behind it */
const THICK = 0.5
/** the depth written this far (m) toward the camera from the hit */
const DEPTH_BIAS = 2
/** a frame whose ray misses the building counts this much against the ones that meet it */
const MISS = 0.35
/** a crossing counts if the surface's depth changed by less than this many steps between two steps */
const CROSS = 2.5
/** the multisampled scratch's height (px): shelves are baked in strips of about this */
const STRIP = 256
/** how long a compile may take before its result is shown (or the bake goes on) anyway, ms: compileAsync never resolves
 *  on a lost context, and a bake waiting for it would hold the landmarks' bake queue (./queue.ts) for good */
export const COMPILE_WAIT = 3000

// ── the plan ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Frame {
  ring: number
  /** toward the camera, and the frame's right and up */
  d: THREE.Vector3
  r: THREE.Vector3
  u: THREE.Vector3
  /** the rect it shows: middle (right, up, from the building's middle) and half-size, metres, padding included */
  fit: THREE.Vector4
  /** its rect in the atlas (px, full size): x, y, w, h */
  px: [number, number, number, number]
  /** px per metre */
  rho: number
  /** how far the building reaches toward (and away from) the camera from its middle, metres */
  depth: [number, number]
}

export interface Plan {
  centre: THREE.Vector3
  radius: number
  box: THREE.Box3
  frames: Frame[]
  /** the albedo atlas (the others are half) */
  size: [number, number]
  /** px per metre at the horizon ring */
  density: number
  bytes: number
}

const DEG = Math.PI / 180

function ringDir(el: number, az: number, out: THREE.Vector3) {
  const c = Math.cos(el * DEG)
  return out.set(c * Math.sin(az), Math.sin(el * DEG), c * Math.cos(az))
}

/** the building's points (at most ~24k of them), bounds, middle and radius */
function pointsOf(meshes: readonly { geometry: THREE.BufferGeometry }[]) {
  const box = new THREE.Box3()
  let total = 0
  for (const m of meshes) total += m.geometry.attributes.position!.count
  const step = Math.max(1, Math.floor(total / 24000))
  const pts: number[] = []
  for (const m of meshes) {
    const p = m.geometry.attributes.position!.array as ArrayLike<number>
    for (let i = 0; i < p.length / 3; i += step) pts.push(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!)
    m.geometry.computeBoundingBox()
    box.union(m.geometry.boundingBox!)
  }
  const centre = box.getCenter(new THREE.Vector3())
  return { pts, box, centre, radius: box.getBoundingSphere(new THREE.Sphere()).radius }
}

const align = (x: number) => Math.ceil(x / ALIGN) * ALIGN

/** shelves, the rings in order, left to right: the rects at density `rho`, and the height they take */
function pack(rects: { ring: number; hx: number; hy: number }[], rho: number, W: number) {
  const out: [number, number, number, number][] = []
  let x = 0
  let y = 0
  let row = 0
  for (const f of rects) {
    const k = rho * RINGS[f.ring]!.w
    const w = align(2 * f.hx * k + 2 * PAD)
    const h = align(2 * f.hy * k + 2 * PAD)
    if (x + w > W) {
      y += row
      x = 0
      row = 0
    }
    out.push([x, y, w, h])
    x += w
    row = Math.max(row, h)
  }
  return { rects: out, height: y + row }
}

/** the frames, fitted to the building from each direction, at the density that fills the budget (or `maxDensity`, px per
 *  metre at the horizon ring, if that is less: the atlas is then smaller than the budget) */
export function planImpostor(meshes: readonly { geometry: THREE.BufferGeometry }[], budget = BUDGET, maxSide = MAX_SIDE, maxDensity = Infinity): Plan {
  const { pts, box, centre, radius } = pointsOf(meshes)
  const rects: { ring: number; d: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3; cx: number; cy: number; hx: number; hy: number; depth: [number, number] }[] = []
  RINGS.forEach((ring, k) => {
    for (let j = 0; j < ring.n; j++) {
      const d = ringDir(ring.el, (2 * Math.PI * j) / ring.n, new THREE.Vector3())
      const r = new THREE.Vector3()
      const u = new THREE.Vector3()
      frameBasis(d, r, u)
      let u0 = Infinity
      let u1 = -Infinity
      let v0 = Infinity
      let v1 = -Infinity
      let z0 = Infinity
      let z1 = -Infinity
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i]! - centre.x
        const y = pts[i + 1]! - centre.y
        const z = pts[i + 2]! - centre.z
        const a = x * r.x + y * r.y + z * r.z
        const b = x * u.x + y * u.y + z * u.z
        if (a < u0) u0 = a
        if (a > u1) u1 = a
        if (b < v0) v0 = b
        if (b > v1) v1 = b
        const c = x * d.x + y * d.y + z * d.z
        if (c < z0) z0 = c
        if (c > z1) z1 = c
      }
      rects.push({ ring: k, d, r, u, cx: (u0 + u1) / 2, cy: (v0 + v1) / 2, hx: (u1 - u0) / 2 + 0.5, hy: (v1 - v0) / 2 + 0.5, depth: [z0 - 0.5, z1 + 0.5] as [number, number] })
    }
  })
  // the densest that fits: W × H (H to 8 px) × BYTES within the budget
  const W = maxSide
  const fits = (rho: number) => {
    const p = pack(rects, rho, W)
    return Math.ceil(p.height / 8) * 8 * W * BYTES <= budget
  }
  let lo = 0.05
  let hi = 20
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) lo = mid
    else hi = mid
  }
  const rho = Math.min(lo, maxDensity)
  const packed = pack(rects, rho, W)
  const H = Math.ceil(packed.height / 8) * 8
  const frames: Frame[] = rects.map((f, i) => {
    const px = packed.rects[i]!
    const k = rho * RINGS[f.ring]!.w
    return { ring: f.ring, d: f.d, r: f.r, u: f.u, fit: new THREE.Vector4(f.cx, f.cy, px[2] / (2 * k), px[3] / (2 * k)), depth: f.depth, px, rho: k }
  })
  return { centre, radius, box, frames, size: [W, H], density: rho, bytes: W * H * BYTES }
}

// ── baking ────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LandmarkImpostor {
  plan: Plan
  /** per frame (a texel each): row 0 its direction, 1 its fit (middle, half-size, m), 2 its rect (uv), 3 its depth
   *  range (m) */
  frames: THREE.DataTexture
  albedo: THREE.WebGLRenderTarget
  normal: THREE.WebGLRenderTarget
  /** the night's glow: photo, storybook */
  glow: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  bytes: number
  /** ms the bake held the main thread, per step (set-up, compile, then each strip and layer) */
  stalls: number[]
  /** from the start to the last layer (ms, wall clock) */
  ms: number
  dispose: () => void
}

export interface BakeOptions {
  /** stop (the page moved on) */
  alive: () => boolean
  /** the atlases' bytes; default the least of BUDGET and what is left under CEILING */
  budget?: number
  maxSide?: number
  /** px per metre at the horizon ring, at most; default PHONE_DENSITY on a phone, none elsewhere */
  maxDensity?: number
}

/** the layers, in the order they're baked */
const LAYERS = ['albedo', 'normal', 'glow0', 'glow1'] as const
/** the bake's switch shared by the cloned materials: 0 albedo, 1 normal and depth, 2 glow; and the depth's frame
 *  (the camera's z, the building's radius) */
const BAKE = { value: 0 }
const BAKE_DEPTH = { value: new THREE.Vector2() }
const BAKE_FLOOR = { value: 0 }

/** a clone of the landmark's material that ends its own shader (and whatever the landmark effects added) with its base
 * colour, its normal and depth, or its night glow instead of the lit colour; the night read in the building's own frame
 * (not the frame's turned copy of it), the stoves' glow as seen from the frame's direction */
function bakeMaterial(src: THREE.Material) {
  const m = src.clone()
  // opaque: its alpha is written, not blended (see-through glass is solid from afar anyway)
  m.transparent = false
  m.alphaToCoverage = false
  const key = src.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    src.onBeforeCompile.call(m, shader, renderer)
    // the near/far hand-over's screen door (./fade.ts), if the landmark has one: whole
    if (shader.uniforms.uLod) shader.uniforms.uLod = { value: 1 }
    shader.uniforms.uImpBake = BAKE
    shader.uniforms.uImpBakeDepth = BAKE_DEPTH
    shader.uniforms.uImpBakeFloor = BAKE_FLOOR
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vImpRestY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvImpRestY = position.y;')
    const fx = shader.fragmentShader.includes('vFxLight')
    if (fx) {
      // the night's pattern (windows, lamp pools, heights) in the building's own frame
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', 'vFxPos = position;\n#include <project_vertex>')
      shader.fragmentShader = shader.fragmentShader
        .replace('vec3 toEye = cameraPosition - uFxOrigin - vFxPos;', 'vec3 toEye = normalize(transpose(mat3(modelMatrix)) * vec3(0.0, 0.0, 1.0));')
        .replace(NIGHT_EMISSIVE, NIGHT_EMISSIVE.replace('inverseTransformDirection(normal, viewMatrix)', 'transpose(mat3(modelMatrix)) * inverseTransformDirection(normal, viewMatrix)'))
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uImpBake;\nuniform vec2 uImpBakeDepth;\nuniform float uImpBakeFloor;\nuniform mat4 modelMatrix;\nvarying float vImpRestY;${fx ? '\n#define IMP_FX' : ''}`)
      // a frame looking up from below the middle leaves out what's lower than a walker's eye: only a ray going up (from
      // a camera above it) uses it, and it would meet the plaza's underside
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vImpRestY < uImpBakeFloor && transpose(mat3(modelMatrix))[2].y < -0.01) discard;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uImpBake < 0.5) {
          gl_FragColor = sRGBTransferOETF(vec4(diffuseColor.rgb, 1.0));
        } else if (uImpBake < 1.5) {
          // the frame's right and up of the normal (it faces the frame's camera), and the depth toward that camera from
          // the building's middle over its diameter, 0.5 at the middle
          gl_FragColor = vec4(
            clamp(normalize(normal).xy * 0.5 + 0.5, 0.0, 1.0),
            clamp((uImpBakeDepth.x - vViewPosition.z) / length(modelMatrix[0].xyz) / (2.0 * uImpBakeDepth.y) + 0.5, 0.0, 1.0),
            1.0
          );
        } else {
          #ifdef IMP_FX
            float impOn = vFxLight.z;
          #else
            float impOn = 0.0;
          #endif
          gl_FragColor = vec4(sqrt(clamp(totalEmissiveRadiance / ${GLOW_MAX.toFixed(1)}, 0.0, 1.0)), impOn);
        }`,
      )
  }
  m.customProgramCacheKey = () => `${key}|landmark-impostor-bake`
  return m
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

const COPY_FRAG = /* glsl */ `
uniform sampler2D src;
uniform vec2 scale;
uniform float srgb;
varying vec2 vUv;
vec3 impDecode(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  vec4 s = texture(src, vUv * scale);
  // the albedo came sRGB-encoded (premultiplied by the resolve): back to linear, premultiplied, for the sRGB atlas
  gl_FragColor = srgb > 0.5 ? (s.a > 0.0 ? vec4(impDecode(s.rgb / s.a) * s.a, s.a) : vec4(0.0)) : s;
}`

/** can this device take the impostor (a phone short of memory can't: the caller keeps its geometric far version) */
export function impostorFits(gl: THREE.WebGLRenderer, phone: boolean) {
  if (gl.capabilities.maxTextureSize < MAX_SIDE) return false
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return !(phone && mem !== undefined && mem < 4)
}

/**
 * Bakes a landmark's impostor from its built meshes (in its own frame, as the near version draws them), over a few
 * dozen frames. Null if stopped. The meshes and their materials aren't touched (cloned materials draw them).
 */
export async function bakeLandmarkImpostor(gl: THREE.WebGLRenderer, meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[], o: BakeOptions): Promise<LandmarkImpostor | null> {
  const start = performance.now()
  let t0 = start
  const stalls: number[] = []
  const budget = o.budget ?? Math.min(BUDGET, CEILING - bakedBytes)
  if (budget < MIN_ROOM) return null
  const plan = planImpostor(meshes, budget, o.maxSide, o.maxDensity ?? (isPhone() ? PHONE_DENSITY : Infinity))
  const [W, H] = plan.size
  const { frames, centre, radius } = plan

  // the frame table
  const data = new Float32Array(frames.length * 4 * 4)
  frames.forEach((f, i) => {
    data.set([f.d.x, f.d.y, f.d.z, f.ring], i * 4)
    data.set([f.fit.x, f.fit.y, f.fit.z, f.fit.w], (frames.length + i) * 4)
    data.set([f.px[0] / W, f.px[1] / H, f.px[2] / W, f.px[3] / H], (2 * frames.length + i) * 4)
    data.set([f.depth[0], f.depth[1], 0, 0], (3 * frames.length + i) * 4)
  })
  const table = new THREE.DataTexture(data, frames.length, 4, THREE.RGBAFormat, THREE.FloatType)
  table.needsUpdate = true

  const atlas = (w: number, h: number, srgb: boolean) => {
    const t = new THREE.WebGLRenderTarget(w, h, {
      colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    // (the perf panel's own line for them, jardin/ledger.ts)
    t.texture.userData.perf = 'impostors'
    return t
  }
  const albedo = atlas(W, H, true)
  const normal = atlas(W / 2, H / 2, false)
  const glow: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] = [atlas(W / 2, H / 2, false), atlas(W / 2, H / 2, false)]
  const targets = [albedo, normal, glow[0], glow[1]]
  const dispose = () => {
    table.dispose()
    for (const t of targets) t.dispose()
  }

  // the strips: runs of shelves about STRIP px tall
  const shelves = [...new Set(frames.map((f) => f.px[1]))].sort((a, b) => a - b)
  const shelfTop = (y: number) => Math.max(...frames.filter((f) => f.px[1] === y).map((f) => f.px[1] + f.px[3]))
  const strips: { y0: number; y1: number }[] = []
  for (const y of shelves) {
    const top = shelfTop(y)
    const last = strips.at(-1)
    if (last && top - last.y0 <= STRIP) last.y1 = Math.max(last.y1, top)
    else strips.push({ y0: y, y1: top })
  }
  const SH = Math.max(...strips.map((s) => s.y1 - s.y0))

  // one scene a strip: a copy of the building per frame, turned so that frame looks down −z, scaled to its px per
  // metre, moved into its rect of one orthographic view over the atlas (a unit a px)
  const mats = new Map<THREE.Material, THREE.Material>()
  for (const m of meshes) if (!mats.has(m.material)) mats.set(m.material, bakeMaterial(m.material))
  const top = Math.max(...frames.map((f) => f.rho))
  const camZ = radius * top + 220
  const basis = new THREE.Matrix4()
  const scenes = strips.map((s) => {
    const scene = new THREE.Scene()
    scene.matrixWorldAutoUpdate = false
    for (const f of frames) {
      if (f.px[1] < s.y0 || f.px[1] >= s.y1) continue
      basis.makeBasis(f.r, f.u, f.d).transpose()
      const m4 = new THREE.Matrix4()
        .makeTranslation(f.px[0] + f.px[2] / 2, f.px[1] + f.px[3] / 2, 0)
        .multiply(new THREE.Matrix4().makeScale(f.rho, f.rho, f.rho))
        .multiply(new THREE.Matrix4().makeTranslation(-f.fit.x, -f.fit.y, 0))
        .multiply(basis)
        .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
      for (const part of meshes) {
        const mesh = new THREE.Mesh(part.geometry, mats.get(part.material)!)
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(m4)
        mesh.matrixWorld.copy(m4)
        mesh.frustumCulled = false
        scene.add(mesh)
      }
    }
    const cam = new THREE.OrthographicCamera(0, W, s.y1, s.y0, 1, camZ * 2)
    cam.position.set(0, 0, camZ)
    cam.updateMatrixWorld()
    return { scene, cam, ...s }
  })

  const scratch = new THREE.WebGLRenderTarget(W, SH, {
    samples: 4,
    depthBuffer: true,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  })
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { src: { value: scratch.texture }, scale: { value: new THREE.Vector2(1, 1) }, srgb: { value: 0 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: COPY_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const copyScene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat)
  quad.frustumCulled = false
  copyScene.add(quad)
  const copyCam = new THREE.OrthographicCamera()
  const dropAll = () => {
    scratch.dispose()
    copyMat.dispose()
    quad.geometry.dispose()
    for (const m of mats.values()) m.dispose()
  }
  const was = { target: gl.getRenderTarget(), clear: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), autoClear: gl.autoClear }
  const restore = () => {
    gl.setRenderTarget(was.target)
    gl.setClearColor(was.clear, was.alpha)
    gl.autoClear = was.autoClear
  }
  gl.initRenderTarget(scratch)
  for (const t of targets) gl.initRenderTarget(t)
  stalls.push(performance.now() - t0)
  // the programs, ahead of the passes
  t0 = performance.now()
  gl.setRenderTarget(scratch)
  const compiling = Promise.all([gl.compileAsync(scenes[0]!.scene, scenes[0]!.cam), gl.compileAsync(copyScene, copyCam)]).catch(() => {})
  restore()
  stalls.push(performance.now() - t0)
  let giveUp = 0
  await Promise.race([compiling, new Promise<void>((r) => void (giveUp = window.setTimeout(r, COMPILE_WAIT)))])
  window.clearTimeout(giveUp)
  const night = CIELO.uniforms.uNight
  const look = CIELO.uniforms.uLook
  try {
    for (const s of scenes) {
      for (const [li, layer] of LAYERS.entries()) {
        await nextFrame()
        if (!o.alive()) throw new Error('stopped')
        t0 = performance.now()
        const target = targets[li]!
        const half = layer !== 'albedo'
        {
          const was2 = { night: night.value, look: look.value, shadows: gl.shadowMap.needsUpdate }
          BAKE.value = layer === 'albedo' ? 0 : layer === 'normal' ? 1 : 2
          BAKE_DEPTH.value.set(camZ, radius)
          BAKE_FLOOR.value = plan.box.min.y + FLOOR
          night.value = 1
          look.value = layer === 'glow1' ? 1 : 0
          // the bake has no lights: keep the page's pending shadow redraw for the page
          gl.shadowMap.needsUpdate = false
          gl.autoClear = false
          gl.setClearColor(0x000000, 0)
          const h = s.y1 - s.y0
          scratch.viewport.set(0, 0, W, h)
          scratch.scissor.set(0, 0, W, h)
          scratch.scissorTest = true
          gl.setRenderTarget(scratch)
          gl.clear(true, true, false)
          gl.render(s.scene, s.cam)
          copyMat.uniforms.srgb!.value = half ? 0 : 1
          ;(copyMat.uniforms.scale!.value as THREE.Vector2).set(1, h / SH)
          const k = half ? 0.5 : 1
          target.viewport.set(0, s.y0 * k, W * k, h * k)
          target.scissor.set(0, s.y0 * k, W * k, h * k)
          target.scissorTest = true
          gl.setRenderTarget(target)
          gl.render(copyScene, copyCam)
          target.scissorTest = false
          target.viewport.set(0, 0, target.width, target.height)
          night.value = was2.night
          look.value = was2.look
          gl.shadowMap.needsUpdate = was2.shadows
          restore()
        }
        stalls.push(performance.now() - t0)
      }
    }
  } catch {
    restore()
    dropAll()
    dispose()
    return null
  }
  dropAll()
  const bytes = plan.bytes
  bakedBytes += bytes
  let held = true
  const release = () => {
    dispose()
    if (held) bakedBytes -= bytes
    held = false
  }
  return { plan, frames: table, albedo, normal, glow, bytes, stalls: stalls.map((x) => Math.round(x * 10) / 10), ms: Math.round(performance.now() - start), dispose: release }
}

// ── drawing ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** the proxy the impostor is drawn on: the building's bounding box, a metre bigger each way */
export function impostorBox(im: LandmarkImpostor) {
  const b = im.plan.box.clone().expandByScalar(1)
  const size = b.getSize(new THREE.Vector3())
  const c = b.getCenter(new THREE.Vector3())
  return new THREE.BoxGeometry(size.x, size.y, size.z).translate(c.x, c.y, c.z)
}

/**
 * The impostor's material, for `impostorBox` in the landmark's own frame: MeshStandard (matte, as the paper is), each
 * pixel's colour, normal, glow and depth from the atlases along its own ray. With `coverage` (a multisampled canvas)
 * the edge is alpha-to-coverage, the canvas's own alpha left alone; without, cut at half.
 */
export function impostorMaterial(im: LandmarkImpostor, coverage: boolean, phone = false) {
  const march = phone ? MARCH_PHONE : MARCH
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.BackSide, alphaTest: coverage ? 0 : 0.5 })
  if (coverage) {
    m.alphaToCoverage = true
    m.blending = THREE.CustomBlending
    m.blendSrc = THREE.OneFactor
    m.blendDst = THREE.ZeroFactor
    m.blendSrcAlpha = THREE.ZeroFactor
    m.blendDstAlpha = THREE.OneFactor
  }
  const K = RINGS.length
  const starts: number[] = []
  RINGS.reduce((a, r) => (starts.push(a), a + r.n), 0)
  const uniforms = {
    uImpA: { value: im.albedo.texture },
    uImpN: { value: im.normal.texture },
    uImpE0: { value: im.glow[0].texture },
    uImpE1: { value: im.glow[1].texture },
    uImpFrames: { value: im.frames },
    uImpC: { value: im.plan.centre },
    uImpR: { value: im.plan.radius },
    uImpAtlas: { value: new THREE.Vector2(...im.plan.size) },
    uImpRingEl: { value: RINGS.map((r) => r.el * DEG) },
    uImpRingN: { value: RINGS.map((r) => r.n) },
    uImpRingStart: { value: starts },
    uImpSharp: IMPOSTOR_TUNING.sharp,
  }
  const f = (x: number) => x.toFixed(4)
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, CIELO.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vImpP;\nvarying vec3 vImpCam;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvImpP = position;\nvImpCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `${coverage ? '#define IMP_A2C\n' : ''}#include <common>
        ${CIELO_GLSL}
        #define IMP_K ${K}
        uniform mat4 modelMatrix;
        uniform mat4 projectionMatrix;
        uniform sampler2D uImpA;
        uniform sampler2D uImpN;
        uniform sampler2D uImpE0;
        uniform sampler2D uImpE1;
        uniform sampler2D uImpFrames;
        uniform vec3 uImpC;
        uniform float uImpR;
        uniform vec2 uImpAtlas;
        uniform float uImpRingEl[IMP_K];
        uniform float uImpRingN[IMP_K];
        uniform float uImpRingStart[IMP_K];
        uniform float uImpSharp;
        varying vec3 vImpP;
        varying vec3 vImpCam;
        void impBasis(vec3 d, out vec3 r, out vec3 u) {
          r = vec3(d.z, 0.0, -d.x);
          r = dot(r, r) < 1e-8 ? vec3(1.0, 0.0, 0.0) : normalize(r);
          u = cross(d, r);
        }
        vec4 impRow(float i, int row) { return texelFetch(uImpFrames, ivec2(int(i + 0.5), row), 0); }
        vec4 impSample(sampler2D t, vec4 rect, vec2 q, float lod) {
          if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return vec4(0.0);
          return textureLod(t, rect.xy + (q * 0.5 + 0.5) * rect.zw, max(lod, 0.0));
        }
        // one frame's share of the pixel: its ray (v, from the camera) in the frame's own terms, marched to where it
        // meets the building by the frame's own depth, then its colour, normal and glow there
        void impTap(float i, float w, vec3 v, float pix, inout vec4 aA, inout vec4 aN, inout vec4 aE, inout vec4 aY, inout float aT, inout float aW) {
          if (w < 0.004) return;
          vec3 d = impRow(i, 0).xyz;
          vec4 fit = impRow(i, 1);
          vec4 rect = impRow(i, 2);
          float vd = dot(v, d);
          if (vd > -0.03) return;
          vec3 r;
          vec3 u;
          impBasis(d, r, u);
          float t = dot(uImpC - vImpCam, d) / vd;
          vec3 X = vImpCam + v * t - uImpC;
          vec2 q0 = (vec2(dot(X, r), dot(X, u)) - fit.xy) / fit.zw;
          vec2 dq = vec2(dot(v, r), dot(v, u)) / (vd * fit.zw);
          // texels a pixel (the pixel's footprint where the ray meets the frame's plane)
          float tex = pix * t * rect.z * uImpAtlas.x / (2.0 * fit.z);
          float lod = log2(max(tex, 1e-4)) + ${f(MIP_BIAS)};
          // marched along the ray from the building's front to its back (in this frame's depth), to where it first
          // passes behind the frame's surface, then refined between the last two steps
          vec2 zr = impRow(i, 3).xy;
          float step = (zr.y - zr.x) / ${march.toFixed(1)};
          // what stands in the frame is only this thick (it isn't solid all the way back: a lattice's members aren't)
          float thick = step + ${THICK.toFixed(1)};
          float h = zr.y;
          float hit = 0.0;
          // a hit: the ray is behind the surface there, and either only just (within its thickness), or it crossed that
          // surface since the last step (its depth ran on smoothly: a wall seen at a slant in this frame, not the ray
          // slipping behind a member from the side)
          float szPrev = -1e4;
          float crossed = 0.0;
          for (int s = 0; s <= ${march}; s++) {
            vec4 n = impSample(uImpN, rect, q0 + dq * h, lod - 1.0);
            float sz = n.a > 0.3 ? (n.b / n.a - 0.5) * 2.0 * uImpR : -1e4;
            if (sz >= h && (sz - h < thick || (szPrev > -1e3 && szPrev < h + step && sz - szPrev < ${CROSS.toFixed(1)} * step))) {
              hit = 1.0;
              crossed = sz - h < thick ? 0.0 : 1.0;
              break;
            }
            szPrev = sz;
            h -= step;
          }
          aT += w * tex;
          // (a miss counts for less than a hit: a surface one frame sees edge-on, the plaza from the horizon, isn't there
          // in it, but is in the frames either side)
          if (hit < 0.5) {
            aW += w * ${MISS.toFixed(2)};
            return;
          }
          float hi = h + step;
          for (int s = 0; s < 5; s++) {
            float mid = 0.5 * (h + hi);
            vec4 n = impSample(uImpN, rect, q0 + dq * mid, lod - 1.0);
            float sz = n.a > 0.3 ? (n.b / n.a - 0.5) * 2.0 * uImpR : -1e4;
            if (sz >= mid && (crossed > 0.5 || sz - mid < thick)) h = mid;
            else hi = mid;
          }
          vec2 q = q0 + dq * h;
          vec4 A = impSample(uImpA, rect, q, lod);
          vec4 N = impSample(uImpN, rect, q, lod - 1.0);
          vec3 nf = vec3(0.0, 0.0, 1.0);
          if (N.a > 0.01) {
            nf.xy = N.rg / N.a * 2.0 - 1.0;
            nf.z = sqrt(max(0.0, 1.0 - dot(nf.xy, nf.xy)));
          }
          // a surface this frame saw much more edge-on than the camera sees it is a smear of a few texels there: trust
          // the frames that saw it at least as face on
          vec3 nb = nf.x * r + nf.y * u + nf.z * d;
          w *= clamp(nf.z / max(abs(dot(nb, v)), 0.05), 0.04, 1.0);
          aW += w;
          aA += w * A;
          if (A.a < 0.002) return;
          if (N.a > 0.01) {
            aN += w * N.a * vec4(nb, 1.0);
            if (uNight > 0.2) {
              vec3 e = vec3(0.0);
              float on = 0.0;
              if (uLook < 0.999) {
                vec4 E = impSample(uImpE0, rect, q, lod - 1.0);
                vec3 c = E.rgb / N.a;
                e += c * c * (1.0 - uLook);
                on += E.a / N.a * (1.0 - uLook);
              }
              if (uLook > 0.001) {
                vec4 E = impSample(uImpE1, rect, q, lod - 1.0);
                vec3 c = E.rgb / N.a;
                e += c * c * uLook;
                on += E.a / N.a * uLook;
              }
              // each part at its own point of the dusk (the cascade)
              aE += w * N.a * vec4(e * ${f(GLOW_MAX)} * smoothstep(on, on + 0.05, uNight), 1.0);
            }
          }
          aY += w * A.a * vec4(X + v * (h / vd), 1.0);
        }
        // a ring's two frames either side of the azimuth, and the share toward the second
        vec3 impRing(int k, float az) {
          float n = uImpRingN[k];
          float x = az / ${f(2 * Math.PI)} * n;
          float j = floor(x);
          float s = x - j;
          return vec3(uImpRingStart[k] + mod(j, n), uImpRingStart[k] + mod(j + 1.0, n), s);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 impV = normalize(vImpP - vImpCam);
        float impPix = length(fwidth(impV)) * 0.7071;
        vec3 impW = -impV;
        float impEl = max(asin(clamp(impW.y, -1.0, 1.0)), uImpRingEl[0]);
        float impAz = atan(impW.x, impW.z);
        impAz = impAz < 0.0 ? impAz + ${f(2 * Math.PI)} : impAz;
        int impK = 0;
        for (int k = 1; k < IMP_K - 1; k++) if (impEl >= uImpRingEl[k]) impK = k;
        float impTr = clamp((impEl - uImpRingEl[impK]) / (uImpRingEl[impK + 1] - uImpRingEl[impK]), 0.0, 1.0);
        vec3 impR0 = impRing(impK, impAz);
        vec3 impR1 = impRing(impK + 1, impAz);
        vec4 impWt = pow(vec4((1.0 - impTr) * (1.0 - impR0.z), (1.0 - impTr) * impR0.z, impTr * (1.0 - impR1.z), impTr * impR1.z), vec4(uImpSharp));
        impWt /= impWt.x + impWt.y + impWt.z + impWt.w;
        vec4 impA = vec4(0.0);
        vec4 impN = vec4(0.0);
        vec4 impE = vec4(0.0);
        vec4 impY = vec4(0.0);
        float impT = 0.0;
        float impWs = 0.0;
        impTap(impR0.x, impWt.x, impV, impPix, impA, impN, impE, impY, impT, impWs);
        impTap(impR0.y, impWt.y, impV, impPix, impA, impN, impE, impY, impT, impWs);
        impTap(impR1.x, impWt.z, impV, impPix, impA, impN, impE, impY, impT, impWs);
        impTap(impR1.y, impWt.w, impV, impPix, impA, impN, impE, impY, impT, impWs);
        impA /= max(impWs, 1e-4);
        if (impA.a < 0.02) discard;
        diffuseColor.rgb = impA.rgb / impA.a;
        // the edge: soft where the atlas is minified (its mips' partial coverage is the thin members), crisp (a
        // pixel's anti-aliasing) where it's magnified
        float impSoft = smoothstep(0.8, 2.0, impT);
        float impAw = max(fwidth(impA.a), 1e-3);
        diffuseColor.a = smoothstep(mix(0.3 - impAw, 0.1, impSoft), mix(0.3 + impAw, 0.5, impSoft), impA.a);
        vec3 impHit = (impY.w > 0.0 ? impY.xyz / impY.w : vImpP - uImpC) + uImpC;
        vec4 impView = viewMatrix * modelMatrix * vec4(impHit, 1.0);
        // the depth written a little toward the camera: the hit is only as good as the half-size depth atlas, and the
        // plaza must stay above the park's own ground it lies on
        vec4 impClip = projectionMatrix * viewMatrix * modelMatrix * vec4(impHit - impV * ${DEPTH_BIAS.toFixed(1)}, 1.0);
        gl_FragDepth = clamp(0.5 * impClip.z / impClip.w + 0.5, 0.0, 1.0);
        vec3 impViewPos = -impView.xyz;
        float impFogDepth = -impView.z;
        vec3 impNb = impN.w > 0.0 ? impN.xyz : impW;
        vec3 impEmit = impE.w > 0.0 ? impE.rgb / impE.w : vec3(0.0);
`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `float faceDirection = 1.0;
        vec3 normal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * impNb);
        vec3 nonPerturbedNormal = normal;`,
      )
      // without coverage, cut at half and whole (the canvas's alpha left opaque)
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n#ifndef IMP_A2C\ndiffuseColor.a = 1.0;\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += impEmit;')
      .replace('#include <lights_fragment_begin>', '#define vViewPosition impViewPos\n#include <lights_fragment_begin>')
      .replace('#include <fog_fragment>', '#define vFogDepth impFogDepth\n#include <fog_fragment>')
  }
  m.customProgramCacheKey = () => `edificios-landmark-impostor${coverage ? '-a2c' : ''}-${march}`
  return m
}
