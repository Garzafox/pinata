// PROTOTYPE — the camera's near plane, from its clearance. Walking, the camera is a few metres off the ground and the
// near plane stays at 0.1 m; but a depth buffer's steps grow with distance² / near (24 bits: ~10 cm at 400 m), so from
// the fly-over a plaza 12 cm over the lawn (Horno 3's), a roof slab over the one it laps (Nave Lewis's) or an inlay on a
// plaza z-fought as stripes and patches. Nothing can be nearer the camera than its height over everything low (the
// ground, its hills, the trees: LOW_TOP) or its distance to the nearest tall thing's box (the park's buildings and
// chimneys, the placed landmarks' pads up to their tallest part), so the near plane goes to half of that (at 180 m up,
// ~70 m: ~700× finer depth). Set each frame before the scene is drawn, only when it changes by a few %.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { boundsOf } from '../edificios/kit/geometry'
import type { ParkData } from './data/types'
import type { ParkLandmark } from './load'

/** everything that isn't in a box stays below this (m): the plot's hills (~17 m), the tallest crowns (~25 m) */
const LOW_TOP = 40
/** the near plane's share of the clearance, and its bounds (m) */
const SHARE = 0.5
const MIN = 0.1
const MAX = 300

/** an axis-aligned box (world): x0, y0, z0, x1, y1, z1 */
type Box = [number, number, number, number, number, number]

const boxDistance = (b: Box, p: THREE.Vector3) =>
  Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[3]), Math.max(b[1] - p.y, 0, p.y - b[4]), Math.max(b[2] - p.z, 0, p.z - b[5]))

export function NearPlane({ park, landmarks }: { park: ParkData; landmarks: readonly ParkLandmark[] }) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera
  // the park's buildings and chimneys (their tops a little over, as buildings.tsx draws them)
  const boxes = useMemo(() => {
    const out: Box[] = []
    for (const b of park.buildings) {
      if (b.height + 1 <= LOW_TOP) continue
      const xs = b.ring.map((q) => q[0])
      const zs = b.ring.map((q) => q[1])
      out.push([Math.min(...xs), -1, Math.min(...zs), Math.max(...xs), b.height + 2, Math.max(...zs)])
    }
    for (const p of park.points) if (p.height + 1 > LOW_TOP) out.push([p.at[0] - 3, -1, p.at[1] - 3, p.at[0] + 3, p.height + 2, p.at[1] + 3])
    return out
  }, [park])
  // the landmarks' pads, up to their tallest part (from their blueprints: until those load, as tall as anything)
  const tall = useRef<Box[]>([])
  useEffect(() => {
    let live = true
    tall.current = landmarks.flatMap((l) => l.pads.map((p): Box => [p.x0, -1, p.z0, p.x1, 1000, p.z1]))
    Promise.all(landmarks.map((l) => l.def.parts().then((parts) => ({ l, top: Math.max(...parts.map((q) => boundsOf(q).max[1])) }))))
      .then((tops) => {
        if (live) tall.current = tops.flatMap(({ l, top }) => l.pads.map((p): Box => [p.x0, -1, p.z0, p.x1, l.origin[1] + top + 2, p.z1]))
      })
      .catch(() => {})
    return () => void (live = false)
  }, [landmarks])
  useFrame(() => {
    const p = camera.position
    let clear = p.y - LOW_TOP
    for (const b of boxes) if (clear > 0) clear = Math.min(clear, boxDistance(b, p))
    for (const b of tall.current) if (clear > 0) clear = Math.min(clear, boxDistance(b, p))
    const near = THREE.MathUtils.clamp(clear * SHARE, MIN, MAX)
    if (Math.abs(near - camera.near) > 0.03 * camera.near) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  })
  useEffect(
    () => () => {
      camera.near = MIN
      camera.updateProjectionMatrix()
    },
    [camera],
  )
  return null
}
