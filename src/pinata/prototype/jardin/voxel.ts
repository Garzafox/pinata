// PROTOTYPE — the voxel bits variants B and C share: the block palette and a face-culling mesher.
// The mesher is the thing under test (how many triangles, how long a remesh takes), so it's the plain one: every
// solid block's face that touches air becomes a quad, coloured by block and face, with a little per-block jitter so
// the cubes read as cut paper rather than plastic.
import * as THREE from 'three'

export interface Block {
  name: string
  top: string
  side: string
}

/** 0 is air; the rest are what you can place (the order is the hotbar's) */
export const BLOCKS: (Block | null)[] = [
  null,
  { name: 'Pasto', top: '#6fae4f', side: '#8a6340' },
  { name: 'Tierra', top: '#8a6340', side: '#7b5636' },
  { name: 'Papel rosa', top: '#e8488a', side: '#d63b7a' },
  { name: 'Papel turquesa', top: '#22b3b0', side: '#1a9c99' },
  { name: 'Papel amarillo', top: '#f5c22b', side: '#e6b01c' },
  { name: 'Cantera', top: '#d9a577', side: '#c99468' },
  { name: 'Acero', top: '#6b7580', side: '#5a636d' },
  { name: 'Madera', top: '#a8733f', side: '#8f6034' },
  { name: 'Agua', top: '#3aa0d8', side: '#338fc2' },
  { name: 'Piedra', top: '#9a948c', side: '#8a847c' },
  { name: 'Hoja', top: '#3f8f3a', side: '#367d32' },
]
export const B = { air: 0, pasto: 1, tierra: 2, rosa: 3, turquesa: 4, amarillo: 5, cantera: 6, acero: 7, madera: 8, agua: 9, piedra: 10, hoja: 11 } as const
/** what the hotbar offers (keys 1–9, 0) */
export const HOTBAR = [B.pasto, B.tierra, B.rosa, B.turquesa, B.amarillo, B.cantera, B.acero, B.madera, B.agua, B.hoja]

const COLORS = BLOCKS.map((b) => (b ? { top: new THREE.Color(b.top), side: new THREE.Color(b.side) } : null))

// the six faces: normal, the four corners (unit cube, counter-clockwise seen from outside), and a light factor
const FACES: { n: [number, number, number]; c: [number, number, number][]; shade: number }[] = [
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 0.86 },
  { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55 },
  { n: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], shade: 0.92 },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], shade: 0.74 },
]

const jitter = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return 0.93 + (h - Math.floor(h)) * 0.1
}

/**
 * Meshes a box of blocks. `get(x, y, z)` answers for any cell, including one step outside the box (so faces against a
 * neighbouring chunk are culled too). `size` is one block's edge in metres; `origin` is where cell (0,0,0) sits.
 */
export function meshBlocks(
  dims: [number, number, number],
  get: (x: number, y: number, z: number) => number,
  size: number,
  origin: [number, number, number],
  into?: THREE.BufferGeometry,
): { geometry: THREE.BufferGeometry; quads: number } {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const [sx, sy, sz] = dims
  const tmp = new THREE.Color()
  let quads = 0
  for (let y = 0; y < sy; y++)
    for (let z = 0; z < sz; z++)
      for (let x = 0; x < sx; x++) {
        const id = get(x, y, z)
        const c = COLORS[id]
        if (!c) continue
        const j = jitter(x + origin[0], y, z + origin[2])
        for (const f of FACES) {
          if (get(x + f.n[0], y + f.n[1], z + f.n[2]) !== 0) continue
          const base = pos.length / 3
          tmp.copy(f.n[1] === 1 ? c.top : c.side).multiplyScalar(f.shade * j)
          for (const [cx, cy, cz] of f.c) {
            pos.push(origin[0] + (x + cx) * size, origin[1] + (y + cy) * size, origin[2] + (z + cz) * size)
            nor.push(...f.n)
            col.push(tmp.r, tmp.g, tmp.b)
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
          quads++
        }
      }
  const geometry = into ?? new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geometry.setIndex(idx)
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
  return { geometry, quads }
}
