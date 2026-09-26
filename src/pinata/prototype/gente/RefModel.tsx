// PROTOTYPE — dev only: a reference model the user dropped in docs/reference (an OBJ with its MTL and textures), stood
// in the scene to compare against a figure (the gente stage's view=compare). The files are NOT part of the app: they
// are fetched from the dev server's docs/ folder, untracked, and never copied or converted. A small OBJ/MTL reader of
// our own: the stages don't import three/examples (see docs/pinata-humans.md §9).
import { useEffect, useState } from 'react'
import * as THREE from 'three'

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

/**
 * The reference stood on the floor at the origin, turned to face +x (as the figures do), scaled so it stands `height`
 * tall. Renders nothing outside the dev server.
 */
export function RefModel({ dir, obj, height, turn = Math.PI / 2 }: Ref & { height: number; turn?: number }) {
  const [m, setM] = useState<Awaited<ReturnType<typeof loadObj>> | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    let live = true
    loadObj({ dir, obj }).then((r) => live && setM(r))
    return () => {
      live = false
    }
  }, [dir, obj])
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
  if (!m) return null
  const b = m.geo.boundingBox!
  const s = height / (b.max.y - b.min.y)
  const c = b.getCenter(new THREE.Vector3())
  return (
    <group rotation-y={turn} scale={s}>
      <mesh geometry={m.geo} material={m.mats} position={[-c.x, -b.min.y, -c.z]} />
    </group>
  )
}
