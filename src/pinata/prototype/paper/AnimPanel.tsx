// PROTOTYPE — shared by the piñata studies: a small floating panel to drive a model's animation by hand.
// Which piñata (links between the study pages), which of its variants (where a page keeps several), which animation,
// play / pause, speed, a time scrubber, and one
// slider per motion (how much of it, 0 = off). "Mesh only" draws the scene as its triangles, white on black.
// The state lives in one mutable object (`AnimControls`) that the scene reads every frame, so dragging a slider
// never re-renders the canvas; the panel keeps its time readout in sync on its own animation frame.
import { useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import * as THREE from 'three'
import s from './AnimPanel.module.css'

/** The piñata study pages the panel switches between. */
export const PINATAS = [
  { key: 'fox', label: 'Fox (Pretztail)', to: '/prototype/pretztail' },
  { key: 'colibri', label: 'Colibrí', to: '/prototype/colibri' },
  { key: 'burro', label: 'Burro', to: '/prototype/burro' },
  { key: 'ajolote', label: 'Ajolote', to: '/prototype/ajolote' },
  { key: 'jaguar', label: 'Jaguar', to: '/prototype/jaguar' },
  { key: 'caballo', label: 'Caballo', to: '/prototype/caballo' },
  { key: 'monarca', label: 'Monarca', to: '/prototype/monarca' },
  { key: 'llama', label: 'Llama', to: '/prototype/llama' },
  { key: 'carnero', label: 'Carnero', to: '/prototype/carnero' },
  { key: 'cerdo', label: 'Cerdo', to: '/prototype/cerdo' },
  { key: 'conejo', label: 'Conejo', to: '/prototype/conejo' },
  { key: 'gallo', label: 'Gallo', to: '/prototype/gallo' },
  { key: 'gallina', label: 'Gallina', to: '/prototype/gallina' },
  { key: 'tortuga', label: 'Tortuga', to: '/prototype/tortuga' },
  { key: 'vaca', label: 'Vaca', to: '/prototype/vaca' },
  { key: 'toro', label: 'Toro', to: '/prototype/toro' },
  { key: 'cocodrilo', label: 'Cocodrilo', to: '/prototype/cocodrilo' },
  { key: 'tecolote', label: 'Tecolote', to: '/prototype/tecolote' },
  { key: 'ciclope', label: 'Cíclope', to: '/prototype/ciclope' },
  { key: 'murcielago', label: 'Murciélago', to: '/prototype/murcielago' },
  { key: 'xexook', label: 'Xexook', to: '/prototype/xexook' },
  { key: 'tiburon', label: 'Tiburón', to: '/prototype/tiburon' },
  { key: 'gorila', label: 'Gorila', to: '/prototype/gorila' },
  { key: 'cascabel', label: 'Cascabel', to: '/prototype/cascabel' },
  { key: 'manta', label: 'Manta', to: '/prototype/manta' },
  { key: 'medusa', label: 'Medusa', to: '/prototype/medusa' },
  { key: 'koi', label: 'Koi', to: '/prototype/koi' },
  { key: 'venado', label: 'Venado', to: '/prototype/venado' },
  { key: 'cierva', label: 'Cierva', to: '/prototype/cierva' },
  { key: 'oso', label: 'Oso', to: '/prototype/oso' },
  { key: 'xolo', label: 'Xolo', to: '/prototype/xolo' },
  { key: 'pato', label: 'Pato', to: '/prototype/pato' },
  { key: 'garza', label: 'Garza', to: '/prototype/garza' },
  { key: 'flamenco', label: 'Flamenco', to: '/prototype/flamenco' },
  { key: 'pavorreal', label: 'Pavorreal', to: '/prototype/pavorreal' },
  { key: 'rana', label: 'Rana', to: '/prototype/rana' },
  { key: 'elefante', label: 'Elefante', to: '/prototype/elefante' },
  { key: 'jirafa', label: 'Jirafa', to: '/prototype/jirafa' },
  { key: 'canguro', label: 'Canguro', to: '/prototype/canguro' },
  { key: 'avestruz', label: 'Avestruz', to: '/prototype/avestruz' },
  { key: 'mono', label: 'Mono araña', to: '/prototype/mono' },
  { key: 'leon', label: 'León', to: '/prototype/leon' },
  { key: 'lobo', label: 'Lobo', to: '/prototype/lobo' },
  { key: 'rinoceronte', label: 'Rinoceronte', to: '/prototype/rinoceronte' },
  { key: 'hipopotamo', label: 'Hipopótamo', to: '/prototype/hipopotamo' },
  { key: 'camello', label: 'Camello', to: '/prototype/camello' },
  { key: 'cabra', label: 'Cabra', to: '/prototype/cabra' },
  { key: 'bisonte', label: 'Bisonte', to: '/prototype/bisonte' },
  { key: 'alacran', label: 'Alacrán', to: '/prototype/alacran' },
  { key: 'cangrejo', label: 'Cangrejo', to: '/prototype/cangrejo' },
  { key: 'mapache', label: 'Mapache', to: '/prototype/mapache' },
  { key: 'zopilote', label: 'Zopilote', to: '/prototype/zopilote' },
  { key: 'armadillo', label: 'Armadillo', to: '/prototype/armadillo' },
  { key: 'ardilla', label: 'Ardilla', to: '/prototype/ardilla' },
  { key: 'loro', label: 'Loro', to: '/prototype/loro' },
  { key: 'paloma', label: 'Paloma', to: '/prototype/paloma' },
  { key: 'pulpo', label: 'Pulpo', to: '/prototype/pulpo' },
  { key: 'pinguino', label: 'Pingüino', to: '/prototype/pinguino' },
  { key: 'iguana', label: 'Iguana', to: '/prototype/iguana' },
  { key: 'alce', label: 'Alce', to: '/prototype/alce' },
  { key: 'tucan', label: 'Tucán', to: '/prototype/tucan' },
  { key: 'zorro', label: 'Zorro', to: '/prototype/zorro' },
  { key: 'cisne', label: 'Cisne', to: '/prototype/cisne' },
  { key: 'cardenal', label: 'Cardenal', to: '/prototype/cardenal' },
  { key: 'jabali', label: 'Jabalí', to: '/prototype/jabali' },
  { key: 'libelula', label: 'Libélula', to: '/prototype/libelula' },
  { key: 'foca', label: 'Foca', to: '/prototype/foca' },
  { key: 'tapir', label: 'Tapir', to: '/prototype/tapir' },
  { key: 'delfin', label: 'Delfín', to: '/prototype/delfin' },
  { key: 'rata', label: 'Rata', to: '/prototype/rata' },
  { key: 'tlacuache', label: 'Tlacuache', to: '/prototype/tlacuache' },
  { key: 'perezoso', label: 'Perezoso', to: '/prototype/perezoso' },
  { key: 'arana', label: 'Araña', to: '/prototype/arana' },
  { key: 'hormiguero', label: 'Oso hormiguero', to: '/prototype/hormiguero' },
  { key: 'linterna', label: 'Pez linterna', to: '/prototype/linterna' },
  { key: 'cobra', label: 'Cobra', to: '/prototype/cobra' },
  { key: 'morsa', label: 'Morsa', to: '/prototype/morsa' },
  { key: 'komodo', label: 'Komodo', to: '/prototype/komodo' },
  { key: 'aguila', label: 'Águila', to: '/prototype/aguila' },
  { key: 'ornitorrinco', label: 'Ornitorrinco', to: '/prototype/ornitorrinco' },
  { key: 'equidna', label: 'Equidna', to: '/prototype/equidna' },
  { key: 'caracol', label: 'Caracol', to: '/prototype/caracol' },
  { key: 'bobo', label: 'Bobo (patas azules)', to: '/prototype/bobo' },
  { key: 'abeja', label: 'Abeja', to: '/prototype/abeja' },
  { key: 'quetzal', label: 'Quetzal', to: '/prototype/quetzal' },
  // the people: one "Humans" entry in the switcher (see HUMANS_ENTRY)
  { key: 'humano', label: 'Humano (look test)', to: '/prototype/humano', human: true },
  { key: 'mariachi', label: 'Mariachi', to: '/prototype/mariachi', human: true },
  { key: 'gente', label: 'Gente (candidates)', to: '/prototype/gente', human: true },
] as const
export type PinataKey = (typeof PINATAS)[number]['key']

/** the switcher's animals, alphabetical (accents sorted as their letter) */
const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'es')
const ANIMALS = PINATAS.filter((p) => !('human' in p)).sort(byLabel)
/** the people are one entry, "Humans": each human page's Variant picker switches between all of them (../humano/humans.ts) */
const HUMANS_ENTRY = { key: 'humans', label: 'Humans', to: '/prototype/gente' }
const isHuman = (key: string) => PINATAS.some((p) => p.key === key && 'human' in p)

