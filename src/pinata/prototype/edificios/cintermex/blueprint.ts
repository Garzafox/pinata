// PROTOTYPE — Cintermex's blueprint: the exhibition halls, the Arcada, the convention centre, the east entrance, halls
// G/H and the service yard, the Holiday Inn to the south, and their plazas, lots and yards, as plain, typed data (no
// three.js), every part of docs/reference/places/fundidora/cintermex-anatomy.md laid out at real scale for its styles to
// build on. Tier L, walked round only (the user, 2026-09-29): the blocks are solid; the plazas, the terraces and their
// steps, the east podium and its stair, the lots and the yards are walkable. Metres; the origin is OSM way 30987005's
// centroid, ground at y = 0, north −z, east +x.
//
// ORIENTATION, and the evidence for it
// - The halls' long north edge turns 6.14° off east–west, so everything is laid out in the building's frame (./info.ts
//   N, P): u along the halls toward the park, v across them toward the north (the Arena). The satellite, rectified into
//   this frame (images/cintermex/satellite-frame-grid.jpg), puts the halls' roof on OSM's outline to a metre or two.
// - North to south: the exhibition halls (the brochure's A1–F, 276.6 × 83 m, u −125 … 149, v 0 … 89.6, their docks on
//   the north: photo 8); the Arcada's striped barrel (19.2 m wide, 22 m clear: the brochure; v −23 … −4.5 on the
//   satellite, from its west gable at u −76 to the east entrance); the convention centre (u −80 … 36.5, v −134.8 … −23)
//   west of the service yard and halls G/H (u 69 … 149, v −113 … −29.5, OSM way 1444076705); the Holiday Inn across
//   Acceso 1 (OSM ways 115482417 and 532336765; the Esri image leans its tower ~30 m east, Google's doesn't).
// - The main entrance is the south front's west end: the red space-frame portal, its glass on a red grid and its
//   lettered band, a wide flight up to a terrace, the ladle fountain in front (photos 2–4: they look north and
//   north-east; photo 14, from Av. Fundidora looking east, shows the portal edge on at the south-west corner).
// - The west side on Av. Fundidora (photos 5, 14, 15; the brochure's façade photo, looking north-north-east): the halls'
//   west front, re-clad in silver panels and black glass with the square triangle sign; the court with its flat porch
//   on V-columns before the Arcada's semicircular gable (its band of glass in red frames); the convention centre's
//   west face with its two balconies (yellow soffits, red rails), the dark glass stair drum and the yellow grille; the
//   palm lot behind the picket fence.
// - The east side on the park (photos 9–13, from the running track looking west or north): the dark granite block with
//   CINTERMEX at the Arcada's east end under a thin roof plane cantilevered to a point; the two-storey glass lobby
//   running south along G/H under a lower plane; the granite podium, its stair and the fountain trough; the halls'
//   white east wall north of it with the red frame box and the red fire stairs behind a perforated screen.
// - The Holiday Inn (photos 6, 7, 15): the oval tower of glass bands between proud maroon bands, the grey core slab at
//   its east end lettered Holiday Inn, the rubble-stone wedge falling south from it, the low teal wings under
//   terracotta roofs.
// - Neighbours meet by overlapping (the Arcada runs 0.3 m into the halls and the convention centre either side;
//   blocks that abut run 0.3 m into each other), never face to face in one plane.
//
// CONNECTION: every part reaches the ground through parts it touches, and the kit's checkBlueprint (../kit/check.ts,
// with this building's SPEC, at the end) proves it, with Cintermex's own rules: the Arcada's flanks are closed by its
// neighbours all along it; the hotel's bands stand proud of its glass all round.
import { type BlueprintSpec, RAMP_FOOT, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo, polyDist } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Group, Hall, Part, Pipe, Role, Sign, Slope, Stair, Truss, V2, V3, Vessel, Wall } from '../kit/parts'
import { AXIS, FACING, HALL_U, N, P, YAW_U } from './info'

/** Cintermex's groups (the anatomy's parts) */
export type CintermexGroup = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7'
export const GROUPS: Record<CintermexGroup, string> = {
  C1: 'the exhibition halls: the block, the re-clad west front and its sign, the dock canopy, the east wall\'s red frame, screen and fire stairs',
  C2: 'the Arcada: the striped barrel, its two gables, the west glass, the porch on V-columns and the lobby under it',
  C3: 'the convention centre: the block, its penthouse, the west balconies, stair drum and grille, the south terrace, steps, red portal, glass, lettering and flags',
  C4: 'the east entrance: the granite block and its letters, the two roof planes, the glass lobby, the podium, its stair and the fountain trough',
  C5: 'halls G/H, their dock, the Arcada\'s south aisle and the service yard\'s chillers and screen',
  C6: 'the Holiday Inn: the banded oval tower, the core slab and its sign, the stone wedge, the low wings',
  C7: 'the ground: the south plaza and the ladle fountain, the west court and lot with its planters and fence, the yards and the east apron',
}

// ── the dimensions (the building's frame, ./info.ts) ─────────────────────────────────────────────────────────────

/** the Arcada: its walls (v, each running 0.3 m into its neighbour), where its vault springs, its ends (u) */
const AV0 = -23.3
const AV1 = -4.2
const AVC = (AV0 + AV1) / 2
const AR = (AV1 - AV0) / 2
const SPRING = 16
const AUW = -76
const AUE = 153
/** the gables stand GABLE proud of the barrel all round, GABLE_T thick */
const GABLE = 0.4
const GABLE_T = 0.8

