// PROTOTYPE — Nave Lewis, variant D (cartón pintado): a smooth value noise for the hand-made card (copied from Horno 3's
// round, variants/c/noise.ts, so this variant depends on no other variant's files).

function hash(i: number, j: number, k: number, s: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(s, 2654435761)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** value noise in 0…1, smooth, at integer lattice spacing */
export function noise3(x: number, y: number, z: number, s: number) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const k = Math.floor(z)
  let fx = x - i
  let fy = y - j
  let fz = z - k
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(hash(i, j, k, s), hash(i + 1, j, k, s), fx), l(hash(i, j + 1, k, s), hash(i + 1, j + 1, k, s), fx), fy),
    l(l(hash(i, j, k + 1, s), hash(i + 1, j, k + 1, s), fx), l(hash(i, j + 1, k + 1, s), hash(i + 1, j + 1, k + 1, s), fx), fy),
    fz,
  )
}

/** a stable random in 0…1 per string */
export function hashOf(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10007) / 10007
}
