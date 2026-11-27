// PROTOTYPE — baked models. Building a piñata (sampling its distance field, meshing, painting the tile grid,
// placing flaps) takes seconds of CPU, and the result never changes between page loads. So the dev server builds
// it once in Node (see the `pinataBake` plugin in vite.config.ts), caches it keyed by the builder source, and the
// browser just downloads the finished geometry. A production build has no endpoint: there the models are baked ahead of
// time into static files (scripts/pinata/bake-static.mjs, named by ./bakeKey.ts). Either way, if the model isn't
// there, the page loads the builders (./bakers.ts, every animal's: only then) and builds it locally.
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import type { BakerName, bakers } from './bakers'
import { bakedFile } from './bakeKey.ts'
import type { Flap } from './flaps.ts'
import { refcount } from './share.ts'

// ── the format: a JSON skeleton with the typed arrays after it, raw ─────────────────────────────────────────────
// 'PNB4', the skeleton's byte length (u32), the skeleton (UTF-8), then every typed array, each at a multiple of 8
// bytes from the start of that section so the page reads them in place. It used to be JSON with base64 arrays: a third
// bigger, and the servers compressed it far worse (the tile grid alone, 1.6 MB of mostly zeros, is 21 KB gzipped
// as bytes). The dev server and the static files both send it gzipped; the browser inflates it natively.
// PNB3 adds to a geometry the lighter index levels it may carry (paper/lods.ts: userData.lods, lodErrors, lodGroups).
// PNB4 adds two things the skeleton carried as text: a geometry's own index whose values are all under 65,535 goes out as
// Uint16 (the builders make Uint32 by default, twice the bytes the GPU needs, and the lods already did this), and an
// array of paper/flaps.ts's `Flap`s as `{ $flaps }`, one Float64Array per field (JSON spent ~20 bytes a number on them,
// and Float64 round-trips every one exactly). The magic changed because a page still running the PNB3 reader (mid hot
// update, the old module in memory) would crash on `{ $flaps }`; on PNB4 bytes it throws 'not a baked piñata' instead
// and builds the model locally, as for any bake it can't read.
// PNB3 and PNB2 bytes (the models baked before, in caches and static files nobody has rebuilt) read the same.
type TypedArray = Float32Array | Float64Array | Uint32Array | Uint16Array | Uint8Array | Int32Array | Int16Array | Int8Array
const TYPED = { Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int16Array, Int8Array } as const
type TypedName = keyof typeof TYPED
/** a typed array in the skeleton: its type, where its bytes start (after the skeleton), its length */
type EncArray = { $ta: TypedName; at: number; n: number }
type EncAttr = EncArray & { itemSize: number; normalized: boolean }
/** a run of flaps, field by field; `p`, `nrm` (the flap's `n`), `dir` and `color` hold three numbers each, spin and tilt NaN where a flap has none */
type EncFlaps = { n: number; p: EncArray; nrm: EncArray; dir: EncArray; color: EncArray; lift: EncArray; scale: EncArray; spin?: EncArray; tilt?: EncArray }

const MAGIC = 0x34424e50 // 'PNB4', little-endian
const MAGIC_V3 = 0x33424e50 // 'PNB3'
const MAGIC_V2 = 0x32424e50 // 'PNB2'
const align8 = (n: number) => (n + 7) & ~7

/**
 * Skin data in 8 bits, as glTF ships it: bone indices fit a byte (the most bones any piñata has is ~40), and weights as
 * 0–255 of 255, rounded so each vertex's still add up to what they did (a vertex whose weights don't sum to 1 would
 * scale toward the origin). Half the size of the rest of the vertex data, and the GPU reads either the same.
 */
