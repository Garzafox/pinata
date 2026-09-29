// PROTOTYPE — the key light (Cielo's sun by day, moon by night) for the ground's painted shadows and paper edges
// (groundMaterial.ts): each frame, toward it, its shadow matrix and its patch's half-size as the shadow map was last
// drawn (so the painted shadows give way to the real ones exactly where the real ones are), whether its real shadows
// are drawn at all, and how strong the painted shadows and the edges are: gone as it sets (under 2°, full by 12°), and at
// night half as strong (the moon's light is faint anyway), the edges' rim not at all. The casters' mask
// (groundMap.ts) follows the shadow patch and is redrawn here when it or the casting trees change, and a tree taken away
// or put back has its crown map's patch uploaded here, before the frame is drawn.
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import type { ParkGroundUniforms } from './groundMaterial'
import type { GroundMap } from './groundMap'

const DEG = Math.PI / 180
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function ParkSun({ uniforms, map }: { uniforms: ParkGroundUniforms; map: GroundMap }) {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const find = useRef({ light: null as THREE.DirectionalLight | null, looked: 1 })
  useFrame((_, dt) => {
    const f = find.current
    // the key light, looked up once a second (the scene's shadow-casting directional light, as impostorTrees.tsx does)
    f.looked += dt
    if (f.looked > 1 || !f.light) {
      f.looked = 0
      f.light = null
      scene.traverse((o) => {
        if (!f.light && o instanceof THREE.DirectionalLight && o.castShadow) f.light = o
      })
    }
    const l = f.light
    if (!l) {
      uniforms.uPaint.value = 0
      uniforms.uEdgeSun.value = 0
      return
    }
    const dir = uniforms.uSunDir.value.subVectors(l.position, l.target.position).normalize()
    const elev = Math.asin(Math.min(1, Math.max(-1, dir.y)))
    const night = CIELO.uniforms.uNight.value
    // (dev: window.__parkSun = { paint: false } or { edges: false } turns either off, to compare; { hand: false } keeps
    // the painted shadows inside the real ones' patch too)
    const dev = import.meta.env.DEV ? (window as { __parkSun?: { paint?: boolean; edges?: boolean; hand?: boolean } }).__parkSun : undefined
    uniforms.uPaint.value = dev?.paint === false ? 0 : smooth(2 * DEG, 12 * DEG, elev) * (1 - 0.5 * night)
    uniforms.uEdgeSun.value = dev?.edges === false ? 0 : smooth(2 * DEG, 10 * DEG, elev) * (1 - night)
    // the real shadow patch, as last drawn (its matrix is written when the map is)
    const cam = l.shadow.camera
    uniforms.uSunShadow.value.copy(l.shadow.matrix)
    uniforms.uSunPatch.value = (cam.right - cam.left) / 2
    uniforms.uSunReal.value = gl.shadowMap.enabled && l.castShadow && l.shadow.map && dev?.hand !== false ? 1 : 0
    // a tree taken away or put back (groundMap.ts setTree): its crowns' patch, before this frame is drawn
    map.flushCrowns(gl)
    // the casters' mask round the patch
    map.moveCasters(l.target.position.x, l.target.position.z)
    if (map.flushCasters()) {
      const k = map.casters
      const side = map.castGrid.n * map.castGrid.cell
      uniforms.uCastRect.value.set(k.x0, k.z0, side, side)
    }
  })
  return null
}
