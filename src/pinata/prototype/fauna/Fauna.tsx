// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53). The pickups and the food on the ground are
// ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { isFood } from '../mundo/items'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** m from the camera beyond which a wild piñata isn't drawn (its models switch off frustum culling, so they'd all draw) */
export const FAR = 60
const frustum = new THREE.Frustum()
const m4 = new THREE.Matrix4()
const ball = new THREE.Sphere()
const at = new THREE.Vector3()

/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  /** where the gardener may be shoved to */
  walkable: (x: number, z: number) => boolean
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  useFrame((_, raw) => {
    const v = sim.version
    const dt = Math.min(raw, 0.1)
    sim.tick(dt, gardener.pos.x, gardener.pos.z)
    const p = gardener.pos
    if ((sim.push.x || sim.push.z) && walkable(p.x + sim.push.x, p.z + sim.push.z)) p.set(p.x + sim.push.x, p.y, p.z + sim.push.z)
    if (sim.version !== v) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'fauna' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} sim={sim} gardener={gardener} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, sim, gardener, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; gardener: { pos: THREE.Vector3 }; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const shown = useRef('')
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    // off-screen or far: not drawn, label included (drei's Html doesn't follow its parent's visibility)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(wild.x, g.position.y + kind.labelAt / 2, wild.z), kind.labelAt)
    const seen = camera.position.distanceTo(g.position) <= FAR && frustum.intersectsSphere(ball)
    g.visible = seen
    if (tag.current) tag.current.style.display = seen && (label || selected) ? '' : 'none'
    // the heart meter: its trust, while you hold food near it or it's selected
    const hand = sim.hand
    const holding = !!hand && hand !== 'bat' && isFood(hand) && Math.hypot(gardener.pos.x - wild.x, gardener.pos.z - wild.z) < HEARTS_NEAR
    if (hearts.current) hearts.current.style.display = seen && wild.trust > 0 && (selected || holding) ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    if (!seen) return
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
    if (tag.current && (text !== shown.current || !tag.current.textContent)) {
      shown.current = text
      tag.current.textContent = text
    }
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
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
          <span ref={hearts} className={s.hearts} style={{ display: 'none' }}>
            <span ref={fill} />
          </span>
        </span>
      </Html>
    </group>
  )
}
