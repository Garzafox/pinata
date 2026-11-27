// PROTOTYPE — variant A's kit (/prototype/arboles?variant=A, "Flecos de crepé"): the pieces every kind is made from.
//   papered     an SDF meshed, simplified and wrapped in the tile-mosaic paper, painted by region
//   fluted      a trunk part with vertical flutes that flare into buttresses at the foot (the sabino's)
//   skirts      rows of cut crepe fringe glued round each canopy blob, top to bottom, each row hanging over the one
//               below like a piñata's ruffles, so the fringe is the canopy's surface; dark at the glued root, light at
//               the cut tips, the rows alternating crepe rolls
//   garland     fringe glued along a line (a palo verde twig) instead of round a blob
//   trumpets    paper flowers: a yellow throat opening to a white five-lobed mouth (the anacahuita's)
// Every strand is two quads (root → knee → tip) so it can hug the surface and then fall; all the fringe of a tree is
// one geometry and one draw call, with crinkle ridges across each strand drawn in the shader.
import * as THREE from 'three'
import { type Field, type Part, type V3, gradient, smin, surfaceNets } from '../../../paper/sdf'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../paper/tileMaterial'
import { simplifyMesh } from '../../../paper/simplify'

export type Mesh = { geometry: THREE.BufferGeometry; material: THREE.Material }
export const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

export function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

// ── tile-mosaic SDF pieces ─────────────────────────────────────────────────────────────────────────────────────────

const LOOK: TileLook = { shingle: 0.68, value: 0.2, tilt: 0.28, roughness: 1, ...RELIEF }

export interface PaperedOpts {
  min: V3
  max: V3
  /** mesher cell */
  h: number
  /** simplifier error (m) */
  error: number
  /** region grid cell */
  vox: number
  colors: string[]
  /** region index at a point near the surface */
  regionOf: (p: V3) => number
  tileW: number
  tileH: number
  /** how much the normals weigh in the simplifier (default 1.5): less lets it take more triangles off long smooth limbs */
  normalW?: number
}

/** The field meshed, simplified and papered; also hands back the fine mesh (for sampling). */
export function papered(f: Field, o: PaperedOpts): { mesh: Mesh; fine: THREE.BufferGeometry } {
  const fine = surfaceNets(f, o.min, o.max, o.h)
  const geometry = simplifyMesh(fine, { error: o.error, weights: { normal: o.normalW ?? 1.5 } })
  // the grid spans the padded box on the mesher's lattice, but only the cells round the fine mesh's vertices are ever
  // painted (0.3-2.4%): the rest were 97-99% of the bytes. Crop it to the vertices' box plus 2 cells, aligned to that
  // lattice, so every cell keeps its centre and its value and the shader's lookup lands on the same ones; the cells
  // beyond the paint are 0 at the crop's edge too, so a lookup that clamps there still reads what it used to
  const full: V3 = [
    Math.ceil((o.max[0] - o.min[0]) / o.vox) + 1,
    Math.ceil((o.max[1] - o.min[1]) / o.vox) + 1,
    Math.ceil((o.max[2] - o.min[2]) / o.vox) + 1,
  ]
  const vp = fine.attributes.position!.array as Float32Array
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < vp.length; v += 3)
    for (let a = 0; a < 3; a++) {
      const c = Math.floor((vp[v + a]! - o.min[a]!) / o.vox)
      if (c < lo[a]!) lo[a] = c
      if (c > hi[a]!) hi[a] = c
    }
  const i0: V3 = [0, 0, 0]
  const dims: V3 = [1, 1, 1]
  for (let a = 0; a < 3; a++) {
    i0[a] = Math.max(0, lo[a]! - 2)
    dims[a] = Math.min(full[a]! - 1, hi[a]! + 2) - i0[a]! + 1
  }
  const min: V3 = [o.min[0] + i0[0] * o.vox, o.min[1] + i0[1] * o.vox, o.min[2] + i0[2] * o.vox]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  // paint the cell of each vertex and its neighbours rather than testing the whole box
  const done = new Uint8Array(data.length)
  for (let v = 0; v < vp.length; v += 3) {
    const ci = Math.floor((vp[v]! - o.min[0]) / o.vox) - i0[0]
    const cj = Math.floor((vp[v + 1]! - o.min[1]) / o.vox) - i0[1]
    const ck = Math.floor((vp[v + 2]! - o.min[2]) / o.vox) - i0[2]
    for (let dk = -1; dk <= 1; dk++)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const i = ci + di
          const j = cj + dj
          const k = ck + dk
          if (i < 0 || j < 0 || k < 0 || i >= dims[0] || j >= dims[1] || k >= dims[2]) continue
          const c = i + dims[0] * (j + dims[1] * k)
          if (done[c]) continue
          done[c] = 1
          // the centre worked out from the full grid's origin, so rounding asks regionOf about the very same point
          data[c] = o.regionOf([o.min[0] + (i0[0] + i + 0.5) * o.vox, o.min[1] + (i0[1] + j + 0.5) * o.vox, o.min[2] + (i0[2] + k + 0.5) * o.vox])
        }
  }
  const tiles: Tiles = { data, min, dims }
  const material = tileMaterial(tiles, LOOK, { colors: o.colors.map(hex), tileW: o.tileW, tileH: o.tileH, vox: o.vox }).material
  return { mesh: { geometry, material }, fine }
}

