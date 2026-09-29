// PROTOTYPE — the building kit's mirror steel: silver foil, salvaged from Nave Lewis round 1's D (Cartón pintado), whose
// faceted Domo the user liked best. Style-independent: any landmark's mirror-steel surface (the Domo, its tubes, the
// globe's continents, the Arena's steel if wanted) is laid on a Foil and drawn with foilMaterial().
//   - Every flat facet mirrors a painted sky (a hazy pale horizon under a clear blue, the park's trees in clumps round
//     the compass, the plaza and the lawns below), added as light, so each facet catches it on its own and the seams
//     read where two facets meet; each facet is a hair darker or not, as a panel turned a touch differently.
//   - The foil's own colour is a dim ground under the mirrored light; it's glossy (roughness 0.3).
//   - The mirrored sky dims with the evening (CIELO's uNight), so the steel doesn't shine like day at night.
//   - Tubes (`tube`) are smooth, a joint every 2.4 m along them and, if asked, a band of little windows down each side.
// Every vertex carries the landmark effects' tags (aPart, aRole: ../fx/tag.ts), and the material is a built-in lit one
// with an onBeforeCompile, so patchFx goes on top (the night's glow lands before the mirrored sky is added).
//
//   const foil = new Foil()
//   foil.tag(index, part.role).sphere(domoPart)       // any vessel as flat facets (the Domo's staggered lathe)
//   foil.tag(i, p.role).tube(tubePart, { windows })   // a vessel as a smooth tube with joints (and windows)
//   foil.tag(i, role).soup(geometry)                  // any triangles, flat facets
//   meshes.push({ geometry: foil.build(), material: foilMaterial() })
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { FX_PART, FX_ROLE } from '../fx/tag'
import { vesselAxes } from './geometry'
import { piecesOf } from './massing'
import { ROLES, type Role, type V3, type Vessel } from './parts'

/** the foil's ground colour (sRGB): bright silver, dimmed to 7% under the mirrored sky */
export const FOIL_SILVER = '#d7dce1'

/** what the foil attribute's x says: flat facets; a tube (joints every 2.4 m); a tube with its window band */
export const FOIL_KIND = { facet: 0, tube: 1, windows: 2 } as const

const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

/** a flat triangle list for the foil: position, normal, colour (linear), foil (kind, v: metres along a tube's axis),
 *  and every vertex's part and role */
export class Foil {
  private pos: number[] = []
  private nrm: number[] = []
  private col: number[] = []
  private foil: number[] = []
  private parts: number[] = []
  private roles: number[] = []
  private part = -1
  private roleIx = 0
  private color = new THREE.Color(FOIL_SILVER)
  /** vertices laid before any `tag` (should stay 0) */
  untagged = 0

  /** the part (its index in PARTS) and role the next triangles belong to */
  tag(part: number, role: Role) {
    this.part = part
    return this.role(role)
  }

  role(role: Role) {
    this.roleIx = ROLES.indexOf(role)
    return this
  }

  /** the ground colour of the next triangles (sRGB; FOIL_SILVER by default) */
  tint(hex: string = FOIL_SILVER) {
    this.color = new THREE.Color(hex)
    return this
  }

  get triangles() {
    return this.pos.length / 9
  }

  private vert(p: THREE.Vector3, n: THREE.Vector3, kind: number, v: number) {
    if (this.part < 0) this.untagged++
    this.pos.push(p.x, p.y, p.z)
    this.nrm.push(n.x, n.y, n.z)
    this.col.push(this.color.r, this.color.g, this.color.b)
    this.foil.push(kind, v)
    this.parts.push(this.part)
    this.roles.push(this.roleIx)
  }

