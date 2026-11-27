// PROTOTYPE — every piñata the player can hold a Lotería card of (docs/pinata-logic-and-behaviour.md, decisions 60, 73
// and 76): the wild kinds caught in the park (kinds.ts: the conejo, the gallo, the venado) and the garden kinds that
// come to the garden and move in (the monarca, the cerdo, the ajolote, the tortuga; the gallo does both). For each: its
// name and icon, its type, its Lotería number (clear of the traditional deck's 1–54), its card's name by sex, the base
// genes an individual varies round, what it eats as a resident (foods by preference, the monarca's nectar, the pond
// dwellers' pond food), and how its model is framed (its idle clip, its size, how tall it stands). Pure data.
import type { FoodKey } from '../mundo/items.ts'
import { DIETS } from './diet.ts'
import { type Habitat, KINDS, type KindKey, type Sex } from './kinds.ts'
import type { Rng } from './rng.ts'
import { type Genes, vary } from './stats.ts'

/** the kinds only the garden attracts */
export type GardenKind = 'monarca' | 'cerdo' | 'ajolote' | 'tortuga'
export type PinataKey = KindKey | GardenKind

/** what a resident eats: foods by preference, nectar from blooms in the garden, or food the pond always has */
export type Eats = readonly FoodKey[] | 'nectar' | 'pond'

export interface PinataInfo {
  key: PinataKey
  name: string
  icon: string
  type: Habitat
  number: number
  names: Record<Sex, string>
  sexes: readonly Sex[]
  base: Genes
  eats: Eats
  /** its model's idle clip, its size in the park (1: as built), and how tall it stands (m, for labels and portraits) */
  idle: string
  scale: number
  labelAt: number
}

const wild = (k: KindKey, number: number, names: Record<Sex, string>): PinataInfo => {
  const kind = KINDS[k]
  return { key: k, name: kind.name, icon: kind.icon, type: kind.type, number, names, sexes: kind.sexes, base: kind.base, eats: [DIETS[k].favourite, ...DIETS[k].likes], idle: kind.clips.idle, scale: kind.scale, labelAt: kind.labelAt }
}

const both = (name: string): Record<Sex, string> => ({ macho: name, hembra: name })

export const PINATAS: Record<PinataKey, PinataInfo> = {
  conejo: wild('conejo', 55, { macho: 'El Conejo', hembra: 'La Coneja' }),
  gallo: wild('gallo', 56, { macho: 'El Gallo', hembra: 'La Gallina' }),
  venado: wild('venado', 57, { macho: 'El Venado', hembra: 'La Cierva' }),
  monarca: {
    key: 'monarca',
    name: 'Monarca',
    icon: '🦋',
    type: 'cielo',
    number: 58,
    names: both('La Monarca'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.3, curiosity: 0.7, aggression: 0.05, sociability: 0.6, vigilance: 0.5, appetite: 0.5 }, body: { health: 8, speed: 3, strength: 0.3, toughness: 0.3 } },
    eats: 'nectar',
    idle: 'perch',
    scale: 1,
    labelAt: 1.2,
  },
  cerdo: {
    key: 'cerdo',
    name: 'Cerdo',
    icon: '🐖',
    type: 'pradera',
    number: 59,
    names: { macho: 'El Cerdo', hembra: 'La Cerda' },
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.6, curiosity: 0.5, aggression: 0.3, sociability: 0.6, vigilance: 0.3, appetite: 0.95 }, body: { health: 45, speed: 3.2, strength: 1.3, toughness: 1.3 } },
    eats: ['maiz', 'zanahoria'],
    idle: 'idle',
    scale: 1,
    labelAt: 1.25,
  },
  ajolote: {
    key: 'ajolote',
    name: 'Ajolote',
    icon: '🦎',
    type: 'agua',
    number: 60,
    names: both('El Ajolote'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.4, curiosity: 0.6, aggression: 0.1, sociability: 0.5, vigilance: 0.4, appetite: 0.6 }, body: { health: 18, speed: 1.5, strength: 0.6, toughness: 0.8 } },
    eats: 'pond',
    idle: 'idle',
    scale: 1,
    labelAt: 0.8,
  },
  tortuga: {
    key: 'tortuga',
    name: 'Tortuga',
    icon: '🐢',
    type: 'agua',
    number: 61,
    names: both('La Tortuga'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.2, curiosity: 0.3, aggression: 0.05, sociability: 0.3, vigilance: 0.7, appetite: 0.5 }, body: { health: 40, speed: 0.8, strength: 0.8, toughness: 1.8 } },
    eats: 'pond',
    idle: 'idle',
    scale: 1,
    labelAt: 1,
  },
}

export const isPinata = (k: unknown): k is PinataKey => typeof k === 'string' && Object.hasOwn(PINATAS, k)

/** the garden kinds in the order levels unlock them (decision 73: the ajolote last, as it needs a monarca living there) */
export const ATTRACTS: readonly PinataKey[] = ['monarca', 'gallo', 'cerdo', 'tortuga', 'ajolote']

/** an attracted piñata's sex and genes, rolled from its kind as a wild one's are (decided when writing 2b up) */
export function rollPinata(key: PinataKey, r: Rng): { sex: Sex; genes: Genes } {
  const info = PINATAS[key]
  return { sex: info.sexes[Math.floor(r() * info.sexes.length)]!, genes: vary(info.base, r) }
}
