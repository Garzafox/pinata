// PROTOTYPE — a building's effects in the scene: its paper map, its gears and its plaza lamps, and the per-frame
// driver that runs the Intro (./intro.ts) into the rig's uniforms, fades the map, pumps the clockwork sounds, lights
// the lamps, hides the untagged meshes while an intro plays, and flies the rise's camera (handing control back after).
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { type Intro, sweepAt } from './intro'
import type { FxRig } from './patch'
import type { Clockwork } from './sound'

export interface FxLayerProps {
  rig: FxRig
  intro: Intro
  sound?: Clockwork
  /** things to hide while an intro plays (meshes without aPart) */
  hide?: React.RefObject<THREE.Object3D | null>
  /** the orbit controls (turned off while the camera sweeps) and the view the sweep ends at */
  controls?: React.RefObject<{ target: THREE.Vector3; update: () => void; enabled: boolean } | null>
  sweepTo?: { cam: [number, number, number]; target: [number, number, number] }
}

export function FxLayer({ rig, intro, sound, hide, controls, sweepTo }: FxLayerProps) {
  const camera = useThree((st) => st.camera)
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), cam: new THREE.Vector3(), target: new THREE.Vector3(), sweeping: false }), [])
  useEffect(() => () => void (controls?.current && (controls.current.enabled = true)), [controls])

  useFrame((_, dt) => {
    const u = rig.uniforms
    if (intro.playing && !intro.frozen) {
      intro.t += Math.min(dt, 0.1)
      if (intro.t >= intro.total(rig)) intro.stop()
    }
    const active = intro.mode !== 'off'
    u.uFxMode.value = intro.mode === 'rise' ? 1 : intro.mode === 'popup' ? 2 : 0
    u.uFxT.value = intro.t
    if (intro.playing) sound?.pump(intro.t)

    // the map, fading once everything's up
    const end = intro.end(rig)
    const fade = 1 - THREE.MathUtils.smoothstep(intro.t, end - 0.2, end + 1.1)
    const mm = rig.map.material as THREE.MeshLambertMaterial
    mm.opacity = fade
    rig.map.visible = active && fade > 0.01
    rig.gears.visible = intro.mode === 'rise'
    if (rig.lamps.group) rig.lamps.group.visible = !active
    rig.lamps.update()
    if (hide?.current) hide.current.visible = !active

    // the rise's camera
    const c = controls?.current
    if (intro.sweep && intro.mode === 'rise' && sweepTo) {
      tmp.cam.set(...sweepTo.cam)
      tmp.target.set(...sweepTo.target)
      sweepAt(intro.t / (end + 0.6), rig.schedule.center, tmp.cam, tmp.target, tmp.pos, tmp.look)
      camera.position.copy(tmp.pos)
      camera.lookAt(tmp.look)
      if (c) {
        c.enabled = false
        c.target.copy(tmp.look)
      }
      tmp.sweeping = true
      if (intro.t >= end + 0.6) intro.sweep = false
    } else if (tmp.sweeping) {
      // hand control back where the sweep left the camera
      tmp.sweeping = false
      if (c) {
        c.enabled = true
        c.update()
      }
    }
  })

  return (
    <>
      <primitive object={rig.map} />
      <primitive object={rig.gears} />
      {rig.lamps.group && <primitive object={rig.lamps.group} />}
    </>
  )
}
