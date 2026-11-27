// PROTOTYPE — Arena Monterrey's interior blueprint (docs/reference/places/fundidora/arena-interior.md): the bowl under
// the barrel vault, in the kit's kinds, in the arena's own frame (../info.ts N, P: u along the vault toward the east
// end, v across it toward the north; ground y = 0). The walker's colliders come from these parts
// (../../walk/colliders.ts); the seats, the people, the screens, the soffit and the props are drawn over them (./build.ts).
//
// THE LAYOUT (the real seating chart, fitted under the vault)
// - The event floor (Cancha) in the middle: a rounded rectangle 60 × 32 m (u −29…31), its corners 8 m round, with the
//   basketball court (Fuerza Regia's duela, 28 × 15 m) at its centre and, on it, the card-battle dais and table (the
//   game's card PvP arena); the concert stage across its east end (the real one's usual end, away from the entrance);
//   Platino floor chairs at its west end.
// - The bowl round it, every tier an offset of the floor's rounded rectangle (so its straights are planes and its corners
//   fans of planar facets), at `t` metres out from the floor's edge:
//     t 1 … 10.6    the lower bowl (Luneta and Preferente): 12 rows, 0.80 m treads, 0.35 m risers, from a 1 m dasher
//     t 10.6 … 14.2 the suites' ring aisle (Palcos), level at 5.3 m, all round
//     t 14.2        the suites' glass fronts (5.3 … 7.9 m), the Balcón's parapet over them with the LED ribbon
//     t 14.2 … 23.55 the upper bowl (Balcón): 11 rows, 0.85 m treads, 0.45 m risers, its top row 12.4 m up; on the
//                   long sides that's as high as the vault allows (2.8 m under the soffit), so the bowl is one ring all round
//   The Balcón is climbed from the ring by six railed aisle flights (two on each long side's outer pieces, one in its
//   middle), each up a notch in the rows to a small level landing among the seats.
//   Each tier is a solid `slope` (the walker climbs its rake: 24° and 28°), its seat rows drawn over it.
// - The way in: the west glass, on the plaza's middle line (the Taquilla's side). The main concourse runs across the
//   west end at ground level (u −61.7 … −52), round the long sides under the vault's low flanks and across the east end
//   (backstage): food stands, bars, the official shop, the taquilla and its turnstiles, papel picado over it.
// - From the west concourse a tunnel (the event tunnel, 7 m wide) runs straight through the bowl onto the floor, under
//   a span of the ring aisle. Four vomitories, two on each long side, carry flights from the side concourses up through
//   the Balcón to the ring aisle; from it the lower bowl is walked down and the Balcón walked up.
// - The enclosure: the glass end walls 0.3 m inside the exterior's, and the concourse's outer walls along the long sides
//   at v ±54, where the vault comes down to 5 m.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { joinRails, openRails } from '../../kit/passes'
import { boxOBB, obbPoints, planeY } from '../../kit/geometry'
import type { Box, Deck, Group, Part, Role, Slope, Stair, Truss, V2, V3, Wall } from '../../kit/parts'
import type { Spot } from '../../interior/types'
import { UGE, UGW, VN, VS } from '../blueprint'
import { FACING, HEIGHT, N, P, UV, YAW_U } from '../info'

// ── the frame and the vault ───────────────────────────────────────────────────────────────────────────────────────

/** the bowl's centre (the floor's middle), arena frame */
export const U0 = 1
export const V0 = (VS + VN) / 2
/** the glass end walls, inside (0.3 m in from the exterior's) */
export const UIW = UGW + 0.3
export const UIE = UGE - 0.3
/** the concourse's outer walls along the long sides (v), and how tall they stand */
export const VWALL = 54
const WALL_H = 4

/** the vault's soffit over a plan point: the exterior's arch (../blueprint.ts: span VN − VS, rise HEIGHT, 1.8 m thick) */
const SPAN = VN - VS
const R_OUT = ((SPAN / 2) ** 2 + HEIGHT ** 2) / (2 * HEIGHT)
export const C_ARCH = HEIGHT - R_OUT
export const R_IN = R_OUT - 1.8
export const roofY = (v: number) => {
  const d = v - V0
  return d * d >= R_IN * R_IN ? -Infinity : Math.sqrt(R_IN * R_IN - d * d) + C_ARCH
}
/** how far under the soffit everything stays (the brief: inset ≥ 0.3 m inside the shell) */
const ROOF_CLEAR = 0.3

// ── the bowl's rings ──────────────────────────────────────────────────────────────────────────────────────────────

/** the floor's rounded rectangle: half its length (u) and width (v), its corners' radius */
export const A = 30
export const B = 16
export const RC = 8
/** half the straights' lengths */
const SA = A - RC
const SB = B - RC
/** the corners' facets (each a plane) */
export const CF = 3

