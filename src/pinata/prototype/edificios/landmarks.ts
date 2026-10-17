// PROTOTYPE — the finished landmarks as a page places them in the world (the park, ../parque): per building, its chosen
// style (the near version), its blueprint (for the far version, ./far.ts, its footprint and its walk colliders), its
// far colours and its effects source (./fx/buildings.ts). Everything loads when asked for, so a page pays for a
// landmark only once it's coming into view. Also the landmark's footprint on the ground (`footprintOf`), where the
// page's grass and trees shouldn't grow, and the LOD's distances.
import type { Group, Part, Role, V2 } from './kit/parts'
import { BUILDINGS as ARTES_BUILDINGS, ORIGIN as ARTES_AT } from './artes/info'
import { BUILDINGS as AUDITORIO_BUILDINGS, ORIGIN as AUDITORIO_AT } from './auditorio/info'
import { ORIGIN as CHIMENEAS_AT } from './chimeneas/info'
import { ORIGIN as CINTERMEX_AT, REPLACES as CINTERMEX_BUILDINGS } from './cintermex/info'
import { BUILDINGS as PAPALOTE_BUILDINGS, ORIGIN as PAPALOTE_AT } from './papalote/info'
import { BUILDINGS as PRIETO_BUILDINGS, ORIGIN as PRIETO_AT } from './prieto/info'
import { BUILDINGS as NAVES_BUILDINGS, ORIGIN as NAVES_AT } from './naves/info'
import { BUILDINGS as CASA_ROSA_BUILDINGS, ORIGIN as CASA_ROSA_AT } from './casaRosa/info'
import { BUILDINGS as NINOS_BUILDINGS, ORIGIN as NINOS_AT } from './ninos/info'
import { BUILDINGS as PISTA_BUILDINGS, ORIGIN as PISTA_AT } from './pista/info'
import { BUILDINGS as OFICINAS_BUILDINGS, ORIGIN as OFICINAS_AT } from './oficinas/info'
import { BUILDINGS as SALON_BUILDINGS, ORIGIN as SALON_AT } from './salon/info'
import { BUILDINGS as GRUA_BUILDINGS, ORIGIN as GRUA_AT } from './grua/info'
import { BUILDINGS as ACCESOS_BUILDINGS, ORIGIN as ACCESOS_AT } from './accesos/info'
import type { FxSource } from './fx/plan'
import { FX_SOURCES } from './fx/buildings'
import { boundsOf } from './kit/geometry'
import { clamp, ROLES } from './kit/parts'
import type { BuildingKey, BuildingVariant } from './types'
import { BLUEPRINTS } from './walk/world'

export interface LandmarkDef {
  key: BuildingKey
  /** the chosen style's name, for the HUD */
  name: string
  variant: () => Promise<BuildingVariant>
  parts: () => Promise<readonly Part[]>
  fx: () => Promise<FxSource>
  roles: () => Promise<readonly Role[]>
  /** the far version's colour for a part's piece */
  farColor: () => Promise<(p: Part, role: Role) => string>
  /** where the park places a landmark that has no hero footprint (park x, z: its frame's origin) */
  at?: V2
  /** a landmark spread over sites (the chimneys): each site's groups. The park gives each its own pad, clearing and
   *  zone, in the landmark's one frame */
  sites?: readonly (readonly Group[])[]
  /** the near version's range in m where LOD.NEAR is too short for it (the chimneys: tall, and seen from the garden
   *  450 m off); its prefetch and drop follow (`lodRanges`). A landmark spread over sites hands over per site at it */
  near?: number
  /** true: on desktop the near version stands at every distance instead of handing over to the far version past
   *  LOD.NEAR (Horno 3: the park's hero, seen from everywhere, its tiles and lattices wanted sharp) */
  whole?: true
  /** false: no baked impostor; the geometric far version stands in past the near range (thin stacks keep their shape
   *  better as geometry than in a baked view) */
  impostor?: false
  /** the park's placeholder points of this kind it stands in for, which make way ('chimney': the cylinders) */
  replaces?: string
  /** 'footprint': its walk-round zone follows its footprint, a margin past every part on the ground, instead of a
   *  circle round its centre (Nave Lewis: 340 m long, so a circle round it would take in the garden, 118 m past its
   *  nearest plaza) */
  zone?: 'footprint'
  /** the park's OSM buildings it stands in for, by id, instead of those with most of their corners in its plan's bounds:
   *  a landmark in the city ring (Cintermex) covers city buildings too, and its bounds take in things that stay (the
   *  park's Acceso 1 gate) */
  buildings?: readonly number[]
}

