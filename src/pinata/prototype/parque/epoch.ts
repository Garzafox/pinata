// PROTOTYPE — the canvas's GL epoch: 0 until its WebGL context is lost and comes back, then +1 for each restore. A lost
// context empties everything that lives only on the GPU (the landmarks' baked impostor atlases, the buildings' sun-shade
// map, the shadow map, the crown map, the tree and swatch atlases); three re-uploads what it still holds on the CPU side
// (geometries, textures with data) by itself, and recompiles every program on the next draw. A component that made
// something on the GPU reads the epoch (useGlEpoch) and makes it again when it moves; a job that must not hand over a
// result begun before the loss compares glEpoch(gl) with the value it started at. One counter per canvas, so every
// caller agrees however many there are. Not a `key` on a subtree: the gardener and the piñatas would vanish.
import { useThree } from '@react-three/fiber'
import { useCallback, useSyncExternalStore } from 'react'
import type * as THREE from 'three'

interface Epoch {
  n: number
  subs: Set<() => void>
}
const epochs = new WeakMap<THREE.WebGLRenderer, Epoch>()

/** the canvas's counter, its restore listener installed on first use. three's own listener (made with the renderer) has
 *  run before ours, so by the time the epoch moves the renderer is usable again */
function epochOf(gl: THREE.WebGLRenderer): Epoch {
  let e = epochs.get(gl)
  if (!e) {
    const made: Epoch = { n: 0, subs: new Set() }
    epochs.set(gl, (e = made))
    gl.domElement.addEventListener('webglcontextrestored', () => {
      made.n++
      // (the shadow map's depth target was lost: drawn again with the next frame)
      gl.shadowMap.needsUpdate = true
      for (const fn of [...made.subs]) fn()
    })
  }
  return e
}

/** the number of context restores this canvas has had (for code outside React: a job's `alive()`) */
export const glEpoch = (gl: THREE.WebGLRenderer): number => epochOf(gl).n

/** 0 when the canvas is first used, +1 on each `webglcontextrestored`; the component renders again when it moves */
export function useGlEpoch(): number {
  const gl = useThree((st) => st.gl)
  const subscribe = useCallback(
    (fn: () => void) => {
      const e = epochOf(gl)
      e.subs.add(fn)
      return () => void e.subs.delete(fn)
    },
    [gl],
  )
  return useSyncExternalStore(subscribe, () => epochOf(gl).n, () => 0)
}
