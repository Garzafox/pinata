// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, turning on a plinth; beside it (under it on a phone) one row per slot with ◀ ▶, a swatch per
// colour the part uses opening a Saner palette (./PartColors.tsx), the body shapes, Idle / Walk, Sorpréndeme (a random outfit), and the perf panel
// (P). Every change is saved, and the jardín's gardener wears it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { preloadBaked } from '../paper/bake'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import type { Colors, Slot } from './contract'
import { Dressed } from './Dressed'
import { BODIES, type BodyKey, type Outfit, colorsOf, normalize, partRequest, partsIn, randomOutfit, saveOutfit, skinRequest, worn } from './outfit'
import { PARTS } from './parts'
import { PartColors } from './PartColors'
import s from './Vestidor.module.css'

const SLOT_ROWS: { slot: Slot; label: string; optional: boolean }[] = [
  { slot: 'mask', label: 'Máscara', optional: false },
  { slot: 'top', label: 'Arriba', optional: false },
  { slot: 'bottom', label: 'Abajo', optional: false },
  { slot: 'dress', label: 'Vestido', optional: true },
  { slot: 'shoes', label: 'Zapatos', optional: true },
  { slot: 'extra', label: 'Encima', optional: true },
]

// the camera: framed for the tallest topper (the Curandera's moon reaches ~y 2.1, the star's cone ~y 1.95), feet to
// crown with a little margin — used by both the shot mode and the interactive mode, so there's one place to retune it.
const CAMERA_POSITION: [number, number, number] = [3.8, 1.7, 1.9]
const CAMERA_TARGET: [number, number, number] = [0, 1.05, 0]

/** turns the figure slowly while nobody's dragging */
function Plinth({ children, spin }: { children: React.ReactNode; spin: boolean }) {
  const g = useMemo(() => new THREE.Group(), [])
  useFrame((_, dt) => void (spin && (g.rotation.y += dt * 0.35)))
  return <primitive object={g}>{children}</primitive>
}

/** the outfit ◀ (d = -1) or ▶ (d = 1) on a slot's row leads to: a dress takes the top and bottom slots, and choosing a
 *  top or bottom takes the dress off */
function stepped(outfit: Outfit, slot: Slot, optional: boolean, d: number): Outfit {
  const list: (string | null)[] = [...(optional ? [null] : []), ...partsIn(slot).map((p) => p.key)]
  const current = outfit[slot]
  const next = list[(list.indexOf(current) + d + list.length) % list.length] ?? null
  if (slot === 'dress') return { ...outfit, dress: next, top: next ? null : (outfit.top ?? partsIn('top')[0]!.key), bottom: next ? null : (outfit.bottom ?? partsIn('bottom')[0]!.key) }
  const o: Outfit = { ...outfit, ...(slot === 'top' || slot === 'bottom' ? { dress: null } : {}) }
  ;(o as Record<Slot, string | null>)[slot] = next
  return o
}

