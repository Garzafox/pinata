const ARRIVED_WITHIN_M = 0.01

export function easeBoom(shown: number, want: number, reach: number, dt: number): number {
  const next = reach <= shown ? reach : shown + (reach - shown) * (1 - Math.exp(-5 * dt))
  return want - next < ARRIVED_WITHIN_M ? want : next
}
