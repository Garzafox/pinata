// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37 and 50): a caught piñata becomes a
// card with its kind's number (clear of the traditional deck's 1–54), its name in Spanish by sex, and that individual's
// genes and where and when it was caught. Catching takes a blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import { KINDS, type KindKey, type Sex } from './kinds.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: KindKey
  sex: Sex
  genes: Genes
  number: number
  name: string
  caught: { day: number; x: number; z: number }
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
}

/** each kind's Lotería number */
export const LOTERIA: Record<KindKey, number> = { conejo: 55, gallo: 56, venado: 57 }

const NAMES: Record<KindKey, Record<Sex, string>> = {
  conejo: { macho: 'El Conejo', hembra: 'La Coneja' },
  gallo: { macho: 'El Gallo', hembra: 'La Gallina' },
  venado: { macho: 'El Venado', hembra: 'La Cierva' },
}

export const cardName = (kind: KindKey, sex: Sex) => NAMES[kind][sex]

export function makeCard(c: Caught, day: number): Card {
  return { id: c.id, kind: c.kind, sex: c.sex, genes: c.genes, number: LOTERIA[c.kind], name: cardName(c.kind, c.sex), caught: { day, x: c.x, z: c.z } }
}

export type CatchResult = { ok: true; card: Card } | { ok: false; why: 'no-card' | 'not-ready' }

/** throws a blank card at piñata `id`: caught if it's tame and in reach and the bag has a card */
export function tryCatch(sim: FaunaSim, bag: Bag, deck: Card[], id: number, day: number): CatchResult {
  if (bag.carta < 1) return { ok: false, why: 'no-card' }
  const caught = sim.catch(id)
  if (!caught) return { ok: false, why: 'not-ready' }
  takeItem(bag, 'carta')
  const card = makeCard(caught, day)
  deck.push(card)
  return { ok: true, card }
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
    if (!c || typeof c !== 'object' || !(c.kind in KINDS) || (c.sex !== 'macho' && c.sex !== 'hembra') || !num(c.id)) continue
    const genes = normalizeGenes(c.genes)
    if (!genes) continue
    const caught = c.caught && num(c.caught.day) && num(c.caught.x) && num(c.caught.z) ? { day: c.caught.day, x: c.caught.x, z: c.caught.z } : { day: 0, x: 0, z: 0 }
    const portrait = typeof c.portrait === 'string' && c.portrait.startsWith('data:image/') ? c.portrait : undefined
    out.push({ id: c.id, kind: c.kind, sex: c.sex, genes, number: LOTERIA[c.kind as KindKey], name: cardName(c.kind, c.sex), caught, ...(portrait ? { portrait } : {}) })
  }
  return out
}
