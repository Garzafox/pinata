// PROTOTYPE — which canvases are alive, for the perf panel's canvas MB. A painted canvas (a sign, an interior print, a
// plan map) is a texture's source and then lives on in the JS heap as pixels three never reports, so each maker wraps
// its `createElement('canvas')` in `trackCanvas`. Weakly held: tracking never keeps a canvas from being collected.
// No imports, so the edificios kit can use it without pulling React or R3F into the Node gates.

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas

const live = new Set<{ ref: WeakRef<AnyCanvas>; tag: string }>()

/** notes a canvas for the panel's count (its tag groups it by who made it) and hands it back */
export function trackCanvas<T extends AnyCanvas>(c: T, tag = 'other'): T {
  if (typeof WeakRef !== 'undefined') live.add({ ref: new WeakRef(c), tag })
  return c
}

/**
 * Pixels held by the live tracked canvases, 4 bytes each. `also` are canvases the caller already found another way
 * (the ones the probe met as texture images): they count once, under their own tag if tracked, else 'texture images'.
 */
export function canvasBytes(also: Iterable<AnyCanvas> = []): { bytes: number; count: number; byTag: Map<string, number> } {
  const byTag = new Map<string, number>()
  let bytes = 0
  let count = 0
  const seen = new Set<AnyCanvas>()
  const add = (c: AnyCanvas, tag: string) => {
    if (seen.has(c)) return
    seen.add(c)
    const b = c.width * c.height * 4
    bytes += b
    count++
    byTag.set(tag, (byTag.get(tag) ?? 0) + b)
  }
  for (const rec of live) {
    const c = rec.ref.deref()
    if (c) add(c, rec.tag)
    else live.delete(rec)
  }
  for (const c of also) add(c, 'texture images')
  return { bytes, count, byTag }
}
