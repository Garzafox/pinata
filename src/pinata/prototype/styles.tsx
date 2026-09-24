// PROTOTYPE — four ways to build the same animals (round 2). Each kit renders a blueprint Part and sets the walk's feel.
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

export type Kit = { key: 'A' | 'B' | 'C' | 'D'; name: string; idea: string; gait: Gait; Part: FC<{ part: Part; accent: string }> }

const mats = new Map<string, THREE.Material>()
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  if (!mats.has(key)) mats.set(key, make())
  return mats.get(key) as T
}
const std = (color: string, roughness = 0.55, extra: THREE.MeshStandardMaterialParameters = {}) =>
  cached(`std${color}${roughness}${JSON.stringify(extra)}`, () => new THREE.MeshStandardMaterial({ color, roughness, ...extra }))

const sphere = new THREE.SphereGeometry(1, 20, 14)
const cube = new THREE.BoxGeometry(1, 1, 1)
const pyramid = new THREE.CylinderGeometry(0.12, 0.7071, 1, 4, 1)
pyramid.rotateY(Math.PI / 4)

// ── A · Cubo: chunky rounded cubes, like a wooden toy ──────────────────────
const CuboPart: Kit['Part'] = ({ part }) => {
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

// ── crepe-paper fringe, shared by B and D ──────────────────────────────────
/**
 * Fringe rings stacked along y like shingles, each with a zig-zag cut edge flaring outward.
 * `profile(u)` is the radius (0..1) at u = 0 (top) … 1 (bottom). `square` bends the rings into rounded squares.
 * Colors are baked per ring (a stripe every third ring when `stripe` is set).
 */
function fringe(len: number, rx: number, rz: number, profile: (u: number) => number, base: string, opts: { stripe?: string; square?: boolean; ring?: number; flare?: number } = {}) {
  const ringLen = opts.ring ?? 0.05
  const flare = opts.flare ?? 1.12
  const n = Math.max(3, Math.round(len / ringLen))
  const h = (len / n) * 1.7
  const segs = opts.square ? 24 : 20
  const rings: THREE.BufferGeometry[] = []
  const baseColor = new THREE.Color(base)
  const stripeColor = opts.stripe ? new THREE.Color(opts.stripe) : null
  let seed = n * 13 + Math.round(len * 1000)
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  for (let i = 0; i < n; i++) {
    const u0 = i / n
    const u1 = Math.min(1, (i + 1.7) / n)
    const top = Math.max(0.12, profile(u0))
    const bot = Math.max(0.12, profile(u1)) * flare
    const g = new THREE.CylinderGeometry(1, 1, h, segs, 1, true)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < pos.count; v++) {
      const isTop = pos.getY(v) > 0
      const j = v % (segs + 1)
      let x = pos.getX(v)
      let z = pos.getZ(v)
      if (opts.square) {
        // squircle: push the circle out toward a square
        const m = Math.max(Math.abs(x), Math.abs(z)) || 1
        const k = 0.75
        x = x * (1 - k) + (x / m) * k * 0.92
        z = z * (1 - k) + (z / m) * k * 0.92
      }
      const jitter = 0.96 + rand() * 0.08
      const rr = (isTop ? top : bot * (j % 2 ? 0.94 : 1.04)) * jitter
      pos.setX(v, x * rr * rx)
      pos.setZ(v, z * rr * rz)
      if (!isTop && j % 2) pos.setY(v, pos.getY(v) + h * 0.38) // cut the bottom edge into fringe teeth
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
const boxy = (u: number) => 1 - 0.35 * Math.pow(Math.abs(2 * u - 1), 6)

/** Glossy domed eye set into the surface: a sunk white dome, a colored iris, a black pupil, a glint. */
function DomeEye({ part, ring }: { part: Part; ring?: string }) {
  const e = part.d[0]
  return (
    <group position={part.p} rotation={part.r}>
      {ring && <mesh geometry={sphere} material={std(ring, 0.35)} scale={[e * 1.55, e * 1.55, e * 0.3]} />}
      <mesh geometry={sphere} material={std('#ffffff', 0.18)} scale={[e * 1.2, e * 1.3, e * 0.55]} />
      <mesh geometry={sphere} material={std(part.c, 0.18)} position={[0, -e * 0.08, e * 0.36]} scale={[e * 0.75, e * 0.85, e * 0.3]} />
      <mesh geometry={sphere} material={std('#140d18', 0.1)} position={[0, -e * 0.08, e * 0.5]} scale={[e * 0.42, e * 0.5, e * 0.2]} />
      <mesh geometry={sphere} material={std('#ffffff', 0.05)} position={[e * 0.22, e * 0.25, e * 0.6]} scale={e * 0.16} />
    </group>
  )
}

function paperGeometry(part: Part, accent: string, square: boolean) {
  const { s, d, c, stripe } = part
  const o = { stripe: stripe ? accent : undefined, square }
  // bodies run front-to-back, so their fringe points toward the tail; everything else hangs down
  if (s === 'blob' && d[2] >= d[1]) {
    const g = fringe(d[2], d[0] / 2, d[1] / 2, square ? boxy : ellipse, c, o)
    g.rotateX(Math.PI / 2)
    return g
  }
  if (s === 'blob') return fringe(d[1], d[0] / 2, d[2] / 2, square ? boxy : ellipse, c, o)
  if (s === 'cone') return fringe(d[1], d[0] / 2, d[2] / 2, (u) => 0.18 + u * 0.82, c, { square })
  // legs: fewer, deeper, shaggier rings so they read as paper, not scales
  return fringe(d[1], d[0] / 2, d[2] / 2, () => 1, c, { ...o, ring: Math.max(0.06, d[0] * 0.9), flare: 1.3 })
}

// ── B · Piñata: papier-mâché covered in crepe-paper fringe ─────────────────
const PinataPart: Kit['Part'] = ({ part, accent }) => {
  const geo = useMemo(() => (part.s === 'eye' ? null : paperGeometry(part, accent, false)), [part, accent])
  if (part.s === 'eye') return <DomeEye part={part} />
  const { p, d, r, c } = part
  return (
    <group position={p} rotation={r}>
      <mesh geometry={sphere} material={std(new THREE.Color(c).offsetHSL(0, 0, -0.08).getStyle(), 1)} scale={[d[0] * 0.44, d[1] * 0.44, d[2] * 0.44]} />
      <mesh geometry={geo!} material={paperMat} castShadow />
    </group>
  )
}

// ── D · Cubo piñata: boxy piñatas, square rows of fringe over a rounded-cube core ──
const CuboPinataPart: Kit['Part'] = ({ part, accent }) => {
  const geo = useMemo(() => (part.s === 'eye' ? null : paperGeometry(part, accent, true)), [part, accent])
  if (part.s === 'eye') return <DomeEye part={part} />
  const { p, d, r, c } = part
  const core = std(new THREE.Color(c).offsetHSL(0, 0, -0.08).getStyle(), 1)
  return (
    <group position={p} rotation={r}>
      {part.s === 'cone' ? (
        <mesh geometry={pyramid} material={core} scale={[d[0] * 0.85, d[1] * 0.95, d[2] * 0.85]} />
      ) : (
        <RoundedBox args={[d[0] * 0.86, d[1] * 0.86, d[2] * 0.86]} radius={Math.min(...d) * 0.18} smoothness={1} material={core} />
      )}
      <mesh geometry={geo!} material={paperMat} castShadow />
    </group>
  )
}

// ── C · Alebrije: carved wood, lacquered, hand-painted bands and dots ──────
function paint(base: string, accent: string, kind: 'body' | 'bands') {
  return cached(`paint${base}${accent}${kind}`, () => {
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
      for (const y of [0.22, 0.8])
        for (let i = 0; i < 10; i++) {
          g.beginPath()
          g.arc((W / 10) * (i + 0.5), H * y, 4, 0, 7)
          g.fill()
        }
    } else {
      g.fillRect(0, H * 0.28, W, 12)
      g.fillStyle = '#fbeef3'
      g.fillRect(0, H * 0.6, W, 5)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, flatShading: true })
  })
}

const facet = new THREE.SphereGeometry(1, 12, 9)
// a carved leg: tapers toward the hoof, slight swell at the knee
const carvedLeg = new THREE.LatheGeometry(
  [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((t) => new THREE.Vector2(0.5 - t * 0.14 + (t > 0.4 && t < 0.6 ? 0.04 : 0), 0.5 - t)),
  8,
)
const tip = new THREE.ConeGeometry(0.5, 1, 6)

const AlebrijePart: Kit['Part'] = ({ part, accent }) => {
  const { s, p, d, r, c, stripe } = part
  const plain = std(c, 0.4, { flatShading: true })
  if (s === 'eye') return <DomeEye part={part} ring="#f7c51e" />
  if (s === 'cone') return <mesh geometry={tip} material={plain} position={p} rotation={r} scale={d} castShadow />
  if (s === 'limb') return <mesh geometry={carvedLeg} material={paint(c, accent, 'bands')} position={p} rotation={r} scale={d} castShadow />
  return <mesh geometry={facet} material={stripe ? paint(c, accent, 'body') : plain} position={p} rotation={r} scale={[d[0] / 2, d[1] / 2, d[2] / 2]} castShadow />
}

export const kits: Kit[] = [
  {
    key: 'A',
    name: 'Cubo',
    idea: 'Chunky rounded cubes, like painted wooden toys. Pixel eyes. Stiff, bouncy little steps.',
    gait: { amp: 0.7, bob: 0.06, hop: 0, roll: 0, nod: 0.07, freq: 1.8 },
    Part: CuboPart,
  },
  {
    key: 'B',
    name: 'Piñata',
    idea: 'Round piñatas: papier-mâché under crepe-paper fringe, shaggy paper legs, glossy domed eyes. A waddle and a hop.',
    gait: { amp: 0.42, bob: 0.02, hop: 0.08, roll: 0.14, nod: 0.05, freq: 1.6 },
    Part: PinataPart,
  },
  {
    key: 'C',
    name: 'Alebrije',
    idea: 'Carved Oaxacan figurines: faceted, lacquered, painted zigzags and dots, carved tapering legs, gold-ringed eyes.',
    gait: { amp: 0.75, bob: 0.04, hop: 0, roll: 0.03, nod: 0.08, freq: 2 },
    Part: AlebrijePart,
  },
  {
    key: 'D',
    name: 'Cubo piñata',
    idea: 'A + B: boxy piñatas. Rounded-cube cores wrapped in square rows of crepe-paper fringe. Boxy toy steps with a little hop.',
    gait: { amp: 0.6, bob: 0.05, hop: 0.05, roll: 0.06, nod: 0.06, freq: 1.8 },
    Part: CuboPinataPart,
  },
]
