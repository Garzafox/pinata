// PROTOTYPE — the gardener's axe, made like the garden's pieces (../jardin/props.ts): a wooden handle in tile-mosaic
// paper with a grain of darker streaks and a red paper grip wrap, a head of pale grey card with a darker bevelled edge
// and a painted rivet. Built once and shared (clone the object per holder; the geometry and materials are shared).
// Its origin is the grip point, where the right fist holds it near the handle's end: the handle runs up +y (to the
// head), the blade faces +x, the head is flat in x-y. AXE_GRIP seats it in the fist, in the right hand bone's frame
// (../humano/pose.ts chopPose swings it, the left fist AXE_GAP along the handle: below, at the butt).
import * as THREE from 'three'
import { handFrame } from '../humano/body'
import type { V3 } from '../paper/sdf'
import { RELIEF, type TileLook, type Tiles, tileMaterial } from '../paper/tileMaterial'

type Rgb = [number, number, number]
const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const LOOK: TileLook = { shingle: 0.72, value: 0.16, tilt: 0.2, roughness: 1, ...RELIEF }

/** handle: from the butt (y = BUTT) to its top through the head; 0.75 m long */
const BUTT = -0.17
const TOP = 0.58
/** the head's centre on the handle, and its size (a cartoon head, big enough to read from across the garden) */
const HEAD_Y = 0.5
const HS = 1.3
/** the red wrap: both fists' length of the handle */
const WRAP: [number, number] = [-0.165, 0.075]

// ── where it sits in the fist (the same seat chopPose reaches with) ─────────────────────────────────────────────────
// The fist's seat, in the hand bone's frame (its origin is the wrist and, as every bone of the rig, its axes are the
// figure's at rest: +x forward, +y up, +z right): along the hand (e1) and out of the palm (e3). The handle runs across
// the fist from the thumb (e2) slanted TILT toward the fingertips, the blade square to it, facing the knuckles' way.
const SEAT_ALONG = 0.056
const SEAT_OUT = 0.043
const TILT = 0.7
/** where the left fist holds, up the handle from the right one (m): below it, at the butt, as a right-handed chopper does */
export const AXE_GAP = -0.11

function grip() {
  const f = handFrame(1)
  const [e1, e2, e3] = [f.e1, f.e2, f.e3].map((v) => new THREE.Vector3(...v))
  const blade = e1!.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(e2!, -Math.sin(TILT))
  const handle = e1!.clone().multiplyScalar(Math.sin(TILT)).addScaledVector(e2!, Math.cos(TILT))
  const m = new THREE.Matrix4().makeBasis(blade, handle, blade.clone().cross(handle))
  const r = new THREE.Euler().setFromRotationMatrix(m, 'XYZ')
  const p = e1!.clone().multiplyScalar(SEAT_ALONG).addScaledVector(e3!, SEAT_OUT)
  return { position: [p.x, p.y, p.z] as V3, rotation: [r.x, r.y, r.z] as V3 }
}
/** the axe's offset from the right hand bone (`handR`), local: set `axe.position` and `axe.rotation` (XYZ) to these */
export const AXE_GRIP = grip()

// ── the paper ─────────────────────────────────────────────────────────────────────────────────────────────────────
const REGIONS = ['wood', 'grain', 'wrap', 'wrap2', 'steel', 'steel2', 'edge'] as const
type Region = (typeof REGIONS)[number]
const COLORS: Record<Region, string> = {
  wood: '#b57a44',
  grain: '#8a5530',
  wrap: '#d7263d',
  wrap2: '#a81830',
  steel: '#c9ccd0',
  steel2: '#b3b8be',
  edge: '#6d747c',
}

const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

/** the blade's profile (x, y) round the head: the poll behind the handle, the cheek, the bearded blade and its edge */
const HEAD: [number, number][] = (
  [
    [-0.045, -0.035],
    [0.03, -0.035],
    [0.075, -0.05],
    [0.13, -0.1],
    [0.175, -0.115],
    [0.195, -0.06],
    [0.2, 0],
    [0.195, 0.06],
    [0.18, 0.085],
    [0.12, 0.055],
    [0.07, 0.04],
    [0.03, 0.045],
    [-0.045, 0.045],
    [-0.055, 0.03],
    [-0.055, -0.02],
  ] as [number, number][]
).map(([x, y]) => [x * HS, HEAD_Y + y * HS])
/** how far x reaches before the cutting edge's band (the darker bevel), at height y */
const edgeAt = (y: number) => HS * (0.2 - 0.032 - 3.2 * ((y - HEAD_Y) / HS) ** 2)

