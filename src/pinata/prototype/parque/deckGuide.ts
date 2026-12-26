import type { Card } from '../fauna/deck.ts'
import { PLOT } from '../jardin/grid.ts'
import type { GardenLife } from '../mundo/dwellers.ts'
import { type Insets, edgeMark } from './cardMark.ts'

/** how near the plot's edge the gardener must be to edit it or send a card to it (m) */
export const NEAR_PLOT = 5
/** whether the gardener is at the garden (on the plot or within NEAR_PLOT of it) */
export const atGarden = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < PLOT / 2 + NEAR_PLOT

export type CardState = 'deck' | 'garden' | 'resting'

export const cardState = (card: Pick<Card, 'rest'>, day: number, living: boolean): CardState => (living ? 'garden' : (card.rest ?? 0) > day ? 'resting' : 'deck')

export type CardAction = 'release' | 'guide' | 'full' | 'garden' | 'resting'

export const cardAction = (state: CardState, near: boolean, room: boolean): CardAction => (state !== 'deck' ? state : !room ? 'full' : near ? 'release' : 'guide')

export function offered(deck: readonly Card[], life: Pick<GardenLife, 'has' | 'room'>, day: number): Card | null {
  if (!life.room) return null
  return deck.findLast((c) => cardState(c, day, life.has(c.id)) === 'deck') ?? null
}

export function release(card: Card, life: GardenLife, day: number) {
  if (cardState(card, day, life.has(card.id)) !== 'deck' || !life.settle(card)) return false
  delete card.fresh
  return true
}

const PIN_UP = 34

/** `view` is in the camera's frame: a mark on the screen's edge toward it, or just over it when it is on the screen */
export function pinMark(view: { x: number; y: number; z: number }, tanHalfFov: number, width: number, height: number, insets: Insets) {
  const edge = edgeMark(view, tanHalfFov, width, height, insets)
  if (edge) return edge
  const reach = -view.z * tanHalfFov || 1
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const x = (1 + view.x / (reach * (width / height))) * (width / 2)
  const y = (1 - view.y / reach) * (height / 2) - PIN_UP
  return { x: clamp(x, insets.left, width - insets.right), y: clamp(y, insets.top, height - insets.bottom), angle: Math.PI / 2 }
}
