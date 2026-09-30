// PROTOTYPE — the garden's plot as the game keeps it (docs/pinata-logic-and-behaviour.md, decisions 55–57, 68–70): the
// pieces placed on its 1 m tiles (one a tile), the crops sown there (one a tile, walked among, not into), and what's
// free to place or sow on. Shared by the jardín sandbox and the park (decision 61): each page keeps the ground's
// heights (../jardin/terrain.ts) and says which tiles are dry; this keeps the rest, tells listeners when it changes
// (a new `pieces` / `crops` array each time, for React), and reads and writes the save's `'garden'` part. Pure.
import { CROPS, CROP_KINDS, type Crop, type CropKey, harvestOf, ripe } from './crops.ts'
import type { FoodKey } from './items.ts'
import { PLOT, type Placed, onPlot, tileOf } from '../jardin/grid.ts'
import type { PropKey } from '../jardin/props.ts'

/** the save's garden: the ground (the page's heightfield: its heights and wall paint), the pieces, the crops, and the
 * piñatas living there and visiting (dwellers.ts' GardenLife, kept raw here: it reads its own) */
export interface GardenSave {
  h: Float32Array
  wall: Float32Array
  pieces: Placed[]
  crops: Crop[]
  nextId: number
  life?: unknown
}

export interface GardenOptions {
  /** whether a tile's ground is above the water (the page's heightfield) */
  dry: (tx: number, tz: number) => boolean
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const int = (v: unknown): v is number => num(v) && Number.isInteger(v)

export class GardenPlot {
  pieces: readonly Placed[] = []
  crops: readonly Crop[] = []
  nextId = 1
  /** bumped on every change */
  version = 0
  private readonly dry: GardenOptions['dry']
  /** each tile's piece id (-1: none) and crop */
  private readonly occ = new Int32Array(PLOT * PLOT).fill(-1)
  private readonly sown = new Map<number, Crop>()
  private readonly listeners = new Set<() => void>()

  constructor(o: GardenOptions) {
    this.dry = o.dry
  }

  /** whether a tile can take a piece or a seed: on the plot, dry, nothing placed or sown on it */
  free(tx: number, tz: number) {
    return onPlot(tx, tz) && this.occ[tz * PLOT + tx] === -1 && !this.sown.has(tz * PLOT + tx) && this.dry(tx, tz)
  }

  /** the piece on a tile, if any */
  pieceAt(tx: number, tz: number): Placed | null {
    if (!onPlot(tx, tz)) return null
    const id = this.occ[tz * PLOT + tx]!
    return id === -1 ? null : (this.pieces.find((p) => p.id === id) ?? null)
  }

  /** the crop on a tile, if any */
  cropAt(tx: number, tz: number): Crop | null {
    return onPlot(tx, tz) ? (this.sown.get(tz * PLOT + tx) ?? null) : null
  }

  /** whether a world point is inside a placed piece's tile (the gardener and the piñatas walk round pieces, among crops) */
  blocked = (x: number, z: number) => {
    const tx = tileOf(x)
    const tz = tileOf(z)
    return onPlot(tx, tz) && this.occ[tz * PLOT + tx] !== -1
  }

  place(key: PropKey, tx: number, tz: number, rot: number, at: number): Placed | null {
    if (!this.free(tx, tz)) return null
    const p: Placed = { id: this.nextId++, key, tx, tz, rot: ((rot % 4) + 4) % 4, at }
    this.occ[tz * PLOT + tx] = p.id
    this.pieces = [...this.pieces, p]
    this.changed()
    return p
  }

  remove(id: number): boolean {
    const p = this.pieces.find((q) => q.id === id)
    if (!p) return false
    this.occ[p.tz * PLOT + p.tx] = -1
    this.pieces = this.pieces.filter((q) => q.id !== id)
    this.changed()
    return true
  }

  sow(kind: CropKey, tx: number, tz: number, at: number): Crop | null {
    if (!this.free(tx, tz)) return null
    const c: Crop = { id: this.nextId++, kind, tx, tz, at }
    this.sown.set(tz * PLOT + tx, c)
    this.crops = [...this.crops, c]
    this.changed()
    return c
  }

