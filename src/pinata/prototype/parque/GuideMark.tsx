import { useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import type { GardenerState } from '../jardin/gardener'
import { markInsets } from './cardMark'
import { atGarden, pinMark } from './deckGuide'
import type { FaunaGame } from './faunaGame'

const GARDEN_MARK_UP_M = 1.5
const BADGE_EDGE_PX = 4
const ARROW_GAP_PX = 8

export function GuideMarks({ game, gardener, ground, mark }: { game: FaunaGame; gardener: GardenerState; ground: (x: number, z: number) => number; mark: RefObject<HTMLDivElement | null> }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }, dt) => {
    const g = gardener.pos
    if (game.guide && atGarden(g.x, g.z)) {
      game.guide = false
      game.feeding.say('Llegaste a tu jardín')
    }
    let icon = ''
    let text = ''
    const found = game.locate
    const at = found && game.where.get(found.id)
    const card = found && game.partida.deck.find((c) => c.id === found.id)
    if (found && (found.secondsLeft -= dt) <= 0) game.locate = null
    if (at && card && game.life.has(card.id)) {
      v.set(at.x, at.y + PINATAS[card.kind].labelAt, at.z)
      icon = PINATAS[card.kind].icon
      text = card.name
    } else if (game.guide) {
      v.set(0, ground(0, 0) + GARDEN_MARK_UP_M, 0)
      icon = '🏡'
      text = `${Math.round(Math.hypot(g.x, g.z))} m`
    }
    const el = mark.current
    if (!el) return
    el.hidden = !text
    if (!text) return
    const eye = camera as THREE.PerspectiveCamera
    const tan = Math.tan((eye.fov * Math.PI) / 360) / eye.zoom
    const shown = pinMark(v.applyMatrix4(eye.matrixWorldInverse), tan, size.width, size.height, markInsets(size.width, size.height, matchMedia('(pointer: coarse)').matches))
    el.style.setProperty('--to', `${shown.angle}rad`)
    const [body] = el.children as HTMLCollectionOf<HTMLElement>
    const line = `${icon}\n${text}`
    if (body && body.textContent !== line) body.textContent = line
    const half = (body?.offsetWidth ?? 0) / 2
    const x = Math.min(size.width - half - BADGE_EDGE_PX, Math.max(half + BADGE_EDGE_PX, shown.x))
    el.style.transform = `translate(${x}px, ${shown.y}px)`
    el.style.setProperty('--reach', `${Math.abs(Math.cos(shown.angle)) * half + Math.abs(Math.sin(shown.angle)) * ((body?.offsetHeight ?? 0) / 2) + ARROW_GAP_PX}px`)
  })
  return null
}
