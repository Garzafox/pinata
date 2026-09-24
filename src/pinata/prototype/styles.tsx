// PROTOTYPE — two ways to build the same animals (round 3). Each kit renders a blueprint Part and sets the walk's feel.
import { useMemo, type FC } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Part, Pattern, V3 } from './blueprints'

export type Gait = {
  /** leg swing (radians) */ amp: number
  /** body bob per step */ bob: number
  /** whole-animal hop per step */ hop: number
  /** side-to-side waddle */ roll: number
  /** head nod */ nod: number
  /** steps per second at speed 1 */ freq: number
}

export type PartProps = { part: Part; accent: string; pattern: Pattern }
export type Kit = { key: 'A' | 'D'; name: string; idea: string; gait: Gait; Part: FC<PartProps> }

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

// ── D · Cubo piñata: boxy piñatas covered in crepe-paper fringe on every face ──
let seed = 1
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

type Painter = (x: number, y: number, z: number, row: number) => THREE.Color

/** Decide each paper tooth's color from the animal's pattern, in the part's own coordinates. */
function painter(d: V3, base: string, accent: string, pattern: Pattern, patterned: boolean, key: string): Painter {
  const b = new THREE.Color(base)
  const a = new THREE.Color(accent)
  const light = b.clone().offsetHSL(0, 0, 0.045)
  const dark = b.clone().offsetHSL(0, 0, -0.035)
  const deep = b.clone().offsetHSL(0, -0.05, -0.14)
  const shade = (row: number) => (row % 2 ? light : dark)
  if (!patterned || pattern.kind === 'none') return (_x, _y, _z, row) => shade(row)
  if (pattern.kind === 'bands') return (_x, _y, _z, row) => (row % 3 === 1 ? a : shade(row))

  // spots: scatter centers over the part's surface, deterministic per part
  seed = [...key].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 2147483646, 7) + 1
  const [w, h, l] = d
  const faces: { area: number; pick: () => THREE.Vector3 }[] = [
    { area: h * l, pick: () => new THREE.Vector3(w / 2, (rand() - 0.5) * h, (rand() - 0.5) * l) },
    { area: h * l, pick: () => new THREE.Vector3(-w / 2, (rand() - 0.5) * h, (rand() - 0.5) * l) },
    { area: w * l, pick: () => new THREE.Vector3((rand() - 0.5) * w, h / 2, (rand() - 0.5) * l) },
    { area: w * h, pick: () => new THREE.Vector3((rand() - 0.5) * w, (rand() - 0.5) * h, l / 2) },
    { area: w * h, pick: () => new THREE.Vector3((rand() - 0.5) * w, (rand() - 0.5) * h, -l / 2) },
  ]
  const total = faces.reduce((s, f) => s + f.area, 0)
  const count = Math.max(1, Math.round(total * pattern.density))
  const spots: THREE.Vector3[] = []
  for (let i = 0; i < count; i++) {
    let t = rand() * total
    const f = faces.find((f) => (t -= f.area) <= 0) ?? faces[0]!
    spots.push(f.pick())
  }
  const p = new THREE.Vector3()
  const R = pattern.size
  return (x, y, z, row) => {
    p.set(x, y, z)
    let best = Infinity
    for (const s of spots) best = Math.min(best, s.distanceTo(p))
    if (best > R) return shade(row)
    if (pattern.rosette) return best > R * 0.5 ? a : deep // an ink ring around a darker center
    return a
  }
}

type Face = { n: V3; u: V3; v: V3; eu: number; ev: number; c: number }

/**
 * Rows of crepe-paper strips glued on all six faces of a box, the way real piñatas are covered.
 * Each strip is a row of pointed teeth hanging along -v; upper rows sit a little further out so they overlap
 * the row below. Every tooth gets its own vertices so it can take its own color.
 */
