// PROTOTYPE — Horno 3, variant K: "Cartón pintado". Round 1's C (cartonería) without its spots: the whole complex as a
// hand-made model of card and pasted paper, painted with a soft brush in flat matte colours. The steel frame, decks,
// stairs and trusses are rust-orange and rust-brown card with ochre railings (A's rusty tower); the furnace shell,
// stoves, stacks, dust catcher and pipes are dark charcoal card with rust-brown bands and seam stains; the museum hall,
// hearth house and entrance are grey louvred card in a few big panels of E's greys under a lighter roof, so the hall
// never reads as part of the tower. The orange "horno³" board and H's pennants hang at the entrance. Every part of the
// blueprint (../blueprint PARTS) goes through the per-kind styler (./k/kinds.ts STYLE), then the whole model is pressed
// gently by hand (./k/card.ts wobble) and painted with one cardboard material (./k/paint.ts). Every vertex is tagged
// with its part and role for the landmark effects (the rise, the pop-up, the night: ../../fx), decorations (ladders,
// ledges, pennant rods, railings) with the part they're cut for; the paint lights its own panes at night.
import type * as THREE from 'three'
import { tagPart } from '../../fx/tag'
import { type BuildingBuilt, type BuildingVariant } from '../../types'
import { PARTS, ROLES, type Role } from '../blueprint'
import { Card, wobble } from './k/card'
import { type Out, style } from './k/kinds'
import { cartonPintadoMaterial } from './k/paint'

function build(): BuildingBuilt {
  const cards = new Map<Role, Card>()
  // the part being cut: every card handed out tags what's cut on it with it (the landmark effects, ../../fx/tag.ts)
  let part = -1
  const out: Out = {
    card: (role) => {
      let c = cards.get(role)
      if (!c) cards.set(role, (c = new Card(ROLES.indexOf(role))))
      c.part = part
      return c
    },
    extra: [],
  }
  PARTS.forEach((p, i) => {
    part = i
    const had = out.extra.length
    style(p, out)
    // the few meshes with their own material (the sign board) take the part and its role
    for (const m of out.extra.slice(had)) tagPart(m.geometry, i, ROLES.indexOf(p.role))
  })

  const material = cartonPintadoMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const role of ROLES) {
    const c = cards.get(role)
    if (!c) continue
    triangles += c.triangles
    meshes.push({ geometry: wobble(c.geometry(), 0.3), material })
  }
  for (const m of out.extra) {
    triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3
    meshes.push({ geometry: wobble(m.geometry as THREE.BufferGeometry, 0.3), material: m.material })
  }
  return { meshes, triangles }
}

export default {
  name: 'Cartón pintado',
  blurb: 'a hand-made card model painted with a soft brush: rust-card steelwork, charcoal-card vessels, a grey louvred hall',
  build,
} satisfies BuildingVariant