/** the tiers (t: metres out from the floor's edge) */
export const LOWER = { t0: 1, t1: 10.6, y0: 1.0, rows: 12, tread: 0.8, riser: 0.35 }
export const RING = { t0: 10.6, t1: 14.2, y: 5.3 }
export const UPPER = { t0: 14.2, t1: 14.2 + 11 * 0.85, y0: 7.9, rows: 11, tread: 0.85, riser: 0.45 }
/** a tier's plane at t (through its nosings) */
export const tierY = (tier: typeof LOWER | typeof UPPER, t: number) => tier.y0 + ((t - tier.t0) * tier.riser) / tier.tread
/** the Balcón's parapet over the suites (its front at t 12.95), and the back parapet round the top row */
export const PARAPET = { t0: UPPER.t0 - 0.05, t1: UPPER.t0 + 0.25, y0: UPPER.y0, y1: 9.1 }
export const BACK = { t0: UPPER.t1, t1: UPPER.t1 + 0.3, top: 14.5 }

/** the bowl's segments: four straights and four corners. A straight runs along s (u for n/s, v for w/e) */
export type SegKey = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se'
export const STRAIGHTS = ['n', 's', 'w', 'e'] as const
export const CORNERS = ['nw', 'ne', 'sw', 'se'] as const
/** a straight's s range */
export const SPAN_OF = { n: SA, s: SA, w: SB, e: SB } as const

/** a point of the ring at offset t: on a straight at s (from its middle), on a corner at angle th (0 along u … π/2 along v) */
export function ringUV(seg: SegKey, s: number, t: number): V2 {
  switch (seg) {
    case 'n':
      return [U0 + s, V0 + B + t]
    case 's':
      return [U0 + s, V0 - B - t]
    case 'w':
      return [U0 - A - t, V0 + s]
    case 'e':
      return [U0 + A + t, V0 + s]
    default: {
      const su = seg[1] === 'e' ? 1 : -1
      const sv = seg[0] === 'n' ? 1 : -1
      const r = RC + t
      return [U0 + su * SA + su * r * Math.cos(s), V0 + sv * SB + sv * r * Math.sin(s)]
    }
  }
}
/** the plan direction toward the floor at a ring point */
export function inward(seg: SegKey, s: number): V2 {
  switch (seg) {
    case 'n':
      return [0, -1]
    case 's':
      return [0, 1]
    case 'w':
      return [1, 0]
    case 'e':
      return [-1, 0]
    default: {
      const su = seg[1] === 'e' ? 1 : -1
      const sv = seg[0] === 'n' ? 1 : -1
      return [-su * Math.cos(s), -sv * Math.sin(s)]
    }
  }
}
/** a corner's facet edges (angles) */
export const facetAngles = (j: number): [number, number] => [(j / CF) * (Math.PI / 2), ((j + 1) / CF) * (Math.PI / 2)]

/** the cuts through the bowl: the vomitories on the long sides (through the suites and the Balcón), the event tunnel at
 *  the west end (through every tier) */
export const VOM = { at: [-9, 9], half: 1.9 }
export const TUNNEL = { half: 3.5 }
/** the Balcón's aisle flights from the ring, on the long sides: where (s), half their notch's width, their foot and head
 *  (t), and the landing they climb to (t: the notch ends at a row's back, 21.85, so whole rows are left out) */
export const BALCON = { at: [-14.5, 0, 14.5], half: 1.0, width: 1.6, foot: 13.0, head: 20.85, land: [20.65, 21.85] as [number, number] }
/** a straight's pieces between its cuts, for a tier ('lower' | 'ring' | 'upper'; 'parapet': the upper's, split again
 *  where the Balcón's flights come up through the suites and the parapet) */
export function piecesOfStraight(seg: (typeof STRAIGHTS)[number], tier: 'lower' | 'ring' | 'upper' | 'parapet'): [number, number][] {
  const L = SPAN_OF[seg]
  const cuts: [number, number][] = []
  if ((seg === 'n' || seg === 's') && tier !== 'lower' && tier !== 'ring') for (const c of VOM.at) cuts.push([c - VOM.half, c + VOM.half])
  if ((seg === 'n' || seg === 's') && tier === 'parapet') for (const c of BALCON.at) cuts.push([c - BALCON.half, c + BALCON.half])
  if (seg === 'w' && tier !== 'ring') cuts.push([-TUNNEL.half, TUNNEL.half])
  const out: [number, number][] = []
  let s = -L
  for (const [a, b] of cuts.sort((x, y) => x[0] - y[0])) {
    out.push([s, a])
    s = b
  }
  out.push([s, L])
  return out
}

