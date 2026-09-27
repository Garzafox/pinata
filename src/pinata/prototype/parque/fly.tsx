// PROTOTYPE — F flies over the park (a debug view for checking the whole map): the camera lifts to ~180 m, WASD or the
// arrows glide it and its target over the park at 100 m/s (shift 300), the orbit reaches out to 1.5 km. The gardener
// waits where it was; F again glides the camera back down behind it.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitLike } from './Park'

export function FlyCam({ controls }: { controls: React.RefObject<OrbitLike | null> }) {
  const camera = useThree((st) => st.camera)
  const keys = useRef(new Set<string>())
  useEffect(() => {
    const down = (e: KeyboardEvent) => void keys.current.add(e.key.toLowerCase())
    const up = (e: KeyboardEvent) => void keys.current.delete(e.key.toLowerCase())
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    const c = controls.current
    if (c) {
      c.minDistance = 20
      c.maxDistance = 1500
      camera.position.set(c.target.x - 80, 180, c.target.z - 120)
      c.update()
    }
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  }, [controls, camera])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const step = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, raw) => {
    const c = controls.current
    if (!c) return
    const k = keys.current
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    if (!f && !r) return
    camera.getWorldDirection(fwd)
    fwd.y = 0
    fwd.normalize()
    const speed = (k.has('shift') ? 300 : 100) * Math.min(raw, 0.1)
    step.set(fwd.x * f - fwd.z * r, 0, fwd.z * f + fwd.x * r).multiplyScalar(speed)
    camera.position.add(step)
    c.target.add(step)
    c.update()
  })
  return null
}