/**
 * `fieldOf`, bucketed: a coarse grid over [min, max] lists, per cell, only the parts that can matter there (their bounds
 * within `margin` of it), so a tree of dozens of limbs costs a few parts per lookup, not all of them. Where no part is
 * near, it answers `margin` (a true lower bound: the surface is at least that far), which the mesher treats as clear.
 */
export function fastField(parts: Part[], min: V3, max: V3, cell = 0.4, margin = 0.4): Field {
  const nx = Math.max(1, Math.ceil((max[0] - min[0]) / cell))
  const ny = Math.max(1, Math.ceil((max[1] - min[1]) / cell))
  const nz = Math.max(1, Math.ceil((max[2] - min[2]) / cell))
  const half = (cell * Math.sqrt(3)) / 2
  const lists: Part[][] = []
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const cx = min[0] + (i + 0.5) * cell
        const cy = min[1] + (j + 0.5) * cell
        const cz = min[2] + (k + 0.5) * cell
        lists.push(parts.filter((p) => Math.hypot(cx - p.bc[0], cy - p.bc[1], cz - p.bc[2]) - p.br < half + margin + p.k))
      }
  const eval_ = (L: Part[], x: number, y: number, z: number) => {
    let d = 1e9
    for (const p of L) {
      const lb = Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      if (lb > d + p.k) continue
      d = smin(d, p.dist(x, y, z), p.k)
    }
    return d
  }
  return (x, y, z) => {
    const i = Math.floor((x - min[0]) / cell)
    const j = Math.floor((y - min[1]) / cell)
    const k = Math.floor((z - min[2]) / cell)
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return eval_(parts, x, y, z)
    const L = lists[i + nx * (j + ny * k)]!
    return L.length ? eval_(L, x, y, z) : margin
  }
}

/**
 * A trunk with `n` vertical flutes, deepening and flaring into buttresses toward the foot, twisting a little as it
 * rises: a round cone from the ground to `top`, its radius pushed in and out round the axis.
 */
export function fluted(name: string, base: V3, top: V3, r0: number, r1: number, n: number, depth: number, flare: number, k: number): Part {
  const [bx, by, bz] = base
  const hgt = top[1] - by
  const lean = [(top[0] - bx) / hgt, (top[2] - bz) / hgt]
  return {
    name,
    k,
    bc: [(bx + top[0]) / 2, (by + top[1]) / 2, (bz + top[2]) / 2],
    br: hgt / 2 + r0 + flare + depth,
    dist(x, y, z) {
      const t = Math.min(1, Math.max(0, (y - by) / hgt))
      const cx = bx + lean[0]! * (y - by)
      const cz = bz + lean[1]! * (y - by)
      const dx = x - cx
      const dz = z - cz
      const a = Math.atan2(dz, dx) + t * 0.9
      const foot = Math.exp(-t * 5.5)
      const rib = Math.cos(a * n)
      // flutes: sharp ridges, round valleys; buttresses: the ridges pushed out near the ground
      const r = r0 + (r1 - r0) * t + flare * foot * Math.max(0, rib) ** 3 + depth * (0.35 + foot) * (Math.abs(rib) ** 0.6 * Math.sign(rib))
      const radial = Math.hypot(dx, dz) - r
      const cap = Math.max(by - y, y - top[1])
      return (cap > 0 ? Math.hypot(Math.max(radial, 0), cap) : Math.max(radial, cap)) * 0.6
    },
    info(x, y, z, out) {
      out.t = (y - by) / hgt
      out.a = Math.atan2(z - bz, x - bx)
      out.r = Math.hypot(x - bx, z - bz)
    },
  }
}