/** the blocks' heights */
const H_HALLS = 15
const H_FRONT = 18
const H_CONV = 21
/** the south-west corner is cut back to the facet up to H_CUT; above it the corner overhangs */
const H_CUT = 15.5
const H_GH = 13
const H_GRANITE = 17
const H_LOBBY = 12

/** paving tops over the ground (10 cm) */
const PAVE = 0.1
/** the south terrace's top, the east podium's */
const TERRACE = 1.0
const PODIUM = 3

/** the Holiday Inn: its floors' bands (their tops), its roof */
const HOTEL_TOP = 32
const BANDS = Array.from({ length: 9 }, (_, k) => 4.6 + 3.4 * k)
const BAND_T = 1.1
const BAND_OUT = 0.45

/** the massing's tints */
const PAINT = {
  /** the halls' dark patterned cladding (north), their white east wall is the style's */
  halls: '#8b8f95',
  /** the re-clad west front's silver panels, its black mirror glass */
  silver: '#bfc3c6',
  black: '#20262c',
  /** white-grey tile */
  tile: '#e4e4df',
  /** the Arcada's white metal (its stripes are the style's) */
  vault: '#eef0f0',
  /** the red space frame, the red frames and rails */
  red: '#cc2f2a',
  /** the balconies' yellow soffits, the grille */
  yellow: '#e8c23a',
  /** the V-columns' beige */
  beige: '#d8c6a4',
  /** dark glass (the stair drum) and the lobby's pale green glass */
  darkGlass: '#1d2833',
  greenGlass: '#8fb4a8',
  /** the east block's granite */
  granite: '#35373c',
  /** the hotel's maroon bands, its teal wings, their terracotta roofs, its core's concrete, the rubble stone */
  maroon: '#7a2c2c',
  teal: '#3f9a98',
  terracotta: '#b85a3c',
  core: '#9fa19e',
  stone: '#a88f78',
  /** the ladle's rust, the pool's ochre rim, corten */
  rust: '#7e4a2c',
  ochre: '#c9a04a',
  water: '#7eaac0',
  paving: '#d4cfc4',
  asphalt: '#5d6066',
  plant: '#8a8e92',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders in the frame ─────────────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1, h tall */
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
const rectUV = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
/** a floor on the ground: its top at y, solid down to the ground */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number): Deck => ({
  kind: 'deck', id, group, role, y, thick: y, rails: false, outline: outline.map(([u, v]) => P(u, v)),
})
/** a flat-topped cylinder r across at (u, v), from y0 to y1 */
const drum = (id: string, group: Group, role: Role, u: number, v: number, r: number, y0: number, y1: number, sides = 28): Vessel => ({
  kind: 'vessel', id, group, role, at: N(u, y0, v), profile: [[0, 0], [r, 0], [r, y1 - y0], [0, y1 - y0]], sides,
})
/** a board facing the plan direction (du, dv), its back flush on the wall at (u, y, v) */
const sign = (id: string, group: Group, role: Role, text: string, [u, y, v]: V3, [du, dv]: V2, size: [number, number]): Sign => ({
  kind: 'sign', id, group, role, text, at: N(u, y, v), yaw: FACING(du, dv), size,
})
/** a roof sheet on four plan corners (u, v) at y (its top: it hangs its thickness under them) */
const sheet = (id: string, group: Group, role: Role, corners: V2[], y: number, thick: number, posts = false): Canopy => {
  const [a, b, c, d] = corners.map(([u, v]) => N(u, y, v))
  return { kind: 'canopy', id, group, role, corners: [a!, b!, c!, d!], thick, posts }
}
const beam = (id: string, group: Group, role: Role, from: V3, to: V3, w: number, d = w): Beam => ({
  kind: 'beam', id, group, role, from: N(...from), to: N(...to), width: w, depth: d, yaw: YAW_U,
})
const wall = (id: string, group: Group, role: Role, [u0, v0]: V2, [u1, v1]: V2, height: number, thick: number, rail = 0): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail,
})
/** a flight up from (u, y, v) to (u, y, v), no handrails (the broad granite and stone flights of the photos) */
const flight = (id: string, group: Group, role: Role, from: V3, to: V3, width: number): Stair => ({
  kind: 'stair', id, group, role, from: N(...from), to: N(...to), width, rails: false,
})
/** a slope over a plan outline (u, v), its plane through three points (u, y, v), no holes */
const slope = (id: string, group: Group, role: Role, outline: V2[], plane: V3[]): Slope => {
  const [a, b, c] = plane.map(([u, y, v]) => N(u, y, v))
  return { kind: 'slope', id, group, role, outline: outline.map(([u, v]) => P(u, v)), plane: [a!, b!, c!], holes: [] }
}
/** a ring (u, v) pushed out by d at every vertex (a convex ring: along each vertex's mean normal) */
function inflate(ring: V2[], d: number): V2[] {
  const n = ring.length
  const [cu, cv] = [ring.reduce((a, q) => a + q[0], 0) / n, ring.reduce((a, q) => a + q[1], 0) / n]
  return ring.map(([u, v], i) => {
    const [pu, pv] = ring[(i + n - 1) % n]!
    const [nu, nv] = ring[(i + 1) % n]!
    // the vertex's normal: perpendicular to the chord through its neighbours, pointing away from the middle
    let [x, y] = [nv - pv, -(nu - pu)]
    const l = Math.hypot(x, y) || 1
    ;[x, y] = [x / l, y / l]
    if (x * (u - cu) + y * (v - cv) < 0) [x, y] = [-x, -y]
    return [u + x * d, v + y * d]
  })
}
/** a ring (u, v) rounded by Chaikin's corner cutting */
function chaikin(ring: V2[], passes: number): V2[] {
  let r = ring
  for (let k = 0; k < passes; k++) {
    const n = r.length
    r = r.flatMap(([u, v], i) => {
      const [nu, nv] = r[(i + 1) % n]!
      return [[u * 0.75 + nu * 0.25, v * 0.75 + nv * 0.25], [u * 0.25 + nu * 0.75, v * 0.25 + nv * 0.75]] as V2[]
    })
  }
  return r
}
/** the Arcada's section (x across it, +x toward +v; y up): walls to SPRING, a semicircle over them, r across */
function arch(r: number): V2[] {
  const out: V2[] = [[-r, 0], [r, 0], [r, SPRING]]
  for (let k = 1; k < 16; k++) out.push([r * Math.cos((k / 16) * Math.PI), SPRING + r * Math.sin((k / 16) * Math.PI)])
  out.push([-r, SPRING])
  return out
}

