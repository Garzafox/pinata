// PROTOTYPE — each landmark's FxSource (./plan.ts): its parts and roles, read from its blueprint when the stage needs
// them (so a blueprint edit is picked up), and how it's lit at night. Horno 3's lighting follows the real night photos
// (docs/reference/places/fundidora/images/horno3/image.png, image copy.png, chat/night-*.png): the tower's steel
// floodlit orange-gold with white lamps along its rails, the stoves, stacks and uptakes red, the gas cleaning behind
// them blue, the skip bridge white and cyan from inside, the glass and the entrance warm, the sunflower disc yellow, the
// sign glowing, the plaza lamps on, the grey hall dark.
import { light as artesLight } from '../artes/night'
import { ROLES } from '../kit/parts'
import { light as navesLight } from '../naves/night'
import { light as casaRosaLight } from '../casaRosa/night'
import { light as ninosLight } from '../ninos/night'
import { light as pistaLight } from '../pista/night'
import { light as oficinasLight } from '../oficinas/night'
import { light as salonLight } from '../salon/night'
import { light as gruaLight } from '../grua/night'
import { light as accesosLight } from '../accesos/night'
import { light as papaloteLight } from '../papalote/night'
import { light as prietoLight } from '../prieto/night'
import type { BuildingKey } from '../types'
import { type FxPartInfo, type FxSource, GLASS, LIGHT, type LightSpec, TINT, defaultLight, tinted } from './plan'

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

/**
 * Nave Lewis at night, from its night photos (docs/reference/places/fundidora/images/nave-lewis/
 * entrance-night-teotihuacan.png, globe-night-lighting.webp): the pale wall band over the glass uplit in show colours
 * (blue-violet west of the main entrance, where the globe stands; pink, then magenta, east of it; Pabellón 2 pink), the
 * entrance crowns magenta (the main one), blue (west) and pink (east), the globe magenta with its pool's rim, the glass
 * curtain walls, the entrance boxes and the clerestory warm, the NAVE LEWIS sign glowing, the fountain's white pillars
 * softly uplit cool white, lamplight on the plazas by the entrances. The Domo and its tubes stay dark (the user: "remove
 * the sphere lighting"), and so do the roofs, the annex's brick, the street furniture and the lawns; the pools are dark
 * too, their light is the water's own (../kit/water: the underwater lamps, naveLewis/blueprint.ts WATER_LIGHTS).
 */
function naveLewisLight(p: FxPartInfo): LightSpec {
  const id = p.id
  const seg = /^nave-(\d+)$/.exec(id)
  // the high shed's wall band: blue-violet west of the main entrance (segments 1–7), pink by it, magenta to the east
  if (seg) {
    const k = Number(seg[1])
    return tinted({ light: LIGHT.UPLIGHT, strength: 0.75 }, k <= 7 ? TINT.BLUE : k <= 10 ? TINT.PINK : TINT.MAGENTA)
  }
  if (id === 'nave-aisle') return tinted({ light: LIGHT.UPLIGHT, strength: 0.45 }, TINT.BLUE)
  if (id === 'pabellon-2') return tinted({ light: LIGHT.UPLIGHT, strength: 0.6 }, TINT.PINK)
  // the crowns
  const crown = /^crown-([swe])-/.exec(id)
  if (crown) return tinted({ light: LIGHT.UPLIGHT, strength: 1.1 }, crown[1] === 's' ? TINT.MAGENTA : crown[1] === 'w' ? TINT.BLUE : TINT.PINK)
  // the glass: the curtain walls, the entrance boxes, the glass box and the landing block warm; the clerestory and the
  // risers' panes a little dimmer
  if (/^entrance-[swe]$/.test(id)) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.75 }
  if (id.startsWith('glass-') || id === 'landing-block') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.5 }
  if (id.startsWith('clerestory-') || id.startsWith('riser-')) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.45 }
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (p.kind === 'flags') return { light: LIGHT.SIGN, strength: 0.35 }
  // the Domo and its tubes: dark
  if (id === 'domo' || id.startsWith('tube-')) return { light: LIGHT.NONE, glass: GLASS.OFF }
  // the globe, uplit magenta from the lamps in its pool, and its pool's rim catching it
  if (id.startsWith('globe-rim')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.55 }, TINT.MAGENTA)
  if (id.startsWith('globe-')) return tinted({ light: LIGHT.UPLIGHT, strength: 1.25 }, TINT.MAGENTA)
  // the fountain's white pillars and their caps, softly uplit
  if (id.startsWith('pillar-')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE)
  // the pools and the weir: the water's own lamps
  if (id.startsWith('water-')) return { light: LIGHT.NONE, glass: GLASS.OFF }
  // lamplight on the plazas by the entrances
  if (id === 'plaza-south' || id === 'plaza-west' || id === 'path-east' || id.startsWith('paving-red')) return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}

