// PROTOTYPE — the garden trees' stage (/prototype/arboles): Parque Fundidora's four trees (sabino, encino, anacahuita,
// palo verde) standing side by side on the jardín's ground, in the style of one variant (?variant=A…J, ◀ ▶ or ← / →), the
// gardener among them for scale, with the perf panel (P) and each tree's triangles and build time. Each variant is its
// own file in ./variants (a.ts … j.ts), loaded when chosen, so the variants can be made in parallel without touching
// each other. Styles A, C, D and F come alive (./motion, ?action=alive|fell|pinata|harvest): they sway, drop leaves and
// fruit, and the gardener fells, breaks or shakes them, from the animation panel on the right (or a tap on a tree).
import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls } from '@react-three/drei'
import { useNavigate } from '@tanstack/react-router'
import { Cielo } from '../cielo/Cielo'
import { useDayClock } from '../cielo/clock'
import type { NightLook } from '../cielo/uniforms'
import { BULB_LOOKS, type BulbKey } from '../parque/night/bulbs'
import { NocheFrame } from '../parque/night/NocheFrame'
import { StageNight } from '../parque/night/StageNight'
import { DebugHandle, Horizon, Lights } from '../jardin/common'
import { Gardener, newGardener } from '../jardin/gardener'
import { leafMaterial } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { skirtGeometry } from '../jardin/skirt'
import { Heightfield } from '../jardin/terrain'
import { loadOutfit } from '../vestidor/outfit'
import { HEIGHT, KIND_NAMES, KINDS, type TreeBuilt, type TreeKind, type TreeVariant, VARIANTS, type VariantKey } from './types'
import { PiecesPreview } from './pieces/Preview'
import { Motion } from './motion/Motion'
import { Panel } from './motion/Panel'
import { type Action, isLive, newHub } from './motion/settings'
import s from './Arboles.module.css'

const MODULES = import.meta.glob<{ default: TreeVariant }>('./variants/*.ts')

/** the stage's centre, which the sky follows */
const STAGE = { pos: new THREE.Vector3(0, 0, 0) }
/** where each kind stands, along x (m), spaced for their crowns */
const SPOT: Record<TreeKind, [number, number]> = { sabino: [-9, -1], encino: [-3, 0], anacahuita: [2.5, 1], paloVerde: [7, 0] }

interface Loaded {
  variant: TreeVariant
  trees: { kind: TreeKind; built: TreeBuilt; ms: number }[]
}

function useVariant(key: VariantKey) {
  const [state, setState] = useState<{ key: VariantKey; loaded: Loaded | null; error: string | null }>({ key, loaded: null, error: null })
  useEffect(() => {
    let live = true
    setState({ key, loaded: null, error: null })
    const load = MODULES[`./variants/${key.toLowerCase()}.ts`]
    if (!load) {
      setState({ key, loaded: null, error: `Variant ${key} isn't built yet (./variants/${key.toLowerCase()}.ts).` })
      return
    }
    load()
      .then(({ default: variant }) => {
        // build after a frame, so the "building" line shows first
        setTimeout(() => {
          if (!live) return
          try {
            const trees = KINDS.map((kind) => {
              const t0 = performance.now()
              const built = variant.build(kind)
              return { kind, built, ms: performance.now() - t0 }
            })
            setState({ key, loaded: { variant, trees }, error: null })
          } catch (e) {
            setState({ key, loaded: null, error: `Variant ${key} failed to build: ${(e as Error).message}` })
          }
        }, 30)
      })
      .catch((e: Error) => live && setState({ key, loaded: null, error: `Variant ${key} failed to load: ${e.message}` }))
    return () => void (live = false)
  }, [key])
  // free the last variant's GPU objects when it's replaced
  useEffect(
    () => () => {
      for (const t of state.loaded?.trees ?? [])
        for (const m of t.built.meshes) {
          m.geometry.dispose()
          m.material.dispose()
        }
    },
    [state.loaded],
  )
  return state
}

