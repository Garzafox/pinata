// PROTOTYPE — a piñata's programs made while it is still hidden. A kind's first appearance used to compile its paper
// programs on the frame it first showed (a 9-39 ms hitch each in the garden). usePrecompile watches the model's own
// subtree: each material it hasn't seen goes through catchNoche (the park's night patch has to be on before the first
// compile) and a compileAsync, and ready() says when the model may be shown. The ref must be the model's group alone,
// never one that also holds Stars, Html or other shared meshes, or those would be waited on too.
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { catchNoche } from '../parque/night/material'

/** frames with no new material before the model counts as complete (its baked parts arrive a frame or two late, as in Portraits.tsx) */
const SETTLE = 6
/** ms from its first mesh that a model waits at most for its programs, so a slow compile never keeps a piñata hidden */
const DEADLINE = 1000
/** ms from mount after which a model with no meshes at all stops being waited for */
const GIVE_UP = 10000
/** s between looks for late materials once it is shown, until WATCH ms from mount */
const LATE = 0.25
const WATCH = 10000

function materialsOf(o: THREE.Object3D): THREE.Material[] {
  const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
  return !m ? [] : Array.isArray(m) ? m : [m]
}

/**
 * Compiles the programs of everything under `ref` as it arrives, and returns `ready()`: false until they are made, true
 * for good after. It latches when the model has meshes, nothing is compiling and no new material has come for SETTLE
 * frames; or DEADLINE ms after its first mesh; or GIVE_UP ms after mount if it never gets one. Materials that arrive
 * after the latch are still compiled but never hide the piñata again, so it can't flicker.
 *
 * `prepare` runs on each new material before the night patch and the compile, so a change to its program (tileFade's) is
 * in the program being compiled: made on a timer of its own, it could land a frame later and throw that compile away.
 *
 * three's compile() walks invisible objects, so a model hidden by its owner is compiled all the same. A program already
 * linked resolves on its first check, so the later instances of a kind latch within SETTLE frames.
 */
export function usePrecompile(ref: React.RefObject<THREE.Object3D | null>, prepare?: (m: THREE.Material) => void): () => boolean {
  const gl = useThree((s) => s.gl)
  const st = useRef({ seen: new WeakSet<THREE.Material>(), drop: [] as (() => void)[], pending: 0, firstMesh: null as number | null, quiet: 0, latched: false, mountedAt: -1, checked: 0 })
  const ready = useRef(() => st.current.latched).current
  // shared materials outlive a piñata: the dispose listeners go at the latch, or with the piñata if it goes first
  useEffect(() => () => void st.current.drop.splice(0).forEach((f) => f()), [])
  useFrame(({ camera, scene }) => {
    const s = st.current
    const now = performance.now()
    if (s.mountedAt < 0) s.mountedAt = now
    if (s.latched && (now - s.mountedAt > WATCH || now - s.checked < LATE * 1000)) return
    s.checked = now
    const group = ref.current
    if (!group) return
    let fresh = false
    group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return
      if (s.firstMesh === null) s.firstMesh = now
      for (const m of materialsOf(o))
        if (!s.seen.has(m)) {
          s.seen.add(m)
          fresh = true
          prepare?.(m)
          // a disposed material that is used again (StrictMode's effect cycle does it in dev) has lost its program
          if (!s.latched) {
            const lost = () => s.seen.delete(m)
            m.addEventListener('dispose', lost)
            s.drop.push(() => m.removeEventListener('dispose', lost))
          }
        }
    })
    if (fresh) {
      catchNoche(group, scene)
      s.pending++
      void gl
        .compileAsync(group, camera, scene)
        .catch(() => {})
        .finally(() => s.pending--)
      s.quiet = 0
    } else s.quiet++
    if (s.latched) return
    if ((s.firstMesh !== null && s.pending === 0 && s.quiet >= SETTLE) || (s.firstMesh !== null && now - s.firstMesh >= DEADLINE) || now - s.mountedAt >= GIVE_UP) {
      s.latched = true
      s.drop.splice(0).forEach((f) => f())
    }
  })
  return ready
}
