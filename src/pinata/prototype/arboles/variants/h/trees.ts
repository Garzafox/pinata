// PROTOTYPE — variant H (cartonería): the four trees, sculpted as papier-mâché folk-art figures (./sculpt.ts) and
// painted by hand (./carton.ts). Each is a trunk piece and a crown piece (and, for the anacahuita, its sculpted trumpet
// flowers; for the palo verde, its yellow blossom clusters), lumpy, outlined in ink where the lobes meet.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded, sampleSurface } from '../../../paper/flaps'
import type { V3 } from '../../../paper/sdf'
import type { TreeBuilt, TreeKind } from '../../types'
import { INK, cartonMaterial, glsl } from './carton'
import { type Piece, type Rgb, blob, fluted, rgb, sculpt, seg, tris } from './sculpt'

const TAU = Math.PI * 2
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** the pieces' bounds, padded; the bottom cut just under the ground */
function bounds(pieces: Piece[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part } of pieces)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, part.bc[i]! - part.br - pad)
      max[i] = Math.max(max[i]!, part.bc[i]! + part.br + pad)
    }
  min[1] = Math.max(min[1], -0.05)
  return { min, max }
}

const INKC = glsl(INK)

// ── the bark: painted strokes along each limb, and folk bands round the trunk ────────────────────────────────────

/** bark paint: `strokes` wavy strokes round each limb in `line`, and on the trunk (lobe 0) a band of `band` (a zig-zag
 * between two stripes, a row of dots under it) at `at` m along */
