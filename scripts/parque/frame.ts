// PROTOTYPE tooling — the frame every park offset is in: metres east (x) and south (z) of Horno 3's footprint centroid,
// worked out from osm.json, and the rectangle the ground map and the satellite cover span.
import { type Rect, type Ring, type XZ, bbox, centroid, projector, unprojector } from '../../src/pinata/prototype/parque/geo'
import { COVER_CELL, FENCE_WAY, HORNO3_WAY, MAP_MARGIN } from './site'

export interface LatLon {
  lat: number
  lon: number
}
export interface El {
  type: 'node' | 'way' | 'relation'
  id: number
  tags?: Record<string, string>
  lat?: number
  lon?: number
  geometry?: LatLon[]
  members?: { type: string; ref: number; role: string; geometry?: LatLon[] }[]
}
export interface Osm {
  elements: El[]
}

/** the research's figure for Horno 3's centroid, only used to find the exact one */
const ROUGH_HORNO3 = { lat: 25.67637, lon: -100.28281 }

export function way(osm: Osm, id: number): El & { geometry: LatLon[] } {
  const w = osm.elements.find((e) => e.type === 'way' && e.id === id)
  if (!w?.geometry) throw new Error(`way ${id} is missing from the OSM data`)
  return w as El & { geometry: LatLon[] }
}

/** a closed OSM ring (last point = first) made open */
export function openRing(points: XZ[]): Ring {
  const a = points[0]
  const b = points[points.length - 1]
  return a && b && a[0] === b[0] && a[1] === b[1] ? points.slice(0, -1) : points
}

export function horno3Frame(osm: Osm) {
  const rough = projector(ROUGH_HORNO3)
  const footprint = openRing(way(osm, HORNO3_WAY).geometry.map((g) => rough(g.lat, g.lon)))
  const [cx, cz] = centroid(footprint)
  const origin = unprojector(ROUGH_HORNO3)(cx, cz)
  return { origin, project: projector(origin), unproject: unprojector(origin) }
}

export function fenceRing(osm: Osm, project: (lat: number, lon: number) => XZ): Ring {
  return openRing(way(osm, FENCE_WAY).geometry.map((g) => project(g.lat, g.lon)))
}

/** the fence's bounding box and a margin, snapped out to whole cover cells */
export function mapRect(fence: Ring): Rect {
  const b = bbox(fence)
  const snap = (v: number, up: boolean) => (up ? Math.ceil(v / COVER_CELL) : Math.floor(v / COVER_CELL)) * COVER_CELL
  return { x0: snap(b.x0 - MAP_MARGIN, false), z0: snap(b.z0 - MAP_MARGIN, false), x1: snap(b.x1 + MAP_MARGIN, true), z1: snap(b.z1 + MAP_MARGIN, true) }
}