// ── builders in the arena frame ───────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number, paint?: string): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U, ...(paint ? { paint } : {}),
})
/** a block whose local x runs along the plan direction dir from the middle c, len long, thick across */
const obox = (id: string, group: Group, role: Role, c: V2, dir: V2, len: number, thick: number, y0: number, h: number): Box => {
  const [x, z] = P(dir[0], dir[1])
  return { kind: 'box', id, group, role, at: N(c[0], y0, c[1]), size: [len, h, thick], yaw: Math.atan2(-z, x) }
}
const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean | boolean[] = false): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails, outline: outline.map(([u, v]) => P(u, v)),
})
const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
/** the floor's rounded rectangle offset by t, as a polygon (each corner in `n` steps) */
export function roundRect(t: number, n = 6): V2[] {
  const out: V2[] = []
  const corner = (seg: SegKey, a0: number, a1: number) => {
    for (let k = 0; k <= n; k++) out.push(ringUV(seg, a0 + ((a1 - a0) * k) / n, t))
  }
  corner('ne', 0, Math.PI / 2)
  corner('nw', Math.PI / 2, 0)
  corner('sw', 0, Math.PI / 2)
  corner('se', Math.PI / 2, 0)
  return out
}
const wall = (id: string, group: Group, role: Role, a: V2, b: V2, height: number, thick: number): Wall => ({
  kind: 'wall', id, group, role, from: P(a[0], a[1]), to: P(b[0], b[1]), height, thick, rail: 0,
})
const stair = (id: string, group: Group, from: V3, to: V3, width: number): Stair => ({
  kind: 'stair', id, group, role: 'concrete', from: N(...from), to: N(...to), width, rails: false,
})
/** a tier's slope over a plan quad, its plane from the tier's rake: [t, plan point] at its front and back */
function tierSlope(id: string, role: Role, tier: typeof LOWER | typeof UPPER, quad: [V2, V2, V2, V2], ts: [number, number, number, number]): Slope {
  const pts = quad.map(([u, v], i) => N(u, tierY(tier, ts[i]!), v))
  return { kind: 'slope', id, group: 'I2', role, outline: quad.map(([u, v]) => P(u, v)), plane: [pts[0]!, pts[1]!, pts[2]!], holes: [] }
}

// ── I1 · the floors ───────────────────────────────────────────────────────────────────────────────────────────────

/** the floors' tops: the concourse's paving, the event floor 6 cm over it, the duela 6 cm over that */
export const PISO = 0.1
export const CANCHA = 0.16
export const DUELA = 0.22
/** the basketball court (28 × 15 m), at the floor's middle */
export const COURT = { u0: U0 - 14, u1: U0 + 14, v0: V0 - 7.5, v1: V0 + 7.5 }

function floors(): Part[] {
  return [
    deck('piso', 'I1', 'concrete', rect(UIW, V0 - VWALL, UIE, V0 + VWALL), PISO, PISO),
    deck('cancha', 'I1', 'steel', roundRect(LOWER.t0), CANCHA, 0.06),
    deck('duela', 'I1', 'rust', rect(COURT.u0, COURT.v0, COURT.u1, COURT.v1), DUELA, 0.06),
  ]
}

// ── I2 · the bowl ─────────────────────────────────────────────────────────────────────────────────────────────────

