// PROTOTYPE — the Centro de las Artes, variant L, far away (../../../far.ts): each part's colour, the average of the paper
// L lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening or its pale
// mortar lightening it), so the far version reads as the same two brick naves under their terracotta roofs: the red
// brick, the orange sheets, the dark glass bands, the dark canopy and porch, the white chimney and block, the grey steel
// pylon and water tower, the pale paving.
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
  if (p.kind === 'hall' || p.kind === 'wall') return 'brick'
  if (p.kind === 'canopy') return /aisle/.test(id) ? 'roofLow' : 'roof'
  if (role === 'glass') return /clerestory/.test(id) ? 'clerestory' : 'entrance'
  if (id === 'cda1-entrance-w-canopy' || id === 'cda1-porch-e-box' || p.kind === 'sign' || p.kind === 'flags') return 'dark'
  if (id === 'cda1-block-se') return 'white'
  if (id === 'chimney') return 'chimney'
  if (id === 'tank') return 'tank'
  if (p.kind === 'beam') return 'tankLeg'
  if (id === 'pylon' || id === 'pylon-head') return 'pylon'
  if (id.startsWith('yard-unit')) return 'unit'
  if (id === 'yard-floor') return 'yard'
  if (id === 'sculpture-court-1') return 'gold'
  if (id === 'sculpture-court-2') return 'statue'
  if (id.startsWith('sculpture-') && p.kind === 'box') return 'pink'
  return 'paving'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
