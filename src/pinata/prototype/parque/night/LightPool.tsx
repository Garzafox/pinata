// PROTOTYPE — the real light pool (desktop): POOL PointLights, always mounted (so the shaders' light count never changes
// and nothing recompiles), given to the path lamps nearest the gardener within REACH m (./pool.ts). A lamp joining
// fades its light in over FADE s, one leaving fades out; NOCHE.uNochePool tells the shaders each pooled lamp's weight,
// and they take exactly that share of its painted pool away (./noche.ts pool and pointIntensity are three's own
// falloff), so painted + real stays the same and nothing pops.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { NOCHE } from './material'
import { CASCADE, COLOR, COLOR_STORY, LAMP_H, LAMP_R, POOL, type ParkLight, STRENGTH, nocheGate, pointDistance, pointIntensity } from './noche'
import { type Slot, assignSlots, nearestLamps, stepSlot } from './pool'

const REACH = 30
const FADE = 0.5
const PICK = 0.2

export function LightPool({ lights, focus }: { lights: readonly ParkLight[]; focus: { pos: THREE.Vector3 } }) {
  const lamps = useMemo(() => lights.filter((l) => l.kind === 'path'), [lights])
  const refs = useRef<(THREE.PointLight | null)[]>([])
  const slots = useRef<Slot[]>(Array.from({ length: POOL }, () => ({ lamp: -1, want: -1, weight: 0 })))
  const t = useRef(PICK)
  const cool = useMemo(() => new THREE.Color(COLOR.path), [])
  const story = useMemo(() => new THREE.Color(COLOR_STORY.path), [])
  useFrame((_, dt) => {
    // dev: window.__parkNight = { pool: false } switches the real pool off, to compare against the painted light alone
    if (import.meta.env.DEV && (window as { __parkNight?: { pool?: boolean } }).__parkNight?.pool === false) {
      for (const L of refs.current) if (L) L.intensity = 0
      for (const u of NOCHE.uniforms.uNochePool.value) u.w = 0
      return
    }
    const night = CIELO.uniforms.uNight.value
    const look = CIELO.uniforms.uLook.value
    t.current += dt
    if (t.current >= PICK) {
      t.current = 0
      // (no lamp is on below the cascade's start, so no slot is given before it)
      assignSlots(slots.current, night > CASCADE.start ? nearestLamps(lamps, focus.pos.x, focus.pos.z, REACH, POOL) : [])
    }
    for (let i = 0; i < POOL; i++) {
      const s = slots.current[i]!
      stepSlot(s, Math.min(dt, 0.1), FADE)
      const L = refs.current[i]
      const u = NOCHE.uniforms.uNochePool.value[i]!
      if (!L) continue
      if (s.lamp < 0 || s.weight === 0) {
        L.intensity = 0
        u.w = 0
        continue
      }
      const l = lamps[s.lamp]!
      const k = STRENGTH.path * nocheGate(night, l.on) * (1 - 0.25 * look)
      L.position.set(l.x, l.y + l.h, l.z)
      L.intensity = pointIntensity(k, l.h, l.radius) * s.weight
      L.color.copy(cool).lerp(story, look)
      // a slot's weight is written only with its lamp's real radius (> 0): the shader skips radius 0 (R10)
      u.set(l.x, l.z, l.radius, s.weight)
    }
  })
  return (
    <group userData={{ perf: 'night' }}>
      {Array.from({ length: POOL }, (_, i) => (
        <pointLight key={i} ref={(r) => void (refs.current[i] = r)} intensity={0} distance={pointDistance(LAMP_H, LAMP_R)} decay={2} castShadow={false} />
      ))}
    </group>
  )
}
