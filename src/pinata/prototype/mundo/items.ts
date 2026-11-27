// PROTOTYPE — what the gardener can carry (docs/pinata-logic-and-behaviour.md, decisions 32, 34, 36, 58 and 78): the
// foods gathered in the park and grown in the garden, the seeds sown there, the blank Lotería cards that seal a
// catch, and the bat (decisions 87 and 120). The bag holds up to STACK of each; a new game starts with the wooden bat,
// STARTING_CARDS blank cards and STARTING_SEEDS (and a save from before the bat gets one, as a bag read from a save
// starts new).
export const FOODS = ['trebol', 'zanahoria', 'maiz', 'semillas', 'bellota', 'tuna'] as const
export type FoodKey = (typeof FOODS)[number]
/** seeds for the garden's crops (crops.ts); `semillas` above is the palo verde's pods, a food */
export const SEEDS = ['semillaZanahoria', 'semillaMaiz', 'semillaCempasuchil'] as const
export type SeedKey = (typeof SEEDS)[number]
export type ItemKey = 'bate' | FoodKey | SeedKey | 'carta'
export const ITEMS: readonly ItemKey[] = ['bate', ...FOODS, ...SEEDS, 'carta']

export interface ItemInfo {
  name: string
  icon: string
}

export const ITEM_INFO: Record<ItemKey, ItemInfo> = {
  bate: { name: 'Bate', icon: '🏏' },
  trebol: { name: 'Trébol', icon: '🍀' },
  zanahoria: { name: 'Zanahoria', icon: '🥕' },
  maiz: { name: 'Maíz', icon: '🌽' },
  semillas: { name: 'Semillas de palo verde', icon: '🫘' },
  bellota: { name: 'Bellota', icon: '🌰' },
  tuna: { name: 'Tuna', icon: '🍐' },
  semillaZanahoria: { name: 'Semillas de zanahoria', icon: '🌱' },
  semillaMaiz: { name: 'Semillas de maíz', icon: '🌾' },
  semillaCempasuchil: { name: 'Semillas de cempasúchil', icon: '🌼' },
  carta: { name: 'Carta en blanco', icon: '🃏' },
}

/** the most of one item the bag holds */
export const STACK = 20
/** blank cards a new game starts with */
export const STARTING_CARDS = 5
/** seeds a new game starts with (and an older save without seeds gets, since a bag read from a save starts new) */
export const STARTING_SEEDS: Record<SeedKey, number> = { semillaZanahoria: 5, semillaMaiz: 5, semillaCempasuchil: 3 }

export type Bag = Record<ItemKey, number>

export const isFood = (k: ItemKey): k is FoodKey => (FOODS as readonly string[]).includes(k)
export const isSeed = (k: ItemKey): k is SeedKey => (SEEDS as readonly string[]).includes(k)

export function newBag(): Bag {
  const bag = {} as Bag
  for (const k of ITEMS) bag[k] = 0
  bag.bate = 1
  bag.carta = STARTING_CARDS
  for (const k of SEEDS) bag[k] = STARTING_SEEDS[k]
  return bag
}

/** puts up to `n` in the bag, as many as fit under STACK; how many went in */
export function addItem(bag: Bag, k: ItemKey, n = 1): number {
  const room = Math.max(0, STACK - bag[k])
  const put = Math.min(room, Math.max(0, Math.floor(n)))
  bag[k] += put
  return put
}

/** takes `n` out if the bag has that many; whether it did */
export function takeItem(bag: Bag, k: ItemKey, n = 1): boolean {
  if (bag[k] < n) return false
  bag[k] -= n
  return true
}

/** a bag read from a save: unknown items dropped, counts made whole and kept within 0…STACK */
export function normalizeBag(raw: unknown): Bag {
  const bag = newBag()
  if (!raw || typeof raw !== 'object') return bag
  const r = raw as Record<string, unknown>
  for (const k of ITEMS) {
    const v = r[k]
    if (typeof v === 'number' && Number.isFinite(v)) bag[k] = Math.min(STACK, Math.max(0, Math.floor(v)))
  }
  return bag
}
