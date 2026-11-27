// PROTOTYPE — the Grúa Portal, variant L, far away (../../../far.ts): each part's colour, the average of the paper L lays
// on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening it), so the far
// version reads as the same rust crane on its pale plaza: the rust lattices and knees, the grating's rust-brown, the
// charcoal trucks and trolley, the cab's rust, the stair's lighter rust, the concrete pads, wall and bench.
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
  if (role === 'accent') return 'rail'
  if (id === 'plaza') return 'paving'
  if (id === 'east-bench') return 'coping'
  if (p.kind === 'wall' || id.startsWith('pad-')) return 'concrete'
  if (id.startsWith('truck-') || id === 'trolley') return 'steel'
  if (id === 'cab') return 'hut'
  if (p.kind === 'deck') return 'grating'
  if (p.kind === 'stair') return 'stair'
  if (id === 'stair-ladder') return 'rail'
  return 'rust'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
