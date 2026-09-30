// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows what it's doing, and its trust while you hold food or it's
// selected. Food on the ground and the pickups near you are marked with their icons until they're drawn in paper.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { ITEM_INFO, isFood } from '../mundo/items'
import type { Pickups } from '../mundo/pickups'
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

/** the pickups marked round the gardener: within MARK m, at most MARKS of them */
const MARK = 25
const MARKS = 40

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  pickups,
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
  pickups: Pickups | null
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
        <WildView key={w.id} wild={w} sim={sim} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
      <Marks sim={sim} pickups={pickups} gardener={gardener} ground={ground} />
    </group>
  )
}

/** the food on the ground and the pickups near the gardener, marked with their icons; refreshed four times a second, apart from the piñatas so they aren't redrawn with it */
function Marks({ sim, pickups, gardener, ground }: { sim: FaunaSim; pickups: Pickups | null; gardener: { pos: THREE.Vector3 }; ground: (x: number, z: number) => number }) {
  const [marks, setMarks] = useState<{ id: string; icon: string; x: number; z: number }[]>([])
  const since = useRef(0)
  useFrame((_, raw) => {
    if ((since.current += Math.min(raw, 0.1)) < 0.25) return
    since.current = 0
    const p = gardener.pos
    const lying = pickups ? pickups.near(p.x, p.z, MARK).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, MARKS) : []
    // by id, so walking (which reorders them by distance) doesn't redraw the piñatas
    const next = [...lying.map((q) => ({ id: q.id, icon: ITEM_INFO[q.item].icon, x: q.x, z: q.z })), ...sim.groundFood.map((f) => ({ id: `g${f.id}`, icon: ITEM_INFO[f.food].icon, x: f.x, z: f.z }))].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    setMarks((m) => (m.length === next.length && m.every((q, i) => q.id === next[i]!.id) ? m : next))
  })
  return (
    <>
      {marks.map((m) => (
        <Html key={m.id} position={[m.x, ground(m.x, m.z) + 0.15, m.z]} center style={{ pointerEvents: 'none' }} zIndexRange={[4, 0]}>
          <span className={s.mark}>{m.icon}</span>
        </Html>
      ))}
    </>
  )
}

function WildView({ wild, sim, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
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
    if (tag.current) tag.current.style.display = seen ? '' : 'none'
    if (!seen) return
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    // its trust shows while you hold food or it's selected; a tame one says so
    const hand = sim.hand
    const trust = wild.trust >= TAME ? ' · 💞 tame' : (selected || (hand && hand !== 'bat' && isFood(hand))) && wild.trust > 0 ? ` · ♥ ${Math.round(wild.trust)}` : ''
    const text = `${INTENT_ICON[wild.intent]} ${wild.intent}${trust}`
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
      {(label || selected) && (
        <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
        </Html>
      )}
    </group>
  )
}