export interface AnimChannel {
  key: string
  label: string
  /** default value */
  value: number
  min?: number
  max?: number
  step?: number
  /** shown after the value, e.g. 'Hz' or '×' */
  unit?: string
  /** only shown for these animations (default: all) */
  only?: string[]
  /** a switch (0 off, 1 on), drawn as a checkbox instead of a slider */
  toggle?: boolean
  /** a switch shown but greyed out for these animations, with `lockedNote` saying why */
  locked?: string[]
  lockedNote?: string
}

export interface AnimClip {
  key: string
  label: string
}

export interface AnimSpec {
  /** which study page this is (selected in the piñata switcher) */
  pinata: PinataKey
  /** the animations to pick from (the first is the default unless `useAnimControls` is given one) */
  clips: AnimClip[]
  /** the scrubber's range (s); the animation keeps running past it, the scrubber wraps */
  duration: number
  channels: AnimChannel[]
}

/** A piñata's kept variants, for the panel's variant picker (optional: most pages have one model and pass none). The
 * page owns the choice (usually its route's ?variant=): the panel shows `value` and hands a pick to `onChange`. A page
 * with a second choice (the jirafa's stage) passes a list, each picker under its own `label` (default "Variant"). */
export interface AnimVariants {
  label?: string
  options: { key: string; label: string }[]
  value: string
  onChange: (key: string) => void
}

