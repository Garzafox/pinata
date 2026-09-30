// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position; each piñata is its kind's model (models.tsx) set on the ground where its body
// is, playing its body state's clip. Tapping one selects it for the debug panel (FaunaPanel.tsx); a label over each
// shows what it's doing.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import type * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  useFrame((_, raw) => {
    const v = sim.version
    sim.tick(Math.min(raw, 0.1), gardener.pos.x, gardener.pos.z)
    if (sim.version !== v) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'piñatas' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, ground, selected, onSelect, label }: { wild: Wild; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(() => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    if (tag.current) tag.current.textContent = `${INTENT_ICON[wild.intent]} ${wild.intent}`
  })
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(wild.id)
  }
  return (
    <group ref={group} onClick={pick}>
      <group scale={kind.scale}>
        <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
      </group>
      {(label || selected) && (
        <Html position={[0, kind.labelAt, 0]} center zIndexRange={[5, 0]}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
        </Html>
      )}
    </group>
  )
}