  /** harvests a ripe crop: it leaves the ground, and what it gives is returned (null: not there, or not ripe) */
  harvest(id: number, now: number) {
    const c = this.crops.find((q) => q.id === id)
    if (!c || !ripe(c, now)) return null
    this.sown.delete(c.tz * PLOT + c.tx)
    this.crops = this.crops.filter((q) => q.id !== id)
    this.changed()
    return harvestOf(c)
  }

  /** a resident eats a ripe crop that gives `food`: it leaves the ground, and nothing comes of it (false: none ripe) */
  eatCrop(food: FoodKey, now: number): boolean {
    const c = this.crops.find((q) => CROPS[q.kind].food === food && ripe(q, now))
    if (!c) return false
    this.sown.delete(c.tz * PLOT + c.tx)
    this.crops = this.crops.filter((q) => q !== c)
    this.changed()
    return true
  }

  /** everything cleared (before a preset or a save is laid down) */
  clear() {
    this.occ.fill(-1)
    this.sown.clear()
    this.pieces = []
    this.crops = []
    this.nextId = 1
    this.changed()
  }

  /** the save's pieces and crops (the page adds the ground's heights: see GardenSave) */
  toJSON(): Omit<GardenSave, 'h' | 'wall'> {
    return { pieces: [...this.pieces], crops: [...this.crops], nextId: this.nextId }
  }

  /** lays down a save's pieces and crops (already checked by normalizeGarden) in place of what's there */
  load(save: Pick<GardenSave, 'pieces' | 'crops' | 'nextId'>) {
    this.occ.fill(-1)
    this.sown.clear()
    for (const p of save.pieces) this.occ[p.tz * PLOT + p.tx] = p.id
    for (const c of save.crops) this.sown.set(c.tz * PLOT + c.tx, c)
    this.pieces = [...save.pieces]
    this.crops = [...save.crops]
    this.nextId = Math.max(save.nextId, 1 + Math.max(0, ...save.pieces.map((p) => p.id), ...save.crops.map((c) => c.id)))
    this.changed()
  }

  on(fn: () => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  private changed() {
    this.version++
    for (const fn of this.listeners) fn()
  }
}

/**
 * A garden read from a save, or null if it can't be used (then the page lays the preset down): the ground's arrays
 * must be `cells` long, pieces must be of a known kind on free tiles of the plot (one a tile), crops likewise, ids
 * whole and unique. What's odd is dropped rather than failing the whole garden.
 */
export function normalizeGarden(raw: unknown, cells: number, keys: readonly PropKey[]): GardenSave | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const arr = (v: unknown) => (v instanceof Float32Array && v.length === cells ? v : Array.isArray(v) && v.length === cells && v.every(num) ? Float32Array.from(v) : null)
  const h = arr(r.h)
  const wall = arr(r.wall)
  if (!h || !wall) return null
  const taken = new Set<number>()
  const ids = new Set<number>()
  const fits = (id: unknown, tx: unknown, tz: unknown) => int(id) && id > 0 && !ids.has(id) && int(tx) && int(tz) && onPlot(tx, tz) && !taken.has(tz * PLOT + tx)
  const pieces: Placed[] = []
  for (const p of Array.isArray(r.pieces) ? r.pieces : []) {
    if (!p || typeof p !== 'object' || !keys.includes(p.key) || !fits(p.id, p.tx, p.tz) || !int(p.rot) || !num(p.at)) continue
    taken.add(p.tz * PLOT + p.tx)
    ids.add(p.id)
    pieces.push({ id: p.id, key: p.key, tx: p.tx, tz: p.tz, rot: ((p.rot % 4) + 4) % 4, at: p.at })
  }
  const crops: Crop[] = []
  for (const c of Array.isArray(r.crops) ? r.crops : []) {
    if (!c || typeof c !== 'object' || !(CROP_KINDS as readonly string[]).includes(c.kind) || !fits(c.id, c.tx, c.tz) || !num(c.at)) continue
    taken.add(c.tz * PLOT + c.tx)
    ids.add(c.id)
    crops.push({ id: c.id, kind: c.kind, tx: c.tx, tz: c.tz, at: c.at })
  }
  return { h, wall, pieces, crops, nextId: int(r.nextId) && r.nextId > 0 ? r.nextId : 1, life: r.life }
}
