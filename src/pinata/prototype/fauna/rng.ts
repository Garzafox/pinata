// PROTOTYPE — a seeded random source (mulberry32), so a park's piñatas and a test's runs come out the same every time.
export type Rng = () => number

export function rng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** a factor 1 ± up to `share` (0.15: 0.85–1.15) */
export const spread = (r: Rng, share: number) => 1 + (r() * 2 - 1) * share

/** a whole number in [lo, hi] */
export const between = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
