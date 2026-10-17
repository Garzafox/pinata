// PROTOTYPE — the hero buildings' contract (/prototype/edificios): each building (Horno 3 first; Nave Lewis, Arena
// Monterrey and the chimneys later) has variant styles, each a file in ./<building>/variants/ (a.ts, b.ts…) exporting a
// BuildingVariant. The chosen style becomes the building in the park (with a simpler far version derived from it) and
// the pattern for the building skill. Values live here, not in Edificios.tsx, so that page hot-updates in place.
import type * as THREE from 'three'

export const BUILDINGS = ['horno3', 'naveLewis', 'arena', 'chimeneas', 'cintermex', 'auditorio', 'artes', 'papalote', 'prieto', 'naves', 'casaRosa', 'ninos', 'pista', 'oficinas', 'salon', 'grua', 'accesos'] as const
export type BuildingKey = (typeof BUILDINGS)[number]
/** each building's name, for the stage's heading */
export const BUILDING_NAMES: Record<BuildingKey, string> = { horno3: 'Horno 3', naveLewis: 'Nave Lewis', arena: 'Arena Monterrey', chimeneas: 'Las chimeneas', cintermex: 'Cintermex', auditorio: 'Auditorio Banamex', artes: 'Centro de las Artes', papalote: 'Papalote Museo del Niño', prieto: 'Carlos y Adolfo Prieto', naves: 'Naves Generadores, Mitsubishi y Sopladores', casaRosa: 'Casa Rosa y Archivo Histórico', ninos: 'Niños CONARTE y Muscera', pista: 'Pista de Hielo', oficinas: 'Oficinas Generales y Parque Acero', salon: 'Salón de la Fama del Béisbol', grua: 'Grúa Portal', accesos: 'Accesos del parque' }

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

// ── the spin contract (kit/spin.ts) ─────────────────────────────────────────────────────────────────────────────
// A variant may hand back meshes that turn (a sculpture: Nave Lewis's corten globe): such a mesh carries `spin`, and
// whoever draws the building turns it about `pivot` (its own frame's coordinates) round `axis` at `rate`, every frame
// without allocating. `kit/spin.ts` `splitSpin(meshes, PARTS, which, { period })` moves some parts' triangles into turning
// meshes of their own. The turn is the mesh's object transform, so the fx still work on it: the intros move the rest
// pose and the night reads the world position. While an intro plays (or is frozen) the turn holds at 0, and it picks up
// from there once the building is up.
//   - The stage (Edificios.tsx) applies it.
//   - The park must too: Landmark.tsx should wrap a mesh with `spin` in a group at `pivot` turned by the angle, the mesh
//     at −pivot inside it, under the landmark's own transform (not yet: Nave Lewis isn't placed).
export interface Spin {
  /** the point it turns about, in the building's frame */
  pivot: [number, number, number]
  /** the axis it turns round (unit) */
  axis: [number, number, number]
  /** radians a second (a turn in 50 s: 2π / 50) */
  rate: number
}

export interface BuildingBuilt {
  /** the parts, drawn as they are; built at the origin (the building's centre), ground at y = 0, north −z, east +x;
   *  a mesh with `spin` turns (the spin contract above); `shadow: false` makes one cast no shadow, real or painted (a
   *  printed sign: kit/sign.ts sets it); left out, the park decides from the geometry (./shadow.ts) */
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material; spin?: Spin; shadow?: boolean }[]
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
