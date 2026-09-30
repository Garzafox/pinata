// PROTOTYPE — piñatas appear in a ring round the gardener, by each kind's habitats, and go once far behind
// (docs/pinata-logic-and-behaviour.md, decision 13). At most `cap` at once: 10–15 near you on a phone.
import type { MoveWorld, Point } from './body.ts'
import type { Habitat, Kind } from './kinds.ts'
import { type Rng, between } from './rng.ts'
import { type Wild, newWild } from './wild.ts'

export interface Ground extends MoveWorld {
  /** the habitat at a point, or null where nothing lives (paths, plazas) */
  habitat(x: number, z: number): Habitat | null
}

export interface PopulationOptions {
  kinds: Kind[]
  cap: number
  /** the ring they appear in (m from the gardener) */
  near: number
  far: number
  /** past this they go (m) */
  gone: number
}

export const RING = { near: 25, far: 70, gone: 110 }

function pickKind(kinds: Kind[], h: Habitat, r: Rng): Kind | null {
  const total = kinds.reduce((a, k) => a + (k.habitats[h] ?? 0), 0)
  if (total <= 0) return null
  let x = r() * total
  for (const k of kinds) {
    x -= k.habitats[h] ?? 0
    if (x < 0) return k
  }
  return null
}

export class Population {
  readonly wilds: Wild[] = []
  readonly opts: PopulationOptions
  readonly r: Rng
  nextId = 1

  constructor(opts: PopulationOptions, r: Rng) {
    this.opts = opts
    this.r = r
  }

  add(kind: Kind, at: Point, home: Point = at): Wild {
    const w = newWild(this.nextId++, kind, at, home, this.r)
    this.wilds.push(w)
    return w
  }

  /** drops the ones too far off, then tries once to place a group in the ring round (cx, cz); whether anything changed */
  update(cx: number, cz: number, g: Ground): boolean {
    const { cap, near, far, gone, kinds } = this.opts
    let changed = false
    for (let i = this.wilds.length - 1; i >= 0; i--) {
      const w = this.wilds[i]!
      if (Math.hypot(w.x - cx, w.z - cz) > gone) {
        this.wilds.splice(i, 1)
        changed = true
      }
    }
    const room = cap - this.wilds.length
    if (room <= 0) return changed
    const a = this.r() * Math.PI * 2
    const d = near + this.r() * (far - near)
    const spot = { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d }
    if (!g.walkable(spot.x, spot.z)) return changed
    const h = g.habitat(spot.x, spot.z)
    const kind = h === null ? null : pickKind(kinds, h, this.r)
    if (!kind) return changed
    const n = Math.min(room, between(this.r, kind.group[0], kind.group[1]))
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 6; tries++) {
        const p = { x: spot.x + (this.r() * 2 - 1) * 3, z: spot.z + (this.r() * 2 - 1) * 3 }
        if (!g.walkable(p.x, p.z)) continue
        this.add(kind, p, spot)
        changed = true
        break
      }
    }
    return changed
  }
}
