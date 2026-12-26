// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks: the ground as one patch
// drawn at every quadtree node round the camera (terrain.tsx), its water and beaches painted by its own shader from the
// shore map (groundMaterial.ts), the sky and the mountains at their real bearings, and
// the perf panel (P). The sky and light are the game's time of day (../cielo: the sun by day, the moon by night, the
// mountains shaded with it), set from the panel bottom left (dayPanel.tsx) with the gardener's pace; ?bench=1 runs
// at noon unless ?time= says otherwise. T runs dusk or dawn, N switches the night look (photo / storybook). A click on
// the ground walks the gardener there; on a phone a joystick walks it instead (TouchFight.tsx).
// The finished landmarks (Horno 3) stand on their heroes' footprints (load.ts), near and far versions swapped by distance
// (../edificios/Landmark.tsx), lit at night; round each one a zone (../edificios/zone.ts) hands the gardener to Rapier's
// walker (stairs, rides, rails, Space jumps), whose physics loads only once the gardener first comes near.
// The garden at the park's origin (plot.tsx): with the game on (?fauna=1) it's the save's, and B near it edits it with
// the jardín's tools (the camera over the plot, the hands' keys off); its pots and crops grow on the game's days, and
// the piñatas living there (and the day's visitor) go about it (GardenLife.tsx); tapping one shows its details.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Cielo } from '../cielo/Cielo'
import { useDayClock } from '../cielo/clock'
import { CIELO, type NightLook } from '../cielo/uniforms'
import { Landmark } from '../edificios/Landmark'
import { ZoneDriver } from '../edificios/ZoneDriver'
import type { FxRig } from '../edificios/fx/patch'
import { LandmarkZone, ZONE_SHAPES } from '../edificios/zone'
import type { BrainKey } from '../fauna/brain'
import { Fauna } from '../fauna/Fauna'
import { FaunaPanel } from '../fauna/FaunaPanel'
import { DebugHandle, useHotkeys } from '../jardin/common'
import { ToolButtons, usePlotEditor } from '../jardin/editor'
import js from '../jardin/Jardin.module.css'
import { Follow, Gardener, newGardener, type World as GardenerWorld } from '../jardin/gardener'
import type { FlatKey } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { BlobShadows, ShadowMap, Resolution, defaultQuality, isPhone } from '../jardin/quality'
import { tileOf } from '../jardin/grid'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { Trunks } from '../mundo/collide'
import { spaceDoes } from '../mundo/guard'
import { Legs, PARK_PACE } from '../mundo/stamina'
import { type Outfit, loadOutfit } from '../vestidor/outfit'
import { ParkBench, ParkBenchResults, type ParkBenchRow } from './bench'
import { Buildings } from './buildings'
import { type Chunk, chunksOver } from './chunks'
import { DayPanel } from './dayPanel'
import type { HeroKey, ParkData } from './data/types'
import { DebugMap } from './DebugMap'
import { Edge } from './edge'
import { CardFlights } from './CardFlight'
import { CardsView } from './CardsView'
import { FaunaGameLoop, useFaunaGame } from './faunaGame'
import { GardenDwellers } from './GardenLife'
import { GuideMarks } from './GuideMark'
import { FlyCam } from './fly'
import { Hands } from './Hands'
import { TouchStick } from './TouchFight'
import { clickSecondFinger } from './press'
import type { Stick } from '../mundo/stick'
import { ParkGrass } from './parkGrass'
import { PickupsView } from './PickupsView'
import { PARK_TOOLS, PlotView, atGarden, useParkPlot } from './plot'
import { Portraits } from './Portraits'
import { type ParkGround as ParkGroundMaterial, type ParkGroundUniforms, parkGroundMaterial } from './groundMaterial'
import { BEACH, type GroundMap } from './groundMap'
import { type Height, type Normal, heightFn, normalFn, parkHeight } from './height'
import { useLevels } from './levels'
import { type Loaded, useLoaded } from './load'
import { NearPlane } from './nearPlane'
import { WorldPause } from './pacer'
import { DEFAULT_BULBS, type BulbKey } from './night/bulbs'
import { Lamps } from './night/Lamps'
import { LightPool } from './night/LightPool'
import { NocheFrame } from './night/NocheFrame'
import { StringBulbs } from './night/StringBulbs'
import { lampCircles, useParkLightMap, useParkLights } from './night/useParkNight'
import { A } from './looks/a'
import { B } from './looks/b'
import { C } from './looks/c'
import { LOOKS, type Look, type LookKey } from './looks/types'
import { Skyline } from './skyline'
import { SwipeCamera } from './swipe'
import { SprintButton, StaminaProbe, StaminaRing } from './stamina'
import { SwimWake } from './SwimWake'
import { ParkSun } from './sun'
import { BuildingShadows } from './sunShadows'
import { buildingsView } from './viewBlock'
import { Collar, Terrain } from './terrain'
import { bakeSwatches, bakeLog } from './swatches'
import { GARDENER_R, trunkCircles, trunkObstacle } from './trunks'
import type { KindLevels, TreeStyle } from './treeLevels'
import { type TreeLod, Trees } from './trees'
import s from './Park.module.css'
import { loadInfoOpen, saveInfoOpen } from './infoBox'

