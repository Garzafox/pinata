// PROTOTYPE — confetti for the piñata burst: one small square of tissue paper, 2 triangles, creased a little along its
// diagonal so it catches the light as it tumbles. White, so an InstancedMesh's per-instance colour paints it (fiesta
// pink, orange, yellow, turquoise, purple…); both faces, and a touch of glow, as thin tissue lets the light through.
import * as THREE from 'three'
import type { TreeBuilt } from '../types'
import { built } from './kit'

/** fiesta tissue colours, for the instances */
export const FIESTA = ['#ff2e88', '#ff7a1a', '#ffd21f', '#18c4b8', '#8a3ffc', '#2f7df6', '#e8132f', '#7ad321']

export function confetti(size = 0.045): TreeBuilt {
  const s = size / 2
  // the two halves either side of the diagonal (-s,-s) → (s,s), each tipped up by the crease
  const lift = size * 0.12
  const A = new THREE.Vector3(-s, 0, -s)
  const B = new THREE.Vector3(s, 0, s)
  const C = new THREE.Vector3(s, lift, -s)
  const D = new THREE.Vector3(-s, lift, s)
  const pos: number[] = []
  const nor: number[] = []
  for (const [a, b, c] of [
    [A, B, C],
    [A, D, B],
  ] as const) {
    const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize()
    if (n.y < 0) n.negate()
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z)
      nor.push(n.x, n.y, n.z)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.computeBoundingSphere()
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.85, metalness: 0 })
  // tissue: a little of its own colour glows through (the instance colour, not the white)
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22;')
  }
  material.customProgramCacheKey = () => 'arboles-confetti'
  return built([{ geometry: g, material }])
}
