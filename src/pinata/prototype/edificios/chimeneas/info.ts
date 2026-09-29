// PROTOTYPE — what's known about Fundidora's seven chimneys and the Horno Alto 1 yard round the Babcock & Wilcox one,
// for their variants: the anatomy (docs/reference/places/fundidora/chimeneas-anatomy.md), the user's twenty photos
// (images/chimeneas/user-*), the web's (images/chimeneas/*), the frame, and the stage's views (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The chimneys aren't one building: they stand over 420 × 480 m of the park's north-east. So the blueprint is one frame
// for all of them, the park's own turned nowhere (x east, z south, north −z), its origin at park (230, 330), about the
// middle of their spread. Each chimney (a group) keeps its real place in it: `SITES` below, park metres.

/** the frame's origin in the park (park metres from the garden: x east, z south) */
export const ORIGIN: V2 = [230, 330]

/** a park point → this frame */
export const L = (x: number, z: number): V2 => [x - ORIGIN[0], z - ORIGIN[1]]

/** each chimney's site (its group), park metres, and the evidence for where it is */
export const SITES = {
  // OSM node 3521729088, beside Nave Lewis's Pabellón 2 (it's also in Nave Lewis's blueprint until that round drops it)
  lewis: { park: [25.4, 238.8], name: 'Hornos Recalentadores del Molino Lewis' },
  // OSM's `historic=monument` node 3521729217 is at (198, 84); the tripod's shadow on the satellite puts its feet round
  // (199, 91), about 15 m apart
  bof: { park: [199, 91], name: 'Horno B.O.F. (la chimenea triple)' },
  // OSM nodes 3521729207 / 3521729205 / 3521729203, west to east, 33 m apart
  aceracion: { park: [343.8, 177.9], name: 'Hornos de Aceración' },
  // OSM node 3521729014, on the green between the ice-rink hall and lot E6
  m46: { park: [260.6, 331.5], name: 'Molino 46"' },
  // OSM node 3521728998, just south of the ice-rink hall (the satellite shows its plinth by a white shade sail, the
  // user's photo 3)
  m40: { park: [172.7, 361.6], name: 'Hornos Recalentadores del Molino 40"' },
  // no OSM node and no photo pins it: the official map's hotspot #11 fitted to OSM (±60 m), in the trees
  m32: { park: [98, 315], name: 'Molinos 32"–28"' },
  // no OSM node: at the east end of Las Estufas, on the south side (the user's photos 7–11, the satellite's shadows;
  // the map's hotspot #13 fits (396, 538)). It stands 1.8 m clear of the fifth stove
  bw: { park: [396, 564], name: 'Calderas Babcock & Wilcox (Horno Alto 1)' },
} satisfies Record<string, { park: V2; name: string }>

/** the Aceración three, west to east (OSM) */
export const ACERACION: V2[] = [
  [310.8, 168.1],
  [343.8, 177.9],
  [373.6, 186.7],
]

/** the tallest part (the B.O.F. tripod's mast), metres */
export const HEIGHT = 86

/** the gardener's garden (park (0, 0)) from here */
export const GARDEN_VIEW: [number, number] = [-ORIGIN[0], -ORIGIN[1]]

const at = (x: number, y: number, z: number): V3 => [x - ORIGIN[0], y, z - ORIGIN[1]]

/** the stage's camera position and target per view: the Horno Alto 1 yard from its south lawn (the user's photos 10
 *  and 11: the furnace shell, the five stoves, the B&W chimney), the B.O.F. tripod and the Aceración three from west of
 *  the Domo (the web's bof-aceracion-from-west-of-domo), from the garden, and a drone overhead with north up */
export const CAMERAS: StageViews = {
  close: { cam: at(372, 1.7, 628), target: at(372, 20, 560) },
  mid: { cam: at(40, 2, 94), target: at(250, 32, 130) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 20, 0] },
  drone: { cam: [0, 720, 60], target: [0, 0, -2] },
}