/** the ground's looks (?look=): A cantera, B cut paper, C inked (a few lines of GLSL each, so all three are bundled) */
const looks: Record<LookKey, Look> = { A, B, C }

/** the fog off (the panel's checkbox): pushed past the camera's far plane rather than taken off the scene, so no material
 *  recompiles and the water still reads the horizon from fogColor */
const NO_FOG = { fogNear: 1e6, fogFar: 2e6 }

/** a landmark zone's physics: Rapier and the walker, loaded when the gardener first comes near */
const ZoneWalk = lazy(() => import('../edificios/walk/ZoneWalk'))

export interface OrbitLike {
  enabled: boolean
  target: THREE.Vector3
  update: () => void
  minDistance: number
  maxDistance: number
}

/** antialiasing off on phones (pixels are what they run out of first), on elsewhere; ?aa=1 / ?aa=0 overrides */
function smoothEdges() {
  const aa = new URLSearchParams(location.search).get('aa')
  return aa === '1' ? true : aa === '0' ? false : !isPhone()
}

export function Park({
  flat,
  map,
  bench,
  trees = 'A',
  lod = 'impostors',
  time = 12,
  speed = 1,
  look = 'A',
  bulbs = DEFAULT_BULBS,
  fauna = false,
  brain = 'utility',
}: {
  flat: FlatKey
  map: boolean
  bench: boolean
  trees?: TreeStyle
  lod?: TreeLod
  /** the hour it starts at (noon by default, the bench included unless ?time= says otherwise) */
  time?: number
  /** the gardener's starting pace */
  speed?: number
  /** the ground's look (paths, plazas, avenues, water) */
  look?: LookKey
  /** the string lights on the trees at the Santa Lucía arrival at night (C: warm glowing crowns, B: multicolour lanterns) */
  bulbs?: BulbKey
  /** the wild piñatas and their debug panel */
  fauna?: boolean
  /** how they decide */
  brain?: BrainKey
}) {
  const loaded = useLoaded()
  if (typeof loaded === 'string') return <Loading step={loaded} />
  if (loaded instanceof Error) return <p className={s.loading}>El parque no cargó: {loaded.message}</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <Scene loaded={loaded} flat={flat} bench={bench} trees={trees} lod={lod} time={time} speed={speed} groundLook={look} bulbs={bulbs} fauna={fauna} brain={brain} />
}

/** the loading line: the step the load is on and the seconds since it started (a phone that stops says where) */
function Loading({ step }: { step: string }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <p className={s.loading}>
      Cargando el parque… {step} · {seconds} s
    </p>
  )
}

