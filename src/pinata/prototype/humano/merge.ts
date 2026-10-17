// PROTOTYPE — merging skinned pieces by key, for the Vestidor (../vestidor/build.ts): a module of its own, so the
// Vestidor's bake key (scripts/pinata-bake-plugin.ts hashes the import graph of a builder) doesn't cover
// ../gente/gente.ts and every character it builds. gente.ts still carries its own copy until another session's edits in
// it land; then it imports mergedByKey from here and drops it. Node-safe.
import * as THREE from 'three'
import type { Piece } from './body'

/**
 * One piece per material: the stage draws each piece as its own mesh, so the pieces sharing a key (both arms' skin,
 * the two eyes, a hat's parts) are merged into one geometry: the same pixels in 40% fewer draw calls. Every piece is
 * skinned to the same skeleton, so their skin attributes merge as they are; an attribute only some of them carry
 * (uv, which no gente material reads) is dropped.
 */
export function mergedByKey(pieces: Piece[]): Piece[] {
  const byKey = new Map<string, THREE.BufferGeometry[]>()
  for (const p of pieces) byKey.set(p.key, [...(byKey.get(p.key) ?? []), p.geo])
  return [...byKey].map(([key, geos]) => ({ key, geo: geos.length === 1 ? geos[0]! : mergeSkinned(geos) }))
}

function mergeSkinned(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = Object.keys(geos[0]!.attributes).filter((n) => geos.every((g) => g.attributes[n]))
  const out = new THREE.BufferGeometry()
  for (const n of names) {
    const first = geos[0]!.attributes[n] as THREE.BufferAttribute
    const Arr = first.array.constructor as new (len: number) => THREE.TypedArray
    const arr = new Arr(geos.reduce((s, g) => s + (g.attributes[n] as THREE.BufferAttribute).array.length, 0))
    let at = 0
    for (const g of geos) {
      const a = (g.attributes[n] as THREE.BufferAttribute).array
      arr.set(a, at)
      at += a.length
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, first.itemSize, first.normalized))
  }
  const idx: number[] = []
  let base = 0
  for (const g of geos) {
    const count = (g.attributes.position as THREE.BufferAttribute).count
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i))
    else for (let i = 0; i < count; i++) idx.push(base + i)
    base += count
  }
  out.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  for (const g of geos) g.dispose()
  return out
}
