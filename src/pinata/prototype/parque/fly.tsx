// PROTOTYPE — F flies over the park (a debug view for checking the whole map): the camera lifts to ~180 m, WASD or the
// arrows glide it and its target over the park at 100 m/s (shift 300), the orbit reaches out to 1.5 km. The gardener
// waits where it was; F again glides the camera back down behind it.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitLike } from './Park'

export function FlyCam({ controls, gardener }: { controls: React.RefObject<OrbitLike | null>; gardener: { pos: THREE.Vector3; yaw: number } }) {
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
      // F again unmounts FlyCam and Follow takes over; without this snap, the camera glides from way up over the
      // park down to the gardener along a straight line, which reads as dragging along the ground. Put the camera
      // and the target where Follow's own explore-mode glide starts them, so Follow has nothing left to travel.
      const cc = controls.current
      if (cc) {
        const p = gardener.pos
        cc.target.set(p.x, p.y + 1.1, p.z)
        camera.position.set(p.x - Math.cos(gardener.yaw) * 6.5, p.y + 4, p.z + Math.sin(gardener.yaw) * 6.5)
        cc.update()
      }
    }
  }, [controls, camera, gardener])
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
