// PROTOTYPE — what the landmark effects need to know about a building, beyond its tagged geometry (./tag.ts): its part
// list (kind, group, id: for the assembly order) and its roles, and optionally how each part is lit at night. Generic:
// any building from a blueprint gives an FxSource (./buildings.ts has Horno 3's), with sensible defaults by role/kind.

/** how a part is lit at night (the fragment effect, ./night.ts); the numbers are what the shader reads */
export const LIGHT = {
  /** stays dark (the museum hall, so the steel pops) */
  NONE: 0,
  /** floodlit from below, orange-gold (the tower's rusty steel) */
  UPLIGHT: 1,
  /** hot red-orange, blue on the far side (the stoves, the stacks, the uptakes) */
  HOT: 2,
  /** blue (the gas cleaning behind the stoves) */
  COOL: 3,
  /** white and cyan from inside, gold outside, a string of white lamps (the skip bridge) */
  BRIDGE: 4,
  /** lit windows in storeys on its walls (the entrance, the office) */
  WINDOWS: 5,
  /** glows in its own colours (the sign; the flags at a fraction) */
  SIGN: 6,
  /** pools of lamplight on the paving (the plaza) */
  GROUND: 7,
} as const
export type Light = (typeof LIGHT)[keyof typeof LIGHT]

/** how the glass-role surfaces of a part glow: warm by default */
export const GLASS = { OFF: -1, WARM: 0, GOLD: 1, CYAN: 2, WHITE: 3 } as const
export type GlassTint = (typeof GLASS)[keyof typeof GLASS]

/** an uplight's colour when it isn't the usual orange-gold: the show lighting of Nave Lewis's night photos (magenta,
 *  pink and blue on the walls and the globe), aqua, cool white (./night.ts fxTint) */
export const TINT = { GOLD: 0, MAGENTA: 1, PINK: 2, BLUE: 3, AQUA: 4, WHITE: 5 } as const
export type Tint = (typeof TINT)[keyof typeof TINT]

/** a tint rides in the schedule's strength channel (strength + TINT_STRIDE × tint; ./night.ts splits them), so the
 *  packed schedule (./assemble.ts) keeps its layout; a strength stays under it */
export const TINT_STRIDE = 16

export interface LightSpec {
  light: Light
  /** 1 = the look's usual strength (with a tint packed in: see `tinted`) */
  strength?: number
  glass?: GlassTint
  glassStrength?: number
  /** the uplight's colour (UPLIGHT only; default the gold): set it with `tinted`, which packs it into `strength` */
  tint?: Tint
}

/** an UPLIGHT in a colour of its own: the spec with its tint recorded and packed into its strength */
export function tinted(spec: LightSpec, tint: Tint): LightSpec {
  const strength = Math.min(spec.strength ?? 1, TINT_STRIDE - 1)
  return { ...spec, tint, strength: strength + TINT_STRIDE * tint }
}

/** a part as the effects see it (a blueprint Part fits) */
export interface FxPartInfo {
  id: string
  kind: string
  group?: string
  role?: string
}

export interface FxSource {
  parts: readonly FxPartInfo[]
  /** the building's ROLES (aRole indexes it) */
  roles: readonly string[]
  /** the night lighting per part (defaults by role and kind) */
  light?: (part: FxPartInfo, index: number) => LightSpec
  /** plaza lamps on the ground parts lit GROUND (default true) */
  lamps?: boolean
  /** the side the building is mostly seen from (x, z): the hot parts are lit on it and blue behind (default south) */
  front?: [number, number]
}

/** a default lighting by role and kind, for any building */
export function defaultLight(p: FxPartInfo): LightSpec {
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (p.kind === 'flags') return { light: LIGHT.SIGN, strength: 0.35 }
  switch (p.role) {
    case 'rust':
      return { light: LIGHT.UPLIGHT }
    case 'steel':
      return { light: LIGHT.UPLIGHT, strength: 0.7 }
    case 'bluegrey':
      return { light: LIGHT.WINDOWS }
    case 'concrete':
      return p.kind === 'deck' ? { light: LIGHT.GROUND } : { light: LIGHT.NONE }
    case 'glass':
      return { light: LIGHT.NONE, glass: GLASS.WARM }
    default:
      return { light: LIGHT.NONE }
  }
}

/** the rise's order, by kind: the ground, the buildings, the frame, the decks, the vessels, the pipes, the sign and flags */
export const STAGES = ['ground', 'buildings', 'frame', 'decks', 'vessels', 'pipes', 'finish'] as const

/** which stage of the rise a part comes up in, from its kind and its bounds */
export function stageOf(kind: string, minY: number, maxY: number): number {
  if (kind === 'sign' || kind === 'flags') return 6
  if (maxY < 4.5 || kind === 'slope' || kind === 'rock' || kind === 'wall') return 0
  if (kind === 'pipe') return 5
  if (kind === 'vessel') return 4
  if (kind === 'truss' || kind === 'beam') return 2
  if (kind === 'deck' || kind === 'stair' || kind === 'canopy' || minY > 3) return 3
  return 1
}
