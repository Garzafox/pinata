// PROTOTYPE — what lies about the park to pick up (docs/pinata-logic-and-behaviour.md, decisions 33, 36 and 46): 0–3
// fruit under each tree that bears food (bellotas under the encinos, the palo verde's seed pods), placed the same way
// every time; trébol in patches on the open lawns; CARDS_AN_AREA blank cards and one pouch of seeds (decision 78) an
// area a day on open ground, one of the cards near the garden, and a second pouch in the far areas (level RICH and up: seeds are likelier where the piñatas are harder);
// and any extra spots the page adds (the plot's nopales' tunas, up on their pads). What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. A stack that the gardener drops in a faint
// (decision 100) stays there until the next day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import { ITEMS, type ItemKey, SEEDS } from './items.ts'
import { areaLevel } from './levels.ts'

/** the park's tree kinds, in ParkData.trees' order (parque/data/types.ts TREE_KINDS) */
export const TREE_KINDS = ['sabino', 'encino', 'anacahuita', 'paloVerde'] as const

/** what each tree kind drops (none: it bears nothing a piñata here eats) */
export const TREE_FOOD: Record<(typeof TREE_KINDS)[number], ItemKey | null> = {
  sabino: null,
  encino: 'bellota',
  anacahuita: null,
  paloVerde: 'semillas',
}

export interface Pickup {
  id: string
  item: ItemKey
  x: number
  z: number
  /** how high it hangs (m above the ground; absent: on the ground) */
  y?: number
  /** the tree it fell from, if any */
  tree?: number
  /** the number of items in a dropped stack. If absent, there is one item */
  n?: number
}

/** the most fruit a shake drops */
export const SHAKE = 3
/** the lawn is scanned every LAWN m for trébol patches, a patch at PATCH_CHANCE of the lawn points */
export const LAWN = 8
export const PATCH_CHANCE = 0.12
/** the area level (levels.ts, by its distance from the garden) from which an area has a second pouch of seeds */
export const RICH = 3
export const CARDS_AN_AREA = 2
/** how far from the garden (the origin) the morning's sure card lies (m) */
export const GARDEN_CARD = { min: 15, max: 40 }
const CARD_TRIES = 96
const CARDS_APART = 25
/** the pickups' grid square (m), for `near` */
const CELL = 16

export const hash2 = (a: number, b: number) => {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return h - Math.floor(h)
}

export interface PickupWorld {
  /** four numbers a tree: x, z, kind (an index into TREE_KINDS), height (m) — ParkData.trees */
  trees: readonly number[]
  /** the rectangle to scan for lawns and cards */
  bounds: { x0: number; z0: number; x1: number; z1: number }
  /** open lawn, where trébol grows */
  lawn: (x: number, z: number) => boolean
  /** open, walkable ground, where a card may lie */
  open: (x: number, z: number) => boolean
  /** where a card may stand, reachable on foot; absent: `open` */
  card?: (x: number, z: number) => boolean
  /** near a path, where cards go if they can */
  path?: (x: number, z: number) => boolean
  /** spots that are always there, back each dawn like the rest (the nopales' tunas) */
  extra?: readonly Pickup[]
}

/** a spot in area (ax, az) on its open ground for today, the same all day (`salt` keeps the pouches' apart); null if eight tries find none */
function spotIn(world: PickupWorld, ax: number, az: number, day: number, salt: number) {
  const { bounds, open } = world
  for (let tries = 0; tries < 8; tries++) {
    const x = (ax + hash2(ax * 31 + day + salt, az + tries)) * AREA
    const z = (az + hash2(az * 17 + tries + salt, ax + day)) * AREA
    if (x < bounds.x0 || x >= bounds.x1 || z < bounds.z0 || z >= bounds.z1 || !open(x, z)) continue
    return { x, z }
  }
  return null
}

type Spot = { x: number; z: number }

function cardSpot(world: PickupWorld, at: (tries: number) => Spot, fits: (p: Spot) => boolean) {
  const { bounds, open, card = open, path } = world
  let off: Spot | null = null
  for (let tries = 0; tries < CARD_TRIES; tries++) {
    const p = at(tries)
    if (p.x < bounds.x0 || p.x >= bounds.x1 || p.z < bounds.z0 || p.z >= bounds.z1 || !fits(p) || !card(p.x, p.z)) continue
    if (!path || path(p.x, p.z)) return p
    off ??= p
  }
  return off
}