function compactSkin(name: string, a: THREE.BufferAttribute): THREE.BufferAttribute {
  if (name === 'skinIndex' && !(a.array instanceof Uint8Array)) {
    let max = 0
    for (const v of a.array) if (v > max) max = v
    return max < 256 ? new THREE.BufferAttribute(Uint8Array.from(a.array), a.itemSize) : a
  }
  if (name === 'skinWeight' && a.array instanceof Float32Array) {
    const w = a.array
    const q = new Uint8Array(w.length)
    const k = a.itemSize
    for (let i = 0; i < w.length; i += k) {
      let sum = 0
      let floor = 0
      for (let j = i; j < i + k; j++) {
        sum += w[j]!
        q[j] = Math.floor(w[j]! * 255)
        floor += q[j]!
      }
      // hand the bytes rounding down lost to the weights that lost the most
      for (let left = Math.round(sum * 255) - floor; left > 0; left--) {
        let best = -1
        let frac = -1
        for (let j = i; j < i + k; j++) {
          const f = w[j]! * 255 - q[j]!
          if (q[j]! < 255 && f > frac) (best = j), (frac = f)
        }
        if (best < 0) break
        q[best]!++
      }
    }
    return new THREE.BufferAttribute(q, k, true)
  }
  return a
}

/** a geometry's own index at the width its vertices need: Uint32 from the builders, Uint16 when every value is under 65,535 */
function compactIndex(a: THREE.BufferAttribute): THREE.BufferAttribute {
  if (!(a.array instanceof Uint32Array)) return a
  let max = 0
  for (const v of a.array) if (v > max) max = v
  // not 65536: 65535 is WebGL2's primitive-restart index for Uint16 (it drops every triangle on that vertex), the same
  // threshold as three's arrayNeedsUint32
  return max < 65535 ? new THREE.BufferAttribute(Uint16Array.from(a.array), 1) : a
}

const isV3 = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))
const FLAP_KEYS = new Set(['p', 'n', 'dir', 'color', 'lift', 'scale', 'spin', 'tilt'])

/** exactly paper/flaps.ts's `Flap` (and only that: anything else stays plain JSON) */
function isFlap(v: unknown): v is Flap {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.getPrototypeOf(v) !== Object.prototype) return false
  const f = v as Record<string, unknown>
  for (const k of Object.keys(f)) if (!FLAP_KEYS.has(k)) return false
  // every number must be finite: JSON turned NaN and ±Infinity into null, and a flap that JSON would have changed stays on that path
  // (spin and tilt may be missing; NaN stands for missing in the arrays, so a real NaN would come back as none)
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
  const opt = (x: unknown) => x === undefined || num(x)
  return isV3(f.p) && isV3(f.n) && isV3(f.dir) && isV3(f.color) && num(f.lift) && num(f.scale) && opt(f.spin) && opt(f.tilt)
}

