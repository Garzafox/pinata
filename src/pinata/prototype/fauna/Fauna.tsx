// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53), and a health bar while it's in a fight, marked
// at its daze line (decision 117). Hit, it squashes and holds still for the hit-stop; dazed, stars circle its head.
// The pickups and the food on the ground are ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { isFood } from '../mundo/items'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import { usePrecompile } from './precompile'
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
/** s since it was last hurt that it still counts as in a fight (its health bar shows) */
const IN_FIGHT = 10

/** a five-pointed paper star, flat, for a dazed piñata's halo */
function starShape(r: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const d = i % 2 ? r * 0.45 : r
    if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d)
    else s.moveTo(Math.cos(a) * d, Math.sin(a) * d)
  }
  return new THREE.ShapeGeometry(s)
}
const STAR = starShape(0.07)
const STAR_PAPER = new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#6b4f00', side: THREE.DoubleSide, roughness: 0.8 })

/** three stars circling over a dazed piñata's head */
function Stars({ wild, at }: { wild: Wild; at: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame((st) => {
    const s = g.current
    if (!s) return
    s.visible = wild.dazed > 0
    if (s.visible) s.rotation.y = st.clock.elapsedTime * 3
  })
  return (
    <group ref={g} position={[0, at, 0]} visible={false}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={STAR} material={STAR_PAPER} position={[Math.cos((i * Math.PI * 2) / 3) * 0.28, Math.sin(i * 2) * 0.04, Math.sin((i * Math.PI * 2) / 3) * 0.28]} />
      ))}
    </group>
  )
}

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
  const life = useRef<HTMLSpanElement>(null)
  const lifeFill = useRef<HTMLSpanElement>(null)
  const body = useRef<THREE.Group>(null)
  const shown = useRef('')
  // the model's programs are made while it's hidden; the body group holds only the model (Stars and the label are shared)
  const ready = usePrecompile(body)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    // off-screen or far: not drawn, label included (drei's Html doesn't follow its parent's visibility)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(wild.x, g.position.y + kind.labelAt / 2, wild.z), kind.labelAt)
    const seen = camera.position.distanceTo(g.position) <= FAR && frustum.intersectsSphere(ball) && ready()
    g.visible = seen
    if (tag.current) tag.current.style.display = seen && (label || selected) ? '' : 'none'
    // the heart meter: its trust, while you hold food near it or it's selected
    const hand = sim.hand
    const holding = !!hand && hand !== 'bat' && isFood(hand) && Math.hypot(gardener.pos.x - wild.x, gardener.pos.z - wild.z) < HEARTS_NEAR
    if (hearts.current) hearts.current.style.display = seen && wild.trust > 0 && (selected || holding) ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    // in a fight: its health, red once under the daze line
    const health = wild.hp / wild.genes.body.health
    if (life.current) {
      life.current.style.display = seen && (wild.sinceHurt < IN_FIGHT || wild.dazed > 0) ? '' : 'none'
      life.current.toggleAttribute('data-low', health <= kind.catching.dazeAt)
    }
    if (lifeFill.current) lifeFill.current.style.width = `${Math.max(0, Math.min(100, health * 100))}%`
    if (!seen) return
    g.rotation.y = wild.yaw
    // hit: squashed and still for the hit-stop
    body.current?.scale.set(wild.frozen > 0 ? 1.1 : 1, wild.frozen > 0 ? 0.88 : 1, wild.frozen > 0 ? 1.1 : 1)
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.frozen > 0 ? 0 : wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = wild.dazed > 0 ? `Nv ${wild.level} · 💫 dazed` : `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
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
      <group ref={body}>
        <group scale={kind.scale}>
          <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
        </group>
      </group>
      <Stars wild={wild} at={kind.labelAt * 0.8} />
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
          <span ref={hearts} className={s.hearts} style={{ display: 'none' }}>
            <span ref={fill} />
          </span>
          <span ref={life} className={s.life} style={{ display: 'none' }}>
            <span ref={lifeFill} />
            <span className={s.dazeMark} style={{ left: `${kind.catching.dazeAt * 100}%` }} />
          </span>
        </span>
      </Html>
    </group>
  )
}
