// PROTOTYPE — Horno 3, variant C: cartonería. El Gigante Durmiente as a collectible Mexican papier-mâché folk figure
// (the craft of alebrijes and Judas): chunky, hand-pressed, lumpy forms of torn paper strips (a chip here and there
// shows the newsprint), the thin steel rolled and cut from paper, all painted by hand in rust, black and orange with
// rivet dots, zig-zags and ink outlines; the pavilion in painted louvres with bright banners. See ./c/.
import type { BuildingVariant } from '../../types'
import { buildHorno } from './c/horno'

export default {
  name: 'Cartonería',
  blurb: 'a papier-mâché folk figure: lumpy torn-paper forms and rolled-paper steel, hand-painted with rivet dots, zig-zags and ink outlines',
  build: buildHorno,
} satisfies BuildingVariant