function cardsFor(world: PickupWorld, day: number): Pickup[] {
  const { bounds } = world
  const home = cardSpot(
    world,
    (i) => {
      const a = hash2(day + 1, i + 7) * Math.PI * 2
      const d = GARDEN_CARD.min + 1 + hash2(i + 3, day + 5) * (GARDEN_CARD.max - GARDEN_CARD.min - 2)
      return { x: Math.cos(a) * d, z: Math.sin(a) * d }
    },
    () => true,
  )
  const out: Pickup[] = []
  for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
    for (let az = Math.floor(bounds.z0 / AREA); az * AREA < bounds.z1; az++) {
      const key = `${ax},${az}`
      const spots: Spot[] = home && areaOf(home.x, home.z) === key ? [home] : []
      while (spots.length < CARDS_AN_AREA) {
        const salt = 31 + spots.length * 57
        const next = cardSpot(
          world,
          (i) => ({ x: (ax + hash2(ax * 31 + day + salt, az + i)) * AREA, z: (az + hash2(az * 17 + i + salt, ax + day)) * AREA }),
          (p) => spots.every((q) => Math.hypot(p.x - q.x, p.z - q.z) >= CARDS_APART),
        )
        if (!next) break
        spots.push(next)
      }
      spots.forEach((s, i) => out.push({ id: `c${key}:${day}${i ? `:${i + 1}` : ''}`, item: 'carta', ...s }))
    }
  return out
}

export class Pickups {
  readonly world: PickupWorld
  /** the ones that are always there (tree fruit, trébol, the extra spots), by grid square */
  readonly cells = new Map<string, Pickup[]>()
  /** the extra spots now placed (setExtra swaps them) */
  private extra: readonly Pickup[] = []
  /** today's: the cards and the shaken fruit */
  today: Pickup[] = []
  taken = new Set<string>()
  shaken = new Set<number>()
  /** the stacks that the gardener dropped today */
  dropped: Pickup[] = []
  day = -1

