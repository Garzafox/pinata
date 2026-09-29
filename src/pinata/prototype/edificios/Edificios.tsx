// PROTOTYPE — the hero buildings' stage (/prototype/edificios): one landmark at real scale on the garden's paper ground,
// in the style of one variant (?b=horno3&variant=A…, ◀ ▶ or ← / →), the gardener at its foot for scale, the park's haze
// and mountains behind, and three views (1 at the base, 2 across the plaza, 3 from the garden 570 m away, to judge the
// silhouette, 4 a drone overhead), with the perf panel (P) and the build's triangles and time. Each variant is its own file in
// ./<building>/variants, loaded when chosen, so variants can be made in parallel without touching each other.
// Under the game-wide sky (../cielo: a time slider, Dusk / Dawn, T; the night look, photo or storybook, N) with the
// landmark effects (./fx) on any variant that tags its vertices (types.ts, the fx contract): the rise from the map
// (R) and the pop-up (U), replayable, with clockwork sounds (M mutes), and the night lighting. ?t=, ?look= and
// ?intro= fix them for screenshots; window.__fx (dev) freezes an intro part-way.
// Walk mode (G, or the Walk button, once the physics has loaded): the gardener walks round the outside (WASD / arrows,
// Shift runs, at the Speed slider's pace, ?speed=), a capsule in a Rapier world of colliders made from the blueprint
// (./walk: slides along walls, steps up and down small steps, climbs the flights, falls off unrailed edges, stopped by
// the railings), and rides the inclines' cabins (Space in a boarding zone; elsewhere Space jumps, onto ledges and box
// tops); the camera follows it. G again, or a view key, goes back to the views. C (dev) draws the colliders.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Physics } from '@react-three/rapier'
import { useNavigate } from '@tanstack/react-router'
import * as THREE from 'three'
import { DebugHandle } from '../jardin/common'
import { Follow, Gardener, newGardener } from '../jardin/gardener'
import { leafMaterial } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { Heightfield } from '../jardin/terrain'
import { Cielo } from '../cielo/Cielo'
import { type DayClock, useDayClock } from '../cielo/clock'
import { CIELO, type NightLook } from '../cielo/uniforms'
import { Skyline } from '../parque/skyline'
import { loadOutfit } from '../vestidor/outfit'
import { FxLayer } from './fx/FxLayer'
import { FX_SOURCES } from './fx/buildings'
import { Intro, type IntroMode } from './fx/intro'
import { type FxRig, createFxRig, patchFx, tagRest } from './fx/patch'
import type { FxSource } from './fx/plan'
import { Clockwork, soundEvents } from './fx/sound'
import { hasFx } from './fx/tag'
import { BUILDING_NAMES, type BuildingBuilt, type BuildingKey, type BuildingVariant, type FxVariantOptions, type Spin, type StageViews, VARIANTS, type VariantKey, VIEWS, type ViewKey } from './types'
import { STAGE_VIEWS } from './views'
import { WalkLayer } from './walk/Walk'
import { cabinMaterials } from './walk/cabin'
import { Rides } from './walk/rides'
import { Walker } from './walk/walker'
import s from './Edificios.module.css'

const MODULES = import.meta.glob<{ default: BuildingVariant }>('./*/variants/*.ts')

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

/** the building's FxSource (its parts and lighting), loaded from its blueprint */
function useFxSource(building: BuildingKey) {
  const [source, setSource] = useState<FxSource | null>(null)
  useEffect(() => {
    let live = true
    FX_SOURCES[building]?.()
      .then((s) => live && setSource(s))
      .catch((e: Error) => console.warn(`[edificios fx] ${e.message}`))
    return () => void (live = false)
  }, [building])
  return source
}

