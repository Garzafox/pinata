// PROTOTYPE — shared by the piñata studies: instanced paper flaps (the "fringe").
//   mode 'surface': each flap is a small card rooted on the surface, lying down along it and lifted a little at
//     its free end (a fixed 3D card). With `silhouette`, it shrinks where its surface faces the camera.
//   mode 'outline': flaps exist only at the silhouette and are built per frame in view space: a square card that
//     faces the camera, runs along the outline in the flap's direction and is lifted `lift` out from it, rooted
//     just inside the outline. Seen from any camera (and while the model moves) the outline gets a fringe of
//     square paper pieces — never edge-on slivers — and the interior stays a flat mosaic.
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import type { V3 } from './sdf'

export type Rgb = [number, number, number]

export interface Flap {
  /** root, on the surface */
  p: V3
  /** surface normal at the root */
  n: V3
  /** where the flap points, along the surface (need not be tangent; it's projected) */
  dir: V3
  /** how far the free end lifts off the surface (rad) */
  lift: number
  color: Rgb
  /** size multiplier */
  scale: number
  /** outline mode: turn within the outline by this much (rad) */
  spin?: number
  /** outline mode: turn the sheet about its length by this much (rad), so it's seen at an angle, not flat-on */
  tilt?: number
}

export interface FlapLook {
  width: number
  length: number
  /** how far the tip curls out, as a fraction of length */
  curl: number
  /**
   * shrink flaps whose surface faces the camera: facing ≥ hi → `min` size, facing ≤ lo → full size
   * (facing = |surface normal · view direction|)
   */
  silhouette: { lo: number; hi: number; min: number } | null
  /** default 'surface' */
  mode?: 'surface' | 'outline'
}

/** A seeded random stream (Park–Miller), so flap layouts are stable between runs. */
export function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Random points (with normals) on a mesh, `density` per unit² of surface. */
export function sampleSurface(geo: THREE.BufferGeometry, density: number, rand: () => number): { p: V3; n: V3 }[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const index = geo.index!
  let area = 0
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    A.fromBufferAttribute(pos, index.getX(i))
    B.fromBufferAttribute(pos, index.getX(i + 1))
    C.fromBufferAttribute(pos, index.getX(i + 2))
    area += B.sub(A).cross(C.sub(A)).length() / 2
  }
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(geo))
  ;(sampler as unknown as { randomFunction: () => number }).randomFunction = rand
  sampler.build()
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const out: { p: V3; n: V3 }[] = []
  for (let i = 0, count = Math.round(area * density); i < count; i++) {
    sampler.sample(p, n)
    out.push({ p: p.toArray() as V3, n: n.normalize().toArray() as V3 })
  }
  return out
}

