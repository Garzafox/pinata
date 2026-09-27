// PROTOTYPE — variant C's crepe pompoms: each a bunch of crepe-paper petals glued round a small core, like the
// cempasúchil pompoms in the garden (jardin/crepe.ts) but cut the way a paper flower is: every petal a fan-shaped card,
// wider at its free end, rolled to a random angle about its length so some are seen flat and some edge-on, its tip cut
// into a frilled edge and its face crinkled with the crepe's grain (both per pixel, in the shader, so a petal is still
// two triangles). The petals' roots are shaded dark, so a pompom reads as a tuft of loose paper with depth, not a ball.
import * as THREE from 'three'
import type { V3 } from '../../../paper/sdf'

export interface Petal {
  root: V3
  /** along the petal (unit) */
  t: V3
  /** across the petal (unit, ⟂ t) */
  s: V3
  len: number
  rootW: number
  tipW: number
  color: THREE.Color
  /** darkening at the root (1 = none) */
  shade: number
  /** out of its pompom's centre: the normals lean this way, so each pompom shades as one round tuft */
  out: V3
  /** the frill's seed (0…1); by default from the petal's place in the geometry */
  seed?: number
}

export interface PompomLook {
  /** how far out the petals start (fraction of r): small = long, loose petals */
  core?: number
  /** petal length range (fraction of r) */
  len?: [number, number]
  /** tip width range (fraction of r) */
  tip?: [number, number]
  /** how far a petal wanders from pointing straight out (0 = radial) */
  splay?: number
  /** root shade */
  shade?: number
  /** skip petals pointing down more than this (−1 keeps all): a flower facing up and out */
  minY?: number
  /** skip petals facing into the crown: those whose direction · `away` is below `cut` (hidden by the pompoms around) */
  away?: V3
  cut?: number
}

/** petals per pompom: how full a pompom looks doesn't depend on its size (the petals scale with it), so this only
 * thins the small ones a little, which are seen smaller */
export const petalsFor = (r: number, full = 48) => Math.round(full * Math.min(1, 0.55 + r * 0.9))

/** One pompom's petals, round `c` with radius `r`, coloured from `palette`. */
export function pompom(c: V3, r: number, count: number, palette: THREE.Color[], rand: () => number, look: PompomLook = {}): Petal[] {
  const { core = 0.5, len = [0.45, 0.8], tip = [0.36, 0.56], splay = 0.55, shade = 0.42, minY = -1, away = null, cut = -2 } = look
  const out: Petal[] = []
  const tilt = rand() * Math.PI * 2
  // one paper per pompom (so the pompoms read one by one), with a stray petal of another now and then
  const own = palette[Math.floor(rand() * palette.length)]!
  for (let i = 0; i < count; i++) {
    // a jittered Fibonacci sphere, so the petals cover it evenly without lining up in rows
    const y = 1 - ((i + 0.5 + (rand() - 0.5) * 0.8) / count) * 2
    if (y < minY) continue
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const th = i * 2.399963 + tilt + (rand() - 0.5) * 0.5
    const n: V3 = [Math.cos(th) * rr, y, Math.sin(th) * rr]
    if (away && n[0] * away[0] + n[1] * away[1] + n[2] * away[2] < cut) continue
    const t = norm(add(n, scale(randomUnit(rand), splay)))
    // roll the petal to any angle about its length
    const s = norm(cross(t, randomUnit(rand)))
    const l = r * (len[0] + rand() * (len[1] - len[0]))
    const base = rand() < 0.18 ? palette[Math.floor(rand() * palette.length)]! : own
    out.push({
      root: add(c, scale(n, r * core)),
      t,
      s,
      len: l,
      rootW: r * 0.13,
      tipW: r * (tip[0] + rand() * (tip[1] - tip[0])),
      color: base.clone().multiplyScalar(0.9 + rand() * 0.2),
      shade,
      out: n,
    })
  }
  return out
}

/**
 * A trumpet flower opening along `axis`: a cup of broad white petals flaring out from the stem end, round a throat of
 * short yellow ones.
 */