// ── C1 · the exhibition halls ─────────────────────────────────────────────────────────────────────────────────────

function halls(): Part[] {
  return [
    paint(box('halls', 'C1', 'grey', [-125.5, -4.5, 149, 89.6], 0, H_HALLS), PAINT.halls),
    // the re-clad west front, its two runs of black mirror glass (0.35 m proud) either side of the sign
    paint(box('front-west', 'C1', 'grey', [-135, -6.5, -125.2, 84.6], 0, H_FRONT), PAINT.silver),
    paint(box('front-glass-n', 'C1', 'glass', [-135.35, 34, -134.9, 58], 6, 11), PAINT.black),
    paint(box('front-glass-s', 'C1', 'glass', [-135.35, 3, -134.9, 16], 6, 11), PAINT.black),
    sign('sign-front', 'C1', 'white', 'CINTERMEX', [-135, 11.5, 25], [-1, 0], [11, 11]),
    // the docks' flat canopy at the north face's west end, on posts
    paint(sheet('dock-canopy-n', 'C1', 'grey', rectUV(-118, 89.6, -58, 97), 6.2, 0.4, true), PAINT.plant),
    // the east wall: the red frame box high at its north end, the perforated screen and the red fire stairs behind it
    paint(box('frame-red', 'C1', 'accent', [148.8, 68, 150.6, 78], 9, 5), PAINT.red),
    paint(wall('screen-east', 'C1', 'white', [152.2, 18], [152.2, 62], 3.2, 0.25), PAINT.tile),
    ...[22, 46].flatMap((v0): Part[] => [
      paint(flight(`stair-fire-${v0}`, 'C1', 'accent', [150.6, 0, v0], [150.6, 5.4, v0 + 9], 1.8), PAINT.red),
      paint({ ...floor(`landing-fire-${v0}`, 'C1', 'accent', rectUV(149, v0 + 9, 152, v0 + 11.5), 5.4), thick: 0.3, rails: [true, true, true, false] }, PAINT.red),
    ]),
  ]
}

// ── C2 · the Arcada ───────────────────────────────────────────────────────────────────────────────────────────────

function arcada(): Part[] {
  const vault: Hall = {
    kind: 'hall', id: 'arcada', group: 'C2', role: 'white', at: P((AUW + AUE) / 2, AVC), yaw: HALL_U, length: AUE - AUW, width: 2 * AR,
    eaves: SPRING, ridge: SPRING + AR, section: arch(AR),
  }
  const gable = (id: string, u: number): Hall => ({
    kind: 'hall', id, group: 'C2', role: 'white', at: P(u, AVC), yaw: HALL_U, length: GABLE_T, width: 2 * (AR + GABLE),
    eaves: SPRING, ridge: SPRING + AR + GABLE, section: arch(AR + GABLE),
  })
  // the east end: an apse, a half-round wall to the spring under a quarter dome, closing the barrel (the drone and
  // park photos: a smooth white rounded end over the granite block)
  const quarter = Array.from({ length: 9 }, (_, k): [number, number] => [AR * Math.cos((k / 16) * Math.PI), SPRING + AR * Math.sin((k / 16) * Math.PI)])
  const aU = Math.PI / 2 - AXIS
  const apse: Vessel = {
    kind: 'vessel', id: 'arcada-apse', group: 'C2', role: 'white', at: N(AUE, 0, AVC), profile: [[0, 0], [AR, 0], ...quarter.slice(0, -1), [0, SPRING + AR]],
    sides: 16, sweep: [aU - Math.PI / 2, aU + Math.PI / 2],
  }
  // the porch on V-columns before the west gable: its sheet over the court's east end, three V's along its west edge
  const PORCH = { u0: -106, u1: AUW - GABLE_T / 2 - 0.1, v0: -31, v1: -5, y: 8, t: 0.4 }
  const vs = [-26, -18, -10].flatMap((v): Part[] =>
    [-1, 1].map((s) => paint(beam(`porch-v-${v}-${s < 0 ? 's' : 'n'}`, 'C2', 'white', [-104, PAVE + 0.06, v], [-104, PORCH.y - PORCH.t, v + s * 2.4], 0.45), PAINT.beige)),
  )
  return [
    paint(vault, PAINT.vault),
    paint(gable('arcada-gable-w', AUW - GABLE_T / 2 + 0.2), PAINT.tile),
    paint(apse, PAINT.vault),
    // the west gable's band of glass in red frames, 0.3 m proud of it, to 20 m
    paint(box('arcada-glass-w', 'C2', 'glass', [AUW - GABLE_T + 0.2 - 0.35, AVC - 4.25, AUW - GABLE_T + 0.2 + 0.05, AVC + 4.25], PORCH.y + 0.1, 20 - PORCH.y - 0.1), PAINT.darkGlass),
    paint(sheet('porch-west', 'C2', 'white', rectUV(PORCH.u0, PORCH.v0, PORCH.u1, PORCH.v1), PORCH.y, PORCH.t), PAINT.tile),
    ...vs,
    // the glass lobby under the porch, against the gable's foot
    paint(box('lobby-west', 'C2', 'glass', [-86, -21, AUW - GABLE_T + 0.2 + 0.05, -6.5], PAVE, PORCH.y - PORCH.t - PAVE - 0.06), PAINT.darkGlass),
    sign('sign-lobby-west', 'C2', 'white', 'CINTERMEX', [-86, 5.2, -13.75], [-1, 0], [7, 1]),
  ]
}

