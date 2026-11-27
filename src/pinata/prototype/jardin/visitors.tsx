// PROTOTYPE — a piñata that notices the garden, visits, and moves in if it gets what it wants; any species (species.tsx)
// plays it.
//   away       not here; it comes once the garden has what it notices (and it hasn't just left)
//   visiting   comes in (flying down, or walking in over the hills), goes round the places it likes, a small chip of
//              its wants over it; given them all it moves in, else after a while it leaves, to try again later
//   leaving    heading back out
//   resident   lives here: goes round its places for good
// It gets about as every garden piñata does (wander.ts): flying straight to its spots, walking the ground (never into
// water, stepping round pieces), or walking and swimming. The chip is a row of icons, a few dozen pixels wide at any distance; tapping it (or the piñata) asks for its details,
// which the page shows in its panel rather than over the garden.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { usePrecompile } from '../fauna/precompile'
import type { AnimControls } from '../paper/AnimPanel'
import type { Facts } from './facts'
import type { GardenerState } from './gardener'
import { type Species, allMet, met } from './species'
import { type Heightfield, SPAN } from './terrain'
import { newWalker, wander, wanderWorld } from './wander'
import s from './Jardin.module.css'

export type Phase = 'away' | 'visiting' | 'leaving' | 'resident'

const VISIT_S = 45
const RETRY_S = 20

/** where a visitor comes in from and leaves to: down from the sky, or over the ground just outside the plot */
export function edgeOf(species: Species, groundY: (x: number, z: number) => number) {
  const a = Math.random() * Math.PI * 2
  const r = species.move === 'fly' ? 24 : SPAN / 2 + 2.5
  const x = Math.cos(a) * r
  const z = Math.sin(a) * r
  return new THREE.Vector3(x, species.move === 'fly' ? 7 : groundY(x, z), z)
}

export function Visitor({
  species,
  facts,
  field,
  blocked,
  phase,
  onPhase,
  onMoveIn,
  onSelect,
  gardener,
}: {
  species: Species
  facts: React.RefObject<Facts | null>
  field: Heightfield
  /** a tile a walker can't cross (a piece stands there) */
  blocked: (x: number, z: number) => boolean
  phase: Phase
  onPhase: (p: Phase) => void
  onMoveIn: (at: THREE.Vector3) => void
  onSelect: () => void
  /** exploring: the gardener, so walking up to a piñata that lives here shows who it is */
  gardener?: GardenerState | null
}) {
  const [near, setNear] = useState(false)
  const group = useRef<THREE.Group>(null)
  const model = useRef<THREE.Group>(null)
  // its programs are made while it's away, so its first arrival draws nothing new; the chips wait for it too (Html doesn't follow visibility)
  const ready = usePrecompile(model)
  const [shown, setShown] = useState(false)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: species.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [species])
  const st = useRef({ ...newWalker(), phase: 'away' as Phase, visitLeft: 0, cooldown: 1 + Math.random() * 3 })
  const world = useMemo(() => wanderWorld(species, field, blocked, facts), [species, field, blocked, facts])
  const haunt = world.haunt
  /** where it comes in from and leaves to: down from the sky, or over the hills outside the plot */
  const edge = () => edgeOf(species, world.groundY)
  const set = (p: Phase) => {
    st.current.phase = p
    onPhase(p)
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    const m = st.current
    const f = facts.current
    if (!g || !f) return

    if (m.phase === 'away') {
      g.visible = false
      m.cooldown -= dt
      if (m.cooldown <= 0 && species.notices(f)) {
        m.pos.copy(edge())
        m.target = haunt()?.p ?? null
        m.visitLeft = VISIT_S
        m.wait = 0
        set('visiting')
      }
      return
    }
    g.visible = ready()
    if (!shown && g.visible) setShown(true)

    if (m.phase === 'visiting') {
      if (allMet(species, f)) {
        onMoveIn(m.pos.clone())
        set('resident')
      } else if ((m.visitLeft -= dt) <= 0) {
        m.target = edge()
        m.wait = 0
        set('leaving')
      }
    }

    const w = wander(m, dt, world, m.phase === 'leaving')
    if (w.arrived && m.phase === 'leaving') {
      m.cooldown = RETRY_S
      set('away')
      return
    }
    anim.clip = w.clip
    g.position.set(m.pos.x, w.y, m.pos.z)
    g.rotation.y = m.yaw
    const close = !!gardener && Math.hypot(gardener.pos.x - m.pos.x, gardener.pos.z - m.pos.z) < 3
    if (close !== near) setNear(close)
  })

  const f = facts.current
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect()
  }
  return (
    <group ref={group} visible={false} onClick={pick}>
      <group ref={model}>
        <species.Model anim={anim} />
      </group>
      {shown && phase === 'resident' && near && (
        <Html position={[0, species.chipAt, 0]} center zIndexRange={[5, 0]}>
          <button type="button" className={s.chip2} onClick={onSelect}>
            {species.icon} {species.name} ♥
          </button>
        </Html>
      )}
      {shown && phase === 'visiting' && f && (
        <Html position={[0, species.chipAt, 0]} center zIndexRange={[5, 0]}>
          <button type="button" className={s.chip2} onClick={onSelect} aria-label={`${species.name}: what it wants`}>
            {species.wants.map((w) => (
              <span key={w.label} className={s.want} data-met={met(w, f)}>
                {w.icon}
              </span>
            ))}
          </button>
        </Html>
      )}
    </group>
  )
}
