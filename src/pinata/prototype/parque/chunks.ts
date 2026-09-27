// PROTOTYPE — the park's ground cut into 64 m chunks, each drawn at one of three levels by its distance from the camera:
// near (a 2 m grid, < 90 m), mid (8 m, < 300 m), far (32 m). Near and mid chunks hang a 1.5 m skirt from their edges so
// the seams between levels never open to the sky; the far ones are all one mesh, whose index is refilled with just the
// chunks at the far level. The origin chunk isn't here: it's the collar round the plot (collar.ts). Chunk (i, j) spans
// x from i·64 − 32 to i·64 + 32, and z likewise, so the plot sits in the middle of chunk (0, 0).
import * as THREE from 'three'
import type { Rect } from './geo'
import type { Height } from './height'

export const CHUNK = 64
export type Level = 0 | 1 | 2
export const LEVELS = [
  { name: 'near', step: 2, until: 90 },
  { name: 'mid', step: 8, until: 300 },
  { name: 'far', step: 32, until: Infinity },
] as const
/** metres a chunk keeps its level past the line, so it doesn't flicker between two */
const HYST = 8
const SKIRT = 1.5

export interface Chunk {
  i: number
  j: number
  key: string
  x0: number
  z0: number
  x1: number
  z1: number
}

export const chunkKey = (x: number, z: number) => `${Math.round(x / CHUNK)},${Math.round(z / CHUNK)}`

/** every chunk that touches the rectangle, except the origin's */
export function chunksOver(r: Rect): Chunk[] {
  const out: Chunk[] = []
  for (let j = Math.round(r.z0 / CHUNK); j <= Math.round(r.z1 / CHUNK); j++)
    for (let i = Math.round(r.x0 / CHUNK); i <= Math.round(r.x1 / CHUNK); i++) {
      if (i === 0 && j === 0) continue
      out.push({ i, j, key: `${i},${j}`, x0: i * CHUNK - CHUNK / 2, z0: j * CHUNK - CHUNK / 2, x1: i * CHUNK + CHUNK / 2, z1: j * CHUNK + CHUNK / 2 })
    }
  return out
}

export function distToChunk(c: Chunk, x: number, z: number) {
  return Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1))
}

/** the level for a distance; `prev` holds its level for HYST metres past either line */
export function levelFor(d: number, prev?: Level): Level {
  const l: Level = d < LEVELS[0].until ? 0 : d < LEVELS[1].until ? 1 : 2
  if (prev === undefined || prev === l) return l
  if (prev < l && d < LEVELS[prev].until + HYST) return prev
  if (prev > l && d > LEVELS[l].until - HYST) return prev
  return l
}

function finish(pos: number[], nor: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  const n = pos.length / 3
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  // the jardín's ground paper reads these: nothing out here is dug or faced with stone
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

/** a near or mid chunk: its grid on the height (normals from the grid, with an apron a step round it), and its skirt */
export function chunkGeometry(c: Chunk, level: 0 | 1, height: Height) {
  const s = LEVELS[level].step
  const n = CHUNK / s
  const V = n + 1
  const A = V + 2
  const H = new Float32Array(A * A)
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) H[j * A + i] = height(c.x0 + (i - 1) * s, c.z0 + (j - 1) * s)
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  for (let j = 0; j < V; j++)
    for (let i = 0; i < V; i++) {
      const a = (j + 1) * A + (i + 1)
      pos.push(c.x0 + i * s, H[a]!, c.z0 + j * s)
      const nx = H[a - 1]! - H[a + 1]!
      const nz = H[a - A]! - H[a + A]!
      const l = Math.hypot(nx, 2 * s, nz)
      nor.push(nx / l, (2 * s) / l, nz / l)
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j * V + i
      idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  // the skirt: the edge's vertices again, lower, clockwise from above, walled facing out
  const border: number[] = []
  for (let i = 0; i < n; i++) border.push(i)
  for (let j = 0; j < n; j++) border.push(j * V + n)
  for (let i = n; i > 0; i--) border.push(n * V + i)
  for (let j = n; j > 0; j--) border.push(j * V)
  const base = pos.length / 3
  for (const v of border) {
    pos.push(pos[v * 3]!, pos[v * 3 + 1]! - SKIRT, pos[v * 3 + 2]!)
    nor.push(nor[v * 3]!, nor[v * 3 + 1]!, nor[v * 3 + 2]!)
  }
  const m = border.length
  for (let k = 0; k < m; k++) {
    const a = border[k]!
    const b = border[(k + 1) % m]!
    const a2 = base + k
    const b2 = base + ((k + 1) % m)
    idx.push(a, b, a2, b, b2, a2)
  }
  return finish(pos, nor, idx)
}

/** every chunk at the far level as one mesh (normals straight up: it's flat and in the haze), shown by refilling its index */
export function farGround(chunks: Chunk[], height: Height) {
  const s = LEVELS[2].step
  const n = CHUNK / s
  const V = n + 1
  const pos: number[] = []
  const nor: number[] = []
  for (const c of chunks)
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const x = c.x0 + i * s
        const z = c.z0 + j * s
        pos.push(x, height(x, z), z)
        nor.push(0, 1, 0)
      }
  const template: number[] = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j * V + i
      template.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  const index = new Uint32Array(chunks.length * template.length)
  const geometry = finish(pos, nor, [])
  const attr = new THREE.BufferAttribute(index, 1)
  geometry.setIndex(attr)
  geometry.setDrawRange(0, 0)
  const show = (keep: (c: Chunk) => boolean) => {
    let m = 0
    chunks.forEach((c, k) => {
      if (!keep(c)) return
      for (const t of template) index[m++] = k * V * V + t
    })
    geometry.setDrawRange(0, m)
    attr.needsUpdate = true
  }
  return { geometry, show }
}
