// PROTOTYPE — Horno 3, variant J: "Maqueta de cartulina". The complete blueprint (../blueprint, every part P1–P9) built
// as a lean card model kit in B's manner: every part a flat piece of printed card with a thin white cut edge and a
// dark keyline, the detail printed rather than modelled (plate seams and rivets, louvres, roof seams, grating, treads,
// windows, the sunflower skylight, the rail wall), and the openwork (lattice girders, railings, bracing, the ladder)
// die-cut from single card panels. Coloured in A's rusty spirit (rust-orange lattices, rust-brown decks, yellow rails,
// charcoal vessels and pipes with rust only at their seams) against E's few greys for the museum hall, with a big
// legible orange "horno³" board and H's fiesta banners at the entrance.
//   ./j/card.ts   the kit: printed card pieces, folded tubes, pipes, members, slabs, die-cut panels
//   ./j/print.ts  the printed-card shader, the die-cut atlas, the sign board
//   ./j/kinds.ts  one builder per blueprint kind, asking a Style for each slot's ink
// This file is only the Style: which ink each role and slot is printed in, and a few decorative extras. Every piece is
// tagged for the landmark effects (the rise / pop-up intros and the night: ../../fx), the sign's face too.
import * as THREE from 'three'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, type Part, checkBlueprint } from '../blueprint'
import { type Ink, JKit, PR, ROW, UP, v3 } from './j/card'
import { type Slot, type Style, buildPart, frameOf, signFace } from './j/kinds'
import { cardMaterial, signMaterial } from './j/print'

// ── the inks ──────────────────────────────────────────────────────────────────────────────────────────────────────

const ink = (color: string, pattern: number, margin = 0.05, param?: number): Ink => ({ color, pattern, margin, param })

const I = {
  // the steel structure: rust-orange lattices, rust-brown decks, yellow rails
  lattice: ink('#b65a2c', PR.RUST, 0),
  // the skip bridge's lattice: the same rust by day; its param (2) whitens its night light (./j/print.ts's NIGHT)
  skip: ink('#b65a2c', PR.RUST, 0, 2),
  latticeDark: ink('#8e4526', PR.RUST, 0),
  member: ink('#97492a', PR.RUST, 0.03),
  deck: ink('#7a4026', PR.GRATE, 0),
  deckRim: ink('#8a4628', PR.RUST, 0.05),
  tread: ink('#a4532b', PR.TREAD, 0.03),
  stairRail: ink('#c2672f', PR.RUST, 0),
  rail: ink('#dcaa3a', PR.RUST, 0),
  hoist: ink('#8f4726', PR.CORR, 0.06),
  hoistRoof: ink('#6b3520', PR.ROOF, 0.06),
  cup: ink('#9a4a27', PR.RUST, 0.03),
  door: ink('#a63b2c', PR.DOOR, 0.05),
  muro: ink('#8b4a2a', PR.RAILS, 0),
  muroCap: ink('#6e3a22', PR.RUST, 0.04),
  // the vessels and pipes: charcoal, rust at the seams and bands
  vessel: ink('#35353b', PR.PLATE, 0.015),
  band: ink('#58331f', PR.RUST, 0),
  pipe: ink('#2e2f34', PR.PIPE, 0.015),
  hole: ink('#141416', PR.PLAIN, 0.05),
  steelDeck: ink('#46474d', PR.GRATE, 0),
  steelRim: ink('#3a3b40', PR.PLAIN, 0.05),
  steelLattice: ink('#3d3e44', PR.RUST, 0),
  // the museum: few greys, a lighter roof
  hallWall: ink('#8a8f97', PR.LOUVRE, 0.12),
  hallGable: ink('#8f949c', PR.LOUVRE, 0.12),
  hallClere: ink('#979ca3', PR.LOUVRE, 0.1, 1),
  hallRoof: ink('#b1b5bb', PR.ROOF, 0.12),
  hearthWall: ink('#7a7f87', PR.LOUVRE, 0.1),
  hearthRoof: ink('#a9adb3', PR.ROOF, 0.1),
  entry: ink('#62666d', PR.ENTRY, 0.08),
  entryRoof: ink('#8d9197', PR.ROOF, 0.08),
  office: ink('#8599a9', PR.OFFICE, 0.08),
  officeRoof: ink('#9ea2a7', PR.PLAIN, 0.08),
  solar: ink('#27406a', PR.SOLAR, 0.05),
  solarSide: ink('#2c2f36', PR.PLAIN, 0.02),
  glass: ink('#7fa3b6', PR.GLASS, 0.05),
  terraceGlass: ink('#6d91a4', PR.GLASS, 0.05),
  glassTop: ink('#3b3e45', PR.PLAIN, 0.05),
  // the ground and the garden
  paving: ink('#cbc4b6', PR.PAVING, 0),
  pavingRim: ink('#b3ac9f', PR.PLAIN, 0.03),
  concrete: ink('#b9b2a5', PR.PLAIN, 0.06),
  plinth: ink('#a9a296', PR.PLAIN, 0.06),
  white: ink('#f1ede5', PR.PLAIN, 0.06),
  canopy: ink('#eeeae1', PR.PLAIN, 0.08),
  sail: ink('#f4f0e6', PR.SAIL, 0.06),
  disc: ink('#8ea8a8', PR.DISC, 0),
  grass: ink('#78ad45', PR.GRASS, 0),
  retaining: ink('#b8b1a3', PR.PLAIN, 0.05),
  rock: ink('#8e8070', PR.STONE, 0.012),
  post: ink('#2f3035', PR.PLAIN, 0.02),
  signBack: ink('#f07a1f', PR.PLAIN, 0.05),
  signEdge: ink('#f1ece2', PR.EDGE, 0),
  track: ink('#6a3a22', PR.TRACK, 0.04),
  // the plaza's furniture: black slatted pergolas, the brick-edged stepped planter
  pergola: ink('#2a2b30', PR.CORR, 0.03),
  brick: ink('#a24a30', PR.PLAIN, 0.04),
} satisfies Record<string, Ink>