function flapGeometry(look: FlapLook) {
  const { width: w, length: l } = look
  // 2 columns × 3 rows of vertices (4 triangles): nothing varies across the width (the curl and the shade go by k
  // alone, the rim is per pixel: see RIM), so the middle column only added triangles
  const g = new THREE.PlaneGeometry(w, l, 1, 2)
  g.translate(0, -l / 2, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const k = -pos.getY(i) / l // 0 root … 1 tip
    pos.setZ(i, k * k * l * look.curl)
    // the free edge catches the light (the rim, a touch darker like the body tiles' edges, is per pixel: see RIM)
    const shade = 0.84 + 0.26 * k
    colors.set([shade, shade, shade], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

// The flap's rim, per pixel from the plane's uv (u across, v 1 at the root and 0 at the tip: k along the length is
// 1 - v): 0.88 along both sides and across the tip, 1 in the middle of the root half, blended between, as the old
// 3×3 vertex grid made it (half the triangles now). Left out, every flap would come out a shade lighter than before.
const RIM = {
  head: `
    varying float vFlapU;
    varying float vFlapK;`,
  vertex: `
    vFlapU = uv.x;
    vFlapK = 1.0 - uv.y;`,
  fragment: `
    float flapA = abs(2.0 * vFlapU - 1.0);
    float flapT = clamp(2.0 * vFlapK - 1.0, 0.0, 1.0);
    diffuseColor.rgb *= 1.0 - 0.12 * (1.0 - (1.0 - flapA) * (1.0 - flapT));`,
}

const OUTLINE_VERTEX = {
  head: `
    attribute vec3 aN;
    attribute vec3 aDir;
    attribute vec4 aParams; // lift, spin, scale, tilt
    uniform vec3 uSil;
    uniform float uFade;`,
  // the flap's frame, in view space
  frame: `
    vec4 fRoot = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 fV = normalize(-fRoot.xyz);
    vec3 fN = normalize(mat3(modelViewMatrix) * aN);
    float fFacing = abs(dot(fN, fV));
    float fSc = aParams.z * (1.0 - smoothstep(uSil.x, uSil.y, fFacing));
    fSc *= uFade;
    vec3 fOut = fN - fV * dot(fN, fV);
    fOut = dot(fOut, fOut) < 1e-8 ? vec3(1.0, 0.0, 0.0) : normalize(fOut);
    vec3 fT = mat3(modelViewMatrix) * aDir;
    fT -= fV * dot(fT, fV);
    fT -= fOut * dot(fT, fOut);
    fT = dot(fT, fT) < 1e-8 ? cross(fV, fOut) : normalize(fT);
    fT = normalize(fT * cos(aParams.y) + cross(fV, fT) * sin(aParams.y));
    vec3 fL = normalize(fT * cos(aParams.x) + fOut * sin(aParams.x));
    // a thin sheet: turned about its length so it's seen at an angle (foreshortened, and lit on its own)
    vec3 fW = normalize(cross(fV, fL));
    fW = normalize(fW * cos(aParams.w) + fV * sin(aParams.w));
    vec3 fF = normalize(cross(fW, fL));
    fF = dot(fF, fV) < 0.0 ? -fF : fF;`,
  project: `
    vec4 mvPosition = vec4(fRoot.xyz + (fW * transformed.x - fL * transformed.y + fV * transformed.z) * fSc, 1.0);
    gl_Position = projectionMatrix * mvPosition;`,
}

/**
 * Flaps riding several bones in one draw call: `bone[i]` is flap i's bone, and `matrices[b]` (kept up to date before
 * each draw, see riggedFlaps) takes bone b's rest-pose coordinates to the mesh's own space. Each flap is placed
 * as if it hung under that bone, so the flaps of every bone share one mesh instead of one mesh per bone.
 */
export interface FlapRig {
  bone: ArrayLike<number>
  matrices: THREE.Matrix4[]
}

export function flapMesh(flaps: Flap[], look: FlapLook, rig: FlapRig | null = null): THREE.InstancedMesh {
  const outline = look.mode === 'outline'
  const geo = flapGeometry(look)
  const normals = new Float32Array(flaps.length * 3)
  flaps.forEach((f, i) => normals.set(f.n, i * 3))
  geo.setAttribute('aN', new THREE.InstancedBufferAttribute(normals, 3))
  if (rig) geo.setAttribute('aBone', new THREE.InstancedBufferAttribute(Float32Array.from(rig.bone), 1))
  if (outline) {
    const dirs = new Float32Array(flaps.length * 3)
    const params = new Float32Array(flaps.length * 4)
    flaps.forEach((f, i) => {
      dirs.set(f.dir, i * 3)
      params.set([f.lift, f.spin ?? 0, f.scale, f.tilt ?? 0], i * 4)
    })
    geo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dirs, 3))
    geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4))
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
  const sil = look.silhouette
  // rigged: every use of instanceMatrix (the flap's root and, in three's own chunks, its normal) takes the bone's
  // matrix too (a macro is never expanded inside itself, so the attribute stays reachable); and the outline and
  // silhouette frames turn the flap's rest-pose normal and direction by it
  const boneUniform = rig ? { value: rig.matrices } : null
  // every flap's size, scaled: 1 is as built; the far LOD fades the flaps out through it rather than toggling them
  const fade = { value: 1 }
  const rigHead = rig
    ? `
    attribute float aBone;
    uniform mat4 uBones[${rig.matrices.length}];
    #define instanceMatrix (uBones[int(aBone + 0.5)] * instanceMatrix)`
    : ''
  const restMV = rig ? 'mat3(modelViewMatrix * uBones[int(aBone + 0.5)])' : 'mat3(modelViewMatrix)'
  /** the flap's placement in the vertex shader (`lit`: a lit material, which also turns its normal) */
  const place = (shader: THREE.WebGLProgramParametersWithUniforms, lit: boolean) => {
    if (boneUniform) shader.uniforms.uBones = boneUniform
    shader.uniforms.uFade = fade
    if (outline) {
      const o = sil ?? { lo: 0.25, hi: 0.5, min: 0 }
      shader.uniforms.uSil = { value: new THREE.Vector3(o.lo, o.hi, o.min) }
      const frame = OUTLINE_VERTEX.frame.replaceAll('mat3(modelViewMatrix)', restMV)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${rigHead}${OUTLINE_VERTEX.head}`)
      shader.vertexShader = lit
        ? shader.vertexShader
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${frame}`)
            // lit like the surface at the outline, turned a little toward the viewer
            .replace('#include <normal_vertex>', `#include <normal_vertex>\n    vNormal = normalize(fF + fN * 0.5);`)
            .replace('#include <project_vertex>', OUTLINE_VERTEX.project)
        : shader.vertexShader.replace('#include <project_vertex>', frame + OUTLINE_VERTEX.project)
      return
    }
    if (!sil) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${rigHead}\nuniform float uFade;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= uFade;')
      return
    }
    shader.uniforms.uSil = { value: new THREE.Vector3(sil.lo, sil.hi, sil.min) }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>${rigHead}
        attribute vec3 aN;
        uniform vec3 uSil;
        uniform float uFade;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 root = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vec3 nv = normalize(${restMV} * aN);
          float facing = abs(dot(nv, normalize(-root.xyz)));
          transformed *= mix(1.0, uSil.z, smoothstep(uSil.x, uSil.y, facing));
        }
        transformed *= uFade;`,
      )
  }
  material.onBeforeCompile = (shader) => {
    // both sides of a flap are lit as its outer face: seen from behind they'd otherwise go dark
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'),
    )
    place(shader, true)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${RIM.head}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${RIM.vertex}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${RIM.head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${RIM.fragment}`)
  }
  const key = (outline ? 'paper-flaps-outline' : sil ? 'paper-flaps-sil' : 'paper-flaps') + (rig ? `-rig${rig.matrices.length}` : '')
  material.customProgramCacheKey = () => key
  // the "Mesh only" view's material for these flaps (see AnimPanel's SceneStats): its plain white edges, placed as the
  // flaps are (a scene-wide override material would draw every flap as a bare square at its root, even the ones the
  // outline shrinks away)
  const wireMaterial = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, wireframe: true, transparent: true, opacity: 0.6 })
  wireMaterial.forceSinglePass = true
  wireMaterial.onBeforeCompile = (shader) => {
    // (plain white: the flaps' per-instance colours would tint it)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '')
    place(shader, false)
  }
  wireMaterial.customProgramCacheKey = () => `${key}-wire`
  material.addEventListener('dispose', () => wireMaterial.dispose())
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, flaps.length))
  mesh.userData.wireMaterial = wireMaterial
  // what the far LOD drives: the size uniform's object (see `fade`) and how the flaps are placed
  mesh.userData.flapFade = fade
  mesh.userData.flapMode = outline ? 'outline' : 'surface'
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const n = new THREE.Vector3()
  const d = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  flaps.forEach((f, i) => {
    c.setRGB(f.color[0] / 255, f.color[1] / 255, f.color[2] / 255, THREE.SRGBColorSpace)
    mesh.setColorAt(i, c)
    if (outline) {
      // the frame is built in the shader; the instance only carries the root
      mesh.setMatrixAt(i, m.makeTranslation(f.p[0], f.p[1], f.p[2]))
      return
    }
    n.set(...f.n).normalize()
    d.set(...f.dir)
    d.addScaledVector(n, -n.dot(d))
    if (d.lengthSq() < 1e-6) d.set(1, 0, 0).addScaledVector(n, -n.x)
    d.normalize()
    d.multiplyScalar(Math.cos(f.lift)).addScaledVector(n, Math.sin(f.lift)).normalize()
    y.copy(d).negate()
    x.crossVectors(y, n).normalize()
    z.crossVectors(x, y).normalize()
    m.makeBasis(x.multiplyScalar(f.scale), y.multiplyScalar(f.scale), z.multiplyScalar(f.scale))
    m.setPosition(f.p[0] - n.x * 0.001, f.p[1] - n.y * 0.001, f.p[2] - n.z * 0.001)
    mesh.setMatrixAt(i, m)
  })
  mesh.count = flaps.length
  mesh.frustumCulled = false
  return mesh
}