// ── C3 · the convention centre ────────────────────────────────────────────────────────────────────────────────────

/** the south-west corner's glazed facet, cut at 45° (the user: the red frame stands at an angle into the corner; the
 *  photos from the south-west and the satellite's diagonal red band): its ends on the west and south faces, its middle */
const FA: V2 = [-80, -117.8]
const FB: V2 = [-63, -134.8]
const FC: V2 = [(FA[0] + FB[0]) / 2, (FA[1] + FB[1]) / 2]
const FL = Math.hypot(FB[0] - FA[0], FB[1] - FA[1])
/** along the facet (toward its south end) and out of it (south-west) */
const FD: V2 = [Math.SQRT1_2, -Math.SQRT1_2]
const FN: V2 = [-Math.SQRT1_2, -Math.SQRT1_2]
/** a point d along the facet and n out of it, from its middle */
const onFacet = (d: number, n: number): V2 => [FC[0] + FD[0] * d + FN[0] * n, FC[1] + FD[1] * d + FN[1] * n]
/** the yaw that turns a block's (or an upright lattice's) local x to the plan direction (du, dv) */
const yawAlong = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(-z, x)
}
/** a block centred on (u, v), its local x along (du, dv), lx by lz in plan, from y0, h tall */
const boxTurned = (id: string, group: Group, role: Role, [u, v]: V2, [du, dv]: V2, lx: number, lz: number, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N(u, y0, v), size: [lx, h, lz], yaw: yawAlong(du, dv),
})

function convention(): Part[] {
  // the red portal on the diagonal: two lattice legs on the terrace PN out from the facet, a lattice head across their
  // tops, and a lattice roof from the head back into the corner
  const PN = 5
  const PD = 13.5
  const TOP = H_CUT - 0.3
  const legs = [-PD, PD].map((d, i): Truss => {
    const [u, v] = onFacet(d, PN)
    return { kind: 'truss', id: `portal-leg-${i ? 'e' : 'w'}`, group: 'C3', role: 'accent', from: N(u, TERRACE, v), to: N(u, TOP, v), width: 4.5, depth: 3, yaw: yawAlong(...FD) }
  })
  const [h0, h1] = [onFacet(-PD, PN), onFacet(PD, PN)]
  const head: Truss = { kind: 'truss', id: 'portal-head', group: 'C3', role: 'accent', from: N(h0[0], TOP - 2.25, h0[1]), to: N(h1[0], TOP - 2.25, h1[1]), width: 3, depth: 4.5 }
  const [r0, r1] = [onFacet(0, PN + 1.5), onFacet(0, 0.3)]
  const roof: Truss = { kind: 'truss', id: 'portal-roof', group: 'C3', role: 'accent', from: N(r0[0], TOP - 0.75, r0[1]), to: N(r1[0], TOP - 0.75, r1[1]), width: 2 * PD + 4.5, depth: 1.5 }
  const facet = wall('facet', 'C3', 'white', onFacet(-FL / 2 - 0.3, 0), onFacet(FL / 2 + 0.3, 0), H_CUT, 0.5)
  // over the facet the corner stands whole: the top floors overhang the cut, their soffit a grey space frame (the 2012
  // photo from beside the steps)
  const overhang = { ...floor('overhang-sw', 'C3', 'white', [FA, [-80, -134.8], FB], H_CONV), thick: H_CONV - H_CUT }
  const [su, sv] = onFacet(0, 0.25)
  const [fu, fv] = onFacet(-PD - 3, 3)
  const [gu, gv] = onFacet(-PD - 3, 7.5)
  return [
    // two solid blocks round the cut corner (a deck would be a floor to the walker, which lifts out of one it sinks
    // into): the main block from the facet's south end east, the west wing north of its west end; the notch behind the
    // facet between them is closed by the facet and roofed by the styles
    paint(box('convention', 'C3', 'white', [FB[0] - 0.3, -134.8, 36.5, -23.0], 0, H_CONV), PAINT.tile),
    paint(box('convention-w', 'C3', 'white', [-80, FA[1], FB[0], -23.0], 0, H_CONV), PAINT.tile),
    paint(facet, PAINT.tile),
    paint(overhang, PAINT.tile),
    paint(box('penthouse', 'C3', 'white', [-34, -97, -15, -69], H_CONV - 0.3, 5.3), PAINT.tile),
    // the block between the court and the lot, on to the convention centre
    paint(box('court-block', 'C3', 'grey', [-134.4, -41.2, -79.7, -33.1], 0, 3.5), PAINT.silver),
    // the west face, north to south: two balconies (yellow soffits, red rails), the dark glass stair drum, the yellow grille
    ...[5, 10].map((y) => paint({ ...floor(`balcony-w-${y}`, 'C3', 'white', rectUV(-83, -98, -80, -45), y), thick: 0.45, rails: [true, false, true, true], railRole: 'accent' as Role }, PAINT.yellow)),
    paint(drum('stair-drum', 'C3', 'glass', -80.4, -103, 3.2, 0, H_CONV + 2), PAINT.darkGlass),
    paint(box('grille', 'C3', 'accent', [-80.4, -114.5, -79.9, -107.5], 6, 7), PAINT.yellow),
    // the facet: the terrace and its steps, the portal, the glass on its red grid, the doors, the lettered band
    paint(floor('terrace-south', 'C3', 'concrete', [onFacet(-PD - 5, 0.3), onFacet(PD + 5, 0.3), onFacet(PD + 5, 9), onFacet(-PD - 5, 9)], TERRACE), PAINT.paving),
    paint({ ...flight('steps-south', 'C3', 'concrete', [0, PAVE, 0], [0, TERRACE, 0], 30), from: N(...onFacetY(0, 13, PAVE)), to: N(...onFacetY(0, 9, TERRACE)) }, PAINT.paving),
    ...legs.map((l) => paint(l, PAINT.red)),
    paint(head, PAINT.red),
    paint(roof, PAINT.red),
    paint(boxTurned('portal-glass', 'C3', 'glass', onFacet(0, 0.4), FD, 15, 0.5, 5, 8.5), PAINT.darkGlass),
    paint(boxTurned('doors-south', 'C3', 'glass', onFacet(0, 0.4), FD, 14, 0.5, TERRACE, 2.3), PAINT.darkGlass),
    sign('sign-south', 'C3', 'white', 'CENTRO INTERNACIONAL DE NEGOCIOS', [su, 3.9, sv], FN, [15, 1.1]),
    // two flags on poles on the terrace, west of the portal
    ...[[fu, fv], [gu, gv]].flatMap(([u, v], i): Part[] => [
      paint(drum(`flagpole-${i}`, 'C3', 'steel', u!, v!, 0.09, TERRACE, 13, 8), PAINT.plant),
      box(`flag-${i}`, 'C3', i ? 'white' : 'green', [u! + 0.09, v! - 0.03, u! + 2.5, v! + 0.03], 11.2, 1.6),
    ]),
  ]
}

