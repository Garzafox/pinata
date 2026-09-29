// PROTOTYPE — Nave Lewis, variant A: the materials beyond the kit's mosaic, each a built-in lit material with an
// onBeforeCompile (so the landmark effects' patchFx goes on top) and its own cache key:
//   roofPaper     the kit's mosaic paper plus the corrugation: up close the sheets' normal ripples along the ridge (their
//                 ribs catch the light), fading to flat by ~40 m, where the mosaic's long strips carry the rhythm
//   gridGlass     the kit's see-through glass, its panes on a straight grid (a curtain wall's, not brick rows)
//   meshMaterial  the crowns' perforated bronze: holes cut in a staggered grid (see-through near), shrinking to nothing
//                 and darkening to their average with distance (no moiré)
//   mirrorMaterial the Domo's mirror steel: per-facet colours of what each panel sees, glossy, with its panel seams
//                 fading with distance, and lifted by the daylight (a mirror never reads murky), not at night
// and Tris, a flat triangle list for the two custom meshes, tagged for the landmark effects (aPart, aRole).
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'
import { FX_PART, FX_ROLE } from '../../../fx/tag'
import { mosaicMaterial } from '../../../kit/mosaic'
import { ROLES, type Role, type V3 } from '../../../kit/parts'

/** wraps a material's onBeforeCompile with more edits, under a new cache key */
function extend(m: THREE.Material, key: string, edit: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r)
    edit(s)
  }
  m.customProgramCacheKey = () => key
  return m
}

/** the corrugation's pitch (m) */
const PITCH = 0.34

export function roofPaper() {
  return extend(mosaicMaterial(), 'naveLewis-a-roof', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCorr;\nvarying float vAlong;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 corrW = vec3(cos(tileFrame.x), 0.0, -sin(tileFrame.x));
vCorr = normalize((modelViewMatrix * vec4(corrW, 0.0)).xyz);
vAlong = dot(position, corrW);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCorr;\nvarying float vAlong;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float cm = max(fwidth(vAlong), 1e-4);
  float cn = 1.0 - smoothstep(0.1, 0.3, cm / ${PITCH.toFixed(2)});
  if (cn > 0.0) {
    float ph = fract(vAlong / ${PITCH.toFixed(2)});
    // a trapezoid rib: flat crest and valley, one flank up, one down
    float up = smoothstep(0.06, 0.1, ph) - smoothstep(0.2, 0.24, ph);
    float down = smoothstep(0.56, 0.6, ph) - smoothstep(0.7, 0.74, ph);
    float slope = up - down;
    normal = normalize(normal + vCorr * slope * 0.55 * cn);
  }
}`,
      )
  })
}

export function gridGlass() {
  return extend(mosaicMaterial({ glass: true }), 'naveLewis-a-glass', (s) => {
    s.fragmentShader = s.fragmentShader.replace('vec4 mTile;', '#define MOSAIC_GRID\nvec4 mTile;')
  })
}

/** the perforation: its pitch and hole radius (m) */
const HOLE_PITCH = 0.22
const HOLE_R = 0.072

export function meshMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.25, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })
  return extend(m, 'naveLewis-a-mesh', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 perf;\nvarying vec2 vPerf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPerf = perf;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPerf;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  vec2 g = vPerf / ${HOLE_PITCH.toFixed(3)};
  float mpp = max(max(fwidth(vPerf.x), fwidth(vPerf.y)), 1e-4);
  float near = 1.0 - smoothstep(0.014, 0.04, mpp);
  // staggered rows
  float row = floor(g.y);
  vec2 c = vec2(fract(g.x + 0.5 * mod(row, 2.0)), fract(g.y)) - 0.5;
  float d = length(c) * ${HOLE_PITCH.toFixed(3)};
  if (d < ${HOLE_R.toFixed(3)} * near) discard;
  // far away: the holes' darkness averaged in
  diffuseColor.rgb *= mix(0.68, 1.0, near);
}`,
    )
  })
}

export function mirrorMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.45, flatShading: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide })
  return extend(m, 'naveLewis-a-mirror', (s) => {
    // (its own name for the sky's night, bound to the same uniform: the landmark effects declare uNight themselves)
    s.uniforms.uNLNight = CIELO.uniforms.uNight
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bary;\nvarying vec3 vBary;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBary = bary;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNLNight;\nvarying vec3 vBary;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // the panels' seams: a dark line along each facet's edges, gone once it would be under a pixel
  float e = min(min(vBary.x, vBary.y), vBary.z);
  float w = max(fwidth(e), 1e-4);
  float near = 1.0 - smoothstep(0.04, 0.12, w);
  diffuseColor.rgb *= 1.0 - 0.42 * near * (1.0 - smoothstep(0.0, 0.03 + w, e));
}`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.42 * (1.0 - smoothstep(0.05, 0.5, uNLNight));')
  })
}

/** a flat triangle list with vertex colours and any extra attributes, every vertex tagged with its part and role */
export class Tris {
  private pos: number[] = []
  private col: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  private ext: Record<string, { size: number; data: number[] }> = {}
  private part = -1
  private roleIx = 0
  untagged = 0

  constructor(extras: Record<string, number> = {}) {
    for (const [k, size] of Object.entries(extras)) this.ext[k] = { size, data: [] }
  }

  tag(part: number, role: Role) {
    this.part = part
    return this.role(role)
  }

  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  /** one triangle, its colour, and per extra attribute its three vertices' values (flattened) */
  tri(a: V3, b: V3, c: V3, color: THREE.Color, extra: Record<string, number[]> = {}) {
    for (const p of [a, b, c]) {
      if (this.part < 0) this.untagged++
      this.pos.push(p[0], p[1], p[2])
      this.col.push(color.r, color.g, color.b)
      this.parts.push(this.part)
      this.roles.push(this.roleIx)
    }
    for (const [k, e] of Object.entries(this.ext)) {
      const v = extra[k]
      for (let i = 0; i < 3 * e.size; i++) e.data.push(v ? (v[i] ?? 0) : 1)
    }
  }

  get triangles() {
    return this.pos.length / 9
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    for (const [k, e] of Object.entries(this.ext)) g.setAttribute(k, new THREE.Float32BufferAttribute(e.data, e.size))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
