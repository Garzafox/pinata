// PROTOTYPE — variant I's canopy: layered cut paper, the stacked-sheet paper-sculpture look. A crown is a solid shape (an
// implicit surface of blended ellipsoids) sliced into horizontal sheets: each sheet is card cut to the crown's
// cross-section at its height, its edge cut into a leafy scalloped line, stacked over the one below with a small gap and
// a little slide, and a shade lighter than it. A sheet can droop at its edge (the sabino's sprays): its top then bends
// down by a drop that depends only on the distance from the stack's axis, so neighbouring sheets bend alike and never
// meet. Everything goes into one vertex-coloured geometry; the material adds a faint paper grain.
import * as THREE from 'three'
import type { Field } from '../../../paper/sdf'

export type Rand = () => number

/** A sheet: its top face at height y, centred on (cx, cz), cut to `radii` (one per angle, rot + 2πi/N). */
export interface Sheet {
  cx: number
  cz: number
  y: number
  rot: number
  radii: number[]
  thick: number
  /** how far the top has dropped at a distance ρ from the stack's axis (m), or null for a flat sheet */
  drop: ((rho: number) => number) | null
  /** the sheet's colour (linear) */
  color: THREE.Color
}

/** Collects sheets (and any other coloured triangles) into one geometry. */
export class PaperStack {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  idx: number[] = []

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, k = 1) {
    this.pos.push(x, y, z)
    this.nor.push(nx, ny, nz)
    this.col.push(c.r * k, c.g * k, c.b * k)
    return this.pos.length / 3 - 1
  }

  sheet(s: Sheet) {
    const N = s.radii.length
    const { cx, cz, y, thick, color, drop } = s
    const rings = drop ? [0.5, 1] : [1]
    const dropAt = (rho: number) => (drop ? drop(rho) : 0)
    const cos: number[] = []
    const sin: number[] = []
    for (let i = 0; i < N; i++) {
      const a = s.rot + (i / N) * Math.PI * 2
      cos.push(Math.cos(a))
      sin.push(Math.sin(a))
    }
    // top face: a centre and rings out to the edge (wound counter-clockwise seen from above)
    const c0 = this.vert(cx, y, cz, 0, 1, 0, color)
    const ringStart: number[] = []
    for (const t of rings) {
      ringStart.push(this.pos.length / 3)
      for (let i = 0; i < N; i++) {
        const rho = t * s.radii[i]!
        let nx = 0
        let nz = 0
        if (drop) {
          const e = 0.05
          const slope = (dropAt(rho + e) - dropAt(Math.max(0, rho - e))) / (2 * e)
          nx = cos[i]! * slope
          nz = sin[i]! * slope
        }
        const l = Math.hypot(nx, 1, nz)
        this.vert(cx + rho * cos[i]!, y - dropAt(rho), cz + rho * sin[i]!, nx / l, 1 / l, nz / l, color)
      }
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      this.idx.push(c0, ringStart[0]! + j, ringStart[0]! + i)
    }
    for (let r = 1; r < rings.length; r++) {
      const a = ringStart[r - 1]!
      const b = ringStart[r]!
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N
        this.idx.push(a + i, a + j, b + j, a + i, b + j, b + i)
      }
    }
    // the cut edge: a wall from the top's rim down by the card's thickness, a little darker than the face
    const ex: number[] = []
    const ey: number[] = []
    const ez: number[] = []
    for (let i = 0; i < N; i++) {
      const rho = s.radii[i]!
      ex.push(cx + rho * cos[i]!)
      ey.push(y - dropAt(rho))
      ez.push(cz + rho * sin[i]!)
    }
    const wallTop = this.pos.length / 3
    for (let i = 0; i < N; i++) {
      const p = (i + N - 1) % N
      const q = (i + 1) % N
      const tx = ex[q]! - ex[p]!
      const tz = ez[q]! - ez[p]!
      const l = Math.hypot(tx, tz) || 1
      this.vert(ex[i]!, ey[i]!, ez[i]!, tz / l, 0, -tx / l, color, 0.94)
      this.vert(ex[i]!, ey[i]! - thick, ez[i]!, tz / l, 0, -tx / l, color, 0.8)
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      const ti = wallTop + i * 2
      const tj = wallTop + j * 2
      this.idx.push(ti, tj, ti + 1, tj, tj + 1, ti + 1)
    }
    // underside: a fan from the centre (below the top's chord, so a drooping sheet never pokes through)
    const b0 = this.vert(cx, y - thick, cz, 0, -1, 0, color, 0.82)
    const bottom = this.pos.length / 3
    for (let i = 0; i < N; i++) this.vert(ex[i]!, ey[i]! - thick, ez[i]!, 0, -1, 0, color, 0.82)
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      this.idx.push(b0, bottom + i, bottom + j)
    }
  }

  get triangles() {
    return this.idx.length / 3
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

/** Where a ray from (cx, y, cz) at angle a leaves the crown (m from the axis), or 0 if it starts outside. */
export function exitRadius(f: Field, cx: number, y: number, cz: number, a: number, rmax: number) {
  const dx = Math.cos(a)
  const dz = Math.sin(a)
  if (f(cx, y, cz) > 0) return 0
  let lo = 0
  let hi = 0
  const step = 0.06
  for (let t = step; t <= rmax; t += step) {
    if (f(cx + dx * t, y, cz + dz * t) > 0) {
      hi = t
      break
    }
    lo = t
  }
  if (hi === 0) return rmax
  for (let k = 0; k < 7; k++) {
    const m = (lo + hi) / 2
    if (f(cx + dx * m, y, cz + dz * m) > 0) hi = m
    else lo = m
  }
  return (lo + hi) / 2
}

export interface CutStyle {
  /** a scallop's width along the edge (m) */
  leaf: number
  /** how deep the notches between scallops are cut (m) */
  depth: number
  /** the scallop's profile at its four samples (notch, shoulder, tip, shoulder), 0…1: rounder with higher shoulders */
  shoulder: number
  /** fewest and most scallops round a sheet */
  minLeaves: number
  maxLeaves: number
  /** a slow wave round the whole sheet (fraction of its radius), so no two sheets are cut quite alike */
  wobble: number
}

/** A sheet's outline at height y: the crown's cross-section, cut into scallops (four samples each, notch first). */
export function cutOutline(f: Field, cx: number, y: number, cz: number, rot: number, rmax: number, style: CutStyle, rand: Rand): number[] | null {
  // the section's rough size first, to pick how many scallops go round it
  let mean = 0
  for (let i = 0; i < 12; i++) mean += exitRadius(f, cx, y, cz, rot + (i / 12) * Math.PI * 2, rmax)
  mean /= 12
  if (mean < 0.14) return null
  const leaves = Math.max(style.minLeaves, Math.min(style.maxLeaves, Math.round((Math.PI * 2 * mean) / style.leaf)))
  const N = leaves * 4
  const prof = [0, style.shoulder, 1, style.shoulder]
  const radii: number[] = []
  let cut = 1
  const lobes = 2 + Math.floor(rand() * 4)
  const phase = rand() * Math.PI * 2
  const wob = style.wobble * (0.5 + rand())
  for (let i = 0; i < N; i++) {
    if (i % 4 === 0) cut = 0.65 + rand() * 0.7 // each scallop cut by hand: its notch a little deeper or shallower
    const a = (i / N) * Math.PI * 2
    const r = exitRadius(f, cx, y, cz, rot + a, rmax) * (1 + wob * Math.sin(lobes * a + phase))
    const depth = Math.min(style.depth * cut, r * 0.35)
    radii.push(Math.max(0.04, r - depth * (1 - prof[i % 4]!)))
  }
  return radii
}

/** sRGB hex → a linear colour, blended in sRGB between stops (t 0…1 through the list) */
export function ramp(stops: string[], t: number): THREE.Color {
  const cs = stops.map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16) / 255))
  const x = Math.max(0, Math.min(1, t)) * (cs.length - 1)
  const i = Math.min(cs.length - 2, Math.floor(x))
  const f = x - i
  const a = cs[i]!
  const b = cs[i + 1]!
  return new THREE.Color().setRGB(a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f, a[2]! + (b[2]! - a[2]!) * f, THREE.SRGBColorSpace)
}