/** the effects rig for a built variant: only when some mesh is tagged; patches the tagged meshes' materials */
function useFxRig(built: BuildingBuilt | null, source: FxSource | null, options: FxVariantOptions | undefined) {
  const out = useMemo<{ rig: FxRig; tagged: Set<THREE.BufferGeometry>; mats: Set<THREE.Material> } | null>(() => {
    if (!built || !source) return null
    const tagged = built.meshes.filter((m) => hasFx(m.geometry))
    if (!tagged.length) return null
    try {
      const t0 = performance.now()
      const r = createFxRig(
        tagged.map((m) => m.geometry),
        source,
        options,
      )
      const mats = new Set(tagged.map((m) => m.material))
      // an untagged mesh sharing a patched material stays put and unlit
      for (const m of built.meshes) if (!hasFx(m.geometry) && mats.has(m.material)) tagRest(m.geometry)
      if (import.meta.env.DEV) console.info(`[edificios fx] rig for ${source.parts.length} parts in ${Math.round(performance.now() - t0)} ms`)
      return { rig: r, tagged: new Set(tagged.map((m) => m.geometry)), mats }
    } catch (e) {
      console.warn(`[edificios fx] ${(e as Error).message}`)
      return null
    }
    // (the options come with the variant, which changes with `built`)
  }, [built, source])
  // patch in an effect (not in the memo), so the materials follow the rig that is actually drawn
  useLayoutEffect(() => {
    if (out) for (const m of out.mats) patchFx(m, out.rig)
    return () => out?.rig.dispose()
  }, [out])
  return out
}

/** a mesh that turns (the spin contract, ./types.ts): a group at its pivot, turned by the angle each frame, the mesh at
 *  −pivot inside it; the turn holds at 0 while an intro plays or is frozen, and picks up from there */
function Spinning({ spin, intro, children }: { spin: Spin; intro: Intro; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const axis = useMemo(() => new THREE.Vector3(...spin.axis).normalize(), [spin])
  const angle = useRef(0)
  useFrame((_, dt) => {
    angle.current = intro.playing || intro.frozen ? 0 : (angle.current + Math.min(dt, 0.1) * spin.rate) % (Math.PI * 2)
    group.current?.quaternion.setFromAxisAngle(axis, angle.current)
  })
  return (
    <group ref={group} position={spin.pivot}>
      <group position={[-spin.pivot[0], -spin.pivot[1], -spin.pivot[2]]}>{children}</group>
    </group>
  )
}

const hh = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

/** the time slider and its label, redrawn straight from the clock (no React render while it animates) */
function TimeSlider({ clock }: { clock: DayClock }) {
  const input = useRef<HTMLInputElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const draw = () => {
      if (input.current && document.activeElement !== input.current) input.current.value = String(clock.hours)
      if (label.current) label.current.textContent = hh(clock.hours)
    }
    draw()
    return clock.on(draw)
  }, [clock])
  return (
    <label className={s.time}>
      <span ref={label}>{hh(clock.hours)}</span>
      <input ref={input} type="range" min={0} max={24} step={0.05} defaultValue={clock.hours} onInput={(e) => clock.set(Number(e.currentTarget.value))} aria-label="Time of day" />
    </label>
  )
}

/** moves the camera to a view when it changes */
function ViewCamera({ views, view, walk, controls }: { views: StageViews; view: ViewKey; walk: boolean; controls: React.RefObject<{ target: THREE.Vector3; update: () => void; enabled: boolean } | null> }) {
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    // walking, the camera follows the gardener; back from a walk, the view again
    if (walk) return
    const v = views[view]
    camera.position.set(...v.cam)
    controls.current?.target.set(...v.target)
    controls.current?.update()
  }, [views, view, walk, camera, controls])
  return null
}

/** walk mode's pace, 0.5× … 8× on a doubling scale; it gives the focus back on release, so the keys walk again */
function SpeedSlider({ speed, onChange }: { speed: number; onChange: (v: number) => void }) {
  return (
    <label className={s.time}>
      <span>{speed < 1 ? speed.toFixed(2) : speed.toFixed(1)}×</span>
      <input
        type="range"
        min={-1}
        max={3}
        step={0.25}
        value={Math.log2(speed)}
        onChange={(e) => onChange(2 ** Number(e.currentTarget.value))}
        onPointerUp={(e) => e.currentTarget.blur()}
        onKeyUp={(e) => e.key !== 'Tab' && e.currentTarget.blur()}
        aria-label="Walking speed"
      />
    </label>
  )
}

