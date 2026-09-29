// PROTOTYPE — each landmark's FxSource (./plan.ts): its parts and roles, read from its blueprint when the stage needs
// them (so a blueprint edit is picked up), and how it's lit at night. Horno 3's lighting follows the real night photos
// (docs/reference/places/fundidora/images/horno3/image.png, image copy.png, chat/night-*.png): the tower's steel
// floodlit orange-gold with white lamps along its rails, the stoves, stacks and uptakes red, the gas cleaning behind
// them blue, the skip bridge white and cyan from inside, the glass and the entrance warm, the sunflower disc yellow, the
// sign glowing, the plaza lamps on, the grey hall dark.
import { ROLES } from '../kit/parts'
import type { BuildingKey } from '../types'
import { type FxPartInfo, type FxSource, GLASS, LIGHT, type LightSpec, defaultLight } from './plan'

function horno3Light(p: FxPartInfo): LightSpec {
  const id = p.id
  // the museum and the garden stay dark (the disc's glass glows yellow, the terrace's white)
  if (id === 'disc') return { light: LIGHT.NONE, glass: GLASS.GOLD, glassStrength: 1.2 }
  if (id === 'terrace-room') return { light: LIGHT.NONE, glass: GLASS.WHITE, glassStrength: 0.75 }
  if (id === 'office-solar') return { light: LIGHT.NONE, glass: GLASS.OFF }
  if (id === 'entrance' || id === 'office') return { light: LIGHT.WINDOWS }
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (p.kind === 'flags') return { light: LIGHT.SIGN, strength: 0.35 }
  if (p.group === 'P6' || p.group === 'P7') return { light: LIGHT.NONE }
  // the skip bridge: lit from inside
  if (id === 'skip-elevator') return { light: LIGHT.BRIDGE, glass: GLASS.CYAN, glassStrength: 0.8 }
  if (id === 'skip-pit') return { light: LIGHT.NONE }
  if (p.group === 'P2') return { light: LIGHT.BRIDGE }
  // hot: the stoves, the stacks and the uptakes on the top
  if (/^stove-\d/.test(id) || /^stack-(tall|y)($|-can|-leg)/.test(id) || id.startsWith('uptake') || id.startsWith('horn-')) return { light: LIGHT.HOT }
  // blue: the gas cleaning behind them
  if (p.group === 'P3') return { light: p.role === 'concrete' ? LIGHT.NONE : LIGHT.COOL, strength: p.role === 'rust' ? 0.8 : 1 }
  if (id === 'shell') return { light: LIGHT.UPLIGHT, strength: 1.25 }
  if (p.group === 'P8') {
    if (p.kind === 'deck') return { light: LIGHT.GROUND }
    if (id === 'muro') return { light: LIGHT.UPLIGHT, strength: 0.6 }
    return { light: LIGHT.NONE }
  }
  if (p.group === 'P9') return { light: LIGHT.UPLIGHT, strength: 0.6 }
  return defaultLight(p)
}

export const FX_SOURCES: Record<BuildingKey, () => Promise<FxSource>> = {
  horno3: () =>
    import('../horno3/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: horno3Light,
      lamps: true,
      front: [0, 1],
    })),
  // (registered with the default lighting until its night plan is made, from the anatomy's night notes)
  naveLewis: () =>
    import('../naveLewis/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: defaultLight,
      lamps: false,
      front: [0.3, -0.95],
    })),
  // (registered with the default lighting until its night plan is made: the glass glows warm, the arch reads white)
  arena: () =>
    import('../arena/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: defaultLight,
      lamps: false,
      front: [-0.99, -0.12],
    })),
  // (registered with the default lighting until its night plan is made; its front faces the garden)
  chimeneas: () =>
    import('../chimeneas/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: defaultLight,
      lamps: false,
      front: [-0.57, -0.82],
    })),
}
