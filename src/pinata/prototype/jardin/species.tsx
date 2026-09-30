// PROTOTYPE — the piñatas the garden can attract, as data for the one visitor (visitors.tsx) to play: its model and
// clips, how it gets about (flying, walking, or walking and swimming), what makes it notice the garden, what it wants
// before it'll move in (each read off the garden's facts, facts.ts), and where it likes to be once it's there.
// Chained: the ajolote only comes to a garden the monarca already lives in. The wild kinds that come to live in the
// park's garden as cards (the conejo, the venado) have their wants and places too (DWELLERS), though nothing attracts them.
import type { ReactNode } from 'react'
import type { Sex } from '../fauna/kinds'
import { WildModel } from '../fauna/models'
import type { PinataKey } from '../fauna/pinatas'
import type { AnimControls } from '../paper/AnimPanel'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { CerdoPinata } from '../cerdo/CerdoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import { TortugaPinata } from '../tortuga/TortugaStage'
import type { Facts } from './facts'

export type Move = 'fly' | 'walk' | 'swim'

export interface Want {
  icon: string
  label: string
  have: (f: Facts) => number
  need: number
  /** shown after the numbers (m²); none for a yes/no want */
  unit?: string
}

export interface Species {
  key: PinataKey
  name: string
  icon: string
  Model: (p: { anim: AnimControls; sex?: Sex }) => ReactNode
  clips: { move: string; idle: string; swim?: string }
  /** fly: straight through the air to perches; walk: on the ground, never into water; swim: on the ground and in water */
  move: Move
  /** m/s */
  speed: number
  /** how high over it its chip floats (m) */
  chipAt: number
  notices: (f: Facts) => boolean
  /** what makes it notice, for the panel while it's away */
  lure: string
  wants: Want[]
  /** where it likes to be (a kind of spot, how often it picks it, the clip it plays there) */
  haunts: { at: keyof Facts['spots']; weight: number; clip?: string }[]
}

const O: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 5, 9]
const yes = (b: boolean) => (b ? 1 : 0)

export const SPECIES: Species[] = [
  {
    key: 'monarca',
    name: 'Monarca',
    icon: '🦋',
    Model: ({ anim }) => <MonarcaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'flutter', idle: 'perch' },
    move: 'fly',
    speed: 1.8,
    chipAt: 1.2,
    notices: (f) => f.blooms > 0,
    lure: 'a cempasúchil in bloom',
    wants: [
      { icon: '🌼', label: 'cempasúchil en flor', have: (f) => f.blooms, need: 3 },
      { icon: '💧', label: 'agua para beber', have: (f) => f.pond, need: 1, unit: 'm²' },
      { icon: '🌳', label: 'un árbol para dormir', have: (f) => f.count.arbol, need: 1 },
    ],
    haunts: [
      { at: 'flower', weight: 3 },
      { at: 'roost', weight: 1 },
    ],
  },
  {
    key: 'gallo',
    name: 'Gallo',
    icon: '🐓',
    Model: ({ anim }) => <GalloPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.8,
    chipAt: 1.35,
    notices: (f) => f.count.comedero > 0,
    lure: 'a comedero',
    wants: [
      { icon: '🌾', label: 'un comedero', have: (f) => f.count.comedero, need: 1 },
      { icon: '🌳', label: 'un árbol para dormir', have: (f) => f.count.arbol, need: 1 },
      { icon: '🌵', label: 'nopales', have: (f) => f.count.nopal + f.count.nopalLiso, need: 2 },
    ],
    haunts: [
      { at: 'feeder', weight: 3, clip: 'eat' },
      { at: 'treeBase', weight: 1, clip: 'crow' },
      { at: 'nopal', weight: 1 },
      { at: 'open', weight: 1 },
    ],
  },
  {
    key: 'cerdo',
    name: 'Cerdo',
    icon: '🐖',
    Model: ({ anim }) => <CerdoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.6,
    chipAt: 1.25,
    notices: (f) => f.dug >= 1,
    lure: 'dug soil',
    wants: [
      { icon: '🟤', label: 'lodo: tierra excavada junto al agua', have: (f) => f.mud, need: 1, unit: 'm²' },
      { icon: '🌾', label: 'un comedero', have: (f) => f.count.comedero, need: 1 },
      { icon: '🟩', label: 'terreno plano y libre', have: (f) => f.flat, need: 4, unit: 'm²' },
    ],
    haunts: [
      { at: 'mud', weight: 3 },
      { at: 'feeder', weight: 2, clip: 'eat' },
      { at: 'open', weight: 1 },
    ],
  },
  {
    key: 'ajolote',
    name: 'Ajolote',
    icon: '🦎',
    Model: ({ anim }) => <AjolotePinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle', swim: 'swim' },
    move: 'swim',
    speed: 0.5,
    chipAt: 0.8,
    notices: (f) => f.pond >= 1,
    lure: 'a pond',
    wants: [
      { icon: '🌊', label: 'un estanque hondo (0.6 m bajo el agua)', have: (f) => f.deep, need: 1, unit: 'm²' },
      { icon: '🌳', label: 'un árbol junto al agua', have: (f) => f.treesByWater, need: 1 },
      { icon: '🦋', label: 'que viva aquí una monarca', have: (f) => yes(f.residents.has('monarca')), need: 1 },
    ],
    haunts: [
      { at: 'deep', weight: 3 },
      { at: 'water', weight: 2 },
      { at: 'sand', weight: 1 },
    ],
  },
  {
    key: 'tortuga',
    name: 'Tortuga',
    icon: '🐢',
    Model: ({ anim }) => <TortugaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle', swim: 'walk' },
    move: 'swim',
    speed: 0.35,
    chipAt: 1.0,
    notices: (f) => f.sand >= 0.5,
    lure: 'a sandy bank',
    wants: [
      { icon: '🏖️', label: 'orilla de arena', have: (f) => f.sand, need: 1, unit: 'm²' },
      { icon: '🪨', label: 'cantera junto al agua', have: (f) => f.canteraByWater, need: 0.5, unit: 'm²' },
      { icon: '🤫', label: 'tranquilidad: el burro lejos del agua (4 m)', have: (f) => yes(f.burroToWater >= 4), need: 1 },
    ],
    haunts: [
      { at: 'sand', weight: 3, clip: 'hide' },
      { at: 'water', weight: 1 },
    ],
  },
]

