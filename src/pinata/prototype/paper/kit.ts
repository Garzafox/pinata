// PROTOTYPE — the animals' shared pure helpers: the vector maths, smoothstep, the integer hash and the dominant-bone
// pick that the builders each carry a text-identical copy of (scanned in 84 builders: 65 to 81 carry each).
// Pure functions only, no state and nothing but a type import.
//   Import the namespace and destructure it once into module consts (`import * as kit from '../paper/kit'`, then
//   `const { add, dot } = kit`): Vite's SSR transform (bake worker, bake-static) rewrites each call of an imported name
//   into a namespace getter read, which made the tapir's bakes ~20% slower (4.1 → 5.0 s); the consts keep them at 4.1 s.
//   FROZEN and additive-only — a helper here is the animals' bake input: editing one rebakes (and may change) every
//   animal that imports it. A different behaviour is a new export under a new name, never an edit.
//   Only what is text-identical (as written, nothing normalised) in at least three finished builders belongs here;
//   the tapir's copies were the reference.
//   Migration — one finished animal per commit, after its loop has ended, only when its bakes stay byte-identical
//   (sha1 of paper/bake.ts serialize(build…(args)) for every shape × palette its route and stage can request, before
//   and after), and the gallo last. Replace the local consts with an import, change nothing else, keep every export.
//   Next, as separate kits: the stage scaffolding (PinataRig / StageShell, L); the mouth groove, bird and skinning
//   kits (M–L); a zod search base for the routes (M, every route file, one quiet batch); then repointing the loop's
//   builder template at the kits. A generic `<Pinata kind>` only via dynamic import, so a page loads one builder.
import type { V3 } from './sdf'

// ── vectors ─────────────────────────────────────────────────────────────────
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** a with its component along unit n removed */
export const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── skinning ────────────────────────────────────────────────────────────────
/** the index of the largest weight */
export const dominant = (w: Float64Array) => {
  let best = 0
  for (let i = 1; i < w.length; i++) if (w[i]! > w[best]!) best = i
  return best
}
