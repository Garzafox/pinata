// PROTOTYPE — the Auditorio Banamex, variant L, far away (../../../far.ts): each part's colour, the average of the paper L
// lays on most of it (./paint: a paper's colour and its second colour by their share), so the far version reads as the
// same building from the garden: the light grey fan and its paler roof, the cream wings, the pale fins, the beige stage
// house, the dark glass, the paving and the grass.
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
  if (p.id === 'rim') return 'skirt'
  if (p.id === 'drum') return 'drum'
  if (p.id === 'roof') return 'roof'
  if (p.kind === 'vault') return role === 'white' ? 'fascia' : role === 'grey' ? 'endWall' : 'shell'
  if (p.id.startsWith('fin-') || p.id.startsWith('side-')) return 'concrete'
  if (p.id.startsWith('entrance')) return role === 'glass' ? 'glass' : 'entrance'
  if (p.id === 'stage') return 'stage'
  if (p.id === 'stage-frieze') return 'frieze'
  if (p.id.startsWith('band-')) return 'band'
  if (p.id.startsWith('bed-')) return 'green'
  if (p.kind === 'canopy') return 'sail'
  return 'paving'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
