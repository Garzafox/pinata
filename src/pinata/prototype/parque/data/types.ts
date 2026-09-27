// PROTOTYPE — the shape of park.json, written by scripts/parque/build-park.mjs. Every coordinate is in metres from the
// plot's centre (x east, z south); lengths in metres.
import type { Rect, Ring, XZ } from '../geo'

export type TreeKind = 'sabino' | 'encino' | 'anacahuita' | 'paloVerde'
/** the order of the kinds in ParkData.trees */
export const TREE_KINDS: TreeKind[] = ['sabino', 'encino', 'anacahuita', 'paloVerde']
export type HeroKey = 'horno3' | 'naveLewis' | 'arena'

export interface ParkPath {
  line: XZ[]
  width: number
  /** OSM's highway value (footway, service, steps…) */
  kind: string
  /** OSM's surface, when it has one */
  surface: string | null
}
/** a paved area: a pedestrian plaza or a parking lot */
export interface ParkArea {
  ring: Ring
  kind: 'plaza' | 'parking'
}
export interface ParkWater {
  ring: Ring
  holes: Ring[]
  name: string | null
}
export interface ParkBuilding {
  id: number
  name: string | null
  ring: Ring
  height: number
  kind: 'extruded' | 'canopy' | 'hero'
  hero: HeroKey | null
  /** outside the park's fence: the city ring */
  city: boolean
}
export interface ParkPoint {
  kind: 'chimney' | 'gate' | 'fountain'
  at: XZ
  name: string | null
  height: number
}
/** an avenue, drawn as a flat strip */
export interface ParkRoad {
  line: XZ[]
  width: number
  name: string | null
}
export interface ParkData {
  /** the plot's centre: its lat/lon, and metres east / north of Horno 3 */
  origin: { lat: number; lon: number; e: number; n: number }
  /** Horno 3's footprint centroid */
  horno3: XZ
  /** the ground map's rectangle, which cover.png spans at `cover` m a cell */
  map: Rect & { cover: number }
  /** everything drawn: the map and the city ring round it */
  bounds: Rect
  /** the park's fence (its whole OSM polygon), the walkable main body, Zona Oriente */
  fence: Ring
  walk: Ring
  oriente: Ring
  paths: ParkPath[]
  areas: ParkArea[]
  water: ParkWater[]
  buildings: ParkBuilding[]
  points: ParkPoint[]
  roads: ParkRoad[]
  /** four numbers a tree: x, z, kind (an index into TREE_KINDS), height (m) */
  trees: number[]
}
