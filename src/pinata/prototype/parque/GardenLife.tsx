// PROTOTYPE — the piñatas living in the park's garden, and its visitor, drawn (docs/pinata-logic-and-behaviour.md,
// decisions 62, 75, 79 and 83): a Dweller (../jardin/Dweller.tsx) for each resident (asleep from dusk to morning, its
// mood over it) and one for the visitor from its arrival until it moves in or is gone (its wants over it). The visitor
// is ONE Dweller, keyed by its visit: when its time is up (or there's no room) the same walker is told to leave and
// heads back out from where it stands, so there's no hand-off through `where`. Redrawn four times a second, as the
// game's life changes. Everything is first drawn a frame after this mounts: drawn in the same render that starts the
// game, a save with a resident gave three console errors on every load (drei's <Html> unmounting a root during React's
// render). A selected resident that's gone (folded back, left) is let go.
import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import { PINATAS, type PinataKey } from '../fauna/pinatas'
import { Dweller } from '../jardin/Dweller'
import type { GardenerState } from '../jardin/gardener'
import { asleepAt } from '../mundo/dwellers'
import { type FaunaGame, VISITOR, residentMet } from './faunaGame'
import type { ParkPlot } from './plot'

/** dev only: `?dwellers=monarca,cerdo,ajolote,tortuga` lets those kinds live in the garden (not saved), for the LOD shots
 * (scripts/pinata/lod-shots.mjs): only the conejo, gallo and venado are wild, the rest come from a saved garden */
const extraKinds = (): PinataKey[] =>
  import.meta.env.DEV && typeof window !== 'undefined'
    ? (new URLSearchParams(window.location.search).get('dwellers')?.split(',') ?? []).filter((k): k is PinataKey => k in PINATAS)
    : []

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
  onSelect: (id: number | null) => void
}) {
  const [, redraw] = useState(0)
  const [ready, setReady] = useState(false)
  useFrame(() => void (!ready && setReady(true)))
  const sel = useRef({ selected, onSelect, life: game.life })
  sel.current = { selected, onSelect, life: game.life }
  useEffect(() => {
    const id = setInterval(() => {
      const c = sel.current
      if (c.selected !== null && !c.life.has(c.selected)) c.onSelect(null)
      redraw((n) => n + 1)
    }, 250)
    return () => clearInterval(id)
  }, [])
  const { life, facts, where, spawn } = game
  const f = facts.current
  const now = clock.day * 24 + clock.hours
  const asleep = asleepAt(clock.hours)
  const v = life.visit
  // the visitor drawn: one that's arrived (its hour may be up a moment before the game says so: still here), or the
  // one on its way out (the game's `leaving`, which names its visit)
  const here = v && now >= v.at ? { kind: v.kind, at: v.at, leaving: false } : game.leaving ? { ...game.leaving, leaving: true } : null
  const common = { facts, field: pp.field, blocked: pp.plot.blocked, ground, gardener, where }
  return (
    <group userData={{ perf: 'piñatas' }}>
      {ready &&
        life.residents.map((r) => (
          <Dweller
            key={r.id}
            id={r.id}
            kind={r.kind}
            sex={r.sex}
            role="resident"
            from={spawn.get(r.id) ?? where.get(r.id)}
            asleep={asleep}
            mood={life.mood(r, f ? residentMet(game, r, f) : true)}
            selected={selected === r.id}
            onSelect={() => onSelect(r.id)}
            {...common}
          />
        ))}
      {ready &&
        // (ids from -100: -1 is VISITOR, and a dev dweller sharing it would overwrite the visitor's place in `where`)
        extraKinds().map((kind, i) => <Dweller key={`dev-${kind}`} id={-100 - i} kind={kind} sex="hembra" role="resident" onSelect={() => undefined} {...common} />)}
      {ready && here && (
        <Dweller
          key={`v${here.at}`}
          id={VISITOR}
          kind={here.kind}
          sex="hembra"
          role="visitor"
          leaving={here.leaving}
          onSelect={() => undefined}
          onGone={() => void (game.leaving = null)}
          {...common}
        />
      )}
    </group>
  )
}
