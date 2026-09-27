// PROTOTYPE — variant J's paper pieces: crepe streamers (serpentinas) and tissue tassels, built as strips in one merged
// geometry per paper (one draw call), plus the thin bark tubes (twigs) that carry them, swept by hand so the region
// grid of the tile mosaic can wrap them with the trunk.
//   A strip is a centre line with a width direction per point: a serpentina coils round a loose helix with its face
//   turned out (a curled ribbon), a tassel's strips fan out of a gathered neck, and a string ties each tassel on.
//   The paper shader draws crepe's fine ridges across a streamer (lit, not only tinted), cuts a tassel's strips into
//   finer fringes below the neck (with ragged tips), lets tissue glow a little (it's thin), and sways every strip in
//   the wind, more the further it hangs from where it's tied.
import * as THREE from 'three'
import type { V3 } from '../../../paper/sdf'

// ── small vector helpers (plain tuples) ─────────────────────────────────────────────────────────────────────────────

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** v turned by angle a about the unit axis k (Rodrigues) */
export const rotate = (v: V3, k: V3, a: number): V3 => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)))
}

// ── paper strips ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Strips of paper merged into one geometry: position, normal, colour, and for the shader `rib` (across 0…1, metres
 * along, sway weight, phase), `tan` (the way along) and `fr` (where the fringe cuts start, the strip's length, cuts). */
export class Strips {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private rib: number[] = []
  private tan: number[] = []
  private fr: number[] = []
  private tie: number[] = []
  private idx: number[] = []
  triangles = 0

  /** One strip through the centre points `c`, `across[i]` its width direction there. */
  strip(
    c: V3[],
    across: V3[],
    w: number[],
    color: THREE.Color[],
    sway: number[],
    phase: number,
    fringe: [number, number] = [1e3, 0],
    /** a thread tied round the strip `at` metres along it (the shader paints the band, and darkens the fold above it) */
    tie: { color: THREE.Color; at: number } | null = null,
  ) {
    const n = c.length
    const arc = [0]
    for (let i = 1; i < n; i++) arc.push(arc[i - 1]! + len(sub(c[i]!, c[i - 1]!)))
    const total = arc[n - 1]!
    const base = this.pos.length / 3
    for (let i = 0; i < n; i++) {
      const T = norm(sub(c[Math.min(n - 1, i + 1)]!, c[Math.max(0, i - 1)]!))
      const a = norm(across[i]!)
      const N = norm(cross(T, a))
      const col = color[i]!
      for (const side of [-0.5, 0.5]) {
        const p = add(c[i]!, mul(a, side * w[i]!))
        this.pos.push(...p)
        this.nor.push(...N)
        this.col.push(col.r, col.g, col.b)
        this.rib.push(side + 0.5, arc[i]!, sway[i]!, phase)
        this.tan.push(...T)
        this.fr.push(fringe[0], total, fringe[1])
        if (tie) this.tie.push(tie.color.r, tie.color.g, tie.color.b, tie.at)
        else this.tie.push(0, 0, 0, -1)
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2
      this.idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
    this.triangles += (n - 1) * 2
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('rib', new THREE.Float32BufferAttribute(this.rib, 4))
    g.setAttribute('tan', new THREE.Float32BufferAttribute(this.tan, 3))
    g.setAttribute('fr', new THREE.Float32BufferAttribute(this.fr, 3))
    g.setAttribute('tie', new THREE.Float32BufferAttribute(this.tie, 4))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

export interface StreamerOpts {
  length: number
  /** the coil's radius once it has opened up (m) */
  coil: number
  /** metres per turn of the coil */
  pitch: number
  width: number
  color: THREE.Color
  phase: number
  /** a slow sideways lean over the whole length (m at the tip) */
  drift?: [number, number]
}

/** A serpentina hanging from `top`: a crepe ribbon coiling down a loose helix, its face turned out like a curled ribbon,
 * the coil opening from nothing where it's tied and wobbling in radius so it doesn't look machined. */
export function streamer(s: Strips, top: V3, o: StreamerOpts) {
  const seg = Math.max(0.12, Math.min(0.24, o.pitch / 5.5))
  const n = Math.max(3, Math.ceil(o.length / seg))
  const [dx, dz] = o.drift ?? [0, 0]
  const c: V3[] = []
  const radial: V3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const y = t * o.length
    const th = o.phase + (Math.PI * 2 * y) / o.pitch
    const open = Math.min(1, y / 0.35)
    const r = o.coil * open * (0.8 + 0.25 * Math.sin(y * 2.3 + o.phase * 3))
    const rad: V3 = [Math.cos(th), 0, Math.sin(th)]
    radial.push(rad)
    c.push([top[0] + rad[0] * r + dx * t * t, top[1] - y, top[2] + rad[2] * r + dz * t * t])
  }
  const across: V3[] = c.map((_, i) => {
    const T = norm(sub(c[Math.min(n, i + 1)]!, c[Math.max(0, i - 1)]!))
    // width along the coil's axis, face out: a curled ribbon; a slow extra twist on top
    const w = norm(cross(T, radial[i]!))
    return rotate(w, T, 0.35 * Math.sin(i * 0.45 + o.phase))
  })
  const col = c.map((_, i) => o.color.clone().multiplyScalar(i === 0 ? 0.75 : 0.94 + 0.12 * Math.sin(i * 0.7 + o.phase)))
  const sway = c.map((_, i) => Math.min(1.6, (i / n) * o.length * 0.45))
  s.strip(
    c,
    across,
    c.map(() => o.width),
    col,
    sway,
    o.phase,
  )
}

export interface TasselOpts {
  /** length from the tie to the fringe tips (m) */
  length: number
  strips: number
  /** each strip's width below the neck */
  width: number
  /** how far the strips spread from the axis at the tips */
  flare: number
  /** fringe cuts per strip */
  cuts: number
  color: THREE.Color[]
  /** the gathered, tied neck */
  neck: THREE.Color
  /** the string it hangs by */
  string: number
  phase: number
  /** strips per tassel get a random spin, lean and curl from this */
  rand: () => number
  /** a flower: the strips stay narrow, then open like a trumpet, the throat's colour running down into them */
  bell?: boolean
  /** the thread round the neck (a leaf tassel's; a flower's throat is its neck colour instead) */
  tie?: THREE.Color
  /** hang it this far to the side of where it's tied, its string slanting out to it */
  reach?: V3
}

/** A tissue tassel tied under `anchor` by a short string: strips gathered at a tied neck, then fanning out and hanging,
 * each cut into fringes (in the shader) with ragged tips. */
export function tassel(s: Strips, anchor: V3, o: TasselOpts) {
  const { rand } = o
  const r = o.reach ?? [0, 0, 0]
  const top: V3 = [anchor[0] + r[0], anchor[1] - o.string, anchor[2] + r[2]]
  // the string: a thin twisted strip from the twig to the tie
  if (len(sub(top, anchor)) > 0.015) {
    const a0 = o.phase
    s.strip(
      [anchor, top],
      [
        [Math.cos(a0), 0, Math.sin(a0)],
        [Math.cos(a0 + 1.2), 0, Math.sin(a0 + 1.2)],
      ],
      [0.012, 0.012],
      [(o.tie ?? o.neck).clone().multiplyScalar(0.8), (o.tie ?? o.neck).clone().multiplyScalar(0.8)],
      [0, 0.1],
      o.phase,
    )
  }
  const neckY = 0.025 + o.length * 0.14
  const head = 0.016 + o.length * 0.04
  const lean: V3 = [(rand() - 0.5) * 0.08, 0, (rand() - 0.5) * 0.08]
  for (let k = 0; k < o.strips; k++) {
    const a = o.phase + (k / o.strips) * Math.PI * 2 + (rand() - 0.5) * 0.5
    const out: V3 = [Math.cos(a), 0, Math.sin(a)]
    const round: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const L = o.length * (0.85 + rand() * 0.25)
    const fl = o.flare * (0.7 + rand() * 0.5)
    const curl = (rand() - 0.3) * 0.08
    // a tassel: the folded head → the tied neck → the strands, straight out to the tips; a flower: the tied throat →
    // a narrow tube → the open trumpet
    const rows: [number, number][] = o.bell
      ? [
          [0.012, 0],
          [0.022, neckY],
          [0.022 + fl * 0.28, neckY + (L - neckY) * 0.55],
          [0.022 + fl + curl, L],
        ]
      : [
          [0.006, 0],
          [head, neckY * 0.45],
          [head * 0.5, neckY],
          [head * 0.5 + fl + curl, L],
        ]
    const c: V3[] = rows.map(([r, y], i) => add(add(top, [out[0] * r, -y, out[2] * r]), mul(lean, i / 3)))
    const twist = (rand() - 0.5) * 0.9
    const across: V3[] = rows.map((_, i) => rotate(round, [0, 1, 0], (twist * i) / 3 + (i === 0 ? 0 : 0.1)))
    const body = o.color[Math.floor(rand() * o.color.length)]!.clone().multiplyScalar(0.92 + rand() * 0.16)
    s.strip(
      c,
      across,
      o.bell ? [0.02, 0.028, o.width, o.width * 1.05] : [0.012, head * 1.35, head * 0.75, o.width],
      o.bell ? [o.neck, o.neck, o.neck.clone().lerp(body, 0.75), body] : [body, body, body, body.clone().multiplyScalar(1.1)],
      rows.map(([, y]) => Math.min(1, (y + o.string) * 1.4)),
      o.phase + k * 0.3,
      [neckY + 0.02, o.cuts],
      o.bell ? null : { color: o.tie ?? o.neck, at: len(sub(c[2]!, c[0]!)) * 0.97 },
    )
  }
}

/** The paper for strips: 'crepe' (streamers: fine ridges across, darker cut edges) or 'tissue' (tassels: fringe cuts,
 * ragged tips, a little light through). Both sway in the wind. */
export function stripMaterial(kind: 'crepe' | 'tissue') {
  const uTime = { value: 0 }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: kind === 'crepe' ? 0.95 : 0.8, metalness: 0 })
  if (kind === 'tissue') m.defines = { TISSUE: '' }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 rib;
        attribute vec3 tan;
        attribute vec3 fr;
        attribute vec4 tie;
        uniform float uTime;
        varying vec4 vRib;
        varying vec3 vFr;
        varying vec4 vTie;
        varying vec3 vTan;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRib = rib;
        vFr = fr;
        vTie = tie;
        vTan = normalize(normalMatrix * tan);
        transformed.x += sin(uTime * 1.3 + rib.w) * 0.045 * rib.z;
        transformed.z += cos(uTime * 1.05 + rib.w * 1.7) * 0.035 * rib.z;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vRib;
        varying vec3 vFr;
        varying vec4 vTie;
        varying vec3 vTan;
        float stripHash(float x) { return fract(sin(x * 91.7 + 13.1) * 43758.5453); }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        #ifdef TISSUE
        if (vRib.y > vFr.x) {
          float f = vRib.x * vFr.z;
          float kf = floor(f);
          float g = fract(f);
          // a thin cut between fringes, opening a little toward the tips
          float open = 0.07 + 0.13 * clamp((vRib.y - vFr.x) / max(vFr.y - vFr.x, 0.01), 0.0, 1.0);
          if (kf > 0.0 && g < open) discard;
          if (kf < vFr.z - 1.0 && g > 1.0 - open * 0.3) discard;
          // ragged, pointed tips: each fringe ends at its own length, narrowing to a point
          float tip = vFr.y - stripHash(kf + floor(vFr.y * 173.0)) * 0.06;
          float left = tip - vRib.y;
          if (left < 0.0) discard;
          if (left < 0.035 && abs(g - 0.5) > left / 0.035 * 0.5) discard;
        }
        #endif`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        #ifdef TISSUE
        float ph = vRib.y * 120.0;
        float ridgeAmp = 0.35;
        #else
        float ph = vRib.y * 240.0;
        float ridgeAmp = 1.0;
        #endif
        ridgeAmp *= 1.0 - smoothstep(0.5, 1.6, fwidth(ph));
        diffuseColor.rgb *= 1.0 + 0.07 * sin(ph) * ridgeAmp;
        float edge = abs(vRib.x - 0.5) * 2.0;
        #ifndef TISSUE
        diffuseColor.rgb *= mix(1.0, 0.8, smoothstep(0.78, 1.0, edge));
        #endif
        // the tie: a thread band round the neck, the gathered fold above it a little darker
        float band = clamp(vFr.y * 0.03, 0.006, 0.014);
        if (vTie.a > 0.0 && vRib.y < vTie.a + band) {
          if (vRib.y > vTie.a - band) diffuseColor.rgb = vTie.rgb;
          else diffuseColor.rgb *= 0.82;
        }`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = normalize(normal + vTan * cos(ph) * 0.4 * ridgeAmp);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #ifdef TISSUE
        totalEmissiveRadiance += diffuseColor.rgb * 0.16;
        #else
        totalEmissiveRadiance += diffuseColor.rgb * 0.05;
        #endif`,
      )
  }
  m.customProgramCacheKey = () => `arboles-j-${kind}`
  m.onBeforeRender = () => {
    uTime.value = performance.now() / 1000
  }
  return m
}

