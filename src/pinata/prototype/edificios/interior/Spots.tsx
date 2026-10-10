// PROTOTYPE — an interior's spots on the stage (./types.ts): a paper diamond turning over each, in its kind's colour
// (K hides them), and, walking, the nearest one in reach as the HUD's prompt; E there "uses" it (for now: its line,
// until phase 6 gives the spots their NPCs and games).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../../jardin/gardener'
import type { Spot, SpotKind } from './types'

export const SPOT_COLOURS: Record<SpotKind, string> = {
  npc: '#f2d23c',
  vendor: '#3fae72',
  activity: '#e2423b',
  game: '#7b4fc4',
  seat: '#2f8fce',
  pickup: '#f0a630',
  pinata: '#d9479b',
  door: '#f4f1ea',
}

export function SpotMarkers({ spots, show, gardener, active, onPrompt }: { spots: readonly Spot[]; show: boolean; gardener: GardenerState; active: boolean; onPrompt: (text: string) => void }) {
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.22, 0).scale(1, 1.5, 1), [])
  const mats = useMemo(() => Object.fromEntries(Object.entries(SPOT_COLOURS).map(([k, c]) => [k, new THREE.MeshBasicMaterial({ color: c })])) as unknown as Record<SpotKind, THREE.Material>, [])
  useEffect(
    () => () => {
      geo.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [geo, mats],
  )
  const group = useRef<THREE.Group>(null)
  const near = useRef<Spot | null>(null)
  const shown = useRef('')
  /** the spot E was last pressed at: its line stays up while the gardener stays by it */
  const used = useRef('')
  useFrame(({ clock }) => {
    const g = group.current
    if (g) g.children.forEach((m, i) => (m.rotation.y = clock.elapsedTime * 1.5 + i))
    let best: Spot | null = null
    let bd = Infinity
    if (active)
      for (const s of spots) {
        const d = Math.hypot(gardener.pos.x - s.at[0], gardener.pos.z - s.at[2])
        if (d < (s.r ?? 2) && Math.abs(gardener.pos.y - s.at[1]) < 1.6 && d < bd) {
          best = s
          bd = d
        }
      }
    near.current = best
    if (!best) used.current = ''
    const text = !best ? '' : used.current === best.id ? `${best.label}: ${best.does}` : `E · ${best.label}`
    if (text !== shown.current) {
      shown.current = text
      onPrompt(text)
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'e' || !near.current || e.repeat) return
      used.current = near.current.id
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  return (
    <group ref={group} visible={show} userData={{ perf: 'spots' }}>
      {spots.map((s) => (
        <mesh key={s.id} geometry={geo} material={mats[s.kind]} position={[s.at[0], s.at[1] + 2.3, s.at[2]]} />
      ))}
    </group>
  )
}