/** one bone's (or any moving part's) flaps: laid out in `parent`'s own coordinates, as if added under it */
export interface FlapSet {
  flaps: Flap[]
  look: FlapLook
  parent: THREE.Object3D
}

/**
 * Every set's flaps merged into one mesh per look (sets whose looks are equal share a mesh), each flap still riding
 * its own parent: one draw call per look instead of one per bone. Add the meshes anywhere in the same scene (the
 * rig's group); before each draw a mesh reads its parents' world matrices, so the stage needs no per-frame call.
 */
export function riggedFlaps(sets: FlapSet[]): THREE.InstancedMesh[] {
  const parents = [...new Set(sets.filter((s) => s.flaps.length).map((s) => s.parent))]
  const matrices = parents.map(() => new THREE.Matrix4())
  // looks equal in value share a mesh, even as separate objects
  const byLook = new Map<string, { look: FlapLook; flaps: Flap[]; bone: number[] }>()
  for (const s of sets) {
    if (!s.flaps.length) continue
    const key = JSON.stringify(s.look)
    const g = byLook.get(key) ?? { look: s.look, flaps: [], bone: [] }
    const b = parents.indexOf(s.parent)
    for (const f of s.flaps) {
      g.flaps.push(f)
      g.bone.push(b)
    }
    byLook.set(key, g)
  }
  const toMesh = new THREE.Matrix4()
  return [...byLook.values()].map(({ look, ...g }) => {
    const mesh = flapMesh(g.flaps, look, { bone: g.bone, matrices })
    // the scene's world matrices are up to date by now (the renderer updates them before drawing)
    mesh.onBeforeRender = () => {
      toMesh.copy(mesh.matrixWorld).invert()
      parents.forEach((p, i) => matrices[i]!.multiplyMatrices(toMesh, p.matrixWorld))
    }
    return mesh
  })
}

