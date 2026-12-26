// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the garden laid down from the save (or left as the preset), the pickups lying about the park (and
// the nopales' tunas), the comedero's maíz, the day clock running, and the gardener's hands (../mundo/feeding.ts), which
// sow and harvest in the garden, and the piñatas living there (../mundo/dwellers.ts: residents, and the visitor a day).
// The tunas and the comedero follow the garden as it's edited. <FaunaGameLoop> moves the hands on, reads the garden's
// facts twice a second, lets the visitor move in once it has what it wants, hands the game (the garden and its life with
// it) to the Saver every frame (written every few seconds) and starts a new day when the clock passes midnight: the
// residents eat from what the garden holds and are counted happy or not (those unhappy too long leave), a visitor may
// be on its way, and the comedero is refilled. Levels (../mundo/levels.ts): the gardener earns experience by harvest,
// taming, catching, a visitor moving in and each happy resident's day, and each level lets one more garden kind come;
// a wild piñata's level comes from how far from the garden it lives and the gardener's level. By day a ripe crop lies out
// for the wild piñatas that eat it (../mundo/raid.ts). The bat (../mundo/fight.ts, part 3): swung by FightView, its
// strikes and the candy they spill drawn by FightFx; hurt piñatas heal over a game day; a timid resident wants cover.
// The gallo attacks the gardener (../fauna/moves.ts). A hit takes hearts (../mundo/guard.ts) and pushes the gardener back.
// FaunaGame.dodge starts a dodge. The maximum hearts increase with the level, and hearts come back with the game hours.
// With no hearts, the gardener faints and wakes at the garden one game hour later with all hearts.
import { useEffect, useRef, useState } from 'react'
import type { Struck } from '../mundo/fight'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DayClock } from '../cielo/clock'
import type { Card } from '../fauna/deck'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { PINATAS, type PinataKey } from '../fauna/pinatas'
import { rng } from '../fauna/rng'
import { FaunaSim } from '../fauna/sim'
import { DASH, EAT, PICK, SHAKE, SOW, STAGGER, THROW } from '../humano/pose'
import { type Facts, readGarden } from '../jardin/facts'
import { type GardenerState, START, type World as GardenerWorld } from '../jardin/gardener'
import { DWELLERS, allMet } from '../jardin/species'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { GardenLife, gardenPantry, moveInCard, sendAway, timid } from '../mundo/dwellers'
import { GOLPES, type Golpe } from '../mundo/bat'
import { Fight } from '../mundo/fight'
import { DODGE, attacksOn, heartsFor } from '../mundo/guard'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
import { Feeding } from '../mundo/feeding'
import { takeItem } from '../mundo/items'
import type { P3 } from '../mundo/motion'
import { COMEDERO, Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { reachable } from '../mundo/reach'
import { PARK_PACE } from '../mundo/stamina'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import { FightFx } from './FightFx'
import { FightView } from './FightView'
import type { GroundMap } from './groundMap'
import { POT_GROW_H, type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'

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
  /** the piñatas living in the garden, and the day's visitor */
  life: GardenLife
  /** what the garden is like, read twice a second (null until first read) */
  facts: { current: Facts | null }
  /** where each piñata in the garden is (by its card's id; the visitor as VISITOR), kept by the views */
  where: Map<number, THREE.Vector3>
  /** where a card just sent to the garden steps out (the gardener's feet), by its id */
  spawn: Map<number, THREE.Vector3>
  /** the visitor on its way out (its time up, or no room for it; `at` names its visit), until it's gone over the edge */
  leaving: { kind: PinataKey; at: number } | null
  /** the ripe crop lying out for the wild piñatas */
  raids: Raids
  /** earns experience for a deed (said on the chip when a level is reached) */
  xp: (why: XpWhy, times?: number) => void
  /** the gardener asked for the way to the garden (GuideMark) */
  guide: boolean
  /** the piñata just released, marked for `left` seconds */
  locate: { id: number; left: number } | null
  /** the last catch or release, for the notice at the top (`n` counts them) */
  news: { kind: 'caught' | 'released'; id: number; n: number } | null
  /** the gardener (FightView swings its bat and reads the bat in its hand) */
  gardener: GardenerState
  /** the bat, the candy lying about, and what a strike does */
  fight: Fight
  /** the bat's look (?golpe=A|B|C) */
  golpe: Golpe
  /** strikes landed, waiting for FightFx to show them (where the bat met, and when) */
  fx: (Struck & { y: number; t: number })[]
  /** a press of the swing button: with the bat in hand, it swings */
  swing: () => void
  /** starts a dodge in the direction that the gardener faces, if the dodge is ready */
  dodge: () => void
}

/** the position in the garden where the gardener wakes after a faint */
export const WAKE = START
/** the height above the ground (m) where no hit lands, for example in a cabin or on a deck */
const OUT_OF_REACH = 1.5

/** a timid resident's extra want: cover, a tree or a nopal in the garden (decision 103) */
export const hasCover = (f: Facts) => f.count.arbol + f.count.nopal + f.count.nopalLiso > 0
/** whether a resident has everything it wants: its kind's wants, and cover if its card is timid */
export const residentMet = (game: Pick<FaunaGame, 'partida'>, r: { id: number; kind: PinataKey }, f: Facts) => {
  const card = game.partida.deck.find((c) => c.id === r.id)
  return allMet(DWELLERS[r.kind], f) && (!card || !timid(card) || hasCover(f))
}

/** what's said when a wild piñata eats a crop */
const RAIDED: Partial<Record<string, string>> = { zanahoria: '¡Un conejo se come tus zanahorias!', maiz: '¡Un gallo se come tu maíz!' }

/** the visitor's id in `where` */
export const VISITOR = -1
/** the burro the jardín's tortuga wants far from the water; the park has none, so it's always far */
const NO_BURRO = { x: 1e6, z: 1e6 }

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
  onLandmark: (x: number, z: number) => boolean
  inTrunk: (x: number, z: number) => boolean
  world: GardenerWorld
  pp: ParkPlot
  clock: DayClock
  /** the garden clock (game hours), for sowing and harvesting */
  gardenClock: React.RefObject<number>
  bench: boolean
  gardener: GardenerState
}): FaunaGame | null {
  const { enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener, onLandmark, inTrunk } = o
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
      const life = new GardenLife()
      life.load((partida.garden as { life?: unknown } | null)?.life)
      // a resident whose card isn't in the deck can't be folded back or sent away properly
      life.keepOnly(new Set(partida.deck.map((c) => c.id)))
      const where = new Map<number, THREE.Vector3>()
      // a wild piñata's level: by how far from the garden its home is, and the gardener's level (decision 80)
      const levelAt = (home: { x: number; z: number }, r: () => number) => wildLevel(Math.hypot(home.x, home.z), partida.progress.level, r)
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas, levelAt, pace: PARK_PACE })
      sim.population.restoreMemory(partida.remembered)
      sim.population.nextId = Math.max(sim.population.nextId, partida.nextId)
      sim.spend = (food) => takeItem(partida.bag, food)
      const onFoot = reachable((x, z) => ground.walkable(x, z) && !onLandmark(x, z), park.map, { x: 0, z: 0 })
      const offWalls = (x: number, z: number) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dz]) => !onLandmark(x + dx!, z + dz!))
      const PATH_NEAR = 4
      const pickups = new Pickups(
        {
          trees: park.trees,
          bounds: park.map,
          lawn: (x, z) => habitat(x, z) === 'pradera' && walkable(x, z),
          open: (x, z) => walkable(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5,
          cardGround: (x, z) => onFoot(x, z) && offWalls(x, z) && !inTrunk(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5,
          nearPath: (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => ground.sample(0, x + Math.cos((i * Math.PI) / 4) * PATH_NEAR, z + Math.sin((i * Math.PI) / 4) * PATH_NEAR) >= 0.5),
          extra: tunasOf(pp),
        },
        partida.day,
      )
      pickups.restore(partida.pickups)
      fillComedero(sim, comederoOf(pp), partida.comedero.left)
      const caught: FaunaGame['caught'] = []
      let tell: (kind: 'caught', id: number) => void = () => {}
      // experience: the level reached, and the garden kind it lets come, said on the chip
      let say: (text: string) => void = () => {}
      const xp = (why: XpWhy, times = 1) => {
        const up = partida.progress.gain(why, times)
        if (up) say(`Nivel ${up.level}${up.kind ? ` — ${PINATAS[up.kind].names.macho.toLowerCase()} puede visitar tu jardín` : ''}`)
      }
      sim.onTame = () => xp('tame')
      sim.attacks = attacksOn(matchMedia('(pointer: coarse)').matches)
      const golpe = GOLPES.find((g) => g === new URLSearchParams(location.search).get('golpe')?.toUpperCase()) ?? 'A'
      const feeding = new Feeding({
        sim,
        pickups,
        partida,
        gardener,
        // the plot's ground where it is, the park's elsewhere
        ground: (x, z) => (inField(x, z) ? pp.field.at(x, z) : world.ground(x, z)),
        comedero: comederoOf(pp),
        timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW, eat: EAT },
        eating: { clip: `eat${golpe}`, full: () => fight.guard.hearts >= fight.guard.max, eat: (food) => fight.guard.eat(food) },
        garden: { plot: pp.plot, now: () => gardenClock.current },
        residents: {
          near: () => life.residents.flatMap((r) => {
            const p = where.get(r.id)
            return p ? [{ id: r.id, x: p.x, z: p.z }] : []
          }),
          fold: (id) => !!life.fold(id),
        },
        onCatch: (card, at) => {
          caught.push({ card, at })
          tell('caught', card.id)
        },
        dropQueuedSwing: () => fight.bat.dropQueuedPress(),
        xp,
      })
      say = (text) => feeding.say(text)
      tell = (kind, id) => void (made.news = { kind, id, n: (made.news?.n ?? 0) + 1 })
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
      const fight = new Fight({
        sim,
        partida,
        life,
        where: (id) => where.get(id ?? VISITOR) ?? null,
        // hit, the visitor turns round and walks out from where it stands
        shoo: () => {
          const v = life.visit
          if (!v) return
          made.leaving = { kind: v.kind, at: v.at }
          life.visit = null
        },
        walkable,
        say: (text) => feeding.say(text),
        xp,
        r: rng(partida.day * 101 + 7),
        hand: () => feeding.hand,
        letGo: () => feeding.sync(),
        pickups,
      })
      const swing = () => {
        // (the gardener busy with the bat's own swing: the press is the bat's to remember)
        if (feeding.hand === 'bate' && !feeding.kept && (!feeding.busy || fight.bat.phase !== 'rest')) fight.bat.press()
      }
      sim.onStrike = (s) => {
        const { x, y, z } = gardener.pos
        if (y - feeding.game.ground(x, z) > OUT_OF_REACH) return
        const r = fight.struck(s, { x, z })
        if (r.what === 'safe') return
        feeding.interrupt()
        fight.bat.cancel()
        if (r.knock) gardener.shove = { ...r.knock, t: 0, dur: 0.2 }
        gardener.act = r.what === 'faint' ? { clip: `faint${golpe}`, t: 0, dur: null } : { clip: `stagger${golpe}`, t: 0, dur: STAGGER.end }
      }
      const dodge = () => {
        if (feeding.swimming || !fight.dodge()) return
        feeding.interrupt()
        gardener.shove = { x: Math.cos(gardener.yaw) * DODGE.dist, z: -Math.sin(gardener.yaw) * DODGE.dist, t: 0, dur: DODGE.dur }
        gardener.act = { clip: `dodge${golpe}`, t: 0, dur: DASH.end }
      }
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null, guide: false, locate: null, news: null, raids: new Raids(), xp, gardener, fight, golpe, fx: [], swing, dodge }
      // a handle for checking the game from the console (dev only)
      if (import.meta.env.DEV) Object.assign(window, { __game: made })
      setGame(made)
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
  }, [enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener, onLandmark, inTrunk])
  return game
}

