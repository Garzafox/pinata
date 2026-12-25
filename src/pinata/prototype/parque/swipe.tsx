// PROTOTYPE — a two-finger swipe turns the camera; a pinch or a mouse wheel is left to OrbitControls, which zooms
// (wheel.ts tells them apart).
import { type ComponentRef, useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls } from '@react-three/drei'
import { type Gesture, swipeAngles, wheelKind } from './wheel'

export function SwipeCamera() {
  const gl = useThree((st) => st.gl)
  const events = useThree((st) => st.events)
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as ComponentRef<typeof OrbitControls> | null
  useEffect(() => {
    // the element drei's OrbitControls listens on: in the capture phase, a swipe stops here before it zooms
    const el = (events.connected as HTMLElement | undefined) ?? gl.domElement
    let gesture: Gesture | null = null
    const offset = new THREE.Vector3()
    const orbit = new THREE.Spherical()
    const wheel = (e: WheelEvent) => {
      // no page scroll, no page zoom, no back in history
      e.preventDefault()
      const next = wheelKind(e as WheelEvent & { wheelDeltaY?: number }, gesture)
      gesture = next.gesture
      if (next.kind === 'zoom') return
      e.stopPropagation()
      if (!controls?.enabled || !controls.enableRotate) return
      orbit.setFromVector3(offset.copy(camera.position).sub(controls.target))
      const { theta, phi } = swipeAngles(orbit, e.deltaX, e.deltaY, controls.minPolarAngle, controls.maxPolarAngle)
      orbit.theta = theta
      orbit.phi = phi
      // as a drag does, so that <Resolution> lowers the pixels while the camera turns
      controls.dispatchEvent({ type: 'start', target: controls })
      camera.position.setFromSpherical(orbit).add(controls.target)
      controls.update()
      controls.dispatchEvent({ type: 'end', target: controls })
    }
    el.addEventListener('wheel', wheel, { capture: true, passive: false })
    return () => el.removeEventListener('wheel', wheel, { capture: true })
  }, [gl, events.connected, camera, controls])
  useEffect(() => {
    // a swipe over a panel must not go back in history either, and Safari's own pinch must not zoom the page
    const root = document.documentElement
    const was = root.style.overscrollBehaviorX
    root.style.overscrollBehaviorX = 'none'
    const stop = (e: Event) => e.preventDefault()
    const kinds = ['gesturestart', 'gesturechange', 'gestureend'] as const
    for (const k of kinds) document.addEventListener(k, stop, { passive: false })
    return () => {
      root.style.overscrollBehaviorX = was
      kinds.forEach((k) => document.removeEventListener(k, stop))
    }
  }, [])
  return null
}
