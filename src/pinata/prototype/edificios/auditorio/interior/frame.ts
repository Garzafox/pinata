// PROTOTYPE — the Auditorio Banamex's interior frame (docs/reference/places/fundidora/auditorio-interior.md): the hall is
// laid out in (u, v) about the fan's centre (../info.ts CENTRE), v out along the axis (the stage at v ≈ 0, the entrance
// glass at v ≈ 102), u across it (east +). Everything is fitted inside the exterior blueprint's shell (../blueprint.ts):
// the side blocks stand 8 m into the fan along its flat sides, so the hall's side walls run 8.6 m in from them (their
// centre lines), the side blocks' south ends cut the stage house's front corners (the stage room's splayed walls), the
// rim's wall is at 96.3 m (the back ring 95.6), the drum at 86 m (the hall's back wall on chords at 84.2 m), the stage
// house is 44 × 30 m, its back 3.6 m behind the centre, and the entrance block runs 84 → 102.7 m, 30 m wide.
import type { V2, V3 } from '../../kit/parts'
import { AXIS, CENTRE, FACE_E, dirOf } from '../info'

/** out along the axis (toward the entrance) and across it (east), in the building's plan (x, z) */
export const DV = dirOf(AXIS)
export const DU = dirOf(AXIS + 90)
/** the building's plan point at (u, v) */
export const P = (u: number, v: number): V2 => [CENTRE[0] + v * DV[0] + u * DU[0], CENTRE[1] + v * DV[1] + u * DU[1]]
/** the building's point at (u, y, v) */
export const Q = (u: number, y: number, v: number): V3 => {
  const [x, z] = P(u, v)
  return [x, y, z]
}
/** (u, v) of a plan point */
export const UV = ([x, z]: V2): V2 => {
  const dx = x - CENTRE[0]
  const dz = z - CENTRE[1]
  return [dx * DU[0] + dz * DU[1], dx * DV[0] + dz * DV[1]]
}
/** the yaw that faces (u, v)'s +v (a sign's or a box's local +z along the axis, out toward the entrance) */
export const YAW_V = Math.atan2(DV[0], DV[1])
/** the yaw that faces the plan direction (du, dv) */
export const yawOf = (du: number, dv: number) => {
  const x = du * DU[0] + dv * DV[0]
  const z = du * DU[1] + dv * DV[1]
  return Math.atan2(x, z)
}

const D = Math.PI / 180
/** the fan's half angle (its flat sides either side of the axis) */
export const HALF = (FACE_E - AXIS) * D
const C = Math.cos(HALF)
const S = Math.sin(HALF)

/** the side walls' centre lines: this far in from the fan's flat sides (the side blocks are 8 m deep; walls 0.3 thick) */
export const INSET = 8.6
/** a half-plane a·u + b·v + c ≥ 0 */
export type Half = [number, number, number]
/** inside the east side wall's centre line, and the west's */
export const IN_E: Half = [-C, S, -INSET]
export const IN_W: Half = [C, S, -INSET]
/** where each side block starts (its south face, `along` 22 m from the centre): the stage room stays short of it */
export const ALONG = 21.5

/** a point at radius r and angle φ (rad) from the axis */
export const polarUV = (r: number, phi: number): V2 => [r * Math.sin(phi), r * Math.cos(phi)]

/** the seating's five wedges, between these angles from the axis (rad) */
export const PHI = Array.from({ length: 6 }, (_, j) => -HALF + (j * 2 * HALF) / 5)
export const WEDGE = (2 * HALF) / 5
/** a wedge's middle angle */
export const mid = (i: number) => (PHI[i]! + PHI[i + 1]!) / 2
/** the chord polygon's vertex j at depth d (its chords square to each wedge's middle, d out along it) */
export const chord = (j: number, d: number): V2 => polarUV(d / Math.cos(WEDGE / 2), PHI[j]!)
/** a point's depth along wedge i's middle */
export const depth = (i: number, [u, v]: V2) => u * Math.sin(mid(i)) + v * Math.cos(mid(i))