/** `v` as bytes: plain data, with THREE.BufferGeometry kept as its attributes, index and groups. */
export function serialize(v: unknown): Uint8Array {
  const blobs: Uint8Array[] = []
  let size = 0
  const put = (a: TypedArray): EncArray => {
    const at = size
    blobs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    size = align8(size + a.byteLength)
    return { $ta: a.constructor.name as TypedName, at, n: a.length }
  }
  const attr = (a: THREE.BufferAttribute): EncAttr => ({ ...put(a.array as TypedArray), itemSize: a.itemSize, normalized: a.normalized })
  /** a run of flaps as one Float64Array a field (see the format above) */
  const flaps = (fs: Flap[]): { $flaps: EncFlaps } => {
    const triples = (k: 'p' | 'n' | 'dir' | 'color') => {
      const a = new Float64Array(fs.length * 3)
      fs.forEach((f, i) => a.set(f[k], i * 3))
      return put(a)
    }
    const numbers = (k: 'lift' | 'scale' | 'spin' | 'tilt') => put(Float64Array.from(fs, (f) => f[k] ?? NaN))
    const optional = (k: 'spin' | 'tilt') => (fs.some((f) => f[k] !== undefined) ? numbers(k) : undefined)
    return { $flaps: { n: fs.length, p: triples('p'), nrm: triples('n'), dir: triples('dir'), color: triples('color'), lift: numbers('lift'), scale: numbers('scale'), spin: optional('spin'), tilt: optional('tilt') } }
  }
  const walk = (v: unknown): unknown => {
    if (v instanceof THREE.BufferGeometry) {
      const attributes: Record<string, unknown> = {}
      for (const [k, a] of Object.entries(v.attributes)) attributes[k] = attr(compactSkin(k, a as THREE.BufferAttribute))
      const { lods, lodErrors, lodGroups } = v.userData
      return { $geo: { attributes, index: v.index ? attr(compactIndex(v.index)) : null, groups: v.groups, lods: (lods as TypedArray[] | undefined)?.map(put), lodErrors, lodGroups } }
    }
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return put(v as TypedArray)
    if (Array.isArray(v)) return v.length > 0 && v.every(isFlap) ? flaps(v) : v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  const skeleton = new TextEncoder().encode(JSON.stringify(walk(v)))
  const base = align8(8 + skeleton.length)
  const out = new Uint8Array(base + size)
  const head = new DataView(out.buffer)
  head.setUint32(0, MAGIC, true)
  head.setUint32(4, skeleton.length, true)
  out.set(skeleton, 8)
  let at = base
  for (const b of blobs) {
    out.set(b, at)
    at += align8(b.byteLength)
  }
  return out
}

/** What `serialize` was given, with its typed arrays reading `buf` in place. */
export function deserialize(buf: ArrayBuffer): unknown {
  const head = new DataView(buf)
  const magic = buf.byteLength < 8 ? 0 : head.getUint32(0, true)
  if (magic !== MAGIC && magic !== MAGIC_V3 && magic !== MAGIC_V2) throw new Error('not a baked piñata')
  const len = head.getUint32(4, true)
  const base = align8(8 + len)
  const arr = (a: EncArray) => new TYPED[a.$ta](buf, base + a.at, a.n)
  const attr = (a: EncAttr) => new THREE.BufferAttribute(arr(a), a.itemSize, a.normalized)
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      if ('$geo' in o) {
        const g = o.$geo as {
          attributes: Record<string, EncAttr>
          index: EncAttr | null
          groups: THREE.BufferGeometry['groups']
          lods?: EncArray[]
          lodErrors?: number[]
          lodGroups?: THREE.BufferGeometry['groups'][]
        }
        const geo = new THREE.BufferGeometry()
        for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, attr(a))
        if (g.index) geo.setIndex(attr(g.index))
        for (const grp of g.groups) geo.addGroup(grp.start, grp.count, grp.materialIndex)
        if (g.lods) geo.userData.lods = g.lods.map(arr)
        if (g.lodErrors) geo.userData.lodErrors = g.lodErrors
        if (g.lodGroups) geo.userData.lodGroups = g.lodGroups
        geo.computeBoundingSphere()
        return geo
      }
      if ('$flaps' in o) {
        const g = o.$flaps as EncFlaps
        const f64 = (a: EncArray) => arr(a) as Float64Array
        const [p, nrm, dir, color, lift, scale] = [g.p, g.nrm, g.dir, g.color, g.lift, g.scale].map(f64) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array]
        const spin = g.spin && f64(g.spin)
        const tilt = g.tilt && f64(g.tilt)
        const v3 = (a: Float64Array, i: number): [number, number, number] => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]
        return Array.from({ length: g.n }, (_, i) => {
          const f: Flap = { p: v3(p, i), n: v3(nrm, i), dir: v3(dir, i), lift: lift[i]!, color: v3(color, i), scale: scale[i]! }
          if (spin && !Number.isNaN(spin[i]!)) f.spin = spin[i]
          if (tilt && !Number.isNaN(tilt[i]!)) f.tilt = tilt[i]
          return f
        })
      }
      if ('$ta' in o && 'at' in o) return arr(o as EncArray)
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x)]))
    }
    return v
  }
  return walk(JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))))
}

