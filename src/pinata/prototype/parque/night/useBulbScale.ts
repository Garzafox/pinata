// PROTOTYPE — a bulb layer's (./bulbs.ts) pixels per metre at 1 m: the canvas's height in device pixels over the
// camera's view height at 1 m, so a bulb's size stays in metres as the canvas or the field of view changes.
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export function useBulbScale(points: THREE.Points | null) {
  const gl = useThree((st) => st.gl)
  useFrame(({ camera }) => {
    if (!points) return
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 45
    const m = points.material as THREE.ShaderMaterial
    m.uniforms.uScale!.value = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2))
  })
}
