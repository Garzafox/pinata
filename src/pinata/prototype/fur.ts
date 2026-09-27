// PROTOTYPE — piñata "fur": paper strands as hair. Two standard game techniques, with strands wide enough
// to read as cut crepe paper instead of hair.
//   shells — the surface drawn SHELLS times, each layer pushed out along the normal; each layer keeps only the
//            pixels inside a strand. Strand cross-sections are wide flat rectangles, drooping with gravity.
//   cards  — thousands of instanced paper strips scattered over the surface, hanging down, tips curling out.
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** One UV unit covers TILE world units, so strands are the same size on every part. */
export const TILE = 0.12

// ── soft shapes with world-unit UVs ─────────────────────────────────────────
const geos = new Map<string, THREE.BufferGeometry>()

/** Soft cube (corner radius ~45% of its smallest side) with planar world-unit UVs; side faces run v up along y. */
export function softBox(w: number, h: number, l: number) {
  const key = `${w},${h},${l}`
  if (geos.has(key)) return geos.get(key)!
  const g = new RoundedBoxGeometry(w, h, l, 4, Math.min(w, h, l) * 0.45)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  // RoundedBoxGeometry is non-indexed; groups are +x, -x, +y, -y, +z, -z (as vertex ranges)
  const axes: ['x' | 'y' | 'z', 'x' | 'y' | 'z', number][] = [
    ['z', 'y', -1],
    ['z', 'y', 1],
    ['x', 'z', 1],
    ['x', 'z', -1],
    ['x', 'y', 1],
    ['x', 'y', -1],
  ]
  const v = new THREE.Vector3()
  g.groups.forEach((grp, f) => {
    const [au, av, flip] = axes[f]!
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      v.fromBufferAttribute(pos, i)
      uv.setXY(i, (v[au] * flip) / TILE, v[av] / TILE)
    }
  })
  g.clearGroups()
  geos.set(key, g)
  return g
}

/** Soft eight-sided cone (ears, beaks, gills) with world-unit UVs. */
export function softCone(w: number, h: number, l: number) {
  const key = `cone${w},${h},${l}`
  if (geos.has(key)) return geos.get(key)!
  const g = new THREE.CylinderGeometry(0.1, 0.62, 1, 8, 4)
  g.scale(w, h, l)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const around = (Math.PI * (w + l)) / 2
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * around) / TILE, (uv.getY(i) * h) / TILE)
  geos.set(key, g)
  return g
}

// ── shells ──────────────────────────────────────────────────────────────────
export const SHELLS = 14
const FUR = {
  length: 0.036, // how far the outermost shell sits from the surface
  droop: 0.03, // how far gravity pulls strand tips down
  cellsU: 4.5, // strands across one tile (wide strands)
  cellsV: 8, // strand rows up one tile
}

const shellMats = new Map<string, THREE.MeshStandardMaterial>()

/** A material for an InstancedMesh of SHELLS instances; gl_InstanceID picks the layer. */
export function shellMaterial(color: string) {
  if (shellMats.has(color)) return shellMats.get(color)!
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFur = { value: new THREE.Vector4(FUR.length, FUR.droop, FUR.cellsU, FUR.cellsV) }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uFur;
        varying vec2 vFurUv;
        varying float vT;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float t = float(gl_InstanceID + 1) / ${SHELLS}.0;
        vT = t;
        vFurUv = uv;
        transformed += normalize(objectNormal) * uFur.x * t;
        transformed.y -= uFur.y * t * t;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uFur;
        varying vec2 vFurUv;
        varying float vT;
        float furHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 g = vFurUv * uFur.zw;
          float row = floor(g.y);
          g.x += mod(row, 2.0) * 0.5;            // stagger rows like glued strips
          vec2 cell = floor(g);
          vec2 f = fract(g);
          float h = furHash(cell);
          float len = 0.55 + 0.45 * h;           // each strand its own length
          if (vT > len) discard;
          // wide flat strand: most of the cell's width, a thin band of its height, tapering toward the tip
          float halfW = 0.46 * (1.0 - 0.35 * vT / len);
          if (abs(f.x - 0.5) > halfW || abs(f.y - 0.5) > 0.28) discard;
          diffuseColor.rgb *= mix(0.55, 1.0, vT / len) * (0.9 + 0.2 * furHash(cell + 7.3));
        }`,
      )
  }
  m.customProgramCacheKey = () => 'piñata-shells'
  shellMats.set(color, m)
  return m
}

// ── cards ───────────────────────────────────────────────────────────────────
const STRIP = { w: 0.026, l: 0.055, curl: 0.012, density: 1 / (0.02 * 0.026) }

/** One paper strip: base at the origin, hanging along -y, tip curling toward +z; root darker than the tip. */
export const stripGeometry = (() => {
  const g = new THREE.PlaneGeometry(STRIP.w, STRIP.l, 1, 3)
  g.translate(0, -STRIP.l / 2, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const k = -pos.getY(i) / STRIP.l // 0 root … 1 tip
    pos.setZ(i, k * k * STRIP.curl)
    const shade = 0.6 + 0.4 * k
    colors.set([shade, shade, shade], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
})()

// front side only: every strip's front faces outward, so backs never pick up the grass-colored sky light
export const cardMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })

let seed = 1
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** Place strips over a surface: each lies close to it, hanging down (or back, on tops), tinted per strip. */
export function scatterStrips(base: THREE.BufferGeometry, color: string, key: string) {
  seed = [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 11) + 1
  const flat = base.index ? base.toNonIndexed() : base // cones are indexed; area needs plain triangles
  const mesh = new THREE.Mesh(flat)
  const area = (() => {
    const p = flat.attributes.position as THREE.BufferAttribute
    let a = 0
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i)
      B.fromBufferAttribute(p, i + 1)
      C.fromBufferAttribute(p, i + 2)
      a += B.sub(A).cross(C.sub(A)).length() / 2
    }
    return a
  })()
  const count = Math.max(20, Math.round(area * STRIP.density))
  const sampler = new MeshSurfaceSampler(mesh)
  // setRandomGenerator exists at runtime but is missing from the bundled types; it only assigns this field
  ;(sampler as unknown as { randomFunction: () => number }).randomFunction = rand
  sampler.build()
  const matrices = new Float32Array(count * 16)
  const colors = new Float32Array(count * 3)
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const down = new THREE.Vector3()
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  const base3 = new THREE.Color(color)
  for (let i = 0; i < count; i++) {
    sampler.sample(p, n)
    n.normalize()
    // hang down along the surface; on tops (where "down" is along the normal) fall toward the back instead
    down.set(0, -1, 0).addScaledVector(n, n.y)
    if (down.lengthSq() < 0.05) down.set(0, 0, -1).addScaledVector(n, n.z)
    down.normalize()
    const dir = down.multiplyScalar(0.85).addScaledVector(n, 0.45).normalize() // lift off the surface a little
    y.copy(dir).negate() // the strip hangs along its own -y
    x.crossVectors(y, n).normalize()
    z.crossVectors(x, y).normalize()
    const s = 0.8 + rand() * 0.45
    m.makeBasis(x.multiplyScalar(s), y.multiplyScalar(s), z.multiplyScalar(s)).setPosition(p.addScaledVector(n, 0.002))
    m.toArray(matrices, i * 16)
    c.copy(base3).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.09)
    c.toArray(colors, i * 3)
  }
  return { count, matrices, colors }
}