// ── the hook ────────────────────────────────────────────────────────────────
export type Baker<A extends unknown[], T> = {
  /** runs the (slow) build — in Node on the dev server, or in the browser as a fallback */
  build: (...args: A) => T
  /** turn the result into serializable data (default: as is); the way back is in UNPACK below */
  pack?: (t: T) => unknown
}

type Build<K extends BakerName> = (typeof bakers)[K]['build']
type Built<K extends BakerName> = ReturnType<Build<K>>

/**
 * The page's way back from a baker's `pack`, loaded only with that model (./bakers.ts, where `pack` lives, brings every
 * builder with it).
 */
const UNPACK: { [K in BakerName]?: () => Promise<(data: unknown) => Built<K>> } = {
  fox: () => import('../pretztail/foxBake').then((m) => m.unpackFox),
}

async function build<K extends BakerName>(name: K, args: Parameters<Build<K>>): Promise<Built<K>> {
  const { bakers } = await import('./bakers')
  return (bakers[name].build as (...a: unknown[]) => Built<K>)(...args)
}

const memo = new Map<string, Promise<unknown>>()

// The memo outlives hot updates, so on the dev server a page kept showing the model it first fetched after an edit to
// the model's builder (the server bakes the new code, the page never asked again: a figure lost its new guitar bone
// and got its old inside-out sombrero back). So after each hot update the dev page asks again for every model it has
// fetched and shown, and swaps in the ones that changed. The ask carries the ETag it was given (the server's name for
// the cache entry, which includes a hash of the builder's sources): an unrelated edit, nearly every one, gets a 304
// with no body, so nothing is read, compared or redrawn and the server builds nothing; only a changed model comes back
// whole, and its bytes are still compared before the swap, since an answer without an ETag (a server that sends none)
// can't say "unchanged". Two at a time: a changed model may have to be built first (on the dev server a bake can take
// half a minute), and the rest needn't queue behind it. Only shown: a model fetched ahead (preloadBaked) that no
// useBaked has read is in `loaded`, not `fetched`, so a hot update doesn't rebake every outfit a page once fetched
// ahead; one read later (useBaked) moves it to `fetched`.
interface Fetched {
  /** the bake URL at page priority, without the `prio` a model fetched ahead was first asked with: a recheck is a real ask */
  url: string
  unpack: (data: unknown) => unknown
  /** the baked bytes as fetched, to compare with */
  bytes: Uint8Array
  /** the response's ETag, to ask `if-none-match` with (null when there was none) */
  etag: string | null
}
const loaded = new Map<string, Fetched>()
const fetched = new Map<string, Fetched>()
const swapped = new Set<(key: string) => void>()

const same = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

async function recheck() {
  const todo = fetched.entries()
  // two loops pulling from one iterator
  const next = async () => {
    for (const [key, f] of todo) {
      const res = await fetch(f.url, f.etag ? { headers: { 'if-none-match': f.etag } } : undefined).catch(() => null)
      if (!res?.ok) continue
      const buf = await res.arrayBuffer().catch(() => null)
      if (buf === null) continue
      f.etag = res.headers.get('etag')
      if (same(new Uint8Array(buf), f.bytes)) continue
      f.bytes = new Uint8Array(buf)
      memo.set(key, Promise.resolve(f.unpack(deserialize(buf))))
      for (const fn of swapped) fn(key)
    }
  }
  await Promise.all([next(), next()])
}

if (import.meta.hot) {
  let timer: ReturnType<typeof setTimeout> | undefined
  // one recheck at a time: an update that lands during one (a slow rebuild) runs it again once it ends
  let running: Promise<void> | null = null
  let again = false
  const schedule = () => {
    if (running) {
      again = true
      return
    }
    running = recheck().finally(() => {
      running = null
      if (again) {
        again = false
        schedule()
      }
    })
  }
  // several files often land together: wait for them to settle
  import.meta.hot.on('vite:afterUpdate', () => {
    clearTimeout(timer)
    timer = setTimeout(schedule, 800)
  })
}