/** Read by the scene every frame. */
export interface AnimControls {
  playing: boolean
  /** time multiplier */
  speed: number
  /** animation time (s) */
  time: number
  /** the selected clip's key */
  clip: string
  values: Record<string, number>
  /** what the last frame drew, written by <SceneStats> */
  stats: { triangles: number; calls: number }
  /** draw only the triangles' edges (see <SceneStats>) */
  wire: boolean
}

/**
 * Put inside the Canvas: draws the frame (after every other useFrame), as is or, with `controls.wire`, as the
 * triangles' edges only, white on black, and copies the renderer's counts (triangles and draw calls, everything
 * drawn: the piñata, its eyes and flaps, the shadow) into the controls for the panel to show.
 */
/** the layer the flaps move to while the wire view draws everything else (see SceneStats) */
const WIRE_FLAPS = 31

export function SceneStats({ controls }: { controls: AnimControls }) {
  const gl = useThree((s) => s.gl)
  // the wire view in two passes over every mesh, whatever its own material: black faces pushed back a little in
  // depth, then the edges over them, so only the edges facing the camera show (skinning and instancing still apply)
  const wire = useMemo(() => {
    const edges = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, wireframe: true, transparent: true, opacity: 0.6 })
    // one pass (a transparent double-sided material is otherwise drawn twice, back faces then front)
    edges.forceSinglePass = true
    // plain white: the flaps' per-instance colours would tint it
    edges.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '')
    }
    edges.customProgramCacheKey = () => 'pinata-wire'
    return {
      fill: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      edges,
      bg: new THREE.Color('#000'),
    }
  }, [])
  useEffect(
    () => () => {
      wire.fill.dispose()
      wire.edges.dispose()
    },
    [wire],
  )
  // a positive priority takes the render over from the canvas
  useFrame(({ scene, camera }) => {
    gl.info.autoReset = false
    gl.info.reset()
    if (!controls.wire) {
      gl.render(scene, camera)
      controls.stats.triangles = gl.info.render.triangles
    } else {
      // the flaps (see flapMesh's wireMaterial) keep out of both passes, on a layer the camera doesn't see, and are
      // drawn after them with their own wire material: the override would lose their placement shader
      const flaps: THREE.Mesh[] = []
      scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData.wireMaterial) flaps.push(o as THREE.Mesh)
      })
      const layers = flaps.map((f) => f.layers.mask)
      for (const f of flaps) f.layers.set(WIRE_FLAPS)
      const bg = scene.background
      scene.background = wire.bg
      scene.overrideMaterial = wire.fill
      gl.render(scene, camera)
      const fillCalls = gl.info.render.calls
      // no background on the second pass: a colour background clears the frame (and the fill's depth) regardless
      scene.background = null
      scene.overrideMaterial = wire.edges
      const autoClear = gl.autoClear
      gl.autoClear = false
      gl.render(scene, camera)
      scene.overrideMaterial = null
      if (flaps.length) {
        const own = flaps.map((f) => f.material)
        flaps.forEach((f) => (f.material = f.userData.wireMaterial as THREE.Material))
        const cameraLayers = camera.layers.mask
        camera.layers.set(WIRE_FLAPS)
        gl.render(scene, camera)
        camera.layers.mask = cameraLayers
        flaps.forEach((f, i) => (f.material = own[i]!))
      }
      flaps.forEach((f, i) => (f.layers.mask = layers[i]!))
      gl.autoClear = autoClear
      scene.background = bg
      // wireframes draw three lines per triangle, and count as lines; the fill pass drew each triangle once more
      controls.stats.triangles = gl.info.render.lines / 3
      controls.stats.calls = gl.info.render.calls - fillCalls
      return
    }
    controls.stats.calls = gl.info.render.calls
  }, 1)
  return null
}

