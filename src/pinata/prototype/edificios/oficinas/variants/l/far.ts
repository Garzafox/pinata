// PROTOTYPE — Oficinas Generales y Parque Acero, variant L, far away (../../../far.ts): each part's colour, the average of
// the paper L lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening it
// or its pale frames lightening it), so the far version reads as the same place from the garden: the long white
// offices (their window bands mixed in) under the solar arrays' dark blue, the grey stands, the green field wall, the
// roof's pale top, the red steel and masts, the grey lamp frames.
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
    a.multiplyScalar(Math.min(1.06, 0.94 + 0.06 * (p.gap ?? 1)))
    c = `#${a.getHexString()}`
    mean.set(key, c)
  }
  return c
}

/** the offices' walls from afar: the render with its two window bands (about a third of the wall's height) */
function offices() {
  let c = mean.get('offices')
  if (!c) {
    a.set(avg('render')).lerp(b.set(avg('window')), 0.3)
    c = `#${a.getHexString()}`
    mean.set('offices', c)
  }
  return c
}

/** the first-base arm's roof from afar: 16 m of cream, 22 m of grey */
function roofW() {
  let c = mean.get('roofW')
  if (!c) {
    a.set(avg('roofTop')).lerp(b.set(avg('roofGrey')), 22 / 38)
    c = `#${a.getHexString()}`
    mean.set('roofW', c)
  }
  return c
}

function key(p: Part, role: Role): PaintKey | null {
  const id = p.id
  if (id.endsWith('-solar')) return 'solar'
  if (id.endsWith('-roof')) return 'membrane'
  if (id.startsWith('office')) return null
  if (id.startsWith('stands-field-wall') || id.startsWith('stands-dugout')) return 'green'
  if (id.startsWith('stands-seats')) return 'tread'
  if (p.kind === 'canopy') return 'roofTop'
  if (p.kind === 'beam') return 'red'
  if (id.endsWith('-lamps')) return 'lampFrame'
  if (id.startsWith('tower')) return 'mast'
  if (role === 'glass') return 'window'
  return 'concrete'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => {
  if (p.id === 'roof-w') return roofW()
  const k = key(p, role)
  return k ? avg(k) : offices()
}
