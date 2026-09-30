// PROTOTYPE — Carlos y Adolfo Prieto, variant L, far away (../../../far.ts): each part's colour, the average of the
// paper L lays on most of it (./paint: a paper's colour and its second colour by their share), so the far version reads
// as the same place from the garden: the white school and its cream plinth, the red flat roofs, the pale courtyard and
// hall roofs, the white Déco auditorio, the Explanada's warm paving (its terracotta bands mixed in), the blue water.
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
    // the gaps between the tiles darken it a little
    a.multiplyScalar(0.94 + 0.06 * Math.min(1, p.gap ?? 1))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

/** the Explanada from afar: its paving with a sixth of terracotta (0.5 m bands every 6 m, both ways) */
function plaza() {
  let c = mean.get('plaza')
  if (!c) {
    a.set(avg('paving')).lerp(b.set(avg('band')), 1 / 6)
    c = `#${a.getHexString()}`
    mean.set('plaza', c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey {
  const id = p.id
  if (id.endsWith('-roof')) return 'roofRed'
  if (id === 'school-court-canopy') return 'sheet'
  if (id === 'aud-hall') return 'hallRoof'
  if (id === 'school-plinth') return 'plinth'
  if (id === 'school-portal') return 'fret'
  if (id === 'school-porch-n') return 'roofRed'
  if (id.endsWith('doors')) return 'doors'
  if (id === 'school-landing' || id === 'school-steps') return 'steps'
  if (id === 'school-ramp') return 'ramp'
  if (id.includes('plant')) return 'plant'
  if (id === 'garden-walks') return 'sett'
  if (id.includes('-rim-')) return 'rim'
  if (id === 'obreros-statue') return 'bronze'
  if (id === 'garden-jet') return 'stone'
  if (id.startsWith('aud')) return 'deco'
  if (role === 'glass') return 'window'
  return 'render'
}

/** a part's far colour in L's papers (the water's the paper water's body) */
export const farColor = (p: Part, role: Role) => (p.id === 'plaza' ? plaza() : p.id.startsWith('water-') ? '#4a8597' : avg(key(p, role)))
