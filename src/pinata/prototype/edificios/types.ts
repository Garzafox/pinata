// PROTOTYPE — the hero buildings' contract (/prototype/edificios): each building (Horno 3 first; Nave Lewis, Arena
// Monterrey and the chimneys later) has variant styles, each a file in ./<building>/variants/ (a.ts, b.ts…) exporting a
// BuildingVariant. The chosen style becomes the building in the park (with a simpler far version derived from it) and
// the pattern for the building skill. Values live here, not in Edificios.tsx, so that page hot-updates in place.
import type * as THREE from 'three'

export const BUILDINGS = ['horno3'] as const
export type BuildingKey = (typeof BUILDINGS)[number]

export const VARIANTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'] as const
export type VariantKey = (typeof VARIANTS)[number]

/** the stage's camera views: at the base, across the plaza, from the garden in the NW meadow, and from a drone overhead */
export const VIEWS = ['close', 'mid', 'far', 'drone'] as const
export type ViewKey = (typeof VIEWS)[number]

export interface BuildingBuilt {
  /** the parts, drawn as they are; built at the origin (the building's centre), ground at y = 0, north −z, east +x */
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
  triangles: number
}

export interface BuildingVariant {
  /** a short name for the bar: 'Mosaico de piñata' */
  name: string
  /** one line: the construction idea */
  blurb: string
  /** builds the building (called once, cached by the page); keep it under ~3 s */
  build: () => BuildingBuilt
}
