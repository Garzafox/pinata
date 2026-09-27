// PROTOTYPE — Horno 3, variant M: "Papel recortado y su entorno". The whole blueprint (../blueprint PARTS) in layered
// cut paper, plus F's care for the ground round it:
//   the tower    A's rusty spirit: rust-orange lattices of paper strips on folded rust chords, rust-brown decks with
//                yellow-ish rails, zig-zag folded stairs; the vessels and pipes charcoal folded paper in courses, with
//                rust collars at their bands, flanges and lips (every pipe mitred and landing on something)
//   the hall     E's few greys, clearly apart: a dark backing wrapped in three wide bands of grey card with a faint
//                louvre print and pale ribs, louvred gables up to the ridge, the roof laid in lighter overlapping courses
//   the front    a legible orange "horno³" board, H's fiesta banners with cut diamonds layered on them
//   the ground   the paved plaza's flags, sand paths on kerbs, drifts on the planted green roof, planters with die-cut
//                trees, benches, paper-lantern lamps with papel picado strung between them
// The per-kind builders live in ./m/kinds.ts (one function per blueprint kind, switching on role), the hall family in
// ./m/hall.ts, the ground in ./m/surroundings.ts, the paper and its prints in ./m/sheet.ts and ./m/paper.ts.
import * as THREE from 'three'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS } from '../blueprint'
import { type Ctx, buildPart } from './m/kinds'
import { paperMaterial } from './m/paper'
import { Sheet } from './m/sheet'
import { LANTERNS, surroundings } from './m/surroundings'

function build(): BuildingBuilt {
  const ctx: Ctx = { card: new Sheet(), sheet: new Sheet(), extra: [] }
  // every vertex tagged with its part and role (the landmark effects: the intros and the night)
  PARTS.forEach((p, i) => buildPart(p, i, ctx))
  surroundings(ctx, PARTS)
  const meshes: BuildingBuilt['meshes'] = [
    { geometry: ctx.card.geometry(), material: paperMaterial(THREE.FrontSide, LANTERNS) },
    { geometry: ctx.sheet.geometry(), material: paperMaterial(THREE.DoubleSide, LANTERNS) },
  ]
  let triangles = ctx.card.triangles + ctx.sheet.triangles
  for (const e of ctx.extra) {
    meshes.push({ geometry: e.geometry, material: e.material })
    triangles += e.triangles
  }
  return { meshes, triangles }
}

export default {
  name: 'Papel recortado y su entorno',
  blurb: 'Layered cut paper: A’s rusty tower, E’s grey hall in wide bands, a legible sign and fiesta banners, and the plaza, paths, green roof, trees and lamps round it',
  build,
  // its own paper lanterns light the plaza: no shared lamps among its planters
  fx: { lamps: false },
} satisfies BuildingVariant
