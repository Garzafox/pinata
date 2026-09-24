// PROTOTYPE — three ways to build the same animals. Each kit renders a blueprint Part and sets the walk's feel.
import { useMemo, type FC } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from './blueprints'

export type Gait = {
  /** leg swing (radians) */ amp: number
  /** body bob per step */ bob: number
  /** whole-animal hop per step */ hop: number
  /** side-to-side waddle */ roll: number
  /** head nod */ nod: number
  /** steps per second at speed 1 */ freq: number
}

export type Kit = { key: 'A' | 'B' | 'C'; name: string; idea: string; gait: Gait; Part: FC<{ part: Part; accent: string }> }

const mats = new Map<string, THREE.Material>()
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  if (!mats.has(key)) mats.set(key, make())
  return mats.get(key) as T
}

// ── A · Cubo: chunky rounded cubes, like a wooden toy ──────────────────────
const pyramid = new THREE.CylinderGeometry(0.12, 0.7071, 1, 4, 1)
pyramid.rotateY(Math.PI / 4)
const cube = new THREE.BoxGeometry(1, 1, 1)

const CuboPart: Kit['Part'] = ({ part }) => {
  const m = cached(`cubo${part.c}`, () => new THREE.MeshStandardMaterial({ color: part.c, roughness: 0.55 }))
  const { s, p, d, r } = part
  if (s === 'cone') return <mesh geometry={pyramid} material={m} position={p} rotation={r} scale={d} castShadow />
  if (s === 'eye') {
    const white = cached('cuboW', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }))
    return (
      <group position={p}>
        <mesh geometry={cube} material={m} scale={[d[0] * 1.1, d[0] * 1.3, d[0] * 0.6]} />
        <mesh geometry={cube} material={white} position={[d[0] * 0.2, d[0] * 0.3, d[0] * 0.32]} scale={d[0] * 0.38} />
      </group>
    )
  }
  return <RoundedBox args={d} radius={Math.min(...d) * 0.2} smoothness={2} material={m} position={p} rotation={r} castShadow receiveShadow />
}

// ── B · Piñata: papier-mâché covered in crepe-paper fringe, googly eyes ────
/**
 * Fringe rings stacked along y like shingles, each with a zig-zag cut edge flaring outward.
 * `profile(u)` is the radius (0..1) at u = 0 (top) … 1 (bottom). Colors are baked per ring.
 */
function fringe(len: number, rx: number, rz: number, profile: (u: number) => number, base: string, stripe?: string) {
  const n = Math.max(3, Math.round(len / 0.05))
  const h = (len / n) * 1.7
  const rings: THREE.BufferGeometry[] = []
  const baseColor = new THREE.Color(base)
  const stripeColor = stripe ? new THREE.Color(stripe) : null
  let seed = n * 13 + Math.round(len * 1000)
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < n; i++) {
    const u0 = i / n
    const u1 = Math.min(1, (i + 1.7) / n)
    const top = Math.max(0.12, profile(u0))
    const bot = Math.max(0.12, profile(u1)) * 1.12
    const g = new THREE.CylinderGeometry(1, 1, h, 20, 1, true)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < pos.count; v++) {
      const isTop = pos.getY(v) > 0
      const j = v % 21
      const jitter = 0.95 + rand() * 0.1
      const r = (isTop ? top : bot * (j % 2 ? 0.94 : 1.04)) * jitter
      pos.setX(v, pos.getX(v) * r * rx)
      pos.setZ(v, pos.getZ(v) * r * rz)
      // cut the bottom edge into fringe teeth
      if (!isTop && j % 2) pos.setY(v, pos.getY(v) + h * 0.38)
    }
    g.translate(0, len / 2 - u0 * len - h / 2, 0)
    const c = stripeColor && i % 3 === 1 ? stripeColor : baseColor.clone().offsetHSL(0, 0, i % 2 ? 0.05 : -0.03)
    const colors = new Float32Array(pos.count * 3)
    for (let v = 0; v < pos.count; v++) c.toArray(colors, v * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    rings.push(g)
  }
  const merged = mergeGeometries(rings)!
  merged.computeVertexNormals()
  return merged
}

const paperMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
const ellipse = (u: number) => Math.sqrt(Math.max(0, 1 - Math.pow(2 * u - 1, 2)))
const sphere = new THREE.SphereGeometry(1, 16, 12)