/**
 * Cintermex at night, from its dusk and night photos (images/cintermex/user-04-south-plaza-dusk.webp: the red portal
 * glowing over the warm glass, the plaza's lamps; gh-annex-park-entrance-night.jpg: the park lobby's upper ribbon window
 * warm, the granite block's letters lit; the Arena's dusk photo: Cintermex's striped barrel lit behind it): the red space
 * frame floodlit warm, so it burns red-orange; the glass warm (the entrances brightest, the hotel's ribbon windows and
 * the skybridge dimmer); the Arcada's barrel, apse and gable softly washed white; the roof planes' soffits and the
 * hotel's pylon a faint white; the signs glowing; the ladles uplit gold over their water's own lamps; lamplight on the
 * plazas, the terrace and the aprons. The blocks, the lots, the yards and the fence stay dark.
 */
function cintermexLight(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (id.startsWith('portal-') && p.kind === 'truss') return { light: LIGHT.UPLIGHT, strength: 1.15 }
  if (id === 'portal-glass' || id === 'doors-south' || id === 'arcada-glass-w' || id === 'lobby-west') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.8 }
  if (id === 'lobby-east' || id.startsWith('front-glass')) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.6 }
  if (id === 'tower' || id === 'skybridge-tube' || id === 'stair-drum') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.45 }
  if (id === 'arcada' || id === 'arcada-apse') return tinted({ light: LIGHT.UPLIGHT, strength: 0.45 }, TINT.WHITE)
  if (id === 'arcada-gable-w') return tinted({ light: LIGHT.UPLIGHT, strength: 0.4 }, TINT.WHITE)
  if (id === 'roof-plane' || id === 'roof-lobby' || id === 'porch-west' || id === 'pylon') return tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE)
  if (id.startsWith('water-')) return { light: LIGHT.NONE, glass: GLASS.OFF }
  if (/^olla-(portal|4)$/.test(id) || /^olla-(portal|4)-(post|beam|bail|gear|trunnion)/.test(id)) return { light: LIGHT.UPLIGHT, strength: 0.7 }
  if (id === 'plaza-south' || id === 'terrace-south' || id === 'court-west' || id === 'apron-east' || id === 'podium-east') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}

/** the Auditorio Banamex at night, after the user's night photos (u10: the whole fan washed blue, the canopy lit warm
 *  white; u04: the fins washed magenta, their logos lit) and the user's ask for more colours than one wash (2026-09-29):
 *  the outer wall and skirt blue, the drum's band bright aqua over them, the fins magenta, the side walls' leaning ends
 *  pink, the wings' cream shells a soft aqua; the entrance's canopy white over its warm glass; the logos and L1 / L2
 *  glowing; the roof, the stage house and the sails dark (the frieze a faint white); lamplight on the plaza */
function auditorioLight(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (id === 'rim') return tinted({ light: LIGHT.UPLIGHT, strength: 1.0 }, TINT.BLUE)
  if (id === 'drum') return tinted({ light: LIGHT.UPLIGHT, strength: 1.2 }, TINT.AQUA)
  if (id.startsWith('fin-')) return tinted({ light: LIGHT.UPLIGHT, strength: 1.25 }, TINT.MAGENTA)
  if (id.startsWith('side-')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.9 }, TINT.PINK)
  if (id.startsWith('wing-')) return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.5 }, TINT.AQUA), glass: GLASS.OFF }
  if (id === 'entrance' || id === 'entrance-canopy') return tinted({ light: LIGHT.UPLIGHT, strength: 1.1 }, TINT.WHITE)
  if (id === 'entrance-glass') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.9 }
  if (id === 'stage-frieze') return tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE)
  if (id === 'plaza' || id.startsWith('band-')) return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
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
  naveLewis: () =>
    import('../naveLewis/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: naveLewisLight,
      lamps: true,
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
  // (its main front, the red portal, faces south)
  cintermex: () =>
    import('../cintermex/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: cintermexLight,
      lamps: true,
      front: [-0.11, 0.99],
    })),
  // (its front, the entrance, faces north up its axis)
  auditorio: () =>
    import('../auditorio/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: auditorioLight,
      lamps: true,
      front: [-0.15, -0.99],
    })),
  // (its night plan in its own night.ts)
  artes: () =>
    import('../artes/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: artesLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  papalote: () =>
    import('../papalote/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: papaloteLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  prieto: () =>
    import('../prieto/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: prietoLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  naves: () =>
    import('../naves/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: navesLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  casaRosa: () =>
    import('../casaRosa/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: casaRosaLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  ninos: () =>
    import('../ninos/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: ninosLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  pista: () =>
    import('../pista/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: pistaLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  oficinas: () =>
    import('../oficinas/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: oficinasLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  salon: () =>
    import('../salon/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: salonLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  grua: () =>
    import('../grua/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: gruaLight,
      lamps: true,
      front: [0, 1],
    })),
  // (its night plan in its own night.ts)
  accesos: () =>
    import('../accesos/blueprint').then(({ PARTS }) => ({
      parts: PARTS,
      roles: ROLES,
      light: accesosLight,
      lamps: true,
      front: [0, 1],
    })),
}
