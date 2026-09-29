// PROTOTYPE — the stage's walkable world, read from a building's blueprint (any PARTS list; no three.js): where the
// gardener may stand and what it bumps into, for walking round the outside of the landmark (../Edificios.tsx, G).
//
// FLOORS  the ground (y 0, out to REACH), every deck (its outline at its y), every slope (its plane, less its holes)
//         and every stair (a ramp between its ends). The gardener's floor is the highest one under it at most STEP
//         above its current level, so it steps onto low things and climbs ramps but never onto a platform far above;
//         a step down of more than STEP is an edge it won't walk off; a deck's slab (or a slope's mound) that comes
//         between STEP and head height is a ledge in the way. A box's top is a floor too, but only one a jump has put
//         the gardener on: it walks along it and down off it, never up onto it.
// SOLIDS  the footprints of blocks, halls, vessels (their radius at the body's height), walls, rocks, the sunflower
//         disc and canopy posts; trusses and beams (as their lattice's box: the legs, the trestle, and the incline's
//         foot where it comes down low) and pipes, wherever they cross the body's height. A vertical lattice with
//         flights inside it (the stair tower) is solid only at its four legs.
// FENCES  thin things crossed rather than stood in: every railed deck edge; a stair tower's braced faces, but where
//         its doorways open them; and the walls of a raised hall or one with doors (a hut on a deck, like the
//         conveyor's head house), whose floor is a room you can stand in and leave only by its doors.
// JUMPS  (the gardener's jump, `air`) in the air the body moves among the same solids at its feet's height and comes
//         down on the highest floor at most STEP above its feet (so a jump lands on a ledge it has cleared, box tops
//         included); a slab, a stair or a room's roof overhead stops it rising. Railed edges fence it from the level it
//         took off from to over its head, however high it jumps; an unrailed edge may be jumped off if the floor below
//         is no more than MAX_DROP down.
// Everything sits in a grid of CELL-metre cells; a move is swept in SAMPLE steps (so a fast run can't tunnel through
// a rail or climb a ramp in one stride). The walker's level is kept here (not the gardener's eased height): the page
// calls `sync` after the gardener moves, and `place` when a ride puts it down somewhere.
import { type Part, type V2, type V3, memberAxes, planeY } from '../horno3/blueprint'
import type { BuildingKey } from '../types'

/** the highest step up (or down) the gardener takes in its stride (m) */
export const STEP = 0.6
/** the gardener's body: its radius and its height (what must be clear to stand somewhere) */
export const BODY_R = 0.3
export const HEAD = 1.75
/** how far out the stage's ground goes on, from the building's centre (m) */
export const REACH = 170
const SAMPLE = 0.2
const CELL = 4
const RAIL_H = 1.1
/** how close to a fence the gardener's centre may come */
const FENCE_R = 0.25
/** a stair's stringers: its underside, for the headroom test */
const STAIR_THICK = 0.35
/** the deepest drop a jump may carry the gardener off an unrailed edge (m) */
export const MAX_DROP = 2.5

/** each building's blueprint parts, loaded when the stage walks it */
export const BLUEPRINTS: Record<BuildingKey, () => Promise<readonly Part[]>> = {
  horno3: () => import('../horno3/blueprint').then((m) => m.PARTS),
}

type Floor =
  | { k: 'deck'; y: number; under: number; poly: V2[]; /** a box's top (its plan rectangle): jumped onto, not stepped up onto */ box?: Box }
  | { k: 'stair'; ax: number; az: number; dx: number; dz: number; len: number; half: number; y0: number; y1: number }
  | { k: 'slope'; poly: V2[]; holes: { at: V2; r: number }[]; plane: [V3, V3, V3] }

/** a solid's shape; y0 … y1 its vertical span */
export type Solid = { y0: number; y1: number; /** the part it's from (for debugging) */ id?: string } & (
  | { k: 'rect'; cx: number; cz: number; ux: number; uz: number; hu: number; hv: number }
  | { k: 'round'; x: number; z: number; r: number }
  | { k: 'lathe'; x: number; z: number; y: number; profile: [number, number][]; sides: number; yaw: number }
  | { k: 'member'; o: V3; a: V3; w: V3; n: V3; len: number; hw: number; hd: number }
  | { k: 'pipe'; a: V3; b: V3; r: number }
)