/** the wild kinds that live in the park's garden when their card is sent there (decision 63); nothing attracts them */
const WILD_DWELLERS: Species[] = [
  {
    key: 'conejo',
    name: 'Conejo',
    icon: '🐇',
    Model: ({ anim, sex }) => <WildModel kind="conejo" sex={sex ?? 'hembra'} anim={anim} />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.9,
    chipAt: 0.9,
    notices: () => false,
    lure: '',
    wants: [
      { icon: '🥕', label: 'zanahorias sembradas', have: (f) => f.crops.zanahoria, need: 2 },
      { icon: '🕳️', label: 'tierra excavada para su madriguera', have: (f) => f.dug, need: 1, unit: 'm²' },
      { icon: '🌵', label: 'dónde esconderse: un árbol o un nopal', have: (f) => f.count.arbol + f.count.nopal + f.count.nopalLiso, need: 1 },
    ],
    haunts: [
      { at: 'open', weight: 3, clip: 'eat' },
      { at: 'nopal', weight: 1 },
      { at: 'treeBase', weight: 1 },
    ],
  },
  {
    key: 'venado',
    name: 'Venado',
    icon: '🦌',
    Model: ({ anim, sex }) => <WildModel kind="venado" sex={sex ?? 'hembra'} anim={anim} />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.8,
    chipAt: 1.8,
    notices: () => false,
    lure: '',
    wants: [
      { icon: '🌳', label: 'dos árboles', have: (f) => f.count.arbol, need: 2 },
      { icon: '🟩', label: 'terreno plano y libre', have: (f) => f.flat, need: 6, unit: 'm²' },
      { icon: '💧', label: 'agua para beber', have: (f) => f.pond, need: 1, unit: 'm²' },
    ],
    haunts: [
      { at: 'treeBase', weight: 2 },
      { at: 'open', weight: 2, clip: 'eat' },
      { at: 'water', weight: 1 },
    ],
  },
]

/** every kind that can live in a garden, by key: the garden kinds and the wild ones */
export const DWELLERS = Object.fromEntries([...SPECIES, ...WILD_DWELLERS].map((sp) => [sp.key, sp])) as Record<PinataKey, Species>

export const met = (w: Want, f: Facts) => w.have(f) >= w.need
export const allMet = (s: Species, f: Facts) => s.wants.every((w) => met(w, f))