  /** one triangle: its corners' normals (smooth), or one flat normal from its winding; `v` its corners' distance along a tube */
  tri(p: THREE.Vector3[], kind: number = FOIL_KIND.facet, ns?: THREE.Vector3[], v?: number[]) {
    const fn = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!))
    if (fn.lengthSq() < 1e-12) return this
    fn.normalize()
    for (let i = 0; i < 3; i++) this.vert(p[i]!, ns?.[i] ?? fn, kind, v?.[i] ?? 0)
    return this
  }

  /** any geometry's triangles as flat facets, each keeping its winding (the material draws both sides); it's disposed */
  soup(g: THREE.BufferGeometry, kind: number = FOIL_KIND.facet) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const n = idx ? idx.count : pos.count
    const at = (k: number) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(k) : k)
    for (let k = 0; k + 2 < n; k += 3) this.tri([at(k), at(k + 1), at(k + 2)], kind)
    g.dispose()
    return this
  }

  /** a vessel as flat facets: the kit's massing of it (a `stagger`ed lathe reads as a geodesic's triangles) */
  sphere(p: Vessel) {
    for (const piece of piecesOf(p)) this.soup(piece.geometry)
    return this
  }

  /**
   * A vessel (upright or laid on its `axis`) as a smooth tube of `sides` facets round its profile, a joint every 2.4 m
   * along it; `windows` paints a band of little dark windows down each side (from 2.4 m in, every 1.2 m).
   */
  tube(p: Vessel, { sides = 20, windows = false }: { sides?: number; windows?: boolean } = {}) {
    const kind = windows ? FOIL_KIND.windows : FOIL_KIND.tube
    const yaw = p.yaw ?? 0
    const [fx, fy, fz] = (vesselAxes(p) ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]).map(v3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
    const P = (lx: number, ly: number, lz: number) => v3(p.at).addScaledVector(fx, lx).addScaledVector(fy, ly).addScaledVector(fz, lz)
    const D = (lx: number, ly: number, lz: number) => new THREE.Vector3().addScaledVector(fx, lx).addScaledVector(fy, ly).addScaledVector(fz, lz)
    const ring = (r: number, y: number, k: number) => {
      const a = yaw + (k / sides) * Math.PI * 2
      return P(Math.cos(a) * r, y, -Math.sin(a) * r)
    }
    for (let i = 1; i < p.profile.length; i++) {
      const [r0, y0] = p.profile[i - 1]!
      const [r1, y1] = p.profile[i]!
      if (Math.abs(r0) < 1e-4 && Math.abs(r1) < 1e-4) continue
      const dr = r1 - r0
      const dy = y1 - y0
      const L = Math.hypot(dr, dy) || 1
      const nrm = (kk: number) => {
        const ang = yaw + (kk / sides) * Math.PI * 2
        return D(Math.cos(ang) * (dy / L), -dr / L, -Math.sin(ang) * (dy / L))
      }
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [ring(r0, y0, k), ring(r0, y0, k + 1), ring(r1, y1, k + 1), ring(r1, y1, k)]
        const ns = [nrm(k), nrm(k + 1), nrm(k + 1), nrm(k)]
        if (Math.abs(r0) < 1e-4) this.tri([a, c, d], kind, [ns[0]!, ns[2]!, ns[3]!], [y0, y1, y1])
        else if (Math.abs(r1) < 1e-4) this.tri([a, b, c], kind, [ns[0]!, ns[1]!, ns[2]!], [y0, y0, y1])
        else {
          this.tri([a, b, c], kind, [ns[0]!, ns[1]!, ns[2]!], [y0, y0, y1])
          this.tri([a, c, d], kind, [ns[0]!, ns[2]!, ns[3]!], [y0, y1, y1])
        }
      }
    }
    return this
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('foil', new THREE.Float32BufferAttribute(this.foil, 2))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.computeBoundingSphere()
    return g
  }
}

/** a vessel as flat foil facets, on its own: the geometry, tagged with its part and role */
export function foilSphere(p: Vessel, part: number, role: Role = p.role) {
  return new Foil().tag(part, role).sphere(p).build()
}