function bowl(): Part[] {
  const out: Part[] = []
  for (const [name, tier] of [['lower', LOWER], ['upper', UPPER]] as const) {
    const role: Role = name === 'lower' ? 'rust' : 'green'
    for (const seg of STRAIGHTS) {
      piecesOfStraight(seg, name).forEach(([s0, s1], k) => {
        const quad: [V2, V2, V2, V2] = [ringUV(seg, s0, tier.t0), ringUV(seg, s1, tier.t0), ringUV(seg, s1, tier.t1), ringUV(seg, s0, tier.t1)]
        const slope = tierSlope(`${name}-${seg}-${k}`, role, tier, quad, [tier.t0, tier.t0, tier.t1, tier.t1])
        // the Balcón's notches for its aisle flights, cut into its front through their landings (the landing a floor of its
        // own there, the rows round it a step up or down)
        const notches = name === 'upper' && (seg === 'n' || seg === 's') ? BALCON.at.filter((c) => c > s0 && c < s1) : []
        if (notches.length) {
          const front: V2[] = [[s0, tier.t0]]
          for (const c of notches) front.push([c - BALCON.half, tier.t0], [c - BALCON.half, BALCON.land[1]], [c + BALCON.half, BALCON.land[1]], [c + BALCON.half, tier.t0])
          front.push([s1, tier.t0], [s1, tier.t1], [s0, tier.t1])
          slope.outline = front.map(([ss, t]) => {
            const [u, v] = ringUV(seg, ss, t)
            return P(u, v)
          })
        }
        out.push(slope)
      })
    }
    for (const c of CORNERS)
      for (let j = 0; j < CF; j++) {
        const [a0, a1] = facetAngles(j)
        const quad: [V2, V2, V2, V2] = [ringUV(c, a0, tier.t0), ringUV(c, a1, tier.t0), ringUV(c, a1, tier.t1), ringUV(c, a0, tier.t1)]
        out.push(tierSlope(`${name}-${c}-${j}`, role, tier, quad, [tier.t0, tier.t0, tier.t1, tier.t1]))
      }
  }
  // the ring aisle: solid to the ground (no hollow under it), a span over the tunnel
  const ringDeck = (id: string, outline: V2[], thick = RING.y) => deck(id, 'I2', 'bluegrey', outline, RING.y, thick)
  for (const seg of STRAIGHTS) {
    if (seg === 'w') {
      out.push(ringDeck('ring-w-0', [ringUV('w', -SB, RING.t0), ringUV('w', -TUNNEL.half, RING.t0), ringUV('w', -TUNNEL.half, RING.t1), ringUV('w', -SB, RING.t1)]))
      out.push(ringDeck('ring-w-1', [ringUV('w', TUNNEL.half, RING.t0), ringUV('w', SB, RING.t0), ringUV('w', SB, RING.t1), ringUV('w', TUNNEL.half, RING.t1)]))
      // the span over the tunnel, railed over the drops either side (its edges across the tunnel)
      const span = [ringUV('w', -TUNNEL.half, RING.t0), ringUV('w', TUNNEL.half, RING.t0), ringUV('w', TUNNEL.half, RING.t1), ringUV('w', -TUNNEL.half, RING.t1)]
      out.push({ ...deck('ring-w-span', 'I2', 'bluegrey', span, RING.y, 0.5, [true, false, true, false]), railRole: 'accent' })
      continue
    }
    const L = SPAN_OF[seg]
    out.push(ringDeck(`ring-${seg}`, [ringUV(seg, -L, RING.t0), ringUV(seg, L, RING.t0), ringUV(seg, L, RING.t1), ringUV(seg, -L, RING.t1)]))
  }
  for (const c of CORNERS) {
    const inner: V2[] = []
    const outer: V2[] = []
    for (let j = 0; j <= CF; j++) {
      const a = (j / CF) * (Math.PI / 2)
      inner.push(ringUV(c, a, RING.t0))
      outer.push(ringUV(c, a, RING.t1))
    }
    out.push(ringDeck(`ring-${c}`, [...inner, ...outer.reverse()]))
  }
  // the parapets: the Balcón's front over the suites, the back round the top row (also the concourse's wall), each a
  // block per straight piece and per corner facet
  const along = (seg: SegKey, s0: number, s1: number, t0: number, t1: number, y0: number, y1: number, id: string) => {
    const tm = (t0 + t1) / 2
    const a = ringUV(seg, s0, tm)
    const b = ringUV(seg, s1, tm)
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    out.push(obox(id, 'I2', 'white', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len + (seg.length === 2 ? 0.25 : 0), t1 - t0, y0, y1 - y0))
  }
  for (const seg of STRAIGHTS) {
    piecesOfStraight(seg, 'parapet').forEach(([s0, s1], k) => along(seg, s0, s1, PARAPET.t0, PARAPET.t1, PARAPET.y0, PARAPET.y1, `parapet-${seg}-${k}`))
    piecesOfStraight(seg, 'upper').forEach(([s0, s1], k) => along(seg, s0, s1, BACK.t0, BACK.t1, 0, BACK.top, `back-${seg}-${k}`))
  }
  for (const c of CORNERS)
    for (let j = 0; j < CF; j++) {
      const [a0, a1] = facetAngles(j)
      along(c, a0, a1, PARAPET.t0, PARAPET.t1, PARAPET.y0, PARAPET.y1, `parapet-${c}-${j}`)
      along(c, a0, a1, BACK.t0, BACK.t1, 0, BACK.top, `back-${c}-${j}`)
    }
  // the cuts' cheeks: stepped parapets along a cut's edges over the tiers (from the ground: the cut's walls)
  const cheek = (seg: 'n' | 's' | 'w', s: number, side: number, tier: typeof LOWER | typeof UPPER, t0: number, t1: number, steps: number, id: string) => {
    for (let k = 0; k < steps; k++) {
      const ta = t0 + ((t1 - t0) * k) / steps
      const tb = t0 + ((t1 - t0) * (k + 1)) / steps
      const a = ringUV(seg, s + side * 0.15, ta)
      const b = ringUV(seg, s + side * 0.15, tb)
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      out.push(obox(`${id}-${k}`, 'I2', 'white', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len, 0.3, 0, tierY(tier, tb) + 1.1))
    }
  }
  for (const side of [-1, 1]) {
    const s = side * TUNNEL.half
    cheek('w', s, side, LOWER, LOWER.t0, LOWER.t1, 4, `tunnel-lower-${side < 0 ? 's' : 'n'}`)
    cheek('w', s, side, UPPER, PARAPET.t1, UPPER.t1, 4, `tunnel-upper-${side < 0 ? 's' : 'n'}`)
  }
  for (const seg of ['n', 's'] as const)
    VOM.at.forEach((c, i) => {
      for (const side of [-1, 1]) cheek(seg, c + side * VOM.half, side, UPPER, PARAPET.t1, UPPER.t1, 4, `vom-${seg}-${i}-${side < 0 ? 'a' : 'b'}`)
    })
  return out
}

/** the vomitories' flights: from the side concourse up through the Balcón to the ring aisle */
export const VOM_FOOT_T = 24.6
export const VOM_HEAD_T = 13.7
export const VOM_WIDTH = 3.2
function vomitories(): Part[] {
  const out: Part[] = []
  for (const seg of ['n', 's'] as const)
    VOM.at.forEach((c, i) => {
      const [fu, fv] = ringUV(seg, c, VOM_FOOT_T)
      const [hu, hv] = ringUV(seg, c, VOM_HEAD_T)
      out.push(stair(`vom-${seg}-${i}`, 'I2', [fu, PISO, fv], [hu, RING.y, hv], VOM_WIDTH))
    })
  return out
}

