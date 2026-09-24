// PROTOTYPE — four ways to build the same animals (round 4). Each kit renders a blueprint Part and sets the walk's feel.
import type { FC } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { paperMaterial, softBox, softCone, type PaperKind } from './paper'
import type { Part, Pattern } from './blueprints'

export type Gait = {
  /** leg swing (radians) */ amp: number
  /** body bob per step */ bob: number
  /** whole-animal hop per step */ hop: number
  /** side-to-side waddle */ roll: number
  /** head nod */ nod: number
  /** steps per second at speed 1 */ freq: number
}

/** `skin` is the main color of the group the part belongs to (eyelids use it). */
export type PartProps = { part: Part; accent: string; pattern: Pattern; skin: string }
export type Kit = { key: 'A' | 'E' | 'F' | 'G'; name: string; idea: string; gait: Gait; Part: FC<PartProps> }

const mats = new Map<string, THREE.Material>()
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  if (!mats.has(key)) mats.set(key, make())
  return mats.get(key) as T
}
const std = (color: string, roughness = 0.55) => cached(`std${color}${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }))

const cube = new THREE.BoxGeometry(1, 1, 1)
const pyramid = new THREE.CylinderGeometry(0.12, 0.7071, 1, 4, 1)
pyramid.rotateY(Math.PI / 4)

// ── A · Cubo: chunky rounded cubes, like a wooden toy ──────────────────────
const CuboPart: FC<PartProps> = ({ part }) => {
  const m = std(part.c)
  const { s, p, d, r } = part
  if (s === 'cone') return <mesh geometry={pyramid} material={m} position={p} rotation={r} scale={d} castShadow />
  if (s === 'eye') {
    // a pixel eye: white block, colored iris block, glint — half-sunk into the surface it sits on
    const e = d[0]
    return (
      <group position={p} rotation={r}>
        <mesh geometry={cube} material={std('#ffffff', 0.3)} scale={[e * 1.3, e * 1.5, e * 0.5]} />
        <mesh geometry={cube} material={m} position={[0, -e * 0.1, e * 0.18]} scale={[e * 0.85, e * 1.05, e * 0.3]} />
        <mesh geometry={cube} material={std('#ffffff', 0.3)} position={[e * 0.18, e * 0.22, e * 0.35]} scale={e * 0.28} />
      </group>
    )
  }
  return <RoundedBox args={d} radius={Math.min(...d) * 0.2} smoothness={2} material={m} position={p} rotation={r} castShadow receiveShadow />
}

// ── E/F/G · paper piñatas: soft cubes wrapped in paper textures ────────────
const eyeBall = new THREE.SphereGeometry(1, 24, 16)
const lidCap = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.36)
const DARK = new Set(['#1a0a1f', '#15101a'])

/** Viva-Piñata-style eye: big glossy white, large pupil, strong glints, a paper lid in the head's color. */
function PinataEye({ part, skin }: { part: Part; skin: string }) {
  const e = part.d[0] * 1.3
  const iris = !DARK.has(part.c)
  const lid = new THREE.Color(skin).offsetHSL(0, 0, -0.06).getStyle()
  return (
    <group position={part.p} rotation={part.r}>
      <mesh geometry={eyeBall} material={std('#ffffff', 0.12)} scale={[e * 1.1, e * 1.3, e * 0.55]} />
      {iris && <mesh geometry={eyeBall} material={std(part.c, 0.15)} position={[0, -e * 0.12, e * 0.28]} scale={[e * 0.8, e * 0.95, e * 0.32]} />}
      <mesh geometry={eyeBall} material={std('#0d0a10', 0.08)} position={[0, -e * 0.12, e * 0.36]} scale={iris ? [e * 0.5, e * 0.62, e * 0.28] : [e * 0.78, e * 0.95, e * 0.3]} />
      <mesh geometry={eyeBall} material={std('#ffffff', 0.02)} position={[e * 0.3, e * 0.28, e * 0.6]} scale={e * 0.24} />
      <mesh geometry={eyeBall} material={std('#ffffff', 0.02)} position={[-e * 0.22, -e * 0.42, e * 0.56]} scale={e * 0.1} />
      {/* upper lid: a cap over the top of the eye, tipped forward a little */}
      <mesh geometry={lidCap} material={std(lid, 0.8)} rotation-x={0.35} scale={[e * 1.17, e * 1.36, e * 0.64]} />
    </group>
  )
}

function paperKit(kind: PaperKind): FC<PartProps> {
  return function PaperPart({ part, accent, pattern, skin }) {
    const { s, p, d, r, c } = part
    if (s === 'eye') return <PinataEye part={part} skin={skin} />
    // thin sticks and dots (beaks, antennae, mouths) and painted decals are plain painted pieces
    if (part.decal || d.filter((x) => x < 0.035).length >= 2) return <CuboPart part={part} accent={accent} pattern={pattern} skin={skin} />
    const m = paperMaterial(kind, c)
    const geo = s === 'cone' ? softCone(d[0], d[1], d[2]) : softBox(d[0], d[1], d[2])
    return <mesh geometry={geo} material={m} position={p} rotation={r} castShadow receiveShadow />
  }
}

const PAPER_GAIT: Gait = { amp: 0.6, bob: 0.05, hop: 0.05, roll: 0.06, nod: 0.06, freq: 1.8 }

export const kits: Kit[] = [
  {
    key: 'A',
    name: 'Cubo',
    idea: 'Chunky rounded cubes, like painted wooden toys. Pixel eyes. Stiff, bouncy little steps.',
    gait: { amp: 0.7, bob: 0.06, hop: 0, roll: 0, nod: 0.07, freq: 1.8 },
    Part: CuboPart,
  },
  {
    key: 'E',
    name: 'Flecos',
    idea: 'Soft cubes wrapped in fine fringe: rows of thin cut strands, each toothed edge hanging over a shadow on the row below.',
    gait: PAPER_GAIT,
    Part: paperKit('flecos'),
  },
  {
    key: 'F',
    name: 'Escamas',
    idea: 'Soft cubes covered in overlapping scalloped petals of paper, each row offset half a petal, like paper feathers.',
    gait: PAPER_GAIT,
    Part: paperKit('escamas'),
  },
  {
    key: 'G',
    name: 'Crepé',
    idea: 'Soft cubes wrapped in strips of crinkled crepe paper, ruffled where each strip overlaps the next.',
    gait: PAPER_GAIT,
    Part: paperKit('crepe'),
  },
]
