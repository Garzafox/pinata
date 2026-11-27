// PROTOTYPE — the chimneys' style round (2026-09-29): every variant is Horno 3 L's tile-mosaic paper (the user: "use the
// texture we chose for other buildings", ../../kit/mosaic), laid by one styler (./kinds); a variant is a palette of
// named papers and a few detail options. This file is the contract: the papers a palette must name, and the options.
import type { Paint } from '../../kit/paint'

export interface Palette {
  // the brick chimneys
  /** the shafts and plinths of the 40" and the 32"/28"; the B&W's brighter brick */
  brick: Paint
  brickBW: Paint
  /** the blind arches' recesses and the hollow tops */
  brickShade: Paint
  /** the arches' surrounds */
  brickTrim: Paint
  /** the steel angles on the arrises: the 40"'s pale (the user's photo 3), the B&W's dark (photo 8) */
  angle40: Paint
  angleBW: Paint
  /** the iron hoops */
  hoop: Paint
  // the steel stacks
  steel: Paint
  /** the 46"'s rusty lower plates */
  steelLow: Paint
  /** proud hoops and collars on the steel */
  band: Paint
  /** the Aceración west stack's cap */
  cap: Paint
  // the tripod
  rust: Paint
  rustBand: Paint
  black: Paint
  burner: Paint
  // the galleries, rails, members and stairs
  deck: Paint
  fascia: Paint
  rail: Paint
  frame: Paint
  stair: Paint
  ladder: Paint
  // the Horno Alto 1 yard
  stove: Paint
  stoveBase: Paint
  dome: Paint
  shell: Paint
  hearth: Paint
  pipe: Paint
  flange: Paint
  stone: Paint
  tank: Paint
  wall: Paint
  // the ground
  pad: Paint
  green: Paint
}

export interface Options {
  /** the ladders' cages (a ring every `cage` m; 0: none) */
  cage: number
  /** the brick hoops: every n-th of the blueprint's bands (every 3 m) */
  hoopEvery: number
  /** the blind arches on the plinths and the capitals */
  arches: boolean
  /** the steel angles on the brick arrises */
  angles: boolean
}
