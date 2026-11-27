// PROTOTYPE — the small room the glossy paint, the tin and the mirrors reflect, made once per renderer. HumanoStage,
// MariachiStage and GenteStage each carry their own copy of it (identical) and each figure made its own PMREM of it: a
// 256 px cube map (6.29 MB) per figure, a lineup of them in the gente stage. Dressed took the gente stage's copy, which
// pulled GenteStage and everything it imports (the looks, the posing, the fox stage) into the park, the jardín, the
// vestidor, the edificios and the árboles pages for one hook. The three stages still make their own; they switch to
// useRoomEnv from here once their files are free of other sessions' edits (and the size is decided: 128 only if a
// side-by-side of calavera's glass, the clearcoat shoes, the foil and Frida's jewels shows no difference, else 256, #70).
import { useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGlEpoch } from '../parque/epoch'
import { refcount } from '../paper/share'
import type { V3 } from '../paper/sdf'

/**
 * A small neutral room for glossy paint, tin and mirrors to reflect: grey walls and a few soft light panels, built here
 * from plain meshes (no HDR download, and no three/examples import for Vite to pre-bundle — an outdated pre-bundle
 * after a dev-server restart broke the whole route).
 */
function roomScene() {
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: '#77777c', side: THREE.BackSide })))
  const panel = (color: string, strength: number, at: V3, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }))
    m.position.set(...at)
    m.lookAt(0, 0, 0)
    scene.add(m)
  }
  panel('#ffffff', 3, [0, 4.9, 0], 5, 5)
  panel('#fff3e0', 2, [4.9, 1, 0], 3, 4)
  panel('#e8f0ff', 1.5, [-4.9, 2, 2], 3, 3)
  panel('#ffffff', 1.2, [0, 1, 4.9], 4, 2)
  return scene
}

interface Entry {
  rt: THREE.WebGLRenderTarget
  use: ReturnType<typeof refcount>
  /** set once the env was freed: a holder that mounts after that (a render that waited long for its commit) asks for a new one */
  freed: boolean
}

/** the envs of a renderer, by GL epoch and size: one per key however many figures hold it */
const envs = new WeakMap<THREE.WebGLRenderer, Map<string, Entry>>()

function envFor(gl: THREE.WebGLRenderer, epoch: number, size: number): Entry {
  let byKey = envs.get(gl)
  if (!byKey) envs.set(gl, (byKey = new Map()))
  const map = byKey
  const key = `${epoch}:${size}`
  const had = map.get(key)
  if (had) return had
  const pm = new THREE.PMREMGenerator(gl)
  const room = roomScene()
  const rt = pm.fromScene(room, 0.04, 0.1, 100, { size })
  pm.dispose()
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  })
  const entry: Entry = {
    rt,
    freed: false,
    use: refcount(() => {
      entry.freed = true
      // the target itself, not only its texture: its framebuffers go with it
      rt.dispose()
      if (map.get(key) === entry) map.delete(key)
    }),
  }
  // made while rendering, so a render that never commits frees it after the grace, as a release would
  entry.use.acquire()
  entry.use.release()
  map.set(key, entry)
  return entry
}

/**
 * The room's reflection for this renderer, refcounted: the first figure makes it, the others share it, and it goes when
 * the last one has been gone for the grace. Made again after a lost context comes back (the epoch is part of the key),
 * as the old cube map went with the context.
 */
export function useRoomEnv(size = 256): THREE.Texture {
  const gl = useThree((st) => st.gl)
  const epoch = useGlEpoch()
  // `again` only forces a new entry after the one this render got was freed before its effect ran
  const [again, setAgain] = useState(0)
  const entry = useMemo(() => envFor(gl, epoch, size), [gl, epoch, size, again])
  useEffect(() => {
    if (entry.freed) return setAgain((n) => n + 1)
    entry.use.acquire()
    return () => entry.use.release()
  }, [entry])
  return entry.rt.texture
}