/** the Balcón's aisle flights, railed, from the ring's back up their notches to their landings */
export const BALCON_Y = tierY(UPPER, (BALCON.land[0] + BALCON.land[1]) / 2)
function balcon(): Part[] {
  const out: Part[] = []
  for (const seg of ['n', 's'] as const)
    BALCON.at.forEach((c, i) => {
      const [fu, fv] = ringUV(seg, c, BALCON.foot)
      const [hu, hv] = ringUV(seg, c, BALCON.head)
      out.push({ ...stair(`balcon-${seg}-${i}`, 'I2', [fu, RING.y, fv], [hu, BALCON_Y, hv], BALCON.width), rails: true })
      const q = (ss: number, t: number) => ringUV(seg, ss, t)
      out.push(deck(`balcon-rellano-${seg}-${i}`, 'I2', 'concrete', [q(c - BALCON.half, BALCON.land[0]), q(c + BALCON.half, BALCON.land[0]), q(c + BALCON.half, BALCON.land[1]), q(c - BALCON.half, BALCON.land[1])], BALCON_Y, 0.3))
    })
  return out
}

// ── I3 · the floor: the court, the card-battle dais, the stage, the floor chairs ──────────────────────────────────

/** the card-battle dais at centre court, and its table */
export const DAIS = { u0: U0 - 6, u1: U0 + 6, v0: V0 - 4, v1: V0 + 4, h: 0.35, step: 0.17 }
export const TABLE = { u0: U0 - 3.5, u1: U0 + 3.5, v0: V0 - 1.4, v1: V0 + 1.4, h: 0.8 }
/** the stage across the floor's east end */
export const STAGE = { u0: U0 + 21, u1: U0 + A - 0.5, v0: V0 - 11, v1: V0 + 11, y: 1.6 }
/** the Platino chairs at the west end: rows across the floor, a middle aisle */
export const CHAIRS = { u0: U0 - 27.5, rows: 9, pitch: 1.05, depth: 0.5, h: 0.45, half: 12, aisle: 2 }
/** the hoops' bases, 2.2 m outside each baseline */
export const HOOPS = [U0 - 14 - 2.2, U0 + 14 + 2.2]

function floorThings(): Part[] {
  const out: Part[] = []
  // (a step 0.6 m wide all round it: two easy risers, not one 0.35 m edge)
  out.push(box('dais-escalon', 'I3', 'accent', [DAIS.u0 - 0.6, DAIS.v0 - 0.6, DAIS.u1 + 0.6, DAIS.v1 + 0.6], DUELA, DAIS.step))
  out.push(box('dais', 'I3', 'accent', [DAIS.u0, DAIS.v0, DAIS.u1, DAIS.v1], DUELA + DAIS.step, DAIS.h - DAIS.step))
  out.push(box('mesa', 'I3', 'steel', [TABLE.u0, TABLE.v0, TABLE.u1, TABLE.v1], DUELA + DAIS.h, TABLE.h))
  // the scorer's table on the south touchline
  out.push(box('anotadores', 'I3', 'steel', [U0 - 3, V0 - 10.6, U0 + 3, V0 - 9.6], CANCHA, 0.8))
  for (const [k, u] of HOOPS.entries()) out.push(box(`aro-${k ? 'e' : 'w'}`, 'I3', 'steel', [u - 0.7, V0 - 0.8, u + 0.7, V0 + 0.8], CANCHA, 1.1))
  // the stage: a deck on the floor, its flight up from the floor at its north-west, the LED wall at its back, the truss
  // towers and their header, the speaker stacks
  out.push({ ...deck('escenario', 'I3', 'steel', rect(STAGE.u0, STAGE.v0, STAGE.u1, STAGE.v1), STAGE.y, STAGE.y - CANCHA) })
  out.push({ ...stair('escenario-escalera', 'I3', [STAGE.u0 - 2.0, CANCHA, V0 + 7], [STAGE.u0 + 0.4, STAGE.y, V0 + 7], 2.4), rails: true })
  out.push(box('pantalla-escenario', 'I3', 'steel', [STAGE.u1 - 0.9, V0 - 8, STAGE.u1 - 0.5, V0 + 8], STAGE.y, 7))
  for (const sv of [-1, 1]) {
    const v = V0 + sv * 10.2
    out.push({ kind: 'truss', id: `torre-${sv < 0 ? 's' : 'n'}`, group: 'I3', role: 'steel', from: N(STAGE.u1 - 1.2, STAGE.y, v), to: N(STAGE.u1 - 1.2, 12, v), width: 0.6, depth: 0.6, yaw: YAW_U } satisfies Truss)
    out.push(box(`bocinas-${sv < 0 ? 's' : 'n'}`, 'I3', 'steel', [STAGE.u0 + 1, v - 1.2 * sv - 0.6, STAGE.u0 + 2.4, v - 1.2 * sv + 0.6], STAGE.y, 2.6))
  }
  out.push({ kind: 'truss', id: 'torre-header', group: 'I3', role: 'steel', from: N(STAGE.u1 - 1.2, 11.7, V0 - 10.2), to: N(STAGE.u1 - 1.2, 11.7, V0 + 10.2), width: 0.6, depth: 0.6 } satisfies Truss)
  // the Platino chairs
  for (let r = 0; r < CHAIRS.rows; r++) {
    const u = CHAIRS.u0 + r * CHAIRS.pitch
    for (const sv of [-1, 1]) {
      const [va, vb] = sv < 0 ? [V0 - CHAIRS.half, V0 - CHAIRS.aisle] : [V0 + CHAIRS.aisle, V0 + CHAIRS.half]
      out.push(box(`sillas-${r}-${sv < 0 ? 's' : 'n'}`, 'I3', 'accent', [u, va, u + CHAIRS.depth, vb], CANCHA, CHAIRS.h))
    }
  }
  return out
}