/** H's fiesta banners */
const BANNERS = ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0', '#9a5ccf', '#27b0b3']

/** which ink each slot of each part is printed in: by role, then a few parts by name */
function inkOf(p: Part, slot: Slot): Ink {
  // parts with their own look
  if (p.id === 'entrance') return slot === 'roof' ? I.entryRoof : I.entry
  if (p.id === 'office') return slot === 'roof' ? I.officeRoof : I.office
  if (p.id === 'office-solar') return slot === 'roof' ? I.solar : I.solarSide
  if (p.id === 'terrace-room') return slot === 'roof' ? I.glassTop : I.terraceGlass
  if (p.id === 'hoist-house' || p.id === 'stair-tower-hut') return slot === 'roof' ? I.hoistRoof : I.hoist
  if (p.id.startsWith('gas-door')) return slot === 'roof' ? I.member : I.door
  if (p.id === 'gas-plinth') return I.plinth
  if (p.id.startsWith('pergola')) return slot === 'post' ? I.post : I.pergola
  if (p.id.startsWith('planter')) return p.role === 'green' ? I.grass : I.brick
  if (p.kind === 'flags') return slot === 'post' ? I.post : ink(BANNERS[Number(p.id.split('-').pop()) % BANNERS.length] ?? BANNERS[0]!, PR.BANNER, 0.04)
  if (p.kind === 'sign') return slot === 'body' ? I.signBack : I.signEdge
  if (p.kind === 'stair') return slot === 'tread' ? I.tread : I.stairRail
  if (p.kind === 'deck' && slot === 'rail') return p.railRole === 'accent' ? I.rail : I.stairRail
  switch (p.role) {
    case 'rust':
      if (p.kind === 'truss') return p.id === 'skip-bridge' ? I.skip : p.id.startsWith('frame-girder') || p.id.includes('-arm') ? I.latticeDark : I.lattice
      if (p.kind === 'deck') return slot === 'rim' ? I.deckRim : I.deck
      if (p.kind === 'vessel') return slot === 'cap' ? I.hole : slot === 'band' ? I.band : I.cup
      if (p.kind === 'wall') return slot === 'body' ? I.muro : I.muroCap
      return I.member
    case 'steel':
      if (p.kind === 'vessel') return slot === 'cap' ? I.hole : slot === 'band' ? I.band : I.vessel
      if (p.kind === 'pipe') return slot === 'cap' ? I.pipe : I.pipe
      if (p.kind === 'deck') return slot === 'rim' ? I.steelRim : I.steelDeck
      if (p.kind === 'truss') return I.steelLattice
      return I.vessel
    case 'grey':
      if (p.kind === 'hall') return slot === 'roof' ? I.hallRoof : slot === 'clere' ? I.hallClere : slot === 'gable' ? I.hallGable : I.hallWall
      return slot === 'roof' ? I.hearthRoof : I.hearthWall
    case 'bluegrey':
      return I.office
    case 'glass':
      return I.glass
    case 'concrete':
      if (p.kind === 'deck') return slot === 'rim' ? I.pavingRim : I.paving
      if (p.kind === 'rock') return I.rock
      return I.concrete
    case 'white':
      if (p.kind === 'disc') return slot === 'glass' ? I.disc : I.white
      if (p.kind === 'canopy') return slot === 'post' ? I.post : p.thick > 0.1 ? I.canopy : I.sail
      return I.white
    case 'green':
      return slot === 'edge' ? I.retaining : I.grass
    case 'accent':
      return I.rail
  }
}

