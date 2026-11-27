// PROTOTYPE — Horno 3's interior in the park (../../interior/types.ts `rooms`, `doors`; ../../interior/park.ts): the
// boxes the park cuts the exterior away in and swaps its colliders by, and the green roof's stand-ins.
//
// ROOMS cover every room from its lowest floor (level −1 and the grand stair's well, 5.8 m down) to well over the
// shells' roofs, each inside its shell's outer walls:
// - the lobby: the entrance box (36 × 18 × 8 m), down to the stair's well;
// - the passage below grade, from the well's foot to the science museum; the passage at grade and the vestibule;
// - the science museum: the disc, as four 26.8 × 11.2 m boxes turned 45° apart (a 16-point star inside the rim);
// - the louvred hall (to 40 m, under the furnace frame's arms);
// - the octagonal house round the hearth, as two crosses (to 22 m: under the frame's first platform at 23 m, which
//   the walker must keep);
// - El Lingote: the office block, the bridge and the glazed terrace room (from its floor at 5 m: the terrace's deck and
//   trusses under it stay).
// DOORS: the lobby's glass front, the passage at grade from the lobby to the science museum and the vestibule from it
// into the hall (both under the green roof, which the walker's berm fills solid: the door boxes drop its prisms in the
// way), and El Lingote's door on the plaza.
//
// The green roof's walk surface: the walker's berm is solid prisms (../../walk/colliders.ts `berm`), big triangles from
// the roof's outline to the disc's hole; the passage's door box drops the ones it reaches into, one of them a 98 m²
// strip along the lobby's back wall. GREEN_ROOF_SHEETS puts each dropped prism's top back as a thin sheet (a canopy
// part, not drawn: the exterior draws the roof), so the roof is still walked on where it was, and the passages run
// under it.
import type { Part, V3 } from '../../kit/parts'
import type { InteriorBox } from '../../interior/types'
import { inBox } from '../../interior/park'
import { type ColliderSpec, collidersFor } from '../../walk/colliders'
import { PARTS as EXTERIOR } from '../blueprint'
import { FLOOR, GALLERY, H, HALL, HALL_YAW, LOBBY, OCT, OFFICE, PASSAGE, R, ROW_YAW, SALON, VEST, WELL } from './blueprint'

const box = (at: V3, yaw: number, size: V3): InteriorBox => ({ at, yaw, size })
const DEEP = -5.8
const [gx, gz] = GALLERY.c

/** the octagon's crosses: one along the hall's axes, one turned 45° (the octagon is the same both ways) */
const octagon: InteriorBox[] = [0, Math.PI / 4].flatMap((turn) => {
  const a = OCT - 0.05
  const v = a * Math.tan(Math.PI / 8) - 0.1
  const f = H(0, 0, 0)
  return [box([f[0], 0, f[2]], HALL_YAW + turn, [2 * a, 22, 2 * v]), box([f[0], 0, f[2]], HALL_YAW + turn, [2 * v, 22, 2 * a])]
})

export const ROOMS: InteriorBox[] = [
  // the lobby, its stair's well down to the passage below grade
  box([(LOBBY.x0 + LOBBY.x1) / 2, DEEP, (LOBBY.z0 + LOBBY.z1) / 2], 0, [LOBBY.x1 - LOBBY.x0 + 0.6, 20 - DEEP, LOBBY.z1 - LOBBY.z0 + 0.6]),
  box([WELL.mid, DEEP, 15.0], 0, [WELL.x1 - WELL.x0 + 0.4, -0.5 - DEEP, 8.6]),
  // the science museum, both levels
  ...[0, 1, 2, 3].map((k) => box([gx, DEEP, gz], (k * Math.PI) / 4, [26.8, 16 - DEEP, 11.2])),
  // the passage at grade and the vestibule, under the green roof (to just over it)
  box([(PASSAGE.x0 + PASSAGE.x1) / 2, 0, 16.4], 0, [PASSAGE.x1 - PASSAGE.x0 - 0.2, 6.5, 6.4]),
  box(H(-HALL.x - 1.9, 0, VEST.z), HALL_YAW, [3.6, 8, 2 * VEST.half]),
  // the louvred hall
  box(H(0, 0, (HALL.n + HALL.s) / 2), HALL_YAW, [2 * HALL.x + 0.2, 40, HALL.s - HALL.n + 0.2]),
  // the octagonal house round the hearth
  ...octagon,
  // El Lingote: the office block, the bridge, the terrace room
  box([0, 0, (OFFICE.z0 + OFFICE.z1) / 2], 0, [11.8, 28, 10.8]),
  box([7.3, FLOOR.lingote - 0.3, 26.1], 0, [2.8, 7, 2.6]),
  box(R((SALON.a0 + SALON.a1) / 2, 5.0, (SALON.b0 + SALON.b1) / 2), ROW_YAW, [SALON.a1 - SALON.a0 + 0.4, 18, SALON.b1 - SALON.b0 + 0.4]),
]