/** a plan rectangle: centre, its u axis (unit x, z), half sizes along u and across */
interface Box {
  cx: number
  cz: number
  ux: number
  uz: number
  hu: number
  hv: number
}

/** (x, z) in a box's frame */
const boxLocal = (b: Box, x: number, z: number): V2 => [(x - b.cx) * b.ux + (z - b.cz) * b.uz, -(x - b.cx) * b.uz + (z - b.cz) * b.ux]

interface Fence {
  /** the part it's from (for debugging) */
  id?: string
  x0: number
  z0: number
  x1: number
  z1: number
  y0: number
  y1: number
}

/** a raised hall's floor you can stand in (its walls are fences) */
export interface Room {
  id: string
  cx: number
  cz: number
  ux: number
  uz: number
  hu: number
  hv: number
  base: number
  /** its eaves (absolute) */
  eaves: number
}

interface Cell {
  floors: Floor[]
  solids: Solid[]
  fences: Fence[]
}

function inPoly(poly: V2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

const segDist2 = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0
  const ex = ax + dx * t - px
  const ez = az + dz * t - pz
  return ex * ex + ez * ez
}

function crosses(ax: number, az: number, bx: number, bz: number, f: Fence) {
  const d1 = (bx - ax) * (f.z0 - az) - (bz - az) * (f.x0 - ax)
  const d2 = (bx - ax) * (f.z1 - az) - (bz - az) * (f.x1 - ax)
  const d3 = (f.x1 - f.x0) * (az - f.z0) - (f.z1 - f.z0) * (ax - f.x0)
  const d4 = (f.x1 - f.x0) * (bz - f.z0) - (f.z1 - f.z0) * (bx - f.x0)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/** a vessel's radius at height y above its foot (its profile, linearly), or 0 outside it */
function radiusAt(profile: [number, number][], y: number) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i]!
    const [r1, y1] = profile[i + 1]!
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return y1 === y0 ? Math.max(r0, r1) : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return 0
}

/** a solid's plan bounds and vertical span */
function solidBounds(s: Solid): [number, number, number, number] {
  switch (s.k) {
    case 'rect': {
      const ex = Math.abs(s.ux) * s.hu + Math.abs(s.uz) * s.hv
      const ez = Math.abs(s.uz) * s.hu + Math.abs(s.ux) * s.hv
      return [s.cx - ex, s.cz - ez, s.cx + ex, s.cz + ez]
    }
    case 'round':
      return [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r]
    case 'lathe': {
      const r = Math.max(...s.profile.map(([r]) => r))
      return [s.x - r, s.z - r, s.x + r, s.z + r]
    }
    case 'member': {
      let b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const t of [0, s.len])
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const x = s.o[0] + s.a[0] * t + s.w[0] * i * s.hw + s.n[0] * j * s.hd
            const z = s.o[2] + s.a[2] * t + s.w[2] * i * s.hw + s.n[2] * j * s.hd
            b = [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)]
          }
      return b
    }
    case 'pipe':
      return [Math.min(s.a[0], s.b[0]) - s.r, Math.min(s.a[2], s.b[2]) - s.r, Math.max(s.a[0], s.b[0]) + s.r, Math.max(s.a[2], s.b[2]) + s.r]
  }
}

/** a plan rectangle for a block or a hall (centre, yaw, the sizes along its x and z) */
function rect(cx: number, cz: number, yaw: number, sx: number, sz: number, y0: number, y1: number): Solid {
  return { k: 'rect', cx, cz, ux: Math.cos(yaw), uz: -Math.sin(yaw), hu: sx / 2, hv: sz / 2, y0, y1 }
}

