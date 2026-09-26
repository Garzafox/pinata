// PROTOTYPE — baked models. Building a piñata (sampling its distance field, meshing, painting the tile grid,
// placing flaps) takes seconds of CPU, and the result never changes between page loads. So the dev server builds
// it once in Node (see the `pinataBake` plugin in vite.config.ts), caches it keyed by the builder source, and the
// browser just downloads the finished geometry. A production build has no endpoint: there the models are baked ahead of
// time into static files (scripts/pinata/bake-static.mjs, named by ./bakeKey.ts). Either way, if the model isn't
// there, the page falls back to building it locally.
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { bakedFile } from './bakeKey'

// ── encoding: plain JSON, with typed arrays as base64 and geometries as their attributes ──────────────────────
type TypedArray = Float32Array | Uint32Array | Uint16Array | Uint8Array | Int32Array | Int16Array | Int8Array
const TYPED = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int16Array, Int8Array } as const
type TypedName = keyof typeof TYPED

function toB64(a: TypedArray) {
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64')
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromB64(b64: string, type: TypedName): TypedArray {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TYPED[type](bytes.buffer)
}

const encAttr = (a: THREE.BufferAttribute) => ({ $ta: a.array.constructor.name, b64: toB64(a.array as TypedArray), itemSize: a.itemSize, normalized: a.normalized })

export function encode(v: unknown): unknown {
  if (v instanceof THREE.BufferGeometry) {
    const attributes: Record<string, unknown> = {}
    for (const [k, a] of Object.entries(v.attributes)) attributes[k] = encAttr(a as THREE.BufferAttribute)
    return { $geo: { attributes, index: v.index ? encAttr(v.index) : null, groups: v.groups } }
  }
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return { $ta: v.constructor.name, b64: toB64(v as TypedArray) }
  if (Array.isArray(v)) return v.map(encode)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]))
  return v
}

type EncAttr = { $ta: TypedName; b64: string; itemSize: number; normalized: boolean }
const decAttr = (a: EncAttr) => new THREE.BufferAttribute(fromB64(a.b64, a.$ta), a.itemSize, a.normalized)

export function decode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(decode)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if ('$geo' in o) {
      const g = o.$geo as { attributes: Record<string, EncAttr>; index: EncAttr | null; groups: THREE.BufferGeometry['groups'] }
      const geo = new THREE.BufferGeometry()
      for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, decAttr(a))
      if (g.index) geo.setIndex(decAttr(g.index))
      for (const grp of g.groups) geo.addGroup(grp.start, grp.count, grp.materialIndex)
      geo.computeBoundingSphere()
      return geo
    }
    if ('$ta' in o && 'b64' in o) return fromB64(o.b64 as string, o.$ta as TypedName)
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, decode(x)]))
  }
  return v
}

// ── the hook ────────────────────────────────────────────────────────────────
export type Baker<A extends unknown[], T> = {
  /** runs the (slow) build — in Node on the dev server, or in the browser as a fallback */
  build: (...args: A) => T
  /** turn the result into encodable data (default: as is) */
  pack?: (t: T) => unknown
  /** turn decoded data back into the result (default: as is) */
  unpack?: (data: unknown) => T
}

const memo = new Map<string, Promise<unknown>>()

// The memo outlives hot updates, so on the dev server a page kept showing the model it first fetched after an edit to
// the model's builder (the server bakes the new code, the page never asked again: a figure lost its new guitar bone
// and got its old inside-out sombrero back). So after each hot update the dev page asks again for every model it has
// fetched, and swaps in the ones whose baked JSON changed (unrelated edits leave the text the same: nothing redraws).
interface Fetched {
  url: string
  unpack: (data: unknown) => unknown
  /** the baked JSON as fetched, to compare with */
  text: string
}
const fetched = new Map<string, Fetched>()
const swapped = new Set<(key: string) => void>()

async function recheck() {
  for (const [key, f] of fetched) {
    const text = await fetch(f.url).then((r) => (r.ok ? r.text() : null)).catch(() => null)
    if (text === null || text === f.text) continue
    f.text = text
    memo.set(key, Promise.resolve(f.unpack(decode(JSON.parse(text)))))
    for (const fn of swapped) fn(key)
  }
}

if (import.meta.hot) {
  let timer: ReturnType<typeof setTimeout> | undefined
  // several files often land together: wait for them to settle
  import.meta.hot.on('vite:afterUpdate', () => {
    clearTimeout(timer)
    timer = setTimeout(recheck, 800)
  })
}

/**
 * The model for `name(args)`: fetched pre-built (from the dev server, or a build's static file) when possible, else
 * built here. Returns null until it's ready. Results are memoized per page, so switching views back and forth is
 * instant; on the dev server a rebuilt model replaces the memoized one after a hot update (see recheck).
 */
export function useBaked<A extends unknown[], T>(name: string, baker: Baker<A, T>, ...args: A): T | null {
  const argsJson = JSON.stringify(args)
  const key = `${name}:${argsJson}`
  const [state, setState] = useState<{ key: string; value: T } | null>(null)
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
    let p = memo.get(key) as Promise<T> | undefined
    if (!p) {
      const url = import.meta.env.DEV
        ? `/__pinata/bake?name=${encodeURIComponent(name)}&args=${encodeURIComponent(argsJson)}`
        : `${import.meta.env.BASE_URL}${bakedFile(name, argsJson)}`
      const unpack = (data: unknown) => (baker.unpack ? baker.unpack(data) : (data as T))
      p = fetch(url)
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`bake ${r.status}`))))
        .then((text) => {
          if (import.meta.hot) fetched.set(key, { url, unpack, text })
          return unpack(decode(JSON.parse(text)))
        })
        .catch((err) => {
          console.warn(`[pinata] no baked ${name}, building in the browser`, err)
          return baker.build(...args)
        })
      memo.set(key, p)
    }
    p.then((value) => live && setState({ key, value }))
    return () => {
      live = false
    }
    // args are captured by `key`; `generation` re-reads the memo after a swap
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, generation])
  return state?.key === key ? state.value : null
}
