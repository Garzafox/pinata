// PROTOTYPE — the hero buildings' contract (/prototype/edificios): each building (Horno 3 first; Nave Lewis, Arena
// Monterrey and the chimneys later) has variant styles, each a file in ./<building>/variants/ (a.ts, b.ts…) exporting a
// BuildingVariant. The chosen style becomes the building in the park (with a simpler far version derived from it) and
// the pattern for the building skill. Values live here, not in Edificios.tsx, so that page hot-updates in place.
import type * as THREE from 'three'

export const BUILDINGS = ['horno3', 'naveLewis', 'arena', 'chimeneas'] as const
export type BuildingKey = (typeof BUILDINGS)[number]
/** each building's name, for the stage's heading */
export const BUILDING_NAMES: Record<BuildingKey, string> = { horno3: 'Horno 3', naveLewis: 'Nave Lewis', arena: 'Arena Monterrey', chimeneas: 'Las chimeneas' }

export const VARIANTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'] as const
export type VariantKey = (typeof VARIANTS)[number]

/** the stage's camera views: at the base, across the plaza, from the garden in the NW meadow, and from a drone overhead */
export const VIEWS = ['close', 'mid', 'far', 'drone'] as const
export type ViewKey = (typeof VIEWS)[number]

/** a building's stage views: per view, the camera's position and the point it looks at (its info.ts, ./views.ts) */
export type StageViews = Record<ViewKey, { cam: [number, number, number]; target: [number, number, number] }>

/** the stage's intro and night controls, as search params (?t=21&look=storybook&intro=rise) */
export const INTROS = ['off', 'rise', 'popup'] as const
export const LOOKS = ['photo', 'storybook'] as const

// ── the fx contract (./fx) ─────────────────────────────────────────────────────────────────────────────────────────
// A variant opts into the landmark effects (the rise / pop-up intros, the night lighting) by tagging every vertex:
//   aPart  the part's index in its building's PARTS; aRole  the index of the piece's role in ROLES
// with `tagPart(geometry, partIndex, roleIndex)` (fx/tag.ts) on each piece before merging, or `pushTag` for builders that
// write flat arrays (decorations take the part they sit on; rails take 'accent'). That's all: the stage derives the
// schedule and the lighting from PARTS (fx/buildings.ts) and the tagged geometry, calls `patchFx` on every material of a
// tagged mesh (built-in lit materials, on top of their own onBeforeCompile) and sets the matching customDepthMaterial.
// A material a variant writes as a custom ShaderMaterial includes FX_CHUNKS and fxUniforms (fx/patch.ts) itself. A mesh
// without aPart renders as before (hidden while an intro plays); one sharing a patched material gets aPart = −1.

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
  /** the landmark effects' per-variant options (all optional) */
  fx?: FxVariantOptions
}

export interface FxVariantOptions {
  /** the shared plaza lamps and their pools of light (default true): false for a variant that brings its own */
  lamps?: boolean
}
