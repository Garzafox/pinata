// PROTOTYPE — the Pista de Hielo, variant L, far away (../../../far.ts): each part's colour, the average of the paper L
// lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening or its pale
// joints lightening it), so the far version reads as the same hall from the garden: the long cream box (its red girts
// mixed in), the red frame and frieze, the pale roof, the cream penthouses, the grey duct, the cream range with its dark
// doors and its blue awnings, the white boards (the east one blue), the brown motor, the pale paving.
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
    // the gaps between the tiles darken it a little (pale joints lighten it)
    a.multiplyScalar(Math.min(1.04, 0.94 + 0.06 * (p.gap ?? 1)))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

/** a mix of two papers' averages, `t` of the second (cached by name) */
function mix(name: string, k0: PaintKey, k1: PaintKey, t: number) {
  let c = mean.get(name)
  if (!c) {
    a.set(avg(k0)).lerp(b.set(avg(k1)), t)
    c = `#${a.getHexString()}`
    mean.set(name, c)
  }
  return c
}

function color(p: Part, role: Role): string {
  const id = p.id
  // the hall's walls: the panels with their two girts and the plinth (about 6% red)
  if (id === 'hall') return mix('hall', 'panels', 'frame', 0.06)
  // the frieze: its salmon infill with the members over about a third of it
  if (id === 'hall-frieze') return mix('frieze', 'frieze', 'frame', 0.35)
  if (id.startsWith('hall-parapet') || p.kind === 'beam') return avg('frame')
  if (id === 'hall-roof') return avg('roof')
  if (id.startsWith('penthouse')) return avg('pent')
  if (p.kind === 'pipe' || id.startsWith('roof-')) return avg('steel')
  if (id === 'entry-doors' || role === 'glass') return avg('window')
  if (p.kind === 'canopy') return mix('awning', 'awningBlue', 'awningWhite', 0.5)
  if (p.kind === 'sign') return id === 'sign-east' ? avg('boardBlue') : avg('board')
  if (id === 'motor') return avg('motor')
  if (id === 'motor-plinth') return avg('concrete')
  if (id === 'apron') return avg('paving')
  return avg('block')
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => color(p, role)
