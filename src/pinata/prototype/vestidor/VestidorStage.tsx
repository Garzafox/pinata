// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, turning on a plinth; beside it (under it on a phone) one row per slot with ◀ ▶, three colour
// chips per part from a Saner palette, the body shapes, Idle / Walk, Sorpréndeme (a random outfit), and the perf panel
// (P). Every change is saved, and the jardín's gardener wears it.
import { useMemo, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import type { Colors, Slot } from './contract'
import { Dressed } from './Dressed'
import { BODIES, type BodyKey, type Outfit, colorsOf, normalize, partsIn, randomOutfit, saveOutfit } from './outfit'
import { PARTS } from './parts'
import s from './Vestidor.module.css'

/** a Saner-style palette: saturated pinks and magentas, vermilion, purple, jaguar yellow, turquoise, and the grounds */
const PALETTE: { hex: string; name: string }[] = [
  { hex: '#e8488a', name: 'rosa mexicano' },
  { hex: '#c72970', name: 'magenta' },
  { hex: '#e8452c', name: 'bermellón' },
  { hex: '#f28c1b', name: 'naranja' },
  { hex: '#f5c22b', name: 'amarillo' },
  { hex: '#8e5bd6', name: 'morado' },
  { hex: '#22b3b0', name: 'turquesa' },
  { hex: '#2fb5ad', name: 'verde agua' },
  { hex: '#212b61', name: 'índigo' },
  { hex: '#303d6b', name: 'azul marino' },
  { hex: '#43c03c', name: 'verde' },
  { hex: '#f5ebd6', name: 'crema' },
  { hex: '#f7f5ed', name: 'blanco' },
  { hex: '#7a4a26', name: 'café' },
  { hex: '#1d1a1c', name: 'negro' },
  { hex: '#dbcca8', name: 'arena' },
]
const SLOT_ROWS: { slot: Slot; label: string; optional: boolean }[] = [
  { slot: 'mask', label: 'Máscara', optional: false },
  { slot: 'top', label: 'Arriba', optional: false },
  { slot: 'bottom', label: 'Abajo', optional: false },
  { slot: 'dress', label: 'Vestido', optional: true },
  { slot: 'shoes', label: 'Zapatos', optional: false },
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

export function VestidorStage({ initial, shot, onDone }: { initial: Outfit; shot: boolean; onDone?: () => void }) {
  const [outfit, setOutfitState] = useState(initial)
  const [clip, setClip] = useState<'idle' | 'walk'>('idle')
  const [spin, setSpin] = useState(!shot)
  const perf = usePerf()
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  anim.clip = clip
  const setOutfit = (o: Outfit) => {
    const n = normalize(o)
    setOutfitState(n)
    saveOutfit(n)
  }
  const step = (slot: Slot, optional: boolean, d: number) => {
    const list: (string | null)[] = [...(optional ? [null] : []), ...partsIn(slot).map((p) => p.key)]
    const current = outfit[slot]
    const next = list[(list.indexOf(current) + d + list.length) % list.length] ?? null
    // a dress takes the top and bottom slots; choosing a top or bottom takes the dress off
    if (slot === 'dress') setOutfit({ ...outfit, dress: next, top: next ? null : (outfit.top ?? partsIn('top')[0]!.key), bottom: next ? null : (outfit.bottom ?? partsIn('bottom')[0]!.key) })
    else {
      const o: Outfit = { ...outfit, ...(slot === 'top' || slot === 'bottom' ? { dress: null } : {}) }
      ;(o as Record<Slot, string | null>)[slot] = next
      setOutfit(o)
    }
  }
  const recolor = (key: string, i: 0 | 1 | 2, c: string) => {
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
            <Dressed outfit={outfit} anim={anim} freeze={shot} />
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
                  <span className={s.name}>{part ? part.name : '—'}</span>
                  <button type="button" aria-label={`${label}: siguiente`} onClick={() => step(slot, optional, 1)}>
                    ▶
                  </button>
                </div>
                {part && (
                  <div className={s.colors}>
                    {([0, 1, 2] as const).slice(0, part.tints).map((i) => (
                      <div key={i} className={s.swatches} role="radiogroup" aria-label={`${part.name}: color ${i + 1}`}>
                        {PALETTE.map((c) => (
                          <button
                            key={c.hex}
                            type="button"
                            role="radio"
                            aria-checked={colorsOf(outfit, part.key)[i] === c.hex}
                            aria-label={c.name}
                            title={c.name}
                            className={s.swatch}
                            style={{ background: c.hex }}
                            onClick={() => recolor(part.key, i, c.hex)}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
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
