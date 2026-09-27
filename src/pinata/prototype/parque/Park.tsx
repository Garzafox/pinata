// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks: the ground in chunks at
// three levels of detail, the sky and the mountains at their real bearings, and the perf panel (P).
import { useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { DebugHandle } from '../jardin/common'
import type { FlatKey } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { Resolution, defaultQuality, isPhone } from '../jardin/quality'
import { Buildings } from './buildings'
import { type Chunk, chunksOver } from './chunks'
import type { ParkData } from './data/types'
import { DebugMap } from './DebugMap'
import { Edge } from './edge'
import { ParkGround } from './ground'
import { parkGroundMaterial } from './groundMaterial'
import { type Height, type Normal, heightFn, normalFn } from './height'
import { useLevels } from './levels'
import { ParkLights } from './lights'
import { type Loaded, useLoaded } from './load'
import { Skyline } from './skyline'
import { Trees } from './trees'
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

export function Park({ flat, map, bench }: { flat: FlatKey; map: boolean; bench: boolean }) {
  const loaded = useLoaded()
  if (!loaded) return <p className={s.loading}>Cargando el parque…</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <Scene loaded={loaded} flat={flat} bench={bench} />
}

function Scene({ loaded, flat }: { loaded: Loaded; flat: FlatKey; bench: boolean }) {
  const { park, ground } = loaded
  const height = useMemo(() => heightFn((x, z) => ground.sample(3, x, z)), [ground])
  const normal = useMemo(() => normalFn(height), [height])
  const leaf = useMemo(() => parkGroundMaterial(flat, ground), [flat, ground])
  const chunks = useMemo(() => chunksOver(park.bounds), [park])
  const perf = usePerf()
  const quality = useMemo(defaultQuality, [])
  const controls = useRef<OrbitLike | null>(null)
  const focus = useMemo(() => ({ pos: new THREE.Vector3() }), [])
  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows gl={{ antialias: smoothEdges() }} dpr={[1, quality.dpr]} camera={{ position: [-30, 25, -40], fov: 45, near: 0.1, far: 4000 }}>
        <ParkLights follow={focus} />
        <Skyline />
        <World park={park} chunks={chunks} height={height} normal={normal} material={leaf.material} onTap={() => {}} />
        <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} maxDistance={1500} enableDamping dampingFactor={0.15} />
        <Resolution max={quality.dpr} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>Parque Fundidora · escala real</strong>
        <p className={s.hint}>Drag: orbit · scroll: zoom · P: perf</p>
      </div>
      <PerfPanel perf={perf} />
    </div>
  )
}

function World({
  park,
  chunks,
  height,
  normal,
  material,
  onTap,
}: {
  park: ParkData
  chunks: Chunk[]
  height: Height
  normal: Normal
  material: THREE.Material
  onTap: (p: THREE.Vector3) => void
}) {
  const levels = useLevels(chunks)
  return (
    <>
      <ParkGround chunks={chunks} levels={levels} height={height} normal={normal} material={material} onTap={onTap} />
      <ParkWater park={park} />
      <Buildings park={park} height={height} />
      <Trees park={park} levels={levels} height={height} />
      <Edge park={park} height={height} />
    </>
  )
}
