// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the garden laid down from the save (or left as the preset), the pickups lying about the park (and
// the nopales' tunas), the comedero's maíz, the day clock running, and the gardener's hands (../mundo/feeding.ts), which
// sow and harvest in the garden. The tunas and the comedero follow the garden as it's edited. <FaunaGameLoop> moves the
// hands on, hands the game (the garden with it) to the Saver every frame (written every few seconds) and starts a new
// day when the clock passes midnight, refilling the comedero.
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import type { Card } from '../fauna/deck'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { FaunaSim } from '../fauna/sim'
import { PICK, SHAKE, SOW, THROW } from '../humano/pose'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { Feeding } from '../mundo/feeding'
import { takeItem } from '../mundo/items'
import type { P3 } from '../mundo/motion'
import { COMEDERO, Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import { type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'

/** the save's IndexedDB database */
export const SAVE_DB = 'pinata-partida'

export interface FaunaGame {
  sim: FaunaSim
  partida: Partida
  pickups: Pickups
  saver: Saver
  store: Store
  /** the gardener's hands: what's held, the buttons, the things flying */
  feeding: Feeding
  /** piñatas just caught, waiting for their card to fly (CardFlight takes them) */
  caught: { card: Card; at: P3 }[]
}

/** the comedero's maíz on the ground, where the gallos find it (the game takes it back off the ground with E) */
const fillComedero = (sim: FaunaSim, at: { x: number; z: number } | null, bites: number) => {
  sim.takeTagged('comedero')
  if (at && bites > 0) sim.place('maiz', at.x, at.z, bites, 'comedero')
}

const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1

/** loads the save and builds the game once `enabled`; null until then (and when off) */
export function useFaunaGame(o: {
  enabled: boolean
  brain: BrainKey
  park: ParkData
  ground: GroundMap
  world: GardenerWorld
  pp: ParkPlot
  clock: DayClock
  /** the garden clock (game hours), for sowing and harvesting */
  gardenClock: React.RefObject<number>
  bench: boolean
  gardener: GardenerState
}): FaunaGame | null {
  const { enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener } = o
  const [game, setGame] = useState<FaunaGame | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const store = browserStore(SAVE_DB)
    const saver = new Saver(store)
    const partida = new Partida()
    // water, woods under the tree shade, meadow elsewhere; nothing on paths or in the plot
    const habitat = (x: number, z: number): Habitat | null => {
      if (!ground.contains(x, z) || inField(x, z)) return null
      if (ground.sample(3, x, z) > 0.5) return 'agua'
      if (ground.sample(0, x, z) > 0.5) return null
      return ground.sample(2, x, z) > 0.5 ? 'bosque' : 'pradera'
    }
    // they walk where the gardener walks (trunks included), off the plot's pieces and out of its pond
    const walkable = (x: number, z: number) => world.walkable(x, z) && !pp.plot.blocked(x, z) && !(inPlot(x, z) && pp.field.at(x, z) < WATER + 0.05)
    let off = () => {}
    void partida.load(store).then(() => {
      if (!alive) return
      restoreGarden(pp, partida.garden)
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas })
      sim.population.restoreMemory(partida.remembered)
      sim.population.nextId = Math.max(sim.population.nextId, partida.nextId)
      sim.spend = (food) => takeItem(partida.bag, food)
      const pickups = new Pickups(
        {
          trees: park.trees,
          bounds: park.map,
          lawn: (x, z) => habitat(x, z) === 'pradera' && walkable(x, z),
          open: (x, z) => walkable(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5,
          extra: tunasOf(pp),
        },
        partida.day,
      )
      pickups.restore(partida.pickups)
      fillComedero(sim, comederoOf(pp), partida.comedero.left)
      const caught: FaunaGame['caught'] = []
      const feeding = new Feeding({
        sim,
        pickups,
        partida,
        gardener,
        // the plot's ground where it is, the park's elsewhere
        ground: (x, z) => (inField(x, z) ? pp.field.at(x, z) : world.ground(x, z)),
        comedero: comederoOf(pp),
        timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW },
        garden: { plot: pp.plot, now: () => gardenClock.current },
        onCatch: (card, at) => caught.push({ card, at }),
      })
      // an edited garden: the tunas follow the nopales, and the comedero's maíz (what's left of it) its comedero
      off = pp.plot.on(() => {
        pickups.setExtra(tunasOf(pp))
        const at = comederoOf(pp)
        const was = feeding.game.comedero
        if (at?.x === was?.x && at?.z === was?.z) return
        feeding.game.comedero = at
        fillComedero(sim, at, partida.comedero.left)
      })
      // the benchmark runs at noon
      if (!bench) {
        clock.set(partida.hours)
        clock.day = partida.day
        clock.run()
      }
      setGame({ sim, partida, pickups, saver, store, feeding, caught })
    }).catch((e) => console.error('the wild piñatas failed to load', e))
    const flush = () => void saver.flush().catch((e) => console.warn('save failed', e))
    addEventListener('pagehide', flush)
    return () => {
      alive = false
      removeEventListener('pagehide', flush)
      off()
      clock.run(0)
      flush()
      setGame(null)
    }
  }, [enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener])
  return game
}

/** every frame: the hands moved on, the game (and the garden) handed to the saver, and a new day (the comedero
 * refilled) when the clock has passed midnight */
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding } = game
    if (clock.day > partida.day) {
      partida.newDay(clock.day, pickups, sim)
      fillComedero(sim, feeding.game.comedero, COMEDERO)
    }
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim, garden: gardenSave(pp) })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