/** the garden's facts now (the park's pots bloom in a game day; its crops count; who lives there) */
export function readParkGarden(game: FaunaGame, pp: ParkPlot, now: number): Facts {
  return readGarden(pp.field, pp.plot.pieces, now, NO_BURRO, new Set(game.life.residents.map((r) => r.kind)), { grow: POT_GROW_H, crops: pp.plot.crops })
}

/**
 * Every frame: the hands moved on; twice a second the garden's facts read and the visitor given its chance to move in
 * (a new card, rolled for it); the game (and the garden and its life) handed to the saver; and when the clock has
 * passed midnight, a new day: the residents eat and are counted (the leavers' cards come back blank, the caught ones
 * wild again), the day's visitor chosen, then the day turned over (the comedero refilled). What happens is said on the
 * hands' chip.
 */
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  const since = useRef(1)
  const hour = useRef<number | null>(null)
  const savedAt = useRef(performance.now())
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding, life, facts, fight, gardener } = game
    const now = clock.day * 24 + clock.hours
    // hurt piñatas heal over a game day (decision 118)
    if (hour.current !== null && now > hour.current) {
      sim.heal((now - hour.current) / 24)
      fight.byTheHour(now - hour.current)
    }
    hour.current = now
    fight.guard.setMax(heartsFor(partida.progress.level))
    if (fight.fainting(Math.min(dt, 0.1))) {
      gardener.pos.set(WAKE.x, feeding.game.ground(WAKE.x, WAKE.z), WAKE.z)
      gardener.act = undefined
      gardener.shove = null
      gardener.goal = null
      clock.advance(1)
      fight.wake()
    }
    partida.hearts = fight.guard.hearts < fight.guard.max ? fight.guard.hearts : null
    since.current += dt
    if (since.current > 0.5 || !facts.current) {
      since.current = 0
      const f = (facts.current = readParkGarden(game, pp, now))
      const v = life.visit
      // a leaver from an earlier visit that's still walking out when another visit has come: it's gone
      if (game.leaving && v && game.leaving.at !== v.at) game.leaving = null
      const moving = v ? life.tick(now, allMet(DWELLERS[v.kind], f)) : null
      if (v && moving === 'moveIn') {
        const at = game.where.get(VISITOR) ?? new THREE.Vector3()
        const card = moveInCard(v.kind, sim.population.nextId++, rng(now * 7919), clock.day, at)
        if (life.moveIn(card)) {
          partida.deck.push(card)
          game.spawn.set(card.id, at.clone())
          feeding.say(`¡${card.name} se mudó a tu jardín!`)
          game.xp('moveIn')
        } else {
          // on its way out if it was drawn; if not, it's just gone
          if (game.where.has(VISITOR)) game.leaving = { kind: v.kind, at: v.at }
          feeding.say(`${PINATAS[v.kind].name}: no hay lugar en el jardín`)
        }
      } else if (v && moving === 'leave' && game.where.has(VISITOR)) game.leaving = { kind: v.kind, at: v.at }
    }
    if (clock.day > partida.day) {
      const f = facts.current ?? readParkGarden(game, pp, now)
      const r = life.dawn(clock.day, {
        pantry: gardenPantry({ sim, plot: pp.plot, now, inPlot, blooms: f.blooms, pond: f.pond }),
        met: (x) => residentMet(game, x, f),
        notices: (k) => DWELLERS[k].notices(f),
        unlocked: (k) => unlocked(partida.progress.level).includes(k),
      })
      for (const x of r.left) sendAway(x, { deck: partida.deck, bag: partida.bag, remember: (m) => sim.population.memory.set(m.id, m) })
      const named = (list: { kind: PinataKey }[]) => list.map((x) => PINATAS[x.kind].name).join(', ')
      const said = [r.left.length && `Se fue del jardín: ${named(r.left)}`, r.warned.length && `Mañana se va si no consigue lo que quiere: ${named(r.warned)}`].filter(Boolean)
      if (said.length) feeding.say(said.join('; '))
      if (r.happy.length) game.xp('happyDay', r.happy.length)
      partida.newDay(clock.day, pickups, sim)
      // the day's clearing of the ground took the raid's food with it: that isn't a raid eating it
      game.raids.clear()
      fillComedero(sim, feeding.game.comedero, COMEDERO)
    }
    // by day, a ripe crop out for the wild piñatas; one eaten is said
    const eaten = game.raids.sync(sim, pp.plot, now, clock.hours)
    if (eaten && RAIDERS[eaten.kind]) feeding.say(RAIDED[eaten.kind] ?? '')
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim, garden: { ...gardenSave(pp), life: life.toJSON() } })
    const wall = performance.now()
    void saver.tick((wall - savedAt.current) / 1000)?.catch((e) => console.warn('save failed', e))
    savedAt.current = wall
  })
  return (
    <>
      <FightView game={game} />
      <FightFx game={game} />
    </>
  )
}
