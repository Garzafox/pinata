// PROTOTYPE — what each kind eats (docs/pinata-logic-and-behaviour.md, decision 32): one favourite (trust twice as
// fast), one or two it likes, and everything else it ignores.
import type { FoodKey } from '../mundo/items.ts'
import type { KindKey } from './kinds.ts'

export interface Diet {
  favourite: FoodKey
  likes: readonly FoodKey[]
}

export const DIETS: Record<KindKey, Diet> = {
  conejo: { favourite: 'trebol', likes: ['zanahoria'] },
  gallo: { favourite: 'maiz', likes: ['semillas'] },
  venado: { favourite: 'bellota', likes: ['tuna'] },
}

/** how much a kind wants a food: 2 its favourite, 1 one it likes, 0 one it ignores (or nothing) */
export function appeal(kind: KindKey, food: FoodKey | null): 0 | 1 | 2 {
  if (!food) return 0
  const d = DIETS[kind]
  return food === d.favourite ? 2 : d.likes.includes(food) ? 1 : 0
}
