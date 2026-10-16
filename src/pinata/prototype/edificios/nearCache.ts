// PROTOTYPE — built versions that are not drawn, kept for the next visit. A tour of the park dropped and rebuilt a
// landmark's near version and interior hundreds of times an hour (a main-thread task each, and a fresh set of materials
// each, which three linked again although their sources were the same). A dropped version waits here instead, up to a
// byte budget, its geometries' GPU buffers freed (the CPU arrays stay for the re-upload) and its materials and maps kept,
// so their programs stay linked. Least recently kept goes first, through disposeMeshes. A version bigger than the whole
// budget (the Arena's print atlas, Nave Lewis's) is never kept: it's disposed at once, as before. Imports only `three`
// and ./dispose.ts, so the Node tests can run it.
import * as THREE from 'three'
import { disposeMeshes } from './dispose.ts'

type Built = { meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[]; triangles: number }
export type CacheKind = 'near' | 'interior'

/** whoever keeps a version (a Landmark instance's useRef'd token); `key` only names it in the log */
export interface CacheOwner {
  key: string
}

interface Entry {
  owner: CacheOwner
  kind: CacheKind
  /** the variant module (near) or the BuildingInterior it was built from: a hot-reloaded one is another object, so an
   *  edited building is never served stale */
  key: object
  built: Built
  bytes: number
}

export interface CacheStats {
  entries: number
  bytes: number
  budget: number
  hits: number
  misses: number
  evictions: number
  tooBig: number
}

const MIPPED = (t: THREE.Texture) => t.generateMipmaps && t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter

/** a texture on the GPU: its pixels (a DataTexture: its data), a third more with mipmaps */
function textureBytes(t: THREE.Texture) {
  const img = t.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number; data?: { byteLength: number } } | null
  if (!img) return 0
  const raw = img.data ? img.data.byteLength : (img.width ?? img.naturalWidth ?? 0) * (img.height ?? img.naturalHeight ?? 0) * 4
  return MIPPED(t) ? Math.round((raw * 4) / 3) : raw
}

/** what a built version holds: the distinct textures its materials keep on the GPU, and the distinct geometries' CPU
 *  arrays (kept for the re-upload) */
export function builtBytes(built: Built) {
  const textures = new Set<THREE.Texture>()
  const arrays = new Set<ArrayBufferView>()
  for (const m of built.meshes) {
    for (const mat of Array.isArray(m.material) ? m.material : [m.material])
      for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) textures.add(v as THREE.Texture)
    const g = m.geometry
    for (const a of Object.values(g.attributes)) arrays.add((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array)
    if (g.index) arrays.add(g.index.array)
  }
  let bytes = 0
  for (const t of textures) bytes += textureBytes(t)
  for (const a of arrays) bytes += a.byteLength
  return bytes
}

export class NearCache {
  // (insertion order is the order they were kept: the first is the next to go)
  private entries: Entry[] = []
  private used = 0
  private n = { hits: 0, misses: 0, evictions: 0, tooBig: 0 }

  readonly budget: number
  private log?: (msg: string) => void

  constructor(budget: number, log?: (msg: string) => void) {
    this.budget = budget
    this.log = log
  }

  /** a dropped version waits here (its geometries' GPU buffers already freed by the caller, its materials kept) */
  keep(owner: CacheOwner, kind: CacheKind, key: object, built: Built) {
    const old = this.entries.find((e) => e.owner === owner && e.kind === kind)
    if (old) this.evict(old)
    const bytes = builtBytes(built)
    if (bytes > this.budget) {
      this.n.tooBig++
      this.log?.(`[landmark ${owner.key}] ${kind}: ${(bytes / 2 ** 20).toFixed(1)} MB, over the cache's budget`)
      disposeMeshes(built.meshes)
      return
    }
    this.entries.push({ owner, kind, key, built, bytes })
    this.used += bytes
    for (let first = this.entries[0]; first && this.used > this.budget; first = this.entries[0]) this.evict(first)
  }

  /** the kept version for this owner, off the shelf; null if there is none, or it came from another variant (then that
   *  one is stale: gone) */
  take<B extends Built>(owner: CacheOwner, kind: CacheKind, key: object): B | null {
    const e = this.entries.find((x) => x.owner === owner && x.kind === kind)
    if (e && e.key === key) {
      this.remove(e)
      this.n.hits++
      return e.built as B
    }
    if (e) this.evict(e)
    this.n.misses++
    return null
  }

  /** the owner unmounted: everything it kept goes */
  forget(owner: CacheOwner) {
    for (const e of this.entries.filter((x) => x.owner === owner)) this.evict(e)
  }

  /** (hot reload of the module that holds the cache) everything goes */
  clear() {
    for (const e of [...this.entries]) this.evict(e)
  }

  stats(): CacheStats {
    return { entries: this.entries.length, bytes: this.used, budget: this.budget, ...this.n }
  }

  /** (dev) what's kept */
  list() {
    return this.entries.map((e) => ({ landmark: e.owner.key, kind: e.kind, mb: +(e.bytes / 2 ** 20).toFixed(2) }))
  }

  /** (dev) window.__nearCache */
  expose() {
    if (typeof window === 'undefined') return
    const read = <K extends keyof CacheStats>(k: K) => ({ get: () => this.stats()[k], enumerable: true })
    ;(window as unknown as { __nearCache?: object }).__nearCache = Object.defineProperties(
      { stats: () => this.stats(), list: () => this.list() },
      { entries: read('entries'), bytes: read('bytes'), budget: read('budget'), hits: read('hits'), misses: read('misses'), evictions: read('evictions'), tooBig: read('tooBig') },
    )
  }

  private remove(e: Entry) {
    this.entries.splice(this.entries.indexOf(e), 1)
    this.used -= e.bytes
  }

  private evict(e: Entry) {
    this.remove(e)
    this.n.evictions++
    disposeMeshes(e.built.meshes)
  }
}
