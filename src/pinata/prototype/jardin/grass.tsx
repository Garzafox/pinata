// PROTOTYPE — grass over the ground: paper tufts (seven blades, one triangle each: round 3 used the burro's 66-triangle
// eat-clip tuft, and a thousand of them came to ~65k triangles) and little crepe pompom flowers, instanced (one draw
// call each), thickest on and around the plot and thinning out into the hills. They sit on the ground wherever it is
// (the shaped heightfield, or the hills beyond it), follow it as it's sculpted, and fold away under water and wherever
// it's been dug to soil. `density` (0–1) draws that share of them.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildCards, crepeMaterial, pompomCards } from './crepe'
import { type Heightfield, SPAN, WATER, hills } from './terrain'

/** a tuft of paper blades: each one thin tapered triangle, leaning out from the clump, in four greens */
export function tuftGeometry(blades = 7, height = 0.34) {
  const greens = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a'].map((c) => new THREE.Color(c))
  const pos: number[] = []
  const col: number[] = []
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rand() * 0.6
    const r = 0.02 + rand() * 0.05
    const out = [Math.cos(a), Math.sin(a)] as const
    const side = [-out[1] * 0.022, out[0] * 0.022] as const
    const h = height * (0.7 + rand() * 0.45)
    const lean = h * (0.2 + rand() * 0.35)
    const bx = out[0] * r
    const bz = out[1] * r
    pos.push(bx - side[0], 0, bz - side[1], bx + side[0], 0, bz + side[1], bx + out[0] * lean, h, bz + out[1] * lean)
    const c = greens[i % greens.length]!.clone().multiplyScalar(0.9 + rand() * 0.2)
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

const TUFTS = 1400
const BLOOMS = 260
const HALF = SPAN / 2

interface Spot {
  x: number
  z: number
  s: number
  r: number
}

/** scattered points, most within `inner` of the middle, the rest out to `outer` */
function scatter(n: number, inner: number, outer: number, sMin: number, sMax: number, seed: number): Spot[] {
  let s = seed
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  return Array.from({ length: n }, (_, i) => {
    const far = i % 3 === 2
    const a = rand() * Math.PI * 2
    const d = far ? inner + rand() * (outer - inner) : 0
    const x = far ? Math.cos(a) * d : (rand() - 0.5) * 2 * inner
    const z = far ? Math.sin(a) * d : (rand() - 0.5) * 2 * inner
    return { x, z, s: sMin + rand() * (sMax - sMin), r: rand() * 6.3 }
  })
}

export function Grass({ field, density }: { field: Heightfield; density: number }) {
  const { tufts, blooms, spots } = useMemo(() => {
    const tufts = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), TUFTS)
    const blooms = new THREE.InstancedMesh(buildCards(pompomCards(0.05, 12, ['#ffffff', '#f4efe4'], 4)).geometry, crepeMaterial().material, BLOOMS)
    const tints = ['#e8488a', '#f5c22b', '#f28c1b', '#ffffff', '#b07ae0'].map((c) => new THREE.Color(c))
    for (let i = 0; i < BLOOMS; i++) blooms.setColorAt(i, tints[i % tints.length]!)
    for (const m of [tufts, blooms]) {
      m.receiveShadow = true
      m.frustumCulled = false
    }
    return { tufts, blooms, spots: { tufts: scatter(TUFTS, 15, 42, 0.8, 1.6, 11), blooms: scatter(BLOOMS, 14, 34, 0.8, 1.4, 5) } }
  }, [])

  // on the shaped ground within its span, on the hills beyond it
  const groundY = (x: number, z: number) => (Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : hills(x, z))
  // re-seat only what stands in the changed patch, at most five times a second while the ground keeps changing (every
  // tuft every frame was ~1,700 matrices recomputed and re-sent while a brush was held)
  const seen = useRef(-1)
  const since = useRef(1)
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const at = useMemo(() => new THREE.Vector3(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame((_, dt) => {
    since.current += dt
    if (seen.current === field.version || (seen.current >= 0 && since.current < 0.2)) return
    const all = seen.current < 0
    seen.current = field.version
    since.current = 0
    const c = field.takeChanged()
    if (!all && !c) return
    const place = (mesh: THREE.InstancedMesh, list: Spot[], lift: number) => {
      let touched = false
      list.forEach((p, i) => {
        if (!all && c && (p.x < c.x0 - 0.3 || p.x > c.x1 + 0.3 || p.z < c.z0 - 0.3 || p.z > c.z1 + 0.3)) return
        const y = groundY(p.x, p.z)
        const inField = Math.abs(p.x) < HALF && Math.abs(p.z) < HALF
        const s = y < WATER + 0.05 || (inField && field.dugAt(p.x, p.z) > 0.04) ? 0 : p.s
        m.compose(at.set(p.x, y + lift, p.z), q.setFromAxisAngle(up, p.r), sc.set(s, s, s))
        mesh.setMatrixAt(i, m)
        touched = true
      })
      if (touched) mesh.instanceMatrix.needsUpdate = true
    }
    place(tufts, spots.tufts, -0.01)
    place(blooms, spots.blooms, 0.1)
  })
  tufts.count = Math.round(TUFTS * density)
  blooms.count = Math.round(BLOOMS * density)

  return (
    <group userData={{ perf: 'grass' }}>
      <primitive object={tufts} raycast={() => null} />
      <primitive object={blooms} raycast={() => null} />
    </group>
  )
}
