// PROTOTYPE — Cintermex's interior: the parts' builders in the building's frame (../info.ts: u along the halls, v across
// them toward the north; plan rectangles as [u0, v0, u1, v1]), shared by ./blueprint (and its rooms).
import type { Beam, Box, Deck, Group, Role, Stair, V2, V3, Vessel, Wall } from '../../kit/parts'
import { N, P, YAW_U } from '../info'
import { T } from './plan'

export type R4 = [number, number, number, number]
/** a block on a plan rectangle, from y0, h tall */
export const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
/** a wall standing on the ground from plan a to b */
export const wall = (id: string, group: Group, role: Role, [u0, v0]: V2, [u1, v1]: V2, height: number, thick = T): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
/** an upper floor's wall: a block T thick on its floor (y0) from plan a to b along u or v, h tall */
export const upper = (id: string, group: Group, role: Role, [u0, v0]: V2, [u1, v1]: V2, y0: number, h: number): Box =>
  Math.abs(u1 - u0) > Math.abs(v1 - v0)
    ? box(id, group, role, [Math.min(u0, u1), v0 - T / 2, Math.max(u0, u1), v0 + T / 2], y0, h)
    : box(id, group, role, [u0 - T / 2, Math.min(v0, v1), u0 + T / 2, Math.max(v0, v1)], y0, h)
export const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
export const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean | boolean[] = false, railRole?: Role): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails, outline: outline.map(([u, v]) => P(u, v)), ...(railRole ? { railRole } : {}),
})
export const flight = (id: string, group: Group, role: Role, from: V3, to: V3, width: number, rails = false): Stair => ({
  kind: 'stair', id, group, role, from: N(...from), to: N(...to), width, rails,
})
export const drum = (id: string, group: Group, role: Role, u: number, v: number, r: number, y0: number, y1: number, sides = 24): Vessel => ({
  kind: 'vessel', id, group, role, at: N(u, y0, v), profile: [[0, 0], [r, 0], [r, y1 - y0], [0, y1 - y0]], sides,
})
/** the yaw that turns a block's local x to the plan direction (du, dv) */
export const yawAlong = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(-z, x)
}
/** a post from y0 to y1 at (u, v), w square */
export const post = (id: string, group: Group, role: Role, u: number, v: number, y0: number, y1: number, w: number, d = w): Beam => ({
  kind: 'beam', id, group, role, from: N(u, y0, v), to: N(u, y1, v), width: w, depth: d, yaw: YAW_U,
})
/** a straight run of wall along u (at v) or along v (at u) from a to b, with doorways (spans along it) left open; the
 *  wall over each doorway, from its top up, a lintel block resting on the pieces either side. `make` builds a piece
 *  (a ground wall, or an upper floor's block) */
export function run(id: string, group: Group, role: Role, along: 'u' | 'v', at: number, a: number, b: number, doors: [number, number][], height: number, doorTop: number, y0 = 0): (Wall | Box)[] {
  const out: (Wall | Box)[] = []
  const pt = (s: number): V2 => (along === 'u' ? [s, at] : [at, s])
  const piece = (k: string, s0: number, s1: number) =>
    y0 > 0 ? upper(`${id}-${k}`, group, role, pt(s0), pt(s1), y0, height) : wall(`${id}-${k}`, group, role, pt(s0), pt(s1), height)
  let s = a
  const sorted = [...doors].sort((p, q) => p[0] - q[0])
  sorted.forEach(([d0, d1], i) => {
    out.push(piece(`${i}`, s, d0))
    const r: R4 = along === 'u' ? [d0, at - T / 2, d1, at + T / 2] : [at - T / 2, d0, at + T / 2, d1]
    if (doorTop < y0 + height - 0.05) out.push(box(`${id}-lintel-${i}`, group, role, r, doorTop, y0 + height - doorTop))
    s = d1
  })
  out.push(piece(`${sorted.length}`, s, b))
  return out
}