/** a point d along the facet, n out of it, at height y: (u, y, v) */
const onFacetY = (d: number, n: number, y: number): V3 => {
  const [u, v] = onFacet(d, n)
  return [u, y, v]
}

// ── C4 · the east entrance ────────────────────────────────────────────────────────────────────────────────────────

function eastEntrance(): Part[] {
  return [
    paint(box('granite', 'C4', 'steel', [148.7, -26, 163, -3.8], 0, H_GRANITE), PAINT.granite),
    sign('sign-east', 'C4', 'white', 'CINTERMEX', [163, 14, -14.9], [1, 0], [11, 1.6]),
    // the upper roof plane over the block, cantilevered east to a point at its north-east corner
    paint(sheet('roof-plane', 'C4', 'white', [[148.7, -27], [171, -27], [178, -2], [148.7, -2]], H_GRANITE + 0.66, 0.6), PAINT.tile),
    // the glass lobby along G/H and its lower roof plane
    paint(box('lobby-east', 'C4', 'glass', [148.7, -107, 160, -26], 0, H_LOBBY), PAINT.greenGlass),
    paint(sheet('roof-lobby', 'C4', 'white', rectUV(148.7, -108, 166, -26.2), H_LOBBY + 0.56, 0.5), PAINT.tile),
    // the granite podium, its stair from the park, the fountain trough at its foot
    paint(floor('podium-east', 'C4', 'concrete', rectUV(162.7, -25.4, 172.3, -4.5), PODIUM), PAINT.granite),
    paint(flight('stair-east', 'C4', 'concrete', [181, PAVE, -14.5], [172, PODIUM, -14.5], 7), PAINT.granite),
    ...trough(172, 175.6, -24.5, -18.5),
    // the white ramp from the podium down along the lobby's front, 1:12
    paint(slope('ramp-east', 'C4', 'white', rectUV(168.2, -60.6, 172, -25), [[168.2, RAMP_FOOT, -60.6], [172, RAMP_FOOT, -60.6], [172, PODIUM, -25]]), PAINT.tile),
  ]
}

/** a shallow rimmed trough of water in front of the podium: four corten rims, the water 6 cm under them */
function trough(u0: number, u1: number, v0: number, v1: number): Part[] {
  const H = 0.55
  const T = 0.25
  const h = T / 2
  return [
    paint(wall('trough-rim-w', 'C4', 'rust', [u0 + h, v0], [u0 + h, v1], H, T), PAINT.rust),
    paint(wall('trough-rim-e', 'C4', 'rust', [u1 - h, v0], [u1 - h, v1], H, T), PAINT.rust),
    paint(wall('trough-rim-s', 'C4', 'rust', [u0 + T, v0 + h], [u1 - T, v0 + h], H, T), PAINT.rust),
    paint(wall('trough-rim-n', 'C4', 'rust', [u0 + T, v1 - h], [u1 - T, v1 - h], H, T), PAINT.rust),
    paint({ ...floor('water-trough', 'C4', 'glass', rectUV(u0 + T, v0 + T, u1 - T, v1 - T), H - 0.06), thick: 0.3 }, PAINT.water),
  ]
}

// ── C5 · halls G/H and the service yard ───────────────────────────────────────────────────────────────────────────

