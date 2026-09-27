// PROTOTYPE — variant M's papers: the colours of every role, as sheets of coloured paper. The tower is A's rust (the
// frame, platforms, stairs in rust-orange and rust-brown, yellow-ish rails) round charcoal vessels and pipes with rust
// at their seams; the hall family is E's few greys, clearly apart from the steel; the ground is F's surroundings.
import type * as THREE from 'three'
import type { Role } from '../../blueprint'
import { hex } from './sheet'

const h = (s: string) => hex(s)

export const PAPER = {
  // the steel frame: rust orange → rust brown
  rust: [h('#b0582a'), h('#8e4524'), h('#6c341c')],
  rustDeck: h('#7a3b20'),
  rail: h('#e2a83c'),
  railRust: h('#cf6c2c'),
  // vessels and pipes: charcoal and black-grey, rust at the seams and bands
  steel: [h('#35373c'), h('#2c2e32'), h('#43464c')],
  seam: h('#6e3b22'),
  hole: h('#121214'),
  steelDeck: h('#4a4442'),
  // the hall family: few greys, a lighter roof
  grey: [h('#646872'), h('#747882'), h('#868992')],
  greyBack: h('#3c3f46'),
  greyPlinth: h('#2f3237'),
  rib: h('#a9adb3'),
  roof: h('#979ba3'),
  roof2: h('#a7aab0'),
  clere: h('#3a4049'),
  entrance: h('#34373c'),
  bluegrey: h('#7e94a7'),
  bluegreyDark: h('#5f7385'),
  window: h('#33475a'),
  glass: h('#94bccd'),
  solar: h('#27395a'),
  concrete: h('#cfc8ba'),
  concreteDark: h('#aea696'),
  stone: [h('#a39a8c'), h('#8f877b')],
  white: h('#f1ece2'),
  green: [h('#77a153'), h('#62904a'), h('#8bb35f')],
  red: h('#a3311f'),
  accent: h('#ee7a1f'),
  // the ground round it
  path: h('#d9c6a0'),
  kerb: h('#b3a17f'),
  timber: h('#a0683d'),
  lampPost: h('#2e3034'),
  lamp: h('#f6e7b8'),
  leaf: [h('#4f8a3a'), h('#6a9a3c'), h('#3f7a44')],
  trunk: h('#6b4a32'),
  /** banners and flags, H's fiesta colours */
  fiesta: ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0', '#9a5ccf', '#27b0b3'].map(h),
}

/** a role's main paper (for the kinds that just need one colour) */
export function paperOf(role: Role): THREE.Color {
  switch (role) {
    case 'rust':
      return PAPER.rust[0]!
    case 'steel':
      return PAPER.steel[0]!
    case 'grey':
      return PAPER.grey[1]!
    case 'bluegrey':
      return PAPER.bluegrey
    case 'glass':
      return PAPER.glass
    case 'concrete':
      return PAPER.concrete
    case 'white':
      return PAPER.white
    case 'green':
      return PAPER.green[0]!
    case 'accent':
      return PAPER.rail
  }
}
