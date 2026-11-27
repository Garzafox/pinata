// PROTOTYPE — the garden's crops (docs/pinata-logic-and-behaviour.md, decisions 57, 58 and 68): zanahoria, maíz and
// cempasúchil, sown from seeds on a free tile of the plot, grown over game days (no watering yet), and harvested by
// hand once ripe: the food, and one or two seeds back. The cempasúchil gives no food; it blooms and stays in bloom (for
// the piñatas that want flowers), and harvesting it takes the flower for its seeds. Times are in game hours (the park's
// day: DayClock.day × 24 + its hours). Pure data and sums; the garden (garden.ts) keeps the crops, the page draws them.
import { hash2 } from './pickups.ts'
import type { FoodKey, SeedKey } from './items.ts'

export const CROP_KINDS = ['zanahoria', 'maiz', 'cempasuchil'] as const
export type CropKey = (typeof CROP_KINDS)[number]

export interface CropInfo {
  name: string
  /** game days from sowing to ripe (or in bloom) */
  days: number
  /** what a harvest gives, and how many (null: nothing to eat) */
  food: FoodKey | null
  yield: number
  /** the seed it's sown from, and gives back */
  seed: SeedKey
}

/** tuned in the panel later; the numbers are decision 68's */
export const CROPS: Record<CropKey, CropInfo> = {
  zanahoria: { name: 'Zanahoria', days: 2, food: 'zanahoria', yield: 3, seed: 'semillaZanahoria' },
  maiz: { name: 'Maíz', days: 3, food: 'maiz', yield: 4, seed: 'semillaMaiz' },
  cempasuchil: { name: 'Cempasúchil', days: 1, food: null, yield: 0, seed: 'semillaCempasuchil' },
}

/** the crop each seed grows */
export const CROP_OF: Record<SeedKey, CropKey> = { semillaZanahoria: 'zanahoria', semillaMaiz: 'maiz', semillaCempasuchil: 'cempasuchil' }

/** a crop in the ground: which, on which tile, and when it was sown (game hours) */
export interface Crop {
  id: number
  kind: CropKey
  tx: number
  tz: number
  at: number
}

/** how far it has grown (0–1) at `now` (game hours) */
export const growth = (c: Crop, now: number) => Math.min(1, Math.max(0, (now - c.at) / (CROPS[c.kind].days * 24)))
/** ready to harvest (the cempasúchil: in bloom) */
export const ripe = (c: Crop, now: number) => growth(c, now) >= 1

/** what harvesting it gives: its food, and one or two of its seed (fixed per crop, so a harvest can't be re-rolled) */
export function harvestOf(c: Crop): { food: FoodKey | null; n: number; seed: SeedKey; seeds: number } {
  const info = CROPS[c.kind]
  return { food: info.food, n: info.yield, seed: info.seed, seeds: 1 + Math.floor(hash2(c.id, c.at) * 2) }
}
