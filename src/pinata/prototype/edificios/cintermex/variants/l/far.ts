// PROTOTYPE — Cintermex, variant L, far away (../../../far.ts): each part's colour, the average of the paper L lays on
// it (./paint: a paper's colour and its second colour by their share), chosen the way ./kinds does, so the far version
// reads as the same place from the garden: the white-grey blocks, the halls' dark north face, the striped Arcada as its
// white, the red portal, the mirror glass, the hotel's maroon bands and teal wings, the pale plazas and dark lots.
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
  const id = p.id
  if (role === 'glass') {
    if (id.startsWith('water')) return 'paving'
    if (id === 'tower' || id === 'skybridge-tube') return 'ribbon'
    if (id === 'lobby-east') return 'greenGlass'
    if (id.startsWith('front-glass')) return 'blackGlass'
    if (id === 'portal-glass' || id === 'arcada-glass-w') return 'blueGlass'
    return 'darkGlass'
  }
  if (id === 'halls') return 'hallsNorth'
  if (id === 'front-west') return 'silver'
  if (id === 'arcada' || id === 'arcada-apse') return 'stripeWhite'
  if (id === 'parking-e5') return 'concrete'
  if (id === 'granite' || id === 'podium-east' || id === 'stair-east') return 'granite'
  if (id.startsWith('band-')) return 'maroon'
  if (id.startsWith('wing')) return 'teal'
  if (id === 'stone-wedge') return 'stone'
  if (id.startsWith('lot') || id.startsWith('yard')) return 'asphalt'
  if (id.startsWith('balcony') || id === 'grille') return 'yellow'
  if (id.startsWith('fence')) return 'picket'
  switch (role) {
    case 'accent':
      return 'red'
    case 'rust':
      return id.endsWith('-rim') ? 'ochre' : 'rust'
    case 'steel':
      return 'steel'
    case 'grey':
      return 'panelGrey'
    case 'bluegrey':
      return 'teal'
    case 'concrete':
      return id.startsWith('plaza') || id.startsWith('court') || id.startsWith('apron') || id.startsWith('terrace') || id.startsWith('steps') ? 'paving' : 'concrete'
    case 'green':
      return 'flagGreen'
    case 'white':
      return 'panel'
  }
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
