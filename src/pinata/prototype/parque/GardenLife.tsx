// PROTOTYPE — the piñatas living in the park's garden, and its visitor, drawn (docs/pinata-logic-and-behaviour.md,
// decisions 62, 75, 79 and 83): a Dweller (../jardin/Dweller.tsx) for each resident (asleep from dusk to morning, its
// mood over it), one for the visitor while it's here (its wants over it), and one for a visitor on its way out. Redrawn
// four times a second, as the game's life changes. The residents are first drawn a frame after this mounts: drawn in the
// same render that starts the game, a save with a resident gave three console errors on every load (drei's <Html>
// unmounting a root during React's render).
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import { Dweller } from '../jardin/Dweller'
import type { GardenerState } from '../jardin/gardener'
import { DWELLERS, allMet } from '../jardin/species'
import { asleepAt } from '../mundo/dwellers'
import { type FaunaGame, VISITOR } from './faunaGame'
import type { ParkPlot } from './plot'

export function GardenDwellers({
  game,
  pp,
  gardener,
  clock,
  ground,
  selected,
  onSelect,
}: {
  game: FaunaGame
  pp: ParkPlot
  gardener: GardenerState
  clock: DayClock
  ground: (x: number, z: number) => number
  selected: number | null
  onSelect: (id: number) => void
}) {
  const [, redraw] = useState(0)
  const [ready, setReady] = useState(false)
  useFrame(() => void (!ready && setReady(true)))
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [])
  const { life, facts, where, spawn } = game
  const f = facts.current
  const now = clock.day * 24 + clock.hours
  const asleep = asleepAt(clock.hours)
  const v = life.visit
  const common = { facts, field: pp.field, blocked: pp.plot.blocked, ground, gardener, where }
  return (
    <group userData={{ perf: 'piñatas' }}>
      {ready && life.residents.map((r) => (
        <Dweller
          key={r.id}
          id={r.id}
          kind={r.kind}
          sex={r.sex}
          role="resident"
          from={spawn.get(r.id) ?? where.get(r.id)}
          asleep={asleep}
          mood={life.mood(r, f ? allMet(DWELLERS[r.kind], f) : true)}
          selected={selected === r.id}
          onSelect={() => onSelect(r.id)}
          {...common}
        />
      ))}
      {v && life.visiting(now) && <Dweller key={`v${v.at}`} id={VISITOR} kind={v.kind} sex="hembra" role="visitor" onSelect={() => undefined} {...common} />}
      {game.leaving && (
        <Dweller
          key="leaving"
          id={VISITOR}
          kind={game.leaving.kind}
          sex="hembra"
          role="visitor"
          from={where.get(VISITOR)}
          leaving
          onSelect={() => undefined}
          onGone={() => void (game.leaving = null)}
          {...common}
        />
      )}
    </group>
  )
}