function Scene({
  loaded,
  flat,
  bench,
  trees,
  lod,
  time,
  speed,
  groundLook,
  bulbs,
  fauna,
  brain,
}: {
  loaded: Loaded
  flat: FlatKey
  bench: boolean
  trees: TreeStyle
  lod: TreeLod
  time: number
  speed: number
  groundLook: LookKey
  bulbs: BulbKey
  fauna: boolean
  brain: BrainKey
}) {
  const { park, ground, landmarks } = loaded
  const height = useMemo(() => parkHeight(ground, heightFn((x, z) => ground.shore(x, z), landmarks.flatMap((l) => l.pads))), [ground, landmarks])
  // the night's lights (./night): lamps along the paths, markers at the water, string-lit and uplit trees
  const night = useParkLights({ park, ground, height, landmarks })
  useParkLightMap(night, park.map, ground)
  const lamps = useMemo(() => lampCircles(night), [night])
  // the built full trees, for the string lights' bulbs (null till the impostors have built them)
  const [kinds, setKinds] = useState<KindLevels[] | null>(null)
  const zones = useMemo(() => {
    const circles = [...trunkCircles(park), ...lamps]
    return landmarks.flatMap((l) =>
      l.zones.map((zn) => {
        // the park's buildings standing in the circle (the city's round a landmark in the city ring), as the park draws
        // them (buildings.tsx), but the canopies, walked under, and the placed landmarks' heroes (in their own zones)
        const obstacles = park.buildings
          .filter((b) => b.kind !== 'canopy' && !(b.hero && landmarks.some((o) => o.hero === b.hero)) && b.ring.some(([x, z]) => Math.hypot(x - zn.centre[0], z - zn.centre[1]) < zn.radius + 12))
          .map((b) => {
            const y0 = Math.min(...b.ring.map(([x, z]) => height(x, z))) - 0.5
            return { ring: b.ring, y0, y1: y0 + b.height + 0.5 }
          })
        // and the trees' trunks in it (and just past it, where the walker still has the gardener as it leaves), solid as
        // they are outside, so it never walks the gardener into one and hands it back stuck there
        const shape = ZONE_SHAPES.get(zn.id)
        const past = (x: number, z: number) => (shape ? shape.outside(x, z) : Math.hypot(x - zn.centre[0], z - zn.centre[1]) - zn.radius)
        for (const c of circles) if (past(c.x, c.z) < 8) obstacles.push(trunkObstacle(c, height))
        return new LandmarkZone({ key: l.def.key, id: zn.id, origin: l.origin, centre: zn.centre, radius: zn.radius, ground: height, obstacles })
      }),
    )
  }, [landmarks, height, park, lamps])
  const normal = useMemo(() => normalFn(height), [height])
  const leaf = useMemo(() => parkGroundMaterial(flat, ground, looks[groundLook]), [flat, ground, groundLook])
  useEffect(() => () => leaf.dispose(), [leaf])
  const chunks = useMemo(() => chunksOver(park.bounds), [park])
  const pp = useParkPlot()
  const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1
  const groundAt = (x: number, z: number) => (inField(x, z) ? pp.field.at(x, z) : height(x, z))
  // (a landmark's zone is a wall until its walker is ready; the trees' trunks are solid)
  const trunks = useMemo(() => new Trunks([...trunkCircles(park), ...lamps]), [park, lamps])
  const world = useMemo<GardenerWorld>(
    () => {
      const clear = (x: number, z: number) => !zones.some((z0) => z0.blocks(x, z)) && !trunks.blocked(x, z, GARDENER_R)
      return {
        ground: height,
        walkable: (x, z) => ground.walkable(x, z) && clear(x, z),
        water: { open: (x, z) => ground.swimmable(x, z) && clear(x, z), into: (x, z) => (ground.swimmable(x, z) ? -ground.shore(x, z) : 0) },
      }
    },
    [height, ground, zones, trunks],
  )
  const [picked, setPicked] = useState<number | null>(null)
  // the piñata living in the garden whose details are open
  const [resident, setResident] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const [labels, setLabels] = useState(true)
  const bare = (x: number, z: number, chance: number) =>
    !ground.contains(x, z) ||
    ground.sample(0, x, z) > 0.4 ||
    ground.shore(x, z) < BEACH ||
    (ground.sample(2, x, z) > 0.6 && chance < 0.6) ||
    (inPlot(x, z) && (pp.field.at(x, z) < WATER + 0.05 || pp.field.dugAt(x, z) > 0.04 || !!pp.plot.cropAt(tileOf(x), tileOf(z)))) ||
    pp.plot.blocked(x, z) ||
    landmarks.some((l) => l.covers(x, z))
  const gardener = useMemo(() => {
    const g = newGardener()
    // facing Horno 3 across the park (it faces +x at yaw 0)
    g.yaw = Math.atan2(-park.horno3[1], park.horno3[0])
    return g
  }, [park])
  const [outfit] = useState<Outfit>(loadOutfit)
  const clock = useDayClock(time)
  // the garden's clock: game hours since the first day (the pots and crops grow on it)
  const gardenClock = useRef(time)
  // the wild piñatas' game (?fauna=1): the save, the simulation, the pickups, the garden, the running day
  const onLandmark = useCallback((x: number, z: number) => landmarks.some((l) => l.covers(x, z)), [landmarks])
  const inTrunk = useCallback((x: number, z: number) => trunks.blocked(x, z, GARDENER_R), [trunks])
  const game = useFaunaGame({ enabled: fauna, brain, park, ground, world, pp, clock, gardenClock, bench, gardener, onLandmark, inTrunk })
  const cardMark = useRef<HTMLDivElement>(null)
  const guideMark = useRef<HTMLDivElement>(null)
  // editing the garden (B near it, with the game on)
  const [edit, setEdit] = useState(false)
  const [pace, setPace] = useState(speed)
  // its legs: twice the jardín's pace (the park is big), and a sprint on stamina, on open ground and in the zones alike
  const legs = useMemo(() => new Legs(PARK_PACE), [])
  const staminaRing = useRef<HTMLDivElement>(null)
  const [fog, setFog] = useState(true)
  const [look, setLook] = useState<NightLook>('photo')
  // each zone's state (woken: its physics loads; the walker has the gardener), and each landmark's rig (its cabins glow)
  const [, redraw] = useState(0)
  useEffect(() => {
    const offs = zones.map((z) => z.on(() => redraw((n) => n + 1)))
    return () => offs.forEach((off) => off())
  }, [zones])
  const [rigs, setRigs] = useState<Record<string, FxRig | null>>({})
  const onRig = useMemo(() => Object.fromEntries(landmarks.map((l) => [l.id, (r: FxRig | null) => setRigs((m) => ({ ...m, [l.id]: r }))])), [landmarks])
  const placed = useMemo(() => landmarks.flatMap((l) => (l.hero ? [l.hero] : [])), [landmarks])
  // what keeps the camera out of the buildings: the ordinary ones by their plans, the landmarks by their zones' colliders
  const view = useMemo(() => {
    const plain = buildingsView(park.buildings, height, placed)
    return (from: THREE.Vector3, dir: THREE.Vector3, max: number) => zones.reduce((r, z) => z.viewReach(from, dir, r), plain(from, dir, max))
  }, [park, height, placed, zones])
  const [prompt, setPrompt] = useState('')
  const onPrompt = useCallback((t: string) => setPrompt(t), [])
  // (the prompt of an interior's spot the gardener stands at: ../edificios/interior)
  const [spotPrompt, setSpotPrompt] = useState('')
  const [fly, setFly] = useState(false)
  const [rows, setRows] = useState<ParkBenchRow[] | null>(null)
  const controls = useRef<OrbitLike | null>(null)
  // sculpting strokes ended: the grass and the shadows follow the ground once a stroke is done, not at every flush during it
  const strokes = useRef(0)
  const onStroke = useCallback(() => {
    if (pp.field.pending) pp.field.flush()
    strokes.current++
  }, [pp])
  const ed = usePlotEditor({ field: pp.field, plot: pp.plot, tools: PARK_TOOLS, active: edit, controls, now: () => gardenClock.current, onStroke })
  const toggleEdit = () => {
    if (!game || bench) return
    if (edit) return setEdit(false)
    if (atGarden(gardener.pos.x, gardener.pos.z)) {
      setFly(false)
      // a tap's goal from before would set off again on leaving the garden
      gardener.goal = null
      setEdit(true)
    } else game.feeding.say('Walk to your garden to edit it')
  }
  useHotkeys((k) => {
    if (menu) return
    if (k === 'b') return toggleEdit()
    // editing, the keys are the tools'
    if (edit) return ed.key(k)
    if (k === 't') void (clock.hours >= 6 && clock.hours < 17.5 ? clock.dusk() : clock.dawn())
    if (k === 'n') setLook((l) => (l === 'photo' ? 'storybook' : 'photo'))
    if (k === 'f') setFly((f) => !f)
  })
  const spaceDodges = useCallback(() => spaceDoes(game?.feeding.hand ?? null) === 'dodge', [game])
  const spaceTaken = useCallback(() => menu || gardener.water === 'swim' || spaceDodges(), [menu, gardener, spaceDodges])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.target instanceof HTMLInputElement || fly || edit || menu) return
      const dodges = spaceDodges()
      if (!dodges && zones.some((z) => z.inside)) return
      e.preventDefault()
      if (e.repeat || gardener.water === 'swim') return
      if (dodges) game!.dodge()
      else gardener.wantJump = true
    }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [fly, edit, menu, zones, gardener, game, spaceDodges])
  const phone = useMemo(isPhone, [])
  useEffect(() => clickSecondFinger(document), [])
  const tapWalks = !fly && !edit && !phone
  const onTap = (p: THREE.Vector3) => void (tapWalks && (gardener.goal = p))
  const onStick = useCallback((stick: Stick | null) => void (gardener.stick = stick), [gardener])
  const perf = usePerf()
  const quality = useMemo(defaultQuality, [])
  const where = useRef<HTMLParagraphElement>(null)
  const [info, setInfo] = useState(loadInfoOpen)
  const toggleInfo = () => {
    setInfo(!info)
    saveInfoOpen(!info)
  }
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __park: park, __gardener: gardener, __groundMap: ground })
  }, [park, gardener, ground])
  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows gl={{ antialias: smoothEdges() }} dpr={[1, quality.dpr]} performance={{ min: 0.5, debounce: 250 }} camera={{ position: [-6, 5, -2], fov: 45, near: 0.1, far: 4000 }}>
        <Cielo follow={gardener} time={clock} look={look} {...(fog ? {} : NO_FOG)} />
        <Skyline shade={CIELO.uniforms.uShade} />
        <World park={park} chunks={chunks} map={ground} height={height} normal={normal} material={leaf.ground} terrain={leaf.terrain} uniforms={leaf.uniforms} trees={trees} lod={lod} placed={placed} onTap={onTap} onKinds={setKinds} />
        {landmarks.map((l) => (
          <Landmark key={l.id} def={l.def} origin={l.origin} centres={l.centres} onRig={onRig[l.id]} gardener={gardener} onSpotPrompt={setSpotPrompt} />
        ))}
        {zones.map((z) => (
          <ZoneDriver key={z.id} zone={z} gardener={gardener} />
        ))}
        {zones.map((z) =>
          z.wake ? (
            <Suspense key={z.id} fallback={null}>
              <ZoneWalk zone={z} outfit={outfit} controls={controls} rig={rigs[z.key] ?? null} speed={pace} legs={legs} onPrompt={onPrompt} spaceTaken={spaceTaken} />
            </Suspense>
          ) : null,
        )}
        <SwatchBake leaf={leaf} />
        <ParkSun uniforms={leaf.uniforms} map={ground} />
        <NocheFrame />
        <Lamps lights={night} />
        <StringBulbs lights={night} park={park} height={height} kinds={kinds} look={bulbs} />
        {!isPhone() && <LightPool lights={night} focus={gardener} />}
        <BuildingShadows />
        <NearPlane park={park} landmarks={landmarks} />
        <GardenClock clock={clock} out={gardenClock} />
        <PlotView pp={pp} material={leaf.ground} clock={gardenClock} onTap={onTap} edit={edit ? ed : null} />
        <ParkGrass focus={gardener.pos} groundAt={groundAt} bare={bare} version={() => strokes.current + pp.plot.version * 1e6} />
        <group userData={{ perf: 'piñatas' }}>
          <Gardener state={gardener} field={pp.field} blocked={pp.plot.blocked} active={!fly && !bench && !edit} outfit={outfit} world={world} speed={pace} legs={legs} jump />
        </group>
        <SwimWake gardener={gardener} metresIntoWater={world.water!.into} />
        {game && <Fauna sim={game.sim} gardener={gardener} ground={groundAt} walkable={(x, z) => world.walkable(x, z) && !pp.plot.blocked(x, z) && !(inPlot(x, z) && pp.field.at(x, z) < WATER + 0.04)} selected={picked} onSelect={setPicked} labels={labels} />}
        {game && <FaunaGameLoop game={game} clock={clock} pp={pp} />}
        {game && <GardenDwellers game={game} pp={pp} gardener={gardener} clock={clock} ground={height} selected={resident} onSelect={(id) => (id === null || !edit) && setResident(id)} />}
        {game && <PickupsView game={game} gardener={gardener} ground={groundAt} />}
        {game && <CardFlights game={game} gardener={gardener} />}
        {game && <CardsView game={game} gardener={gardener} ground={groundAt} mark={cardMark} />}
        {game && <GuideMarks game={game} gardener={gardener} ground={groundAt} mark={guideMark} />}
        {game && <Portraits deck={game.partida.deck} />}
        <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} enableDamping dampingFactor={0.15} />
        <SwipeCamera />
        {fly ? <FlyCam controls={controls} gardener={gardener} /> : <Follow state={gardener} explore={!edit} controls={controls as never} view={view} />}
        {bench && !rows && <ParkBench park={park} gardener={gardener} controls={controls} setFly={setFly} onDone={setRows} />}
        <Where gardener={gardener} park={park} out={where} />
        {!fly && !bench && <StaminaProbe legs={legs} gardener={gardener} out={staminaRing} />}
        <Resolution max={quality.dpr} />
        <WorldPause paused={menu} />
        {/* redrawn when the garden changes, and each game hour while its plants grow */}
        <ShadowMap enabled stamp={() => [pp.plot.version, strokes.current, Math.floor(gardenClock.current)]} live={() => false} />
        <BlobShadows field={pp.field} ground={groundAt} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud} data-open={info || undefined}>
        <div className={s.title}>
          <button type="button" className={s.toggle} aria-expanded={info} aria-label="Park info" title="Park info" onMouseDown={(e) => e.preventDefault()} onClick={toggleInfo}>
            {info ? '×' : 'ⓘ'}
          </button>
          <strong>{info ? 'Parque Fundidora · escala real' : 'Parque Fundidora'}</strong>
        </div>
        {info && (
          <>
          <p className={s.hint}>{fly ? 'Flying: WASD glides (shift: faster) · drag or two-finger swipe: orbit · F: back to the gardener' : phone ? 'The joystick walks (push to the rim to sprint) · drag to turn the camera · pinch to zoom' : 'Click the ground or WASD to walk (shift sprints till it tires) · Drag or swipe with two fingers to turn · Pinch or wheel to zoom · Space jumps (with the bat: dodges) · walk into the water to swim · F: fly over the park · P: perf'}</p>
          <p className={s.hint}>{trees === 'A' ? 'Trees: crepe fringe (A) · ?trees=C for crepe pompoms' : 'Trees: crepe pompoms (C) · ?trees=A for crepe fringe'}</p>
          <p className={s.hint}>{lod === 'impostors' ? 'Far trees: impostors · ?lod=meshes for the old mesh levels' : 'Far trees: mesh levels · ?lod=impostors for impostors'}</p>
          <p className={s.hint}>
            Ground look: {groundLook} · {LOOKS.filter((k) => k !== groundLook).map((k) => `?look=${k}`).join(', ')}
          </p>
          <p className={s.hint}>?time=18.5 starts at that hour · ?speed=2 the gardener's pace</p>
          <p className={s.hint}>?bulbs=B the multicolour lanterns on the string-lit trees (C, the warm glowing crowns, by default)</p>
          <p className={s.hint}>T: dusk / dawn · N: night look ({look === 'photo' ? 'photo' : 'storybook'})</p>
          </>
        )}
        {zones.some((z) => z.inside) && <p className={s.hint}>At {landmarks.find((l) => zones.find((z) => z.inside)?.key === l.def.key)?.def.name}: Space at a cabin rides in</p>}
        {prompt && zones.some((z) => z.inside) && <p className={s.where}>{prompt}</p>}
        {spotPrompt && <p className={s.where}>{spotPrompt}</p>}
        {info && <p className={s.where} ref={where} />}
      </div>
      {game && !bench && !edit && !fly && !menu && (
        <div ref={cardMark} className={s.cardMark} hidden aria-hidden>
          <span>🃏</span>
          <span className={s.cardArrow} />
        </div>
      )}
      {game && !bench && !edit && !fly && !menu && (
        <div ref={guideMark} className={s.guideMark} hidden aria-hidden>
          <span />
          <span className={s.guideArrow} />
        </div>
      )}
      {!bench && <DayPanel clock={clock} speed={pace} onSpeed={setPace} fog={fog} onFog={setFog} />}
      {!fly && !bench && <StaminaRing out={staminaRing} />}
      {!fly && !bench && !edit && <SprintButton legs={legs} />}
      {!fly && !bench && !edit && <TouchStick onStick={onStick} />}
      <PerfPanel perf={perf} startOpen={!phone || bench} />
      {game && !bench && !edit && <Hands game={game} resident={resident} onResident={setResident} onMenu={setMenu} />}
      {game && !bench && (
        <div className={js.bar} role="toolbar" aria-label="Garden">
          <button type="button" className={js.slot} data-mode onClick={toggleEdit}>
            <span className={js.swatch}>{edit ? '🚶' : '✎'}</span>
            {edit ? 'Explorar' : 'Editar jardín'}
            <span className={js.key}>B</span>
          </button>
          {edit && <ToolButtons ed={ed} />}
        </div>
      )}
      {game && !bench && <FaunaPanel sim={game.sim} game={{ partida: game.partida, store: game.store, saver: game.saver, clock }} selected={picked} onSelect={setPicked} labels={labels} onLabels={setLabels} />}
      {rows && <ParkBenchResults rows={rows} />}
    </div>
  )
}

