// PROTOTYPE — the arboles stage at night (/prototype/arboles?time=22&lights=A|B|C): each tree's bulbs in the chosen look
// (./bulbs.ts), and the stage's own light map (./noche.ts paintLights over a 40 × 30 m grid) with each tree's crown
// glow (A) and an uplight at its foot (B), so a look is judged with the moon rim and the uplight, as the park will draw it.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HEIGHT, type TreeBuilt, type TreeKind } from '../../arboles/types'
import { BULB_LOOKS, type BulbKey, bulbPoints, mergeBulbs, sampleBulbs } from './bulbs'
import { NOCHE, clearNoche, setNocheMap } from './material'
import { COLOR, type ParkLight, nocheOn, paintLights } from './noche'
import { useBulbScale } from './useBulbScale'

export function StageNight({ trees, spots, look }: { trees: { kind: TreeKind; built: TreeBuilt }[]; spots: Record<TreeKind, [number, number]>; look: BulbKey }) {
  const L = BULB_LOOKS[look]
  const points = useMemo(() => {
    const parts = trees.map((t, k) => {
      const b = sampleBulbs(t.built.meshes, L, 7 + k)
      const [x, z] = spots[t.kind]
      for (let i = 0; i < b.count; i++) {
        b.positions[i * 3]! += x
        b.positions[i * 3 + 2]! += z
      }
      return b
    })
    const all = mergeBulbs(parts)
    const on = new Float32Array(all.count)
    for (let i = 0; i < all.count; i++) on[i] = nocheOn(all.positions[i * 3]!, all.positions[i * 3 + 2]!)
    return bulbPoints(all, L, on)
  }, [trees, spots, L])
  useEffect(() => () => (points.geometry.dispose(), (points.material as THREE.Material).dispose()), [points])
  useEffect(() => {
    const grid = { x0: -20, z0: -15, cell: 0.5, w: 80, h: 60 }
    const lights: ParkLight[] = trees.flatMap((t): ParkLight[] => {
      const [x, z] = spots[t.kind]
      const H = HEIGHT[t.kind]
      return [
        { kind: 'string', x, z, y: 0, h: H * 0.6, radius: Math.max(2, H * 0.45), color: COLOR.string, on: nocheOn(x, z) },
        { kind: 'up', x, z, y: 0, h: 0.3, radius: 2, color: COLOR.up, on: nocheOn(x, z) },
      ]
    })
    const tex = new THREE.DataTexture(paintLights(lights, grid), grid.w, grid.h)
    tex.magFilter = tex.minFilter = THREE.LinearFilter
    tex.needsUpdate = true
    setNocheMap(tex, { x0: grid.x0, z0: grid.z0, w: grid.w * grid.cell, h: grid.h * grid.cell })
    NOCHE.uniforms.uNocheK.value.w = L.glow
    return () => {
      clearNoche()
      tex.dispose()
    }
  }, [trees, spots, L])
  useBulbScale(points)
  return <primitive object={points} />
}