/** Advance the animation clock; returns the animation-time step (0 while paused). */
export function advance(c: AnimControls, dt: number) {
  if (!c.playing) return 0
  const step = Math.min(dt, 0.1) * c.speed
  c.time += step
  return step
}

const defaults = (spec: AnimSpec) => Object.fromEntries(spec.channels.map((ch) => [ch.key, ch.value]))

// The panel's choices survive a remount or a reload of the tab (a dev-server hot reload that can't patch in place
// remounts the page): kept per piñata in sessionStorage, with the ?clip= they were made under, so following a link
// with a different ?clip= still starts on that clip. Storage may be unavailable (private mode): then it just resets.
interface Saved {
  clip: string
  values: Record<string, number>
  speed: number
  urlClip: string | null
}
const storeKey = (spec: AnimSpec) => `pinata-anim:${spec.pinata}`
function load(spec: AnimSpec, urlClip: string | undefined): Saved | null {
  try {
    const raw = sessionStorage.getItem(storeKey(spec))
    const saved = raw ? (JSON.parse(raw) as Saved) : null
    return saved && saved.urlClip === (urlClip ?? null) ? saved : null
  } catch {
    return null
  }
}
function save(spec: AnimSpec, c: AnimControls, urlClip: string | undefined) {
  try {
    const saved: Saved = { clip: c.clip, values: c.values, speed: c.speed, urlClip: urlClip ?? null }
    sessionStorage.setItem(storeKey(spec), JSON.stringify(saved))
  } catch {
    // no storage: nothing to keep
  }
}

