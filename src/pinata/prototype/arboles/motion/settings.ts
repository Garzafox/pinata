// PROTOTYPE — the trees' animation settings (/prototype/arboles?action=…): one mutable object the scene reads every
// frame (so a slider never re-renders the canvas), the four behaviours, and the hub the panel talks to the scene
// through (its commands, and the readouts it polls).
import type { ChipStyle } from '../pieces'
import type { TreeKind } from '../types'

export const ACTIONS = ['alive', 'fell', 'pinata', 'harvest'] as const
export type Action = (typeof ACTIONS)[number]
export const ACTION_NAMES: Record<Action, string> = { alive: 'Vivo', fell: 'Talar', pinata: 'Piñata', harvest: 'Cosechar' }

/** the styles that move (the others stand still) */
// F (honeycomb) dropped by the user: its crowns read as giant mushrooms
export const LIVE_STYLES = ['A', 'C', 'D', 'K', 'L'] as const
export type LiveStyle = (typeof LIVE_STYLES)[number]
export const isLive = (v: string): v is LiveStyle => (LIVE_STYLES as readonly string[]).includes(v)

/** whose leaf chips fall from a kind's tree: its own style's, and in the mixes, the paper that tree is made of (K is all
 * flecos; L takes C's encino and anacahuita and A's sabino and palo verde) */
export function chipStyleOf(style: LiveStyle, kind: TreeKind): ChipStyle {
  if (style === 'K') return 'A'
  if (style === 'L') return kind === 'encino' || kind === 'anacahuita' ? 'C' : 'A'
  return style
}

export interface Settings {
  playing: boolean
  /** slows (or speeds) everything: the swing, the trees, the pieces (0.1…2) */
  speed: number
  /** 0…2 */
  wind: number
  /** how much the wind comes and goes (0…1) */
  gusts: number
  /** chops to bring a tree down (3…10) */
  hits: number
  /** leaf chips shaken off per chop (0…60) */
  leaves: number
  /** fruit knocked down per chop (0…6) */
  fruit: number
  /** the piñata's canopy grows back after this (s, 3…30) */
  regrow: number
  /** how fast the hanging fruit ripens (×, 0.2…4) */
  ripen: number
  /** when a tree is down, the gardener moves on to the next standing one, forever */
  auto: boolean
  /** the tree the buttons act on */
  target: TreeKind
}

export const newSettings = (): Settings => ({
  playing: true,
  speed: 1,
  wind: 1,
  gusts: 0.5,
  hits: 5,
  leaves: 24,
  fruit: 2,
  regrow: 8,
  ripen: 1,
  auto: false,
  target: 'encino',
})

export interface Readout {
  /** chops the target has taken (since it last stood whole) */
  hits: number
  collected: number
  pieces: number
  /** what the gardener is up to, in a few words */
  doing: string
}

/** what the panel and the scene share: the settings, the readouts, and the scene's commands (set once it's mounted) */
export interface Hub {
  settings: Settings
  readout: Readout
  cmd: {
    fell: (kind: TreeKind) => void
    shake: (kind: TreeKind) => void
    collect: () => void
    reset: () => void
  } | null
  /** the panel re-reads the target when the scene changes it (a tap on a tree) */
  onTarget: ((kind: TreeKind) => void) | null
}

export const newHub = (): Hub => ({
  settings: newSettings(),
  readout: { hits: 0, collected: 0, pieces: 0, doing: '' },
  cmd: null,
  onTarget: null,
})