  constructor(world: PickupWorld, day = 0) {
    this.world = world
    const { trees, bounds, lawn } = world
    for (let t = 0; t < trees.length / 4; t++) {
      const food = TREE_FOOD[TREE_KINDS[trees[t * 4 + 2]!] ?? 'sabino']
      if (!food) continue
      const n = Math.floor(hash2(t, 1) * 4)
      for (let i = 0; i < n; i++) this.place({ id: `t${t}:${i}`, item: food, tree: t, ...this.round(t, i, 0.8, 2.4) })
    }
    for (let x = bounds.x0; x < bounds.x1; x += LAWN)
      for (let z = bounds.z0; z < bounds.z1; z += LAWN) {
        if (hash2(x, z) >= PATCH_CHANCE || !lawn(x, z)) continue
        const n = 2 + Math.floor(hash2(z, x) * 3)
        for (let i = 0; i < n; i++) {
          const a = hash2(x + i, z) * Math.PI * 2
          const d = 0.4 + hash2(x, z + i) * 1.4
          const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }
          if (lawn(p.x, p.z)) this.place({ id: `l${x},${z}:${i}`, item: 'trebol', ...p })
        }
      }
    this.setExtra(world.extra ?? [])
    this.newDay(day)
  }

  /** a spot `lo`–`hi` m round tree `t`, the same every time for the same `i` and `salt` */
  round(t: number, i: number, lo: number, hi: number, salt = 0) {
    const tx = this.world.trees[t * 4]!
    const tz = this.world.trees[t * 4 + 1]!
    const a = hash2(t + salt, i + 2) * Math.PI * 2
    const d = lo + hash2(t + i + salt, 3) * (hi - lo)
    return { x: tx + Math.cos(a) * d, z: tz + Math.sin(a) * d }
  }

  place(p: Pickup) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
    const list = this.cells.get(k)
    if (list) list.push(p)
    else this.cells.set(k, [p])
  }

  /** the page's extra spots changed (a nopal placed or taken away): the new ones in place of the old, what's taken
   * of them still taken */
  setExtra(list: readonly Pickup[]) {
    for (const p of this.extra) {
      const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
      const cell = this.cells.get(k)
      if (cell) this.cells.set(k, cell.filter((q) => q !== p))
    }
    this.extra = list
    for (const p of list) this.place(p)
  }

  /** dawn: everything back, the cards and pouches of seeds laid out again, the trees shakeable again */
  newDay(day: number) {
    if (day === this.day) return
    this.day = day
    this.taken.clear()
    this.shaken.clear()
    this.today = cardsFor(this.world, day)
    this.dropped = []
    const { bounds } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
      for (let az = Math.floor(bounds.z0 / AREA); az * AREA < bounds.z1; az++) {
        const pouch = spotIn(this.world, ax, az, day, 97)
        if (pouch) this.today.push({ id: `p${areaOf(pouch.x, pouch.z)}:${day}`, item: SEEDS[Math.floor(hash2(ax + day, az - day) * SEEDS.length)]!, ...pouch })
        if (areaLevel(Math.hypot((ax + 0.5) * AREA, (az + 0.5) * AREA)) < RICH) continue
        const more = spotIn(this.world, ax, az, day, 211)
        if (more) this.today.push({ id: `p${areaOf(more.x, more.z)}:${day}:2`, item: SEEDS[Math.floor(hash2(az + day, ax + 3) * SEEDS.length)]!, ...more })
      }
  }

  /** the pickups still lying within `reach` m of (x, z) */
  near(x: number, z: number, reach: number): Pickup[] {
    const out: Pickup[] = []
    const r = Math.ceil(reach / CELL)
    const i0 = Math.floor(x / CELL)
    const j0 = Math.floor(z / CELL)
    const fits = (p: Pickup) => !this.taken.has(p.id) && Math.hypot(p.x - x, p.z - z) <= reach
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (fits(p)) out.push(p)
    for (const p of this.today) if (fits(p)) out.push(p)
    for (const p of this.dropped) if (fits(p)) out.push(p)
    return out
  }

  cards(): Pickup[] {
    return [...this.today, ...this.dropped].filter((p) => p.item === 'carta' && !this.taken.has(p.id))
  }

  /** puts a stack of `n` × `item` at (x, z). It stays there until the next day */
  drop(item: ItemKey, n: number, x: number, z: number): Pickup {
    const p: Pickup = { id: `d${this.day}:${this.dropped.length}`, item, n, x, z }
    this.dropped.push(p)
    return p
  }

  /** picks one up: its item, or null if it's gone or never was */
  take(id: string): ItemKey | null {
    if (this.taken.has(id)) return null
    const p = this.today.find((q) => q.id === id) ?? this.dropped.find((q) => q.id === id) ?? [...this.cells.values()].flat().find((q) => q.id === id)
    if (!p) return null
    this.taken.add(id)
    return p.item
  }

  /** shakes tree `t`: up to SHAKE of its fruit drop round it, once a day (none from a tree that bears no food) */
  shake(t: number): Pickup[] {
    const food = TREE_FOOD[TREE_KINDS[this.world.trees[t * 4 + 2]!] ?? 'sabino']
    if (!food || this.shaken.has(t)) return []
    this.shaken.add(t)
    const n = 1 + Math.floor(hash2(t, this.day + 5) * SHAKE)
    const drops: Pickup[] = []
    for (let i = 0; i < n; i++) drops.push({ id: `s${t}:${this.day}:${i}`, item: food, tree: t, ...this.round(t, i, 0.6, 2, this.day + 7) })
    this.today.push(...drops)
    return drops
  }

  toJSON() {
    return { day: this.day, taken: [...this.taken], shaken: [...this.shaken], dropped: this.dropped.map((p) => ({ ...p })) }
  }

  /** today's state from a save: what was taken and shaken, if it's the same day (a new day starts fresh) */
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const r = raw as { day?: unknown; taken?: unknown; shaken?: unknown; dropped?: unknown }
    if (r.day !== this.day) return
    if (Array.isArray(r.shaken)) for (const t of r.shaken) if (typeof t === 'number') this.shake(t)
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    if (Array.isArray(r.dropped))
      for (const d of r.dropped as Partial<Pickup>[])
        if (d && typeof d.id === 'string' && typeof d.item === 'string' && (ITEMS as readonly string[]).includes(d.item) && num(d.x) && num(d.z) && num(d.n) && d.n >= 1)
          this.dropped.push({ id: d.id, item: d.item as ItemKey, n: Math.floor(d.n), x: d.x, z: d.z })
    if (Array.isArray(r.taken)) for (const id of r.taken) if (typeof id === 'string') this.taken.add(id)
  }
}