export class WalkWorld {
  private cells = new Map<number, Cell>()
  rooms: Room[] = []
  /** things that move (the ride cabins), tested everywhere */
  dynamic: Solid[] = []
  /** the walker's level and where it was last synced */
  level = 0
  private lx = 0
  private lz = 0
  ready = false

  /** what the gardener's `world` prop wants (bound, so it can be handed over as is) */
  readonly gardenerWorld = {
    ground: (x: number, z: number) => this.ground(x, z),
    walkable: (x: number, z: number) => this.sweep(this.lx, this.lz, this.level, x, z) !== null,
    air: {
      move: (x0: number, z0: number, x1: number, z1: number, feet: number) => this.airMove(x0, z0, x1, z1, feet),
      floor: (x: number, z: number, feet: number) => this.airFloor(x, z, feet) ?? this.level,
      clear: (x: number, z: number, feet: number) => this.airClear(x, z, feet),
      land: (x: number, z: number, y: number) => this.airLand(x, z, y),
    },
  }

  private cell(ix: number, iz: number) {
    const key = (ix + 1024) * 2048 + (iz + 1024)
    let c = this.cells.get(key)
    if (!c) this.cells.set(key, (c = { floors: [], solids: [], fences: [] }))
    return c
  }
  private at(x: number, z: number) {
    return this.cells.get((Math.floor(x / CELL) + 1024) * 2048 + (Math.floor(z / CELL) + 1024))
  }
  private insert(b: [number, number, number, number], put: (c: Cell) => void) {
    const m = BODY_R + 0.3
    for (let ix = Math.floor((b[0] - m) / CELL); ix <= Math.floor((b[2] + m) / CELL); ix++)
      for (let iz = Math.floor((b[1] - m) / CELL); iz <= Math.floor((b[3] + m) / CELL); iz++) put(this.cell(ix, iz))
  }
  private addFloor(f: Floor) {
    let b: [number, number, number, number]
    if (f.k === 'stair') {
      const ex = f.dx * f.len
      const ez = f.dz * f.len
      b = [Math.min(f.ax, f.ax + ex) - f.half, Math.min(f.az, f.az + ez) - f.half, Math.max(f.ax, f.ax + ex) + f.half, Math.max(f.az, f.az + ez) + f.half]
    } else {
      const xs = f.poly.map((p) => p[0])
      const zs = f.poly.map((p) => p[1])
      b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    }
    this.insert(b, (c) => c.floors.push(f))
  }
  /** the part being added (its solids and fences carry its id) */
  private cur = ''
  private addSolid(s: Solid) {
    s.id ??= this.cur
    this.insert(solidBounds(s), (c) => c.solids.push(s))
  }
  private addFence(f: Fence) {
    f.id ??= this.cur
    this.insert([Math.min(f.x0, f.x1), Math.min(f.z0, f.z1), Math.max(f.x0, f.x1), Math.max(f.z0, f.z1)], (c) => c.fences.push(f))
  }