// ── crepe fringe ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface Strand {
  /** root, glued on the surface */
  p: V3
  /** the surface's outward normal there */
  n: V3
  len: number
  wid: number
  /** how far the first half stands off the surface (0 = lies on it) */
  lift: number
  /** how much the second half falls straight down (0 = keeps the first half's line, 1 = plumb) */
  droop: number
  /** sRGB-free linear colour of the crepe roll */
  color: THREE.Color
  /** root and tip brightness (dark inside, light at the cut ends) */
  root: number
  tipB: number
  /** the width's twist at the tip (rad) */
  twist: number
  /** 1: one straight quad (short ruffles); 2 (default): hugs, then falls */
  segs?: 1 | 2
}

/** Builds strands (and any twig tubes already pushed) into one geometry: position, normal, color, crinkle. */
export class FringeBuilder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  crk: number[] = []
  idx: number[] = []
  strands = 0

  strand(s: Strand) {
    const n = new THREE.Vector3(...s.n).normalize()
    const down = new THREE.Vector3(0, -1, 0)
    const t = down.clone().addScaledVector(n, n.y)
    if (t.lengthSq() < 0.04) t.set(n.x, 0, n.z)
    if (t.lengthSq() < 1e-6) t.set(1, 0, 0)
    t.normalize()
    const d1 = t.clone().addScaledVector(n, s.lift).normalize()
    // the fall: plumb, flared a touch out from the canopy
    const fall = new THREE.Vector3(n.x * 0.22, -1, n.z * 0.22).normalize()
    const d2 = d1.clone().lerp(fall, s.droop).normalize()
    const side = new THREE.Vector3().crossVectors(n, t).normalize()
    // front face (winding side × along) faces out
    if (new THREE.Vector3().crossVectors(side, d1).dot(n) < 0) side.negate()
    const p0 = new THREE.Vector3(...s.p).addScaledVector(n, 0.01)
    const p1 = p0.clone().addScaledVector(d1, s.len * 0.45)
    const p2 = p1.clone().addScaledVector(d2, s.len * 0.55)
    const fn1 = new THREE.Vector3().crossVectors(side, d1).normalize()
    const fn2 = new THREE.Vector3().crossVectors(side, d2).normalize()
    // the tip's width twisted about its line
    const side2 = side.clone().applyAxisAngle(d2, s.twist)
    const rows: [THREE.Vector3, THREE.Vector3, number, THREE.Vector3, number][] =
      s.segs === 1
        ? [
            [p0, side, s.wid, fn1, s.root],
            [p0.clone().addScaledVector(d1.clone().lerp(d2, 0.5).normalize(), s.len), side2, s.wid * 0.84, fn1.clone().add(fn2).normalize(), s.tipB],
          ]
        : [
            [p0, side, s.wid, fn1, s.root],
            [p1, side.clone().lerp(side2, 0.4), s.wid * 0.96, fn1.clone().add(fn2).normalize(), (s.root + s.tipB) * 0.5 + 0.08],
            [p2, side2, s.wid * 0.84, fn2, s.tipB],
          ]
    const v0 = this.pos.length / 3
    const nn = new THREE.Vector3()
    rows.forEach(([p, sd, w, fn, b], r) => {
      for (const u of [-0.5, 0.5]) {
        this.pos.push(p.x + sd.x * w * u, p.y + sd.y * w * u, p.z + sd.z * w * u)
        // lit as the soft canopy it makes, a little as the strand itself
        nn.copy(fn).multiplyScalar(0.4).addScaledVector(n, 0.6).normalize()
        this.nor.push(nn.x, nn.y, nn.z)
        this.col.push(s.color.r * b, s.color.g * b, s.color.b * b)
        this.crk.push(r === 0 ? 0 : r === rows.length - 1 ? s.len / 0.028 : (s.len * 0.45) / 0.028)
      }
    })
    for (let r = 0; r < rows.length - 1; r++) {
      const a = v0 + r * 2
      this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    this.strands++
  }

  /** a thin tube along a polyline (a twig), in the fringe's material: `sides` round, radius r0 → r1 */
  twig(pts: THREE.Vector3[], r0: number, r1: number, color: THREE.Color, sides = 4) {
    const v0 = this.pos.length / 3
    const seg = pts.length
    const up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < seg; i++) {
      const a = pts[Math.max(0, i - 1)]!
      const b = pts[Math.min(seg - 1, i + 1)]!
      const d = b.clone().sub(a).normalize()
      const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up
      const e1 = new THREE.Vector3().crossVectors(d, u).normalize()
      const e2 = new THREE.Vector3().crossVectors(d, e1).normalize()
      const r = r0 + ((r1 - r0) * i) / (seg - 1)
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2
        const nx = e1.x * Math.cos(ang) + e2.x * Math.sin(ang)
        const ny = e1.y * Math.cos(ang) + e2.y * Math.sin(ang)
        const nz = e1.z * Math.cos(ang) + e2.z * Math.sin(ang)
        this.pos.push(pts[i]!.x + nx * r, pts[i]!.y + ny * r, pts[i]!.z + nz * r)
        this.nor.push(nx, ny, nz)
        const b = 0.85 + 0.15 * Math.max(0, ny)
        this.col.push(color.r * b, color.g * b, color.b * b)
        this.crk.push(0)
      }
    }
    for (let i = 0; i < seg - 1; i++)
      for (let k = 0; k < sides; k++) {
        const a = v0 + i * sides + k
        const b = v0 + i * sides + ((k + 1) % sides)
        this.idx.push(a, a + sides, b, b, a + sides, b + sides)
      }
  }

  /** raw triangles (flowers): positions, normals, linear colours */
  raw(p: number[], n: number[], c: number[], idx: number[]) {
    const v0 = this.pos.length / 3
    this.pos.push(...p)
    this.nor.push(...n)
    this.col.push(...c)
    for (let i = 0; i < p.length / 3; i++) this.crk.push(0)
    for (const i of idx) this.idx.push(v0 + i)
  }

  build(): Mesh {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('crinkle', new THREE.Float32BufferAttribute(this.crk, 1))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return { geometry: g, material: fringeMaterial() }
  }
}

/** Crepe: matte, both faces, the vertex colours, with fine crinkle ridges across each strand (faded out with distance). */
export function fringeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float crinkle;\nvarying float vCrinkle;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCrinkle = crinkle;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCrinkle;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cw = fwidth(vCrinkle);
        float ridge = abs(fract(vCrinkle) - 0.5) * 2.0;
        diffuseColor.rgb *= 1.0 - 0.13 * (1.0 - ridge) * clamp(1.0 - cw * 1.6, 0.0, 1.0);`,
      )
      // both faces lit by the vertex normal as it is (the canopy's soft round shading), not flipped on the back face
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
  }
  m.customProgramCacheKey = () => 'arboles-a-fringe'
  return m
}

// ── skirts: rows of fringe round canopy blobs ──────────────────────────────────────────────────────────────────────

export interface Blob {
  c: V3
  r: V3
}

export interface SkirtLook {
  /** distance between rows, along the surface (m) */
  rowGap: number
  wid: number
  /** strand spacing, in widths (1 = edge to edge) */
  spacing: number
  len: [number, number]
  lift: [number, number]
  droop: number
  /** chance a strand is missing (sparse fringe) */
  skip: number
  /** crepe rolls, sRGB hex; rows cycle through them */
  rolls: string[]
  root: number
  tipB: number
  /** the canopy's darkest (bottom, inside) and lightest heights, for shading */
  shadeY: [number, number]
  /** rows start this far down from the blob's top (rad, polar); rows stop at `thetaMax` */
  thetaMax?: number
  /** where a strand may be rooted (e.g. not inside the trunk) */
  keep?: (p: V3, n: V3) => boolean
  segs?: 1 | 2
  /** how deep inside the canopy a blob's point may be and still be rooted (projected out onto the surface) */
  bury?: number
  /** tip twist spread (rad) */
  twist?: number
  /** with this, only strands on a face turned up more than it (n.y) hug then fall (two quads); the rest, hanging off
   * the sides and underside where the hug can't be seen, are one straight quad */
  hugY?: number
  /** how much less the strands on a clump's top droop (0 = they fall like the rest, lying over it like hair; the
   * default 0.75 leaves them sticking out, a ruffled crown) */
  topStiff?: number
}

/**
 * Rows of fringe round each blob, from its crown down, each row a ring round the blob (its strands spaced by width,
 * brick-offset from the row above), rooted on the canopy's actual surface `f` (buried stretches skipped).
 */
export function skirts(fb: FringeBuilder, blobs: Blob[], f: Field, look: SkirtLook, rand: () => number, roots?: V3[]) {
  const rolls = look.rolls.map((c) => new THREE.Color(c))
  blobs.forEach((b, bi) => {
    const [rx, ry, rz] = b.r
    const meridian = Math.PI * (0.5 * (rx + rz) * 0.5 + ry * 0.5)
    const thetaMax = look.thetaMax ?? Math.PI * 0.97
    const rows = Math.max(2, Math.round((meridian * (thetaMax / Math.PI)) / look.rowGap))
    for (let i = 0; i < rows; i++) {
      const th = ((i + 0.35) / rows) * thetaMax
      const ringR = Math.sin(th) * 0.5 * (rx + rz)
      const count = Math.max(4, Math.round((2 * Math.PI * ringR) / (look.wid * look.spacing)))
      const off = rand()
      const roll = rolls[(i + bi) % rolls.length]!
      for (let j = 0; j < count; j++) {
        if (rand() < look.skip) continue
        const ph = ((j + off + (rand() - 0.5) * 0.3) / count) * Math.PI * 2
        const tj = th + (rand() - 0.5) * (thetaMax / rows) * 0.3
        let p: V3 = [b.c[0] + rx * Math.sin(tj) * Math.cos(ph), b.c[1] + ry * Math.cos(tj), b.c[2] + rz * Math.sin(tj) * Math.sin(ph)]
        // buried deep under a neighbouring blob: no row there (shallower, it's rooted on the blend between them)
        if (f(...p) < -(look.bury ?? 0.3)) continue
        for (let s = 0; s < 3; s++) {
          const d = f(...p)
          const gg = gradient(f, ...p, 0.01)
          p = [p[0] - gg[0] * d, p[1] - gg[1] * d, p[2] - gg[2] * d]
        }
        const n = gradient(f, ...p, 0.01)
        if (look.keep && !look.keep(p, n)) continue
        if (roots) roots.push(p)
        // shade: dark low and inside (facing down), light high and facing up
        const hy = Math.min(1, Math.max(0, (p[1] - look.shadeY[0]) / (look.shadeY[1] - look.shadeY[0])))
        const ao = (0.62 + 0.38 * hy) * (0.85 + 0.15 * n[1])
        const jitter = 0.9 + rand() * 0.2
        fb.strand({
          p,
          n,
          len: look.len[0] + rand() * (look.len[1] - look.len[0]),
          wid: look.wid * (0.85 + rand() * 0.3),
          lift: (look.lift[0] + rand() * (look.lift[1] - look.lift[0])) * (1 - 0.6 * Math.max(0, n[1])),
          droop: look.droop * (0.8 + rand() * 0.4) * (1 - (look.topStiff ?? 0.75) * Math.max(0, n[1]) ** 2),
          color: roll.clone().multiplyScalar(jitter),
          root: look.root * ao,
          tipB: look.tipB * (0.75 + 0.25 * ao),
          twist: (rand() - 0.5) * (look.twist ?? 0.9),
          segs: look.hugY === undefined ? look.segs : n[1] > look.hugY ? 2 : 1,
        })
      }
    }
  })
}

// ── clump cores ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The dark crepe-covered ball under each clump's fringe (it only shows through the gaps): a low ellipsoid per blob,
 * pulled in to `inset` of its size, `lon` × `lat` facets, into the fringe's own geometry (no extra draw call), darker
 * underneath.
 */
export function cores(fb: FringeBuilder, blobs: Blob[], color: THREE.Color, inset = 0.9, lon = 7, lat = 4) {
  for (const b of blobs) {
    const P: number[] = []
    const N: number[] = []
    const C: number[] = []
    const I: number[] = []
    for (let i = 0; i <= lat; i++) {
      const th = (i / lat) * Math.PI
      for (let j = 0; j < lon; j++) {
        const ph = ((j + (i % 2) * 0.5) / lon) * Math.PI * 2
        const nx = Math.sin(th) * Math.cos(ph)
        const ny = Math.cos(th)
        const nz = Math.sin(th) * Math.sin(ph)
        P.push(b.c[0] + nx * b.r[0] * inset, b.c[1] + ny * b.r[1] * inset, b.c[2] + nz * b.r[2] * inset)
        const l = Math.hypot(nx / b.r[0], ny / b.r[1], nz / b.r[2]) || 1
        N.push(nx / b.r[0] / l, ny / b.r[1] / l, nz / b.r[2] / l)
        const k = 0.65 + 0.35 * (ny * 0.5 + 0.5)
        C.push(color.r * k, color.g * k, color.b * k)
      }
    }
    for (let i = 0; i < lat; i++)
      for (let j = 0; j < lon; j++) {
        const a = i * lon + j
        const b2 = i * lon + ((j + 1) % lon)
        const c = (i + 1) * lon + j
        const d = (i + 1) * lon + ((j + 1) % lon)
        // the poles' rings collapse to a point: one triangle there, not two
        if (i > 0) I.push(a, c, b2)
        if (i < lat - 1) I.push(b2, c, d)
      }
    fb.raw(P, N, C, I)
  }
}

// ── paper flowers ──────────────────────────────────────────────────────────────────────────────────────────────────

/** A paper trumpet at p, opening along dir: a yellow throat flaring to a white mouth of five lobes. */
export function trumpet(fb: FringeBuilder, p: THREE.Vector3, dir: THREE.Vector3, size: number, spin: number, throat: THREE.Color, white: THREE.Color) {
  const d = dir.clone().normalize()
  const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
  const e1 = new THREE.Vector3().crossVectors(d, u).normalize()
  const e2 = new THREE.Vector3().crossVectors(d, e1).normalize()
  const N = 10
  const P: number[] = []
  const Nn: number[] = []
  const C: number[] = []
  const I: number[] = []
  // base point (throat)
  P.push(p.x, p.y, p.z)
  Nn.push(d.x, d.y, d.z)
  C.push(throat.r, throat.g, throat.b)
  const ring = (along: number, rad: number, lobe: number, col: THREE.Color, b: number) => {
    for (let k = 0; k < N; k++) {
      const a = spin + (k / N) * Math.PI * 2
      const rr = rad * (k % 2 ? 1 - lobe : 1)
      const ox = e1.x * Math.cos(a) + e2.x * Math.sin(a)
      const oy = e1.y * Math.cos(a) + e2.y * Math.sin(a)
      const oz = e1.z * Math.cos(a) + e2.z * Math.sin(a)
      P.push(p.x + d.x * along * size + ox * rr * size, p.y + d.y * along * size + oy * rr * size, p.z + d.z * along * size + oz * rr * size)
      const nv = new THREE.Vector3(ox, oy, oz).multiplyScalar(0.6).addScaledVector(d, 0.8).normalize()
      Nn.push(nv.x, nv.y, nv.z)
      C.push(col.r * b, col.g * b, col.b * b)
    }
  }
  // one cone, the throat's yellow fading out into the white mouth (a fan: N triangles)
  ring(0.9, 0.72, 0.3, white, 1)
  for (let k = 0; k < N; k++) I.push(0, 1 + k, 1 + ((k + 1) % N))
  fb.raw(P, Nn, C, I)
}

/** A little crepe pompom (a flower tuft): `n` short strands radiating from p. */
export function tuft(fb: FringeBuilder, p: V3, r: number, n: number, colors: THREE.Color[], rand: () => number) {
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 1.7
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const th = i * 2.399963 + rand()
    const dir: V3 = [Math.cos(th) * rr, y, Math.sin(th) * rr]
    fb.strand({
      p: [p[0] + dir[0] * r * 0.2, p[1] + dir[1] * r * 0.2, p[2] + dir[2] * r * 0.2],
      n: dir,
      len: r * (0.75 + rand() * 0.35),
      wid: r * 0.6,
      lift: 2.5,
      droop: 0.15,
      color: colors[Math.floor(rand() * colors.length)]!.clone(),
      root: 0.75,
      tipB: 1.1,
      twist: (rand() - 0.5) * 1.2,
      segs: 1,
    })
  }
}