// shot mode: walking, not frozen, so a screenshot shows the parts' own bones moving
export function VestidorStage({ initial, shot, onDone, walk = false }: { initial: Outfit; shot: boolean; onDone?: () => void; walk?: boolean }) {
  const [outfit, setOutfitState] = useState(initial)
  // the one open palette on the panel: a slot and which of its part's colours
  const [palette, setPalette] = useState<{ slot: Slot; i: number } | null>(null)
  const [clip, setClip] = useState<'idle' | 'walk'>(shot && walk ? 'walk' : 'idle')
  const [spin, setSpin] = useState(!shot)
  const perf = usePerf()
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  anim.clip = clip
  const setOutfit = (o: Outfit) => {
    const n = normalize(o)
    setOutfitState(n)
    saveOutfit(n)
  }
  // the figure is still loading the outfit asked for (Dressed says so): the panel shows it, and nothing is fetched ahead
  const [pending, setPending] = useState(false)
  // the row last stepped, until what its ◀ and ▶ reach next has been fetched ahead
  const ahead = useRef<{ slot: Slot; optional: boolean } | null>(null)
  const step = (slot: Slot, optional: boolean, d: number) => {
    ahead.current = { slot, optional }
    setOutfit(stepped(outfit, slot, optional, d))
  }
  // what ◀ and ▶ of the row just stepped reach from here, fetched ahead once the stepped outfit is drawn (idle work, after
  // the frame): each would-be outfit's parts and the skin variant it asks for, so the next click on that row finds them
  // in the memo. Only that row, and only after a step (not a recolour or a body shape): on the dev server a bake runs
  // in its one process, the slowest (the mandil) for half a minute, and every row's would-be outfits held up the next
  // real click and everyone else's pages. Not an extra fitted over a bottom or dress (`over`): a bake of its own for each
  // pair, the slowest of all. Not in a build, which has no baked vestidor files: there a fetch ahead would build in the page.
  // Not in a shot: it has no buttons. Asking again for one already fetched or on its way fetches nothing.
  useEffect(() => {
    const row = ahead.current
    if (shot || !import.meta.env.DEV || pending || !row) return
    const fetchAhead = () => {
      ahead.current = null
      const get = (req: Parameters<typeof preloadBaked<'vestidor'>>[1]) =>
        preloadBaked('vestidor', req).catch((err) => console.warn('[vestidor] fetching ahead failed', err))
      for (const d of [-1, 1]) {
        const o = normalize(stepped(outfit, row.slot, row.optional, d))
        // as Dressed will ask for them (the ones this outfit already wears are in the memo: nothing is fetched)
        for (const k of worn(o)) {
          const req = partRequest(o, k)
          if (!req.over) void get(req)
        }
        const { sleeve, legsFrom, legsTo } = skinRequest(o)
        // in Skin's order, so the request (and its memo key) is the one Skin will make
        void get({ skin: { sleeve, legsFrom, legsTo } })
      }
    }
    // Safari has no requestIdleCallback
    if (!('requestIdleCallback' in globalThis)) {
      const t = setTimeout(fetchAhead, 200)
      return () => clearTimeout(t)
    }
    const h = requestIdleCallback(fetchAhead, { timeout: 1000 })
    return () => cancelIdleCallback(h)
    // runs when the figure has caught up (pending turns false): `outfit` is then the one drawn, and a recolour or a body
    // shape (which load nothing) mustn't fetch ahead again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, shot])
  const recolor = (key: string, i: 0 | 1 | 2 | 3, c: string) => {
    const now = [...colorsOf(outfit, key)] as Colors
    now[i] = c
    setOutfit({ ...outfit, colors: { ...outfit.colors, [key]: now } })
  }

  return (
    <div className={s.page} data-shot={shot}>
      <div className={s.stage} onPointerDown={() => setSpin(false)}>
        <Canvas flat dpr={[1, 2]} camera={{ position: CAMERA_POSITION, fov: 30, near: 0.05, far: 50 }}>
          <color attach="background" args={['#f6d9c4']} />
          <ambientLight intensity={0.6} />
          <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
          <directionalLight position={[4, 6, 3]} intensity={2.1} />
          <Plinth spin={spin}>
            <Dressed outfit={outfit} anim={anim} freeze={shot && !walk} onPending={setPending} />
          </Plinth>
          <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}>
            <circleGeometry args={[0.6, 48]} />
            <meshStandardMaterial color="#e8c3a8" roughness={1} />
          </mesh>
          <OrbitControls target={CAMERA_TARGET} enablePan={false} minDistance={1.2} maxDistance={6} />
          <PerfProbe perf={perf} />
        </Canvas>
      </div>
      {!shot && (
        <aside className={s.panel} aria-label="Vestidor">
          <header className={s.head}>
            <strong>Vestidor</strong>
            <span className={s.loading} role="status">
              {pending ? 'cargando…' : ''}
            </span>
            {onDone && (
              <button type="button" className={s.done} onClick={onDone}>
                Al jardín →
              </button>
            )}
          </header>
          {SLOT_ROWS.map(({ slot, label, optional }) => {
            const key = outfit[slot]
            if (!partsIn(slot).length) return null
            const part = key ? PARTS[key] : null
            return (
              <section key={slot} className={s.slot}>
                <div className={s.row}>
                  <span className={s.label}>{label}</span>
                  <button type="button" aria-label={`${label}: anterior`} onClick={() => step(slot, optional, -1)}>
                    ◀
                  </button>
                  <span className={s.name}>{part ? part.name : slot === 'shoes' ? 'Descalzo' : '—'}</span>
                  <button type="button" aria-label={`${label}: siguiente`} onClick={() => step(slot, optional, 1)}>
                    ▶
                  </button>
                </div>
                {part && (
                  <PartColors
                    part={part}
                    colors={colorsOf(outfit, part.key)}
                    open={palette?.slot === slot ? palette.i : null}
                    onOpen={(i) => setPalette(i === null ? null : { slot, i })}
                    onPick={(i, c) => recolor(part.key, i, c)}
                  />
                )}
              </section>
            )
          })}
          <section className={s.slot}>
            <span className={s.label}>Cuerpo</span>
            <div className={s.chips}>
              {(Object.keys(BODIES) as BodyKey[]).map((b) => (
                <button key={b} type="button" aria-pressed={outfit.body === b} onClick={() => setOutfit({ ...outfit, body: b })}>
                  {BODIES[b].name}
                </button>
              ))}
            </div>
          </section>
          <div className={s.chips}>
            <button type="button" aria-pressed={clip === 'idle'} onClick={() => setClip('idle')}>
              Quieto
            </button>
            <button type="button" aria-pressed={clip === 'walk'} onClick={() => setClip('walk')}>
              Caminando
            </button>
            <button type="button" className={s.random} onClick={() => setOutfit(randomOutfit())}>
              ✨ Sorpréndeme
            </button>
          </div>
        </aside>
      )}
      {!shot && <PerfPanel perf={perf} startOpen={false} />}
    </div>
  )
}