export function Edificios({ building, variant, time, look: initialLook, intro: initialIntro, speed = 1 }: { building: BuildingKey; variant: VariantKey; time?: number; look?: NightLook; intro?: IntroMode; speed?: number }) {
  const { variant: v, built, ms, error } = useVariant(building, variant)
  // the building's own views (its info.ts, via ./views.ts)
  const views = STAGE_VIEWS[building]
  const [view, setView] = useState<ViewKey>('mid')
  const [walk, setWalk] = useState(false)
  const [prompt, setPrompt] = useState('')
  const clock = useDayClock(time ?? 12)
  const [look, setLook] = useState<NightLook>(initialLook ?? 'photo')
  const [sound, setSound] = useState(true)
  const source = useFxSource(building)
  const fx = useFxRig(built, source, v?.fx)
  const rig = fx?.rig ?? null
  const intro = useMemo(() => new Intro(), [])
  const clockwork = useMemo(() => new Clockwork(), [])
  const untagged = useRef<THREE.Group>(null)
  useEffect(() => clockwork.setMuted(!sound), [clockwork, sound])
  useEffect(() => () => clockwork.stop(), [clockwork])
  // ?intro= plays once each build (silently: sound needs a click or a key); a new rig for the same building (a hot
  // update) keeps whatever intro is playing or frozen
  const walking = useRef(walk)
  walking.current = walk
  useEffect(() => {
    if (rig && initialIntro && initialIntro !== 'off' && !walking.current) intro.play(initialIntro)
    else if (!rig) intro.stop()
  }, [rig, initialIntro, intro])
  /** replays an intro, from a click or a key (so the clockwork may sound) */
  const play = (mode: IntroMode) => {
    if (!rig || walk) return
    intro.play(mode)
    if (clockwork.arm()) clockwork.start(soundEvents(rig.schedule, mode === 'rise' ? 'rise' : 'popup'))
  }
  const dayNight = () => (clock.hours >= 6 && clock.hours < 17.5 ? clock.dusk() : clock.dawn())
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __fx?: unknown }
    w.__fx = {
      rig,
      intro,
      clock,
      /** holds an intro at a fraction of the way to its last part landing */
      freeze: (mode: IntroMode, fraction: number, sweep = true) => rig && intro.freeze(rig, mode, fraction, sweep),
      play: (mode: IntroMode) => rig && intro.play(mode),
      stop: () => intro.stop(),
    }
  }, [rig, intro, clock])
  /** a built mesh, turning if it has a spin */
  const spun = (m: BuildingBuilt['meshes'][number], k: number, node: React.ReactElement) =>
    m.spin ? (
      <Spinning key={k} spin={m.spin} intro={intro}>
        {node}
      </Spinning>
    ) : (
      node
    )
  const leaf = useMemo(() => leafMaterial('B'), [])
  const ground = useMemo(groundGeometry, [])
  // the walker (a capsule in the physics world WalkLayer fills from the blueprint) puppets the gardener, so the
  // gardener's own ground is wherever the walker has put it
  const walker = useMemo(() => new Walker(), [])
  const [walkReady, setWalkReady] = useState(false)
  const [showColliders, setShowColliders] = useState(false)
  const perf = usePerf()
  const controls = useRef<{ target: THREE.Vector3; update: () => void; enabled: boolean } | null>(null)
  const gardener = useMemo(() => {
    const g = newGardener()
    g.pos.set(8, 0, 40)
    g.yaw = Math.PI / 2
    return g
  }, [])
  const rides = useMemo(() => new Rides(walker, gardener), [walker, gardener])
  const field = useMemo(() => {
    const f = new Heightfield()
    f.at = () => gardener.pos.y
    return f
  }, [gardener])
  const gardenerWorld = useMemo(() => ({ ground: () => gardener.pos.y, walkable: () => false }), [gardener])
  const cabinMats = useMemo(cabinMaterials, [])
  // the cabins light up with the building at night (their vertices carry the ride's part)
  useLayoutEffect(() => {
    if (rig) for (const m of Object.values(cabinMats)) patchFx(m, rig)
  }, [rig, cabinMats])
  /** into or out of walk mode: an intro stops, and back out the orbit's limits and the view return */
  const setWalking = (on: boolean) => {
    if (on === walk || (on && !walkReady)) return
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    if (on) intro.stop()
    else {
      const c = controls.current as unknown as { minDistance: number; maxDistance: number } | null
      if (c) {
        c.minDistance = 3
        c.maxDistance = 1200
      }
    }
    setWalk(on)
  }
  const setSpeed = (v: number) => navigate({ from: '/prototype/edificios', to: '/prototype/edificios', search: (prev) => ({ ...prev, b: building, variant, speed: Math.round(v * 100) / 100 }), replace: true })
  // the sun's shadow patch takes in the whole landmark: centred on its site, its half-size the site's radius and a
  // margin for the long evening shadows, on a 4096 map (~6 cm a texel)
  const sun = useMemo(() => ({ pos: new THREE.Vector3(0, 0, 20) }), [])
  const site = rig?.schedule
  if (site) sun.pos.set(site.center.x, 0, site.center.y)
  const shadowSize = site ? Math.ceil(site.radius + 35) : 130
  const outfit = useMemo(loadOutfit, [])
  const navigate = useNavigate()
  // only the variants this building has (◀ ▶ skip the empty slots)
  const have = VARIANTS.filter((k) => MODULES[`./${building}/variants/${k.toLowerCase()}.ts`])
  const i = Math.max(0, have.indexOf(variant))
  const go = (d: number) => navigate({ from: '/prototype/edificios', to: '/prototype/edificios', search: (prev) => ({ ...prev, b: building, variant: have[(i + d + have.length) % have.length] ?? variant }), replace: true })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      // walking, the arrows walk (the ◀ ▶ bar still switches)
      if (e.key === 'ArrowLeft' && !walk) go(-1)
      if (e.key === 'ArrowRight' && !walk) go(1)
      const n = Number(e.key)
      if (n >= 1 && n <= VIEWS.length) {
        intro.sweep = false
        setWalking(false)
        setView(VIEWS[n - 1]!)
      }
      const k = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (k === 'g') setWalking(!walk)
      if (k === 't') dayNight()
      if (k === 'n') setLook((l) => (l === 'photo' ? 'storybook' : 'photo'))
      // (the intros are ignored while walking: play() says no)
      if (k === 'r') play('rise')
      if (k === 'u') play('popup')
      if (k === 'm') setSound((x) => !x)
      if (k === 'c' && import.meta.env.DEV) setShowColliders((x) => !x)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  return (
    <div className={s.page}>
      {/* PCF: what three now draws for 'soft' anyway (PCFSoftShadowMap is gone), without the warning */}
      <Canvas flat shadows="percentage" camera={{ position: views.mid.cam, fov: 42, near: 0.5, far: 4000 }}>
        <Cielo follow={sun} time={clock} look={look} shadowSize={shadowSize} shadowMapSize={4096} />
        <Skyline shade={CIELO.uniforms.uShade} />
        <mesh geometry={ground} material={leaf.material} receiveShadow userData={{ perf: 'ground' }} />
        {built && (
          <group key={variant} userData={{ perf: 'building' }}>
            {built.meshes.map((m, k) =>
              rig && fx?.tagged.has(m.geometry) ? spun(m, k, <mesh key={k} geometry={m.geometry} material={m.material} customDepthMaterial={rig.depthFor(m.material)} castShadow receiveShadow />) : null,
            )}
            <group ref={untagged}>{built.meshes.map((m, k) => (!fx?.tagged.has(m.geometry) ? spun(m, k, <mesh key={k} geometry={m.geometry} material={m.material} castShadow receiveShadow />) : null))}</group>
          </group>
        )}
        {rig && <FxLayer rig={rig} intro={intro} sound={clockwork} hide={untagged} controls={controls} sweepTo={views.mid} />}
        <group userData={{ perf: 'gardener' }}>
          <Gardener state={gardener} field={field} blocked={() => false} active={walk} outfit={outfit} world={gardenerWorld} speed={speed} />
        </group>
        {/* (Follow before the walk layer: the layer keeps the camera inside a room after Follow has moved it) */}
        {walk && <Follow state={gardener} explore controls={controls as never} />}
        {/* the physics loads its WASM on its own; the stage draws meanwhile, and Walk waits for it */}
        <Suspense fallback={null}>
          <Physics timeStep="vary" gravity={[0, 0, 0]} colliders={false} debug={showColliders}>
            <WalkLayer building={building} gardener={gardener} walker={walker} rides={rides} active={walk} speed={speed} intro={intro} materials={cabinMats} controls={controls} outfit={outfit} onPrompt={setPrompt} onReady={setWalkReady} />
          </Physics>
        </Suspense>
        <OrbitControls ref={controls as never} makeDefault maxPolarAngle={1.52} minDistance={3} maxDistance={1200} enableDamping />
        <ViewCamera views={views} view={view} walk={walk} controls={controls} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>
          Edificios · {BUILDING_NAMES[building]} · {variant}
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
            <button
              key={k}
              type="button"
              aria-pressed={!walk && view === k}
              onClick={() => {
                setWalking(false)
                setView(k)
              }}
            >
              {n + 1} · {k === 'close' ? 'at the base' : k === 'mid' ? 'across the plaza' : k === 'far' ? 'from the garden' : 'drone'}
            </button>
          ))}
        </div>
        <div className={s.row}>
          <button type="button" aria-pressed={walk} disabled={!walkReady} onClick={() => setWalking(!walk)} title={walkReady ? 'Walk the gardener round the outside (G)' : 'Loading the physics…'}>
            {walkReady ? 'Walk' : 'Walk (loading…)'}
          </button>
          {walk && <SpeedSlider speed={speed} onChange={setSpeed} />}
        </div>
        {walk && prompt && <p className={s.prompt}>{prompt}</p>}
        <div className={s.row}>
          <TimeSlider clock={clock} />
          <button type="button" onClick={() => clock.dusk()}>
            Dusk
          </button>
          <button type="button" onClick={() => clock.dawn()}>
            Dawn
          </button>
        </div>
        <div className={s.row}>
          <span>Night</span>
          {(['photo', 'storybook'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={look === l} onClick={() => setLook(l)}>
              {l === 'photo' ? 'photo' : 'storybook'}
            </button>
          ))}
        </div>
        <div className={s.row}>
          <span>Intro</span>
          <button type="button" disabled={!rig || walk} onClick={() => play('rise')}>
            Rise
          </button>
          <button type="button" disabled={!rig || walk} onClick={() => play('popup')}>
            Pop-up
          </button>
          <button type="button" aria-pressed={sound} onClick={() => setSound((x) => !x)} title="Clockwork sounds (M)">
            {sound ? 'sound on' : 'sound off'}
          </button>
          {!rig && built && <em>no fx tags on this variant</em>}
        </div>
        {walk ? (
          <p>WASD / arrows: walk · Shift: run · Space: jump (at a cabin: ride in) · drag: orbit · scroll: zoom · G or 1–4: back to the views · T: dusk / dawn · N: night look · P: perf{import.meta.env.DEV ? ' · C: colliders' : ''}</p>
        ) : (
          <p>Drag: orbit · scroll: zoom · ← / →: variant · 1–4: view · G: walk · T: dusk / dawn · N: night look · R: rise · U: pop-up · M: sound · P: perf</p>
        )}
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