export const DOORS: InteriorBox[] = [
  // the lobby's glass front: through the entrance box's south face (from just over the plaza's paving, which stays)
  box([LOBBY.door, 0.13, 36.75], 0, [3.2, 2.9 - 0.13, 0.9]),
  // the passage at grade: from the lobby's back wall to the museum's rim, under the green roof
  box([(PASSAGE.x0 + PASSAGE.x1) / 2, 0, 16.3], 0, [PASSAGE.x1 - PASSAGE.x0 - 0.2, 3.3, 7.0]),
  // the vestibule: from the museum's rim through the hall's west wall
  box(H(-HALL.x - 1.85, 0, VEST.z), HALL_YAW, [4.0, 3.3, 2 * VEST.half]),
  // El Lingote's door on the plaza, through the office block's south face
  box([(OFFICE.door[0] + OFFICE.door[1]) / 2, 0, 29.95], 0, [OFFICE.door[1] - OFFICE.door[0], 2.6, 0.9]),
]

/** a collider's points' bounds */
function bounds(c: ColliderSpec) {
  const s = c.shape
  const v = s.k === 'hull' ? s.points : s.k === 'trimesh' ? s.vertices : null
  if (!v) return null
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k]!, v[i + k]! + c.at[k]!)), (hi[k] = Math.max(hi[k]!, v[i + k]! + c.at[k]!))
  return { lo, hi, v }
}

/** whether a hull's points reach into a box (its bounds in the box's frame overlap the box: as ../../interior/park.ts) */
function reaches(v: Float32Array, b: InteriorBox) {
  let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity, w0 = Infinity, w1 = -Infinity
  const c = Math.cos(b.yaw)
  const s = Math.sin(b.yaw)
  for (let i = 0; i < v.length; i += 3) {
    const dx = v[i]! - b.at[0]
    const dz = v[i + 2]! - b.at[2]
    const u = dx * c - dz * s
    const w = dx * s + dz * c
    const y = v[i + 1]! - b.at[1]
    u0 = Math.min(u0, u), u1 = Math.max(u1, u), y0 = Math.min(y0, y), y1 = Math.max(y1, y), w0 = Math.min(w0, w), w1 = Math.max(w1, w)
  }
  return u1 > -b.size[0] / 2 && u0 < b.size[0] / 2 && y1 > 0 && y0 < b.size[1] && w1 > -b.size[2] / 2 && w0 < b.size[2] / 2
}

/** the green roof's prisms the park drops for the rooms and doors, put back as thin sheets on their tops */
function greenRoofSheets(): Part[] {
  const out: Part[] = []
  const prisms = collidersFor(EXTERIOR, { stage: false }).colliders.filter((c) => c.id === 'green-roof')
  prisms.forEach((c, i) => {
    const b = bounds(c)
    if (!b) return
    const mid: V3 = [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2]
    const dropped = ROOMS.some((r) => inBox(r, ...mid)) || DOORS.some((d) => reaches(b.v, d))
    if (!dropped) return
    const top: V3[] = []
    for (let k = 0; k < b.v.length; k += 3) if (b.v[k + 1]! > -0.1) top.push([b.v[k]!, b.v[k + 1]!, b.v[k + 2]!])
    if (top.length !== 3) return
    out.push({ kind: 'canopy', id: `techo-verde-${i}`, group: 'acero', role: 'green', corners: [top[0]!, top[1]!, top[2]!, top[2]!], thick: 0.15, posts: false })
  })
  return out
}

/** the dropped green roof's sheets: walk colliders only (../build.ts never draws them; the exterior draws the roof) */
export const GREEN_ROOF_SHEETS: Part[] = greenRoofSheets()
