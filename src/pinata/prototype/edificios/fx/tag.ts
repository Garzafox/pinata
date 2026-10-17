// PROTOTYPE — the landmark effects' one requirement of a variant: every vertex says which part it belongs to and what
// it's made of. Call `tagPart(geometry, partIndex, roleIndex)` on each piece before merging:
//   aPart  the part's index in the building's PARTS (decorations belong to the part they sit on)
//   aRole  the index of the piece's material role in ROLES ('rust', 'steel', … 'accent': a rail on a rust deck is 'accent')
// Both are Int16 (not Float32: half the bytes a vertex, and the shader's `attribute float` still gets the exact integer),
// and SIGNED: −1 is a live value, "no part" (a Sheet's vertices laid before any `tag`). Every builder writes this one
// type: mergeGeometries refuses attributes whose array types differ, and returns null.
// That's all: the stage (../Edificios.tsx) derives the assembly schedule and the night lighting from PARTS and these
// attributes, and patches the materials (./patch.ts). A mesh without them renders as before (hidden during an intro).
import * as THREE from 'three'

export const FX_PART = 'aPart'
export const FX_ROLE = 'aRole'

/** the largest part or role index an Int16 tag holds */
export const TAG_MAX = 32767

/** `n` as a tag value: throws on one an Int16 would wrap (a building with 32768 parts); −1 is "no part" */
export function checkTag(n: number) {
  if (!Number.isInteger(n) || n < -1 || n > TAG_MAX) throw new RangeError(`fx tag ${n} doesn't fit an Int16 (−1 … ${TAG_MAX})`)
  return n
}

/** a tag attribute (FX_PART / FX_ROLE) over flat values, one a vertex: an Int16Array is used as it is */
export function tagAttribute(values: ArrayLike<number>) {
  return new THREE.BufferAttribute(values instanceof Int16Array ? values : Int16Array.from(values), 1)
}

/** tags every vertex of `geometry` (indexed or not) with a part and a role index; returns the geometry */
export function tagPart(geometry: THREE.BufferGeometry, part: number, role: number) {
  const n = geometry.attributes.position!.count
  geometry.setAttribute(FX_PART, tagAttribute(new Int16Array(n).fill(checkTag(part))))
  geometry.setAttribute(FX_ROLE, tagAttribute(new Int16Array(n).fill(checkTag(role))))
  return geometry
}

/** for builders that write their own flat arrays (a Sheet, a Card, a Kit): push these once per vertex, then
 *  `geometry.setAttribute(FX_PART, tagAttribute(parts))` and the same for FX_ROLE (Int16, like `tagPart`'s) */
export function pushTag(parts: number[], roles: number[], part: number, role: number, vertices: number) {
  checkTag(part)
  checkTag(role)
  for (let i = 0; i < vertices; i++) {
    parts.push(part)
    roles.push(role)
  }
}

export function hasFx(geometry: THREE.BufferGeometry) {
  return !!geometry.attributes[FX_PART]
}
