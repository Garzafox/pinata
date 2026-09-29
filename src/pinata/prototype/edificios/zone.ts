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
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import type { Part, V3 } from './kit/parts'
import type { BuildingKey } from './types'
import { type ColliderSpec, type WalkColliders, collidersFor } from './walk/colliders'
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
  private readonly goal = new THREE.Vector3()
  private readonly listeners = new Set<() => void>()

  constructor(o: ZoneOptions) {
    this.key = o.key
    this.origin = o.origin
    this.radius = o.radius
    this.centre = o.centre ?? [o.origin[0], o.origin[2]]
    this.id = o.id ?? o.key
    this.ground = o.ground
    this.obstacles = o.obstacles ?? []
    this.rides = new Rides(this.walker, this.local)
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

  /** horizontal distance from the centre (world x, z) */
  dist(x: number, z: number) {
    return Math.hypot(x - this.centre[0], z - this.centre[1])
  }

  /** the world's walkable map says no inside the circle until the walker is ready */
  blocks(x: number, z: number) {
    return !this.ready && this.dist(x, z) < this.radius
  }

  /** the walker's colliders: the blueprint's (without the stage's flat ground), the world's ground round it, and the
   *  world's buildings in the circle (each the hull of its plan from its foot to its top, in the landmark's frame) */
  colliders = (parts: readonly Part[]): WalkColliders => {
    const c = collidersFor(parts, { stage: false })
    c.colliders.push(this.groundPatch())
    const [ox, oy, oz] = this.origin
    for (const b of this.obstacles) {
      const points = new Float32Array(b.ring.flatMap(([x, z]) => [x - ox, b.y0 - oy, z - oz, x - ox, b.y1 - oy, z - oz]))
      c.colliders.push({ id: 'zone-building', role: 'solid', shape: { k: 'hull', points }, at: [0, 0, 0], rot: [0, 0, 0, 1] })
    }
    return c
  }

  /** the world's ground over the zone, as a triangle mesh in the landmark's frame on the world's own 2 m grid */
  groundPatch(): ColliderSpec {
    const [ox, oy, oz] = this.origin
    const [cx, cz] = this.centre
    const s = PATCH_STEP
    const reach = this.radius + PATCH_MARGIN
    // the grid on the world's even metres (where the park's near ground has its vertices), round the circle
    const wx0 = Math.floor((cx - reach) / s) * s
    const wz0 = Math.floor((cz - reach) / s) * s
    const n = Math.ceil((2 * reach) / s) + 1
    const vertices = new Float32Array(n * n * 3)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = wx0 + i * s
        const z = wz0 + j * s
        vertices.set([x - ox, this.ground(x, z) - oy, z - oz], (j * n + i) * 3)
      }
    const indices = new Uint32Array((n - 1) * (n - 1) * 6)
    let k = 0
    // (the park's chunks' triangulation: v, v+V, v+1 and v+1, v+V, v+V+1)
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const v = j * n + i
        indices.set([v, v + n, v + 1, v + 1, v + n, v + n + 1], k)
        k += 6
      }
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

  /** the page's tap (a goal) into the landmark's frame */
  private syncIn(g: GardenerState) {
    const [ox, oy, oz] = this.origin
    this.local.goal = g.goal ? this.goal.set(g.goal.x - ox, g.goal.y - oy, g.goal.z - oz) : null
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