const barkPaint = (o: { line: string; band: string; dots: string; strokes: number; at: number; extra?: string }) => /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint;
  vec3 rc = ringCoord(p);
  float s = rc.x / TAU * ${o.strokes.toFixed(1)} + 0.22 * sin(rc.y * 2.1 + vLobe * 6.0);
  float e = fract(s);
  float w = 0.018 + 0.012 * sin(rc.y * 5.0 + floor(s) * 1.7);
  float stroke = aa(min(e, 1.0 - e) * TAU * rc.z / ${o.strokes.toFixed(1)} - w);
  col = mix(col, ${o.line}, stroke * 0.85);
  float trunk = 1.0 - step(0.02, vLobe);
  float band = bandRing(rc, ${o.at.toFixed(2)}, 0.17);
  col = mix(col, ${o.band}, band * trunk);
  col = mix(col, ${INKC}, max(bandRing(rc, ${(o.at - 0.17).toFixed(2)}, 0.018), bandRing(rc, ${(o.at + 0.17).toFixed(2)}, 0.018)) * trunk);
  col = mix(col, ${o.dots}, zigRing(rc, ${o.at.toFixed(2)}, 9.0, 0.2, 0.03) * trunk);
  col = mix(col, ${o.band}, dotRing(rc, ${(o.at - 0.34).toFixed(2)}, 12.0, 0.055) * trunk);
  ${o.extra ?? ''}
  return col;
}`

// ── the anacahuita's sculpted trumpets ───────────────────────────────────────────────────────────────────────────

interface Ring {
  s: number
  r: number
  /** how much the five lobes show */
  lobes: number
  tint: Rgb
  seam: number
}

/** a five-lobed trumpet flower, thick-rimmed, its throat open: outer wall up to the rolled lip, then the inner wall down
 * into the yellow throat */
function trumpet(base: V3, dir: V3, L: number, R: number, roll: number, lobe: number, out: THREE.BufferGeometry[]) {
  const WHITE = rgb('#fbf7ee')
  const CREAM = rgb('#fff1c9')
  const YEL = rgb('#f7c531')
  const GOLD = rgb('#ef9d1c')
  const CALYX = rgb('#7f9a66')
  const rings: Ring[] = [
    { s: -0.05, r: 0.24, lobes: 0, tint: CALYX, seam: 0.5 },
    { s: 0.24, r: 0.3, lobes: 0, tint: CALYX, seam: 0 },
    { s: 0.82, r: 0.72, lobes: 0.45, tint: WHITE, seam: 0.5 },
    { s: 0.98, r: 1.0, lobes: 1, tint: WHITE, seam: 0.03 },
    { s: 1.02, r: 0.95, lobes: 1, tint: WHITE, seam: 0 },
    { s: 0.9, r: 0.72, lobes: 0.8, tint: CREAM, seam: 0.03 },
    { s: 0.7, r: 0.36, lobes: 0.2, tint: YEL, seam: 0.5 },
    { s: 0.5, r: 0.02, lobes: 0, tint: GOLD, seam: 0.5 },
  ]
  const A = 15
  const d = norm(dir)
  const t1 = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  const t2 = cross(d, t1)
  const n = rings.length * A
  const pos = new Float32Array(n * 3)
  const tint = new Float32Array(n * 3)
  const seam = new Float32Array(n)
  const ctr = new Float32Array(n * 3)
  const axis = new Float32Array(n * 3)
  const along = new Float32Array(n)
  const lob = new Float32Array(n)
  rings.forEach((g, i) =>
    Array.from({ length: A }, (_, j) => {
      const th = (j / A) * TAU
      const c = Math.cos(5 * th + roll)
      const r = R * g.r * (1 + 0.2 * g.lobes * c)
      const s = L * g.s + L * 0.035 * g.lobes * c
      const v = i * A + j
      const p = add(add(add(base, d, s), t1, Math.cos(th) * r), t2, Math.sin(th) * r)
      pos.set(p, v * 3)
      tint.set(g.tint, v * 3)
      seam[v] = g.seam
      ctr.set(base, v * 3)
      axis.set(d, v * 3)
      along[v] = s
      lob[v] = lobe
    }),
  )
  const idx: number[] = []
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < A; j++) {
      const a = i * A + j
      const b = i * A + ((j + 1) % A)
      const c = a + A
      const e = b + A
      idx.push(a, b, c, b, e, c)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3))
  geo.setAttribute('seam', new THREE.BufferAttribute(seam, 1))
  geo.setAttribute('ctr', new THREE.BufferAttribute(ctr, 3))
  geo.setAttribute('axis', new THREE.BufferAttribute(axis, 3))
  geo.setAttribute('along', new THREE.BufferAttribute(along, 1))
  geo.setAttribute('lobe', new THREE.BufferAttribute(lob, 1))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  out.push(geo)
}

// ── the four trees ───────────────────────────────────────────────────────────────────────────────────────────────

type Mesh = TreeBuilt['meshes'][number]
const done = (meshes: Mesh[]): TreeBuilt => ({ meshes, triangles: meshes.reduce((s, m) => s + tris(m.geometry), 0) })

function sabino(): TreeBuilt {
  const rand = seeded(11)
  const BARK = rgb('#8c4a31')
  const trunk: Piece[] = [
    fluted(seg('trunk', [[0, -0.1, 0], [0.02, 1.2, 0], [0.06, 2.8, 0.02], [0.1, 4.6, 0.05]], [0.74, 0.56, 0.44, 0.3], 0, BARK, 0, 0), 7, 0.14, 0.3, 3.8),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU + 0.3 + rand() * 0.3
      return seg('root', [[Math.cos(a) * 1.2, -0.1, Math.sin(a) * 1.2], [Math.cos(a) * 0.5, 1.15, Math.sin(a) * 0.5]], [0.3, 0.2], 0.45, BARK, 0, 0.5)
    }),
    ...Array.from({ length: 3 }, (_, i) => {
      const a = (i / 3) * TAU + 1
      return seg('limb', [[0, 2.5, 0], [Math.cos(a) * 0.8, 3.5, Math.sin(a) * 0.8], [Math.cos(a) * 1.2, 4.5, Math.sin(a) * 1.2]], [0.24, 0.17, 0.12], 0.3, BARK, 0, 0.3 + i * 0.2)
    }),
  ]
  const GREENS = ['#4a8f80', '#579b8b', '#40857b', '#64a793', '#4b917d'].map(rgb)
  const crown: Piece[] = [blob('core', [0, 6.1, 0], [1.6, 2.75, 1.6], 0, GREENS[2]!, 1, 0.5)]
  let line = 2
  // tiers of hanging sprays: each leaves the core, arches out and hangs down to a narrow tip, like a weeping fringe
  const tiers: [number, number, number, number, number][] = [
    [4.1, 2.25, 10, 0.5, 1.7],
    [5.45, 2.35, 10, 0.5, 1.6],
    [6.8, 2.05, 9, 0.46, 1.45],
    [8.0, 1.45, 6, 0.42, 1.2],
  ]
  tiers.forEach(([y, R, count, rr, hang], t) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + t * 0.33 + (rand() - 0.5) * 0.3
      const c = Math.cos(a)
      const s = Math.sin(a)
      const Rj = R * (0.93 + rand() * 0.14)
      const drop = hang * (0.85 + rand() * 0.3)
      crown.push(
        seg(
          'spray',
          [[c * Rj * 0.35, y + 0.55, s * Rj * 0.35], [c * Rj * 0.82, y + 0.3, s * Rj * 0.82], [c * Rj * 1.0, y - drop * 0.35, s * Rj * 1.0], [c * Rj * 1.02, y - drop * 0.75, s * Rj * 1.02], [c * Rj * 0.97, y - drop, s * Rj * 0.97]],
          [rr * 0.8, rr, rr * 0.9, rr * 0.6, rr * 0.22],
          0.2,
          GREENS[(i + t * 2) % GREENS.length]!,
          line++,
          rand(),
        ),
      )
    }
  })
  crown.push(blob('top', [0, 8.35, 0], [0.95, 0.72, 0.95], 0.35, GREENS[3]!, line++, 0.2))

  const tb = bounds(trunk, 0.15)
  const cb = bounds(crown, 0.15)
  const T = sculpt(trunk, crown, { ...tb, h: 0.09, lump: 0.05, freq: 1.3, seed: 1, error: 0.04 })
  const C = sculpt(crown, trunk, { ...cb, h: 0.14, lump: 0.08, freq: 0.9, seed: 2, error: 0.09 })
  const bark = cartonMaterial({
    name: 'sabino-bark',
    seamW: 0.04,
    strip: 0.3,
    chip: 0.018,
    relief: 0.012,
    paint: barkPaint({ line: glsl('#5a2a1c'), band: glsl('#f3e2b8'), dots: glsl('#d8452e'), strokes: 10, at: 1.75 }),
  })
  const leaves = cartonMaterial({
    name: 'sabino-crown',
    seamW: 0.045,
    strip: 0.34,
    chip: 0.008,
    relief: 0.014,
    paint: /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint;
  float id; float id2;
  vec3 down = vec3(0.0, -1.0, 0.0);
  float f1 = featherMotif(p, n, 0.5, 0.62, 0.17, 0.013, 0.075, down, 0.7, 1.0, id);
  float f2 = featherMotif(p + vec3(0.25, 0.0, 0.25), n, 0.5, 0.5, 0.14, 0.011, 0.07, down, 0.7, 2.0, id2);
  col = mix(col, mix(${glsl('#a9e4cf')}, ${glsl('#d7f3e3')}, step(0.6, id)), f1);
  col = mix(col, ${glsl('#17565c')}, f2 * (1.0 - f1));
  vec2 d = dotMotif(p, n, 0.42, 0.03, 0.0, 3.0, id);
  col = mix(col, ${glsl('#f5f1dc')}, d.x * step(0.55, id) * (1.0 - f1));
  return col;
}`,
  })
  return done([
    { geometry: T.geometry, material: bark },
    { geometry: C.geometry, material: leaves },
  ])
}

