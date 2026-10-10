// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano, variant L, far away (../../../far.ts): each part's colour, the
// average of the paper L lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps
// darkening or its pale mortar lightening it), so the far version reads as the same red-brick range from the garden,
// 1.5 km off: the brick walls and the chimney, the vaults a shade redder, the hall's barrel, the pale flat roofs' blocks
// in their brick, the dark portal glass, the grey cages, the dark pergola, the pale plaza and forecourt, the roof garden.
import * as THREE from 'three'
import type { Paint } from '../../../kit/paint'
import type { Part, Role } from '../../../kit/parts'
import { PAINT, type PaintKey } from './paint'

const mean = new Map<PaintKey, string>()
const a = new THREE.Color()
const b = new THREE.Color()

/** a paper's average colour */
function avg(key: PaintKey) {
  let c = mean.get(key)
  if (!c) {
    const p: Paint = PAINT[key]
    a.set(p.color)
    if (p.alt) a.lerp(b.set(p.alt), p.share ?? 0.5)
    // the gaps between the tiles darken it a little (pale mortar lightens it)
    a.multiplyScalar(Math.min(1.06, 0.94 + 0.06 * (p.gap ?? 1)))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey {
  const id = p.id
  if (p.kind === 'hall') return id === 'nave' ? 'barrel' : id === 'boveda-oeste' ? 'vault' : 'brick'
  if (p.kind === 'slope') return 'lawn'
  if (p.kind === 'canopy') return id.startsWith('pergola') ? 'slat' : 'cage'
  if (role === 'glass') return 'portalGlass'
  if (id === 'gradas') return 'seats'
  if (id === 'jardin-azotea') return 'green'
  if (id === 'plaza-circular') return 'plaza'
  if (id === 'plaza-diamante') return 'concrete'
  if (id === 'estatua-pitcher') return 'stone'
  return 'brick'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
