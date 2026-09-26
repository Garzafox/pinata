// PROTOTYPE — dev only: a reference model the user dropped in docs/reference (an OBJ with its MTL and textures), stood
// in the scene to compare against a figure (the gente stage's view=compare). The files are NOT part of the app: they
// are fetched from the dev server's docs/ folder, untracked, and never copied or converted. A small OBJ/MTL reader of
// our own: the stages don't import three/examples (see docs/pinata-humans.md §9). With a rig (joints measured from
// the mesh) it moves with the figure beside it, for comparing motion.
import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type Pose, applyPose } from '../humano/pose'

interface Ref {
  /** folder under /docs/reference/humans/, and the OBJ in it */
  dir: string
  obj: string
}

async function loadMtl(base: string, name: string): Promise<Map<string, string>> {
  const text = await (await fetch(base + encodeURIComponent(name))).text()
  const maps = new Map<string, string>()
  let cur = ''
  for (const line of text.split('\n')) {
    const [k, ...rest] = line.trim().split(/\s+/)
    if (k === 'newmtl') cur = rest.join(' ')
    if (k === 'map_Kd' && cur) maps.set(cur, rest.join(' '))
  }
  return maps
}

/** positions and uvs per triangle, one group per material, the materials textured from the MTL */
async function loadObj({ dir, obj }: Ref) {
  const base = `/docs/reference/humans/${dir.split('/').map(encodeURIComponent).join('/')}/`
  const text = await (await fetch(base + encodeURIComponent(obj))).text()
  const v: number[] = []
  const vt: number[] = []
  const pos: number[] = []
  const uv: number[] = []
  const groups: { mat: string; start: number }[] = []
  let mtl = ''
  for (const line of text.split('\n')) {
    const t = line.trim().split(/\s+/)
    const k = t[0]
    if (k === 'v') v.push(+t[1]!, +t[2]!, +t[3]!)
    else if (k === 'vt') vt.push(+t[1]!, +t[2]!)
    else if (k === 'mtllib') mtl = t.slice(1).join(' ')
    else if (k === 'usemtl') groups.push({ mat: t.slice(1).join(' '), start: pos.length / 3 })
    else if (k === 'f') {
      const idx = t.slice(1).map((s) => s.split('/').map((n) => parseInt(n, 10)))
      // a fan over the polygon; OBJ indices are 1-based, negative ones count from the end
      const at = (a: number, len: number) => (a < 0 ? len + a : a - 1)
      for (let i = 1; i + 1 < idx.length; i++) {
        for (const c of [idx[0]!, idx[i]!, idx[i + 1]!]) {
          const p = at(c[0]!, v.length / 3) * 3
          pos.push(v[p]!, v[p + 1]!, v[p + 2]!)
          const q = c[1] ? at(c[1], vt.length / 2) * 2 : -1
          uv.push(q >= 0 ? vt[q]! : 0, q >= 0 ? vt[q + 1]! : 0)
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const maps = mtl ? await loadMtl(base, mtl) : new Map<string, string>()
  const loader = new THREE.TextureLoader()
  const names = [...new Set(groups.map((g) => g.mat))]
  const mats = names.map((n) => {
    const file = maps.get(n)
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide })
    if (file) {
      m.map = loader.load(base + encodeURIComponent(file))
      m.map.colorSpace = THREE.SRGBColorSpace
    }
    // eyelashes, lenses and glass: see-through
    if (/Lash|Lens|Glass/i.test(n)) Object.assign(m, { transparent: true, opacity: 0.35, depthWrite: false })
    return m
  })
  groups.forEach((g, i) => {
    const end = i + 1 < groups.length ? groups[i + 1]!.start : pos.length / 3
    geo.addGroup(g.start, end - g.start, names.indexOf(g.mat))
  })
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  return { geo, mats }
}

/** joints of a reference, in its own file's coordinates (y up, facing +z, its right side toward −x); the left side
 * mirrors the right */
export interface RefRig {
  pelvis: V3
  spine: V3
  chest: V3
  neck: V3
  head: V3
  crown: V3
  shoulder: V3
  elbow: V3
  wrist: V3
  fingertip: V3
  hip: V3
  knee: V3
  ankle: V3
  ball: V3
  toe: V3
  /** how far the arms are lowered from the file's T-pose to rest in the figures' A-pose (rad) */
  lower: number
}

/** Gabriel Agreste (docs/reference/humans/Ladybug_3D), measured from slices of his mesh (1.358 tall, in a T-pose) */
export const GABRIEL_RIG: RefRig = {
  pelvis: [0, 0.7, 0.02],
  spine: [0, 0.82, 0.02],
  chest: [0, 0.95, 0.02],
  neck: [0, 1.12, 0.01],
  head: [0, 1.18, 0.015],
  crown: [0, 1.33, 0.01],
  shoulder: [-0.13, 1.045, -0.025],
  elbow: [-0.33, 1.045, -0.027],
  wrist: [-0.53, 1.042, -0.027],
  fingertip: [-0.64, 1.045, -0.03],
  hip: [-0.065, 0.64, 0.015],
  knee: [-0.066, 0.35, 0.02],
  ankle: [-0.067, 0.07, 0.0],
  ball: [-0.067, 0.025, 0.09],
  toe: [-0.067, 0.02, 0.15],
  // the kit's upper arm hangs ~27° out from the side: from the T-pose's 90°, down 63°
  lower: (63 * Math.PI) / 180,
}

type V3 = [number, number, number]

interface BoneSpec {
  name: string
  parent: string | null
  at: V3
  /** the far end of its segment, for the weights */
  end: V3
  /** which side's vertices it may take: 1 right (+z in the figure), −1 left, 0 either */
  side: number
  /** lowered with the arm from the T-pose (the arm chain) */
  arm: number
}

/**
 * Rig a reference for the figures' clips: the same bone names and hierarchy as the body kit (../humano/body.ts), its
 * joints placed from `rig`, weights from each vertex's distance to the bone segments (a soft nearest-bone, top four),
 * then the arms lowered from the T-pose into the kit's A-pose and baked as the rest shape, so the kit's poses read the
 * same on it (bones rest unrotated, world-aligned, at their pivots).
 */
function rigged(geo: THREE.BufferGeometry, rig: RefRig, place: (p: V3) => V3) {
  const mir = (p: V3): V3 => [-p[0], p[1], p[2]]
  const bones: BoneSpec[] = [
    { name: 'pelvis', parent: null, at: rig.pelvis, end: rig.spine, side: 0, arm: 0 },
    { name: 'spine', parent: 'pelvis', at: rig.spine, end: rig.chest, side: 0, arm: 0 },
    { name: 'chest', parent: 'spine', at: rig.chest, end: rig.neck, side: 0, arm: 0 },
    { name: 'neck', parent: 'chest', at: rig.neck, end: rig.head, side: 0, arm: 0 },
    { name: 'head', parent: 'neck', at: rig.head, end: rig.crown, side: 0, arm: 0 },
  ]
  for (const [n, side, f] of [['R', 1, (p: V3) => p], ['L', -1, mir]] as const) {
    bones.push(
      { name: `upperarm${n}`, parent: 'chest', at: f(rig.shoulder), end: f(rig.elbow), side, arm: side },
      { name: `forearm${n}`, parent: `upperarm${n}`, at: f(rig.elbow), end: f(rig.wrist), side, arm: side },
      { name: `hand${n}`, parent: `forearm${n}`, at: f(rig.wrist), end: f(rig.fingertip), side, arm: side },
      { name: `thigh${n}`, parent: 'pelvis', at: f(rig.hip), end: f(rig.knee), side, arm: 0 },
      { name: `shin${n}`, parent: `thigh${n}`, at: f(rig.knee), end: f(rig.ankle), side, arm: 0 },
      { name: `foot${n}`, parent: `shin${n}`, at: f(rig.ankle), end: f(rig.ball), side, arm: 0 },
      { name: `toes${n}`, parent: `foot${n}`, at: f(rig.ball), end: f(rig.toe), side, arm: 0 },
    )
  }
  for (const b of bones) {
    b.at = place(b.at)
    b.end = place(b.end)
  }
  const P = geo.attributes.position as THREE.BufferAttribute
  const n = P.count
  const index = new Uint16Array(n * 4)
  const weight = new Float32Array(n * 4)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const p = new THREE.Vector3()
  const seg = new THREE.Line3()
  const q = new THREE.Vector3()
  const TAU = 0.012
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(P, v)
    // the figure's right is +z; near the middle both sides may take a vertex
    const d = bones.map((bn) => {
      if (bn.side * p.z < -0.02) return Infinity
      seg.set(a.set(...bn.at), b.set(...bn.end))
      return seg.closestPointToPoint(p, true, q).distanceTo(p)
    })
    const best = d.map((x, i) => [x, i] as const).sort((x, y) => x[0] - y[0]).slice(0, 4)
    const w = best.map(([x]) => Math.exp(-(x - best[0]![0]) / TAU))
    const sum = w.reduce((s, x) => s + x, 0)
    best.forEach(([, i], k) => {
      index[v * 4 + k] = i
      weight[v * 4 + k] = w[k]! / sum
    })
  }
  // lower the arms into the A-pose and keep that as the rest shape
  const fix = (side: number) => new THREE.Matrix4().makeRotationX(side * rig.lower)
  const about = (m: THREE.Matrix4, c: V3) => new THREE.Matrix4().makeTranslation(...c).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-c[0], -c[1], -c[2]))
  const shoulderOf = (side: number) => bones.find((bn) => bn.name === `upperarm${side > 0 ? 'R' : 'L'}`)!.at
  const lowerM = { 1: about(fix(1), shoulderOf(1)), [-1]: about(fix(-1), shoulderOf(-1)) } as Record<number, THREE.Matrix4>
  const out = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(P, v)
    q.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const bn = bones[index[v * 4 + k]!]!
      const w = weight[v * 4 + k]!
      if (!w) continue
      a.copy(p)
      if (bn.arm) a.applyMatrix4(lowerM[bn.arm]!)
      q.addScaledVector(a, w)
    }
    out.set([q.x, q.y, q.z], v * 3)
  }
  for (const bn of bones) {
    if (!bn.arm) continue
    a.set(...bn.at).applyMatrix4(lowerM[bn.arm]!)
    bn.at = [a.x, a.y, a.z]
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  geo.computeVertexNormals()
  return bones
}

