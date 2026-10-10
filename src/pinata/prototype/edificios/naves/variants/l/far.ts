// PROTOTYPE — the Naves Generadores, Mitsubishi y Sopladores, variant L, far away (../../../far.ts): each part's colour,
// the average of the paper L lays on most of it (./paint: a paper's colour and its second colour by their share, its
// gaps darkening or its pale mortar lightening it), so the far version reads as the same place: the brick naves (the
// far shed is one colour a part, so a hall's is its brick and its roof sheets mixed, as they're seen from the paths and
// from above), the aisles' brick and grey roofs, the cream parapets' brick, the charcoal ducts and cyclone, the rust
// platform, the Explanada's paving with its slate squares mixed in, the lawns, the green fence, the asphalt, the beige
// back-of-house under its pale roofs.
import * as THREE from 'three'
import type { Paint } from '../../../kit/paint'
import type { Part, Role } from '../../../kit/parts'
import { PAINT, type PaintKey } from './paint'

const mean = new Map<string, string>()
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

/** two papers' averages mixed, t of the second */
function mix(k0: PaintKey, k1: PaintKey, t: number) {
  const key = `${k0}+${k1}@${t}`
  let c = mean.get(key)
  if (!c) {
    a.set(avg(k0)).lerp(b.set(avg(k1)), t)
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

function color(p: Part, role: Role): string {
  const id = p.id
  if (id === 'gen-hall') return mix('genBrick', 'roofRed', 0.5)
  if (id === 'mit-hall') return mix('mitBrick', 'roofTan', 0.45)
  if (id === 'sop-hall') return mix('brick', 'roofRed', 0.45)
  if (id === 'gen-aisle-n' || id === 'gen-aisle-s') return mix('genBrick', 'roofFlat', 0.35)
  if (id.startsWith('mit-parapet-')) return mix('mitBrick', 'cream', 0.15)
  if (id.startsWith('mit-oculus-')) return avg('cream')
  if (id === 'mit-door-s') return avg('door')
  if (id === 'mit-door-e' || id.startsWith('sop-door-')) return avg('steelDoor')
  if (id === 'gen-core') return avg('render')
  if (id.startsWith('gen-plant')) return avg('plant')
  if (id.startsWith('sop-duct-') && p.kind === 'pipe') return avg('duct')
  if (id === 'sop-cyclone') return avg('shell')
  if (id === 'sop-platform') return role === 'accent' ? avg('rail') : avg('deck')
  if (id === 'explanada') return mix('paving', 'slate', 0.04)
  if (id.startsWith('lawn-')) return avg('lawn')
  if (p.kind === 'wall') return avg('fence')
  if (id === 'yard-n' || id === 'yard-s') return avg('asphalt')
  if (id === 'b759-canopy') return role === 'steel' ? avg('post') : mix('stripeA', 'stripeB', 0.5)
  if (id.startsWith('b7')) return mix('stucco', 'roofB', 0.3)
  if (role === 'glass') return avg('window')
  return avg('concrete')
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => color(p, role)
