// PROTOTYPE — a landmark zone: the circle round a landmark placed in a bigger world (the park) inside which its walker
// (./walk: Rapier, the blueprint's colliders, the stairs, the rides, the jump, the rails) walks the gardener instead of
// the world's own height-and-walkable map. Generic: a building's key (its blueprint), where its frame sits in the world
// (`origin`, ground y there), how far the zone reaches, and the world's ground height round it (a patch of it becomes the
// walker's ground, a triangle mesh on the park's own 2 m grid so the two agree to the millimetre).
//
// The walker, the rides and a proxy of the gardener (`local`) work in the landmark's own frame, so ./walk runs unchanged;
// each frame the page's gardener is copied in (`syncIn`, before the walker) and out (`syncOut`, after it, before the
// gardener draws). Walking into the circle (`update`) hands the gardener to the walker where it stands, facing the way it
// faced (no pop: the walker is put down on the same ground); walking out past the circle and a margin, on its feet,
// hands it back. Until the walker is ready (the physics loads when the gardener first comes near) the circle is a wall
// (`blocks`), so the gardener never walks through the landmark on the park's ground.
//
// A long landmark's zone may follow its footprint instead (`shape`, `footprintShape`: Nave Lewis, whose circle would
// take in the garden): every distance past the circle is then the distance past the shape, and the ground patch covers
// the shape's bounds. Where another landmark's parts come within it (the chimneys' Lewis stack by Nave Lewis), its walker
// walks those as well (`neighbours`) and the other's zone there goes, so no walker ever passes through the other's
// parts. (A page that builds its zones without passing `shape` or `neighbours` picks them up by the zone's id from
// `ZONE_SHAPES` and `ZONE_NEIGHBOURS`, which the park's loader fills.)
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import type { Part, V3 } from './kit/parts'
import { type SolidMap, solidAt, solidMap } from '../mundo/solids'
import type { BuildingKey } from './types'
import { type ColliderSpec, type WalkColliders, collidersFor } from './walk/colliders'
import { holedIndices, withInterior } from './interior/park'
import { loadInterior } from './interior/registry'
import type { BuildingInterior } from './interior/types'
import { Rides } from './walk/rides'
import { Walker } from './walk/walker'

/** the zone's ground patch reaches this far past its circle (m), on this grid (m, the park's near ground's) */
const PATCH_MARGIN = 12
const PATCH_STEP = 2
/** leaving: this far past the circle (m) */
const LEAVE = 2
/** the physics loads when the gardener comes this close to the circle (m) */
const WAKE = 200

export interface ZoneOptions {
  key: BuildingKey
  /** where the landmark's frame (its centre, its ground) sits in the world */
  origin: V3
  /** the circle's radius (m) */
  radius: number
  /** the circle's centre (world x, z) when it isn't the frame's origin: one site of a landmark spread over several
   *  (the chimneys), each with its own zone in the landmark's one frame */
  centre?: [number, number]
  /** the zone's name on the page, when a landmark has several (default: the key) */
  id?: string
  /** the world's ground height (world x, z) */
  ground: (x: number, z: number) => number
  /** the world's own buildings standing in the circle, walked round as solids (a landmark in the city ring has streets
   *  of them in its circle, which the walker would otherwise pass through) */
  obstacles?: ZoneObstacle[]
  /** the zone's shape when it isn't the circle (default: `ZONE_SHAPES` by id, or the circle) */
  shape?: ZoneShape
  /** another landmark's parts its walker walks as well, where the two meet (default: `ZONE_NEIGHBOURS` by id) */
  neighbours?: ZoneNeighbour[]
}

/** another landmark's parts in a zone (the chimneys' Lewis stack in Nave Lewis's): their frame's origin less this one's */
export interface ZoneNeighbour {
  parts: readonly Part[]
  offset: V3
  /** its building, when it's a whole landmark: its interior (./interior) is walked too */
  key?: BuildingKey
}

/** the zones' neighbours by zone id, for a page that builds its zones without passing them (the park: parque/load.ts) */
// (kept on the window across hot reloads of this module: the park's loader fills them once, and a reloaded copy of this
// module would otherwise hand the zones empty maps, so a walker came back without its neighbours)
const kept = globalThis as { __zoneNeighbours?: Map<string, ZoneNeighbour[]>; __zoneShapes?: Map<string, ZoneShape> }
export const ZONE_NEIGHBOURS = (kept.__zoneNeighbours ??= new Map<string, ZoneNeighbour[]>())

/** a zone that follows a landmark's footprint: how far a world point is past it (m, ≤ 0 inside), and its bounds */
export interface ZoneShape {
  outside: (x: number, z: number) => number
  /** world x0, z0, x1, z1 */
  bounds: [number, number, number, number]
}