function regionOf([x, y, z]: V3): Region {
  const r = Math.hypot(x, z)
  if (y > HEAD_Y - 0.125 * HS && y < HEAD_Y + 0.095 * HS && r > 0.0205) {
    if (x > edgeAt(y)) return 'edge'
    return cell(Math.floor(x / 0.035), Math.floor(y / 0.035), 7) < 0.3 ? 'steel2' : 'steel'
  }
  if (r < 0.04 && y > WRAP[0] && y < WRAP[1]) {
    // a spiral of overlapping turns
    const turn = (y - WRAP[0]) / 0.03 + Math.atan2(z, x) / (Math.PI * 2)
    return turn - Math.floor(turn) < 0.28 ? 'wrap2' : 'wrap'
  }
  // grain: long streaks up the handle, each wandering a little
  const a = Math.atan2(z, x) / (Math.PI * 2) + 0.5
  const streak = a * 7 + 0.35 * Math.sin(y * 9 + a * 13)
  return streak - Math.floor(streak) < 0.3 || cell(Math.floor(a * 7), Math.floor(y / 0.09), 3) < 0.12 ? 'grain' : 'wood'
}

function paint(min: V3, max: V3, vox: number): Tiles {
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * vox, min[1] + (j + 0.5) * vox, min[2] + (k + 0.5) * vox]
        data[i + dims[0] * (j + dims[1] * k)] = REGIONS.indexOf(regionOf(p))
      }
  return { data, min, dims }
}

// ── the shapes ────────────────────────────────────────────────────────────────────────────────────────────────────
function handle() {
  // a turned handle: a knob at the butt, a waist above the grip, slimming into the head
  const prof: [number, number][] = [
    [0.001, BUTT],
    [0.02, BUTT + 0.004],
    [0.027, BUTT + 0.02],
    [0.023, BUTT + 0.04],
    [0.0205, 0],
    [0.022, 0.2],
    [0.0195, 0.38],
    [0.0185, TOP - 0.012],
    [0.001, TOP],
  ]
  return new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  )
}

function head() {
  const shape = new THREE.Shape(HEAD.map(([x, y]) => new THREE.Vector2(x, y)))
  const bevel = 0.007
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 })
  g.translate(0, 0, -0.015)
  return g
}

function rivet() {
  // a painted rivet head each side of the head, over the handle
  const one = (s: number) => {
    const g = new THREE.CylinderGeometry(0.013, 0.016, 0.005, 10, 1)
    g.rotateX(Math.PI / 2)
    g.translate(0, HEAD_Y + 0.005, s * (0.015 + 0.007 + 0.002))
    return g
  }
  const a = one(1)
  const b = one(-1)
  const out = mergeAll([a, b])
  a.dispose()
  b.dispose()
  return out
}

function mergeAll(geos: THREE.BufferGeometry[]) {
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  for (const g of geos) {
    const base = pos.length / 3
    const p = g.attributes.position as THREE.BufferAttribute
    const q = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      nrm.push(q.getX(i), q.getY(i), q.getZ(i))
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) idx.push(base + i)
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.setIndex(idx)
  return out
}

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

let built: { object: THREE.Object3D; triangles: number } | null = null
function build() {
  const vox = 0.006
  const tiles = paint([-0.08, BUTT - 0.01, -0.04], [0.27, TOP + 0.01, 0.04], vox)
  const paper = { colors: REGIONS.map((r) => hex(COLORS[r])), tileW: 0.016, tileH: 0.012, vox }
  const mat = tileMaterial(tiles, LOOK, paper).material
  const rivetMat = new THREE.MeshStandardMaterial({ color: '#3b3f46', roughness: 0.55, metalness: 0.2 })
  const parts = [
    { geo: handle(), mat, name: 'handle' },
    { geo: head(), mat, name: 'head' },
    { geo: rivet(), mat: rivetMat, name: 'rivet' },
  ]
  const object = new THREE.Group()
  object.name = 'axe'
  for (const p of parts) object.add(Object.assign(new THREE.Mesh(p.geo, p.mat), { name: p.name }))
  return { object, triangles: parts.reduce((n, p) => n + tris(p.geo), 0) }
}

/** the axe (a new group each call, sharing one set of geometry and materials), its origin at the right fist's grip */
export function axe(): THREE.Object3D {
  built ??= build()
  return built.object.clone()
}

/** the axe's triangle count */
export function axeTriangles(): number {
  built ??= build()
  return built.triangles
}
