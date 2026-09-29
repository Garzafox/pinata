// PROTOTYPE — Horno 3, variant L, far away (../../../far.ts): each part's colour, the average of the paper L lays on it
// (./paint: a paper's colour and its second colour by their share), chosen the way ./kinds does, so the far version
// reads as the same building from the garden: rust-orange members, rust-brown decks, charcoal vessels and pipes, the
// museum's greys, the blue-grey office, the pale paving.
import * as THREE from 'three'
import type { Part, Role } from '../../../kit/parts'
import { PAINT, type Paint, type PaintKey } from './paint'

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
  const member = p.kind === 'truss' || p.kind === 'beam'
  switch (role) {
    case 'rust':
      if (p.kind === 'deck') return 'deck'
      if (p.kind === 'hall' || p.kind === 'box') return 'hut'
      if (p.kind === 'wall') return 'muro'
      return 'rust'
    case 'steel':
      if (p.kind === 'deck') return 'deckSteel'
      if (member) return 'steelFrame'
      if (p.id === 'shell') return 'shell'
      if (p.id === 'entrance') return 'entrance'
      return 'steel'
    case 'grey':
      if (p.kind === 'vessel') return 'gable'
      return 'hallHigh'
    case 'bluegrey':
      return 'office'
    case 'glass':
      return p.id === 'office-solar' ? 'solar' : 'glass'
    case 'concrete':
      return p.kind === 'deck' ? 'paving' : 'concrete'
    case 'white':
      return 'white'
    case 'green':
      return 'green'
    case 'accent':
      return 'rail'
  }
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
