// PROTOTYPE — the three grounds round 2 compares (everything else on the page is the same):
//   A  Mosaico   the ground is tiled in the piñatas' own mosaic paper with relief: the garden is one big piñata
//   B  Crepé     a crepe-paper lawn: thousands of standing green cards that sway and part around whoever walks through
//   C  Pintado   soft painted ground (smooth, blotchy, no tiles) with paper grass tufts and little pompom flowers, so
//                the pieces and piñatas carry all the paper detail
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { grassTuft } from '../paper/grass'
import { type Paper, RELIEF, type TileLook, tileMaterial } from '../paper/tileMaterial'
import { type Card, buildCards, crepeMaterial, pompomCards, reseat } from './crepe'
import { type Heightfield, SPAN, WATER, noise } from './terrain'

export interface DecorProps {
  field: Heightfield
  /** walkers pushing the crepe aside: x, z, radius, strength (updated in place every frame) */
  walkers: THREE.Vector4[]
}

export interface GroundStyle {
  key: 'A' | 'B' | 'C'
  name: string
  blurb: string
  /** the far lawn beyond the shaped ground */
  far: string
  material: () => THREE.Material
  /** colours the terrain's vertices (grounds that paint the mesh) */
  paint?: (field: Heightfield) => void
  Decor?: (p: DecorProps) => React.ReactNode
}

const HALF = SPAN / 2
const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Follows the field: calls `on` whenever it changed since the last frame. */
function useFieldChange(field: Heightfield, on: () => void) {
  const seen = useRef(-1)
  useFrame(() => {
    if (seen.current === field.version) return
    seen.current = field.version
    on()
  })
}

// ── A · Mosaico ────────────────────────────────────────────────────────────────────────────────────────────────────

const MOSAIC_REGIONS = ['g1', 'g2', 'g3', 'earth', 'sand', 'pink', 'yellow'] as const
const MOSAIC_COLORS: Record<(typeof MOSAIC_REGIONS)[number], string> = {
  g1: '#5fae4a', g2: '#4c9a40', g3: '#7cc155', earth: '#7b5636', sand: '#dcb97c', pink: '#e8488a', yellow: '#f5c22b',
}
const GROUND_LOOK: TileLook = { shingle: 0.72, value: 0.14, tilt: 0.2, roughness: 1, ...RELIEF }

function mosaicMaterial() {
  const vox = 0.2
  const min: [number, number, number] = [-HALF, -1.5, -HALF]
  const dims: [number, number, number] = [Math.ceil(SPAN / vox) + 1, Math.ceil(4.2 / vox) + 1, Math.ceil(SPAN / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const x = min[0] + (i + 0.5) * vox
        const y = min[1] + (j + 0.5) * vox
        const z = min[2] + (k + 0.5) * vox
        let r: (typeof MOSAIC_REGIONS)[number]
        if (y < WATER + 0.02) r = 'earth'
        else if (y < WATER + 0.16) r = 'sand'
        else {
          const f = hash(i * 1.3, k * 0.7)
          if (f < 0.006) r = 'pink'
          else if (f < 0.012) r = 'yellow'
          else {
            const n = noise(x * 0.4, z * 0.4) + (hash(i, k) - 0.5) * 0.35
            r = n < 0.42 ? 'g2' : n < 0.72 ? 'g1' : 'g3'
          }
        }
        data[i + dims[0] * (j + dims[1] * k)] = MOSAIC_REGIONS.indexOf(r)
      }
  const paper: Paper = { colors: MOSAIC_REGIONS.map((r) => rgb(MOSAIC_COLORS[r])), tileW: 0.2, tileH: 0.15, vox }
  return tileMaterial({ data, min, dims }, GROUND_LOOK, paper).material
}

// ── B · Crepé ──────────────────────────────────────────────────────────────────────────────────────────────────────

const CREPE_EXTENT = 15
function CrepeLawn({ field, walkers }: DecorProps) {
  const { cards, material, uniforms } = useMemo(() => {
    let s = 3
    const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    const greens = ['#3cb44a', '#2e9a45', '#62c85a', '#4fae3f', '#86cc4e'].map((c) => new THREE.Color(c))
    const flowers = ['#e8488a', '#f5c22b', '#f28c1b', '#ffffff'].map((c) => new THREE.Color(c))
    const list: Card[] = []
    const count = Math.round((CREPE_EXTENT * 2) ** 2 * 20)
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * CREPE_EXTENT * 2
      const z = (rand() - 0.5) * CREPE_EXTENT * 2
      const a = rand() * Math.PI * 2
      const flower = rand() < 0.012
      list.push({
        p: [x, 0, z],
        up: [0, 1, 0],
        dir: [Math.cos(a), 0, Math.sin(a)],
        lift: flower ? 1.3 : 0.75 + rand() * 0.55,
        len: flower ? 0.12 : 0.15 + rand() * 0.1,
        wid: flower ? 0.1 : 0.065,
        color: (flower ? flowers[Math.floor(rand() * flowers.length)]! : greens[Math.floor(rand() * greens.length)]!).clone().multiplyScalar(0.88 + rand() * 0.2),
      })
    }
    return { cards: buildCards(list), ...crepeMaterial({ sway: true, wind: 0.025 }) }
  }, [])
  useEffect(() => () => (cards.geometry.dispose(), material.dispose()), [cards, material])
  useFieldChange(field, () => reseat(cards, (x, z) => field.at(x, z), (y) => y < WATER + 0.03))
  useFrame((st) => {
    uniforms.uTime.value = st.clock.elapsedTime
    walkers.forEach((w, i) => uniforms.uWalk.value[i]?.copy(w))
  })
  return <mesh geometry={cards.geometry} material={material} raycast={() => null} />
}

