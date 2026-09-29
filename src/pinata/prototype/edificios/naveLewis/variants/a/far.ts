// PROTOTYPE — Nave Lewis, variant A, far away (../../../far.ts): each part's colour, the average of the paper A lays on
// it (./paint: a paper's colour and its second colour by their share, darkened a little by its gaps), chosen the way
// ./kinds does, so the far version reads as the same building from the garden: the terracotta roofs and their white
// fascia, the pale grey walls over the dark glass, the bronze crowns, the silver Domo and tubes, the teal water, the
// white pillars, the pale paving and the lawns. (Horno 3 L's far.ts is the model.)
import * as THREE from 'three'
import type { Part, Role } from '../../../kit/parts'
import { PAINT, type Paint, type PaintKey } from './paint'

/** what isn't paper: the mirror-steel foil (the Domo, its tubes, the globe's continents) and the kit's water */
const SILVER = '#c9d0d6'
const WATER = '#2c6556'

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
    // the gaps between the tiles darken it a little (a gap over 1 is pale mortar: no darker)
    a.multiplyScalar(0.94 + 0.06 * Math.min(p.gap ?? 1, 1))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey | string {
  const id = p.id
  if (id === 'domo' || id.startsWith('tube-lower') || id.startsWith('tube-upper') || id.startsWith('globe-continent')) return SILVER
  if (id.startsWith('water-')) return WATER
  switch (p.kind) {
    case 'canopy':
      if (role === 'white') return 'white'
      if (id.startsWith('aisle-roof') || id.startsWith('porch-roof')) return 'roofLow'
      return role === 'glass' ? 'glass' : 'roof'
    case 'hall':
      if (id === 'annex') return 'brick'
      return role === 'glass' ? 'glass' : 'wall'
    case 'truss':
      return 'bronze'
    case 'sign':
      return 'signBack'
    case 'flags':
      return 'banner'
    case 'slope':
      return 'ramp'
    case 'deck':
      if (id.startsWith('lawn')) return 'grass'
      if (id.startsWith('paving-red')) return 'redPave'
      if (id === 'fountain-platform') return 'platform'
      if (id === 'fountain-tiles') return 'azulejo'
      return 'paving'
    case 'wall':
      if (id.startsWith('fountain-tiles-')) return 'navy'
      return 'rim'
    case 'rock':
      return 'hedge'
    case 'beam':
      return 'bronze'
    default:
      break
  }
  if (id === 'stone-disc') return 'disc'
  if (id.startsWith('totem')) return 'corten'
  if (id.startsWith('pillar-')) return 'stone'
  if (id.startsWith('bench-')) return 'granite'
  if (id.startsWith('annex-door')) return 'door'
  if (id.startsWith('topiary')) return 'topiary'
  if (id.startsWith('clerestory')) return 'glassHigh'
  switch (role) {
    case 'rust':
      return p.kind === 'box' ? 'roof' : 'corten'
    case 'glass':
      return 'glass'
    case 'white':
      return 'pot'
    case 'green':
      return 'hedge'
    case 'steel':
      return 'steel'
    case 'concrete':
      return 'paving'
    case 'accent':
      return 'door'
    default:
      return 'wall'
  }
}

/** a part's far colour in A's papers */
export function farColor(p: Part, role: Role) {
  const k = key(p, role)
  return k.startsWith('#') ? k : avg(k as PaintKey)
}