/**
 * The painted sky a mirror sees (for any material's fragment shader, after <common>): `paintedSky(w)` for a world
 * direction, as linear light. Water (./water.ts) mirrors the same sky.
 */
export const PAINTED_SKY = /* glsl */ `
vec3 paintedSky(vec3 w) {
  float up = w.y;
  float az = atan(w.z, w.x);
  vec3 sky = mix(vec3(0.95, 0.9, 0.86), vec3(0.6, 0.7, 0.86), smoothstep(0.05, 0.75, up));
  // below the horizon: the park's trees (in clumps round the compass), then the plaza's grey and the lawns
  float trees = 0.55 + 0.45 * sin(az * 5.0 + 1.3) * sin(az * 3.0 - 0.4);
  vec3 tree = mix(vec3(0.16, 0.22, 0.14), vec3(0.5, 0.52, 0.48), (1.0 - trees) * 0.6);
  vec3 gnd = mix(tree, mix(vec3(0.62, 0.6, 0.56), vec3(0.36, 0.46, 0.28), 0.5 + 0.5 * sin(az * 2.0)), smoothstep(-0.1, -0.45, up));
  // (picked as sRGB, lit as linear)
  return pow(mix(gnd, sky, smoothstep(-0.02, 0.02, up)), vec3(2.2));
}
`

const FRAG = /* glsl */ `
uniform float fNight;
varying vec3 fObj;
varying vec3 fObjN;
varying vec2 fFoil;
float fKind;
float fMirror = 1.0;
float fH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fPx() { return max(length(fwidth(fObj)) * 0.7, 1e-4); }
float fLine(float d, float w) { float px = fPx(); d = abs(d); return max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px; }
float fLines(float x, float period, float w) {
  float px = fPx();
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  return mix(fLine(d, w), min(1.0, 2.0 * w / period), smoothstep(0.25, 0.7, px / period));
}
${PAINTED_SKY}
`

/** the mirror-steel material every Foil is drawn with */
export function foilMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide })
  m.onBeforeCompile = (shader) => {
    // (the sky's night under the foil's own name: the landmark effects declare uNight themselves)
    shader.uniforms.fNight = CIELO.uniforms.uNight
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 foil;\nvarying vec3 fObj;\nvarying vec3 fObjN;\nvarying vec2 fFoil;')
      // the rest pose, so the facets' shading rides with them through the landmark effects' intros
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfObj = position; fObjN = normal; fFoil = foil;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // a dim ground; the mirrored sky comes as light (below)
  fKind = floor(fFoil.x + 0.5);
  diffuseColor.rgb *= 0.07;
  if (fKind > 0.5) {
    // a tube: a joint every 2.4 m along it
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, fLines(fFoil.y, 2.4, 0.03));
    if (fKind > 1.5) {
      // its band of little windows down each side
      vec3 n = normalize(fObjN);
      float side = 1.0 - smoothstep(0.2, 0.26, abs(n.y + 0.02));
      float cell = fract(fFoil.y / 1.2);
      float win = side * step(2.4, fFoil.y) * step(0.12, cell) * step(cell, 0.88);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.04, 0.055), win);
      fMirror = 1.0 - win * 0.85;
    }
  }
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.9, roughnessFactor, fMirror);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // the mirrored painted sky, dimming into the night; each facet its own (a panel turned a hair differently catches a
  // little less: darker only)
  vec3 fV = normalize(vViewPosition);
  vec3 fR = inverseTransformDirection(reflect(-fV, normal), viewMatrix);
  float fFacet = 1.0 - 0.18 * fH(floor(fObjN * 40.0) + 0.5);
  totalEmissiveRadiance += paintedSky(fR) * (1.0 - 0.9 * fNight) * fMirror * fFacet;
}`,
      )
  }
  m.customProgramCacheKey = () => 'edificios-kit-foil'
  return m
}
