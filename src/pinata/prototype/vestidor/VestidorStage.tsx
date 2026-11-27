// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, turning on a plinth; beside it (under it on a phone) one row per slot with ◀ ▶, a swatch per
// colour the part uses opening a Saner palette (./PartColors.tsx), the body shapes, Idle / Walk, Sorpréndeme (a random outfit), and the perf panel
// (P). Every change is saved, and the jardín's gardener wears it.
import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import type { Colors, Slot } from './contract'
import { Dressed } from './Dressed'
import { type Row, useFetchAhead } from './fetchAhead'
import { BODIES, type BodyKey, type Outfit, colorsOf, normalize, partsIn, randomOutfit, saveOutfit, stepped } from './outfit'
import { PARTS } from './parts'
import { PartColors } from './PartColors'
import s from './Vestidor.module.css'

const SLOT_ROWS: (Row & { label: string })[] = [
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
  // the figure is still loading the outfit asked for (Dressed says so, from its first render: nothing is drawn until the
  // first outfit has loaded whole): the panel shows it, and nothing is fetched ahead meanwhile
  const [pending, setPending] = useState(true)
  // the row last stepped: its ◀ and ▶ are fetched ahead first
  const lastRow = useRef<Slot | null>(null)
  // an outfit that wears other parts is pending from the render that asks for it (Dressed only says so in its effect,
  // a render later: meanwhile the fetch ahead would have started from parts not drawn yet)
  const wear = (o: Outfit) => {
    if (SLOT_ROWS.some(({ slot }) => normalize(o)[slot] !== outfit[slot])) setPending(true)
    setOutfit(o)
  }
  const step = (slot: Slot, optional: boolean, d: number) => {
    lastRow.current = slot
    wear(stepped(outfit, slot, optional, d))
  }
  const surprise = () => {
    lastRow.current = null
    wear(randomOutfit())
  }
  useFetchAhead(outfit, pending, SLOT_ROWS, lastRow, import.meta.env.DEV && !shot)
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
            <button type="button" className={s.random} onClick={surprise}>
              ✨ Sorpréndeme
            </button>
          </div>
        </aside>
      )}
      {!shot && <PerfPanel perf={perf} startOpen={false} />}
    </div>
  )
}
