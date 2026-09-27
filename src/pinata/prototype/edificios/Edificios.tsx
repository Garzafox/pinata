// PROTOTYPE — the hero buildings' stage (/prototype/edificios): one landmark at real scale on the garden's paper ground,
// in the style of one variant (?b=horno3&variant=A…, ◀ ▶ or ← / →), the gardener at its foot for scale, the park's haze
// and mountains behind, and three views (1 at the base, 2 across the plaza, 3 from the garden 570 m away, to judge the
// silhouette, 4 a drone overhead), with the perf panel (P) and the build's triangles and time. Each variant is its own file in
// ./<building>/variants, loaded when chosen, so variants can be made in parallel without touching each other.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useNavigate } from '@tanstack/react-router'
import * as THREE from 'three'
import { DebugHandle } from '../jardin/common'
import { Gardener, newGardener } from '../jardin/gardener'
import { leafMaterial } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { Heightfield } from '../jardin/terrain'
import { ParkLights } from '../parque/lights'
import { Skyline } from '../parque/skyline'
import { loadOutfit } from '../vestidor/outfit'
import { GARDEN_VIEW } from './horno3/info'
import { type BuildingBuilt, type BuildingKey, type BuildingVariant, VARIANTS, type VariantKey, VIEWS, type ViewKey } from './types'
import s from './Edificios.module.css'

const MODULES = import.meta.glob<{ default: BuildingVariant }>('./*/variants/*.ts')

/** camera position and target per view */
const CAMERAS: Record<ViewKey, { cam: [number, number, number]; target: [number, number, number] }> = {
  close: { cam: [30, 2, 112], target: [0, 17, 0] },
  mid: { cam: [110, 28, 150], target: [0, 30, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 35, 0] },
  drone: { cam: [-20, 230, 90], target: [0, 0, 0] },
}

function useVariant(building: BuildingKey, key: VariantKey) {
  const [state, setState] = useState<{ variant: BuildingVariant | null; built: BuildingBuilt | null; ms: number; error: string | null }>({ variant: null, built: null, ms: 0, error: null })
  useEffect(() => {
    let live = true
    setState({ variant: null, built: null, ms: 0, error: null })
    const path = `./${building}/variants/${key.toLowerCase()}.ts`
    const load = MODULES[path]
    if (!load) {
      setState({ variant: null, built: null, ms: 0, error: `Variant ${key} isn't built yet (${path}).` })
      return
    }
    load()
      .then(({ default: variant }) => {
        setTimeout(() => {
          if (!live) return
          try {
            const t0 = performance.now()
            const built = variant.build()
            setState({ variant, built, ms: performance.now() - t0, error: null })
          } catch (e) {
            setState({ variant, built: null, ms: 0, error: `Variant ${key} failed to build: ${(e as Error).message}` })
          }
        }, 30)
      })
      .catch((e: Error) => live && setState({ variant: null, built: null, ms: 0, error: `Variant ${key} failed to load: ${e.message}` }))
    return () => void (live = false)
  }, [building, key])
  useEffect(
    () => () => {
      for (const m of state.built?.meshes ?? []) {
        m.geometry.dispose()
        m.material.dispose()
      }
    },
    [state.built],
  )
  return state
}

/** the paper ground, a big flat sheet (with the attributes the jardín's ground paper reads) */
function groundGeometry() {
  const g = new THREE.PlaneGeometry(3000, 3000, 1, 1).rotateX(-Math.PI / 2)
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(4), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(4), 1))
  return g
}

/** moves the camera to a view when it changes */
function ViewCamera({ view, controls }: { view: ViewKey; controls: React.RefObject<{ target: THREE.Vector3; update: () => void } | null> }) {
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    const v = CAMERAS[view]
    camera.position.set(...v.cam)
    controls.current?.target.set(...v.target)
    controls.current?.update()
  }, [view, camera, controls])
  return null
}

export function Edificios({ building, variant }: { building: BuildingKey; variant: VariantKey }) {
  const { variant: v, built, ms, error } = useVariant(building, variant)
  const [view, setView] = useState<ViewKey>('mid')
  const leaf = useMemo(() => leafMaterial('B'), [])
  const ground = useMemo(groundGeometry, [])
  const field = useMemo(() => new Heightfield(), [])
  const perf = usePerf()
  const controls = useRef<{ target: THREE.Vector3; update: () => void } | null>(null)
  const gardener = useMemo(() => {
    const g = newGardener()
    g.pos.set(8, 0, 40)
    g.yaw = Math.PI / 2
    return g
  }, [])
  const sun = useMemo(() => ({ pos: new THREE.Vector3(0, 0, 20) }), [])
  const outfit = useMemo(loadOutfit, [])
  const navigate = useNavigate()
  // only the variants this building has (◀ ▶ skip the empty slots)
  const have = VARIANTS.filter((k) => MODULES[`./${building}/variants/${k.toLowerCase()}.ts`])
  const i = Math.max(0, have.indexOf(variant))
  const go = (d: number) => navigate({ to: '/prototype/edificios', search: { b: building, variant: have[(i + d + have.length) % have.length] ?? variant }, replace: true })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
      const n = Number(e.key)
      if (n >= 1 && n <= VIEWS.length) setView(VIEWS[n - 1]!)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  return (
    <div className={s.page}>
      <Canvas flat shadows camera={{ position: CAMERAS.mid.cam, fov: 42, near: 0.2, far: 4000 }}>
        <ParkLights follow={sun} />
        <Skyline />
        <mesh geometry={ground} material={leaf.material} receiveShadow userData={{ perf: 'ground' }} />
        {built && (
          <group key={variant} userData={{ perf: 'building' }}>
            {built.meshes.map((m, k) => (
              <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow />
            ))}
          </group>
        )}
        <group userData={{ perf: 'gardener' }}>
          <Gardener state={gardener} field={field} blocked={() => false} active={false} outfit={outfit} world={{ ground: () => 0, walkable: () => false }} />
        </group>
        <OrbitControls ref={controls as never} makeDefault maxPolarAngle={1.52} minDistance={3} maxDistance={1200} enableDamping />
        <ViewCamera view={view} controls={controls} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>
          Edificios · Horno 3 · {variant}
          {v ? ` · ${v.name}` : ''}
        </strong>
        <p>{error ?? (built && v ? v.blurb : 'Building…')}</p>
        {built && (
          <p>
            {built.triangles.toLocaleString('en-US')} triangles · built in {Math.round(ms)} ms
          </p>
        )}
        <div className={s.views}>
          {VIEWS.map((k, n) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>
              {n + 1} · {k === 'close' ? 'at the base' : k === 'mid' ? 'across the plaza' : k === 'far' ? 'from the garden' : 'drone'}
            </button>
          ))}
        </div>
        <p>Drag: orbit · scroll: zoom · ← / →: variant · 1–4: view · P: perf</p>
      </div>
      {import.meta.env.DEV && (
        <div className={s.bar}>
          <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
            ◀
          </button>
          <span>
            {variant}
            {v ? ` · ${v.name}` : ''}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="Next variant">
            ▶
          </button>
        </div>
      )}
      <PerfPanel perf={perf} />
    </div>
  )
}
