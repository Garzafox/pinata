// PROTOTYPE — the garden's crops, drawn (docs/pinata-logic-and-behaviour.md, decisions 57 and 68): each sown tile a
// little mound of soil, and on it the crop as far as it has grown on the page's garden clock (game hours) — the
// zanahoria a tuft of crepe leaves whose orange shoulder shows when it's ripe, the maíz a stalk rising to 1.6 m with
// arching leaves and an ear at the end, the cempasúchil the pots' five flowers (pieces.tsx) growing straight out of the
// ground. Every part is one instanced mesh for the whole plot; recomputed when the crops or the ground change, and
// once a second while anything is still growing.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type Crop, growth } from '../mundo/crops'
import { buildCards, crepeMaterial } from './crepe'
import { PLOT, tileCentre } from './grid'
import { PLOT_BOUND, flowerMeshes, putFlowers } from './pieces'
import type { Heightfield } from './terrain'

/** the most crops of one kind drawn (a tile each) */
const CAP = PLOT * PLOT
/** the maíz's full height (m) */
const MAIZ_H = 1.6
const smooth = THREE.MathUtils.smoothstep

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, cast = false) {
  const m = new THREE.InstancedMesh(geometry, material, CAP)
  m.castShadow = cast
  m.receiveShadow = true
  m.boundingSphere = PLOT_BOUND.clone()
  m.count = 0
  return m
}

/** leaves as crepe cards round a root, fanned out and lifted: `n` of them, `len` long, in a few greens */
function tuft(n: number, len: number, wid: number, lift: number, at = 0) {
  const greens = ['#4f9a3a', '#5fae45', '#3f8a33'].map((c) => new THREE.Color(c))
  return buildCards(
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + i * 0.4
      return { p: [0, at, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], dir: [Math.cos(a), 0, Math.sin(a)] as [number, number, number], lift, len, wid, color: greens[i % 3]! }
    }),
  ).geometry
}

function cropMeshes() {
  const crepe = crepeMaterial().material
  const soil = new THREE.MeshStandardMaterial({ color: '#7b5636', roughness: 1, flatShading: true })
  const stalkMat = new THREE.MeshStandardMaterial({ color: '#6a9f3e', roughness: 1, flatShading: true })
  // the maíz's leaves: pairs arching out at three heights up a 1 m stalk (scaled with it)
  const maizLeaves = buildCards(
    [0.3, 0.55, 0.8].flatMap((h, j) =>
      [0, Math.PI].map((b) => {
        const a = b + j * 1.1
        return { p: [0, h, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], dir: [Math.cos(a), 0, Math.sin(a)] as [number, number, number], lift: 0.55, len: 0.45, wid: 0.07, color: new THREE.Color(j % 2 ? '#5fae45' : '#4f9a3a') }
      }),
    ),
  ).geometry
  return {
    mounds: instanced(new THREE.CylinderGeometry(0.3, 0.38, 0.06, 10).translate(0, 0.02, 0), soil),
    carrotTops: instanced(tuft(7, 0.24, 0.05, 1.15), crepe),
    carrots: instanced(new THREE.ConeGeometry(0.04, 0.1, 8).rotateX(Math.PI).translate(0, 0.02, 0), new THREE.MeshStandardMaterial({ color: '#e8742a', roughness: 0.9, flatShading: true })),
    stalks: instanced(new THREE.CylinderGeometry(0.018, 0.028, 1, 6).translate(0, 0.5, 0), stalkMat, true),
    maizLeaves: instanced(maizLeaves, crepe, true),
    ears: instanced(new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.09, 0.035), new THREE.MeshStandardMaterial({ color: '#f2c94c', roughness: 0.9, flatShading: true })),
    flowers: flowerMeshes(CAP),
  }
}

/** The garden's crops, grown to where `clock` (game hours) says. */
export function Crops({ crops, field, clock }: { crops: readonly Crop[]; field: Heightfield; clock: React.RefObject<number> }) {
  const m = useMemo(cropMeshes, [])
  useEffect(() => () => {
    for (const x of [m.mounds, m.carrotTops, m.carrots, m.stalks, m.maizLeaves, m.ears, ...Object.values(m.flowers)]) x.dispose()
  }, [m])
  const seen = useRef({ crops: null as readonly Crop[] | null, version: -1, t: 0, growing: false })
  const tmp = useMemo(() => ({ base: new THREE.Matrix4(), loc: new THREE.Matrix4(), mat: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), tilt: new THREE.Vector3(0, 0, 1) }), [])
  useFrame((_, dt) => {
    const now = clock.current
    const l = seen.current
    l.t += dt
    const growing = crops.some((c) => growth(c, now) < 1)
    // redrawn when the crops or the ground change, and once a second while anything was or is growing (so a crop
    // that ripened, even by a jump of the clock, is drawn ripe)
    if (l.crops === crops && l.version === field.version && !((growing || l.growing) && l.t > 1)) return
    seen.current = { crops, version: field.version, t: 0, growing }
    const { base, loc, mat, q, v, s, up, tilt } = tmp
    const n = { mounds: 0, carrotTops: 0, carrots: 0, stalks: 0, maizLeaves: 0, ears: 0 }
    const put = (k: keyof typeof n, y: number, sxz: number, sy: number) => {
      mat.multiplyMatrices(base, loc.compose(v.set(0, y, 0), q.identity(), s.set(sxz, sy, sxz)))
      m[k].setMatrixAt(n[k]++, mat)
    }
    let flowers = 0
    for (const c of crops) {
      const x = tileCentre(c.tx)
      const z = tileCentre(c.tz)
      // each crop turned its own way (by its id), on the ground where it stands
      base.compose(v.set(x, field.at(x, z) - 0.02, z), q.setFromAxisAngle(up, (c.id * 2.399) % (Math.PI * 2)), s.set(1, 1, 1))
      const g = growth(c, now)
      put('mounds', 0, 1, 1)
      if (c.kind === 'zanahoria') {
        const t = 0.15 + 0.85 * smooth(g, 0, 0.8)
        put('carrotTops', 0.04, t, t)
        const r = smooth(g, 0.75, 1)
        if (r > 0) put('carrots', 0.04, r, r)
      } else if (c.kind === 'maiz') {
        const h = MAIZ_H * (0.08 + 0.92 * smooth(g, 0, 0.9))
        put('stalks', 0.03, 1, h)
        put('maizLeaves', 0.03, h / MAIZ_H + 0.2, h)
        const e = smooth(g, 0.7, 1)
        if (e > 0) {
          mat.multiplyMatrices(base, loc.compose(v.set(0.05, 0.03 + h * 0.62, 0), q.setFromAxisAngle(tilt, -0.4), s.setScalar(e)))
          m.ears.setMatrixAt(n.ears++, mat)
        }
      } else flowers = putFlowers(m.flowers, base, g, 0.03, flowers)
    }
    for (const k of Object.keys(n) as (keyof typeof n)[]) {
      m[k].count = n[k]
      m[k].instanceMatrix.needsUpdate = true
    }
    for (const f of Object.values(m.flowers)) {
      f.count = flowers
      f.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group userData={{ perf: 'pieces' }}>
      {[m.mounds, m.carrotTops, m.carrots, m.stalks, m.maizLeaves, m.ears, ...Object.values(m.flowers)].map((x, i) => (
        <primitive key={i} object={x} raycast={() => null} />
      ))}
    </group>
  )
}
