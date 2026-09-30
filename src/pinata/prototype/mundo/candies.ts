// PROTOTYPE — candy spilled by a burst piñata (docs/pinata-logic-and-behaviour.md, decisions 99 and 114): scattered on
// the ground round where it burst, picked up by walking over it, gone after CANDY_LIFE s. The count goes to the
// gardener's candy (Partida). Pure: the page passes the time (s) and where the gardener is.
import type { Rng } from '../fauna/rng.ts'

/** how long a candy lies about (s), how near the gardener picks it up, and how far a burst scatters it (m) */
export const CANDY_LIFE = 90
export const PICK_R = 0.7
export const SPILL_R = 1.6

export interface Candy {
  id: number
  x: number
  z: number
  /** when it goes (s) */
  until: number
  /** which of the papers it's wrapped in (0–3) */
  paper: number
}

export class Candies {
  list: Candy[] = []
  next = 1

  /** `n` candies scattered round (x, z), each where the ground is walkable (or at the centre) */
  spill(x: number, z: number, n: number, now: number, r: Rng, walkable: (x: number, z: number) => boolean) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const d = 0.3 + r() * (SPILL_R - 0.3)
      const px = x + Math.cos(a) * d
      const pz = z + Math.sin(a) * d
      const ok = walkable(px, pz)
      this.list.push({ id: this.next++, x: ok ? px : x, z: ok ? pz : z, until: now + CANDY_LIFE, paper: Math.floor(r() * 4) })
    }
  }

  /** the gardener at (x, z): the candies in reach are picked up (how many), and those past their time are gone */
  pickUp(x: number, z: number, now: number): number {
    if (this.list.length === 0) return 0
    this.list = this.list.filter((c) => c.until > now)
    const left = this.list.filter((c) => Math.hypot(c.x - x, c.z - z) > PICK_R)
    const got = this.list.length - left.length
    this.list = left
    return got
  }
}