// the keys whose memoized fetch was started by fetchBaked, still on its way: it doesn't build when it fails
const speculative = new Set<string>()

/**
 * the memoized fetch (or local build) of model `name` with `args`, started on the first ask and shared after.
 * `fallback` false (fetchBaked): if the fetch fails, nothing is built here — the promise rejects and the memo forgets
 * it, so the next ask fetches again.
 */
function load<K extends BakerName>(name: K, args: Parameters<Build<K>>, fallback = true): Promise<Built<K>> {
  const argsJson = JSON.stringify(args)
  const key = `${name}:${argsJson}`
  const url = import.meta.env.DEV
    ? `/__pinata/bake?name=${encodeURIComponent(name)}&args=${encodeURIComponent(argsJson)}`
    : `${import.meta.env.BASE_URL}${bakedFile(name, argsJson)}`
  let p = memo.get(key) as Promise<Built<K>> | undefined
  if (p && fallback && speculative.has(key)) {
    // a real ask for a model fetched ahead and still on its way: it builds here if that fetch fails, as any real ask
    speculative.delete(key)
    // ...and the dev server's build, queued behind the page's own bakes at prefetch priority, moves up to theirs
    if (import.meta.env.DEV) fetch(`${url}&bump=1`).catch(() => {})
    p = p.catch((err) => {
      console.warn(`[pinata] no baked ${name}, building in the browser`, err)
      return build(name, args)
    })
    memo.set(key, p)
  }
  if (!p) {
    const unpacker = (UNPACK[name] as (() => Promise<(data: unknown) => Built<K>>) | undefined)?.()
    // a model fetched ahead is built after the ones the page is waiting for (the dev server's queue, see its `prio`)
    const ask = !fallback && import.meta.env.DEV ? `${url}&prio=prefetch` : url
    const response = fetch(ask).then(async (r) => {
      if (!r.ok) throw new Error(`bake ${r.status}`)
      return { buf: await r.arrayBuffer(), etag: r.headers.get('etag') }
    })
    const fetched = Promise.all([response, unpacker]).then(([{ buf, etag }, unpack]) => {
      const up = unpack ?? ((data: unknown) => data as Built<K>)
      if (import.meta.hot) loaded.set(key, { url, unpack: up, bytes: new Uint8Array(buf), etag })
      return up(deserialize(buf))
    })
    if (fallback)
      p = fetched.catch((err) => {
        console.warn(`[pinata] no baked ${name}, building in the browser`, err)
        return build(name, args)
      })
    else {
      speculative.add(key)
      const own: Promise<Built<K>> = fetched.then(
        (v) => {
          speculative.delete(key)
          return v
        },
        (err) => {
          speculative.delete(key)
          // forgotten, unless a real ask has already taken it over (and builds)
          if (memo.get(key) === own) memo.delete(key)
          throw err
        },
      )
      p = own
    }
    memo.set(key, p)
  }
  return p
}

/**
 * Starts fetching model `name` with `args` (as useBaked would) without a component, so a later useBaked of the same
 * args finds it ready in the memo. For a page that knows what it's about to show; asking twice fetches once.
 */
export function preloadBaked<K extends BakerName>(name: K, ...args: Parameters<Build<K>>): Promise<Built<K>> {
  return load(name, args)
}

/**
 * preloadBaked for a model the page only might show (fetched ahead of a click): it's never built here. If the fetch
 * fails (a bake error, a restarting dev server) the promise rejects and nothing is kept, so a later real ask
 * (useBaked, preloadBaked) fetches again and, failing, builds as usual; a real ask while it's on its way takes it over
 * and builds if it fails. Building in the page runs on its main thread (every builder loaded, seconds to half a minute
 * a model): not for something nobody asked to see. On the dev server it's asked at prefetch priority, behind the page's
 * own bakes, and a real ask that takes it over raises it.
 */