function hallsGH(): Part[] {
  const chillers: Part[] = []
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const u = 42 + j * 12
      const v = -48 - i * 16
      chillers.push(paint(box(`chiller-${i}-${j}`, 'C5', 'grey', [u, v - 5, u + 8, v], PAVE, 3.2), PAINT.plant))
    }
  return [
    paint(box('halls-gh', 'C5', 'white', [69, -97.9, 149.3, -29.5], 0, H_GH), PAINT.tile),
    paint(box('dock-gh', 'C5', 'grey', [69.04, -113, 149, -97.6], 0, 6), PAINT.silver),
    paint(sheet('dock-canopy-gh', 'C5', 'grey', rectUV(75, -119.5, 143, -112.7), 5.6, 0.35, true), PAINT.plant),
    paint(box('arcada-aisle', 'C5', 'white', [36.2, -29.8, 148.9, -23.04], 0, 10), PAINT.tile),
    ...chillers,
    // parking tower E5 (2015, seven levels) south of the chillers, between the convention centre and G/H
    paint(box('parking-e5', 'C5', 'concrete', [36.2, -133.8, 69.3, -68], 0, 20.5), PAINT.core),
  ]
}

// ── C6 · the Holiday Inn ──────────────────────────────────────────────────────────────────────────────────────────

/** the tower's OSM outline (way 115482417) in the frame, rounded */
const TOWER: V2[] = chaikin(
  [[-35.4, -204.7], [-48.1, -208.8], [-57.6, -216], [-60.5, -226.9], [-55.8, -237.7], [-48.3, -243.3], [-37.9, -243.5], [-0.6, -234.8], [7.5, -231.2], [11.1, -224.5], [12, -212.9], [7.2, -204.1], [-0.5, -199.6], [-10.1, -199.1], [-21.1, -201.1]],
  2,
)

function hotel(): Part[] {
  const band = inflate(TOWER, BAND_OUT)
  const wedge: Hall = {
    kind: 'hall', id: 'stone-wedge', group: 'C6', role: 'concrete', at: P(-30, -247.9), yaw: HALL_U, length: 10, width: 13, eaves: 0, ridge: 15,
    section: [[-6.5, 0], [6.5, 0], [6.5, 15]],
  }
  const wing = (id: string, u: number, v: number, length: number, width: number): Hall => ({
    kind: 'hall', id, group: 'C6', role: 'bluegrey', at: P(u, v), yaw: HALL_U, length, width, eaves: 8.5, ridge: 10,
  })
  return [
    paint(floor('tower', 'C6', 'glass', TOWER, HOTEL_TOP), PAINT.greenGlass),
    ...BANDS.map((y, k) => paint({ ...floor(`band-${k}`, 'C6', 'rust', band, y), thick: BAND_T }, PAINT.maroon)),
    paint(box('tower-roof-plant', 'C6', 'grey', [-32, -226, -16, -214], HOTEL_TOP - 0.2, 3.2), PAINT.plant),
    paint(box('pylon', 'C6', 'concrete', [-34, -249, -26, -194], 0, HOTEL_TOP + 8), PAINT.core),
    paint(sign('sign-hotel', 'C6', 'green', 'Holiday Inn', [-26, 36.5, -221.5], [1, 0], [14, 3]), PAINT.teal),
    paint(sign('sign-hotel-w', 'C6', 'green', 'Holiday Inn', [-34, 36.5, -221.5], [-1, 0], [14, 3]), PAINT.teal),
    ...skybridge(),
    paint(wedge, PAINT.stone),
    paint(wing('wing-w', -66, -254.5, 30, 21), PAINT.teal),
    paint(wing('wing-e', -21, -259, 46, 27), PAINT.teal),
  ]
}

/** the enclosed skybridge from the hotel's north face to the convention centre's south front (OSM way 1262980994): a
 *  concrete box beam on two tan piers flaring at their heads, a glazed arched tube on it */
function skybridge(): Part[] {
  const a: V2 = [-11.9, -199.4]
  const b: V2 = [-29.5, -134.9]
  const Y = 7.8
  const T = 1.6
  const W = 3.6
  const [du, dv] = [b[0] - a[0], b[1] - a[1]]
  const L = Math.hypot(du, dv)
  const [nu, nv] = [-dv / L, du / L]
  const at = (t: number, s: number): V2 => [a[0] + du * t + nu * s * W / 2, a[1] + dv * t + nv * s * W / 2]
  const [x0, z0] = P(...a)
  const [x1, z1] = P(...b)
  const tube: Hall = {
    kind: 'hall', id: 'skybridge-tube', group: 'C6', role: 'glass', at: P(a[0] + du / 2, a[1] + dv / 2), base: Y, yaw: Math.atan2(x1 - x0, z1 - z0),
    length: L - 1.2, width: W - 0.4, eaves: 1.1, ridge: 2.6,
    section: [[-1.6, 0], [1.6, 0], [1.6, 1.1], ...Array.from({ length: 7 }, (_, k): V2 => [1.6 * Math.cos(((k + 1) / 8) * Math.PI), 1.1 + 1.5 * Math.sin(((k + 1) / 8) * Math.PI)]), [-1.6, 1.1]],
  }
  return [
    paint({ ...floor('skybridge', 'C6', 'concrete', [at(-0.02, -1), at(1.01, -1), at(1.01, 1), at(-0.02, 1)], Y), thick: T }, PAINT.core),
    paint(tube, PAINT.greenGlass),
    ...[0.33, 0.67].map((t, i) => {
      const [u, v] = at(t, 0)
      return paint(beam(`skybridge-pier-${i}`, 'C6', 'concrete', [u, 0, v], [u, Y - T, v], 1.4, 2.2), PAINT.beige)
    }),
  ]
}

