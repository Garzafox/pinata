// PROTOTYPE — the park's gates at night (../fx/buildings.ts reads `light`). No night photo of a gate was found, so the
// plan takes the park's other buildings' habits (signs lit, warm glass where someone sits behind it, lamplight on the
// paving, steel dark) and what a gate does after dark: the guard's booth staffed, its window warm and its corten softly
// uplit gold; the white band washed white under its lit "PARQUE FUNDIDORA"; the totem's print glowing; the canopy's
// translucent panels lit faintly from the lamps under them (a pale glow, not a window's); the spine, the columns, the
// lattice and the gate leaves dark, so the steel reads apart. A9: its pale roofs softly washed white, the deck in
// lamplight, the slatted roof dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the booth: corten uplit gold, its window warm (the guard's inside)
  if (id.endsWith('-booth')) return { light: LIGHT.UPLIGHT, strength: 0.45 }
  if (id.endsWith('-booth-window')) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.85 }
  // the canopy: the band washed white, the panels a faint pale glow from the lamps under them
  if (id.endsWith('-canopy-band')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.5 }, TINT.WHITE)
  if (id.endsWith('-canopy-roof')) return { light: LIGHT.NONE, glass: GLASS.WHITE, glassStrength: 0.25 }
  // A9: the pale roofs, the deck
  if (id.endsWith('-roof-n') || id.endsWith('-roof-s')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE)
  if (id.endsWith('-deck')) return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