export function fetchBaked<K extends BakerName>(name: K, ...args: Parameters<Build<K>>): Promise<Built<K>> {
  return load(name, args, false)
}

// ── the models' geometries are shared ───────────────────────────────────────────────────────────────────────────
// A model is built once per page and every instance of it draws the same geometries, but the stages dispose theirs when
// they unmount (`conejo.body.dispose()`): every despawn or portrait made the surviving instances upload the buffers
// again (the conejo's ~1.6 MB). So a model's geometries get a no-op `dispose` the first time a view holds the model, and
// are really freed once no view holds it (after a grace, see ./share.ts). The geometries stay the same objects.
// Like the shadow texture, this keeps each renderer that drew them reachable (three's 'dispose' listeners) until the
// model's last holder lets go: on a stage page that is one old renderer per view switch, until the page leaves the
// animal; the park and the garden have a single renderer.

/** the BufferGeometries a baked value holds: through arrays and plain objects, and an Object3D's meshes (not into a geometry) */
function geometriesOf(value: unknown, out = new Set<THREE.BufferGeometry>(), seen = new Set<unknown>()) {
  if (typeof value !== 'object' || value === null || seen.has(value)) return out
  seen.add(value)
  if (value instanceof THREE.BufferGeometry) out.add(value)
  else if (value instanceof THREE.Object3D) value.traverse((c) => (c as THREE.Mesh).geometry && out.add((c as THREE.Mesh).geometry))
  else if (Array.isArray(value)) for (const v of value) geometriesOf(v, out, seen)
  else if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
    for (const v of Object.values(value)) geometriesOf(v, out, seen)
  return out
}

const holding = new WeakMap<object, ReturnType<typeof refcount>>()

/** a view starts holding `value`'s geometries; the returned function lets go */
function hold(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  let holders = holding.get(value)
  if (!holders) {
    const geometries = [...geometriesOf(value)]
    for (const g of geometries) g.dispose = () => {}
    // (held again after this, three uploads them again from the arrays the geometries keep)
    holders = refcount(() => geometries.forEach((g) => THREE.BufferGeometry.prototype.dispose.call(g)))
    holding.set(value, holders)
  }
  holders.acquire()
  return holders.release
}

/**
 * Model `name` built with `args` (as its builder in ./bakers.ts takes them): fetched pre-built (from the dev server, or
 * a build's static file) when possible, else built here. Returns null until it's ready. Results are memoized per page,
 * so switching views back and forth is instant; on the dev server a rebuilt model replaces the memoized one after a
 * hot update (see recheck).
 */
export function useBaked<K extends BakerName>(name: K, ...args: Parameters<Build<K>>): Built<K> | null {
  const argsJson = JSON.stringify(args)
  const key = `${name}:${argsJson}`
  const [state, setState] = useState<{ key: string; value: Built<K> } | null>(null)
  // bumped when recheck swaps in a rebuilt model for this key
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const onSwap = (k: string) => k === key && setGeneration((g) => g + 1)
    swapped.add(onSwap)
    return () => {
      swapped.delete(onSwap)
    }
  }, [key])
  useEffect(() => {
    let live = true
    load(name, args)
      .then((value) => {
        if (!live) return
        // read by a page: rechecked after hot updates from now on (see recheck)
        const f = loaded.get(key)
        if (f) fetched.set(key, f)
        setState({ key, value })
      })
      // not even built here (see load): stays null, and says why once rather than as an unhandled rejection
      .catch((err) => console.warn(`[pinata] couldn't build ${name}`, err))
    return () => {
      live = false
    }
    // args are captured by `key`; `generation` re-reads the memo after a swap
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, generation])
  // held for as long as the view shows it, keyed by `state.value` rather than what's returned: for the render after the
  // key changes this returns null while the old model is still the one on screen
  const held = state?.value
  useEffect(() => (held === undefined ? undefined : hold(held)), [held])
  return state?.key === key ? state.value : null
}
