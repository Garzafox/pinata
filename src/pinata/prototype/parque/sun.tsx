// PROTOTYPE — the key light (Cielo's sun by day, moon by night) for the ground's painted shadows and paper edges
// (groundMaterial.ts): each frame, toward it, the light itself (whose shadow matrix the ground's materials copy as
// they're drawn, after the shadow pass) and its patch's half-size (so the painted shadows give way to the real ones
// exactly where the real ones are), whether its real shadows are drawn at all, and how strong the painted shadows and
// the edges are: gone as it sets (under 2°, full by 12°), and at night half as strong (the moon's light is faint
// anyway), the edges' rim not at all. The casters' mask (groundMap.ts) follows the shadow patch and is redrawn here
// when it or the casting trees change; a tree taken away or put back has its crown map's patch uploaded here, before
// the frame is drawn; and a lost WebGL context that comes back gets its crown map made again (its other GPU state
// follows the epoch, ./epoch.ts). ParkSun also mounts the park's CompileGate (./CompileGate.tsx) and, once that is
// done, the frame pacer (./pacer.tsx: every n-th vsync on a 120 Hz screen, about 30 fps when idle or unfocused), being
// a child of the Canvas that is always there (Park.tsx, their natural place beside NocheFrame, carries other edits).
// A restore mounts the gate again, keyed by the epoch, for the programs three compiles anew, and a small line for that
// restore's rebuilds (the landmarks baking again), which goes for good when they are done.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import type { ParkGroundUniforms } from './groundMaterial'
import type { GroundMap } from './groundMap'
import { CompileGate, RebakeLine } from './CompileGate'
import { useGlEpoch } from './epoch'
import { Pacer } from './pacer'

const DEG = Math.PI / 180
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function ParkSun({ uniforms, map }: { uniforms: ParkGroundUniforms; map: GroundMap }) {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const find = useRef({ light: null as THREE.DirectionalLight | null, looked: 1 })
  // a lost WebGL context that comes back: the crown map (GPU only) is made again
  useEffect(() => {
    const el = gl.domElement
    const restored = () => map.restoreCrowns()
    el.addEventListener('webglcontextrestored', restored)
    return () => el.removeEventListener('webglcontextrestored', restored)
  }, [gl, map])
  useFrame((_, dt) => {
    const f = find.current
    // the key light, looked up once a second (the scene's shadow-casting directional light, as impostorTrees.tsx does),
    // found or not
    f.looked += dt
    if (f.looked > 1) {
      f.looked = 0
      f.light = null
      scene.traverse((o) => {
        if (!f.light && o instanceof THREE.DirectionalLight && o.castShadow) f.light = o
      })
    }
    const l = f.light
    uniforms.uSunLight.value = l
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
    // the real shadow patch (its matrix is copied by the ground's materials as they're drawn, after the shadow pass)
    const cam = l.shadow.camera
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
  // the pacer starts when the gate is done, so the warm-up and its refresh-rate measure aren't paced
  const [compiled, setCompiled] = useState(false)
  // a lost context that comes back (./epoch.ts): three compiles every program again, so the gate again, for that alone
  // (the rebakes after it show their own line, the park drawing meanwhile, armed for this restore only)
  const epoch = useGlEpoch()
  // the park's first frame compiles behind the loading line; mounted here, beside the key light the first frame is lit by
  return (
    <>
      <CompileGate key={epoch} what="el parque" again={epoch > 0} onDone={() => setCompiled(true)} />
      {epoch > 0 && <RebakeLine key={`rebake-${epoch}`} what="los edificios" />}
      {compiled && <Pacer />}
    </>
  )
}
