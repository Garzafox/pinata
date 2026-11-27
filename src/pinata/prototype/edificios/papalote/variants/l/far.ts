// PROTOTYPE — the Papalote Museo del Niño, variant L, far away (../../../far.ts): each part's colour, the average of the
// paper L lays on most of it (./paint: a paper's colour and its second colour by their share), so the far version reads
// as the same place from the garden: the red brick naves under their orange roofs, the lawn, the white rims and walls,
// the sky-grey skylights, the pale paving, the red drum.
import * as THREE from 'three'
import type { Paint } from '../../../kit/paint'
import type { Part, Role } from '../../../kit/parts'
import { LIME, PAINT, type PaintKey } from './paint'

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
    // the gaps between the tiles darken it a little (a pale mortar, over 1, lightens it)
    a.multiplyScalar(0.94 + 0.06 * (p.gap ?? 1))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey {
  switch (p.kind) {
    case 'hall':
      return p.id === 'imax' || p.id === 'museo' ? (role === 'glass' ? 'window' : 'brick') : 'white'
    case 'canopy':
      return 'roof'
    case 'slope':
      return /ramp/.test(p.id) ? 'path' : p.id === 'roof' ? 'lawn' : 'bank'
    case 'deck':
      if (p.id === 'skylight' || p.id === 'skylight-leaf') return 'skyGlass'
      if (p.id.endsWith('-rim')) return role === 'accent' ? 'railing' : 'rimStone'
      if (p.id === 'court-bed') return 'bed'
      if (p.id === 'juegos-plaza') return 'round'
      if (p.id === 'juegos-ring') return 'ring'
      if (p.id === 'path-roof') return 'path'
      if (p.id === 'yard') return 'gravel'
      return 'paving'
    case 'box':
      return p.id.startsWith('channel-') ? 'water' : 'white'
    case 'vessel':
      return p.id === 'juegos' ? 'drum' : p.id === 'juegos-oculus' ? 'bed' : 'concrete'
    case 'pipe':
      return 'red'
    default:
      return 'white'
  }
}

/** a part's far colour in L's papers (the logos their lime) */
export const farColor = (p: Part, role: Role) => (p.kind === 'sign' ? LIME : avg(key(p, role)))