function boxFringe(d: V3, paint: Painter, rowH = 0.045, toothW = 0.028) {
  const [w, h, l] = d
  const faces: Face[] = [
    { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], eu: l, ev: h, c: w / 2 },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], eu: l, ev: h, c: w / 2 },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], eu: w, ev: h, c: l / 2 },
    { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], eu: w, ev: h, c: l / 2 },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], eu: w, ev: l, c: h / 2 },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], eu: w, ev: l, c: h / 2 },
  ]
  const pos: number[] = []
  const col: number[] = []
  const P = (f: Face, uu: number, vv: number, off: number): V3 => [
    f.n[0] * (f.c + off) + f.u[0] * uu + f.v[0] * vv,
    f.n[1] * (f.c + off) + f.u[1] * uu + f.v[1] * vv,
    f.n[2] * (f.c + off) + f.u[2] * uu + f.v[2] * vv,
  ]
  const tmp = new THREE.Vector3()
  for (const f of faces) {
    const rows = Math.max(2, Math.round(f.ev / rowH))
    const step = f.ev / rows
    const hh = step * 1.65
    const teeth = Math.max(2, Math.round((f.eu * 1.04) / toothW))
    const tw = (f.eu * 1.04) / teeth
    // winding: triangles must face +n
    const cross = new THREE.Vector3(...f.u).cross(new THREE.Vector3(...f.v).negate())
    const flip = cross.dot(new THREE.Vector3(...f.n)) < 0
    for (let r = 0; r < rows; r++) {
      const top = f.ev / 2 - r * step + step * 0.12
      const off0 = 0.004 + (rows - r) * 0.0012 // upper rows sit further out
      const off1 = off0 + 0.014 // teeth flare outward
      for (let t = 0; t < teeth; t++) {
        const u0 = -f.eu * 0.52 + t * tw
        const u1 = u0 + tw
        const um = (u0 + u1) / 2
        const depth = hh * (0.85 + rand() * 0.25)
        const tl = P(f, u0, top, off0)
        const tr = P(f, u1, top, off0)
        const br = P(f, u1, top - depth * 0.62, off1)
        const bm = P(f, um, top - depth, off1 + 0.004)
        const bl = P(f, u0, top - depth * 0.62, off1)
        const tris: [V3, V3, V3][] = [
          [tl, tr, br],
          [tl, br, bm],
          [tl, bm, bl],
        ]
        tmp.set(...P(f, um, top - depth * 0.4, 0))
        const c = paint(tmp.x, tmp.y, tmp.z, r)
        for (const [a, b, cc] of tris) {
          for (const v of flip ? [a, cc, b] : [a, b, cc]) {
            pos.push(...v)
            col.push(c.r, c.g, c.b)
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Fringe rings around a tapering cone (ears, beaks): square rings stacked like shingles. */
function coneFringe(d: V3, base: string) {
  const [w, h, l] = d
  const n = Math.max(3, Math.round(h / 0.045))
  const rings: THREE.BufferGeometry[] = []
  const b = new THREE.Color(base)
  for (let i = 0; i < n; i++) {
    const u0 = i / n
    const u1 = Math.min(1, (i + 1.7) / n)
    const g = new THREE.CylinderGeometry(0.18 + u0 * 0.82, (0.18 + u1 * 0.82) * 1.15, (h / n) * 1.7, 4, 1, true)
    g.rotateY(Math.PI / 4)
    g.scale(w * 0.72, 1, l * 0.72)
    g.translate(0, h / 2 - u0 * h - (h / n) * 0.85, 0)
    const c = b.clone().offsetHSL(0, 0, i % 2 ? 0.045 : -0.035)
    const pos = g.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    for (let v = 0; v < pos.count; v++) c.toArray(colors, v * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    rings.push(g.toNonIndexed())
  }
  const m = mergeGeometries(rings)!
  m.computeVertexNormals()
  return m
}

const paperMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
const pill = new RoundedBoxGeometry(1, 1, 1, 3, 0.35)
const INK = '#1a0a1f'
const DARK = new Set(['#1a0a1f', '#15101a'])

/** Toy eye: ink rim, white, colored iris, big pupil, two glints — lifted clear of the fringe. */
function ToyEye({ part }: { part: Part }) {
  const e = part.d[0]
  const iris = !DARK.has(part.c)
  return (
    <group position={part.p} rotation={part.r}>
      <group position-z={0.028}>
        <mesh geometry={pill} material={std(INK, 0.4)} scale={[e * 2.25, e * 2.5, e * 0.3]} />
        <mesh geometry={pill} material={std('#ffffff', 0.15)} position-z={e * 0.08} scale={[e * 1.95, e * 2.2, e * 0.32]} />
        {iris && <mesh geometry={pill} material={std(part.c, 0.2)} position={[0, -e * 0.12, e * 0.2]} scale={[e * 1.3, e * 1.45, e * 0.2]} />}
        <mesh geometry={pill} material={std('#120c16', 0.1)} position={[0, -e * 0.12, e * 0.27]} scale={iris ? [e * 0.75, e * 0.85, e * 0.18] : [e * 1.2, e * 1.35, e * 0.18]} />
        <mesh geometry={pill} material={std('#ffffff', 0.05)} position={[e * 0.3, e * 0.35, e * 0.36]} scale={e * 0.42} />
        <mesh geometry={pill} material={std('#ffffff', 0.05)} position={[-e * 0.28, -e * 0.42, e * 0.36]} scale={e * 0.2} />
      </group>
    </group>
  )
}

const PinataPart: FC<PartProps> = ({ part, accent, pattern }) => {
  const { s, p, d, r, c, stripe } = part
  const geo = useMemo(() => {
    if (s === 'eye') return null
    if (s === 'cone') return coneFringe(d, c)
    return boxFringe(d, painter(d, c, accent, pattern, !!stripe, `${c}${p.join()}${d.join()}`))
  }, [s, d, c, stripe, accent, pattern, p])
  if (s === 'eye') return <ToyEye part={part} />
  if (part.decal) return null
  // thin sticks and dots (beaks, antennae, mouths) are painted pieces, not paper
  if (d.filter((x) => x < 0.035).length >= 2) return <CuboPart part={part} accent={accent} pattern={pattern} />
  const core = std(new THREE.Color(c).offsetHSL(0, 0, -0.1).getStyle(), 1)
  return (
    <group position={p} rotation={r}>
      {s === 'cone' ? (
        <mesh geometry={pyramid} material={core} scale={[d[0] * 0.85, d[1] * 0.95, d[2] * 0.85]} />
      ) : (
        <mesh geometry={pill} material={core} scale={[d[0] * 0.97, d[1] * 0.97, d[2] * 0.97]} />
      )}
      <mesh geometry={geo!} material={paperMat} castShadow />
    </group>
  )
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
    key: 'D',
    name: 'Cubo piñata',
    idea: 'Boxy piñatas: every face covered in rows of crepe-paper fringe, patterns chosen per animal, toy eyes.',
    gait: { amp: 0.6, bob: 0.05, hop: 0.05, roll: 0.06, nod: 0.06, freq: 1.8 },
    Part: PinataPart,
  },
]
