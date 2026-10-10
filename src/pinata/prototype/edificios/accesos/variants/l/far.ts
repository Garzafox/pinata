// PROTOTYPE — Accesos del parque, variant L, far away (../../../far.ts): each part's colour, the average of the paper L
// lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening it), so from
// afar each gate reads as up close: the pale green canopy (its ribs mixed in, as the opaque far roof shows them) along
// its white band, the black steel, the rust booth, the black totem; A9's pale roofs, dark slats and pale deck.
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

/** the canopy from afar: its panels, an eighth of black steel (the ribs and braces under them), a shade darker (the
 *  far roof is opaque and darkened like the see-through glass looked over the paving) */
function canopy() {
  let c = mean.get('canopy')
  if (!c) {
    a.set(avg('panels')).lerp(b.set(avg('steel')), 1 / 8).multiplyScalar(0.85)
    c = `#${a.getHexString()}`
    mean.set('canopy', c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey {
  const id = p.id
  if (id.endsWith('-canopy-band')) return 'band'
  if (id.endsWith('-booth')) return 'corten'
  if (id.endsWith('-booth-window')) return 'window'
  if (id.endsWith('-totem') || p.kind === 'sign') return 'board'
  if (id.startsWith('pergola')) return 'slats'
  if (id.endsWith('-roof-n') || id.endsWith('-roof-s')) return 'pale'
  if (id.endsWith('-deck')) return 'deck'
  if (role === 'white') return 'band'
  return 'steel'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => (p.id.endsWith('-canopy-roof') ? canopy() : avg(key(p, role)))