// ── bark tubes ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Thin branches swept by hand (too thin for the mesher's grid): rings of `sides` round a polyline, a cone at the tip. */
export class Tubes {
  pos: number[] = []
  nor: number[] = []
  idx: number[] = []

  add(pts: V3[], radii: number[], sides = 5) {
    const n = pts.length
    let N: V3 = [0, 0, 0]
    const base = this.pos.length / 3
    for (let i = 0; i < n; i++) {
      const T = norm(sub(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!))
      if (i === 0) N = norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
      else N = norm(sub(N, mul(T, dot(N, T))))
      const B = cross(T, N)
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2
        const d = add(mul(N, Math.cos(a)), mul(B, Math.sin(a)))
        this.pos.push(...add(pts[i]!, mul(d, radii[i]!)))
        this.nor.push(...d)
      }
    }
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < sides; k++) {
        const a = base + i * sides + k
        const b = base + i * sides + ((k + 1) % sides)
        this.idx.push(a, b, b + sides, a, b + sides, a + sides)
      }
    // the tip
    const T = norm(sub(pts[n - 1]!, pts[n - 2]!))
    const tip = this.pos.length / 3
    this.pos.push(...add(pts[n - 1]!, mul(T, radii[n - 1]! * 1.5)))
    this.nor.push(...T)
    for (let k = 0; k < sides; k++) {
      const a = base + (n - 1) * sides + k
      const b = base + (n - 1) * sides + ((k + 1) % sides)
      this.idx.push(a, b, tip)
    }
  }
}

/** The meshed trunk and the swept twigs as one indexed geometry (position, normal). */
export function mergeBark(mesh: THREE.BufferGeometry, tubes: Tubes) {
  const p0 = mesh.attributes.position!.array
  const n0 = mesh.attributes.normal!.array
  const i0 = mesh.index!.array
  const count0 = p0.length / 3
  const pos = new Float32Array(p0.length + tubes.pos.length)
  pos.set(p0)
  pos.set(tubes.pos, p0.length)
  const nor = new Float32Array(n0.length + tubes.nor.length)
  nor.set(n0)
  nor.set(tubes.nor, n0.length)
  const idx = new Uint32Array(i0.length + tubes.idx.length)
  idx.set(i0)
  for (let i = 0; i < tubes.idx.length; i++) idx[i0.length + i] = tubes.idx[i]! + count0
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeBoundingSphere()
  return g
}
