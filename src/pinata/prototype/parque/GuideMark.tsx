// PROTOTYPE — the way to the garden, and the mark over a piñata just released: a DOM mark moved every frame.
import { useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import type { GardenerState } from '../jardin/gardener'
import { markInsets } from './cardMark'
import { atGarden, pinMark } from './deckGuide'
import type { FaunaGame } from './faunaGame'

/** how high over the garden's middle the mark points (m) */
const GARDEN_UP = 1.5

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
    if (found && (found.left -= dt) <= 0) game.locate = null
    if (at && card && game.life.has(card.id)) {
      v.set(at.x, at.y + PINATAS[card.kind].labelAt, at.z)
      icon = PINATAS[card.kind].icon
      text = card.name
    } else if (game.guide) {
      v.set(0, ground(0, 0) + GARDEN_UP, 0)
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
    el.style.transform = `translate(${shown.x}px, ${shown.y}px)`
    el.style.setProperty('--to', `${shown.angle}rad`)
    const [body] = el.children
    const line = `${icon} ${text}`
    if (body && body.textContent !== line) body.textContent = line
  })
  return null
}