// ── C7 · the ground ───────────────────────────────────────────────────────────────────────────────────────────────

/** a round fountain at (U, V) r across: its ochre rim, the water 6 cm under it; with a pour direction, the riveted ladle
 *  tipped to pour that way between two posts it rests on, the beam across their heads, a gear wheel on one post */
function fountain(id: string, U: number, V: number, r: number, pour: V2 | null): Part[] {
  const RIM = 0.55
  const out: Part[] = [
    paint({ ...drum(`${id}-rim`, 'C7', 'rust', U, V, r, 0, RIM, 40), profile: [[r - 0.5, 0], [r, 0], [r, RIM], [r - 0.5, RIM]] }, PAINT.ochre),
    paint({ ...floor(`water-${id}`, 'C7', 'glass', Array.from({ length: 40 }, (_, k): V2 => [U + (r - 0.45) * Math.cos((k / 40) * Math.PI * 2), V + (r - 0.45) * Math.sin((k / 40) * Math.PI * 2)]), RIM - 0.06), thick: 0.35 }, PAINT.water),
  ]
  if (!pour) return out
  const tilt = (35 * Math.PI) / 180
  const [dx, dz] = P(...pour)
  const axis: V3 = [dx * Math.sin(tilt), Math.cos(tilt), dz * Math.sin(tilt)]
  const mid = N(U, 3.4, V)
  const at: V3 = [mid[0] - axis[0] * 1.7, mid[1] - axis[1] * 1.7, mid[2] - axis[2] * 1.7]
  // the posts stand either side, across the pour
  const [pu, pv]: V2 = [-pour[1], pour[0]]
  const post = (s: number): V2 => [U + pu * 2.1 * s, V + pv * 2.1 * s]
  const [a, b] = [post(-1), post(1)]
  const [gx, gz] = P(-pu, -pv)
  const gear: Vessel = { kind: 'vessel', id: `${id}-gear`, group: 'C7', role: 'rust', at: N(a[0] - pu * 0.3, 2.9, a[1] - pv * 0.3), axis: [gx, 0, gz], profile: [[0, 0], [1.7, 0], [1.7, 0.22], [0, 0.22]], sides: 20 }
  out.push(
    paint(beam(`${id}-post-a`, 'C7', 'rust', [a[0], RIM - 0.06, a[1]], [a[0], 6.8, a[1]], 0.6), PAINT.rust),
    paint(beam(`${id}-post-b`, 'C7', 'rust', [b[0], RIM - 0.06, b[1]], [b[0], 6.8, b[1]], 0.6), PAINT.rust),
    paint(beam(`${id}-beam`, 'C7', 'rust', [a[0], 6.8, a[1]], [b[0], 6.8, b[1]], 0.6), PAINT.rust),
    paint({ kind: 'vessel', id, group: 'C7', role: 'rust', at, axis, profile: [[0, 0], [1.6, 0], [2.0, 3.2], [2.12, 3.4]], sides: 20 } satisfies Vessel, PAINT.rust),
    // its trunnions, out through the posts past the rim, and its bail: an arch from one to the other over the beam, as
    // the steel mill hung it from its crane
    ...[-1, 1].map((sg) => paint({ kind: 'pipe', id: `${id}-trunnion-${sg < 0 ? 'a' : 'b'}`, group: 'C7', role: 'rust', r: 0.22, points: [N(U + pu * 1.5 * sg, 3.4, V + pv * 1.5 * sg), N(U + pu * 2.55 * sg, 3.4, V + pv * 2.55 * sg)] } satisfies Pipe, PAINT.rust)),
    paint({ kind: 'pipe', id: `${id}-bail`, group: 'C7', role: 'rust', r: 0.16, points: Array.from({ length: 9 }, (_, k): V3 => {
      const t = (k / 8) * Math.PI
      const s = -Math.cos(t)
      return N(U + pu * 2.5 * s, 3.4 + 4.8 * Math.sin(t), V + pv * 2.5 * s)
    }) } satisfies Pipe, PAINT.rust),
    paint(gear, PAINT.rust),
  )
  return out
}

function ground(): Part[] {
  const planters: Part[] = []
  for (const v of [-58, -80, -102]) for (const u of [-134, -120, -106, -93]) planters.push(paint(drum(`planter-${u}-${v}`, 'C7', 'concrete', u, v, 1.1, PAVE, 0.8, 16), PAINT.paving))
  return [
    paint(floor('plaza-south', 'C7', 'concrete', [[-137, -116.2], [-80.3, -116.2], [FA[0] - 0.2, FA[1] + 0.2], [FB[0] - 0.3, FB[1] - 0.1], [36.5, -134.9], [36.5, -197.5], [-105, -197.5], [-105, -152], [-137, -152]], PAVE), PAINT.paving),
    // (the plaza leaves the park's Acceso 1 gate, u −128 … −117, v −177 … −156, on the park's ground)
    // the three round fountains of OSM (ways 1262980990–2): the portal's ladle on its diagonal, the Olla de Fundición
    // #4 north of the hotel, a plain one by Acceso 1
    ...fountain('olla-portal', -111.5, -146.8, 6.7, FN),
    ...fountain('olla-4', -72, -187.6, 6.7, [0, -1]),
    ...fountain('pool-acceso', -112.3, -187.2, 6.7, null),
    paint(floor('court-west', 'C7', 'concrete', rectUV(-146, -33.1, -76.4, -6.5), PAVE), PAINT.paving),
    paint(floor('lot-west', 'C7', 'concrete', rectUV(-146, -116, -80.3, -41.2), PAVE), PAINT.asphalt),
    ...planters,
    // the steel picket fence along the avenue, its red gates
    paint(wall('fence-west-n', 'C7', 'steel', [-145.8, -41.2], [-145.8, -80], 2.5, 0.08, 0.18), PAINT.black),
    paint(wall('gate-west', 'C7', 'accent', [-145.8, -80], [-145.8, -88], 2.2, 0.08, 0.14), PAINT.red),
    paint(wall('fence-west-s', 'C7', 'steel', [-145.8, -88], [-145.8, -116], 2.5, 0.08, 0.18), PAINT.black),
    paint(floor('yard-north', 'C7', 'concrete', rectUV(-125.5, 89.6, 149, 105), PAVE), PAINT.asphalt),
    paint(floor('yard-service', 'C7', 'concrete', rectUV(36.5, -68.3, 69, -29.8), PAVE), PAINT.asphalt),
    paint(floor('yard-dock-gh', 'C7', 'concrete', rectUV(69.3, -130, 149, -113), PAVE), PAINT.asphalt),
    paint(floor('apron-east', 'C7', 'concrete', rectUV(160, -107, 168, -25), PAVE), PAINT.paving),
  ]
}

