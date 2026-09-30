// PROTOTYPE — a caught piñata folds into its Lotería card (docs/pinata-logic-and-behaviour.md, decision 49): where it
// stood a card rises and turns, then flies to the gardener's hand and is gone into the deck. One card a catch, taken
// from the game's queue (FaunaGame.caught).
import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import type { P3 } from '../mundo/motion'
import { foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

/** the flight's timeline (s): rising and turning until RISE, flying to the hand until END; the card's size in the air */
export const FOLD = { rise: 0.6, end: 1.2, size: 3 }

export function CardFlights({ game, gardener }: { game: FaunaGame; gardener: GardenerState }) {
  const [flying, setFlying] = useState<{ key: number; at: P3 }[]>([])
  const next = useRef(1)
  useFrame(() => {
    if (!game.caught.length) return
    const took = game.caught.splice(0)
    setFlying((f) => [...f, ...took.map((c) => ({ key: next.current++, at: c.at }))])
  })
  return (
    <>
      {flying.map((f) => (
        <CardFlight key={f.key} at={f.at} gardener={gardener} onDone={() => setFlying((all) => all.filter((x) => x.key !== f.key))} />
      ))}
    </>
  )
}

function CardFlight({ at, gardener, onDone }: { at: P3; gardener: GardenerState; onDone: () => void }) {
  const mesh = useMemo(() => {
    const p = foodPiece('carta')
    return new THREE.Mesh(p.geometry, p.material)
  }, [])
  const t = useRef(0)
  const done = useRef(false)
  useFrame((_, raw) => {
    if (done.current) return
    t.current += Math.min(raw, 0.1)
    const k = t.current
    const hand = gardener.pos
    if (k < FOLD.rise) {
      // up from where it stood, turning face-on as it rises
      const e = k / FOLD.rise
      mesh.position.set(at.x, at.y + 0.3 + 1.1 * e, at.z)
      mesh.rotation.set(Math.PI / 2 - (Math.PI / 2) * e * 0.2, e * Math.PI * 2, 0)
      mesh.scale.setScalar(FOLD.size * e)
    } else {
      // to the hand, shrinking into it
      const e = Math.min(1, (k - FOLD.rise) / (FOLD.end - FOLD.rise))
      const s = e * e * (3 - 2 * e)
      mesh.position.set(at.x + (hand.x - at.x) * s, at.y + 1.4 + (hand.y + 1 - at.y - 1.4) * s, at.z + (hand.z - at.z) * s)
      mesh.rotation.y += Math.min(raw, 0.1) * 6
      mesh.scale.setScalar(FOLD.size * (1 - s) + 0.01)
    }
    if (k >= FOLD.end) {
      done.current = true
      onDone()
    }
  })
  return <primitive object={mesh} />
}