const PinataPart: Kit['Part'] = ({ part, accent }) => {
  const { s, p, d, r, c, stripe } = part
  const geo = useMemo(() => {
    if (s === 'eye') return null
    // bodies run front-to-back, so their fringe points toward the tail; everything else hangs down
    if (s === 'blob' && d[2] >= d[1]) {
      const g = fringe(d[2], d[0] / 2, d[1] / 2, ellipse, c, stripe ? accent : undefined)
      g.rotateX(Math.PI / 2)
      return g
    }
    if (s === 'blob') return fringe(d[1], d[0] / 2, d[2] / 2, ellipse, c, stripe ? accent : undefined)
    if (s === 'cone') return fringe(d[1], d[0] / 2, d[2] / 2, (u) => 0.15 + u * 0.85, c)
    return fringe(d[1], d[0] / 2, d[2] / 2, () => 1, c, stripe ? accent : undefined)
  }, [s, d, c, stripe, accent])
  const core = cached(`core${c}`, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).offsetHSL(0, 0, -0.08), roughness: 1 }))

  if (s === 'eye') {
    // big googly eyes: the most Viva Piñata thing there is
    const white = cached('googlyW', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }))
    const black = cached('googlyB', () => new THREE.MeshStandardMaterial({ color: '#15101a', roughness: 0.2 }))
    return (
      <group position={p}>
        <mesh geometry={sphere} material={white} scale={d[0] * 1.35} />
        <mesh geometry={sphere} material={black} position={[0, -d[0] * 0.2, d[0] * 1.05]} scale={d[0] * 0.62} />
        <mesh geometry={sphere} material={white} position={[d[0] * 0.2, 0, d[0] * 1.55]} scale={d[0] * 0.18} />
      </group>
    )
  }
  return (
    <group position={p} rotation={r}>
      <mesh geometry={sphere} material={core} scale={[d[0] * 0.44, d[1] * 0.44, d[2] * 0.44]} />
      <mesh geometry={geo!} material={paperMat} castShadow />
    </group>
  )
}

// ── C · Alebrije: carved wood, lacquered, hand-painted bands and dots ──────
function paint(base: string, accent: string, kind: 'body' | 'bands') {
  const key = `${base}${accent}${kind}`
  return cached(key, () => {
    const W = 256
    const H = 128
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const g = cv.getContext('2d')!
    g.fillStyle = base
    g.fillRect(0, 0, W, H)
    g.fillStyle = accent
    if (kind === 'body') {
      g.beginPath()
      for (let i = 0; i <= 16; i++) g.lineTo((W / 16) * i, H * 0.5 + (i % 2 ? 10 : -10))
      for (let i = 16; i >= 0; i--) g.lineTo((W / 16) * i, H * 0.5 + (i % 2 ? 10 : -10) + 10)
      g.fill()
      g.fillStyle = '#fbeef3'
      for (const y of [0.22, 0.8]) for (let i = 0; i < 10; i++) {
        g.beginPath()
        g.arc((W / 10) * (i + 0.5), H * y, 4, 0, 7)
        g.fill()
      }
    } else {
      g.fillRect(0, H * 0.3, W, 10)
      g.fillRect(0, H * 0.62, W, 6)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, flatShading: true })
  })
}

const facet = new THREE.SphereGeometry(1, 12, 9)
const post = new THREE.CylinderGeometry(0.5, 0.4, 1, 7)
const tip = new THREE.ConeGeometry(0.5, 1, 6)
const ring = new THREE.TorusGeometry(0.75, 0.2, 6, 14)

const AlebrijePart: Kit['Part'] = ({ part, accent }) => {
  const { s, p, d, r, c, stripe } = part
  const plain = cached(`lac${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, flatShading: true }))
  if (s === 'eye') {
    const gold = cached('lacGold', () => new THREE.MeshStandardMaterial({ color: '#f7c51e', roughness: 0.3 }))
    return (
      <group position={p}>
        <mesh geometry={facet} material={plain} scale={d[0] * 0.9} />
        <mesh geometry={ring} material={gold} scale={d[0]} position={[0, 0, d[0] * 0.2]} />
      </group>
    )
  }
  if (s === 'cone') return <mesh geometry={tip} material={plain} position={p} rotation={r} scale={d} castShadow />
  if (s === 'limb')
    return <mesh geometry={post} material={stripe ? paint(c, accent, 'bands') : paint(c, accent, 'bands')} position={p} rotation={r} scale={[d[0], d[1], d[2]]} castShadow />
  return <mesh geometry={facet} material={stripe ? paint(c, accent, 'body') : plain} position={p} rotation={r} scale={[d[0] / 2, d[1] / 2, d[2] / 2]} castShadow />
}

export const kits: Kit[] = [
  {
    key: 'A',
    name: 'Cubo',
    idea: 'Chunky rounded cubes, like painted wooden toys. Stiff, bouncy little steps.',
    gait: { amp: 0.7, bob: 0.06, hop: 0, roll: 0, nod: 0.07, freq: 1.8 },
    Part: CuboPart,
  },
  {
    key: 'B',
    name: 'Piñata',
    idea: 'Real piñatas: papier-mâché covered in crepe-paper fringe, big googly eyes. They waddle and hop on stiff legs.',
    gait: { amp: 0.38, bob: 0.02, hop: 0.09, roll: 0.16, nod: 0.05, freq: 1.6 },
    Part: PinataPart,
  },
  {
    key: 'C',
    name: 'Alebrije',
    idea: 'Carved Oaxacan figurines: faceted, lacquered, painted with zigzags and dots. A smooth trot.',
    gait: { amp: 0.75, bob: 0.04, hop: 0, roll: 0.03, nod: 0.08, freq: 2 },
    Part: AlebrijePart,
  },
]
