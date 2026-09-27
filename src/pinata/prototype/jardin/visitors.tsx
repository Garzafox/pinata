// PROTOTYPE — a piñata that notices the garden, visits, and moves in if it gets what it wants; any species (species.tsx)
// plays it.
//   away       not here; it comes once the garden has what it notices (and it hasn't just left)
//   visiting   comes in (flying down, or walking in over the hills), goes round the places it likes, a small chip of
//              its wants over it; given them all it moves in, else after a while it leaves, to try again later
//   leaving    heading back out
//   resident   lives here: goes round its places for good
// It flies straight to its spots, or walks the ground (never into water, stepping round pieces), or walks and swims.
// The chip is a row of icons, a few dozen pixels wide at any distance; tapping it (or the piñata) asks for its details,
// which the page shows in its panel rather than over the garden.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { Facts } from './facts'
import type { GardenerState } from './gardener'
import { type Species, allMet, met } from './species'
import { type Heightfield, SPAN, WATER, hills, inPlot } from './terrain'
import s from './Jardin.module.css'

export type Phase = 'away' | 'visiting' | 'leaving' | 'resident'

const VISIT_S = 45
const RETRY_S = 20
const HALF = SPAN / 2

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
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: species.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [species])
  const st = useRef({
    phase: 'away' as Phase,
    pos: new THREE.Vector3(0, -50, 0),
    target: null as THREE.Vector3 | null,
    clip: null as string | null,
    wait: 0,
    visitLeft: 0,
    cooldown: 1 + Math.random() * 3,
    yaw: 0,
    t: 0,
  })

  const water = (x: number, z: number) => inPlot(x, z) && field.at(x, z) < WATER - 0.02
  /** the ground under a point: the shaped plot, or the hills beyond it; a swimmer floats at the surface */
  const groundY = (x: number, z: number) => {
    if (species.move === 'swim' && water(x, z)) return WATER - 0.1
    return Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : hills(x, z)
  }
  const passable = (x: number, z: number) => {
    if (species.move === 'fly') return true
    if (species.move === 'walk' && water(x, z)) return false
    return !blocked(x, z)
  }
  /** somewhere it likes, picked by weight among the kinds of place the garden has */
  const haunt = (): { p: THREE.Vector3; clip?: string } | null => {
    const f = facts.current
    if (!f) return null
    const open = species.haunts.filter((h) => f.spots[h.at].length)
    const total = open.reduce((a, h) => a + h.weight, 0)
    let r = Math.random() * total
    for (const h of open) {
      r -= h.weight
      if (r > 0) continue
      const list = f.spots[h.at]
      const p = list[Math.floor(Math.random() * list.length)]!.clone()
      // a little scatter, so two visits don't stand on the same spot
      if (species.move !== 'fly') p.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5))
      return { p, clip: h.clip }
    }
    return null
  }
  /** where it comes in from and leaves to: down from the sky, or over the hills outside the plot */
  const edge = () => {
    const a = Math.random() * Math.PI * 2
    const r = species.move === 'fly' ? 24 : 13.5
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    return new THREE.Vector3(x, species.move === 'fly' ? 7 : groundY(x, z), z)
  }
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
    m.t += dt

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
    g.visible = true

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

    if (m.wait > 0) {
      // at a spot: its clip there, or standing about
      m.wait -= dt
      anim.clip = m.clip ?? species.clips.idle
      if (m.wait <= 0) {
        const next = haunt()
        m.target = next?.p ?? null
        m.clip = next?.clip ?? null
      }
    } else if (m.target) {
      const inWater = species.move === 'swim' && water(m.pos.x, m.pos.z)
      anim.clip = inWater && species.clips.swim ? species.clips.swim : species.clips.move
      const dx = m.target.x - m.pos.x
      const dz = m.target.z - m.pos.z
      const dy = species.move === 'fly' ? m.target.y - m.pos.y : 0
      const dist = Math.hypot(dx, dy, dz)
      if (dist < 0.2) {
        if (m.phase === 'leaving') {
          m.cooldown = RETRY_S
          set('away')
          return
        }
        m.wait = 3 + Math.random() * 5
      } else {
        // turn toward the target (it faces +x at rest), stepping round what's in the way
        const want = Math.atan2(-dz, dx)
        let heading = want
        const step = Math.min(dist, species.speed * dt)
        if (species.move !== 'fly' && m.phase !== 'leaving') {
          heading = NaN
          for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
            const a = want + off
            if (passable(m.pos.x + Math.cos(a) * 0.4, m.pos.z - Math.sin(a) * 0.4)) {
              heading = a
              break
            }
          }
        }
        if (Number.isNaN(heading)) m.wait = 0.5 // boxed in: stop, then choose again
        else {
          let turn = heading - m.yaw
          turn = Math.atan2(Math.sin(turn), Math.cos(turn))
          m.yaw += turn * Math.min(1, dt * 4)
          m.pos.x += Math.cos(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
          m.pos.z -= Math.sin(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
          if (species.move === 'fly') m.pos.y += (dy / dist) * step
        }
      }
    } else {
      m.target = haunt()?.p ?? null
      if (!m.target) m.wait = 2
    }

    const y = species.move === 'fly' ? m.pos.y + (m.wait > 0 ? 0 : Math.sin(m.t * 5) * 0.08) : groundY(m.pos.x, m.pos.z)
    if (species.move !== 'fly') m.pos.y += (y - m.pos.y) * Math.min(1, dt * 8)
    g.position.set(m.pos.x, species.move === 'fly' ? y : m.pos.y, m.pos.z)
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
      <species.Model anim={anim} />
      {phase === 'resident' && near && (
        <Html position={[0, species.chipAt, 0]} center zIndexRange={[5, 0]}>
          <button type="button" className={s.chip2} onClick={onSelect}>
            {species.icon} {species.name} ♥
          </button>
        </Html>
      )}
      {phase === 'visiting' && f && (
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