/** the garden's clock kept up with the day's: game hours since the first day */
function GardenClock({ clock, out }: { clock: { day: number; hours: number }; out: React.RefObject<number> }) {
  useFrame(() => void (out.current = clock.day * 24 + clock.hours))
  return null
}

/** the ground's far swatches, photographed from the chosen look after the first paint (swatches.ts), a surface a frame */
function SwatchBake({ leaf }: { leaf: ParkGroundMaterial }) {
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    let alive = true
    let tex: THREE.DataArrayTexture | null = null
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        void bakeSwatches(gl, leaf.bake, leaf.setSurface, () => alive).then((t) => {
          if (!t) return
          if (!alive) return t.dispose()
          tex = t
          leaf.setSwatches(t)
          if (import.meta.env.DEV) Object.assign(window, { __swatches: t, __swatchLog: bakeLog, __parkGround: leaf })
        }),
      ),
    )
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      leaf.setSwatches(null)
      tex?.dispose()
    }
  }, [gl, leaf])
  return null
}

/** where the gardener is, in metres from Horno 3 (the research's frame), twice a second */
function Where({ gardener, park, out }: { gardener: { pos: THREE.Vector3 }; park: ParkData; out: React.RefObject<HTMLParagraphElement | null> }) {
  const since = useRef(0)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.5 || !out.current) return
    since.current = 0
    const e = gardener.pos.x - park.horno3[0]
    const n = park.horno3[1] - gardener.pos.z
    out.current.textContent = `${Math.abs(e).toFixed(0)} m ${e >= 0 ? 'E' : 'W'} · ${Math.abs(n).toFixed(0)} m ${n >= 0 ? 'N' : 'S'} of Horno 3`
  })
  return null
}

function World({
  park,
  chunks,
  map,
  height,
  normal,
  material,
  terrain,
  uniforms,
  trees,
  lod,
  placed,
  onTap,
  onKinds,
}: {
  park: ParkData
  chunks: Chunk[]
  map: GroundMap
  height: Height
  normal: Normal
  material: THREE.Material
  terrain: THREE.Material
  uniforms: ParkGroundUniforms
  trees: TreeStyle
  lod: TreeLod
  placed: readonly HeroKey[]
  onTap: (p: THREE.Vector3) => void
  onKinds: (kinds: KindLevels[]) => void
}) {
  const levels = useLevels(chunks)
  return (
    <>
      <Collar height={height} normal={normal} material={material} onTap={onTap} />
      <Terrain map={map} material={terrain} uniforms={uniforms} bounds={park.bounds} onTap={onTap} />
      <Buildings park={park} height={height} placed={placed} />
      <Trees park={park} levels={levels} height={height} style={trees} lod={lod} onCasters={(l) => map.setCasters(l)} onKinds={onKinds} />
      <Edge park={park} height={height} />
    </>
  )
}
