/** nearer than this to the wanted distance, the camera is there (m) */
const THERE = 0.01

/**
 * The camera's next distance from its target: in at once (never a frame inside a wall), out gently. It must end at
 * `want` exactly: Follow puts the camera back at `want` while it is short of it, which undoes a zoom.
 */
export function easeBoom(shown: number, want: number, reach: number, dt: number): number {
  const next = reach <= shown ? reach : shown + (reach - shown) * (1 - Math.exp(-5 * dt))
  return want - next < THERE ? want : next
}
