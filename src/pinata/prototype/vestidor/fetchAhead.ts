// PROTOTYPE — the gardener's parts loaded before they're drawn, into the page's memo (../paper/bake.ts): the outfit a
// page is about to draw (preloadOutfit, which Dressed waits on), and in the Vestidor, once the outfit asked for is drawn,
// every part and skin variant one click away (each row's ◀ and ▶), so the next click on any row swaps at once instead
// of waiting on the dev server (a bake the first time: 1–3 s a part, the mandil fitted over a skirt ~40 s).
import { useEffect } from 'react'
import { fetchBaked, preloadBaked } from '../paper/bake'
import type { Slot } from './contract'
import type { VestidorRequest } from './build'
import { type Outfit, loadOutfit, normalize, partRequest, partsIn, skinRequest, stepped, worn } from './outfit'

export type Row = { slot: Slot; optional: boolean }

/**
 * starts loading outfit `o` (by default the saved one, the gardener's) as Dressed asks for it (each part worn as
 * partRequest asks for it, the skin in Skin's key order), for the fragments Dressed waits for. A page that will draw the
 * gardener calls it as early as it can (its route loader), so the bakes overlap building the world rather than follow it. The normal path (preloadBaked, which
 * builds here if a fetch fails): the page is certain to ask for these a moment later, and would build them then anyway.
 */
export function preloadOutfit(o: Outfit = loadOutfit()) {
  const { sleeve, legsFrom, legsTo } = skinRequest(o)
  const keys = worn(o)
  const skin = preloadBaked('vestidor', { skin: { sleeve, legsFrom, legsTo } })
  const parts = keys.map((k) => preloadBaked('vestidor', partRequest(o, k)))
  // a failure (not even built here) is Dressed's to handle, when it waits on these: not an unhandled rejection before
  for (const p of [skin, ...parts]) p.catch(() => {})
  return { keys, skin, parts }
}

/**
 * requests at once: enough to keep the dev server's bake workers busy, few enough that a click finds one free. The pool
 * has max(2, min(4, cores − 2)) workers (scripts/pinata-bake-plugin.ts's POOL): on a 2-worker pool two fitted bakes
 * (the extras over a skirt or dress, queued last, up to ~40 s each) can hold every worker, and a click then waits for
 * one of them
 */
const WIDTH = 2
/** a request not back by then frees its place in the queue (it isn't cancelled: it may still land in the memo), so one
 *  that hangs doesn't stop fetching ahead for the page's life; the slowest bake is ~40 s */
const GIVE_UP_MS = 90_000

/**
 * what every row's ◀ and ▶ reach from `outfit`, as Dressed will ask for it, each once, in the order to fetch it: the
 * parts shared by every outfit and the skin variants first (the row `first` — the one just stepped — before the
 * others, top to bottom; ◀ before ▶), the extras fitted over a skirt or dress (`over`: a bake of their own for each
 * pair, the slowest of all) last
 */
export function aheadOf(outfit: Outfit, rows: readonly Row[], first: Slot | null): VestidorRequest[] {
  const plain = new Map<string, VestidorRequest>()
  const fitted = new Map<string, VestidorRequest>()
  const ordered = [...rows.filter((r) => r.slot === first), ...rows.filter((r) => r.slot !== first)]
  for (const { slot, optional } of ordered) {
    if (!partsIn(slot).length) continue
    for (const d of [-1, 1]) {
      const o = normalize(stepped(outfit, slot, optional, d))
      for (const k of worn(o)) {
        const req = partRequest(o, k)
        ;(req.over ? fitted : plain).set(JSON.stringify(req), req)
      }
      const { sleeve, legsFrom, legsTo } = skinRequest(o)
      // in Skin's order, so the request (and its memo key) is the one Skin makes
      const skin = { skin: { sleeve, legsFrom, legsTo } }
      plain.set(JSON.stringify(skin), skin)
    }
  }
  return [...plain.values(), ...fitted.values()]
}

// the one queue, and how many of its requests are on their way: shared by every run, so one started while the last
// one's requests are still on their way waits for them (never more than WIDTH at once)
let queue: VestidorRequest[] = []
let active = 0

function pump() {
  while (active < WIDTH && queue.length) {
    active++
    let freed = false
    const free = () => {
      if (freed) return
      freed = true
      clearTimeout(timer)
      active--
      pump()
    }
    const timer = setTimeout(free, GIVE_UP_MS)
    // fetched, never built here: a failure is forgotten, and a real ask for it later fetches again (see fetchBaked)
    void fetchBaked('vestidor', queue.shift()!)
      .catch((err) => console.warn('[vestidor] fetching ahead failed', err))
      .finally(free)
  }
}

/** fetches `reqs` in order, WIDTH at a time, in place of whatever was queued; the function returned stops it starting
 *  more (those on their way land in the memo all the same). Asking for one already fetched or on its way fetches
 *  nothing. */
function fetchInTurn(reqs: VestidorRequest[]): () => void {
  queue = reqs
  pump()
  return () => {
    if (queue === reqs) queue = []
  }
}

/**
 * Fetches ahead (aheadOf) whenever the outfit drawn has caught up with the one asked for (`pending` false: after the
 * first load, a step, Sorpréndeme); a new outfit to load (`pending` true) stops the queue, and the next one starts from
 * it once it's drawn. A recolour or a body shape loads nothing and leaves the queue running: it's keyed on the parts
 * worn. `first`: the row just stepped, read when the queue starts. Bakes run in the dev server's worker threads (see
 * scripts/pinata-bake-plugin.ts), a few at once in a queue, so fetching a whole neighbourhood ahead doesn't hold up
 * the server; WIDTH keeps it from filling that queue ahead of a real click. Not in a build (`enabled`), which has no
 * baked vestidor files: there a fetch ahead would build in the page. Not in a shot: it has no buttons.
 */
export function useFetchAhead(outfit: Outfit, pending: boolean, rows: readonly Row[], first: { current: Slot | null }, enabled: boolean) {
  const wears = rows.map((r) => outfit[r.slot] ?? '-').join('|')
  useEffect(() => {
    if (!enabled || pending) return
    let stop = () => {}
    // after the frame that draws the new outfit (idle work); Safari has no requestIdleCallback
    const start = () => void (stop = fetchInTurn(aheadOf(outfit, rows, first.current)))
    if (!('requestIdleCallback' in globalThis)) {
      const t = setTimeout(start, 200)
      return () => {
        clearTimeout(t)
        stop()
      }
    }
    const h = requestIdleCallback(start, { timeout: 1000 })
    return () => {
      cancelIdleCallback(h)
      stop()
    }
    // `outfit` is read when the queue starts: its parts are in `wears`, and its colours and body shape fetch nothing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, pending, wears, rows, first])
}
