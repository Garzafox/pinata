// PROTOTYPE — keeps the park's night light (./material.ts) on whatever is drawn: twice a second it walks the scene and
// puts the patch on every standard, Lambert and Phong material it hasn't seen (a piñata that just arrived, a landmark that just loaded),
// the trees' with the moon rim; and every frame it points the rim at the key light (the scene's shadow-casting
// directional light: the sun by day, the moon by night, as ../sun.tsx finds it).
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import type * as THREE from 'three'
import { NOCHE, catchAll } from './material'

export function NocheFrame() {
  const scene = useThree((st) => st.scene)
  const st = useRef({ t: 1, found: { light: null as THREE.DirectionalLight | null } })
  useFrame((_, dt) => {
    const s = st.current
    s.t += dt
    if (s.t > 0.5) {
      s.t = 0
      s.found.light = null
      catchAll(scene, false, s.found)
    }
    const l = s.found.light
    if (l) NOCHE.uniforms.uNocheMoon.value.subVectors(l.position, l.target.position).normalize()
  })
  return null
}
