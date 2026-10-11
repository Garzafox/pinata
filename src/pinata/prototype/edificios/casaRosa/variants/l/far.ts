// PROTOTYPE — Casa Rosa y Archivo Histórico, variant L, far away (../../../far.ts): each part's colour, the average of the
// paper L lays on most of it (./paint: a paper's colour and its second colour by their share, its gaps darkening or its
// pale mortar lightening it), so the far version reads as the same two buildings from the garden: the pink house under
// its terracotta hips and pale porch roof, the red-brick archive over its darker basement with its white flat roofs and
// red ends, the clock gable, the pale gravel plaza.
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
  if (id === 'casa' || id === 'casa-wing' || id === 'casa-annex') return 'rosa'
  if (id.endsWith('plinth')) return id.startsWith('casa') ? 'rosaPlinth' : 'basement'
  if (id === 'casa-porch-roof' || id === 'casa-annex-roof') return 'porchRoof'
  if (id.startsWith('casa-roof')) return 'roof'
  if (id === 'casa-porch' || id === 'casa-steps') return 'terracotta'
  if (id.startsWith('casa-porch-post')) return 'trim'
  if (id === 'casa-walk' || id === 'casa-patio') return 'walk'
  if (id.startsWith('archivo-roof-end')) return 'redRoof'
  if (id.startsWith('archivo-roof')) return 'flat'
  if (id === 'archivo-landing' || id.startsWith('archivo-steps')) return 'steps'
  if (id === 'archivo-doors') return 'grille'
  if (id === 'archivo-skylight') return 'skylight'
  if (id.startsWith('archivo-plant')) return 'plant'
  if (id === 'archivo-plaza') return 'gravel'
  if (id === 'archivo-apron') return 'apron'
  if (id === 'archivo-bin') return 'bin'
  if (/^archivo-(downpipe|drain)/.test(id)) return 'iron'
  if (role === 'glass') return 'sash'
  return 'brick'
}

/** a part's far colour in L's papers */
export const farColor = (p: Part, role: Role) => avg(key(p, role))
