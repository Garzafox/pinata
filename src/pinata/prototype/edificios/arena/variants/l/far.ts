// PROTOTYPE — Arena Monterrey, variant L, far away (../../../far.ts): each part's colour, the average of the paper L lays
// on it (./paint: a paper's colour and its second colour by their share), chosen the way ./kinds does, so the far
// version reads as the same building from the garden: the pale vault and its white arches, the blue mirror glass, the
// black pylon, the pale paving and the asphalt lots.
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
    // the gaps between the tiles darken it a little
    a.multiplyScalar(0.94 + 0.06 * (p.gap ?? 1))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey {
  switch (role) {
    case 'grey':
      return 'shell'
    case 'glass':
      return 'mirrorMid'
    case 'steel':
      return p.kind === 'canopy' ? 'post' : 'black'
    case 'bluegrey':
      return 'blue'
    case 'concrete':
      return p.id.startsWith('lot') ? 'asphalt' : 'paving'
    case 'rust':
      return p.id === 'rose' ? 'roseBase' : 'redPave'
    case 'green':
      return 'green'
    case 'white':
    case 'accent':
      return p.kind === 'vault' ? 'fascia' : 'white'
  }
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
