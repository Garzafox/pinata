// PROTOTYPE — the mix the user asked about after round 2: C's encino and anacahuita (crepe pompoms, the clumps and limbs
// the user preferred), A's sabino (their favourite) and A's palo verde (a draw), side by side, to see whether two papers
// in one garden sit well together. Compare with K: the same trees all in A's flecos.
import type { TreeKind, TreeVariant } from '../types'
import a from './a'
import c from './c'

export default {
  name: 'Mezcla',
  blurb: "C's encino and anacahuita (pompoms), A's sabino and palo verde (flecos): two papers in one garden",
  build: (kind: TreeKind) => (kind === 'encino' || kind === 'anacahuita' ? c : a).build(kind),
} satisfies TreeVariant
