// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks: the ground in chunks at
// three levels of detail, the sky and the mountains at their real bearings, and the perf panel (P). The sky and light are
// the game's time of day (../cielo: the sun by day, the moon by night, the mountains shaded with it), set from the panel
// bottom left (dayPanel.tsx) with the gardener's pace; ?bench=1 always runs at noon.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Cielo } from '../cielo/Cielo'
import { useDayClock } from '../cielo/clock'
import { CIELO } from '../cielo/uniforms'
import { DebugHandle, useHotkeys } from '../jardin/common'
import { Follow, Gardener, newGardener, type World as GardenerWorld } from '../jardin/gardener'
import type { FlatKey } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { BlobShadows, ShadowMap, Resolution, defaultQuality, isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { type Outfit, loadOutfit } from '../vestidor/outfit'
import { ParkBench, ParkBenchResults, type ParkBenchRow } from './bench'
import { Buildings } from './buildings'
import { type Chunk, chunksOver } from './chunks'
import { DayPanel } from './dayPanel'
import type { ParkData } from './data/types'
import { DebugMap } from './DebugMap'
import { Edge } from './edge'
import { FlyCam } from './fly'
import { ParkGrass } from './parkGrass'
import { PresetPlot, usePresetPlot } from './plot'
import { ParkGround } from './ground'
import { parkGroundMaterial } from './groundMaterial'
import { type Height, type Normal, heightFn, normalFn } from './height'
import { useLevels } from './levels'
import { type Loaded, useLoaded } from './load'
import { Skyline } from './skyline'
import type { TreeStyle } from './treeLevels'
import { type TreeLod, Trees } from './trees'
import { ParkWater } from './water'
import s from './Park.module.css'

export interface OrbitLike {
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
}: {
  flat: FlatKey
  map: boolean
  bench: boolean
  trees?: TreeStyle
  lod?: TreeLod
  /** the hour it starts at (noon by default; the bench always runs at noon) */
  time?: number
  /** the gardener's starting pace */
  speed?: number
}) {
  const loaded = useLoaded()
  if (!loaded) return <p className={s.loading}>Cargando el parque…</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <Scene loaded={loaded} flat={flat} bench={bench} trees={trees} lod={lod} time={bench ? 12 : time} speed={speed} />
}

function Scene({ loaded, flat, bench, trees, lod, time, speed }: { loaded: Loaded; flat: FlatKey; bench: boolean; trees: TreeStyle; lod: TreeLod; time: number; speed: number }) {
  const { park, ground } = loaded
  const height = useMemo(() => heightFn((x, z) => ground.sample(3, x, z)), [ground])
  const normal = useMemo(() => normalFn(height), [height])
  const leaf = useMemo(() => parkGroundMaterial(flat, ground), [flat, ground])
  const chunks = useMemo(() => chunksOver(park.bounds), [park])
  const plot = usePresetPlot()
  const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1
  const groundAt = (x: number, z: number) => (inField(x, z) ? plot.field.at(x, z) : height(x, z))
  const world = useMemo<GardenerWorld>(() => ({ ground: height, walkable: (x, z) => ground.walkable(x, z) }), [height, ground])
  const bare = (x: number, z: number, chance: number) =>
    !ground.contains(x, z) ||
    ground.sample(0, x, z) > 0.4 ||
    ground.sample(3, x, z) > 0.1 ||
    (ground.sample(2, x, z) > 0.6 && chance < 0.6) ||
    (inPlot(x, z) && (plot.field.at(x, z) < WATER + 0.05 || plot.field.dugAt(x, z) > 0.04)) ||
    plot.blocked(x, z)
  const gardener = useMemo(() => {
    const g = newGardener()
    // facing Horno 3 across the park (it faces +x at yaw 0)
    g.yaw = Math.atan2(-park.horno3[1], park.horno3[0])
    return g
  }, [park])
  const [outfit] = useState<Outfit>(loadOutfit)
  const clock = useDayClock(time)
  const [pace, setPace] = useState(speed)
  const [fly, setFly] = useState(false)
  const [rows, setRows] = useState<ParkBenchRow[] | null>(null)
  useHotkeys((k) => k === 'f' && setFly((f) => !f))
  const perf = usePerf()
  const quality = useMemo(defaultQuality, [])
  const controls = useRef<OrbitLike | null>(null)
  const where = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __park: park, __gardener: gardener })
  }, [park, gardener])
  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows gl={{ antialias: smoothEdges() }} dpr={[1, quality.dpr]} performance={{ min: 0.5, debounce: 250 }} camera={{ position: [-6, 5, -2], fov: 45, near: 0.1, far: 4000 }}>
        <Cielo follow={gardener} time={clock} />
        <Skyline shade={CIELO.uniforms.uShade} />
        <World park={park} chunks={chunks} height={height} normal={normal} material={leaf.material} trees={trees} lod={lod} onTap={(p) => void (gardener.goal = p)} />
        <PresetPlot plot={plot} material={leaf.material} onTap={(p) => void (gardener.goal = p)} />
        <ParkGrass focus={gardener.pos} groundAt={groundAt} bare={bare} />
        <group userData={{ perf: 'piñatas' }}>
          <Gardener state={gardener} field={plot.field} blocked={plot.blocked} active={!fly && !bench} outfit={outfit} world={world} speed={pace} />
        </group>
        <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} enableDamping dampingFactor={0.15} />
        {fly ? <FlyCam controls={controls} gardener={gardener} /> : <Follow state={gardener} explore controls={controls as never} />}
        {bench && !rows && <ParkBench park={park} gardener={gardener} controls={controls} setFly={setFly} onDone={setRows} />}
        <Where gardener={gardener} park={park} out={where} />
        <Resolution max={quality.dpr} />
        <ShadowMap enabled stamp={() => []} live={() => false} />
        <BlobShadows field={plot.field} ground={groundAt} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>Parque Fundidora · escala real</strong>
        <p className={s.hint}>{fly ? 'Flying: WASD glides (shift: faster) · drag: orbit · F: back to the gardener' : 'Tap the ground or WASD to walk (shift runs) · F: fly over the park · P: perf'}</p>
        <p className={s.hint}>{trees === 'A' ? 'Trees: crepe fringe (A) · ?trees=C for crepe pompoms' : 'Trees: crepe pompoms (C) · ?trees=A for crepe fringe'}</p>
        <p className={s.hint}>{lod === 'impostors' ? 'Far trees: impostors · ?lod=meshes for the old mesh levels' : 'Far trees: mesh levels · ?lod=impostors for impostors'}</p>
        <p className={s.hint}>?time=18.5 starts at that hour · ?speed=2 the gardener's pace</p>
        <p className={s.where} ref={where} />
      </div>
      {!bench && <DayPanel clock={clock} speed={pace} onSpeed={setPace} />}
      <PerfPanel perf={perf} />
      {rows && <ParkBenchResults rows={rows} />}
    </div>
  )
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
  height,
  normal,
  material,
  trees,
  lod,
  onTap,
}: {
  park: ParkData
  chunks: Chunk[]
  height: Height
  normal: Normal
  material: THREE.Material
  trees: TreeStyle
  lod: TreeLod
  onTap: (p: THREE.Vector3) => void
}) {
  const levels = useLevels(chunks)
  return (
    <>
      <ParkGround chunks={chunks} levels={levels} height={height} normal={normal} material={material} onTap={onTap} />
      <ParkWater park={park} />
      <Buildings park={park} height={height} />
      <Trees park={park} levels={levels} height={height} style={trees} lod={lod} />
      <Edge park={park} height={height} />
    </>
  )
}
