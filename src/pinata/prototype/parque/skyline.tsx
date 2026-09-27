// PROTOTYPE — the mountains round Monterrey at their real bearings from the park, each as tall as it looks from there
// (the angle its rise over the city subtends at its distance; research §4.2): the Cerro de la Silla to the SE, the
// Sierra Madre wall to the SSW–SW with the low Cerro de la Campana before it, the jagged Mitras to the W, and the Topo
// Chico to the NNW. Paper bands on a circle 2.5 km round the camera that goes with it, so they never come closer.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const D = 2500
const SADDLE: [number, number][] = [
  [-1, 0], [-0.8, 0.12], [-0.62, 0.3], [-0.5, 0.52], [-0.42, 0.62], [-0.36, 0.5], [-0.22, 0.4], [-0.05, 0.36],
  [0.1, 0.42], [0.22, 0.6], [0.3, 0.78], [0.36, 0.66], [0.5, 0.46], [0.7, 0.26], [0.86, 0.12], [1, 0],
]
const JAGGED: [number, number][] = [
  [-1, 0], [-0.85, 0.35], [-0.7, 0.55], [-0.6, 0.5], [-0.45, 0.8], [-0.3, 0.65], [-0.15, 0.9], [0, 1], [0.15, 0.75],
  [0.3, 0.85], [0.45, 0.6], [0.6, 0.7], [0.75, 0.45], [0.9, 0.25], [1, 0],
]
const MITRES: [number, number][] = [
  [-1, 0], [-0.8, 0.5], [-0.7, 0.9], [-0.6, 0.55], [-0.45, 1], [-0.3, 0.6], [-0.15, 0.85], [0, 0.5], [0.2, 0.75],
  [0.35, 0.45], [0.5, 0.65], [0.7, 0.3], [1, 0],
]
const DOME: [number, number][] = [[-1, 0], [-0.6, 0.5], [-0.3, 0.85], [0, 1], [0.3, 0.85], [0.6, 0.5], [1, 0]]

/** bearings in degrees clockwise from north; rise = the peak's height over the city (m) and its distance (m) */
const RANGES = [
  { name: 'Sierra Madre', from: 196, to: 244, rise: [1680, 11500], profile: JAGGED, color: '#c9a2b4', r: D },
  { name: 'Cerro de la Campana', from: 197, to: 209, rise: [300, 4700], profile: DOME, color: '#b393a6', r: D - 150 },
  { name: 'Cerro de la Silla', from: 125, to: 165, rise: [1280, 7000], profile: SADDLE, color: '#b98aa6', r: D },
  { name: 'Las Mitras', from: 268, to: 300, rise: [1520, 14500], profile: MITRES, color: '#cfb0c0', r: D },
  { name: 'Topo Chico', from: 322, to: 337, rise: [635, 12500], profile: DOME, color: '#d4b8c6', r: D },
] as const

function band(from: number, to: number, rise: readonly [number, number], profile: readonly (readonly [number, number])[], r: number) {
  const top = r * (rise[0] / rise[1])
  const pos: number[] = []
  const idx: number[] = []
  profile.forEach(([u, v], k) => {
    const b = THREE.MathUtils.degToRad(from + ((u + 1) / 2) * (to - from))
    const x = Math.sin(b) * r
    const z = -Math.cos(b) * r
    pos.push(x, -60, z, x, v * top, z)
    if (k > 0) {
      const a = (k - 1) * 2
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

/** a band's paper, multiplied by a shared colour uniform (the sky's `uShade`: rose at dusk, blue at night) */
function shadedMaterial(color: string, shade: { value: THREE.Color }) {
  const m = new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uShade = shade
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uShade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uShade;')
  }
  m.customProgramCacheKey = () => 'skyline-shaded'
  return m
}

/**
 * The mountains. `shade` (optional, e.g. Cielo's CIELO.uniforms.uShade) darkens them with the time of day; without it
 * they are the park's plain day paper, as before.
 */
export function Skyline({ shade }: { shade?: { value: THREE.Color } } = {}) {
  const camera = useThree((st) => st.camera)
  const group = useRef<THREE.Group>(null)
  const bands = useMemo(() => RANGES.map((m) => ({ ...m, geometry: band(m.from, m.to, m.rise, m.profile, m.r) })), [])
  const shaded = useMemo(() => (shade ? RANGES.map((m) => shadedMaterial(m.color, shade)) : null), [shade])
  useEffect(() => () => shaded?.forEach((m) => m.dispose()), [shaded])
  useFrame(() => group.current?.position.set(camera.position.x, 0, camera.position.z))
  return (
    <group ref={group} userData={{ perf: 'horizon' }}>
      {bands.map((b, i) =>
        shaded ? (
          <mesh key={b.name} geometry={b.geometry} material={shaded[i]} raycast={() => null} />
        ) : (
          <mesh key={b.name} geometry={b.geometry} raycast={() => null}>
            <meshBasicMaterial color={b.color} fog={false} side={THREE.DoubleSide} />
          </mesh>
        ),
      )}
    </group>
  )
}