/** a colour nudged in value (sRGB-ish multiply, stays linear) */
export const shade = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k)

export interface StackSpec {
  field: Field
  /** the stack's axis at the base (the sheets' centres wander a little off it) */
  cx: number
  cz: number
  y0: number
  y1: number
  pitch: number
  thick: number
  rmax: number
  style: CutStyle
  /** how far each sheet may slide off the axis (m) */
  slide: number
  drop: ((rho: number) => number) | null
  /** the colour of the sheet at height fraction t (0 bottom, 1 top), and its index */
  color: (t: number, i: number) => THREE.Color
  /** called with each sheet laid (for anything set between the sheets) */
  onSheet?: (s: Sheet, i: number) => void
}

/** Slices the crown into sheets from y0 to y1 and lays them into the stack. */
export function sliceCrown(out: PaperStack, spec: StackSpec, rand: Rand) {
  const count = Math.max(1, Math.round((spec.y1 - spec.y0) / spec.pitch))
  let i = 0
  for (let k = 0; k <= count; k++) {
    const y = spec.y0 + (k / count) * (spec.y1 - spec.y0)
    const cx = spec.cx + (rand() - 0.5) * 2 * spec.slide
    const cz = spec.cz + (rand() - 0.5) * 2 * spec.slide
    const rot = rand() * Math.PI * 2
    const radii = cutOutline(spec.field, cx, y, cz, rot, spec.rmax, spec.style, rand)
    if (!radii) continue
    const sheet: Sheet = { cx, cz, y, rot, radii, thick: spec.thick, drop: spec.drop, color: spec.color(k / count, i) }
    out.sheet(sheet)
    spec.onSheet?.(sheet, i)
    i++
  }
}

/** Matte card with vertex colours and a faint paper grain (a soft mottle in object space). */
export function cardMaterial(side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGrain;
float gHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float gNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= 0.93 + 0.07 * gNoise(vGrain * 9.0) + 0.05 * gNoise(vGrain * 41.0);`,
      )
  }
  m.customProgramCacheKey = () => `arboles-i-card-${side}`
  return m
}
