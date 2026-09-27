// PROTOTYPE — the garden trees' contract (/prototype/arboles): ten variant styles, each a file in ./variants/ (a.ts …
// j.ts) exporting a TreeVariant, each building the four trees of Parque Fundidora in its own papercraft way. The chosen
// style becomes the garden's trees, and the park's (simplified from these for distance, turning back into them up close).
import type * as THREE from 'three'

export type TreeKind = 'sabino' | 'encino' | 'anacahuita' | 'paloVerde'
export const KINDS: TreeKind[] = ['sabino', 'encino', 'anacahuita', 'paloVerde']

/** the variant slots (./variants/a.ts … j.ts); here rather than in Arboles.tsx, so that file exports only its component
 * and hot-updates in place (a module exporting other values forces a full page reload on every edit it depends on) */
export const VARIANTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'] as const
export type VariantKey = (typeof VARIANTS)[number]

/** each kind's height in the garden (m, ground to crown top): a tree a gardener (1.7 m) stands under */
export const HEIGHT: Record<TreeKind, number> = { sabino: 9, encino: 6, anacahuita: 4, paloVerde: 5 }

export const KIND_NAMES: Record<TreeKind, string> = {
  sabino: 'Sabino (ahuehuete)',
  encino: 'Encino',
  anacahuita: 'Anacahuita',
  paloVerde: 'Palo verde',
}

/** what a mesh is, for the animations: the trunk (and limbs) stays when the canopy bursts, the canopy (and flowers)
 * shakes, sheds and regrows, the fruit hangs and falls (see ../arboles/motion) */
export type TreePart = 'trunk' | 'canopy' | 'flowers'

export interface TreeBuilt {
  /** the parts, each drawn as it is (no instancing here); built at the origin, trunk base at y = 0. Untagged meshes count
   * as canopy. */
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material; part?: TreePart }[]
  triangles: number
}

export interface TreeVariant {
  /** a short name for the bar: 'Pompones de crepé' */
  name: string
  /** one line: the construction idea */
  blurb: string
  /** builds one kind (called once per kind, cached by the page); keep each under ~1.5 s */
  build: (kind: TreeKind) => TreeBuilt
}
