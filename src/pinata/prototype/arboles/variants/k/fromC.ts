// PROTOTYPE — variant K's pieces: a C tree read back, and A's fringe put on it. C builds the tree as it always does (its
// limbs, forks and twigs meshed into one papered wood, its pompoms into one petal geometry), and this reads the pompoms
// back out of that geometry, so K dresses exactly C's clumps (same count, places and sizes) without a copy of C's layout.
//   Each of C's petals is a quad whose root edge is `rootW = 0.13 r` wide, centred on `c + out · r · core`, with `out`
//   (its `petalOut` attribute) the way out of its pompom's centre: so each petal gives back its pompom's centre and
//   radius, and a pompom's petals follow one another.
import * as THREE from 'three'
import { type Field, type V3, ellipsoid } from '../../../paper/sdf'
import type { TreeBuilt } from '../../types'
import { type Blob, FringeBuilder, type SkirtLook, cores, fastField, skirts } from '../a/kit'

export interface Pompom {
  c: V3
  r: number
}

/** the pompoms of one of C's petal geometries, in the order C placed them; `core` is the look's core fraction */
export function pompomsOf(g: THREE.BufferGeometry, core: number): Pompom[] {
  const pos = g.attributes.position!.array as ArrayLike<number>
  const out = g.attributes.petalOut!.array as ArrayLike<number>
  const found: Pompom[] = []
  for (let o = 0; o < pos.length; o += 12) {
    // corners 0 and 1: the root edge
    const w = Math.hypot(pos[o + 3]! - pos[o]!, pos[o + 4]! - pos[o + 1]!, pos[o + 5]! - pos[o + 2]!)
    const r = w / 0.13
    const d = r * core
    const c: V3 = [
      (pos[o]! + pos[o + 3]!) / 2 - out[o]! * d,
      (pos[o + 1]! + pos[o + 4]!) / 2 - out[o + 1]! * d,
      (pos[o + 2]! + pos[o + 5]!) / 2 - out[o + 2]! * d,
    ]
    const last = found[found.length - 1]
    if (last && Math.abs(last.r - r) < 1e-3 && Math.hypot(last.c[0] - c[0], last.c[1] - c[1], last.c[2] - c[2]) < 1e-3) continue
    found.push({ c, r })
  }
  return found
}

/** C's tree split: its wood (as C made it) and its pompoms read back; the petal geometries it won't draw are freed */
export function splitC(built: TreeBuilt, core: number) {
  const wood = built.meshes.find((m) => m.part === 'trunk')!
  const leaves = built.meshes.find((m) => m.part === 'canopy')!
  const pompoms = pompomsOf(leaves.geometry, core)
  for (const m of built.meshes)
    if (m !== wood) {
      m.geometry.dispose()
      m.material.dispose()
    }
  return { wood, pompoms }
}

/**
 * A's clump skin (its kit's cores and skirts, as A's canopy does it) over C's pompoms: each pompom a blob, a little
 * smaller than the pompom (the fringe stands off it and hangs below, where C's petals reached out all round), a little
 * squat and lifted, as A's clumps are. C's clumps are twice as many blobs as A's, so their dark cores are cut coarser
 * (they only show through the gaps). Strands on a clump's trunk side are thinned to `inner`.
 */
export function fringeOn(pompoms: Pompom[], fit: { shrink: number; squat: number; lift: number }, k: number, dark: string, look: SkirtLook, rand: () => number, inner: number, roots?: V3[]) {
  const blobs: Blob[] = pompoms.map(({ c, r }) => {
    const s = r * fit.shrink
    return { c: [c[0], c[1] + r * fit.lift, c[2]], r: [s, s * fit.squat, s] }
  })
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const b of blobs)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a]!, b.c[a]! - b.r[a]! - 0.5)
      max[a] = Math.max(max[a]!, b.c[a]! + b.r[a]! + 0.5)
    }
  const f: Field = fastField(blobs.map((b, i) => ellipsoid(`c${i}`, b.c, b.r, k)), min, max, 0.5, 0.5)
  const fb = new FringeBuilder()
  cores(fb, blobs, new THREE.Color(dark), 0.9, 6, 3)
  // n · (the way out from the trunk's axis): < 0 faces in
  const keep = (p: V3, n: V3) => (n[0] * p[0] + n[2] * p[2]) / (Math.hypot(p[0], p[2]) || 1) > -0.35 || rand() < inner
  skirts(fb, blobs, f, { ...look, keep }, rand, roots)
  return { mesh: fb.build(), f }
}