/** the zones' shapes by zone id, for a page that builds its zones without passing one (the park: parque/load.ts) */
export const ZONE_SHAPES = (kept.__zoneShapes ??= new Map<string, ZoneShape>())

/**
 * A zone `margin` m past a footprint (`covers`, world x, z, over the world bounds x0..x1, z0..z1): a distance field on a
 * `cell` m grid reaching `reach` m past the bounds (an 8-neighbour chamfer, within a few per cent), and past the grid
 * the distance to the bounds (never more than the true distance, so the physics wakes no later).
 */
export function footprintShape(covers: (x: number, z: number) => boolean, [x0, z0, x1, z1]: [number, number, number, number], margin: number, reach = 60, cell = 1): ZoneShape {
  const gx0 = x0 - reach
  const gz0 = z0 - reach
  const w = Math.ceil((x1 - x0 + 2 * reach) / cell)
  const h = Math.ceil((z1 - z0 + 2 * reach) / cell)
  const d = new Float32Array(w * h).fill(1e9)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (covers(gx0 + (i + 0.5) * cell, gz0 + (j + 0.5) * cell)) d[j * w + i] = 0
  const D = cell * Math.SQRT2
  const relax = (k: number, n: number, c: number) => {
    if (d[n]! + c < d[k]!) d[k] = d[n]! + c
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      if (i > 0) relax(k, k - 1, cell)
      if (j > 0) {
        relax(k, k - w, cell)
        if (i > 0) relax(k, k - w - 1, D)
        if (i < w - 1) relax(k, k - w + 1, D)
      }
    }
  for (let j = h - 1; j >= 0; j--)
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i
      if (i < w - 1) relax(k, k + 1, cell)
      if (j < h - 1) {
        relax(k, k + w, cell)
        if (i < w - 1) relax(k, k + w + 1, D)
        if (i > 0) relax(k, k + w - 1, D)
      }
    }
  return {
    bounds: [x0 - margin, z0 - margin, x1 + margin, z1 + margin],
    outside: (x, z) => {
      const i = Math.floor((x - gx0) / cell)
      const j = Math.floor((z - gz0) / cell)
      if (i >= 0 && j >= 0 && i < w && j < h) return d[j * w + i]! - margin
      return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) - margin
    },
  }
}

/** a world building in a zone's circle: its plan (world x, z), its foot and its top (world y) */
export interface ZoneObstacle {
  ring: [number, number][]
  y0: number
  y1: number
}

export class LandmarkZone {
  readonly key: BuildingKey
  readonly id: string
  readonly origin: V3
  readonly radius: number
  /** the circle's centre (world x, z) */
  readonly centre: [number, number]
  readonly walker = new Walker()
  /** the gardener in the landmark's frame, for the walker and the rides */
  readonly local: GardenerState = { pos: new THREE.Vector3(), goal: null, yaw: 0 }
  readonly rides: Rides
  /** the walker is built (the physics loaded, the colliders in) */
  ready = false
  /** the walker has the gardener */
  inside = false
  /** the gardener has come near: the physics should load (and step) */
  wake = false
  /** the gardener is within the circle and a margin (the physics steps) */
  near = false
  private readonly ground: (x: number, z: number) => number
  private readonly obstacles: ZoneObstacle[]
  private readonly shape: ZoneShape | null
  private readonly neighbours: ZoneNeighbour[]
  private readonly goal = new THREE.Vector3()
  /** where the landmark's parts stand in a piñata's way (made with the walker's colliders) */
  private solids: SolidMap | null = null
  private readonly listeners = new Set<() => void>()
  /** the landmark's interior and its neighbours' (./interior: their parts walked in place of the exteriors' solids in
   *  their rooms and doors, the ground open over their rooms below ground), loaded before the walker is built */
  interior: BuildingInterior | null = null
  private readonly neighbourInteriors = new Map<ZoneNeighbour, BuildingInterior>()

  constructor(o: ZoneOptions) {
    this.key = o.key
    this.origin = o.origin
    this.radius = o.radius
    this.centre = o.centre ?? [o.origin[0], o.origin[2]]
    this.id = o.id ?? o.key
    this.ground = o.ground
    this.obstacles = o.obstacles ?? []
    this.shape = o.shape ?? ZONE_SHAPES.get(this.id) ?? null
    this.neighbours = o.neighbours ?? ZONE_NEIGHBOURS.get(this.id) ?? []
    this.rides = new Rides(this.walker, this.local)
  }

  /** loads the interiors the walker walks (its own, its whole neighbours'): before its colliders are made */
  async loadInteriors() {
    this.interior = await loadInterior(this.key)
    for (const n of this.neighbours) {
      const i = n.key ? await loadInterior(n.key) : null
      if (i) this.neighbourInteriors.set(n, i)
    }
  }

