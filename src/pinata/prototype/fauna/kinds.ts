// PROTOTYPE — the kinds of wild piñata in the first version (docs/pinata-logic-and-behaviour.md, decision 14): the
// conejo, the gallo and the venado. Every kind has a value for every stat (stats.ts), its catching values, the
// territory it defends, where it appears, its clips and its type. Values are first guesses, to tune in the debug panel.
import type { Body, Catching, Genes, Temperament } from './stats.ts'

export type KindKey = 'conejo' | 'gallo' | 'venado'
export type Sex = 'macho' | 'hembra'

/** a type is a habitat (decision 27); the list stays open, so any string is one, the known ones named */
export type Habitat = 'agua' | 'bosque' | 'pradera' | 'cielo' | 'piedra' | (string & {})

/** the model's clip for each of the body's states (body.ts) */
export interface Clips {
  idle: string
  walk: string
  run: string
  eat: string
  alert: string
  /** dazed (decision 108: its idle until its own dazed clip is picked, with stars over it) */
  dazed: string
}

export interface Kind {
  key: KindKey
  name: string
  icon: string
  /** its type: where it lives */
  type: Habitat
  /** where it appears, by weight */
  habitats: Partial<Record<Habitat, number>>
  base: Genes
  /** added to the base temperament by sex (the buck is bolder than the doe) */
  bySex?: Partial<Record<Sex, Partial<Temperament>>>
  /** its base body times these by sex (the buck is sturdier than the doe, decision 112) */
  bodyBySex?: Partial<Record<Sex, Partial<Body>>>
  /** the sexes it comes in (the model differs only for the venado) */
  sexes: Sex[]
  catching: Catching
  breathSeconds: number
  restSeconds: number
  tiredRunShare: number
  /** the radius it defends round where its group appeared (m; 0: none) */
  territory: number
  /** how many appear together */
  group: [number, number]
  /** its walking pace as a share of its running speed (body.speed) */
  walkShare: number
  clips: Clips
  /** the clip's speed at a run (above 1 when its run clip is its walk, played faster) */
  runClipSpeed: number
  /** the model's size in the park (1: as built) */
  scale: number
  /** how high over it the debug label floats (m) */
  labelAt: number
  /** its body's radius for bumping (m) and its mass (the heavier shoves the lighter aside) */
  radius: number
  mass: number
}

export const KINDS: Record<KindKey, Kind> = {
  conejo: {
    key: 'conejo',
    name: 'Conejo',
    icon: '🐇',
    type: 'pradera',
    habitats: { pradera: 2, bosque: 1 },
    base: {
      temperament: { boldness: 0.15, curiosity: 0.35, aggression: 0.1, sociability: 0.8, vigilance: 0.85, appetite: 0.7 },
      body: { health: 20, speed: 5.2, strength: 0.5, toughness: 0.6 },
    },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 8 },
    breathSeconds: 4,
    restSeconds: 7,
    tiredRunShare: 0.35,
    territory: 0,
    group: [2, 4],
    walkShare: 0.2,
    clips: { idle: 'idle', walk: 'walk', run: 'hop', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 1,
    scale: 1,
    labelAt: 0.9,
    radius: 0.25,
    mass: 1,
  },
  gallo: {
    key: 'gallo',
    name: 'Gallo',
    icon: '🐓',
    type: 'pradera',
    habitats: { pradera: 1 },
    base: {
      temperament: { boldness: 0.8, curiosity: 0.4, aggression: 0.75, sociability: 0.5, vigilance: 0.5, appetite: 0.6 },
      body: { health: 30, speed: 3.4, strength: 1, toughness: 1 },
    },
    sexes: ['macho'],
    catching: { dazeAt: 0.25, dazeSeconds: 6 },
    breathSeconds: 6,
    restSeconds: 9,
    tiredRunShare: 0.4,
    territory: 7,
    group: [1, 3],
    walkShare: 0.3,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 2.2,
    scale: 1,
    labelAt: 1.4,
    radius: 0.3,
    mass: 1.5,
  },
  venado: {
    key: 'venado',
    name: 'Venado',
    icon: '🦌',
    type: 'bosque',
    habitats: { bosque: 2, pradera: 1 },
    base: {
      temperament: { boldness: 0.35, curiosity: 0.75, aggression: 0.3, sociability: 0.6, vigilance: 0.7, appetite: 0.55 },
      body: { health: 45, speed: 6.2, strength: 1.4, toughness: 0.95 },
    },
    bySex: { macho: { boldness: 0.2, aggression: 0.3 } },
    bodyBySex: { macho: { health: 1.3, toughness: 1.3 } },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 7 },
    breathSeconds: 9,
    restSeconds: 12,
    tiredRunShare: 0.4,
    territory: 0,
    group: [1, 3],
    walkShare: 0.22,
    clips: { idle: 'idle', walk: 'walk', run: 'bound', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 1,
    scale: 1,
    labelAt: 1.8,
    radius: 0.5,
    mass: 4,
  },
}
