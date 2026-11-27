// PROTOTYPE — a landmark spread over sites (the chimneys, the park's gates) in one mesh: every vertex says which site it
// belongs to (`aSite`, read by the per-site dither, ./fade.ts addSiteFade), and the near version's triangles are laid
// out site by site, so a site is one run of the mesh and the geometry's groups draw only the runs of the sites that are
// near. Imports only `three`, so the Node gates that bundle ./edificios code can take it too.
import * as THREE from 'three'
import type { Group, Part } from './kit/parts'

export const FX_SITE = 'aSite'

/** the length of every site-fade uniform array (the sites, then slots that stay 1: the first of them is for what belongs
 *  to no site), the same for every landmark so that they share their programs (a program is made for the array's size) */
export const SITE_SLOTS = 16

/** each part's site, by part index: the index of the site that lists its group, or `sites.length` (the slot after the
 *  sites, which stays near: a part in none of them is drawn whatever the distance) */
export function siteOfParts(parts: readonly Part[], sites: readonly (readonly Group[])[]) {
  if (sites.length >= SITE_SLOTS) throw new Error(`a landmark spread over ${sites.length} sites: the site fade has room for ${SITE_SLOTS - 1} (sites.ts SITE_SLOTS)`)
  const at = new Map<Group, number>()
  sites.forEach((groups, k) => groups.forEach((g) => at.set(g, k)))
  return Uint8Array.from(parts, (p) => at.get(p.group) ?? sites.length)
}

/** tags every vertex of `geometry` with a site index; returns the geometry */
export function tagSite(geometry: THREE.BufferGeometry, site: number) {
  const n = geometry.attributes.position!.count
  geometry.setAttribute(FX_SITE, new THREE.Float32BufferAttribute(new Float32Array(n).fill(site), 1))
  return geometry
}

/** a site's run in a mesh: where its triangles start and how many draw units (vertices; indices if indexed) they take */
interface Run {
  start: number
  count: number
}

/**
 * The near mesh laid out by site, once per geometry (kept in its userData: a version from the cache was sorted already,
 * and its CPU arrays stay): each vertex gets its `aSite` from its `aPart`, and the triangles are moved into site order
 * (a stable counting sort; a mesh built part by part is in it already, and nothing moves). Returns each site's run, null
 * where the mesh has none of it. The sheets are not indexed, so a triangle's three vertices go together; an indexed mesh
 * (the gates' small cards) moves its indices only.
 */
export function layOutBySite(geometry: THREE.BufferGeometry, siteOf: Uint8Array, sites: number): (Run | null)[] {
  const done = geometry.userData.siteRuns as (Run | null)[] | undefined
  if (done) return done
  const part = geometry.attributes.aPart
  const index = geometry.index
  const verts = geometry.attributes.position!.count
  const siteAt = (v: number) => (part ? (siteOf[Math.round(part.getX(v))] ?? sites) : sites)
  // (a triangle belongs to its first vertex's part: a piece is one part's)
  const tris = (index ? index.count : verts) / 3
  const of = new Uint8Array(tris)
  const count = new Uint32Array(sites + 1)
  for (let t = 0; t < tris; t++) {
    of[t] = siteAt(index ? index.getX(t * 3) : t * 3)
    count[of[t]!]!++
  }
  const next = new Uint32Array(sites + 1)
  for (let k = 1; k <= sites; k++) next[k] = next[k - 1]! + count[k - 1]!
  const first = next.slice()
  // (triangle t goes to slot to[t]; they stay put when the mesh is in order already)
  const to = new Uint32Array(tris)
  let moved = false
  for (let t = 0; t < tris; t++) {
    to[t] = next[of[t]!]!++
    if (to[t] !== t) moved = true
  }
  const site = new Float32Array(verts)
  for (let v = 0; v < verts; v++) site[v] = siteAt(v)
  geometry.setAttribute(FX_SITE, new THREE.Float32BufferAttribute(site, 1))
  if (moved) {
    const permute = (a: THREE.BufferAttribute) => {
      const w = a.itemSize * 3
      const was = a.array.slice()
      for (let t = 0; t < tris; t++) a.array.set(was.subarray(t * w, t * w + w), to[t]! * w)
      a.needsUpdate = true
    }
    if (index) permute(index)
    else for (const a of Object.values(geometry.attributes)) permute(a as THREE.BufferAttribute)
  }
  // (the vertices of an indexed mesh stay where they are: aSite was written per vertex above)
  const runs = Array.from({ length: sites + 1 }, (_, k): Run | null => (count[k] ? { start: first[k]! * 3, count: count[k]! * 3 } : null))
  geometry.userData.siteRuns = runs
  return runs
}

/** the geometry draws only the runs of the sites in `active` (bit k: site k; the slot after the sites always), one
 *  group, so one draw, for each stretch of neighbouring runs; for a mesh drawn with a material array of its one material */
export function drawSites(geometry: THREE.BufferGeometry, active: number) {
  const runs = geometry.userData.siteRuns as (Run | null)[] | undefined
  if (!runs) return
  geometry.clearGroups()
  for (let k = 0; k < runs.length; k++) {
    const r = runs[k]
    if (!r || (k < runs.length - 1 && !(active & (1 << k)))) continue
    const g = geometry.groups.at(-1)
    if (g && g.start + g.count === r.start) g.count += r.count
    else geometry.addGroup(r.start, r.count, 0)
  }
}
