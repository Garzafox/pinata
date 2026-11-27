// PROTOTYPE — the park cut into 64 m chunks, each at one of three levels by its distance from the camera: near (< 90 m),
// mid (< 300 m), far. The ground no longer uses them (it's the terrain's quadtree, cdlod.ts); the trees stream and pick
// their levels by chunk (levels.ts), and the collar ends on the origin chunk's border. The origin chunk isn't in the
// list: it's the collar round the plot (collar.ts). Chunk (i, j) spans x from i·64 − 32 to i·64 + 32, and z likewise,
// so the plot sits in the middle of chunk (0, 0).
import type { Rect } from './geo'

export const CHUNK = 64
export type Level = 0 | 1 | 2
export const LEVELS = [
  { name: 'near', until: 90 },
  { name: 'mid', until: 300 },
  { name: 'far', until: Infinity },
] as const
/** metres a chunk keeps its level past the line, so it doesn't flicker between two */
const HYST = 8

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