/**
 * The controls object and the panel to render next to the canvas. The object lives as long as the page: useState
 * keeps it through re-renders and hot reloads. (A useMemo is rebuilt on a hot reload, which handed the scene fresh
 * defaults, back on the first clip, while the panel still showed the old choices.) A new spec (a hot-reloaded page)
 * or a new ?clip= updates it in place, keeping whatever has been set in the panel.
 */
export function useAnimControls(
  spec: AnimSpec,
  { hidden = false, clip, variants }: { hidden?: boolean; clip?: string; variants?: AnimVariants | AnimVariants[] } = {},
): { controls: AnimControls; panel: ReactNode } {
  const [controls] = useState<AnimControls>(() => {
    const saved = load(spec, clip)
    return {
      playing: true,
      speed: saved?.speed ?? 1,
      time: 0,
      clip: saved && spec.clips.some((c) => c.key === saved.clip) ? saved.clip : (clip ?? spec.clips[0]?.key ?? ''),
      values: { ...defaults(spec), ...Object.fromEntries(Object.entries(saved?.values ?? {}).filter(([k]) => spec.channels.some((ch) => ch.key === k))) },
      stats: { triangles: 0, calls: 0 },
      wire: false,
    }
  })
  const seen = useRef({ spec, clip })
  if (seen.current.spec !== spec) {
    if (spec.clips.length && !spec.clips.some((c) => c.key === controls.clip)) controls.clip = spec.clips[0]!.key
    const kept = Object.entries(controls.values).filter(([k]) => spec.channels.some((ch) => ch.key === k))
    controls.values = { ...defaults(spec), ...Object.fromEntries(kept) }
  }
  if (seen.current.clip !== clip && clip) {
    controls.clip = clip
    controls.time = 0
  }
  seen.current = { spec, clip }
  const panel = hidden ? null : <AnimPanel spec={spec} controls={controls} variants={variants} onChange={() => save(spec, controls, clip)} />
  return { controls, panel }
}

const fmt = (v: number, step = 0.01) => v.toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : 2)