// ── I4 · the concourse: the taquilla, the stands, the shop ────────────────────────────────────────────────────────

/** a stand: its counter (u0, v0, u1, v1 on the ground), which way its customers face it (toward the stand: the plan
 *  direction from the customers to the counter), its name and its sign */
export interface Stand { id: string; at: R4; face: V2; name: string; sign: string; colour: string }
/** the concourse's stands: counters against the bowl's back wall (the side concourses) and free kiosks (the west) */
export const STANDS: Stand[] = [
  { id: 'taquilla', at: [UIW + 1.8, V0 + 17.5, UIW + 3.0, V0 + 23.5], face: [-1, 0], name: 'Taquilla', sign: 'TAQUILLA', colour: '#2f5fb3' },
  { id: 'tienda', at: [UIW + 3.5, V0 - 24, UIW + 6.5, V0 - 15], face: [-1, 0], name: 'Tienda oficial', sign: 'TIENDA OFICIAL', colour: '#e2423b' },
  { id: 'tacos', at: [U0 - 22, V0 + 41.5, U0 - 14, V0 + 42.7], face: [0, -1], name: 'Tacos al pastor', sign: 'TACOS AL PASTOR', colour: '#f0a630' },
  { id: 'elotes', at: [U0 - 3, V0 + 41.5, U0 + 3, V0 + 42.7], face: [0, -1], name: 'Elotes y esquites', sign: 'ELOTES · ESQUITES', colour: '#3fae72' },
  { id: 'aguas', at: [U0 + 15, V0 + 41.5, U0 + 22, V0 + 42.7], face: [0, -1], name: 'Aguas frescas', sign: 'AGUAS FRESCAS', colour: '#d9479b' },
  { id: 'nachos', at: [U0 - 22, V0 - 42.7, U0 - 14, V0 - 41.5], face: [0, 1], name: 'Hot dogs y nachos', sign: 'HOT DOGS · NACHOS', colour: '#f2d23c' },
  { id: 'dulceria', at: [U0 - 3, V0 - 42.7, U0 + 3, V0 - 41.5], face: [0, 1], name: 'Dulcería', sign: 'DULCERÍA', colour: '#7b4fc4' },
  { id: 'bar', at: [U0 + 15, V0 - 42.7, U0 + 22, V0 - 41.5], face: [0, 1], name: 'Bar', sign: 'BAR · REFRESCOS', colour: '#1f9e9a' },
]

function concourse(): Part[] {
  const out: Part[] = []
  for (const s of STANDS) out.push(box(s.id, 'I4', 'white', s.at, PISO, 1.1, s.colour))
  // the backstage road cases at the east end
  for (const [k, v] of [-5, -2.6, 2.4, 4.8].entries()) out.push(box(`cajas-${k}`, 'I4', 'steel', [UIE - 4.5, V0 + v, UIE - 3.2, V0 + v + 1.8], PISO, 1.2 + (k % 2) * 0.5))
  return out
}

// ── I5 · the enclosure ────────────────────────────────────────────────────────────────────────────────────────────

/** the real doors in the glass end walls (v ranges, the arena frame): either side of each front's Taquilla booth and its
 *  canopy's posts (../blueprint.ts front: the west booth's canopy spans v −4.45 … 10.55, the east's −3.48 … 11.53), so
 *  the walls run solid but for them. The same at both ends (the east front is the west's: the user, 2026-09-29) */
export const DOORWAYS: { id: string; end: 'w' | 'e'; v: [number, number] }[] = [
  { id: 'puerta-1', end: 'w', v: [-8.6, -5.1] },
  { id: 'puerta-2', end: 'w', v: [12.2, 15.7] },
  { id: 'puerta-3', end: 'e', v: [-8.6, -5.1] },
  { id: 'puerta-4', end: 'e', v: [12.2, 15.7] },
]
/** how tall the doorways are */
export const DOOR_H = 3.2

function enclosure(): Part[] {
  const t = 0.3
  return [
    // the glass end walls, solid but for the doorways; a threshold under each doorway from the floor out to the
    // exterior's glass line, where the plaza's paving begins (the same 10 cm, so no lawn strip and no step)
    ...(['w', 'e'] as const).flatMap((end) => {
      const u = end === 'w' ? UIW : UIE
      const ways = DOORWAYS.filter((d) => d.end === end).sort((a, b) => a.v[0] - b.v[0])
      const cuts = [V0 - VWALL, ...ways.flatMap((d) => d.v), V0 + VWALL]
      const out: Part[] = []
      for (let i = 0; i < cuts.length; i += 2) out.push(wall(`glass-${end}${i ? `-${i / 2}` : ''}`, 'I5', 'glass', [u, cuts[i]!], [u, cuts[i + 1]!], WALL_H, t))
      const ug = end === 'w' ? UGW : UGE
      for (const d of ways) out.push(deck(`umbral-${d.id}`, 'I5', 'concrete', rect(Math.min(u, ug), d.v[0], Math.max(u, ug), d.v[1]), PISO, PISO))
      return out
    }),
    wall('muro-n', 'I5', 'concrete', [UIW, V0 + VWALL], [UIE, V0 + VWALL], WALL_H, t),
    wall('muro-s', 'I5', 'concrete', [UIW, V0 - VWALL], [UIE, V0 - VWALL], WALL_H, t),
  ]
}

