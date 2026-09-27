// PROTOTYPE — every chunk's level of detail from where the camera is, judged four times a second (with chunks.ts's
// hysteresis); `version` bumps whenever any chunk changes level, and the ground and the trees rebuild then.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { type Chunk, type Level, distToChunk, levelFor } from './chunks'

export interface Levels {
  of: Map<string, Level>
  version: number
}

export function useLevels(chunks: Chunk[]): Levels {
  const camera = useThree((st) => st.camera)
  const levels = useMemo<Levels>(() => ({ of: new Map(), version: 0 }), [])
  const since = useRef(1)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.25) return
    since.current = 0
    let changed = false
    for (const c of chunks) {
      const prev = levels.of.get(c.key)
      const l = levelFor(distToChunk(c, camera.position.x, camera.position.z), prev)
      if (l !== prev) {
        levels.of.set(c.key, l)
        changed = true
      }
    }
    if (changed) levels.version++
  })
  return levels
}