export function trumpet(c: V3, r: number, axis: V3, whites: THREE.Color[], throat: THREE.Color[], rand: () => number): Petal[] {
  const a = norm(axis)
  const u = norm(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  const v = cross(a, u)
  const out: Petal[] = []
  const ring = (n: number, open: number, l: number, w: number, cols: THREE.Color[], shade: number) => {
    const off = rand() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const phi = off + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.3
      const radial = add(scale(u, Math.cos(phi)), scale(v, Math.sin(phi)))
      const ang = open + (rand() - 0.5) * 0.2
      const t = norm(add(scale(a, Math.cos(ang)), scale(radial, Math.sin(ang))))
      out.push({
        root: add(c, scale(radial, r * 0.06)),
        t,
        // the petal's width runs round the cup, so it's seen face-on from the front
        s: norm(cross(a, radial)),
        len: r * l * (0.9 + rand() * 0.2),
        rootW: r * 0.2,
        tipW: r * w,
        color: cols[Math.floor(rand() * cols.length)]!.clone().multiplyScalar(0.94 + rand() * 0.12),
        shade,
        out: norm(add(t, scale(a, 0.5))),
      })
    }
  }
  ring(6, 0.85, 1, 0.95, whites, 0.85)
  ring(5, 0.35, 0.5, 0.5, throat, 0.8)
  return out
}

/** All petals as one geometry: a trapezoid per petal, with a `petal` attribute (across, along, seed) for the shader. */
export function petalGeometry(petals: Petal[]) {
  const n = petals.length
  const pos = new Float32Array(n * 12)
  const nor = new Float32Array(n * 12)
  const col = new Float32Array(n * 12)
  const uvs = new Float32Array(n * 12)
  const outs = new Float32Array(n * 12)
  const idx = new Uint32Array(n * 6)
  petals.forEach((p, k) => {
    // the winding's own normal (three flips it to whichever face is seen)
    const f = norm(cross(p.s, p.t))
    const seed = p.seed ?? (k * 0.618034) % 1
    const corners: [number, number][] = [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1],
    ]
    corners.forEach(([u, v], q) => {
      const w = v === 0 ? p.rootW : p.tipW
      const o = k * 12 + q * 3
      pos[o] = p.root[0] + p.s[0] * u * w + p.t[0] * v * p.len
      pos[o + 1] = p.root[1] + p.s[1] * u * w + p.t[1] * v * p.len
      pos[o + 2] = p.root[2] + p.s[2] * u * w + p.t[2] * v * p.len
      // cupped: the side edges' normals turn out, so each flat card shades like a curled petal
      nor.set(norm(add(f, scale(p.s, u * 1.1))), o)
      outs.set(p.out, o)
      const sh = v === 0 ? p.shade : 1
      col[o] = p.color.r * sh
      col[o + 1] = p.color.g * sh
      col[o + 2] = p.color.b * sh
      uvs[o] = u
      uvs[o + 1] = v
      uvs[o + 2] = seed
    })
    idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('petal', new THREE.BufferAttribute(uvs, 3))
  g.setAttribute('petalOut', new THREE.BufferAttribute(outs, 3))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeBoundingSphere()
  return g
}

/** Crepe paper, both faces, vertex colours: frilled tips cut out per pixel and fine crinkles across the grain. */
export function petalMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 petal;\nattribute vec3 petalOut;\nvarying vec3 vPetal;\nvarying vec3 vOut;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPetal = petal;\nvOut = normalMatrix * petalOut;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPetal;\nvarying vec3 vOut;`)
      // the seen face's normal, leant out of the pompom: each petal shades as a card, each pompom as one round tuft
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nnormal = normalize(normal * 0.6 + normalize(vOut) * 0.4);`)
      .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float pu = vPetal.x;
        float pv = vPetal.y;
        // the tip: rounded shoulders and a frilled edge of three or four scallops
        float lobes = 3.0 + floor(vPetal.z * 2.0);
        float scallop = abs(sin((pu + 0.5) * 3.14159 * lobes + vPetal.z * 6.0));
        float edge = 1.0 - 0.8 * pu * pu - 0.09 * (1.0 - scallop);
        if (pv > edge) discard;
        // crepe crinkles across the petal, faded out where they'd shimmer
        float cr = pv * 38.0 + sin(pu * 7.0 + vPetal.z * 20.0) * 0.6;
        float fw = fwidth(cr);
        float crinkle = sin(cr * 6.2832) * (1.0 - smoothstep(0.25, 0.7, fw));
        diffuseColor.rgb *= 0.95 + 0.06 * crinkle;
        // the free edge catches the light a little, as thin paper does
        diffuseColor.rgb *= 1.0 + 0.1 * smoothstep(edge - 0.18, edge, pv);
      }`,
    )
  }
  m.customProgramCacheKey = () => 'arboles-c-petal'
  return m
}

// ── small vector helpers ──
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export function randomUnit(rand: () => number): V3 {
  const y = rand() * 2 - 1
  const a = rand() * Math.PI * 2
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(a) * r, y, Math.sin(a) * r]
}