export const LANDMARKS: Record<BuildingKey, LandmarkDef> = {
  horno3: {
    key: 'horno3',
    name: 'Horno 3 · L Mosaico oxidado',
    variant: () => import('./horno3/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.horno3,
    fx: FX_SOURCES.horno3,
    roles: async () => ROLES,
    farColor: () => import('./horno3/variants/l/far').then((m) => m.farColor),
    whole: true,
  },
  // (in A, the user's pick; placed in the park: parque/load.ts PLACED, its zone following its footprint)
  naveLewis: {
    key: 'naveLewis',
    name: 'Nave Lewis · A Mosaico oxidado',
    variant: () => import('./naveLewis/variants/a').then((m) => m.default),
    parts: BLUEPRINTS.naveLewis,
    fx: FX_SOURCES.naveLewis,
    roles: async () => ROLES,
    farColor: () => import('./naveLewis/variants/a/far').then((m) => m.farColor),
    zone: 'footprint',
  },
  // (in Horno 3's L, the user's pick; placed in the park: parque/load.ts PLACED)
  arena: {
    key: 'arena',
    name: 'Arena Monterrey · L Mosaico',
    variant: () => import('./arena/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.arena,
    fx: FX_SOURCES.arena,
    roles: async () => ROLES,
    farColor: () => import('./arena/variants/l/far').then((m) => m.farColor),
  },
  // (registered on its massing until a style is picked; not placed in the park yet: its sites span 420 × 480 m, so the
  // park will place it per chimney)
  // (in B, the user's pick over C; placed in the park at its frame's origin, each chimney a site of its own)
  chimeneas: {
    key: 'chimeneas',
    name: 'Las chimeneas · B Oxidado',
    variant: () => import('./chimeneas/variants/b').then((m) => m.default),
    parts: BLUEPRINTS.chimeneas,
    fx: FX_SOURCES.chimeneas,
    roles: async () => ROLES,
    farColor: () => import('./chimeneas/variants/b/far').then((m) => m.farColor),
    at: CHIMENEAS_AT,
    sites: [['C1'], ['C2'], ['C3'], ['C4'], ['C5'], ['C6'], ['C7', 'H1']],
    near: 450,
    impostor: false,
    replaces: 'chimney',
  },
  // (in L, the user's pick; placed in the park at its frame's park point (it has no hero), standing in for the OSM
  // buildings it covers, its zone following its footprint: a circle round the block and the hotel would reach 285 m)
  cintermex: {
    key: 'cintermex',
    name: 'Cintermex · L Mosaico',
    variant: () => import('./cintermex/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.cintermex,
    fx: FX_SOURCES.cintermex,
    roles: async () => ROLES,
    farColor: () => import('./cintermex/variants/l/far').then((m) => m.farColor),
    at: CINTERMEX_AT,
    zone: 'footprint',
    buildings: CINTERMEX_BUILDINGS,
  },
  // (in L, the house style, the user's pick; placed at its OSM centroid, standing in for its prism, its zone following
  // its footprint: the plaza reaches 175 m north of the fan's centre)
  auditorio: {
    key: 'auditorio',
    name: 'Auditorio Banamex · L Mosaico',
    variant: () => import('./auditorio/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.auditorio,
    fx: FX_SOURCES.auditorio,
    roles: async () => ROLES,
    farColor: () => import('./auditorio/variants/l/far').then((m) => m.farColor),
    at: AUDITORIO_AT,
    zone: 'footprint',
    buildings: AUDITORIO_BUILDINGS,
  },
  // (in L, the house style: the user, "apply texture to all of them"; placed at its origin in the park, in place of
  // its two naves' prisms; its zone following its footprint)
  artes: {
    key: 'artes',
    name: 'Centro de las Artes · L Mosaico',
    variant: () => import('./artes/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.artes,
    fx: FX_SOURCES.artes,
    roles: async () => ROLES,
    farColor: () => import('./artes/variants/l/far').then((m) => m.farColor),

    at: ARTES_AT,
    zone: 'footprint',
    buildings: ARTES_BUILDINGS,
  },
  // (in L, the house style: the user, "apply texture to all of them"; placed at its origin in the park, in place of
  // its two naves' prisms (Niños CONARTE and the Muscera stay, its plaza meets them); its zone following its footprint)
  papalote: {
    key: 'papalote',
    name: 'Papalote Museo del Niño · L Mosaico',
    variant: () => import('./papalote/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.papalote,
    fx: FX_SOURCES.papalote,
    roles: async () => ROLES,
    farColor: () => import('./papalote/variants/l/far').then((m) => m.farColor),

    at: PAPALOTE_AT,
    zone: 'footprint',
    buildings: PAPALOTE_BUILDINGS,
  },
  // (in L, the house style: the user, "apply texture to all of them"; placed at its origin in the park, in place of
  // the auditorio's and the school's prisms (gate A4's canopy stays); its zone following its footprint)
  prieto: {
    key: 'prieto',
    name: 'Carlos y Adolfo Prieto · L Mosaico',
    variant: () => import('./prieto/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.prieto,
    fx: FX_SOURCES.prieto,
    roles: async () => ROLES,
    farColor: () => import('./prieto/variants/l/far').then((m) => m.farColor),

    at: PRIETO_AT,
    zone: 'footprint',
    buildings: PRIETO_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of the naves' and the back-of-house row's prisms; its zone following its footprint)
  naves: {
    key: 'naves',
    name: 'Naves Generadores, Mitsubishi y Sopladores · L Mosaico',
    variant: () => import('./naves/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.naves,
    fx: FX_SOURCES.naves,
    roles: async () => ROLES,
    farColor: () => import('./naves/variants/l/far').then((m) => m.farColor),
    at: NAVES_AT,
    zone: 'footprint',
    buildings: NAVES_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of the house's and the archive's prisms; its zone following its footprint)
  casaRosa: {
    key: 'casaRosa',
    name: 'Casa Rosa y Archivo Histórico · L Mosaico',
    variant: () => import('./casaRosa/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.casaRosa,
    fx: FX_SOURCES.casaRosa,
    roles: async () => ROLES,
    farColor: () => import('./casaRosa/variants/l/far').then((m) => m.farColor),
    at: CASA_ROSA_AT,
    zone: 'footprint',
    buildings: CASA_ROSA_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of their two prisms, its paving meeting the Papalote's plaza; its zone following its footprint)
  ninos: {
    key: 'ninos',
    name: 'Niños CONARTE y Muscera · L Mosaico',
    variant: () => import('./ninos/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.ninos,
    fx: FX_SOURCES.ninos,
    roles: async () => ROLES,
    farColor: () => import('./ninos/variants/l/far').then((m) => m.farColor),
    at: NINOS_AT,
    zone: 'footprint',
    buildings: NINOS_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of the hall's prism; its zone following its footprint)
  pista: {
    key: 'pista',
    name: 'Pista de Hielo · L Mosaico',
    variant: () => import('./pista/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.pista,
    fx: FX_SOURCES.pista,
    roles: async () => ROLES,
    farColor: () => import('./pista/variants/l/far').then((m) => m.farColor),
    at: PISTA_AT,
    zone: 'footprint',
    buildings: PISTA_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of the offices' and the grandstand roof's prisms; its zone following its footprint)
  oficinas: {
    key: 'oficinas',
    name: 'Oficinas Generales y Parque Acero · L Mosaico',
    variant: () => import('./oficinas/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.oficinas,
    fx: FX_SOURCES.oficinas,
    roles: async () => ROLES,
    farColor: () => import('./oficinas/variants/l/far').then((m) => m.farColor),
    at: OFICINAS_AT,
    zone: 'footprint',
    buildings: OFICINAS_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, in place of its prism; its zone following its footprint)
  salon: {
    key: 'salon',
    name: 'Salón de la Fama del Béisbol · L Mosaico',
    variant: () => import('./salon/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.salon,
    fx: FX_SOURCES.salon,
    roles: async () => ROLES,
    farColor: () => import('./salon/variants/l/far').then((m) => m.farColor),
    at: SALON_AT,
    zone: 'footprint',
    buildings: SALON_BUILDINGS,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, (no OSM building: the crane is a monument way); its zone following its footprint; no baked impostor (thin lattice keeps its shape better as geometry))
  grua: {
    key: 'grua',
    name: 'Grúa Portal · L Mosaico',
    variant: () => import('./grua/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.grua,
    fx: FX_SOURCES.grua,
    roles: async () => ROLES,
    farColor: () => import('./grua/variants/l/far').then((m) => m.farColor),
    at: GRUA_AT,
    zone: 'footprint',
    buildings: GRUA_BUILDINGS,
    impostor: false,
  },
  // (in L, the house style: the user, "apply the texture to all of them"; placed at its origin in the park, each gate a site of its own (the park's ground rolls under 0.65 m, so one frame height holds for all ten), in place of the gates' canopies; no baked impostor (spread over 2 km))
  accesos: {
    key: 'accesos',
    name: 'Accesos del parque · L Mosaico',
    variant: () => import('./accesos/variants/l').then((m) => m.default),
    parts: BLUEPRINTS.accesos,
    fx: FX_SOURCES.accesos,
    roles: async () => ROLES,
    farColor: () => import('./accesos/variants/l/far').then((m) => m.farColor),
    at: ACCESOS_AT,
    sites: [['A1'], ['A2'], ['A3'], ['A4'], ['A5'], ['A6'], ['A7'], ['A8'], ['A9'], ['A10']],
    buildings: ACCESOS_BUILDINGS,
    impostor: false,
  },
}

/** the LOD: the near version within NEAR m of the camera (back to far past NEAR + HYST), built once the camera comes
 *  within PREFETCH, dropped again past DROP; the hand-over's dither takes FADE s. With the baked impostor (./impostor.ts)
 *  the near version's range is NEAR_IMPOSTOR (the impostor stands in beyond it out to the fog); without it (while it
 *  bakes, on a phone short of memory, ?impostor=0) the geometric far version, from NEAR. The near version is also built
 *  once, IDLE ms after the page settles, to bake the impostor from, and dropped again if the camera is past PREFETCH;
 *  the far version hands over to the impostor in SWAP s. */
export const LOD = { NEAR: 250, NEAR_IMPOSTOR: 250, HYST: 25, PREFETCH: 420, DROP: 760, FADE: 0.45, IDLE: 300, SWAP: 0.8 }

/** a landmark's near range, and the prefetch and drop that follow from it: the LOD's own where the near range is
 *  LOD.NEAR, else a hysteresis and ~100 m past it before the version is built, ~250 m more before it's dropped */
export function lodRanges(def: Pick<LandmarkDef, 'near'>) {
  const near = def.near ?? LOD.NEAR
  const prefetch = Math.max(LOD.PREFETCH, near + LOD.HYST + 100)
  return { near, prefetch, drop: Math.max(LOD.DROP, prefetch + 250) }
}

/** the page may bake impostors (?impostor=0: the geometric far version only) */
export const impostorsWanted = () => typeof location === 'undefined' || new URLSearchParams(location.search).get('impostor') !== '0'

/** a landmark's footprint on the ground, in its own frame: a mask at `cell` m over its parts' plan bounds */
export interface Footprint {
  x0: number
  z0: number
  x1: number
  z1: number
  /** the farthest any part reaches from the centre, in plan (m) */
  radius: number
  /** whether (x, z) (the landmark's frame) is on or within `grow` m of a part standing on the ground */
  covers: (x: number, z: number) => boolean
}

/**
 * Where the landmark stands on the ground: every part that comes down to it (lower than 1.5 m), as its plan outline
 * (a deck's or slope's own outline, a vessel's circle, anything else its plan bounds), grown by `grow` m. Rasterised
 * once into a grid of `cell` m, so a lookup is one read. Each ground shape is tested only over the cells of its own box
 * (testing every shape at every cell of the plan was ~7 s of the park's load).
 */
export function footprintOf(parts: readonly Part[], grow = 1.5, cell = 1): Footprint {
  let x0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let z1 = -Infinity
  let radius = 0
  const shapes: { x0: number; z0: number; x1: number; z1: number; test: (x: number, z: number) => boolean }[] = []
  for (const p of parts) {
    const b = boundsOf(p)
    x0 = Math.min(x0, b.min[0])
    z0 = Math.min(z0, b.min[2])
    x1 = Math.max(x1, b.max[0])
    z1 = Math.max(z1, b.max[2])
    for (const x of [b.min[0], b.max[0]]) for (const z of [b.min[2], b.max[2]]) radius = Math.max(radius, Math.hypot(x, z))
    if (b.min[1] > 1.5) continue
    if (p.kind === 'deck' || p.kind === 'slope') {
      const poly = p.outline
      const r2 = grow * grow
      shapes.push({
        x0: Math.min(...poly.map(([x]) => x)) - grow,
        z0: Math.min(...poly.map(([, z]) => z)) - grow,
        x1: Math.max(...poly.map(([x]) => x)) + grow,
        z1: Math.max(...poly.map(([, z]) => z)) + grow,
        test: (x, z) => nearPoly(poly, x, z, r2),
      })
    } else if (p.kind === 'vessel') {
      const r = Math.max(...p.profile.map(([q]) => q)) + grow
      shapes.push({
        x0: p.at[0] - r,
        z0: p.at[2] - r,
        x1: p.at[0] + r,
        z1: p.at[2] + r,
        test: (x, z) => (x - p.at[0]) ** 2 + (z - p.at[2]) ** 2 <= r * r,
      })
    } else {
      const [ax, , az] = b.min
      const [bx, , bz] = b.max
      shapes.push({
        x0: ax - grow,
        z0: az - grow,
        x1: bx + grow,
        z1: bz + grow,
        test: (x, z) => x >= ax - grow && x <= bx + grow && z >= az - grow && z <= bz + grow,
      })
    }
  }
  x0 -= grow
  z0 -= grow
  x1 += grow
  z1 += grow
  const w = Math.ceil((x1 - x0) / cell)
  const h = Math.ceil((z1 - z0) / cell)
  const mask = new Uint8Array(w * h)
  for (const s of shapes) {
    const i0 = Math.max(0, Math.floor((s.x0 - x0) / cell - 0.5))
    const i1 = Math.min(w - 1, Math.ceil((s.x1 - x0) / cell - 0.5))
    const j0 = Math.max(0, Math.floor((s.z0 - z0) / cell - 0.5))
    const j1 = Math.min(h - 1, Math.ceil((s.z1 - z0) / cell - 0.5))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * w + i
        if (!mask[k] && s.test(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) mask[k] = 1
      }
  }
  return {
    x0,
    z0,
    x1,
    z1,
    radius,
    covers: (x, z) => {
      const i = Math.floor((x - x0) / cell)
      const j = Math.floor((z - z0) / cell)
      return i >= 0 && j >= 0 && i < w && j < h && mask[j * w + i] === 1
    },
  }
}

/** whether (x, z) is inside a closed polygon or within √r2 of its outline (polyDist's walk, compared squared) */
function nearPoly(poly: readonly V2[], x: number, z: number, r2: number) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    const ex = xi - xj
    const ez = zi - zj
    const t = clamp(((x - xj) * ex + (z - zj) * ez) / (ex * ex + ez * ez || 1), 0, 1)
    const dx = x - xj - ex * t
    const dz = z - zj - ez * t
    if (dx * dx + dz * dz <= r2) return true
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
