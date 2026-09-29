// PROTOTYPE — the gardener's outfit: which part in each slot, each part's colours, the body shape; kept in the browser
// (localStorage) until the game saves properly. A dress fills the top and bottom slots; everything read back is
// normalised, so a stale or hand-edited value can't break the page.
import type { Colors, Slot } from './contract'
import { PARTS } from './parts'

export type BodyKey = 'average' | 'tall' | 'round' | 'kid'
/**
 * sizes as ../gente's Motion.size ([depth, height, width]); `head` is the mask's own size, the same every way (the body's
 * stretch isn't passed on to it, so a round body keeps a round head; a child's is relatively bigger)
 */
export const BODIES: Record<BodyKey, { name: string; size: [number, number, number]; head: number }> = {
  average: { name: 'Mediano', size: [1, 1, 1], head: 1 },
  tall: { name: 'Alto', size: [0.9, 1.12, 0.9], head: 1 },
  round: { name: 'Redondo', size: [1.1, 0.8, 1.12], head: 0.95 },
  kid: { name: 'Niño', size: [0.64, 0.64, 0.66], head: 0.87 },
}

export interface Outfit {
  mask: string
  top: string | null
  bottom: string | null
  dress: string | null
  /** null: barefoot */
  shoes: string | null
  extra: string | null
  /** per part key; a part without an entry wears its own colours */
  colors: Record<string, Colors>
  body: BodyKey
}

export const DEFAULT_OUTFIT: Outfit = {
  mask: 'pinatero.estrella',
  top: 'pinatero.camisa',
  bottom: 'pinatero.pantalon',
  dress: null,
  shoes: 'pinatero.huaraches',
  extra: 'pinatero.mandil',
  colors: {},
  body: 'average',
}

export const STORE_KEY = 'jardin:gardener:v1'

export const partsIn = (slot: Slot) => Object.values(PARTS).filter((p) => p.slot === slot)
const is = (key: unknown, slot: Slot) => typeof key === 'string' && PARTS[key]?.slot === slot
const hex = /^#[0-9a-f]{6}$/i

export function normalize(v: unknown): Outfit {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Outfit, unknown>>
  const d = DEFAULT_OUTFIT
  const dress = is(o.dress, 'dress') ? (o.dress as string) : null
  const colors: Record<string, Colors> = {}
  if (o.colors && typeof o.colors === 'object')
    for (const [k, c] of Object.entries(o.colors as Record<string, unknown>))
      // one per colour the part has: a list saved before a part gained a colour is stale, and dropped
      if (PARTS[k] && Array.isArray(c) && c.length === PARTS[k].colors.length && c.every((x) => typeof x === 'string' && hex.test(x))) colors[k] = c as Colors
  return {
    mask: is(o.mask, 'mask') ? (o.mask as string) : d.mask,
    top: dress ? null : is(o.top, 'top') ? (o.top as string) : d.top,
    bottom: dress ? null : is(o.bottom, 'bottom') ? (o.bottom as string) : d.bottom,
    dress,
    shoes: o.shoes === null ? null : is(o.shoes, 'shoes') ? (o.shoes as string) : d.shoes,
    extra: o.extra === null ? null : is(o.extra, 'extra') ? (o.extra as string) : d.extra,
    colors,
    body: typeof o.body === 'string' && o.body in BODIES ? (o.body as BodyKey) : d.body,
  }
}

/** the part keys worn, innermost first (the order they're drawn in) */
export const worn = (o: Outfit): string[] => [o.bottom, o.dress, o.top, o.shoes, o.extra, o.mask].filter((k): k is string => !!k)

export const colorsOf = (o: Outfit, key: string): Colors => o.colors[key] ?? PARTS[key]!.colors

export function skinRequest(o: Outfit): { sleeve: number | null; legsFrom: number; legsTo: number | null } {
  const upper = PARTS[o.dress ?? o.top ?? '']
  const lower = PARTS[o.dress ?? o.bottom ?? '']
  return { sleeve: upper ? (upper.sleeve ?? null) : null, legsFrom: lower?.legsFrom ?? 0.75, legsTo: PARTS[o.shoes ?? '']?.covers ?? null }
}

/**
 * how part `key` is asked of the baker when worn in `o`: an extra over a bottom or dress that declares what to clear is
 * built fitted to it (`over`); everything else, and an extra over anything else, is one bake shared by every outfit
 */
export function partRequest(o: Outfit, key: string): { part: string; over?: string } {
  const lower = o.dress ?? o.bottom
  return PARTS[key]?.slot === 'extra' && lower && PARTS[lower]?.clear ? { part: key, over: lower } : { part: key }
}

export const strideOf = (o: Outfit) => PARTS[o.dress ?? o.bottom ?? '']?.stride ?? 1

/** the outfit ◀ (d = -1) or ▶ (d = 1) on a slot's row leads to: a dress takes the top and bottom slots, and choosing a
 *  top or bottom takes the dress off. `optional`: the row can be left empty (a step reaches none too) */
export function stepped(outfit: Outfit, slot: Slot, optional: boolean, d: number): Outfit {
  const list: (string | null)[] = [...(optional ? [null] : []), ...partsIn(slot).map((p) => p.key)]
  const current = outfit[slot]
  const next = list[(list.indexOf(current) + d + list.length) % list.length] ?? null
  if (slot === 'dress') return { ...outfit, dress: next, top: next ? null : (outfit.top ?? partsIn('top')[0]!.key), bottom: next ? null : (outfit.bottom ?? partsIn('bottom')[0]!.key) }
  const o: Outfit = { ...outfit, ...(slot === 'top' || slot === 'bottom' ? { dress: null } : {}) }
  ;(o as Record<Slot, string | null>)[slot] = next
  return o
}

export function randomOutfit(rand: () => number = Math.random): Outfit {
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!
  const dresses = partsIn('dress')
  const dress = dresses.length && rand() < 0.3 ? pick(dresses).key : null
  const bodies = Object.keys(BODIES) as BodyKey[]
  return normalize({
    mask: pick(partsIn('mask')).key,
    top: dress ? null : pick(partsIn('top')).key,
    bottom: dress ? null : pick(partsIn('bottom')).key,
    dress,
    shoes: rand() < 0.15 ? null : pick(partsIn('shoes')).key,
    extra: rand() < 0.25 ? null : pick(partsIn('extra')).key,
    colors: {},
    body: pick(bodies),
  })
}

/** decodes ?o=<base64 JSON outfit>: bad base64 or bad JSON falls back to the saved (or default) outfit, never throws */
export function decodeOutfit(o: string): Outfit {
  try {
    return normalize(JSON.parse(atob(o)))
  } catch {
    return loadOutfit()
  }
}

export function loadOutfit(): Outfit {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY)
    return raw ? normalize(JSON.parse(raw)) : DEFAULT_OUTFIT
  } catch {
    return DEFAULT_OUTFIT
  }
}

export function saveOutfit(o: Outfit) {
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(o))
  } catch {
    // private mode or storage blocked: the outfit lasts until the page closes
  }
}