  /** builds the world from a blueprint's parts */
  setParts(parts: readonly Part[]) {
    this.cells.clear()
    this.rooms = []
    for (const p of parts) {
      this.cur = p.id
      switch (p.kind) {
        case 'deck': {
          this.addFloor({ k: 'deck', y: p.y, under: p.y - p.thick, poly: p.outline })
          if (p.rails === false) break
          p.outline.forEach(([x0, z0], i) => {
            if (Array.isArray(p.rails) && !p.rails[i]) return
            const [x1, z1] = p.outline[(i + 1) % p.outline.length]!
            this.addFence({ x0, z0, x1, z1, y0: p.y, y1: p.y + RAIL_H })
          })
          break
        }
        case 'stair': {
          const dx = p.to[0] - p.from[0]
          const dz = p.to[2] - p.from[2]
          const len = Math.hypot(dx, dz)
          if (len < 0.01) break
          this.addFloor({ k: 'stair', ax: p.from[0], az: p.from[2], dx: dx / len, dz: dz / len, len, half: p.width / 2, y0: p.from[1], y1: p.to[1] })
          break
        }
        case 'slope':
          this.addFloor({ k: 'slope', poly: p.outline, holes: p.holes, plane: p.plane })
          break
        case 'box': {
          const s = rect(p.at[0], p.at[2], p.yaw ?? 0, p.size[0], p.size[2], p.at[1], p.at[1] + p.size[1]) as Extract<Solid, { k: 'rect' }>
          this.addSolid(s)
          // its top, to land a jump on
          const c = (u: number, v: number): V2 => [s.cx + s.ux * u - s.uz * v, s.cz + s.uz * u + s.ux * v]
          const box: Box = { cx: s.cx, cz: s.cz, ux: s.ux, uz: s.uz, hu: s.hu, hv: s.hv }
          this.addFloor({ k: 'deck', y: s.y1, under: s.y0, box, poly: [c(-s.hu, -s.hv), c(s.hu, -s.hv), c(s.hu, s.hv), c(-s.hu, s.hv)] })
          break
        }
        case 'hall': {
          const base = p.base ?? 0
          const s = rect(p.at[0], p.at[1], p.yaw, p.width, p.length, base, base + p.ridge) as Extract<Solid, { k: 'rect' }>
          if (base < 0.05 && !p.doors?.length) {
            this.addSolid(s)
            break
          }
          // a raised hall (or one with doors): a room on its floor, walled in but where its doors are
          this.rooms.push({ id: p.id, cx: s.cx, cz: s.cz, ux: s.ux, uz: s.uz, hu: s.hu, hv: s.hv, base, eaves: base + p.eaves })
          // the hall frame (x across, z along) → plan
          const at = (x: number, z: number): V2 => [s.cx + s.ux * x - s.uz * z, s.cz + s.uz * x + s.ux * z]
          const h = p.width / 2
          const L = p.length / 2
          for (const side of ['+x', '-x', '+z', '-z'] as const) {
            const k = side[0] === '+' ? 1 : -1
            const onX = side[1] === 'x'
            const half = onX ? L : h
            const P = (u: number): V2 => (onX ? at(k * h, u) : at(u, k * L))
            // the wall's spans along it, less its doors (over a door, only its lintel)
            let spans: [number, number][] = [[-half, half]]
            for (const d of p.doors ?? []) {
              if (d.side !== side) continue
              const c = d.offset ?? 0
              const [d0, d1] = [c - d.width / 2, c + d.width / 2]
              spans = spans.flatMap(([u0, u1]): [number, number][] => [[u0, Math.min(u1, d0)], [Math.max(u0, d1), u1]]).filter(([u0, u1]) => u1 > u0 + 1e-6)
              const [x0, z0] = P(d0)
              const [x1, z1] = P(d1)
              this.addFence({ x0, z0, x1, z1, y0: base + d.height, y1: base + p.ridge })
            }
            for (const [u0, u1] of spans) {
              const [x0, z0] = P(u0)
              const [x1, z1] = P(u1)
              this.addFence({ x0, z0, x1, z1, y0: base, y1: base + p.ridge })
            }
          }
          break
        }
        case 'vessel':
          this.addSolid({ k: 'lathe', x: p.at[0], z: p.at[2], y: p.at[1], profile: p.profile, sides: p.sides ?? 16, yaw: p.yaw ?? 0, y0: p.at[1] + Math.min(...p.profile.map((q) => q[1])), y1: p.at[1] + Math.max(...p.profile.map((q) => q[1])) })
          break
        case 'truss':
        case 'beam': {
          const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
          const y0 = Math.min(p.from[1], p.to[1]) - (Math.abs(n[1]) * p.depth) / 2
          const y1 = Math.max(p.from[1], p.to[1]) + (Math.abs(n[1]) * p.depth) / 2
          if (Math.abs(a[1]) > 0.985) {
            // a vertical one: its plan rectangle; a stair tower (flights inside it) is solid only at its legs, its
            // braced faces walls but where its doors are
            const cx = (p.from[0] + p.to[0]) / 2
            const cz = (p.from[2] + p.to[2]) / 2
            const ylo = Math.min(p.from[1], p.to[1])
            const yhi = Math.max(p.from[1], p.to[1])
            const inside = (q: V3) => q[1] >= ylo - 0.1 && q[1] <= yhi + 0.5 && Math.abs((q[0] - cx) * w[0] + (q[2] - cz) * w[2]) < p.width / 2 && Math.abs(-(q[0] - cx) * w[2] + (q[2] - cz) * w[0]) < p.depth / 2
            if (p.kind === 'truss' && parts.some((o) => o.kind === 'stair' && inside([(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2, (o.from[2] + o.to[2]) / 2]))) this.stairTower(p, cx, cz, [w[0], w[2]], ylo, yhi)
            else this.addSolid({ k: 'rect', cx, cz, ux: w[0], uz: w[2], hu: p.width / 2, hv: p.depth / 2, y0: ylo, y1: yhi })
          } else this.addSolid({ k: 'member', o: p.from, a, w, n, len, hw: p.width / 2, hd: p.depth / 2, y0, y1 })
          break
        }
        case 'pipe': {
          const pts = p.closed ? [...p.points, p.points[0]!] : p.points
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i]!
            const b = pts[i + 1]!
            this.addSolid({ k: 'pipe', a, b, r: p.r, y0: Math.min(a[1], b[1]) - p.r, y1: Math.max(a[1], b[1]) + p.r })
          }
          break
        }
        case 'wall': {
          const [x0, z0] = p.from
          const [x1, z1] = p.to
          const len = Math.hypot(x1 - x0, z1 - z0)
          this.addSolid({ k: 'rect', cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, ux: (x1 - x0) / len, uz: (z1 - z0) / len, hu: len / 2, hv: p.thick / 2, y0: 0, y1: p.height })
          break
        }
        case 'rock':
          this.addSolid({ k: 'round', x: p.at[0], z: p.at[2], r: p.r, y0: p.at[1] - p.r, y1: p.at[1] + p.r })
          break
        case 'disc':
          this.addSolid({ k: 'round', x: p.at[0], z: p.at[2], r: p.r, y0: 0, y1: p.at[1] })
          break
        case 'canopy':
          if (p.posts) for (const q of p.corners) this.addSolid({ k: 'round', x: q[0], z: q[2], r: 0.15, y0: 0, y1: q[1] })
          break
        default:
          break
      }
    }
    this.ready = true
    this.place(this.lx, this.level, this.lz)
  }

  /** a stair tower: its four legs solid, its faces fences from foot to top but where its doors open them */
  private stairTower(p: Extract<Part, { kind: 'truss' }>, cx: number, cz: number, [ux, uz]: V2, y0: number, y1: number) {
    // the legs: the lattice's corner chords (as the massing draws them)
    const leg = Math.min(0.45, Math.max(0.12, Math.min(p.width, p.depth) * 0.1))
    const hw = p.width / 2
    const hd = p.depth / 2
    // the tower frame (u across its width, v across its depth) → plan
    const at = (u: number, v: number): V2 => [cx + ux * u - uz * v, cz + uz * u + ux * v]
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const [lx, lz] = at(i * hw, j * hd)
      this.addSolid({ k: 'rect', cx: lx, cz: lz, ux, uz, hu: leg / 2, hv: leg / 2, y0, y1 })
    }
    for (const face of ['+w', '-w', '+d', '-d'] as const) {
      const k = face[0] === '+' ? 1 : -1
      const [a, b] = face[1] === 'w' ? [at(k * hw, -hd), at(k * hw, hd)] : [at(-hw, k * hd), at(hw, k * hd)]
      let spans: [number, number][] = [[y0, y1]]
      for (const d of p.doors ?? []) {
        if (d.face !== face) continue
        spans = spans.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, y0 + d.y0)], [Math.max(s0, y0 + d.y0 + d.height), s1]]).filter(([s0, s1]) => s1 > s0 + 1e-6)
      }
      for (const [s0, s1] of spans) this.addFence({ x0: a[0], z0: a[1], x1: b[0], z1: b[1], y0: s0, y1: s1 })
    }
  }

  private floorHeight(f: Floor, x: number, z: number): number | null {
    if (f.k === 'deck') return inPoly(f.poly, x, z) ? f.y : null
    if (f.k === 'stair') {
      const qx = x - f.ax
      const qz = z - f.az
      const t = qx * f.dx + qz * f.dz
      if (t < 0 || t > f.len || Math.abs(-qx * f.dz + qz * f.dx) > f.half) return null
      return f.y0 + ((f.y1 - f.y0) * t) / f.len
    }
    if (!inPoly(f.poly, x, z)) return null
    for (const h of f.holes) if (Math.hypot(x - h.at[0], z - h.at[1]) < h.r) return null
    return planeY(f.plane, x, z)
  }

  /**
   * The floor the walker stands on at (x, z), coming from level `ref`: the highest floor at most STEP above it; null
   * when that's an edge (more than STEP down), a ledge is in the way, or it's off the stage.
   */
  floorAt(x: number, z: number, ref: number): number | null {
    if (x * x + z * z > REACH * REACH) return null
    const c = this.at(x, z)
    let best = 0
    const above: { y: number; under: number }[] = []
    if (c)
      for (const f of c.floors) {
        const y = this.floorHeight(f, x, z)
        if (y === null) continue
        // a box's top is walked on (and down from) once a jump has put the walker up there, never stepped up onto
        if (f.k === 'deck' && f.box) {
          if (y <= ref + 0.05) best = Math.max(best, y)
          continue
        }
        if (y <= ref + STEP) best = Math.max(best, y)
        else if (f.k !== 'stair') above.push({ y, under: f.k === 'deck' ? f.under : -Infinity })
      }
    if (best < ref - STEP) return null
    for (const a of above) if (a.under < best + HEAD) return null
    return best
  }

  /** In the air, feet at `feet`: the floor it comes down on at (x, z), the highest at most STEP above its feet, or
   *  null off the stage. A box's top counts wherever the body is over it (not only its centre): it lands on the edge. */
  airFloor(x: number, z: number, feet: number): number | null {
    if (x * x + z * z > REACH * REACH) return null
    const c = this.at(x, z)
    let best = 0
    if (c)
      for (const f of c.floors) {
        let y: number | null
        if (f.k === 'deck' && f.box) {
          const [u, v] = boxLocal(f.box, x, z)
          y = Math.abs(u) < f.box.hu + BODY_R && Math.abs(v) < f.box.hv + BODY_R ? f.y : null
        } else y = this.floorHeight(f, x, z)
        if (y !== null && y <= feet + STEP) best = Math.max(best, y)
      }
    return best
  }

  /** a jump has come down on `y` at (x, z): the walker's level is that floor's; landed on a box's edge, the spot it
   *  stands on, pulled in onto the top (or null where it is) */
  airLand(x: number, z: number, y: number): [number, number] | null {
    this.lx = x
    this.lz = z
    this.level = y
    const c = this.at(x, z)
    if (!c || this.floorAt(x, z, y) === y) return null
    for (const f of c.floors) {
      if (f.k !== 'deck' || !f.box || Math.abs(f.y - y) > 1e-6) continue
      const b = f.box
      const [u, v] = boxLocal(b, x, z)
      if (Math.abs(u) >= b.hu + BODY_R || Math.abs(v) >= b.hv + BODY_R) continue
      const cu = Math.max(-b.hu + 0.05, Math.min(b.hu - 0.05, u))
      const cv = Math.max(-b.hv + 0.05, Math.min(b.hv - 0.05, v))
      this.lx = b.cx + b.ux * cu - b.uz * cv
      this.lz = b.cz + b.uz * cu + b.ux * cv
      return [this.lx, this.lz]
    }
    return null
  }

  /** whether a body in the air with its feet at `feet` (standing on `floor` if that's higher) fits at (x, z): no solid
   *  in it, its head under every slab, flight and room roof over it */
  airClear(x: number, z: number, feet: number, floor = this.airFloor(x, z, feet) ?? feet) {
    const stand = Math.max(feet, floor)
    if (this.solidAt(x, z, stand)) return false
    const top = stand + HEAD
    const c = this.at(x, z)
    if (c)
      for (const f of c.floors) {
        const y = this.floorHeight(f, x, z)
        if (y === null || y <= feet + STEP) continue
        const under = f.k === 'deck' ? f.under : f.k === 'stair' ? y - STAIR_THICK : y - 0.5
        if (under < top) return false
      }
    for (const r of this.rooms) {
      if (r.base > stand + 0.5 || r.eaves < stand) continue
      const dx = x - r.cx
      const dz = z - r.cz
      if (Math.abs(dx * r.ux + dz * r.uz) < r.hu && Math.abs(-dx * r.uz + dz * r.ux) < r.hv && r.eaves < top) return false
    }
    return true
  }

  /** a move through the air from (x0, z0) to (x1, z1), feet at `feet`: whether it's clear all the way (solids and
   *  overheads as in airClear; railed edges from the take-off level up; no floor more than MAX_DROP below it) */
  airMove(x0: number, z0: number, x1: number, z1: number, feet: number) {
    if (!this.ready) return false
    const d = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.ceil(d / SAMPLE))
    // rails fence from the lower of the take-off level and the feet, to over the head
    const low = Math.min(this.level, feet)
    let px = x0
    let pz = z0
    for (let k = 1; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n
      const z = z0 + ((z1 - z0) * k) / n
      const f = this.airFloor(x, z, feet)
      if (f === null || f < this.level - MAX_DROP) return false
      if (!this.airClear(x, z, feet, f)) return false
      if (d > 1e-6 && this.fencedSpan(px, pz, x, z, low + 0.15, Math.max(feet, f) + HEAD)) return false
      px = x
      pz = z
    }
    return true
  }

  /** whether a solid is in the way of a body standing on `y` at (x, z) */
  solidAt(x: number, z: number, y: number) {
    const c = this.at(x, z)
    if (c) for (const s of c.solids) if (this.hits(s, x, z, y)) return true
    for (const s of this.dynamic) if (this.hits(s, x, z, y)) return true
    return false
  }

  private hits(s: Solid, x: number, z: number, y: number) {
    const b0 = y + 0.15
    const b1 = y + HEAD
    if (s.y1 <= b0 || s.y0 >= b1) return false
    const R = BODY_R
    switch (s.k) {
      case 'rect': {
        const dx = x - s.cx
        const dz = z - s.cz
        return Math.abs(dx * s.ux + dz * s.uz) < s.hu + R && Math.abs(-dx * s.uz + dz * s.ux) < s.hv + R
      }
      case 'round':
        return Math.hypot(x - s.x, z - s.z) < s.r + R
      case 'lathe': {
        // its widest over the body's span, as the regular polygon it's drawn as (vertices at the profile's radius)
        let r = 0
        const lo = Math.max(b0, s.y0) - s.y
        const hi = Math.min(b1, s.y1) - s.y
        for (let k = 0; k <= 4; k++) r = Math.max(r, radiusAt(s.profile, lo + ((hi - lo) * k) / 4))
        for (const [pr, py] of s.profile) if (py >= lo && py <= hi) r = Math.max(r, pr)
        if (r <= 0) return false
        const dx = x - s.x
        const dz = z - s.z
        const rho = Math.hypot(dx, dz)
        if (rho > r + R) return false
        const seg = (Math.PI * 2) / s.sides
        const th = Math.atan2(dx, dz) - s.yaw
        const off = (((th % seg) + seg) % seg) - seg / 2
        return rho * Math.cos(off) < r * Math.cos(seg / 2) + R
      }
      case 'member': {
        for (const h of [b0 + 0.15, b0 + 0.6, b0 + 1.05, b1 - 0.05]) {
          const qx = x - s.o[0]
          const qy = h - s.o[1]
          const qz = z - s.o[2]
          const ta = qx * s.a[0] + qy * s.a[1] + qz * s.a[2]
          if (ta < -R || ta > s.len + R) continue
          if (Math.abs(qx * s.w[0] + qy * s.w[1] + qz * s.w[2]) > s.hw + R) continue
          if (Math.abs(qx * s.n[0] + qy * s.n[1] + qz * s.n[2]) > s.hd + R) continue
          return true
        }
        return false
      }
      case 'pipe': {
        const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]]
        const l2 = d[0]! * d[0]! + d[1]! * d[1]! + d[2]! * d[2]!
        for (const h of [b0 + 0.15, b0 + 0.6, b0 + 1.05, b1 - 0.05]) {
          const q = [x - s.a[0], h - s.a[1], z - s.a[2]]
          const t = l2 > 0 ? Math.max(0, Math.min(1, (q[0]! * d[0]! + q[1]! * d[1]! + q[2]! * d[2]!) / l2)) : 0
          if (Math.hypot(q[0]! - d[0]! * t, q[1]! - d[1]! * t, q[2]! - d[2]! * t) < s.r + R) return true
        }
        return false
      }
    }
  }

  private fenced(ax: number, az: number, bx: number, bz: number, y: number) {
    return this.fencedSpan(ax, az, bx, bz, y + 0.15, y + HEAD)
  }

  /** whether a fence overlapping the heights b0 … b1 stops a move from (ax, az) to (bx, bz) */
  private fencedSpan(ax: number, az: number, bx: number, bz: number, b0: number, b1: number) {
    const c = this.at(bx, bz)
    if (!c) return false
    for (const f of c.fences) {
      if (f.y1 <= b0 || f.y0 >= b1) continue
      if (crosses(ax, az, bx, bz, f)) return true
      // coming closer than FENCE_R (moving away from one is fine)
      const d1 = segDist2(bx, bz, f.x0, f.z0, f.x1, f.z1)
      if (d1 < FENCE_R * FENCE_R && d1 < segDist2(ax, az, f.x0, f.z0, f.x1, f.z1)) return true
    }
    return false
  }

  /** the level at the end of a walk from (x0, z0) on level y0 to (x1, z1), or null if something stops it */
  sweep(x0: number, z0: number, y0: number, x1: number, z1: number): number | null {
    if (!this.ready) return null
    const d = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.ceil(d / SAMPLE))
    // stuck inside something (put down badly): it may walk out, to a clear spot
    const free = this.solidAt(x0, z0, y0)
    let y = y0
    let px = x0
    let pz = z0
    for (let k = 1; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n
      const z = z0 + ((z1 - z0) * k) / n
      const f = this.floorAt(x, z, y)
      if (f === null) return null
      if ((!free || k === n) && this.solidAt(x, z, f)) return null
      if (d > 1e-6 && this.fenced(px, pz, x, z, Math.max(y, f))) return null
      y = f
      px = x
      pz = z
    }
    return y
  }

  /** the floor under a point the gardener has moved to (never changes the tracked level: `sync` does) */
  ground(x: number, z: number) {
    if (!this.ready) return 0
    return this.sweep(this.lx, this.lz, this.level, x, z) ?? this.floorAt(x, z, this.level) ?? this.level
  }

  /** after the gardener's move: its level follows it there */
  sync(x: number, z: number) {
    if (!this.ready) return
    this.level = this.ground(x, z)
    this.lx = x
    this.lz = z
  }

  /** puts the walker down at (x, z), on the floor nearest `y` */
  place(x: number, y: number, z: number) {
    this.lx = x
    this.lz = z
    this.level = this.ready ? (this.floorAt(x, z, y + 0.3) ?? y) : y
  }

  /** the room (a raised hall's floor) the walker is standing in, if any */
  roomAt(x: number, z: number, y: number) {
    return this.rooms.find((r) => {
      const dx = x - r.cx
      const dz = z - r.cz
      return Math.abs(y - r.base) < 0.5 && Math.abs(dx * r.ux + dz * r.uz) < r.hu && Math.abs(-dx * r.uz + dz * r.ux) < r.hv
    })
  }
}