/**
 * Frees what riggedFlaps' meshes hold on the GPU. A mesh's geometry and material were always disposed, but not the
 * InstancedMesh itself, and that is what frees its instance matrices and colours and its vertex arrays: each rig
 * remount left a few of those behind for the page's life (about 2,000 GL buffer handles an hour on a tour).
 */
export function disposeRiggedFlaps(meshes: readonly THREE.InstancedMesh[]) {
  for (const m of meshes) {
    m.geometry.dispose()
    ;(m.material as THREE.Material).dispose()
    m.dispose()
  }
}

export interface OutlineFlapSettings {
  /** flaps per unit² of surface (only those near the outline ever show) */
  density: number
  /** lift out from the outline (rad), jittered ±`liftJitter` */
  lift: number
  liftJitter: number
  /** turn within the outline, ±rad */
  spinJitter: number
  /** sheet turn about its length: a random ±[min, max] (rad) */
  tilt: [number, number]
  look: FlapLook
}

/**
 * Outline-mode flaps scattered over a mesh: `colorAt` paints each (null = no flap there), `dirAt` says where it
 * points along the surface, `calm` (0…1) scales down the jitter where the paper should lie neater.
 */
export function outlineFlaps(
  geo: THREE.BufferGeometry,
  s: OutlineFlapSettings,
  colorAt: (p: V3) => Rgb | null,
  dirAt: (p: V3, n: V3) => V3,
  seed = 13,
  calm: (p: V3) => number = () => 1,
): Flap[] {
  const rand = seeded(seed)
  const out: Flap[] = []
  for (const { p, n } of sampleSurface(geo, s.density, rand)) {
    const rgb = colorAt(p)
    const r1 = rand()
    const r2 = rand()
    const r3 = rand()
    const r4 = rand()
    const r5 = rand()
    if (!rgb) continue
    const k = calm(p)
    out.push({
      p,
      n,
      dir: dirAt(p, n),
      lift: s.lift + (r1 * 2 - 1) * s.liftJitter * k,
      spin: (r2 * 2 - 1) * s.spinJitter * k,
      color: [rgb[0] * (0.88 + r3 * 0.24), rgb[1] * (0.88 + r3 * 0.24), rgb[2] * (0.88 + r3 * 0.24)],
      scale: 0.92 + r4 * 0.16,
      tilt: (r5 < 0.5 ? -1 : 1) * (s.tilt[0] + (s.tilt[1] - s.tilt[0]) * ((r5 * 2) % 1)),
    })
  }
  return out
}