function encino(): TreeBuilt {
  const rand = seeded(23)
  const BARK = rgb('#6f4a31')
  const trunk: Piece[] = [
    seg('trunk', [[0, -0.1, 0], [0.08, 1.0, 0.02], [0, 1.9, 0.05]], [0.52, 0.42, 0.45], 0, BARK, 0, 0),
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * TAU + 0.5
      return seg('root', [[Math.cos(a) * 0.85, -0.1, Math.sin(a) * 0.85], [Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3]], [0.2, 0.15], 0.3, BARK, 0, 0.5)
    }),
    ...Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * TAU + 0.25 + (rand() - 0.5) * 0.5
      const c = Math.cos(a)
      const s = Math.sin(a)
      const k = (rand() - 0.5) * 0.5
      return seg(
        'limb',
        [[0, 1.65, 0], [c * 0.55 - s * k, 2.45, s * 0.55 + c * k], [c * 1.3 + s * k, 3.0, s * 1.3 - c * k], [c * 1.85, 3.7, s * 1.85]],
        [0.3, 0.25, 0.19, 0.14],
        0.22,
        BARK,
        0,
        0.3 + i * 0.15,
      )
    }),
    blob('knot', [0.4, 1.2, 0.18], [0.13, 0.16, 0.13], 0.12, BARK, 0, 0.9),
    blob('knot', [-0.28, 0.8, -0.35], [0.12, 0.14, 0.12], 0.12, BARK, 0, 0.9),
  ]
  const GREENS = ['#1f6b3a', '#28793f', '#1b5d35', '#2f8545', '#236f3c'].map(rgb)
  const crown: Piece[] = [blob('core', [0, 4.25, 0], [2.1, 1.45, 2.1], 0, GREENS[0]!, 1, 0.5)]
  let line = 2
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + (rand() - 0.5) * 0.3
    const r = 1.25 + rand() * 0.2
    crown.push(blob('lobe', [Math.cos(a) * 2.15, 3.75 + rand() * 0.35, Math.sin(a) * 2.15], [r, r * 0.8, r], 0.35, GREENS[(i + 1) % 5]!, line++, rand()))
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.6
    crown.push(blob('top', [Math.cos(a) * 0.9, 4.95, Math.sin(a) * 0.9], [1.05, 0.95, 1.05], 0.35, GREENS[(i + 3) % 5]!, line++, rand()))
  }
  const tb = bounds(trunk, 0.15)
  const cb = bounds(crown, 0.15)
  const T = sculpt(trunk, crown, { ...tb, h: 0.07, lump: 0.045, freq: 1.5, seed: 3, error: 0.03 })
  const C = sculpt(crown, trunk, { ...cb, h: 0.1, lump: 0.09, freq: 0.95, seed: 4, error: 0.05 })
  const bark = cartonMaterial({
    name: 'encino-bark',
    seamW: 0.035,
    strip: 0.26,
    chip: 0.025,
    relief: 0.01,
    paint: barkPaint({ line: glsl('#43291b'), band: glsl('#f2c14e'), dots: glsl('#2c7a8c'), strokes: 9, at: 1.05 }),
  })
  const leaves = cartonMaterial({
    name: 'encino-crown',
    seamW: 0.045,
    strip: 0.3,
    chip: 0.005,
    relief: 0.013,
    paint: /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint;
  float id; float id2; float id3;
  vec3 lf = leafMotif(p, n, 0.62, 0.42, 0.11, 0.014, vec3(0.0, 1.0, 0.0), 3.5, 1.0, id);
  col = mix(col, mix(${glsl('#5fb04a')}, ${glsl('#86c95a')}, step(0.5, id)), lf.x);
  col = mix(col, ${INKC}, max(lf.y, lf.z * lf.x));
  vec2 d1 = dotMotif(p + 0.3, n, 0.36, 0.05, 0.012, 2.0, id2);
  float free1 = 1.0 - max(lf.x, lf.y);
  col = mix(col, ${glsl('#a6dc72')}, d1.x * free1);
  col = mix(col, ${INKC}, d1.y * free1);
  vec2 d2 = dotMotif(p + 0.7, n, 0.27, 0.025, 0.0, 3.0, id3);
  col = mix(col, ${glsl('#f4c542')}, d2.x * free1 * (1.0 - max(d1.x, d1.y)) * step(0.35, id3));
  return col;
}`,
  })
  return done([
    { geometry: T.geometry, material: bark },
    { geometry: C.geometry, material: leaves },
  ])
}

function anacahuita(): TreeBuilt {
  const rand = seeded(37)
  const BARK = rgb('#7b6655')
  const trunk: Piece[] = [
    seg('trunk', [[0, -0.1, 0], [0.04, 0.8, 0]], [0.25, 0.2], 0, BARK, 0, 0),
    ...Array.from({ length: 3 }, (_, i) => {
      const a = (i / 3) * TAU + 0.4
      return seg('stem', [[0.04, 0.72, 0], [Math.cos(a) * 0.4, 1.5, Math.sin(a) * 0.4], [Math.cos(a) * 0.6, 2.1, Math.sin(a) * 0.6]], [0.15, 0.12, 0.1], 0.16, BARK, 0, 0.3 + i * 0.2)
    }),
  ]
  const GREYS = ['#8ba687', '#97b192', '#7f9c80', '#a2b99b'].map(rgb)
  const crown: Piece[] = [blob('core', [0, 2.75, 0], [1.45, 1.1, 1.45], 0, GREYS[0]!, 1, 0.5)]
  let line = 2
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + (rand() - 0.5) * 0.4
    const r = 0.8 + rand() * 0.15
    crown.push(blob('lobe', [Math.cos(a) * 1.15, 2.55 + rand() * 0.3, Math.sin(a) * 1.15], [r, r * 0.9, r], 0.18, GREYS[(i + 1) % 4]!, line++, rand()))
  }
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI + 0.7
    crown.push(blob('top', [Math.cos(a) * 0.45, 3.25, Math.sin(a) * 0.45], [0.72, 0.66, 0.72], 0.18, GREYS[(i + 2) % 4]!, line++, rand()))
  }
  const tb = bounds(trunk, 0.12)
  const cb = bounds(crown, 0.12)
  const T = sculpt(trunk, crown, { ...tb, h: 0.045, lump: 0.025, freq: 2.2, seed: 5, error: 0.02 })
  const C = sculpt(crown, trunk, { ...cb, h: 0.065, lump: 0.06, freq: 1.3, seed: 6, error: 0.035, seamWeight: 10 })

  // white trumpets in clusters over the crown
  // cluster centres spread evenly over the upper crown (farthest-point picks from random surface samples)
  const pts = sampleSurface(C.fine, 4, rand).filter(({ p, n }) => p[1] > 1.9 && n[1] > -0.5)
  const centres: { p: V3; n: V3 }[] = [pts[Math.floor(rand() * pts.length)]!]
  const gap = pts.map((q) => Math.hypot(q.p[0] - centres[0]!.p[0], q.p[1] - centres[0]!.p[1], q.p[2] - centres[0]!.p[2]))
  while (centres.length < 16) {
    let far = 0
    gap.forEach((g, i) => g > gap[far]! && (far = i))
    const c = pts[far]!
    centres.push(c)
    pts.forEach((q, i) => (gap[i] = Math.min(gap[i]!, Math.hypot(q.p[0] - c.p[0], q.p[1] - c.p[1], q.p[2] - c.p[2]))))
  }
  const flowers: THREE.BufferGeometry[] = []
  for (const { p, n } of centres) {
    const t1 = norm(cross(n, [0, 1, 0.01]))
    const t2 = cross(n, t1)
    const count = rand() < 0.3 ? 3 : 2
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + rand()
      const off = add(add([0, 0, 0], t1, Math.cos(a) * 0.14), t2, Math.sin(a) * 0.14)
      const dir = norm(add(add(n, off, 3.2), [0, 0.35, 0]))
      trumpet(add(add(p, off), n, -0.06), dir, 0.34 + rand() * 0.06, 0.14 + rand() * 0.02, rand() * TAU, rand(), flowers)
    }
  }
  const bark = cartonMaterial({
    name: 'anacahuita-bark',
    seamW: 0.025,
    strip: 0.16,
    chip: 0.03,
    relief: 0.007,
    paint: barkPaint({ line: glsl('#4e3d33'), band: glsl('#f4efe0'), dots: glsl('#d9592d'), strokes: 7, at: 0.45 }),
  })
  const leaves = cartonMaterial({
    name: 'anacahuita-crown',
    seamW: 0.028,
    strip: 0.24,
    chip: 0.008,
    relief: 0.01,
    paint: /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint;
  float id; float id2;
  vec3 lf = leafMotif(p, n, 0.55, 0.52, 0.17, 0.012, vec3(0.0, 1.0, 0.0), 3.5, 1.0, id);
  col = mix(col, mix(${glsl('#c4d7bb')}, ${glsl('#b3cbb0')}, step(0.5, id)), lf.x);
  col = mix(col, ${glsl('#566f55')}, max(lf.y, lf.z * lf.x));
  vec2 d = dotMotif(p + 0.4, n, 0.3, 0.028, 0.0, 2.0, id2);
  col = mix(col, ${glsl('#eef3e6')}, d.x * (1.0 - max(lf.x, lf.y)) * step(0.4, id2));
  return col;
}`,
  })
  const petals = cartonMaterial({
    name: 'anacahuita-flower',
    seamW: 0.01,
    strip: 0.08,
    chip: 0,
    relief: 0.004,
    roughness: 0.5,
    paint: /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  return vTint;
}`,
  })
  const flowerGeo = mergeGeometries(flowers)!
  return done([
    { geometry: T.geometry, material: bark },
    { geometry: C.geometry, material: leaves },
    { geometry: flowerGeo, material: petals },
  ])
}

/** a zig-zag limb: `segs` straight runs, each turned `bend` off `dir` to alternate sides, a little up-seeking */
function zigzag(start: V3, dir: V3, segs: number, len: number, bend: number, rand: () => number): V3[] {
  const d = norm(dir)
  const side0 = norm(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]))
  const roll = (rand() - 0.5) * 1.2
  const side = norm(add(side0, cross(d, side0), Math.tan(roll)))
  const pts: V3[] = [start]
  let p = start
  for (let i = 0; i < segs; i++) {
    const sgn = i % 2 ? 1 : -1
    const h = norm(add(add(d, side, sgn * bend * (0.8 + rand() * 0.4)), [0, 1, 0], 0.12))
    p = add(p, h, len * (0.85 + rand() * 0.3))
    pts.push(p)
  }
  return pts
}

function paloVerde(): TreeBuilt {
  const rand = seeded(53)
  const BARK = rgb('#7fba3d')
  const BARK2 = rgb('#8cc449')
  const limbs: Piece[] = []
  const tips: { p: V3; d: V3 }[] = []
  const chain = (pts: V3[], r0: number, r1: number, tint: Rgb, lobe: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const ra = r0 + ((r1 - r0) * i) / (pts.length - 1)
      const rb = r0 + ((r1 - r0) * (i + 1)) / (pts.length - 1)
      limbs.push(seg('limb', [pts[i]!, pts[i + 1]!], [ra, rb], 0.07, tint, 0, lobe === 0 && i > 0 ? 0.05 : lobe))
    }
  }
  const trunk = zigzag([0, -0.1, 0], [0, 1, 0], 2, 0.72, 0.3, rand)
  chain(trunk, 0.27, 0.21, BARK, 0)
  const top = trunk[trunk.length - 1]!
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5 + (rand() - 0.5) * 0.4
    const dir: V3 = [Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75]
    const main = zigzag(top, dir, 4, 0.72, 0.5, rand)
    chain(main, 0.19, 0.11, i % 2 ? BARK2 : BARK, 0.2 + i * 0.1)
    const md = norm(add(main[4]!, main[3]!, -1))
    tips.push({ p: main[4]!, d: md })
    for (const k of [1, 2, 3]) {
      if (k === 3 && rand() < 0.4) continue
      const from = main[k]!
      const b = a + (k % 2 ? 0.9 : -0.9) + (rand() - 0.5) * 0.4
      const sub = zigzag(from, [Math.cos(b) * 1.1, 0.7 + rand() * 0.4, Math.sin(b) * 1.1], k === 3 ? 2 : 3, 0.52, 0.55, rand)
      chain(sub, 0.11, 0.085, k % 2 ? BARK : BARK2, 0.5 + rand() * 0.5)
      tips.push({ p: sub[sub.length - 1]!, d: norm(add(sub[sub.length - 1]!, sub[sub.length - 2]!, -1)) })
      // a knee of blossom halfway along the longer twigs
      if (sub.length > 3) tips.push({ p: sub[1]!, d: norm([Math.cos(b), 0.9, Math.sin(b)]) })
    }
  }
  // blossom: at each tip a cluster of lumpy yellow balls (a few yellow-green ones, the tiny leaves)
  const YELLOWS = ['#ffd21f', '#f9c30f', '#ffe04d', '#ffcb2e'].map(rgb)
  const LEAFY = rgb('#bfd84a')
  const puffs: Piece[] = []
  const clusters: Piece[][] = []
  let line = 1
  tips.forEach(({ p, d }, t) => {
    const c = add(p, d, 0.06)
    const n = 3 + Math.floor(rand() * 2)
    const leafy = t % 4 === 2
    const group: Piece[] = [blob('puff', c, [0.17, 0.155, 0.17], 0.1, leafy ? LEAFY : YELLOWS[t % 4]!, line, rand())]
    for (let k = 0; k < n; k++) {
      const o: V3 = [(rand() - 0.5) * 0.5, (rand() - 0.3) * 0.36, (rand() - 0.5) * 0.5]
      const r = 0.13 + rand() * 0.08
      group.push(blob('puff', add(c, o), [r, r * 0.9, r], 0.1, leafy ? LEAFY : YELLOWS[k % 4]!, line, rand()))
    }
    line++
    clusters.push(group)
    puffs.push(...group)
  })
  const lb = bounds(limbs, 0.12)
  const L = sculpt(limbs, puffs, { ...lb, h: 0.05, lump: 0.02, freq: 2.4, seed: 7, error: 0.025 })
  const puffGeos = clusters.map((group, i) => {
    const b = bounds(group, 0.1)
    return sculpt(group, [...limbs.filter((l) => Math.hypot(l.part.bc[0] - group[0]!.part.bc[0], l.part.bc[1] - group[0]!.part.bc[1], l.part.bc[2] - group[0]!.part.bc[2]) < 2), ...puffs.filter((q) => !group.includes(q))], {
      ...b,
      h: 0.045,
      lump: 0.025,
      freq: 3,
      seed: 20 + i,
      error: 0.03,
    }).geometry
  })
  const puffGeo = mergeGeometries(puffGeos)!
  const bark = cartonMaterial({
    name: 'paloverde-bark',
    seamW: 0.025,
    strip: 0.2,
    chip: 0.015,
    relief: 0.008,
    paint: barkPaint({
      line: glsl('#5c9a2a'),
      band: glsl('#ffd52a'),
      dots: glsl('#e0602a'),
      strokes: 6,
      at: 0.55,
      extra: /* glsl */ `
  float id; float id2;
  vec3 fl = flowerMotif(p, n, 0.3, 0.07, 0.01, 4.0, id);
  float on = step(0.45, id) * (1.0 - band * trunk);
  col = mix(col, ${glsl('#ffd52a')}, fl.x * on);
  col = mix(col, ${INKC}, fl.y * on);
  col = mix(col, ${glsl('#e0602a')}, fl.z * on);
  vec3 lf = leafMotif(p, n, 0.2, 0.08, 0.02, 0.006, vec3(0.0, 1.0, 0.0), 2.0, 7.0, id2);
  col = mix(col, ${glsl('#3f7a22')}, lf.x * (1.0 - fl.x * on) * step(0.5, id2));`,
    }),
  })
  const blossom = cartonMaterial({
    name: 'paloverde-blossom',
    seamW: 0.018,
    strip: 0.12,
    chip: 0,
    relief: 0.006,
    paint: /* glsl */ `
vec3 paint(vec3 p, vec3 n) {
  vec3 col = vTint;
  float id; float id2;
  vec2 d = dotMotif(p, n, 0.1, 0.018, 0.006, 1.0, id);
  float leafy = 1.0 - step(0.85, vTint.r);
  col = mix(col, mix(${glsl('#e2531f')}, ${glsl('#6f9a2a')}, leafy), d.x * step(0.4, id));
  vec2 d2 = dotMotif(p + 0.05, n, 0.08, 0.011, 0.0, 2.0, id2);
  col = mix(col, ${glsl('#fff6d0')}, d2.x * step(0.5, id2) * (1.0 - d.x));
  return col;
}`,
  })
  return done([
    { geometry: L.geometry, material: bark },
    { geometry: puffGeo, material: blossom },
  ])
}

export const TREES: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }
