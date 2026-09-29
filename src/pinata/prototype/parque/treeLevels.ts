// PROTOTYPE — the park's trees at four levels of detail, all made from the garden's own trees (arboles/variants, A by
// default, C with ?trees=C), so a tree far off is the same tree as the one you walk up to:
//   near  the garden tree's meshes as they are (tile-mosaic wood, crepe fringe or pompoms), casting shadows
//   mid   each mesh cut to ~10–15%, same materials: the papered wood through meshoptimizer (the house simplifier's way,
//         with a triangle target); cards (fringe strands, petals) merged with their neighbours, each run along a row of
//         fringe becoming one wide strand, so every row still closes round its clump — and where cards have no rows to
//         run along (pompom petals, tufts, garlands), every Nth kept, wider and longer; A's clump cores and palo verde
//         twigs simplified; A's trumpets thinned and enlarged
//   far   ~80 triangles: the canopy's vertices clustered (k-means, six), each cluster a paper skirt (a low dome with a
//         zig-zag hem of strand tips, open below) on its fitted ellipsoid, in that clump's own colours (its cards' vertex
//         colours, area-weighted, lighter on top), and a three-sided trunk from the wood's own foot, in the wood's paper
//         colours (read from its tile texture); a sparse canopy (palo verde) gets smaller skirts, the wood's colour mixed
//         in, and a limb out to each from the trunk's fork
//   haze  ~30: the same with three three-sided skirts and a flat trunk, for beyond ~300 m
// Built at the origin, trunk base at y = 0, at the garden's HEIGHT; the park scales each one to its own height. Every
// material gets a per-instance screen-door fade (withFade), so a tree can dissolve from one level into the next.
// For the impostors (impostorTrees.tsx) only the full level is built, its materials patched for their swaps instead
// (`wrap`), and the garden trees handed to `bake` first, before the level's own patches. The tile-mosaic wood takes the
// park's patch (treePaper.ts: tiles at their real size on a scaled tree, the grout filtered) at every level.
import * as THREE from 'three'
import { instanced } from '../arboles/pieces/kit'
import { KINDS, type TreeBuilt, type TreeKind, type TreePart } from '../arboles/types'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { isTiled, parkPaper } from './treePaper'

export type TreeStyle = 'A' | 'C'