function sidesOf(p: Part) {
  if (p.kind === 'pipe') return p.r >= 1.2 ? 12 : p.r >= 0.8 ? 10 : 8
  if (p.kind !== 'vessel') return 8
  if (p.id === 'shell') return 16
  if (p.id.startsWith('stove') || p.id === 'dust-catcher' || p.id === 'drum') return 14
  if (p.id.startsWith('cup')) return 8
  return p.sides ?? 10
}

// ── decorative extras: the skip track, the tall stack's ladder, bunting from the entrance to the sail ──────────────

function extra(k: JKit, p: Part) {
  if (p.id === 'skip-bridge' && p.kind === 'truss') {
    const from = v3(...p.from)
    const to = v3(...p.to)
    const { w, d } = frameOf(from, to)
    const up = d.y > 0 ? d : d.clone().negate()
    const top = up.clone().multiplyScalar(p.depth / 2 + 0.03)
    const half = w.clone().multiplyScalar(0.95)
    const q = [from.clone().add(top).sub(half), to.clone().add(top).sub(half), to.clone().add(top).add(half), from.clone().add(top).add(half)]
    const L = from.distanceTo(to)
    k.face(q, [[0, 0], [L, 0], [L, 1.9], [0, 1.9]], I.track, { facing: up })
  }
  if (p.id === 'stack-tall' && p.kind === 'vessel') {
    // a ladder up its south side, from the ground to under the ring platform, on stand-off brackets
    const c = v3(...p.at)
    const n = v3(0, 0, 1)
    const t = v3(1, 0, 0)
    const off = 2.0
    const y0 = 0.1
    const y1 = 69.7
    const at = (y: number, s: number) => c.clone().addScaledVector(n, off).addScaledVector(t, s * 0.3).setY(y)
    k.cut(at(y0, -1), at(y1, -1), at(y1, 1), at(y0, 1), ROW.LADDER, 0.35, I.post)
    for (let y = 8; y < y1; y += 10) {
      for (const s of [-1, 1]) {
        const a = at(y, s)
        k.member(a.clone().addScaledVector(n, -0.6), a, t, UP, 0.08, 0.08, I.post, { caps: false })
      }
    }
  }
  if (p.kind === 'flags') {
    // a string of pennants from the entrance's south-east corner to the sail's north-west post
    const a = v3(-19.05, 7.7, 37.05)
    const b = v3(-1, 6.45, 36.5)
    const sag = (s: number) => a.clone().lerp(b, s).setY(a.y + (b.y - a.y) * s - 1.6 * Math.sin(Math.PI * s))
    const N = 14
    for (let i = 0; i < N; i++) k.strip(sag(i / N), sag((i + 1) / N), 0.05, v3(0, 0, 1), I.post)
    for (let i = 1; i < N; i++) {
      const s0 = sag((i - 0.35) / N)
      const s1 = sag((i + 0.35) / N)
      const tip = s0.clone().lerp(s1, 0.5).setY(Math.min(s0.y, s1.y) - 0.75)
      k.face([s0, s1, tip], [[0, 0.75], [0.9, 0.75], [0.45, 0]], ink(BANNERS[i % BANNERS.length]!, PR.PLAIN, 0.03), { facing: v3(0, 0, 1) })
    }
  }
}

const STYLE: Style = { ink: inkOf, sides: sidesOf, extra }

// ── build ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function build(): BuildingBuilt {
  if (import.meta.env?.DEV) for (const problem of checkBlueprint(PARTS)) console.warn(`[horno3 J] blueprint: ${problem}`)
  // one kit per big group, so each mesh stays a sensible size for culling
  const kits = new Map<string, JKit>()
  const kitOf = (p: Part) => {
    const key = p.group === 'P6' || p.group === 'P7' || p.group === 'P8' ? 'ground' : 'steel'
    let k = kits.get(key)
    if (!k) kits.set(key, (k = new JKit()))
    return k
  }
  PARTS.forEach((p, i) => buildPart(kitOf(p), p, i, STYLE))
  const material = cardMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const k of kits.values()) {
    meshes.push({ geometry: k.geometry(), material })
    triangles += k.triangles
  }
  const signAt = PARTS.findIndex((p) => p.kind === 'sign')
  const sign = PARTS[signAt]
  if (sign?.kind === 'sign') {
    meshes.push({ geometry: signFace(sign, signAt), material: signMaterial() as THREE.Material })
    triangles += 2
  }
  return { meshes, triangles }
}

export default {
  name: 'Maqueta de cartulina',
  blurb: 'a lean printed-card kit: rust lattices die-cut from flat card, charcoal folded tubes, a grey louvred hall, the orange horno³ board',
  build,
} satisfies BuildingVariant