export const PARTS: Part[] = joinRails(openRails([...floors(), ...bowl(), ...vomitories(), ...balcon(), ...floorThings(), ...concourse(), ...enclosure()]))

// ── the spots ─────────────────────────────────────────────────────────────────────────────────────────────────────

const at = (u: number, y: number, v: number) => N(u, y, v)
const face = (du: number, dv: number) => FACING(du, dv)
const standFront = (id: string, out = 1.2): V3 => {
  const s = STANDS.find((x) => x.id === id)!
  const [u0, v0, u1, v1] = s.at
  return at((u0 + u1) / 2 - s.face[0] * ((u1 - u0) / 2 + out), PISO, (v0 + v1) / 2 - s.face[1] * ((v1 - v0) / 2 + out))
}
/** the lower bowl's seat for the seat spot: north side, row 3, by the aisle at s 4 */
const seatT = LOWER.t0 + 3 * LOWER.tread + 0.4
const [seatU, seatV] = ringUV('n', 4.6, seatT)
const [vomU, vomV] = ringUV('n', VOM.at[0]!, VOM_FOOT_T + 0.8)
const [balU, balV] = ringUV('n', 0, BALCON.foot - 0.9)
const [palU, palV] = ringUV('s', 2, (RING.t0 + RING.t1) / 2 + 0.4)
const [botU, botV] = ringUV('e', 3, UPPER.t1 - 0.5)
const [cardU, cardV] = ringUV('n', -16, UPPER.t1 - 0.45)

export const SPOTS: Spot[] = [
  { id: 'entrada', kind: 'door', at: at(UIW + 1.4, PISO, -6.85), yaw: face(1, 0), label: 'Entrada poniente', does: 'The glass doors from the west plaza (and back out to the park)', r: 2.5 },
  { id: 'entrada-oriente', kind: 'door', at: at(UIE - 1.4, PISO, 13.95), yaw: face(-1, 0), label: 'Entrada oriente', does: 'The glass doors from the east plaza, by the park’s gate', r: 2.5 },
  { id: 'taquilla', kind: 'vendor', at: standFront('taquilla'), yaw: face(-1, 0), label: 'Taquilla', does: "Buy a ticket (and a booster pack) for tonight's card duel" },
  { id: 'acomodador', kind: 'npc', at: at(U0 - A - BACK.t1 - 2, PISO, V0 - 5.5), yaw: face(-1, 0), label: 'Acomodador', does: 'Show your ticket: the usher points you down the tunnel to the floor, or up to your section' },
  { id: 'tienda', kind: 'vendor', at: standFront('tienda'), yaw: face(-1, 0), label: 'Tienda oficial', does: 'Buy card packs, a Fuerza Regia jersey or a foam hand' },
  { id: 'tacos', kind: 'vendor', at: standFront('tacos'), label: 'Tacos al pastor', does: 'Order tacos al pastor: a full belly gives your piñatas extra stamina in the duel' },
  { id: 'elotes', kind: 'vendor', at: standFront('elotes'), label: 'Elotes y esquites', does: 'Buy an elote with chile and lime' },
  { id: 'aguas', kind: 'vendor', at: standFront('aguas'), label: 'Aguas frescas', does: 'A horchata or a jamaica to cool off between rounds' },
  { id: 'balcon', kind: 'door', at: at(balU, RING.y, balV), yaw: face(0, 1), label: 'Escaleras al Balcón', does: 'Climb the aisle steps from the suites ring up to the Balcón' },
  { id: 'vomitorio', kind: 'door', at: at(vomU, PISO, vomV), yaw: face(0, -1), label: 'Escaleras a Palcos y Balcón', does: 'Up the vomitory stairs to the suites ring and the Balcón' },
  { id: 'mesa-duelo', kind: 'game', at: at(U0, DUELA + DAIS.h, V0 - 2.6), yaw: face(0, 1), label: 'Mesa de duelo', does: 'Sit down at centre court and battle a rival with your Lotería deck (card PvP)', r: 2.5 },
  { id: 'locutor', kind: 'npc', at: at(U0, CANCHA, V0 - 11.6), yaw: face(0, 1), label: 'Locutor', does: 'The announcer calls your name over the arena before the duel' },
  { id: 'tiro-libre', kind: 'game', at: at(U0 - 14 + 5.8, DUELA, V0), yaw: face(-1, 0), label: 'Tiro libre', does: 'Shoot free throws at the Fuerza Regia hoop for tickets' },
  { id: 'botarga', kind: 'pinata', at: at(U0 - A + 4, CANCHA, V0 - 13.5), label: 'Regio, la piñata mascota', does: "Dance with the arena's piñata mascot; at half-time, whack it for candy" },
  { id: 'escenario', kind: 'activity', at: at(STAGE.u0 + 4, STAGE.y, V0 + 2), yaw: face(-1, 0), label: 'Escenario', does: 'Climb on stage, grab the mic and get the crowd cheering' },
  { id: 'asiento', kind: 'seat', at: at(seatU, tierY(LOWER, seatT), seatV), yaw: face(0, -1), label: 'Asiento · Sección 104', does: 'Take your seat and watch the duel on the video cube' },
  { id: 'palco', kind: 'seat', at: at(palU, RING.y, palV), yaw: face(0, -1), label: 'Palco Platino', does: 'Knock on the suite and watch from the VIP seats with a buffet' },
  { id: 'boleto', kind: 'pickup', at: at(botU, tierY(UPPER, UPPER.t1 - 0.5), botV), label: 'Boleto perdido', does: 'Pick up a ticket stub someone dropped in the top row of the Balcón' },
  { id: 'loteria', kind: 'pickup', at: at(cardU, tierY(UPPER, UPPER.t1 - 0.45), cardV), label: 'Carta de Lotería: El Corazón', does: 'A lost Lotería card under a Balcón seat: add it to your deck' },
]

