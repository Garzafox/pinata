// PROTOTYPE — variant C's noise: value noise and a lumpy field, for the hand-pressed papier-mâché surface (copied from
// the tree round's cartonería, arboles/variants/h/sculpt.ts, so this variant doesn't depend on another round's files).
import type { Field } from '../../../../paper/sdf'

function hash(i: number, j: number, k: number, s: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(s, 2654435761)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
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
/** the field, pressed lumpy: two octaves of value noise, amp (m) at freq (1/m) and a third of it at 2.7× (skipped far
 * from the surface, where only the sign matters) */
export function lumpy(f: Field, amp: number, freq: number, seed: number): Field {
  return (x, y, z) => {
    const d = f(x, y, z)
    if (Math.abs(d) > amp * 4) return d
    return (
      d +
      amp * (noise3(x * freq, y * freq, z * freq, seed) - 0.5) * 2 +
      amp * 0.33 * (noise3(x * freq * 2.7, y * freq * 2.7, z * freq * 2.7, seed + 7) - 0.5) * 2
    )
  }
}

