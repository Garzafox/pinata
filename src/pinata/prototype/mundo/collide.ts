// PROTOTYPE — bumping into things (docs/pinata-logic-and-behaviour.md, decisions 47 and 48): trunks are solid circles,
// kept in a grid of CELL-metre squares so a test looks only at the few round a point; bodies (the gardener, the
// piñatas) are soft: overlapping ones are eased apart a little each frame, the heavier moving less, and never onto
// ground that isn't walkable.
export interface Circle {
  x: number
  z: number
  r: number
}

/** the trunks' grid square (m): bigger than any trunk, so a test needs only the squares next to its own */
export const CELL = 4

const key = (i: number, j: number) => `${i},${j}`

export class Trunks {
  readonly cells = new Map<string, Circle[]>()
  readonly cell: number

  constructor(circles: readonly Circle[], cell = CELL) {
    this.cell = cell
    for (const c of circles) {
      const k = key(Math.floor(c.x / cell), Math.floor(c.z / cell))
      const list = this.cells.get(k)
      if (list) list.push(c)
      else this.cells.set(k, [c])
    }
  }

  /** the trunks within `reach` m of (x, z) (reach no more than a cell) */
  near(x: number, z: number, reach: number): Circle[] {
    const i0 = Math.floor(x / this.cell)
    const j0 = Math.floor(z / this.cell)
    const out: Circle[] = []
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        for (const c of this.cells.get(key(i, j)) ?? []) if (Math.hypot(c.x - x, c.z - z) < c.r + reach) out.push(c)
    return out
  }

  /** whether a body of radius `r` at (x, z) overlaps a trunk */
  blocked(x: number, z: number, r: number): boolean {
    return this.near(x, z, r).length > 0
  }
}

/** a soft body: where it is, its radius (m) and its mass (the heavier is pushed less) */
export interface Soft {
  x: number
  z: number
  r: number
  mass: number
}

/** how much of an overlap is eased away per second (a soft shove, not a snap) */
export const EASE = 8

/** eases every overlapping pair apart by EASE × dt of the overlap, split by mass; a move onto unwalkable ground is
 * refused (the body stays and its partner takes the push). `walkable` gets the body's radius, so it can test the whole
 * body rather than its middle */
export function separate(bodies: readonly Soft[], walkable: (x: number, z: number, r: number) => boolean, dt: number) {
  const k = Math.min(1, EASE * dt)
  for (let a = 0; a < bodies.length; a++) {
    for (let b = a + 1; b < bodies.length; b++) {
      const p = bodies[a]!
      const q = bodies[b]!
      let dx = q.x - p.x
      let dz = q.z - p.z
      let d = Math.hypot(dx, dz)
      const overlap = p.r + q.r - d
      if (overlap <= 0) continue
      if (d < 1e-6) {
        // exactly on top of each other: apart along x
        dx = 1
        dz = 0
        d = 1
      }
      const ux = dx / d
      const uz = dz / d
      const push = overlap * k
      const total = p.mass + q.mass
      const sp = push * (q.mass / total)
      const sq = push * (p.mass / total)
      const pOk = walkable(p.x - ux * sp, p.z - uz * sp, p.r)
      const qOk = walkable(q.x + ux * sq, q.z + uz * sq, q.r)
      if (pOk && qOk) {
        p.x -= ux * sp
        p.z -= uz * sp
        q.x += ux * sq
        q.z += uz * sq
      } else if (qOk || pOk) {
        // one is against something: the other takes the whole push, if it can
        const m = qOk ? q : p
        const s = qOk ? 1 : -1
        if (walkable(m.x + s * ux * push, m.z + s * uz * push, m.r)) {
          m.x += s * ux * push
          m.z += s * uz * push
        }
      }
    }
  }
}