export function Arboles({ variant, pieces = false, action = 'alive', time, lights, night }: { variant: VariantKey; pieces?: boolean; action?: Action; time?: number; lights?: BulbKey; night?: NightLook }) {
  const clock = useDayClock(time ?? 12)
  const { loaded, error } = useVariant(variant)
  const field = useMemo(() => new Heightfield(), [])
  const leaf = useMemo(() => leafMaterial('B'), [])
  const skirt = useMemo(skirtGeometry, [])
  const perf = usePerf()
  const gardener = useMemo(() => {
    const g = newGardener()
    g.pos.set(-0.3, 0, 4.5)
    g.yaw = -Math.PI / 2
    return g
  }, [])
  const outfit = useMemo(loadOutfit, [])
  const hub = useMemo(newHub, [])
  const live = isLive(variant)
  const navigate = useNavigate()
  const i = VARIANTS.indexOf(variant)
  const to = (v: VariantKey, a: Action) => navigate({ to: '/prototype/arboles', search: { variant: v, action: a, pieces, time, lights, night }, replace: true })
  const go = (d: number) => to(VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length]!, action)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  return (
    <div className={s.page}>
      <Canvas flat shadows="percentage" camera={{ position: [0, 6.5, 27], fov: 42, near: 0.1, far: 1500 }}>
        {time === undefined ? <Lights shadows /> : <Cielo follow={STAGE} time={clock} look={night ?? 'photo'} />}
        {time !== undefined && <NocheFrame />}
        {lights && loaded && <StageNight trees={loaded.trees} spots={SPOT} look={lights} />}
        <Horizon />
        <mesh geometry={skirt} material={leaf.material} receiveShadow userData={{ perf: 'ground' }} />
        <mesh geometry={field.geometry} material={leaf.material} receiveShadow userData={{ perf: 'ground' }} />
        {pieces && <PiecesPreview />}
        {!pieces && live && loaded && <Motion style={variant} trees={loaded.trees} spots={SPOT} field={field} outfit={outfit} hub={hub} action={action} />}
        {!pieces && !live && loaded?.trees.map((t) => (
          <group key={`${variant}-${t.kind}`} position={[SPOT[t.kind][0], 0, SPOT[t.kind][1]]} userData={{ perf: 'trees' }}>
            {t.built.meshes.map((m, k) => (
              <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow />
            ))}
          </group>
        ))}
        {(pieces || !live || !loaded) && (
          <group userData={{ perf: 'gardener' }}>
            <Gardener state={gardener} field={field} blocked={() => false} active={false} outfit={outfit} />
          </group>
        )}
        <OrbitControls makeDefault target={[0, 3.5, 0]} maxPolarAngle={1.5} minDistance={3} maxDistance={60} enableDamping />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>Árboles del jardín · {variant}{loaded ? ` · ${loaded.variant.name}` : ''}</strong>
        <p>{error ?? (loaded ? loaded.variant.blurb : 'Building the four trees…')}</p>
        {lights && <p>Night lights {lights} · {BULB_LOOKS[lights].name}: {BULB_LOOKS[lights].blurb}</p>}
        {loaded && (
          <ul className={s.kinds}>
            {loaded.trees.map((t) => (
              <li key={t.kind}>
                {KIND_NAMES[t.kind]} · {HEIGHT[t.kind]} m · {t.built.triangles.toLocaleString('en-US')} triangles · built in {Math.round(t.ms)} ms
              </li>
            ))}
          </ul>
        )}
        <p>Drag: orbit · scroll: zoom · ← / →: variant · P: perf{live ? ' · tap a tree' : ''}</p>
      </div>
      {import.meta.env.DEV && (
        <div className={s.bar}>
          <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
            ◀
          </button>
          <span>
            {variant}
            {loaded ? ` · ${loaded.variant.name}` : ''}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="Next variant">
            ▶
          </button>
        </div>
      )}
      {!pieces && <Panel hub={hub} variant={variant} action={action} live={live} onVariant={(v) => to(v as VariantKey, action)} onAction={(a) => to(variant, a)} />}
      <PerfPanel perf={perf} startOpen={false} />
    </div>
  )
}
