// PROTOTYPE — the landmark effects' one requirement of a variant: every vertex says which part it belongs to and what
// it's made of. Call `tagPart(geometry, partIndex, roleIndex)` on each piece before merging:
//   aPart  the part's index in the building's PARTS (decorations belong to the part they sit on)
//   aRole  the index of the piece's material role in ROLES ('rust', 'steel', … 'accent': a rail on a rust deck is 'accent')
// That's all: the stage (../Edificios.tsx) derives the assembly schedule and the night lighting from PARTS and these
// attributes, and patches the materials (./patch.ts). A mesh without them renders as before (hidden during an intro).
import * as THREE from 'three'

export const FX_PART = 'aPart'
export const FX_ROLE = 'aRole'

/** tags every vertex of `geometry` (indexed or not) with a part and a role index; returns the geometry */
export function tagPart(geometry: THREE.BufferGeometry, part: number, role: number) {
  const n = geometry.attributes.position!.count
  geometry.setAttribute(FX_PART, new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1))
  geometry.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(new Float32Array(n).fill(role), 1))
  return geometry
}

/** for builders that write their own flat arrays (a Sheet, a Card, a Kit): push these once per vertex, then
 *  `geometry.setAttribute(FX_PART, new THREE.Float32BufferAttribute(parts, 1))` and the same for FX_ROLE */
export function pushTag(parts: number[], roles: number[], part: number, role: number, vertices: number) {
  for (let i = 0; i < vertices; i++) {
    parts.push(part)
    roles.push(role)
  }
}

export function hasFx(geometry: THREE.BufferGeometry) {
  return !!geometry.attributes[FX_PART]
}
