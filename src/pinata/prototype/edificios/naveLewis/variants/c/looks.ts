// PROTOTYPE — Nave Lewis C's papers: each material of the photos as a sheet of coloured paper. The terracotta roof in
// two tones (the raised segments catch more sun), the browner aisle and porch; white fascia and ridge caps; the pale
// grey wall panels over the dark interior the glass shows; bronze mesh and its darker braces; brick; corten; the
// Domo's silver; and the ground's concrete, red pavers, grass, hedges, white stone, water and blue-and-white tiles.
import { hex } from './sheet'

const h = (s: string) => hex(s)

export const PAPER = {
  // the roofs: terracotta corrugated sheets, their undersides, the browner aisle and porch
  roofLow: h('#bb6034'),
  roofHigh: h('#c86f3d'),
  roofAisle: h('#9d5236'),
  roofUnder: h('#5d3425'),
  // white trim
  white: h('#f4f0e7'),
  // the walls: pale grey panels, a darker plinth, the dark interior behind the glass
  pale: h('#d6dadd'),
  paleGable: h('#dcdfe1'),
  plinth: h('#8f949a'),
  interior: h('#252b31'),
  // glass: the long walls' dark glass, the entrance boxes' a little bluer
  glass: h('#48606e'),
  glassEntrance: h('#56717f'),
  // the crowns: perforated bronze, the darker braces and posts
  bronze: h('#846245'),
  bronzeDark: h('#46321f'),
  // the NW annex
  brick: h('#9b4e36'),
  ochre: h('#d39a3b'),
  // corten: the globe, bollards, bins, the totem, the disc
  corten: h('#8e4c2c'),
  cortenDark: h('#6b3920'),
  // the Domo and its tubes
  silver: h('#f4f7fa'),
  tube: h('#e9edf1'),
  // the ground
  paving: h('#d7d1c5'),
  pavingEdge: h('#b2aa9b'),
  redPave: h('#ad5f4b'),
  grass: h('#7fae55'),
  grassEdge: h('#b0c985'),
  hedge: h('#4e7e3b'),
  leaf: h('#5d8f43'),
  leafLight: h('#6f9f4c'),
  stone: h('#f8f6f1'),
  stoneWarm: h('#f5f1e8'),
  platform: h('#e3ded2'),
  ramp: h('#6f7275'),
  tile: h('#edf1f6'),
  navy: h('#27315f'),
  water: h('#6aa1b4'),
  waterFall: h('#b9d9e3'),
  granite: h('#b9b2a7'),
  pot: h('#f1ede5'),
  soil: h('#5a4231'),
  // the Lewis chimney's concrete and its bands
  chimney: h('#ab9e8c'),
  chimneyBand: h('#8b7f70'),
  // dark steel: porch columns, chains, rods, the ladder
  steel: h('#35373c'),
  flagpole: h('#e7e7e3'),
  cream: h('#f5ecd8'),
  /** the banners: fiesta paper, two per rod */
  banners: [['#d6437d', '#f0b429'], ['#2a9a9c', '#8b56c9']].map((p) => p.map(h)),
}