  /** the zone's state changed (woke, entered, left): for a page's React state */
  on(fn: () => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  private emit() {
    for (const fn of this.listeners) fn()
  }

  /** (for the walk layer, read each frame) */
  isInside = () => this.inside

  /** horizontal distance from the centre (world x, z); for a shaped zone, the radius plus the distance past the shape
   *  (so everything measured against the circle measures against the shape) */
  dist(x: number, z: number) {
    if (this.shape) return this.radius + this.shape.outside(x, z)
    return Math.hypot(x - this.centre[0], z - this.centre[1])
  }

  /** how far the camera may stand from `from` (world) along the unit `dir`, out to `max` m, for the landmark's parts
   *  (the walker's colliders: once it's ready, and only for a camera that can reach the circle) */
  viewReach(from: THREE.Vector3, dir: THREE.Vector3, max: number) {
    if (!this.ready || this.dist(from.x, from.z) >= this.radius + max) return max
    const [ox, oy, oz] = this.origin
    return this.walker.viewReach(this.viewFrom.set(from.x - ox, from.y - oy, from.z - oz), dir, max)
  }
  private readonly viewFrom = new THREE.Vector3()

  /** the world's walkable map says no inside the circle until the walker is ready, and then where the landmark's parts
   *  stand (../mundo/solids.ts: for the piñatas, which walk the world's map in the circle too; the gardener is the
   *  walker's there) */
  blocks(x: number, z: number) {
    if (this.dist(x, z) >= this.radius) return false
    return !this.ready || (!!this.solids && solidAt(this.solids, x, z))
  }

  /** the walker's colliders: the blueprint's (without the stage's flat ground), the world's ground round it, and the
   *  world's buildings in the circle (each the hull of its plan from its foot to its top, in the landmark's frame) */
  colliders = (parts: readonly Part[]): WalkColliders => {
    let c = collidersFor(parts, { stage: false })
    if (this.interior) c = withInterior(c, this.interior)
    c.colliders.push(this.groundPatch())
    // the neighbours' parts, moved into this frame (their flights too, for the stair assist), with their interiors
    for (const n of this.neighbours) {
      const [dx, dy, dz] = n.offset
      let m = collidersFor(n.parts, { stage: false })
      const ni = this.neighbourInteriors.get(n)
      if (ni) m = withInterior(m, ni)
      for (const s of m.colliders) c.colliders.push({ ...s, at: [s.at[0] + dx, s.at[1] + dy, s.at[2] + dz] })
      for (const s of m.stairs) c.stairs.push({ ...s, from: [s.from[0] + dx, s.from[1] + dy, s.from[2] + dz], to: [s.to[0] + dx, s.to[1] + dy, s.to[2] + dz] })
    }
    const [ox, oy, oz] = this.origin
    for (const b of this.obstacles) {
      const points = new Float32Array(b.ring.flatMap(([x, z]) => [x - ox, b.y0 - oy, z - oz, x - ox, b.y1 - oy, z - oz]))
      c.colliders.push({ id: 'zone-building', role: 'solid', shape: { k: 'hull', points }, at: [0, 0, 0], rot: [0, 0, 0, 1] })
    }
    // the parts on the piñatas' map, over the circle (or the shape's bounds); not the world's buildings, which the
    // world's map has already
    const [cx, cz] = this.centre
    const r = this.radius
    const bounds = this.shape ? this.shape.bounds : ([cx - r, cz - r, cx + r, cz + r] as const)
    const t0 = performance.now()
    this.solids = solidMap(
      c.colliders.filter((s) => s.id !== 'zone-building'),
      this.origin,
      this.ground,
      [bounds[0]!, bounds[1]!, bounds[2]!, bounds[3]!],
    )
    if (import.meta.env.DEV) {
      const m = this.solids
      console.info(`[zone] ${this.id}: the piñatas' map ${m.nx}×${m.nz}, ${m.cells.reduce((n, v) => n + v, 0)} cells in the way, ${(performance.now() - t0).toFixed(0)} ms`)
    }
    return c
  }

  /** the world's ground over the zone, as a triangle mesh in the landmark's frame on the world's own 2 m grid */
  groundPatch(): ColliderSpec {
    const [ox, oy, oz] = this.origin
    const [cx, cz] = this.centre
    const s = PATCH_STEP
    const reach = this.radius + PATCH_MARGIN
    // the grid on the world's even metres (where the park's near ground has its vertices), round the circle (or the
    // shape's bounds)
    const [bx0, bz0, bx1, bz1] = this.shape ? this.shape.bounds.map((v, i) => v + (i < 2 ? -1 : 1) * (LEAVE + PATCH_MARGIN)) : [cx - reach, cz - reach, cx + reach, cz + reach]
    const wx0 = Math.floor(bx0! / s) * s
    const wz0 = Math.floor(bz0! / s) * s
    const nx = this.shape ? Math.ceil((bx1! - wx0) / s) + 1 : Math.ceil((2 * reach) / s) + 1
    const nz = this.shape ? Math.ceil((bz1! - wz0) / s) + 1 : nx
    const vertices = new Float32Array(nx * nz * 3)
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = wx0 + i * s
        const z = wz0 + j * s
        vertices.set([x - ox, this.ground(x, z) - oy, z - oz], (j * nx + i) * 3)
      }
    let indices: Uint32Array = new Uint32Array((nx - 1) * (nz - 1) * 6)
    let k = 0
    // (the park's chunks' triangulation: v, v+V, v+1 and v+1, v+V, v+V+1)
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = j * nx + i
        indices.set([v, v + nx, v + 1, v + 1, v + nx, v + nx + 1], k)
        k += 6
      }
    // open over the interiors' rooms below ground (their own and their neighbours', in this frame)
    const holes = [
      ...(this.interior?.ground?.holes ?? []),
      ...[...this.neighbourInteriors].flatMap(([n, i]) => (i.ground?.holes ?? []).map((h) => h.map(([x, z]) => [x + n.offset[0], z + n.offset[2]] as [number, number]))),
    ]
    indices = holedIndices(vertices, indices, holes)
    return { id: 'zone-ground', role: 'floor', shape: { k: 'trimesh', vertices, indices }, at: [0, 0, 0], rot: [0, 0, 0, 1] }
  }

  /** the walker is ready (or not, unmounted) */
  setReady(ready: boolean) {
    if (ready === this.ready) return
    this.ready = ready
    if (!ready) this.inside = false
    this.emit()
  }

  /** each frame, before the walker: wakes the physics, hands the gardener over at the circle, copies its goal in */
  update(g: GardenerState) {
    const d = this.dist(g.pos.x, g.pos.z)
    const near = d < this.radius + 40
    if (near !== this.near) this.near = near
    if (!this.wake && d < this.radius + WAKE) {
      this.wake = true
      this.emit()
    }
    if (!this.ready) return
    if (!this.inside && d < this.radius && !g.ride) this.enter(g)
    else if (this.inside && d > this.radius + LEAVE && this.walker.grounded && !this.rides.hop && this.rides.riding < 0) this.leave(g)
    if (this.inside) this.syncIn(g)
  }

  private enter(g: GardenerState) {
    const [ox, oy, oz] = this.origin
    const l = this.local
    l.pos.set(g.pos.x - ox, g.pos.y - oy, g.pos.z - oz)
    l.yaw = g.yaw
    l.ride = undefined
    this.walker.place(l.pos.x, l.pos.y, l.pos.z)
    this.walker.yaw = g.yaw
    g.air = undefined
    this.inside = true
    this.emit()
  }

  private leave(g: GardenerState) {
    g.ride = undefined
    g.air = undefined
    this.inside = false
    this.emit()
  }

  /** the page's tap (a goal), hand action and push into the landmark's frame: while an action that isn't `free` is
   * under way the walker stands, and a tap's goal is dropped (as it is while taps are the page's, `noTap`); during any
   * action the page may turn the gardener: its yaw is the walker's */
  private syncIn(g: GardenerState) {
    const [ox, oy, oz] = this.origin
    const l = this.local
    if ((g.act && !g.act.free) || g.noTap) g.goal = null
    l.goal = g.goal ? this.goal.set(g.goal.x - ox, g.goal.y - oy, g.goal.z - oz) : null
    l.act = g.act
    l.push = g.push
    g.push = 0
    // a cabin carries the gardener: a shove does not wait for the way out
    if (this.rides.riding >= 0) g.shove = null
    l.shove = g.shove
    if (g.act) l.yaw = this.walker.yaw = g.yaw
  }

  /** each frame, after the walker (and the rides), before the gardener draws: the proxy back onto the gardener */
  syncOut(g: GardenerState) {
    if (!this.inside) return
    const [ox, oy, oz] = this.origin
    const l = this.local
    g.pos.set(l.pos.x + ox, l.pos.y + oy, l.pos.z + oz)
    g.yaw = l.yaw
    g.ride = l.ride ?? { clip: 'idle' }
    if (!l.goal) g.goal = null
  }

  /** the walker and the rides, taken out of the physics world (the page unmounts the physics) */
  dispose() {
    this.walker.dispose()
    this.setReady(false)
  }
}