// ── C · Pintado ────────────────────────────────────────────────────────────────────────────────────────────────────

const PAINT = {
  a: new THREE.Color('#7fbf5a'),
  b: new THREE.Color('#a9d06c'),
  warm: new THREE.Color('#cfc56e'),
  slope: new THREE.Color('#8c9a4c'),
  sand: new THREE.Color('#dcc08a'),
  earth: new THREE.Color('#8a6a48'),
}
function paintSoft(field: Heightfield) {
  field.paint((x, y, z, up, c) => {
    if (y < WATER + 0.02) return void c.copy(PAINT.earth)
    if (y < WATER + 0.14) return void c.copy(PAINT.sand)
    c.copy(PAINT.a).lerp(PAINT.b, noise(x * 0.25, z * 0.25))
    c.lerp(PAINT.warm, THREE.MathUtils.smoothstep(noise(x * 0.12 + 40, z * 0.12), 0.6, 0.85) * 0.6)
    c.lerp(PAINT.slope, THREE.MathUtils.smoothstep(1 - up, 0.08, 0.3) * 0.7)
  })
}

const TUFTS = 520
const BLOOMS = 110
function PaintedDecor({ field }: DecorProps) {
  const { tufts, blooms, spots } = useMemo(() => {
    let s = 11
    const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    const tuft = grassTuft({ x: 0, h: 0.3 })
    const tufts = new THREE.InstancedMesh(tuft.mesh.geometry, tuft.mesh.material, TUFTS)
    const bloomCards = buildCards(pompomCards(0.05, 26, ['#ffffff', '#f4efe4'], 4))
    const blooms = new THREE.InstancedMesh(bloomCards.geometry, crepeMaterial().material, BLOOMS)
    const tints = ['#e8488a', '#f5c22b', '#f28c1b', '#ffffff', '#b07ae0'].map((c) => new THREE.Color(c))
    for (let i = 0; i < BLOOMS; i++) blooms.setColorAt(i, tints[i % tints.length]!)
    const spots = {
      tufts: Array.from({ length: TUFTS }, () => ({ x: (rand() - 0.5) * 30, z: (rand() - 0.5) * 30, s: 0.9 + rand() * 0.9, r: rand() * 6 })),
      blooms: Array.from({ length: BLOOMS }, () => ({ x: (rand() - 0.5) * 28, z: (rand() - 0.5) * 28, s: 0.8 + rand() * 0.6, r: rand() * 6 })),
    }
    return { tufts, blooms, spots }
  }, [])
  useFieldChange(field, () => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const place = (mesh: THREE.InstancedMesh, list: { x: number; z: number; s: number; r: number }[], lift: number) => {
      list.forEach((p, i) => {
        const y = field.at(p.x, p.z)
        const sc = y < WATER + 0.05 ? 0 : p.s
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.r)
        m.compose(new THREE.Vector3(p.x, y + lift, p.z), q, new THREE.Vector3(sc, sc, sc))
        mesh.setMatrixAt(i, m)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    place(tufts, spots.tufts, -0.01)
    place(blooms, spots.blooms, 0.1)
  })
  return (
    <>
      <primitive object={tufts} raycast={() => null} />
      <primitive object={blooms} raycast={() => null} />
    </>
  )
}

export const GROUNDS: GroundStyle[] = [
  {
    key: 'A',
    name: 'Mosaico',
    blurb: 'the ground tiled in the piñatas’ own mosaic paper',
    far: '#5ea64a',
    material: mosaicMaterial,
  },
  {
    key: 'B',
    name: 'Crepé',
    blurb: 'a lawn of standing crepe cards that part around walkers',
    far: '#4a943f',
    material: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    paint: (field) =>
      field.paint((_x, y, _z, _up, c) => {
        c.set(y < WATER + 0.02 ? '#6e5236' : y < WATER + 0.12 ? '#b89868' : '#3f8a3c')
      }),
    Decor: CrepeLawn,
  },
  {
    key: 'C',
    name: 'Pintado',
    blurb: 'soft painted ground with paper grass tufts and pompom flowers',
    far: '#86bf5c',
    material: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    paint: paintSoft,
    Decor: PaintedDecor,
  },
]