export const PARTS: Part[] = [...halls(), ...arcada(), ...convention(), ...eastEntrance(), ...hallsGH(), ...hotel(), ...ground()]

// ── Cintermex's own rules ─────────────────────────────────────────────────────────────────────────────────────────

/** the Arcada's flanks are closed all along it: just inside each of its walls, from the ground to a metre under its
 *  neighbours' roofs, a block other than the Arcada holds the point (no slot open to the sky between the barrel and
 *  the halls, the convention centre, the aisle or the granite block) */
function arcadaFlanks(parts: Part[]): string[] {
  const a = parts.find((p) => p.id === 'arcada')
  if (!a) return []
  const out: string[] = []
  const others = parts.filter((p) => p !== a && (p.kind === 'box' || p.kind === 'hall' || p.kind === 'deck'))
  for (const v of [AV1 - 0.15, AV0 + 0.15])
    for (let u = AUW + 1; u <= AUE - 1; u += 4)
      for (const y of [1, 6]) {
        const q = N(u, y, v)
        if (!others.some((o) => distanceTo(o, q) <= 1e-6)) {
          out.push(`arcada: its ${v > AVC ? 'north' : 'south'} flank is open at u ${u.toFixed(0)}, y ${y}`)
          return out
        }
      }
  return out
}

/** each end of the Arcada is closed: the barrel's end section (its walls and its arch, at the end of its length) lies on
 *  the west gable and on the east apse, within the kit's joint slack */
function arcadaEnds(parts: Part[]): string[] {
  const out: string[] = []
  for (const [id, u] of [['arcada-gable-w', AUW], ['arcada-apse', AUE]] as const) {
    const end = parts.find((p) => p.id === id)
    if (!end) continue
    const worst = Math.max(...arch(AR).map(([x, y]) => distanceTo(end, N(u, Math.max(0.05, y - 0.05), AVC + x * 0.98))))
    if (worst > 0.12) out.push(`arcada: its ${u < 0 ? 'west' : 'east'} end stands ${worst.toFixed(2)} m open against ${id}`)
  }
  return out
}

/** every band of the hotel stands proud of its glass all round (BAND_OUT at every vertex, less 10 cm) */
function bandsProud(parts: Part[]): string[] {
  const t = parts.find((p) => p.id === 'tower')
  if (t?.kind !== 'deck') return []
  const out: string[] = []
  for (const b of parts) {
    if (b.kind !== 'deck' || !b.id.startsWith('band-')) continue
    const worst = Math.max(...b.outline.map(([x, z]) => polyDist(t.outline, x, z)).map((d) => -d))
    if (worst > -(BAND_OUT - 0.1)) out.push(`band: ${b.id} stands only ${(-worst).toFixed(2)} m proud of the tower's glass somewhere`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'halls', 'front-west', 'sign-front', 'dock-canopy-n', 'frame-red',
  'arcada', 'arcada-gable-w', 'arcada-apse', 'arcada-glass-w', 'porch-west', 'lobby-west',
  'convention', 'convention-w', 'facet', 'overhang-sw', 'portal-roof', 'stair-drum', 'grille', 'balcony-w-5', 'balcony-w-10', 'terrace-south', 'steps-south', 'portal-leg-w', 'portal-leg-e', 'portal-head', 'portal-glass', 'sign-south',
  'granite', 'sign-east', 'roof-plane', 'lobby-east', 'roof-lobby', 'podium-east', 'stair-east', 'water-trough',
  'halls-gh', 'dock-gh', 'arcada-aisle', 'parking-e5', 'ramp-east',
  'tower', 'band-0', 'pylon', 'sign-hotel', 'stone-wedge', 'wing-w', 'wing-e', 'skybridge', 'skybridge-tube',
  'plaza-south', 'olla-portal', 'water-olla-portal', 'olla-4', 'lot-west', 'court-west', 'yard-north',
]

/** Cintermex's spec for the kit's checkBlueprint: all seven groups, its site (the block, the hotel, the yards, ±~150 m
 *  across and 300 m south), the ladle's frame, its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-180, 200], z: [-125, 300] },
  crossings: [],
  rules: [arcadaFlanks, arcadaEnds, bandsProud],
  coplanar: true,
}

/** Cintermex's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)

/** the crown of the Arcada, for the far version's silhouette */
export const CROWN = SPRING + AR