export interface LevelMesh {
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

export interface KindLevels {
  kind: TreeKind
  /** near, mid, far, haze */
  levels: [LevelMesh[], LevelMesh[], LevelMesh[], LevelMesh[]]
  /** triangles per tree at each level */
  triangles: [number, number, number, number]
  /** the tree's bounding sphere, at garden size (for culling) */
  centre: THREE.Vector3
  radius: number
}

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

// ── instancing ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the tile-mosaic wood through the park's patch (treePaper.ts) and kit.ts's `instanced`; C's petals lean their shading
 * out of the pompom along `petalOut`, which needs each instance's turn too */
function forInstancing(m: THREE.Material) {
  const key = m.customProgramCacheKey()
  if (isTiled(m)) return instanced(parkPaper(m))
  if (key === 'arboles-c-petal') {
    const base = m.onBeforeCompile.bind(m)
    m.onBeforeCompile = (shader, renderer) => {
      base(shader, renderer)
      shader.vertexShader = shader.vertexShader.replace(
        'vOut = normalMatrix * petalOut;',
        `#ifdef USE_INSTANCING
          vOut = normalMatrix * mat3(instanceMatrix) * petalOut;
        #else
          vOut = normalMatrix * petalOut;
        #endif`,
      )
    }
    m.customProgramCacheKey = () => `${key}-inst`
  }
  return m
}

/**
 * A screen-door fade for swapping a tree's levels: every level's geometry carries a per-instance `fade`; 1 draws it
 * whole, p in [0, 1) draws the share p of its pixels (coming in), 2 + p draws the other 1 − p (going out), so the two
 * levels of a tree mid-swap cover each pixel between them once, dissolving one into the other on a 4×4 Bayer screen.
 */
export function withFade<M extends THREE.Material>(m: M): M {
  if (m.userData.fade) return m
  m.userData.fade = true
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vFade;
        float fadeScreen(vec2 p) {
          p = mod(floor(p), 4.0);
          float lo = mod(2.0 * mod(p.x, 2.0) + 3.0 * mod(p.y, 2.0), 4.0);
          float hi = mod(2.0 * floor(p.x / 2.0) + 3.0 * floor(p.y / 2.0), 4.0);
          return (4.0 * lo + hi + 0.5) / 16.0;
        }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (vFade < 0.999) { if (fadeScreen(gl_FragCoord.xy) >= vFade) discard; }
        else if (vFade > 1.5) { if (fadeScreen(gl_FragCoord.xy) < vFade - 2.0) discard; }`,
      )
  }
  m.customProgramCacheKey = () => `${key()}-fade`
  return m
}

// ── geometry helpers ───────────────────────────────────────────────────────────────────────────────────────────────

/** each vertex's connected component (by the index), and the components' vertex lists in index order */
function components(g: THREE.BufferGeometry) {
  const n = g.attributes.position!.count
  const idx = g.index!.array
  const par = new Int32Array(n)
  for (let i = 0; i < n; i++) par[i] = i
  const find = (x: number) => {
    while (par[x] !== x) x = par[x] = par[par[x]!]!
    return x
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i]!)
    par[find(idx[i + 1]!)] = a
    par[find(idx[i + 2]!)] = a
  }
  const of = new Int32Array(n)
  const lists = new Map<number, number[]>()
  for (let v = 0; v < n; v++) {
    const r = find(v)
    let l = lists.get(r)
    if (!l) lists.set(r, (l = []))
    l.push(v)
  }
  const comps = [...lists.values()]
  comps.forEach((l, c) => l.forEach((v) => (of[v] = c)))
  return { of, comps }
}

/** the triangles `keep` passes, compacted, every attribute carried over (from `over` where it has the attribute) */
function subset(g: THREE.BufferGeometry, keep: (tri: number) => boolean, over: Record<string, Float32Array> = {}) {
  const idx = g.index!.array
  const remap = new Int32Array(g.attributes.position!.count).fill(-1)
  const out: number[] = []
  let n = 0
  for (let t = 0; t < idx.length / 3; t++) {
    if (!keep(t)) continue
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k]!
      if (remap[v] === -1) remap[v] = n++
      out.push(remap[v]!)
    }
  }
  const s = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const src = over[name] ?? a.array
    const w = a.itemSize
    const dst = new Float32Array(n * w)
    for (let v = 0; v < remap.length; v++) {
      const to = remap[v]!
      if (to < 0) continue
      for (let k = 0; k < w; k++) dst[to * w + k] = src[v * w + k]!
    }
    s.setAttribute(name, new THREE.BufferAttribute(dst, w, a.normalized))
  }
  s.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1))
  return s
}

/** geometries with the same attributes, as one */
function concat(gs: THREE.BufferGeometry[]) {
  const live = gs.filter((g) => g.index && g.index.count > 0)
  const first = live[0] ?? gs[0]!
  const out = new THREE.BufferGeometry()
  for (const name of Object.keys(first.attributes)) {
    const w = first.attributes[name]!.itemSize
    const parts = live.map((g) => g.attributes[name]!.array as Float32Array)
    const dst = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
    let o = 0
    for (const p of parts) {
      dst.set(p, o)
      o += p.length
    }
    out.setAttribute(name, new THREE.BufferAttribute(dst, w))
  }
  const idx: number[] = []
  let base = 0
  for (const g of live) {
    for (const i of g.index!.array) idx.push(i + base)
    base += g.attributes.position!.count
  }
  out.setIndex(new THREE.BufferAttribute(idx.length && base < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 1))
  out.computeBoundingSphere()
  gs.forEach((g) => g.dispose())
  return out
}

/**
 * Simplified toward `target` triangles, never moving the surface more than `maxError` (m): meshoptimizer directly (the
 * house simplifier's settings, but with a triangle target), every attribute carried over as simplify.ts does.
 */
function simplifyTo(g: THREE.BufferGeometry, target: number, maxError: number, normalW = 0.4) {
  if (tris(g) <= target) return g.clone()
  const positions = g.attributes.position!.array as Float32Array
  const normals = g.attributes.normal!.array as Float32Array
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(g.index!.array),
    positions,
    3,
    normals,
    3,
    [normalW, normalW, normalW],
    null,
    target * 3,
    maxError,
    ['ErrorAbsolute'],
  )
  const [remap, count] = MeshoptSimplifier.compactMesh(indices)
  const out = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const w = attr.itemSize
    const dst = new Float32Array(count * w)
    for (let v = 0; v < remap.length; v++) {
      const to = remap[v]!
      if (to === 0xffffffff) continue
      for (let k = 0; k < w; k++) dst[to * w + k] = attr.array[v * w + k]!
    }
    out.setAttribute(name, new THREE.BufferAttribute(dst, w, attr.normalized))
  }
  out.setIndex(new THREE.BufferAttribute(indices, 1))
  return out
}

// ── mid ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** how the mid level cuts each part down */
const MID = {
  /** the wood: to this share of its triangles, within [min, max] */
  wood: { share: 0.08, min: 90, max: 240 },
  /** cards (≤ 8 vertices: fringe strands, petals): up to `run` neighbours merged into one, while each is within
   * `gap` of its own width from the last (at the root) and their faces turn less than `turn` (rad) from the run's
   * first; where that doesn't take them down to half (tufts, garlands, pompom petals have no long rows to merge
   * along), every Nth of those kept, down to `share` of the cards' triangles, widened (at most `widen` times) and
   * lengthened (at most `lengthen`) */
  cards: { run: 12, gap: 3, turn: 1.6, share: 0.13, widen: 2.2, lengthen: 1.35 },
  /** the canopy's solid parts (A's clump cores): to this share, within this error (m) */
  cores: { share: 0.12, error: 0.8 },
  /** solid parts on the wood (A's palo verde twigs): to this share, within this error (m) */
  twigs: { share: 0.3, error: 0.08 },
  /** the flowers' solid parts (A's trumpets): every Nth kept, grown this much */
  blooms: { every: 4, grow: 1.7 },
}

function midMesh(g: THREE.BufferGeometry, part: TreePart): THREE.BufferGeometry {
  const { of, comps } = components(g)
  const idx = g.index!.array
  const isCard = (c: number[]) => c.length <= 8 && c.length % 2 === 0
  const cardOf = (t: number) => isCard(comps[of[idx[t * 3]!]!]!)
  const pieces: THREE.BufferGeometry[] = []
  if (comps.some(isCard)) {
    // cards: each run of neighbours (a row of fringe round a clump, a ring of petals) merged into one wide card
    const { keep, over } = mergeCards(g, comps)
    let before = 0
    let kept: number[] = []
    comps.forEach((c, i) => {
      if (!isCard(c)) return
      before += c.length / 2 - 1
      if (keep[i]) kept.push(i)
    })
    const per = kept.length ? (comps[kept[0]!]!.length / 2 - 1) * 2 : 2
    const want = Math.max(4, Math.round((before * 2 * MID.cards.share) / per))
    if (kept.length > want && kept.length * 2 > before / (per / 2)) {
      // still too many (tufts and garlands have no rows to merge along): every Nth, widened across
      const every = kept.length / want
      const widen = Math.min(MID.cards.widen, Math.sqrt(every))
      const lengthen = Math.min(MID.cards.lengthen, every ** 0.25)
      const pos = over.position!
      const next: number[] = []
      kept.forEach((ci, k) => {
        if (Math.floor(k / every) === Math.floor((k - 1) / every) && k > 0) {
          keep[ci] = 0
          return
        }
        next.push(ci)
        const c = comps[ci]!
        // wider about each pair's middle, and longer from the root (a petal out of its pompom, a strand down)
        const root = [0, 1, 2].map((d) => (pos[c[0]! * 3 + d]! + pos[c[1]! * 3 + d]!) / 2)
        for (let i = 0; i + 1 < c.length; i += 2) {
          const a = c[i]! * 3
          const b = c[i + 1]! * 3
          for (let d = 0; d < 3; d++) {
            const m = root[d]! + ((pos[a + d]! + pos[b + d]!) / 2 - root[d]!) * lengthen
            const h = (pos[b + d]! - pos[a + d]!) / 2
            pos[a + d] = m - h * widen
            pos[b + d] = m + h * widen
          }
        }
      })
      kept = next
    }
    pieces.push(subset(g, (t) => keep[of[idx[t * 3]!]!] === 1, over))
  }
  if (comps.some((c) => !isCard(c))) {
    if (part === 'flowers') pieces.push(thinSolids(g, of, comps))
    else {
      const solids = subset(g, (t) => !cardOf(t))
      const t = tris(solids)
      // the papered wood: one piece (or a few); else many small solids: A's cores in the canopy, twigs on the wood
      const one = comps.filter((c) => !isCard(c)).length <= 4
      const target = one
        ? Math.min(MID.wood.max, Math.max(MID.wood.min, Math.round(t * MID.wood.share)))
        : Math.round(t * (part === 'trunk' ? MID.twigs.share : MID.cores.share))
      const error = one ? 1 : part === 'trunk' ? MID.twigs.error : MID.cores.error
      pieces.push(simplifyTo(solids, target, error))
      solids.dispose()
    }
  }
  return concat(pieces)
}

/**
 * Cards merged with their neighbours: runs of consecutive cards (the builders lay a row of fringe, a ring of petals, in
 * order) become one card each, the run's first card stretched across the whole run: in each pair of its vertices across
 * it (a strand's rows, a petal's root and its tip), the one ahead moves to where the run's last card's one ahead is.
 * Colours and normals become the run's average, pair by pair. Returns the cards kept and the moved attributes.
 */
function mergeCards(g: THREE.BufferGeometry, comps: number[][]) {
  const P = g.attributes.position!.array as Float32Array
  const pos = new Float32Array(P)
  const over: Record<string, Float32Array> = { position: pos }
  const avg = (['color', 'normal'] as const).filter((n) => g.attributes[n]?.itemSize === 3)
  for (const n of avg) over[n] = new Float32Array(g.attributes[n]!.array as Float32Array)
  const keep = new Uint8Array(comps.length)
  const cards = comps.map((c, i) => i).filter((i) => comps[i]!.length <= 8 && comps[i]!.length % 2 === 0)
  const mid = (c: number[], pair: number, out: number[]) => {
    for (let d = 0; d < 3; d++) out[d] = (P[c[pair * 2]! * 3 + d]! + P[c[pair * 2 + 1]! * 3 + d]!) / 2
    return out
  }
  const width = (c: number[], pair: number) =>
    Math.hypot(P[c[pair * 2]! * 3]! - P[c[pair * 2 + 1]! * 3]!, P[c[pair * 2]! * 3 + 1]! - P[c[pair * 2 + 1]! * 3 + 1]!, P[c[pair * 2]! * 3 + 2]! - P[c[pair * 2 + 1]! * 3 + 2]!)
  const N = g.attributes.normal!.array as Float32Array
  const facing = (a: number[], b: number[]) => N[a[0]! * 3]! * N[b[0]! * 3]! + N[a[0]! * 3 + 1]! * N[b[0]! * 3 + 1]! + N[a[0]! * 3 + 2]! * N[b[0]! * 3 + 2]!
  const m0 = [0, 0, 0]
  const m1 = [0, 0, 0]
  let i = 0
  while (i < cards.length) {
    const first = comps[cards[i]!]!
    const pairs = first.length / 2
    let j = i + 1
    // the run: same shape, each next to the last at the root, not turned too far from the first
    while (j < cards.length && j - i < MID.cards.run) {
      const c = comps[cards[j]!]!
      const prev = comps[cards[j - 1]!]!
      if (c.length !== first.length) break
      mid(prev, 0, m0)
      mid(c, 0, m1)
      const near = Math.hypot(m1[0]! - m0[0]!, m1[1]! - m0[1]!, m1[2]! - m0[2]!) <= MID.cards.gap * Math.max(width(prev, 0), width(c, 0), 1e-3)
      if (!near || facing(first, c) < Math.cos(MID.cards.turn)) break
      j++
    }
    keep[cards[i]!] = 1
    if (j - i > 1) {
      const last = comps[cards[j - 1]!]!
      for (let p = 0; p < pairs; p++) {
        // which way the run goes, at this pair
        mid(first, p, m0)
        mid(last, p, m1)
        const dir = [m1[0]! - m0[0]!, m1[1]! - m0[1]!, m1[2]! - m0[2]!]
        const ahead = (c: number[]) => {
          const a = c[p * 2]!
          const b = c[p * 2 + 1]!
          const da = P[a * 3]! * dir[0]! + P[a * 3 + 1]! * dir[1]! + P[a * 3 + 2]! * dir[2]!
          const db = P[b * 3]! * dir[0]! + P[b * 3 + 1]! * dir[1]! + P[b * 3 + 2]! * dir[2]!
          return da > db ? a : b
        }
        const from = ahead(last)
        const to = ahead(first)
        for (let d = 0; d < 3; d++) pos[to * 3 + d] = P[from * 3 + d]!
        for (const n of avg) {
          const src = g.attributes[n]!.array as Float32Array
          const dst = over[n]!
          for (const side of [0, 1]) {
            const s = [0, 0, 0]
            for (let k = i; k < j; k++) {
              const v = comps[cards[k]!]![p * 2 + side]!
              for (let d = 0; d < 3; d++) s[d]! += src[v * 3 + d]! / (j - i)
            }
            const v = first[p * 2 + side]!
            if (n === 'normal') {
              const l = Math.hypot(s[0]!, s[1]!, s[2]!) || 1
              for (let d = 0; d < 3; d++) dst[v * 3 + d] = s[d]! / l
            } else for (let d = 0; d < 3; d++) dst[v * 3 + d] = s[d]!
          }
        }
      }
    }
    i = j
  }
  return { keep, over }
}

/** flowers: every Nth solid piece, each grown about its own middle, so the few left still show */
function thinSolids(g: THREE.BufferGeometry, of: Int32Array, comps: number[][]) {
  const pos = new Float32Array(g.attributes.position!.array as Float32Array)
  const keep = new Uint8Array(comps.length)
  let k = 0
  comps.forEach((c, ci) => {
    if (c.length <= 8) return
    if (k++ % MID.blooms.every !== 0) return
    keep[ci] = 1
    const m = [0, 0, 0]
    for (const v of c) for (let d = 0; d < 3; d++) m[d]! += pos[v * 3 + d]! / c.length
    for (const v of c) for (let d = 0; d < 3; d++) pos[v * 3 + d] = m[d]! + (pos[v * 3 + d]! - m[d]!) * MID.blooms.grow
  })
  const idx = g.index!.array
  return subset(g, (t) => keep[of[idx[t * 3]!]!] === 1, { position: pos })
}

// ── colours ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a tile-mosaic material's palette and region texture, caught by running its onBeforeCompile on a stand-in shader */
function tilePaper(m: THREE.Material) {
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' }
  try {
    m.onBeforeCompile(shader as never, null as never)
  } catch {
    return null
  }
  const u = shader.uniforms
  if (!u.uPal || !u.uRegions) return null
  const tex = u.uRegions.value as THREE.Data3DTexture
  return {
    pal: u.uPal.value as THREE.Color[],
    data: tex.image.data as Uint8Array,
    min: u.uMin!.value as THREE.Vector3,
    dims: u.uDims!.value as THREE.Vector3,
    vox: u.uVox!.value as number,
  }
}

/** each vertex's colour (linear): its vertex colour, its tile paper's, or the material's */
function vertexColours(mesh: LevelMesh): Float32Array {
  const g = mesh.geometry
  const n = g.attributes.position!.count
  const out = new Float32Array(n * 3)
  const col = g.attributes.color
  if (col) {
    out.set((col.array as Float32Array).subarray(0, n * 3))
    // A's crinkle ridges and C's crinkles darken the crepe a little on average
    for (let i = 0; i < out.length; i++) out[i]! *= 0.95
    return out
  }
  const paper = tilePaper(mesh.material)
  const pos = g.attributes.position!.array as Float32Array
  if (paper) {
    const { pal, data, min, dims, vox } = paper
    for (let v = 0; v < n; v++) {
      const i = Math.min(dims.x - 1, Math.max(0, Math.floor((pos[v * 3]! - min.x) / vox)))
      const j = Math.min(dims.y - 1, Math.max(0, Math.floor((pos[v * 3 + 1]! - min.y) / vox)))
      const k = Math.min(dims.z - 1, Math.max(0, Math.floor((pos[v * 3 + 2]! - min.z) / vox)))
      const c = pal[data[i + dims.x * (j + dims.y * k)]!] ?? pal[0]!
      out.set([c.r, c.g, c.b], v * 3)
    }
    return out
  }
  const c = (mesh.material as THREE.MeshStandardMaterial).color ?? new THREE.Color('#888888')
  for (let v = 0; v < n; v++) out.set([c.r, c.g, c.b], v * 3)
  return out
}

// ── far and haze ───────────────────────────────────────────────────────────────────────────────────────────────────

interface Clump {
  c: THREE.Vector3
  r: THREE.Vector3
  top: THREE.Color
  bottom: THREE.Color
  /** how much of the blob's surface its paper would cover (the cards' area over half the ellipsoid's): < 1 for a sparse
   * canopy (palo verde) */
  fill: number
}

/** k-means (k-means++ seeded, deterministic) over up to 4000 of the points */
function kmeans(pts: Float32Array, k: number, seed: number) {
  const rand = rng(seed)
  const n0 = pts.length / 3
  const step = Math.max(1, Math.floor(n0 / 4000))
  const P: number[] = []
  for (let i = 0; i < n0; i += step) P.push(pts[i * 3]!, pts[i * 3 + 1]!, pts[i * 3 + 2]!)
  const n = P.length / 3
  const C: number[] = [P[0]!, P[1]!, P[2]!]
  const d2 = new Float64Array(n).fill(Infinity)
  while (C.length / 3 < k) {
    const c = C.length - 3
    let sum = 0
    for (let i = 0; i < n; i++) {
      d2[i] = Math.min(d2[i]!, (P[i * 3]! - C[c]!) ** 2 + (P[i * 3 + 1]! - C[c + 1]!) ** 2 + (P[i * 3 + 2]! - C[c + 2]!) ** 2)
      sum += d2[i]!
    }
    let r = rand() * sum
    let pick = 0
    for (let i = 0; i < n; i++) if ((r -= d2[i]!) <= 0) {
      pick = i
      break
    }
    C.push(P[pick * 3]!, P[pick * 3 + 1]!, P[pick * 3 + 2]!)
  }
  const of = new Int32Array(n)
  for (let it = 0; it < 16; it++) {
    for (let i = 0; i < n; i++) of[i] = nearest(C, P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!)
    const S = new Float64Array(k * 4)
    for (let i = 0; i < n; i++) {
      const c = of[i]!
      S[c * 4]! += P[i * 3]!
      S[c * 4 + 1]! += P[i * 3 + 1]!
      S[c * 4 + 2]! += P[i * 3 + 2]!
      S[c * 4 + 3]! += 1
    }
    for (let c = 0; c < k; c++) if (S[c * 4 + 3]! > 0) for (let d = 0; d < 3; d++) C[c * 3 + d] = S[c * 4 + d]! / S[c * 4 + 3]!
  }
  return { C, P, of }
}

function nearest(C: number[], x: number, y: number, z: number) {
  let best = 0
  let bd = Infinity
  for (let c = 0; c < C.length / 3; c++) {
    const d = (x - C[c * 3]!) ** 2 + (y - C[c * 3 + 1]!) ** 2 + (z - C[c * 3 + 2]!) ** 2
    if (d < bd) {
      bd = d
      best = c
    }
  }
  return best
}

/** the canopy's clumps: k-means over its vertices, an ellipsoid fitted to each, coloured by its triangles (flowers
 * mixed in), area-weighted, the upper half and the lower half apart */
function clumps(canopy: LevelMesh[], flowers: LevelMesh[], k: number): Clump[] {
  const all = canopy.map((m) => m.geometry.attributes.position!.array as Float32Array)
  const pts = new Float32Array(all.reduce((n, a) => n + a.length, 0))
  let o = 0
  for (const a of all) {
    pts.set(a, o)
    o += a.length
  }
  const { C, P, of } = kmeans(pts, k, 7)
  const out: Clump[] = []
  for (let c = 0; c < k; c++) {
    const m = new THREE.Vector3(C[c * 3], C[c * 3 + 1], C[c * 3 + 2])
    const v = new THREE.Vector3()
    let n = 0
    for (let i = 0; i < of.length; i++) {
      if (of[i] !== c) continue
      v.x += (P[i * 3]! - m.x) ** 2
      v.y += (P[i * 3 + 1]! - m.y) ** 2
      v.z += (P[i * 3 + 2]! - m.z) ** 2
      n++
    }
    if (!n) continue
    // points on a ball's surface have a spread of r/√3 along each axis
    const r = new THREE.Vector3(Math.sqrt(v.x / n), Math.sqrt(v.y / n), Math.sqrt(v.z / n)).multiplyScalar(1.75)
    const most = Math.max(r.x, r.y, r.z)
    r.set(Math.max(r.x, most * 0.45), Math.max(r.y, most * 0.45), Math.max(r.z, most * 0.45))
    out.push({ c: m, r, top: new THREE.Color(0, 0, 0), bottom: new THREE.Color(0, 0, 0), fill: 1 })
  }
  // colours, from the triangles nearest each clump
  const acc = out.map(() => ({ top: [0, 0, 0, 0], bottom: [0, 0, 0, 0] }))
  const Cs = out.flatMap((cl) => [cl.c.x, cl.c.y, cl.c.z])
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const e = new THREE.Vector3()
  for (const mesh of [...canopy, ...flowers]) {
    const g = mesh.geometry
    const pos = g.attributes.position!.array as Float32Array
    const col = vertexColours(mesh)
    const idx = g.index!.array
    // the canopy's colour is its cards' (fringe, petals): A's dark cores only show through the gaps
    const { of, comps } = components(g)
    const cardsOnly = canopy.includes(mesh) && comps.some((c) => c.length <= 8)
    for (let t = 0; t < idx.length; t += 3) {
      const [i, j, l] = [idx[t]!, idx[t + 1]!, idx[t + 2]!]
      if (cardsOnly && comps[of[i]!]!.length > 8) continue
      a.fromArray(pos, i * 3)
      b.fromArray(pos, j * 3).sub(a)
      e.fromArray(pos, l * 3).sub(a)
      const area = b.cross(e).length() / 2
      const x = (pos[i * 3]! + pos[j * 3]! + pos[l * 3]!) / 3
      const y = (pos[i * 3 + 1]! + pos[j * 3 + 1]! + pos[l * 3 + 1]!) / 3
      const z = (pos[i * 3 + 2]! + pos[j * 3 + 2]! + pos[l * 3 + 2]!) / 3
      const c = nearest(Cs, x, y, z)
      const bin = y >= out[c]!.c.y ? acc[c]!.top : acc[c]!.bottom
      for (let d = 0; d < 3; d++) bin[d]! += ((col[i * 3 + d]! + col[j * 3 + d]! + col[l * 3 + d]!) / 3) * area
      bin[3]! += area
    }
  }
  out.forEach((cl, c) => {
    const { top, bottom } = acc[c]!
    const both = [0, 1, 2].map((d) => (top[d]! + bottom[d]!) / Math.max(1e-6, top[3]! + bottom[3]!))
    cl.top.setRGB(...((top[3]! > 0 ? top.slice(0, 3).map((x) => x / top[3]!) : both) as [number, number, number]))
    cl.bottom.setRGB(...((bottom[3]! > 0 ? bottom.slice(0, 3).map((x) => x / bottom[3]!) : both) as [number, number, number]))
    const { x, y, z } = cl.r
    cl.fill = (top[3]! + bottom[3]!) / ((0.5 * 4 * Math.PI * (x * y + y * z + x * z)) / 3)
  })
  return out
}

/** the wood's foot radius, fork (where it first spreads out), top and colour */
function trunkOf(wood: LevelMesh[], height: number) {
  const foot: number[] = []
  const bins: number[][] = []
  let top = 0
  const sum = [0, 0, 0, 0]
  for (const mesh of wood) {
    const g = mesh.geometry
    const pos = g.attributes.position!.array as Float32Array
    const col = vertexColours(mesh)
    for (let v = 0; v < pos.length / 3; v++) {
      const y = pos[v * 3 + 1]!
      top = Math.max(top, y)
      const h = Math.hypot(pos[v * 3]!, pos[v * 3 + 2]!)
      if (y > height * 0.06 && y < height * 0.14) foot.push(h)
      if (y > 0) (bins[Math.floor(y / 0.25)] ??= []).push(h)
      sum[0]! += col[v * 3]!
      sum[1]! += col[v * 3 + 1]!
      sum[2]! += col[v * 3 + 2]!
      sum[3]! += 1
    }
  }
  foot.sort((x, y) => x - y)
  const r = foot.length ? foot[Math.floor(foot.length * 0.7)]! : height * 0.03
  let fork = top * 0.85
  for (let b = Math.ceil((height * 0.12) / 0.25); b < bins.length; b++) {
    const l = (bins[b] ?? []).sort((x, y) => x - y)
    if (l.length && l[Math.floor(l.length * 0.8)]! > r * 2.5) {
      fork = b * 0.25
      break
    }
  }
  return { r, fork, top: top * 0.85, color: new THREE.Color(sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!) }
}

/**
 * A clump as a paper skirt: a low dome (an apex and a ring of `ring` at the shoulder) and the fringe hanging from it to
 * a hem that zig-zags (every other point lower, like strand tips), open underneath — the material is two-sided, so
 * from below its inside shows, dark, as a clump's core does. Smooth-shaded as the ellipsoid it stands for, light on top.
 * 3·ring triangles.
 */
function blob(P: number[], N: number[], Cl: number[], I: number[], cl: Clump, ring: number, spin: number, wood: THREE.Color) {
  const v0 = P.length / 3
  // a sparse canopy (palo verde's garlands) is a smaller blob, with the wood showing through it
  const cover = Math.min(1, cl.fill / 2.2)
  const size = Math.max(0.55, Math.sqrt(cover))
  const r = cl.r.clone().multiplyScalar(size)
  const top = cl.top.clone().lerp(wood, 0.5 * (1 - cover))
  const bottom = cl.bottom.clone().lerp(wood, 0.5 * (1 - cover))
  const put = (ux: number, uy: number, uz: number, ny: number, col: THREE.Color, k: number) => {
    P.push(cl.c.x + ux * r.x, cl.c.y + uy * r.y, cl.c.z + uz * r.z)
    const n = new THREE.Vector3(ux / r.x, ny / r.y, uz / r.z).normalize()
    N.push(n.x, n.y, n.z)
    Cl.push(col.r * k, col.g * k, col.b * k)
  }
  put(0, 0.95, 0, 1, top, 1.04)
  for (let i = 0; i < ring; i++) {
    const a = spin + (i / ring) * Math.PI * 2
    put(Math.cos(a) * 0.85, 0.5, Math.sin(a) * 0.85, 0.6, top, 1)
  }
  // the hem: strand tips, every other one longer
  for (let i = 0; i < ring; i++) {
    const a = spin + ((i + 0.5) / ring) * Math.PI * 2
    const low = i % 2 ? 1 : 0.62
    put(Math.cos(a), -low, Math.sin(a), -0.25, bottom, 1)
  }
  for (let i = 0; i < ring; i++) {
    const s0 = v0 + 1 + i
    const s1 = v0 + 1 + ((i + 1) % ring)
    const h0 = v0 + 1 + ring + i
    const hPrev = v0 + 1 + ring + ((i + ring - 1) % ring)
    I.push(v0, s1, s0, s0, s1, h0, s0, h0, hPrev)
  }
}

/** an open prism, `sides` round, from `a` to `b`, tapering from r0 to r1; `sides` 1 is a single flat quad (the
 * material is two-sided), for the haze, where a trunk is a pixel or two wide */
function prism(P: number[], N: number[], Cl: number[], I: number[], a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, col: THREE.Color) {
  const v0 = P.length / 3
  if (sides === 1) {
    P.push(a.x - r0, a.y, a.z, a.x + r0, a.y, a.z, b.x - r1, b.y, b.z, b.x + r1, b.y, b.z)
    N.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1)
    Cl.push(col.r * 0.85, col.g * 0.85, col.b * 0.85, col.r * 0.85, col.g * 0.85, col.b * 0.85, col.r, col.g, col.b, col.r, col.g, col.b)
    I.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2)
    return
  }
  const axis = b.clone().sub(a).normalize()
  const u = new THREE.Vector3(1, 0, 0).cross(axis)
  if (u.lengthSq() < 1e-4) u.set(0, 0, 1).cross(axis)
  u.normalize()
  const w = axis.clone().cross(u)
  const n = new THREE.Vector3()
  for (let i = 0; i < sides; i++) {
    const t = (i / sides) * Math.PI * 2 + 0.4
    n.copy(u).multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t))
    P.push(a.x + n.x * r0, a.y + n.y * r0, a.z + n.z * r0, b.x + n.x * r1, b.y + n.y * r1, b.z + n.z * r1)
    N.push(n.x, n.y, n.z, n.x, n.y, n.z)
    Cl.push(col.r * 0.85, col.g * 0.85, col.b * 0.85, col.r, col.g, col.b)
  }
  for (let i = 0; i < sides; i++) {
    const p = v0 + i * 2
    const q = v0 + ((i + 1) % sides) * 2
    I.push(p, q, p + 1, q, q + 1, p + 1)
  }
}

/** the trunk and the clumps; where a canopy is sparse (the wood shows through it), the trunk stops at its fork and a
 * limb goes out to each clump */
function lowPoly(cls: Clump[], trunk: ReturnType<typeof trunkOf>, ring: number, sides: number) {
  const P: number[] = []
  const N: number[] = []
  const C: number[] = []
  const I: number[] = []
  const sparse = cls.filter((cl) => cl.fill / 2.2 < 0.7)
  const foot = new THREE.Vector3(0, -0.3, 0)
  const fork = new THREE.Vector3(0, sparse.length ? trunk.fork : trunk.top, 0)
  prism(P, N, C, I, foot, fork, trunk.r, trunk.r * (sparse.length ? 0.6 : 0.35), sides, trunk.color)
  for (const cl of sparse) prism(P, N, C, I, fork, cl.c, trunk.r * 0.45, trunk.r * 0.25, Math.min(3, sides), trunk.color)
  cls.forEach((cl, i) => blob(P, N, C, I, cl, ring, i * 1.3, trunk.color))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
  g.setIndex(I)
  g.computeBoundingSphere()
  return g
}

// ── the whole ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** crepe, matte, the vertex colours: the far and haze levels' paper (one each, shared by the kinds) */
export const lowPolyMaterial = () => withFade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }))

function levelsOf(kind: TreeKind, built: TreeBuilt, height: number, far: THREE.Material, haze: THREE.Material, o: BuildOptions): KindLevels {
  const wrap = o.wrap ?? withFade
  const near: (LevelMesh & { part: TreePart })[] = built.meshes.map((m) => ({ geometry: m.geometry, material: wrap(forInstancing(m.material)), part: m.part ?? 'canopy' }))
  const box = new THREE.Box3()
  for (const m of near) {
    m.geometry.computeBoundingBox()
    box.union(m.geometry.boundingBox!)
  }
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  const sum = (ms: LevelMesh[]) => ms.reduce((n, m) => n + tris(m.geometry), 0)
  const full = near.map(({ geometry, material }) => ({ geometry, material }))
  if (o.levels === false)
    return { kind, levels: [full, [], [], []], triangles: [sum(full), 0, 0, 0], centre: sphere.center, radius: sphere.radius }
  const mid = near.map((m) => ({ geometry: midMesh(m.geometry, m.part), material: m.material }))
  mid.forEach((m) => m.geometry.computeBoundingSphere())
  const canopy = near.filter((m) => m.part === 'canopy')
  const flowers = near.filter((m) => m.part === 'flowers')
  const wood = near.filter((m) => m.part === 'trunk')
  const trunk = trunkOf(wood, height)
  const farG = lowPoly(clumps(canopy, flowers, 6), trunk, 4, 3)
  const hazeG = lowPoly(clumps(canopy, flowers, 3), trunk, 3, 1)
  const levels: KindLevels['levels'] = [full, mid, [{ geometry: farG, material: far }], [{ geometry: hazeG, material: haze }]]
  return {
    kind,
    levels,
    triangles: [sum(levels[0]), sum(levels[1]), sum(levels[2]), sum(levels[3])],
    centre: sphere.center,
    radius: sphere.radius,
  }
}

export interface BuildOptions {
  /** false: the full level only (the impostors stand for the rest); default true */
  levels?: boolean
  /** how the full (and mid) level's materials are patched for swapping; default withFade */
  wrap?: (m: THREE.Material) => THREE.Material
}

export interface TreeSet<B = unknown> {
  style: TreeStyle
  kinds: KindLevels[]
  far: THREE.Material
  haze: THREE.Material
  /** ms building each kind (the garden tree and its levels), and baking (if asked) */
  ms: number[]
  /** what `bake` made */
  baked: B | null
  dispose: () => void
}

/**
 * The chosen style's four kinds and their levels, built one kind per task (a yield between each, so frames keep
 * coming); the variant module is imported only now. `alive()` false stops it (and what's been built is dropped).
 */
export async function buildTreeSet<B extends { dispose: () => void }>(
  style: TreeStyle,
  heights: Record<TreeKind, number>,
  alive: () => boolean,
  /** `bake`: run on the four garden trees as built, before any of their materials is patched (null: stop) */
  o: BuildOptions & { bake?: (built: { kind: TreeKind; built: TreeBuilt }[]) => Promise<B | null> } = {},
): Promise<TreeSet<B> | null> {
  const variant = (style === 'C' ? await import('../arboles/variants/c') : await import('../arboles/variants/a')).default
  await MeshoptSimplifier.ready
  const far = lowPolyMaterial()
  const haze = lowPolyMaterial()
  const kinds: KindLevels[] = []
  const ms: number[] = []
  const raw: { kind: TreeKind; built: TreeBuilt }[] = []
  let baked: B | null = null
  const dispose = () => {
    const seen = new Set<THREE.Material>()
    const drop = (m: { geometry: THREE.BufferGeometry; material: THREE.Material }) => {
      m.geometry.dispose()
      if (!seen.has(m.material)) {
        seen.add(m.material)
        m.material.dispose()
      }
    }
    for (const k of kinds) for (const l of k.levels) l.forEach(drop)
    // built but not yet levelled (stopped mid-way)
    for (const r of raw.slice(kinds.length)) r.built.meshes.forEach(drop)
    far.dispose()
    haze.dispose()
    baked?.dispose()
  }
  const yieldTask = async () => {
    await new Promise((r) => setTimeout(r, 0))
    if (alive()) return true
    dispose()
    return false
  }
  for (const kind of KINDS) {
    if (!(await yieldTask())) return null
    const t0 = performance.now()
    raw.push({ kind, built: variant.build(kind) })
    ms.push(performance.now() - t0)
  }
  if (o.bake) {
    const t0 = performance.now()
    baked = await o.bake(raw)
    if (!baked || !alive()) {
      dispose()
      return null
    }
    ms.push(performance.now() - t0)
  }
  for (const [i, { kind, built }] of raw.entries()) {
    if (!(await yieldTask())) return null
    const t0 = performance.now()
    kinds.push(levelsOf(kind, built, heights[kind], far, haze, o))
    ms[i]! += performance.now() - t0
  }
  return { style, kinds, far, haze, ms: ms.map(Math.round), baked, dispose }
}
