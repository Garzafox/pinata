// PROTOTYPE — what's known about the Oficinas Generales del Parque Fundidora (the park's administration) and the Parque
// de Béisbol Acero's grandstand beside them (on the park's north-east edge, by gate A5 on Av. Madero), one landmark, for
// its variants: the anatomy (docs/reference/places/fundidora/oficinas-anatomy.md, the web photos images/oficinas/w01–w04
// and the satellite), its frames, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the two OSM footprints' combined area centroid, park (358.1, −62.6), between the offices and the stands
// (the landmark has no hero in park.json: the park places it by this point, like the Auditorio Banamex and Prieto); the
// world is x east, z south (north −z), ground 0. The offices are laid out on their OSM edges' lines, the stands in the
// frame of the ball field's foul lines (STANDS), all written in park coordinates and moved into the frame with `park()`.

/** where the park places it (park x, z; ../landmarks.ts `at`): the two OSM footprints' combined area centroid */
export const ORIGIN: V2 = [358.1, -62.6]
/** the park's OSM buildings it stands in for: the offices (way 579371888, building=yes) and the grandstand (way
 *  579371887, building=roof: the stands behind home plate, the field's pitch way 30987028 "Parque Acero") */
export const BUILDINGS: readonly number[] = [579371888, 579371887]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's local +x onto the plan direction n (its local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's or a sign's local +z onto the plan direction d */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

const unit = (a: V2, b: V2): V2 => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
}

/** the grandstand's frame (park coordinates). The field's front lines are the pitch's (OSM way 30987028) edges along the
 *  stands: the first-base side runs SSE from home (bearing ~153°), the third-base side ENE (~53°); they meet 79.6° apart
 *  at APEX, behind the pitch's chamfered corner. The stands' front rounds that corner on a circle of radius R0 about
 *  CENTRE (it passes through the chamfer's three points within 0.3 m); each arm runs from its tangent point T along its
 *  line, its stands outward (away from the field) along `out`. */
export const STANDS = (() => {
  const dW = unit([395.5, -100.5], [371.8, -53.3])
  const dE = unit([407.5, -102.9], [452.2, -69.2])
  const apex: V2 = [399.67, -108.8]
  const half = Math.acos(dW[0] * dE[0] + dW[1] * dE[1]) / 2
  const R0 = 10
  const into = unit([0, 0], [dW[0] + dE[0], dW[1] + dE[1]])
  const centre: V2 = [apex[0] + (into[0] * R0) / Math.sin(half), apex[1] + (into[1] * R0) / Math.sin(half)]
  const t = R0 / Math.tan(half)
  const arm = (d: V2, out: V2, len: number) => {
    const T: V2 = [apex[0] + d[0] * t, apex[1] + d[1] * t]
    return { d, out, T, len, at: (u: number, v: number): V2 => [T[0] + d[0] * u + out[0] * v, T[1] + d[1] * u + out[1] * v] }
  }
  return {
    apex,
    centre,
    R0,
    /** the first-base (west) arm: to the pitch's corner (371.8, −53.3), 50.1 m from its tangent point */
    west: arm(dW, [-dW[1], dW[0]], Math.hypot(371.8 - apex[0], -53.3 - apex[1]) - t),
    /** the third-base (east) arm: to (452.2, −69.2), 53.8 m from its tangent point */
    east: arm(dE, [dE[1], -dE[0]], Math.hypot(452.2 - apex[0], -69.2 - apex[1]) - t),
  }
})()

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINTS: Record<'oficinas' | 'gradas', [number, number][]> = {
  oficinas: ([
    [333.9, -120.6], [337.6, -113.7], [326.2, -95.6], [318.9, -4.7], [328, -6], [344.2, -33.8], [335.8, -52.4], [340.9, -56.9], [357.8, -36.8], [358.8, -32.2],
    [358.3, -27.7], [337.7, 7], [307.9, 13.1], [303.9, 11.7], [301.6, 7.5], [301.9, -7.4], [309.5, -98.4], [311.4, -102.1],
  ] as V2[]).map(park),
  gradas: ([
    [355.1, -61.5], [371.8, -53.3], [395.5, -100.5], [400.4, -103.3], [407.5, -102.9], [452.2, -69.2], [462.1, -85.7], [417, -117], [409.2, -120.2], [400.9, -120.8],
    [395.1, -119.7], [389.1, -116.9], [384, -112.8],
  ] as V2[]).map(park),
}
export const FOOTPRINT: [number, number][][] = [FOOTPRINTS.oficinas, FOOTPRINTS.gradas]

/** the tallest part: the light towers' heads (28 m); the stands' roof is 11.3 m, the offices 8.1 m */
export const HEIGHT = 28.6

/** the gardener's garden (park (0, 0)) from here: 363 m to the west-south-west. The offices are 326 m from the garden,
 *  the stands 415 m: both past the near range (250 m), so the garden sees the far version: the offices' long low white
 *  wall end-on past Prieto's auditorio, the stands' pale roof and the light towers' red masts over the trees */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

const P3 = ([x, z]: V2, y: number): V3 => [x - ORIGIN[0], y, z - ORIGIN[1]]

/** the stage's camera position and target per view: from centre field at the stands, as the ESTADIOSdeMÉXICO photo
 *  (w03); a high oblique from the south over the outfield, as the aerial (w01); from the garden; and a drone overhead
 *  with north up over both, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: P3([420, -20], 1.7), target: P3([404, -100], 6) },
  mid: { cam: P3([395, 95], 95), target: P3([370, -55], 0) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [22, 300, 13.6], target: [22, 0, 12.6] },
}
