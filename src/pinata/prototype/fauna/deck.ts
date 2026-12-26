// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37, 50 and 60): a caught piñata, or
// one that moved into the garden, becomes a card with its kind's number (clear of the traditional deck's 1–54), its
// name in Spanish by sex, and that individual's level, genes and where and when it was caught (or moved in). Catching
// takes a blank card from the bag. A resident beaten out of the garden rests in its card until the next day (decision 94).
import { type Bag, takeItem } from '../mundo/items.ts'
import type { Sex } from './kinds.ts'
import { PINATAS, type PinataKey, isPinata } from './pinatas.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: PinataKey
  sex: Sex
  /** its level when caught (decision 74; a moved-in piñata, and a card from before levels, is 1) */
  level: number
  genes: Genes
  number: number
  name: string
  caught: { day: number; x: number; z: number }
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
  /** beaten out of the garden, it rests until this game day: it can't be sent back to the garden before then */
  rest?: number
  /** caught and not yet looked at */
  fresh?: true
}

/** each kind's Lotería number */
export const LOTERIA = Object.fromEntries(Object.values(PINATAS).map((p) => [p.key, p.number])) as Record<PinataKey, number>

export const cardName = (kind: PinataKey, sex: Sex) => PINATAS[kind].names[sex]

/** a card for piñata `id` of `kind`, caught (or moved in) on `day` at (x, z), at `level` */
export function newCard(id: number, kind: PinataKey, sex: Sex, genes: Genes, day: number, x: number, z: number, level = 1): Card {
  return { id, kind, sex, level, genes, number: LOTERIA[kind], name: cardName(kind, sex), caught: { day, x, z } }
}

export const makeCard = (c: Caught, day: number): Card => newCard(c.id, c.kind, c.sex, c.genes, day, c.x, c.z, c.level)

export type CatchResult = { ok: true; card: Card; fought: boolean } | { ok: false; why: 'no-card' | 'not-ready' }

/** a blank card meets piñata `id`: caught if it's tame or dazed and within `reach` (E's by default) and the bag has a
 * card; `fought`: it was dazed in a fight */
export function tryCatch(sim: FaunaSim, bag: Bag, deck: Card[], id: number, day: number, reach?: number): CatchResult {
  if (bag.carta < 1) return { ok: false, why: 'no-card' }
  const caught = sim.catch(id, reach)
  if (!caught) return { ok: false, why: 'not-ready' }
  takeItem(bag, 'carta')
  const card: Card = { ...makeCard(caught, day), fresh: true }
  deck.push(card)
  return { ok: true, card, fought: caught.fought }
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** genes read from a save, or null if any stat is missing */
export function normalizeGenes(raw: unknown): Genes | null {
  const g = raw as { temperament?: Record<string, unknown>; body?: Record<string, unknown> } | null
  if (!g?.temperament || !g.body) return null
  if (!TEMPERAMENT.every((k) => num(g.temperament![k])) || !BODY.every((k) => num(g.body![k]))) return null
  return { temperament: { ...(g.temperament as Genes['temperament']) }, body: { ...(g.body as Genes['body']) } }
}

/** a deck read from a save: cards of unknown kinds or with broken genes dropped */
export function normalizeDeck(raw: unknown): Card[] {
  if (!Array.isArray(raw)) return []
  const out: Card[] = []
  for (const c of raw) {
    if (!c || typeof c !== 'object' || !isPinata(c.kind) || (c.sex !== 'macho' && c.sex !== 'hembra') || !num(c.id)) continue
    const genes = normalizeGenes(c.genes)
    if (!genes) continue
    const caught = c.caught && num(c.caught.day) && num(c.caught.x) && num(c.caught.z) ? { day: c.caught.day, x: c.caught.x, z: c.caught.z } : { day: 0, x: 0, z: 0 }
    const portrait = typeof c.portrait === 'string' && c.portrait.startsWith('data:image/') ? c.portrait : undefined
    const kind = c.kind as PinataKey
    const level = num(c.level) && c.level >= 1 ? Math.floor(c.level) : 1
    const rest = num(c.rest) ? { rest: Math.floor(c.rest) } : {}
    out.push({ id: c.id, kind, sex: c.sex, level, genes, number: LOTERIA[kind], name: cardName(kind, c.sex), caught, ...(portrait ? { portrait } : {}), ...rest, ...(c.fresh === true ? { fresh: true as const } : {}) })
  }
  return out
}
