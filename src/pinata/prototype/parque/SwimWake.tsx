import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import type { GardenerState, World } from '../jardin/gardener'
import { WATER } from '../jardin/terrain'
import { MAX_SAMPLES, RIPPLE_SIDES, type Strip, Wake } from '../mundo/wake'

const MAX_QUADS = 2 * (MAX_SAMPLES + 1) + RIPPLE_SIDES
const LIFT = 0.03
const NIGHT_EMISSIVE = '#54728c'

function wakeMesh() {
  const geometry = new THREE.BufferGeometry()
  const up = new Float32Array(MAX_QUADS * 4 * 3)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_QUADS * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_QUADS * 4 * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage))
  geometry.setIndex(Array.from({ length: MAX_QUADS }, (_, q) => [0, 2, 1, 1, 2, 3].map((k) => q * 4 + k)).flat())
  const material = new THREE.MeshLambertMaterial({ color: '#eef9f6', emissive: NIGHT_EMISSIVE, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.userData.perf = 'fx'
  return mesh
}

function writeStripQuads(geometry: THREE.BufferGeometry, strips: Strip[]) {
  const position = geometry.attributes.position as THREE.BufferAttribute
  const color = geometry.attributes.color as THREE.BufferAttribute
  let quads = 0
  for (const strip of strips) {
    const closed = strip.length > 2 && strip[0]!.x === strip.at(-1)!.x && strip[0]!.z === strip.at(-1)!.z
    for (let i = 0; i + 1 < strip.length && quads < MAX_QUADS; i++, quads++)
      for (let end = 0; end < 2; end++) {
        const j = i + end
        const p = strip[j]!
        const a = strip[j - 1] ?? (closed ? strip.at(-2)! : p)
        const b = strip[j + 1] ?? (closed ? strip[1]! : p)
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
        const nx = (-(b.z - a.z) / len) * p.halfWidth
        const nz = ((b.x - a.x) / len) * p.halfWidth
        const v = quads * 4 + end * 2
        position.setXYZ(v, p.x + nx, WATER + LIFT, p.z + nz)
        position.setXYZ(v + 1, p.x - nx, WATER + LIFT, p.z - nz)
        color.setW(v, p.alpha)
        color.setW(v + 1, p.alpha)
      }
  }
  position.needsUpdate = true
  color.needsUpdate = true
  geometry.setDrawRange(0, quads * 6)
  return quads
}

export function SwimWake({ gardener, metresIntoWater }: { gardener: GardenerState; metresIntoWater: NonNullable<World['water']>['into'] }) {
  const mesh = useMemo(wakeMesh, [])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
    [mesh],
  )
  const wake = useMemo(() => new Wake(), [])
  useFrame((_, dt) => {
    wake.step(dt, gardener.pos.x, gardener.pos.z, gardener.water ?? 'dry')
    if (dt <= 0) return
    mesh.material.emissiveIntensity = CIELO.uniforms.uNight.value
    const { left, right, ripple } = wake.strips(metresIntoWater)
    mesh.visible = writeStripQuads(mesh.geometry, ripple ? [...left, ...right, ripple] : [...left, ...right]) > 0
  })
  return <primitive object={mesh} raycast={() => null} />
}