/** keeps the part of a polygon on the half-plane's side (Sutherland–Hodgman) */
export function clip(poly: V2[], [a, b, c]: Half): V2[] {
  const f = (p: V2) => a * p[0] + b * p[1] + c
  const out: V2[] = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!
    const q = poly[(i + 1) % poly.length]!
    const fp = f(p)
    const fq = f(q)
    if (fp >= 0) out.push(p)
    if (fp >= 0 !== fq >= 0) {
      const t = fp / (fp - fq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }
  // (drop near-duplicate points)
  return out.filter((p, i) => {
    const q = out[(i + 1) % out.length]!
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3
  })
}
export const clipAll = (poly: V2[], halves: Half[]) => halves.reduce(clip, poly)
/** inside both side walls, by `m` more */
export const insideWalls = (poly: V2[], m = 0) => clipAll(poly, [[-C, S, -INSET - m], [C, S, -INSET - m]])

/** a segment clipped to a half-plane (null if it's all outside) */
export function clipSeg(a: V2, b: V2, [ha, hb, hc]: Half): [V2, V2] | null {
  const f = (p: V2) => ha * p[0] + hb * p[1] + hc
  const fa = f(a)
  const fb = f(b)
  if (fa < 0 && fb < 0) return null
  if (fa >= 0 && fb >= 0) return [a, b]
  const t = fa / (fa - fb)
  const m: V2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return fa >= 0 ? [a, m] : [m, b]
}

/** the line where two half-planes' edges cross */
export function meet([a1, b1, c1]: Half, [a2, b2, c2]: Half): V2 {
  const det = a1 * b2 - a2 * b1
  return [(-c1 * b2 + c2 * b1) / det, (-a1 * c2 + a2 * c1) / det]
}

/** the side walls' line on the east (s = 1) or the west (s = −1), as a half-plane */
export const sideHalf = (s: 1 | -1): Half => (s > 0 ? IN_E : IN_W)
/** the u of the side wall's centre line at v (east, mirrored for the west) */
export const wallU = (v: number) => (v * S - INSET) / C

/** the stage room's splay: the side block's south face (along ALONG from the centre), as a half-plane kept short of */
export const shortOf = (s: 1 | -1): Half => [-s * S, -C, ALONG]
/** where the splay meets the side wall: the hall's narrowest, at the proscenium */
export const PINCH = meet(shortOf(1), IN_E)
/** the stage room's side walls (u) and back wall (v) */
export const STAGE_U = 18.8
export const STAGE_BACK = -3.1
/** where the splay meets the stage room's side wall */
export const SPLAY_V = (ALONG - STAGE_U * S) / C

// ── the section, v out from the centre (heights over the ground) ─────────────────────────────────────────────────
/** the proscenium (the stage room's front wall), and the forestage's edge */
export const PROSC = PINCH[1]
export const FORESTAGE = 23.5
export const STAGE_Y = 1.4
/** the floor's top (the stalls, the foyers) */
export const FLOOR_Y = 0.1
/** the rake: from its foot (depth D0 along each wedge, Y0 up) to its top (D1, Y1), where the cross-aisle runs to DC */
export const D0 = 47
export const D1 = 79
export const Y0 = 0.45
export const Y1 = 9
export const DC = 83.95
export const RAKE = (Y1 - Y0) / (D1 - D0)
/** the hall's back wall (the drum's inside), on chords at DRUM; the back ring wall at RING */
export const DRUM = 84.2
export const RING = 95.6
/** the lobby: its side walls at ±LOBBY_U, its glass at GLASS; the mezzanine over its back to MEZZ_V */
export const LOBBY_U = 14.7
export const GLASS = 102.4
export const MEZZ_V = 88.5
/** the ceilings' undersides: the hall's, the stage house's, the lobby's, the side foyers' */
export const HALL_TOP = 16.5
export const STAGE_TOP = 26
export const LOBBY_TOP = 13.5
export const FOYER_TOP = 6.6

/** the rake's height at a depth d (along its wedge) */
export const rakeY = (d: number) => Y0 + (d - D0) * RAKE

/** the chord polyline across the fan at depth d, west to east */
export const chordLine = (d: number) => PHI.map((_, j) => chord(j, d))
/** the back ring's polyline at radius r, from angle a0 to a1 (rad), about every 4° */
export function arc(r: number, a0: number, a1: number): V2[] {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (4 * D)))
  return Array.from({ length: n + 1 }, (_, k) => polarUV(r, a0 + ((a1 - a0) * k) / n))
}

/** the lost Lotería card's spot: in the aisle between wedges 3 and 4, high in the rake, on a tread's middle */
export const CARD_ROW = 26
export const CARD_D = D0 + (CARD_ROW + 0.5) * ((D1 - D0) / 36)
export const CARD_AT: V2 = polarUV(CARD_D / Math.cos(WEDGE / 2), PHI[4]!)