/** Reads everything it shows from `controls` (no copies in state that could drift from what the scene plays). */
function AnimPanel({ spec, controls, variants, onChange }: { spec: AnimSpec; controls: AnimControls; variants?: AnimVariants | AnimVariants[]; onChange: () => void }) {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  // every change: show it, and keep it for a remount
  const rerender = () => {
    bump()
    onChange()
  }
  const [open, setOpen] = useState(true)
  const { playing, speed, values, clip, wire } = controls
  const scrub = useRef<HTMLInputElement>(null)
  const clock = useRef<HTMLOutputElement>(null)
  const tris = useRef<HTMLOutputElement>(null)

  // the scrubber and readout follow the clock without re-rendering
  useEffect(() => {
    let id = 0
    const tick = () => {
      const t = controls.time % spec.duration
      if (scrub.current && document.activeElement !== scrub.current) scrub.current.value = String(t)
      if (clock.current) clock.current.textContent = `${t.toFixed(2)} s`
      if (tris.current) tris.current.textContent = `${controls.stats.triangles.toLocaleString('en-US')} triangles · ${controls.stats.calls} draw calls`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [controls, spec])

  const play = (on: boolean) => {
    controls.playing = on
    rerender()
  }
  // space toggles play, unless typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target instanceof HTMLElement && e.target.closest('input, button, select, textarea'))) return
      e.preventDefault()
      play(!controls.playing)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls])

  const setValue = (key: string, v: number) => {
    controls.values = { ...controls.values, [key]: v }
    rerender()
  }
  const reset = () => {
    controls.values = defaults(spec)
    controls.speed = 1
    controls.time = 0
    play(true)
  }

  return (
    <section className={s.panel} aria-label="Animation controls">
      <div className={s.pick}>
        <label className={s.field}>
          <span className={s.label}>Piñata</span>
          <select
            value={isHuman(spec.pinata) ? HUMANS_ENTRY.key : spec.pinata}
            // a full page load: each study page builds its own scene and its own search params
            onChange={(e) => window.location.assign([...ANIMALS, HUMANS_ENTRY].find((p) => p.key === e.target.value)!.to)}
          >
            <optgroup label="Animals">
              {ANIMALS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </optgroup>
            <option value={HUMANS_ENTRY.key}>{HUMANS_ENTRY.label}</option>
          </select>
        </label>
        {(Array.isArray(variants) ? variants : variants ? [variants] : [])
          .filter((vs) => vs.options.length > 1)
          .map((vs) => (
            <label key={vs.label ?? 'Variant'} className={s.field}>
              <span className={s.label}>{vs.label ?? 'Variant'}</span>
              {/* the page swaps the model in place: the clip and its time carry on */}
              <select value={vs.value} onChange={(e) => vs.onChange(e.target.value)}>
                {vs.options.map((v) => (
                  <option key={v.key} value={v.key}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        {spec.clips.length > 1 && (
          <label className={s.field}>
            <span className={s.label}>Animation</span>
            <select
              value={clip}
              onChange={(e) => {
                // a new clip starts from its beginning
                controls.clip = e.target.value
                controls.time = 0
                rerender()
              }}
            >
              {spec.clips.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className={s.statsRow}>
        <output ref={tris} className={s.stats} aria-live="off" />
        <label className={s.check}>
          <input
            type="checkbox"
            checked={wire}
            onChange={(e) => {
              controls.wire = e.target.checked
              rerender()
            }}
          />
          Mesh only
        </label>
      </div>
      <header className={s.head}>
        <button type="button" className={s.play} onClick={() => play(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input
          ref={scrub}
          className={s.scrub}
          type="range"
          min={0}
          max={spec.duration}
          step={0.01}
          defaultValue={0}
          aria-label="Time"
          onChange={(e) => {
            // scrubbing pauses, so the pose holds where you leave it
            play(false)
            controls.time = Number(e.target.value)
          }}
        />
        <output ref={clock} className={s.clock}>
          0.00 s
        </output>
        <button type="button" className={s.toggle} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Hide' : 'Controls'}
        </button>
      </header>
      {open && (
        <div className={s.rows}>
          <Row
            label="Speed"
            value={speed}
            min={0}
            max={2}
            step={0.05}
            unit="×"
            onChange={(v) => {
              controls.speed = v
              rerender()
            }}
          />
          {spec.channels.filter((ch) => !ch.only || ch.only.includes(clip)).map((ch) =>
            ch.toggle ? (
              <Switch
                key={ch.key}
                label={ch.label}
                on={(values[ch.key] ?? ch.value) > 0.5}
                locked={ch.locked?.includes(clip) ? (ch.lockedNote ?? '') : null}
                onChange={(on) => setValue(ch.key, on ? 1 : 0)}
              />
            ) : (
            <Row
              key={ch.key}
              label={ch.label}
              value={values[ch.key] ?? ch.value}
              min={ch.min ?? 0}
              max={ch.max ?? 2}
              step={ch.step ?? 0.05}
              unit={ch.unit ?? '×'}
              onChange={(v) => setValue(ch.key, v)}
            />
            ),
          )}
          <button type="button" className={s.reset} onClick={reset}>
            Reset
          </button>
        </div>
      )}
    </section>
  )
}

/** a channel that is on or off; `locked` (a note) greys it out for the current animation */
function Switch(props: { label: string; on: boolean; locked: string | null; onChange: (on: boolean) => void }) {
  const { label, on, locked, onChange } = props
  return (
    <label className={s.switchRow} title={locked ?? undefined}>
      <input type="checkbox" checked={on} disabled={locked !== null} onChange={(e) => onChange(e.target.checked)} />
      <span className={s.label}>{label}</span>
      {locked !== null && <span className={s.note}>{locked}</span>}
    </label>
  )
}

function Row(props: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  const { label, value, min, max, step, unit, onChange } = props
  return (
    <label className={s.row}>
      <span className={s.label}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className={s.value}>
        {fmt(value, step)}
        {unit}
      </span>
    </label>
  )
}
