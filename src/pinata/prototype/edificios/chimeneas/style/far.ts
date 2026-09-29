// PROTOTYPE — the chimneys far away (../../far.ts), in any variant's palette (./papers): each part's colour, the average
// of the paper the styler (./kinds.ts) lays on it (a paper's colour and its second colour by their share), chosen the
// way it does, so the far version (phones, past the near range) reads as the same chimneys.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { Part, Role } from '../../kit/parts'
import type { Palette } from './papers'

const mean = new Map<Paint, string>()
const a = new THREE.Color()
const b = new THREE.Color()

/** a paper's average colour (its gaps darken it a little) */
function avg(p: Paint) {
  let c = mean.get(p)
  if (!c) {
    a.set(p.color)
    if (p.alt) a.lerp(b.set(p.alt), p.share ?? 0.5)
    a.multiplyScalar(0.94 + 0.06 * (p.gap ?? 1))
    c = `#${a.getHexString()}`
    mean.set(p, c)
  }
  return c
}

function paper(P: Palette, p: Part, role: Role): Paint {
  const id = p.id
  if (role === 'accent') return p.kind === 'vessel' ? P.cap : P.rail
  if (id.startsWith('bw-plinth') || id.startsWith('bw-shaft')) return P.brickBW
  if (/-(plinth|shaft)$/.test(id)) return P.brick
  if (id.startsWith('bof-cap') || id === 'bof-mast') return P.burner
  if (id.startsWith('bof-')) return p.kind === 'deck' ? P.deck : role === 'steel' ? P.black : P.rust
  if (/^stove/.test(id)) return p.kind === 'deck' ? P.deck : P.stove
  if (id === 'shell' || id === 'bustle-ring' || id.startsWith('tuyere')) return P.shell
  if (id === 'water-tower-base') return P.stone
  if (id === 'water-tower-tank') return P.tank
  if (p.kind === 'wall') return P.wall
  if (p.kind === 'box') return P.pad
  if (p.kind === 'deck') return role === 'green' ? P.green : P.deck
  if (p.kind === 'pipe') return P.pipe
  if (p.kind === 'truss' || p.kind === 'beam') return P.frame
  return role === 'rust' ? P.rust : P.steel
}

/** a part's far colour in a palette's papers */
export const farColorIn = (P: Palette) => (p: Part, role: Role) => avg(paper(P, p, role))