const CURL = { R: [0, 0, 1] as V3, L: [0, 0, 1] as V3 }

/**
 * The reference stood on the floor at the origin, turned to face +x (as the figures do), scaled so it stands `height`
 * tall. With `rig` and `pose`, rigged to the kit's bones and moved by the same pose as the figure beside it (the
 * panel's clip). Renders nothing outside the dev server.
 */
export function RefModel({ dir, obj, height, rig, pose }: Ref & { height: number; rig?: RefRig; pose?: () => Pose }) {
  const [m, setM] = useState<Awaited<ReturnType<typeof loadObj>> | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    let live = true
    loadObj({ dir, obj }).then((r) => live && setM(r))
    return () => {
      live = false
    }
  }, [dir, obj])
  const built = useMemo(() => {
    if (!m) return null
    const geo = m.geo.clone()
    const bb = geo.boundingBox!
    const s = height / (bb.max.y - bb.min.y)
    const c = bb.getCenter(new THREE.Vector3())
    // stood at the origin facing +x: its right side (−x in the file) to +z, the figures' right
    const place = (p: V3): V3 => [(p[2] - c.z) * s, (p[1] - bb.min.y) * s, -(p[0] - c.x) * s]
    const P = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = place([P.getX(i), P.getY(i), P.getZ(i)])
      P.setXYZ(i, x, y, z)
    }
    geo.computeVertexNormals()
    const g = new THREE.Group()
    if (!rig || !pose) {
      g.add(new THREE.Mesh(geo, m.mats))
      return { g, geo, skel: null }
    }
    const specs = rigged(geo, rig, place)
    const byName = new Map(specs.map((b, i) => [b.name, i]))
    const bones = specs.map((b) => Object.assign(new THREE.Bone(), { name: b.name }))
    const rest = specs.map((b) => {
      const pp = b.parent ? specs[byName.get(b.parent)!]!.at : ([0, 0, 0] as V3)
      return new THREE.Vector3(b.at[0] - pp[0], b.at[1] - pp[1], b.at[2] - pp[2])
    })
    specs.forEach((b, i) => {
      bones[i]!.position.copy(rest[i]!)
      if (b.parent) bones[byName.get(b.parent)!]!.add(bones[i]!)
    })
    g.add(bones[0]!)
    g.updateMatrixWorld(true)
    const mesh = new THREE.SkinnedMesh(geo, m.mats)
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4())
    mesh.frustumCulled = false
    g.add(mesh)
    return { g, geo, skel: { bones, rest, names: specs.map((b) => b.name) } }
  }, [m, height, rig, pose])
  useFrame(() => {
    if (built?.skel && pose) applyPose(built.skel.bones, built.skel.names, built.skel.rest, pose(), CURL)
  })
  useEffect(() => () => built?.geo.dispose(), [built])
  useEffect(
    () => () => {
      m?.geo.dispose()
      for (const x of m?.mats ?? []) {
        x.map?.dispose()
        x.dispose()
      }
    },
    [m],
  )
  return built ? <primitive object={built.g} /> : null
}
