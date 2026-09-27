// PROTOTYPE — variant H: cartonería. The trees as Mexican papier-mâché folk-art figures (the craft of alebrijes and
// Judas): chunky, hand-pressed, lumpy SDF forms of torn paper strips (a chip here and there shows the newsprint), painted
// in bold patterns per piece (feathery strokes, leaf dots, zig-zag bands, little flowers) and outlined in ink where the
// lobes meet. The anacahuita wears sculpted white trumpets; the palo verde, clusters of yellow blossom. See ./h/.
import type { TreeVariant } from '../types'
import { TREES } from './h/trees'

export default {
  name: 'Cartonería',
  blurb: 'papier-mâché folk-art figures: lumpy torn-paper forms, painted in bold patterns and outlined in ink',
  build: (kind) => TREES[kind](),
} satisfies TreeVariant
