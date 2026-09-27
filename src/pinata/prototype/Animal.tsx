// PROTOTYPE — assembles a blueprint with a style kit and drives its walk cycle.
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AXO_SPLAY, type Blueprint, type GroupName } from './blueprints'
import type { Kit } from './styles'

/** How fast it's walking, 0 (idle) … ~2 (running). Read every frame; a ref, not React state. */
export type Motion = { speed: number }

const ORDER: GroupName[] = ['legFL', 'legFR', 'legBL', 'legBR', 'body']

export function Animal({ bp, kit, motion }: { bp: Blueprint; kit: Kit; motion: React.RefObject<Motion> }) {
  const root = useRef<THREE.Group>(null)
  const g = useRef<Partial<Record<GroupName, THREE.Group | null>>>({})
  const phase = useRef(Math.random() * 10)
  const { Part } = kit

  useFrame((st, dt) => {
    const d = Math.min(dt, 0.1)
    const speed = motion.current?.speed ?? 0
    const w = Math.min(1, speed) // amplitude grows with speed, then saturates
    const k = 1 - Math.exp(-12 * d)
    const G = kit.gait
    const pace = (bp.pace ?? 1) * (bp.kind === 'axolotl' ? 0.8 : bp.kind === 'hopper' ? 0.75 : 1)
    // flyers keep beating their wings even when hovering in place
    phase.current += d * Math.PI * 2 * G.freq * (bp.kind === 'flyer' ? Math.max(speed, 0.6) : Math.max(speed, 0.0001)) * pace
    const ph = phase.current
    const t = st.clock.elapsedTime
    const s = Math.sin(ph)
    const r = g.current
    const set = (name: GroupName, axis: 'x' | 'y' | 'z', target: number) => {
      const o = r[name]
      if (o) o.rotation[axis] += (target - o.rotation[axis]) * k
    }
    const base = (name: GroupName, axis: 'x' | 'y' | 'z') => bp.groups[name]?.rot?.[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] ?? 0

    if (bp.kind === 'quad') {
      // trot: diagonal pairs move together
      set('legFL', 'x', s * G.amp * w)
      set('legBR', 'x', s * G.amp * w)
      set('legFR', 'x', -s * G.amp * w)
      set('legBL', 'x', -s * G.amp * w)
    } else if (bp.kind === 'bird') {
      set('legFL', 'x', s * G.amp * 1.1 * w)
      set('legFR', 'x', -s * G.amp * 1.1 * w)
      set('wingL', 'z', -0.05 - Math.abs(Math.sin(ph * 2)) * 0.35 * w)
      set('wingR', 'z', 0.05 + Math.abs(Math.sin(ph * 2)) * 0.35 * w)
    } else if (bp.kind === 'hopper') {
      // launch off both back legs together, reach with the front ones, pitch through the arc
      const air = Math.max(0, s)
      set('legBL', 'x', (s > 0 ? -1.0 * air : 0.35 * -s) * w)
      set('legBR', 'x', (s > 0 ? -1.0 * air : 0.35 * -s) * w)
      set('legFL', 'x', (s > 0 ? 0.7 * air : -0.2 * -s) * w)
      set('legFR', 'x', (s > 0 ? 0.7 * air : -0.2 * -s) * w)
      set('body', 'x', -Math.cos(ph) * 0.18 * w)
    } else if (bp.kind === 'flyer') {
      const beat = Math.sin(ph * (bp.flap ?? 2))
      set('wingL', 'z', 0.15 + beat * (bp.flap && bp.flap > 3 ? 0.9 : 1.1))
      set('wingR', 'z', -0.15 - beat * (bp.flap && bp.flap > 3 ? 0.9 : 1.1))
      set('body', 'x', 0.3 * w)
    } else {
      // axolotl: legs splayed out sideways, rowing; the whole body wiggles
      for (const [name, side, off] of [['legFL', 1, 0], ['legBR', -1, 0], ['legFR', -1, Math.PI], ['legBL', 1, Math.PI]] as const) {
        set(name, 'z', side * AXO_SPLAY)
        set(name, 'x', Math.sin(ph + off) * 0.6 * w)
      }
      set('body', 'y', s * 0.14 * w)
      set('tail', 'y', -Math.sin(ph - 0.9) * (0.25 + 0.4 * w))
      set('head', 'y', -s * 0.1 * w)
    }

    const body = r.body
    if (body) {
      body.position.y = Math.abs(Math.sin(ph)) * G.bob * w + (speed === 0 ? Math.sin(t * 2.2) * 0.008 : 0)
      if (bp.kind === 'quad' || bp.kind === 'bird') body.rotation.z = s * (G.roll + (bp.kind === 'bird' ? 0.08 : 0)) * w
    }
    if (bp.kind !== 'axolotl' && bp.kind !== 'flyer') {
      set('head', 'x', base('head', 'x') + Math.sin(ph * 2) * G.nod * w + (speed === 0 ? Math.sin(t * 0.9) * 0.04 : 0))
      set('tail', 'y', Math.sin(ph * (bp.kind === 'bird' ? 1 : 2)) * (0.15 + 0.35 * w) + (speed === 0 ? Math.sin(t * 1.5) * 0.2 : 0))
    }
    // the rooster's head-bob: thrust forward, hold, pull back
    if (bp.kind === 'bird' && r.head) r.head.position.z = (bp.groups.head?.at[2] ?? 0) + Math.max(0, Math.sin(ph * 2)) * 0.06 * w
    if (root.current) {
      if (bp.kind === 'flyer') root.current.position.y = (bp.hover ?? 1) + Math.sin(t * 1.7 + ph * 0.05) * 0.08
      else if (bp.kind === 'hopper') root.current.position.y = Math.max(0, s) * 0.3 * w
      else root.current.position.y = Math.abs(Math.sin(ph)) * G.hop * w
    }
  })

  const groups = Object.entries(bp.groups) as [GroupName, NonNullable<Blueprint['groups'][GroupName]>][]
  const attached: GroupName[] = ['head', 'tail', 'wingL', 'wingR']
  const renderGroup = ([name, grp]: [GroupName, NonNullable<Blueprint['groups'][GroupName]>]) => (
    <group key={name} position={grp.at} rotation={grp.rot} ref={(o) => void (g.current[name] = o)}>
      {grp.parts.map((part, i) => (
        <Part key={i} part={part} accent={bp.accent} pattern={bp.pattern} skin={grp.parts[0]!.c} />
      ))}
      {/* head, tail and wings ride on the body */}
      {name === 'body' && groups.filter(([n]) => attached.includes(n)).map(renderGroup)}
    </group>
  )

  return <group ref={root}>{groups.filter(([n]) => ORDER.includes(n)).map(renderGroup)}</group>
}