// ── the interior's own rules ──────────────────────────────────────────────────────────────────────────────────────

/** a part's top points (the kinds this interior uses) */
function tops(p: Part): V3[] {
  switch (p.kind) {
    case 'slope':
      return p.outline.map(([x, z]): V3 => [x, planeY(p.plane, x, z), z])
    case 'deck':
      return p.outline.map(([x, z]): V3 => [x, p.y + (p.rails === false ? 0 : 1.1), z])
    case 'box':
      return obbPoints(boxOBB(p)).filter((q) => q[1] > p.at[1] + 0.01)
    case 'wall':
      return [[p.from[0], p.height, p.from[1]], [p.to[0], p.height, p.to[1]]]
    case 'stair':
      return [p.to, [p.to[0], p.to[1] + 2.1, p.to[2]]]
    case 'truss':
      return [p.from, p.to]
    default:
      return []
  }
}
/** everything stays inside the shell: under the vault's soffit by ROOF_CLEAR, and between the glass end walls */
function insideShell(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    for (const q of tops(p)) {
      const [u, v] = UV(q[0], q[2])
      const roof = roofY(v)
      if (q[1] > roof - ROOF_CLEAR) {
        out.push(`shell: ${p.id} reaches ${q[1].toFixed(2)} m at v ${v.toFixed(1)}, ${(roof - q[1]).toFixed(2)} m under the soffit (≥ ${ROOF_CLEAR})`)
        break
      }
      // (a doorway's threshold runs out to the exterior's glass line, where the plaza's paving begins)
      const [lo, hi] = /^umbral/.test(p.id) ? [UGW, UGE] : [UIW, UIE]
      if (u < lo - 0.01 || u > hi + 0.01) {
        out.push(`shell: ${p.id} reaches past the glass at u ${u.toFixed(1)}`)
        break
      }
    }
  }
  return out
}
/** the spots stand on something: on a floor's top or a slope's plane, within 5 cm */
function spotsOnFloors(parts: Part[]): string[] {
  const out: string[] = []
  for (const s of SPOTS) {
    const [x, y, z] = s.at
    const on = parts.some((p) => {
      if (p.kind === 'deck') return Math.abs(p.y - y) < 0.05 && pointIn(p.outline, x, z)
      if (p.kind === 'slope') return pointIn(p.outline, x, z) && Math.abs(planeY(p.plane, x, z) - y) < 0.05
      if (p.kind === 'box') return Math.abs(p.at[1] + p.size[1] - y) < 0.05 && obbPoints(boxOBB(p)).length > 0 && inBox(p, x, z)
      return false
    })
    if (!on) out.push(`spot: ${s.id} at (${s.at.map((c) => c.toFixed(2)).join(', ')}) stands on no floor`)
  }
  return out
}
function pointIn(poly: V2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
function inBox(p: Box, x: number, z: number) {
  const c = Math.cos(p.yaw ?? 0)
  const s = Math.sin(p.yaw ?? 0)
  const dx = x - p.at[0]
  const dz = z - p.at[2]
  return Math.abs(dx * c - dz * s) <= p.size[0] / 2 && Math.abs(dx * s + dz * c) <= p.size[2] / 2
}

const GROUPS: Record<string, string> = {
  I1: 'the floors: the concourse paving, the event floor, the duela',
  I2: 'the bowl: the lower bowl, the ring aisle and its span, the Balcón, the parapets, the cuts, the vomitories',
  I3: 'the floor: the card-battle dais and table, the hoops, the scorer\'s table, the stage, the Platino chairs',
  I4: 'the concourse: the taquilla, the stands, the shop, the road cases',
  I5: 'the enclosure: the glass end walls, the concourse walls',
}

/** the interior's spec for the kit's checkBlueprint */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: ['piso', 'cancha', 'duela', 'dais', 'mesa', 'ring-n', 'ring-w-span', 'escenario', 'taquilla', 'tienda', 'glass-w'],
  site: { x: [-80, 80], z: [-75, 75] },
  // the vomitories' flights run up between the cheeks of their cut (the cheeks stand on the cut's edges, the flight in
  // its middle), and onto the ring through the Balcón's parapet line; the flights end on the floors they cross
  crossings: [],
  rules: [insideShell, spotsOnFloors],
  coplanar: true,
}

export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
