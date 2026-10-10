// PROTOTYPE — Niños CONARTE y Muscera, variant L, far away (../../../far.ts): each part's colour, the average of the paper
// L lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening or its pale
// mortar lightening it), so the far version reads as the same pair beside the Centro de las Artes and the Papalote: the
// pale grey nave under its terracotta roof, the dark clerestory monitor, the yellow entrance and louvres, the white annex,
// the Muscera's cream block on its grey roof, the dark portal, the red awning, the pale paving.
import * as THREE from 'three'
import type { Paint } from '../../../kit/paint'
import type { Part, Role } from '../../../kit/parts'
import { INK, PAINT, type PaintKey } from './paint'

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
  switch (p.kind) {
    case 'hall':
      return id === 'ninos' ? (role === 'glass' ? 'window' : 'brick') : id === 'ninos-monitor' ? 'clerestory' : 'render'
    case 'canopy':
      return id === 'muscera-awning' ? 'awning' : 'roof'
    case 'beam':
      return 'moulding'
    case 'deck':
      return id === 'muscera-roof' ? 'membrane' : 'paving'
    case 'box':
      if (id === 'ninos-entrance') return 'entrance'
      if (id === 'ninos-entrance-frame' || id.startsWith('louvre-')) return 'yellow'
      if (id === 'ninos-hedge') return 'hedge'
      if (id === 'muscera-cornice') return 'cornice'
      if (id === 'muscera-portal') return 'portal'
      if (id === 'muscera-units') return 'unit'
      return 'stucco'
    default:
      return 'brick'
  }
}

/** a part's far colour in L's papers (the signs their ink) */
export const farColor = (p: Part, role: Role) => (p.kind === 'sign' ? (p.id === 'muscera-sign' ? INK.muscera : INK.ninos) : avg(key(p, role)))
