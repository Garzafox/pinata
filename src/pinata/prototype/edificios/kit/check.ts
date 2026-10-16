// PROTOTYPE — the building kit's check: checkBlueprint(parts, spec) proves a blueprint holds together instead of leaving
// it to the eye (docs/pinata-buildings.md §3.3, the rules table). It must report 0 problems before anything is shown;
// add a rule whenever the user finds a new class of bug. What is a building's own (its groups, the parts it can't do
// without, its site, its intended crossings) comes in its BlueprintSpec, declared next to its PARTS.
import { type Box3, type OBB, boundsOf, boxGap, boxOBB, distanceTo, hallSection, hallW, hallWalls, intoVessel, memberBox, obbDist, obbLocal, obbPoints, outOfVessel, planeY, polyDist, segDist, signOBB, stairOBB, sweepDist, vaultArc, vaultEnd, vaultGlass, vaultW, vesselAngles, vesselR, wallOBB } from './geometry'
import { type Group, type Kind, type Part, type Truss, type V2, type V3, type Vessel, type Deck, type Hall, add, clamp, cornerPosts, dot3, lerp3, memberAxes, sub3 } from './parts'
import { POST_JOIN, RETURN_REACH, WALKWAY } from './passes'

/** what checkBlueprint needs to know of a building that isn't in its parts */
export interface BlueprintSpec {
  /** the building's groups: name → what it is (every part's group must be one of them) */
  groups: Record<Group, string>
  /** the groups that must have a part (default: all of them) */
  requiredGroups?: Group[]
  /** the parts the silhouette can't do without, by id */
  required: string[]
  /** the site, in the building's frame (m): every part's bounds stay within x0…x1, z0…z1 */
  site: { x: [number, number]; z: [number, number] }
  /** intended crossings: [part id pattern, the part it may run through, why] */
  crossings: [RegExp, RegExp, string][]
  /** members (trusses, beams) whose ends may meet only decks: a catwalk's lattice under its deck */
  deckEnds?: RegExp
  /** the building's own rules, each returning its problems (prefixed like the kit's): its roof bays tile the ridge… */
  rules?: ((parts: Part[]) => string[])[]
  /** where the ground is dug out (a building that goes below ground: the Papalote's museum, Horno 3's level −1): plan
   *  polygons ([x, z], the building's frame) each with the depth of its floor under y 0 (m, positive). A part inside a
   *  cut may go down to its floor; there the support and end rules take the cut's floor, and any deck below y 0, for the
   *  ground. Everywhere else the ground is y 0, and a part under it goes below the ground */
  cuts?: Cut[]
  /** check that no two decks overlap flush (the `coplanar` rule). Opt-in: Horno 3 predates it, and its plaza and
   *  east-plaza overlap flush (a latent flicker its check doesn't report, so its blueprint stays as it is) */
  coplanar?: boolean
}

/** a dug-out patch of the ground: its plan, and how deep its floor is (m, positive) */
export interface Cut {
  outline: V2[]
  depth: number
}
/** a part may go below ground this far (m) out past a cut's edge: its retaining walls stand on the edge, and overshoot
 *  its corners (the ground under it is still y 0 there: it's dug into the earth's side) */
const CUT_SLACK = 0.45

/** a pool's water: a deck whose id says water, its surface WATER_DROP or more under the rim round every edge */
export const WATER = /^water/
export const WATER_DROP = 0.06
/** a raised hall whose id says canopy: an overhang (the Auditorio's entrance canopy), not a hut on a deck */
export const OVERHANG = /canopy/
/** a paved ramp: a slope whose id says ramp, its foot as low as RAMP_FOOT (onto 10 cm paving, 6 cm proud of it) */
export const RAMP = /ramp/
export const RAMP_FOOT = 0.15
/** two floors closer than this in height where they overlap in plan z-fight (docs/pinata-buildings.md §2.6) */
const COPLANAR = 0.06

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────
//
// checkBlueprint proves the complex holds together instead of leaving it to the eye. Every kind gets an exact-enough
// solid (distanceTo: a lathe, capsules, oriented boxes, slab prisms, the hall's extruded section, a lattice as a
// hollow box: its inside is not solid, so a thing sitting inside a lattice isn't carried by it), and two parts touch
// when the gap between them, sampled along one's members and over the other's surface, is under TOL. On that:
//   ground    y 0; inside a cut (the spec's cuts: a museum dug below ground) its floor, and any deck below y 0 there
//   support   every part connects, through a chain of touching parts, to the ground; the solid kinds (decks, vessels,
//             blocks, halls, canopies…) rest on something that reaches lower than they do
//   ends      a pipe's ends sit on or in a vessel, a deck or another pipe; a stair's ends land on a deck (at its level)
//             or the ground; a truss's or a beam's ends meet a deck, a truss, a beam, a vessel, a block, a roof sheet
//             or the ground; the catwalk and the walkways' open ends meet decks; a sign's back and a hut's floor sit
//             flush on a wall and a deck; the banners' rod hangs within bracket reach of a wall
//   clipping  a pipe, stair, truss or beam that runs through a solid (or a pipe through a lattice's chords) away from
//             its own ends, unless the pair is on the short list of intended crossings (the spec's crossings)
//   stair-rail a railed flight's handrails clear of every other part along the flight (stairRailProblems)
//   rail-join the railings are one system (railJoinProblems): every handrail ends at a post; where a flight meets a railed
//             deck its handrail ends on the deck's edge, in the post of the railing's opening, at the same height; a
//             walkway's side rails end in the posts of the deck they run onto
//   headroom  every flight (and 0.6 m onto its landings), walkway and landing clear to 2.1 m over its floor (below)
//   hall      a hall of its own section stands on its floor, within its width, its ridge its top, with no doors
//   coplanar  (opt-in, spec.coplanar) no two decks overlap in plan with their tops within 6 cm (they flicker from afar)
//   water     a pool's water (a deck whose id says water) sits 6 cm or more under a rim along every edge
//   the building's own rules (spec.rules): Nave Lewis's bays tile its ridge, its tubes land in the block and the Domo…

const fmt = (q: V3) => `(${q.map((c) => c.toFixed(1)).join(', ')})`

/** a joint's slack: parts closer than this touch */
const TOL = 0.12

/** a part's members, as capsules (the linear kinds) */
interface Seg { a: V3; b: V3; r: number }
function segsOf(p: Part): Seg[] {
  switch (p.kind) {
    case 'pipe': {
      const pts = p.closed ? [...p.points, p.points[0]!] : p.points
      return pts.slice(1).map((b, i) => ({ a: pts[i]!, b, r: p.r }))
    }
    case 'truss': {
      // the four chords and the two end frames
      const { w, n } = memberAxes(p.from, p.to, p.yaw)
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add([0, 0, 0], w, (i! * p.width) / 2), n, (j! * p.depth) / 2))
      const out: Seg[] = cs.map((c) => ({ a: add(p.from, c), b: add(p.to, c), r: 0.15 }))
      for (const e of [p.from, p.to]) cs.forEach((c, k) => out.push({ a: add(e, c), b: add(e, cs[(k + 1) % 4]!), r: 0.15 }))
      return out
    }
    case 'beam':
      return [{ a: p.from, b: p.to, r: Math.min(p.width, p.depth) / 2 }]
    case 'stair': {
      const { w } = memberAxes(p.from, p.to)
      return [-1, 1].map((s) => ({ a: add(p.from, w, (s * p.width) / 2), b: add(p.to, w, (s * p.width) / 2), r: 0.2 }))
    }
    case 'flags':
      return [{ a: p.from, b: p.to, r: 0.1 }]
    case 'canopy':
      return p.posts ? p.corners.map((k) => ({ a: [k[0], 0, k[2]] as V3, b: k, r: 0.13 })) : []
    default:
      return []
  }
}

/** points over a solid part's surface */
function pointsOf(p: Part): V3[] {
  switch (p.kind) {
    case 'vessel': {
      const out: V3[] = []
      const pr = p.profile
      // round it, or across its wedge (with its end faces' middle line out from the axis)
      const wedge = p.sweep ? vesselAngles(p, 12) : null
      const ring = (r: number, y: number) => {
        if (r < 0.05) out.push([p.at[0], p.at[1] + y, p.at[2]])
        else if (wedge) {
          for (const a of wedge) out.push([p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)])
          for (const a of [wedge[0]!, wedge[wedge.length - 1]!]) out.push([p.at[0] + (r / 2) * Math.sin(a), p.at[1] + y, p.at[2] + (r / 2) * Math.cos(a)])
        } else for (let k = 0; k < 12; k++) out.push([p.at[0] + r * Math.cos((k / 12) * Math.PI * 2), p.at[1] + y, p.at[2] + r * Math.sin((k / 12) * Math.PI * 2)])
      }
      for (let i = 0; i < pr.length; i++) {
        ring(pr[i]![0], pr[i]![1])
        if (i === 0) continue
        const [r0, y0] = pr[i - 1]!
        const [r1, y1] = pr[i]!
        const n = Math.floor((y1 - y0) / 1.5)
        for (let k = 1; k < n; k++) ring(r0 + ((r1 - r0) * k) / n, y0 + ((y1 - y0) * k) / n)
      }
      out.push([p.at[0], p.at[1] + pr[0]![1], p.at[2]])
      return p.axis ? out.map((q) => outOfVessel(p, q)) : out
    }
    case 'deck': {
      const out: V3[] = []
      const n = p.outline.length
      let cx = 0
      let cz = 0
      p.outline.forEach(([x, z], i) => {
        const [x1, z1] = p.outline[(i + 1) % n]!
        cx += x / n
        cz += z / n
        for (const y of [p.y, p.y - p.thick]) out.push([x, y, z], [(x + x1) / 2, y, (z + z1) / 2])
      })
      out.push([cx, p.y, cz], [cx, p.y - p.thick, cz])
      return out
    }
    case 'box':
      return obbPoints(boxOBB(p))
    case 'wall':
      return obbPoints(wallOBB(p))
    case 'sign':
      return obbPoints(signOBB(p))
    case 'beam':
      return obbPoints(memberBox(p.from, p.to, p.width, p.depth, p.yaw))
    case 'stair':
      return obbPoints(stairOBB(p))
    case 'hall': {
      const out: V3[] = []
      for (const [x, y] of hallSection(p)) for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) out.push(hallW(p, x, y, z * p.length))
      return out
    }
    case 'disc': {
      const out: V3[] = [[p.at[0], p.at[1], p.at[2]]]
      for (let k = 0; k < 16; k++) for (const y of [0, p.at[1]]) out.push([p.at[0] + (p.r + 0.8) * Math.cos((k / 16) * Math.PI * 2), y, p.at[2] + (p.r + 0.8) * Math.sin((k / 16) * Math.PI * 2)])
      return out
    }
    case 'slope': {
      const out: V3[] = []
      const at = (x: number, z: number) => out.push([x, 0, z], [x, Math.max(0.05, planeY(p.plane, x, z)), z])
      p.outline.forEach(([x, z], i) => {
        const [x1, z1] = p.outline[(i + 1) % p.outline.length]!
        at(x, z)
        at((x + x1) / 2, (z + z1) / 2)
      })
      for (const h of p.holes) for (let k = 0; k < 16; k++) at(h.at[0] + h.r * Math.cos((k / 16) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 16) * Math.PI * 2))
      return out
    }
    case 'canopy': {
      const [a, b, c, d] = p.corners
      const out: V3[] = []
      for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) {
        const q = lerp3(lerp3(a, b, u), lerp3(d, c, u), v)
        out.push(q, add(q, [0, -p.thick, 0]))
      }
      return out
    }
    case 'rock': {
      const c: V3 = [p.at[0], p.at[1] + p.r * 0.45, p.at[2]]
      return [[p.at[0], p.at[1], p.at[2]], add(c, [0, p.r * 0.7, 0]), add(c, [p.r, 0, 0]), add(c, [-p.r, 0, 0]), add(c, [0, 0, p.r]), add(c, [0, 0, -p.r])]
    }
    case 'vault': {
      // its outer arch across it at the ends, the glass walls and between; the glass walls' inner arch
      const out: V3[] = []
      const zg = vaultGlass(p)
      for (let k = 0; k <= 16; k++) {
        const [x, y] = vaultArc(p, k / 16)
        const e = vaultEnd(p, y)
        for (const z of [-e, -zg, -zg / 2, 0, zg / 2, zg, e]) out.push(vaultW(p, x, y, z))
        const [xi, yi] = vaultArc(p, k / 16, true)
        for (const z of [-zg, zg]) out.push(vaultW(p, xi, yi, z))
      }
      return out
    }
    default:
      return []
  }
}

/** the smallest gap between a capsule and a part: the capsule sampled every 0.2 m where it passes the part's bounds */
function segGap(p: Part, b: Box3, s: Seg, skip = 0) {
  const d = sub3(s.b, s.a)
  const L = Math.hypot(d[0], d[1], d[2])
  let t0 = L > 0 ? skip / L : 0
  let t1 = L > 0 ? 1 - skip / L : 1
  const m = s.r + TOL
  for (let i = 0; i < 3 && t0 <= t1; i++) {
    const lo = b.min[i]! - m - s.a[i]!
    const hi = b.max[i]! + m - s.a[i]!
    if (Math.abs(d[i]!) < 1e-9) {
      if (lo > 0 || hi < 0) return { gap: Infinity, at: s.a }
      continue
    }
    const u = lo / d[i]!
    const v = hi / d[i]!
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  if (t0 > t1) return { gap: Infinity, at: s.a }
  const n = Math.max(1, Math.ceil(((t1 - t0) * L) / 0.2))
  let best = { gap: Infinity, at: s.a }
  for (let k = 0; k <= n; k++) {
    const q = lerp3(s.a, s.b, t0 + ((t1 - t0) * k) / n)
    const g = distanceTo(p, q) - s.r
    if (g < best.gap) best = { gap: g, at: q }
  }
  return best
}

/** how deep a point sits inside a solid part (≤ 0 outside it): for a lattice's chords, which may touch what they carry */
function depthIn(p: Part, q: V3): number {
  const obb = (b: OBB) => {
    const l = obbLocal(b, q)
    return Math.min(b.h[0] - Math.abs(l[0]), b.h[1] - Math.abs(l[1]), b.h[2] - Math.abs(l[2]))
  }
  switch (p.kind) {
    case 'deck':
      return Math.min(q[1] - (p.y - p.thick), p.y - q[1], -polyDist(p.outline, q[0], q[2]))
    case 'box':
      return obb(boxOBB(p))
    case 'wall':
      return obb(wallOBB(p))
    case 'sign':
      return obb(signOBB(p))
    case 'vessel': {
      if (p.axis) q = intoVessel(p, q)
      const y = q[1] - p.at[1]
      const pr = p.profile
      const r = vesselR(p, y)
      return Math.min(r - Math.hypot(q[0] - p.at[0], q[2] - p.at[2]), y - pr[0]![1], pr[pr.length - 1]![1] - y, -sweepDist(p, q[0], q[2]))
    }
    case 'hall': {
      const c = Math.cos(p.yaw)
      const sn = Math.sin(p.yaw)
      const dx = q[0] - p.at[0]
      const dz = q[2] - p.at[1]
      return Math.min(-polyDist(hallSection(p), dx * c - dz * sn, q[1] - (p.base ?? 0)), p.length / 2 - Math.abs(dx * sn + dz * c))
    }
    case 'disc':
      return Math.min(p.r + 0.8 - Math.hypot(q[0] - p.at[0], q[2] - p.at[2]), q[1], p.at[1] + 0.5 - q[1])
    default:
      return -distanceTo(p, q)
  }
}

/** a vessel and a deck: the vessel's round crossing the slab's band, against the deck's outline */
function vesselDeckGap(v: Vessel, d: Deck) {
  const vb = v.at[1] + v.profile[0]![1]
  const vt = v.at[1] + v.profile[v.profile.length - 1]![1]
  const y0 = d.y - d.thick
  const sd = polyDist(d.outline, v.at[0], v.at[2])
  const lo = Math.max(y0, vb)
  const hi = Math.min(d.y, vt)
  if (lo <= hi) {
    let m = Infinity
    for (let k = 0; k <= 4; k++) m = Math.min(m, Math.max(0, sd - vesselR(v, lo + ((hi - lo) * k) / 4 - v.at[1])))
    return m
  }
  const y = vt < y0 ? vt : vb
  return Math.hypot(vt < y0 ? y0 - vt : vb - d.y, Math.max(0, sd - vesselR(v, y - v.at[1])))
}

/** the gap between two parts (0 when they touch or overlap) */
function gapBetween(a: Part, ba: Box3, b: Part, bb: Box3) {
  if (boxGap(ba, bb) > TOL + 0.3) return Infinity
  // (a whole upright vessel's round against the slab; a wedge takes the sampled way below)
  if (a.kind === 'vessel' && !a.axis && !a.sweep && b.kind === 'deck') return vesselDeckGap(a, b)
  if (a.kind === 'deck' && b.kind === 'vessel' && !b.axis && !b.sweep) return vesselDeckGap(b, a)
  let m = Infinity
  for (const s of segsOf(a)) m = Math.min(m, segGap(b, bb, s).gap)
  if (m <= 0) return 0
  for (const s of segsOf(b)) m = Math.min(m, segGap(a, ba, s).gap)
  if (m <= 0) return 0
  for (const q of pointsOf(a)) m = Math.min(m, distanceTo(b, q))
  for (const q of pointsOf(b)) m = Math.min(m, distanceTo(a, q))
  return Math.max(0, m)
}

// ── headroom ──────────────────────────────────────────────────────────────────────────────────────────────────────
//
// The walker's paths (every flight, run on 0.6 m past each end onto its landings; the walkways' middle lines; the
// stair tower's landings) must be clear from the floor to HEADROOM over it: nothing within BODY_CLEAR of the line the
// walker's middle follows. A deck no more than a step above the floor there is one it steps onto, not a ledge. A
// lattice counts only where it is: its four faces (less their doorways) and its end frames, not its hollow inside; a
// hall that is a room (raised, or with doors) only at its walls (less their doorways) and its ceiling.

/** the clear height a walker's path keeps over its floor (m), and how close to its middle line a part may come */
const HEADROOM = 2.1
const BODY_CLEAR = 0.2
/** the highest a deck may stand over the floor and still be stepped onto (the walk world's STEP) */
const STEP_UP = 0.6

/** the distance from q to a lattice's faces (less their doorways) and its end frames (but a frame at the walker's feet,
 *  under `floor` + a step, is a sill it steps over) */
function latticeDist(p: Truss, q: V3, floor: number): number {
  const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
  const d = sub3(q, p.from)
  const l0 = dot3(d, a)
  const l1 = dot3(d, w)
  const l2 = dot3(d, n)
  const hw = p.width / 2
  const hd = p.depth / 2
  let m = Infinity
  for (const face of ['+w', '-w', '+d', '-d'] as const) {
    const across = face[1] === 'w'
    const normal = across ? l1 - (face[0] === '+' ? hw : -hw) : l2 - (face[0] === '+' ? hd : -hd)
    const side = across ? Math.max(0, Math.abs(l2) - hd) : Math.max(0, Math.abs(l1) - hw)
    // the face's spans along the member, less its doorways
    let spans: [number, number][] = [[0, len]]
    for (const dr of p.doors ?? []) {
      if (dr.face !== face) continue
      spans = spans.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, dr.y0)], [Math.max(s0, dr.y0 + dr.height), s1]]).filter(([s0, s1]) => s1 > s0 + 1e-6)
    }
    for (const [s0, s1] of spans) m = Math.min(m, Math.hypot(normal, side, Math.max(0, s0 - l0, l0 - s1)))
  }
  // the end frames: the four edges round each end
  const cs: V3[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add([0, 0, 0], w, i! * hw), n, j! * hd))
  for (const e of [p.from, p.to])
    cs.forEach((c, k) => {
      const [a0, a1] = [add(e, c), add(e, cs[(k + 1) % 4]!)]
      if (Math.max(a0[1], a1[1]) > floor + STEP_UP) m = Math.min(m, segDist(q, a0, a1) - 0.15)
    })
  return Math.max(0, m)
}


/** the distance from q to a room-hall's walls (less its doors) and its ceiling at the eaves */
function hallWallDist(p: Hall, q: V3): number {
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const dx = q[0] - p.at[0]
  const dz = q[2] - p.at[1]
  const x = dx * c - dz * sn
  const z = dx * sn + dz * c
  const y = q[1] - (p.base ?? 0)
  const h = p.width / 2
  const L = p.length / 2
  let m = Math.hypot(y - p.eaves, Math.max(0, Math.abs(x) - h), Math.max(0, Math.abs(z) - L))
  for (const wl of hallWalls(p)) {
    const onX = wl.side[1] === 'x'
    const normal = (onX ? x : z) - (wl.side[0] === '+' ? 1 : -1) * (onX ? h : L)
    const u = onX ? z : x
    m = Math.min(m, Math.hypot(normal, Math.max(0, wl.u0 - u, u - wl.u1), Math.max(0, wl.y0 - y, y - wl.y1)))
  }
  return m
}

/** how close a walker's middle line at q (standing on `floor`) comes to a part (a lattice's faces, a room's walls,
 *  anything else's solid); Infinity for what it steps onto: a deck, or a flight's treads there, no more than a step up */
function walkerDist(o: Part, q: V3, floor: number) {
  if (o.kind === 'deck' && o.y <= floor + STEP_UP) return Infinity
  if (o.kind === 'stair') {
    const d2: V2 = [o.to[0] - o.from[0], o.to[2] - o.from[2]]
    const l = Math.hypot(...d2)
    const t = clamp(((q[0] - o.from[0]) * d2[0] + (q[2] - o.from[2]) * d2[1]) / (l * l), 0, 1)
    if (o.from[1] + (o.to[1] - o.from[1]) * t <= floor + STEP_UP) return Infinity
  }
  if (o.kind === 'truss') return latticeDist(o, q, floor)
  if (o.kind === 'hall' && ((o.base ?? 0) > 0.05 || o.doors?.length)) return hallWallDist(o, q)
  return distanceTo(o, q)
}

/** the walker's paths: [the part, the floor points its middle line passes] */
function walkerPaths(parts: Part[]): [Part, V3[]][] {
  const out: [Part, V3[]][] = []
  for (const p of parts) {
    const pts: V3[] = []
    if (p.kind === 'stair') {
      const d2: V2 = [p.to[0] - p.from[0], p.to[2] - p.from[2]]
      const l = Math.hypot(...d2)
      const u: V2 = [d2[0] / l, d2[1] / l]
      const side: V2 = [-u[1], u[0]]
      const off = Math.max(0, p.width / 2 - 0.35)
      for (let t = -0.6; t <= l + 0.6 + 1e-6; t += 0.2) {
        const y = p.from[1] + (p.to[1] - p.from[1]) * clamp(t / l, 0, 1)
        for (const o of off ? [-off, 0, off] : [0]) pts.push([p.from[0] + u[0] * t + side[0] * o, y, p.from[2] + u[1] * t + side[1] * o])
      }
    } else if (p.kind === 'deck' && WALKWAY.test(p.id) && Array.isArray(p.rails)) {
      const open = p.outline.map((_, i) => i).filter((i) => !(p.rails as boolean[])[i])
      if (open.length !== 2) continue
      const mid = (i: number): V2 => {
        const a = p.outline[i]!
        const b = p.outline[(i + 1) % p.outline.length]!
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      }
      const [m0, m1] = [mid(open[0]!), mid(open[1]!)]
      const l = Math.hypot(m1[0] - m0[0], m1[1] - m0[1])
      const u: V2 = [(m1[0] - m0[0]) / l, (m1[1] - m0[1]) / l]
      for (let t = -0.5; t <= l + 0.5 + 1e-6; t += 0.25) for (const o of [-0.3, 0, 0.3]) pts.push([m0[0] + u[0] * t - u[1] * o, p.y, m0[1] + u[1] * t + u[0] * o])
    } else if (p.kind === 'deck' && /landing/.test(p.id)) {
      const xs = p.outline.map((q) => q[0])
      const zs = p.outline.map((q) => q[1])
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.4)
        for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.4) if (polyDist(p.outline, x, z) < -0.35) pts.push([x, p.y, z])
    }
    if (pts.length) out.push([p, pts])
  }
  return out
}

/** the headroom problems: a part within reach of a walker's path, from its floor to HEADROOM over it */
function headroomProblems(parts: Part[], bounds: Box3[]): string[] {
  const out: string[] = []
  const HS = [0.3, 0.8, 1.3, 1.8, HEADROOM]
  for (const [p, pts] of walkerPaths(parts)) {
    const min: V3 = [Infinity, Infinity, Infinity]
    const max: V3 = [-Infinity, -Infinity, -Infinity]
    for (const q of pts) for (let i = 0; i < 3; i++) (min[i] = Math.min(min[i]!, q[i]!)), (max[i] = Math.max(max[i]!, q[i]! + (i === 1 ? HEADROOM : 0)))
    const box: Box3 = { min, max }
    parts.forEach((o, j) => {
      if (o === p || boxGap(box, bounds[j]!) > BODY_CLEAR + 0.1) return
      for (const q of pts) {
        for (const h of HS) {
          const at: V3 = [q[0], q[1] + h, q[2]]
          if (walkerDist(o, at, q[1]) < BODY_CLEAR) {
            out.push(`headroom: ${p.kind} ${p.id}'s path is blocked by ${o.kind} ${o.id} ${h.toFixed(1)} m over its floor at ${fmt(at)}`)
            return
          }
        }
      }
    })
  }
  return out
}

/** the handrails' heights over a flight's treads (the massing's RAIL_TOP and mid-rail) */
const STAIR_RAILS = [0.55, 1.1]

/**
 * The handrail problems: a railed flight's rails (up each side, at STAIR_RAILS over its treads' line, away from its ends
 * where they meet the decks' railings) run through another part: into a solid, through a lattice's face (a lattice the
 * flight climbs inside counts only at its faces; any other, a leg or a girder, is solid through), a member, a pipe or
 * another flight.
 */
function stairRailProblems(parts: Part[], bounds: Box3[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (p.kind !== 'stair' || p.rails === false) continue
    const d2: V2 = [p.to[0] - p.from[0], p.to[2] - p.from[2]]
    const l = Math.hypot(...d2)
    const side: V2 = [-d2[1] / l, d2[0] / l]
    const pts: V3[] = []
    const len = Math.hypot(l, p.to[1] - p.from[1])
    for (let t = 0.3; t <= len - 0.3 + 1e-6; t += 0.05) {
      const f = t / len
      for (const s of [-1, 1])
        for (const h of STAIR_RAILS) pts.push([p.from[0] + d2[0] * f + side[0] * s * (p.width / 2), p.from[1] + (p.to[1] - p.from[1]) * f + h, p.from[2] + d2[1] * f + side[1] * s * (p.width / 2)])
    }
    const mid = lerp3(p.from, p.to, 0.5)
    const box: Box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    for (const q of pts) for (let i = 0; i < 3; i++) (box.min[i] = Math.min(box.min[i]!, q[i]!)), (box.max[i] = Math.max(box.max[i]!, q[i]!))
    parts.forEach((o, j) => {
      if (o === p || boxGap(box, bounds[j]!) > 0.1 || ['sign', 'flags', 'slope'].includes(o.kind)) return
      const inside = o.kind === 'truss' && obbDist(memberBox(o.from, o.to, o.width, o.depth, o.yaw), mid) === 0
      const hit = (q: V3) => {
        // (a lattice climbed inside, or a room: only their faces and walls, above the treads there)
        if (o.kind === 'truss') return inside ? latticeDist(o, q, q[1] - 1.1) < 0.05 : obbDist(memberBox(o.from, o.to, o.width, o.depth, o.yaw), q) < 0.05
        if (o.kind === 'hall' && ((o.base ?? 0) > 0.05 || o.doors?.length)) return hallWallDist(o, q) < 0.05
        if (['beam', 'pipe', 'stair', 'rock', 'canopy'].includes(o.kind)) return distanceTo(o, q) < 0.05
        return depthIn(o, q) > 0.03
      }
      const q = pts.find(hit)
      if (q) out.push(`stair-rail: ${p.id}'s handrail runs through ${o.kind} ${o.id} at ${fmt(q)}`)
    })
  }
  return out
}

/**
 * The rail-join problems. Every railed flight's handrail (both sides, both ends) ends at a post: its own, or a deck's.
 * Where it ends on a railed deck (at the deck's level, on or in its outline) it ends on the deck's edge (not short of
 * it, not out over the deck), and the deck's nearest post (its railing's corner or end) stands where the handrail ends
 * (or its level return does) within POST_JOIN, over the same floor, so the top rails meet at the same height; a deck
 * with no post within a metre there has no railing to meet. A walkway's side rails end in the posts of the decks at its
 * open ends the same way.
 */
function railJoinProblems(parts: Part[]): string[] {
  const out: string[] = []
  const railed = parts.filter((d): d is Deck => d.kind === 'deck' && d.rails !== false)
  const postsOf = (d: Deck) => cornerPosts(d).map((i) => d.outline[i]!)
  /** the deck railing at q's level whose outline q lies on or in, and how far its nearest post is */
  const meet = (q: V3, self?: Deck) => {
    for (const d of railed) {
      if (d === self || Math.abs(d.y - q[1]) > 0.03) continue
      const edge = polyDist(d.outline, q[0], q[2])
      if (edge > 0.05) continue
      const post = Math.min(...postsOf(d).map((c) => Math.hypot(c[0] - q[0], c[1] - q[2])))
      return { d, edge, post }
    }
    return null
  }
  // (the posts the flights stand themselves: one may carry the handrail ends of two flights side by side)
  const own = parts.flatMap((p) => (p.kind === 'stair' ? (p.handrails ?? []).flatMap((h) => h.posts.filter((q): q is V3 => !!q)) : []))
  const carried = (q: V3) => own.some((o) => Math.abs(o[1] - q[1]) < 0.02 && Math.hypot(o[0] - q[0], o[2] - q[2]) <= 0.06)
  for (const p of parts) {
    if (p.kind !== 'stair' || p.rails === false) continue
    if (!p.handrails) {
      out.push(`rail-join: ${p.id} has no handrails worked out`)
      continue
    }
    p.handrails.forEach((h, k) => {
      ;(['foot', 'head'] as const).forEach((end, e) => {
        const at = h[end]
        const ret = h.returns[e]
        const m = meet(at)
        if (!m) {
          if (!h.posts[e] && !carried(at)) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends at its ${end} ${fmt(at)} on no post`)
          return
        }
        if (Math.abs(m.edge) > POST_JOIN) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends ${Math.abs(m.edge).toFixed(2)} m ${m.edge < 0 ? 'in over' : 'short of'} ${m.d.id}'s edge at its ${end} ${fmt(at)}`)
        const to = ret ?? at
        const post = Math.min(...postsOf(m.d).map((c) => Math.hypot(c[0] - to[0], c[1] - to[2])))
        if (post <= 1 && post > POST_JOIN) out.push(`rail-join: ${p.id}'s handrail ${k + 1} misses ${m.d.id}'s post by ${post.toFixed(2)} m at its ${end} ${fmt(to)}`)
        if (post > 1 && !h.posts[e] && !ret && !carried(at)) out.push(`rail-join: ${p.id}'s handrail ${k + 1} ends at its ${end} ${fmt(at)} on no post`)
        if (ret && Math.hypot(ret[0] - at[0], ret[2] - at[2]) > RETURN_REACH + 1e-6) out.push(`rail-join: ${p.id}'s handrail ${k + 1} returns ${Math.hypot(ret[0] - at[0], ret[2] - at[2]).toFixed(2)} m at its ${end}`)
      })
    })
  }
  for (const w of railed) {
    if (!WALKWAY.test(w.id) || !Array.isArray(w.rails)) continue
    const n = w.outline.length
    for (let i = 0; i < n; i++) {
      if (w.rails[i]) continue
      for (const q of [w.outline[i]!, w.outline[(i + 1) % n]!]) {
        const m = meet([q[0], w.y, q[1]], w)
        if (m && m.post <= 1 && m.post > POST_JOIN) out.push(`rail-join: ${w.id}'s side rail misses ${m.d.id}'s post by ${m.post.toFixed(2)} m at ${fmt([q[0], w.y, q[1]])}`)
      }
    }
  }
  return out
}

/** the solid kinds that must rest on something reaching lower */
const RESTING: Kind[] = ['vessel', 'deck', 'box', 'hall', 'canopy', 'disc', 'slope', 'wall', 'rock', 'vault']
/** what a truss's or a beam's end may meet (a column's head may carry a roof sheet) */
const END_ON: Kind[] = ['deck', 'truss', 'beam', 'vessel', 'box', 'hall', 'wall', 'canopy', 'vault']

// one entry per parts array and spec: a single shared entry was evicted by every other landmark, so every call missed
const cache = new WeakMap<Part[], WeakMap<BlueprintSpec, string[]>>()

let unchecked = 0

/**
 * Runs a synchronous `build` with checkBlueprint switched off: the park's landmark and interior builds, where the check
 * was 85-97% of a near build (accesos 373-571 ms). The stage pages, the `i` variants and blueprints.test.ts still check.
 * Builds are synchronous, so the scope is exact.
 */
export function withoutChecks<T>(build: () => T): T {
  unchecked++
  try {
    return build()
  } finally {
    unchecked--
  }
}

/**
 * The blueprint's problems, each prefixed with its check: missing groups or parts, duplicate ids, groups the spec
 * doesn't declare, parts outside the site or under the ground (outside the spec's cuts, or under their floors), and
 * the connection checks above (support, rests, pipe-end, stair-end, member-end, walkway, sign, flags, hut, hall, water,
 * coplanar when asked, clip), the building's own rules, and the walker's headroom over every flight, walkway and landing.
 * Inside withoutChecks it reports nothing, and caches nothing.
 */
export function checkBlueprint(parts: Part[], spec: BlueprintSpec): string[] {
  if (unchecked) return []
  const hit = cache.get(parts)?.get(spec)
  if (hit) return hit
  const out: string[] = []
  const ids = new Set<string>()
  for (const p of parts) {
    if (ids.has(p.id)) out.push(`id: duplicate ${p.id}`)
    ids.add(p.id)
    if (!Object.hasOwn(spec.groups, p.group)) out.push(`group: ${p.id}'s group ${p.group} isn't one of the building's`)
  }
  for (const g of spec.requiredGroups ?? Object.keys(spec.groups)) if (!parts.some((p) => p.group === g)) out.push(`group: ${g} (${spec.groups[g]}) is missing`)
  for (const id of spec.required) if (!ids.has(id)) out.push(`part: ${id} is missing`)
  const bounds = parts.map(boundsOf)
  // the ground: y 0, or a cut's floor inside it (the deepest, where cuts overlap); and how deep a part may go there
  const cuts = spec.cuts ?? []
  const floorAt = (q: V3, slack: number) => Math.min(0, ...cuts.filter((c) => polyDist(c.outline, q[0], q[2]) <= slack).map((c) => -c.depth))
  const groundAt = (q: V3) => floorAt(q, 0)
  // (its surface's points, and its members' lines: a pipe's underside along them)
  const samples = parts.map((p) => {
    if (!cuts.length) return []
    const drop = p.kind === 'pipe' ? p.r : 0
    return [...pointsOf(p), ...segsOf(p).flatMap((g) => [g.a, g.b, lerp3(g.a, g.b, 0.5)].map((q): V3 => [q[0], q[1] - drop, q[2]]))]
  })
  // (a part on the ground: reaching y 0 where it isn't dug; in a cut, reaching its floor, or a deck going below y 0 there:
  // a dug level's floor, or a lid flush with the ground over the cut)
  const grounded = parts.map((p, i) => {
    if (bounds[i]!.min[1] > 0.05) return false
    if (!samples[i]!.some((q) => groundAt(q) < 0)) return true
    return (p.kind === 'deck' && bounds[i]!.min[1] < -0.05) || samples[i]!.some((q) => q[1] <= groundAt(q) + 0.05)
  })
  const { x: [x0, x1], z: [z0, z1] } = spec.site
  parts.forEach((p, i) => {
    const b = bounds[i]!
    if (b.min[0] < x0 || b.max[0] > x1 || b.min[2] < z0 || b.max[2] > z1) out.push(`site: ${p.id} leaves the site (x ${x0}…${x1}, z ${z0}…${z1} m)`)
    if (b.min[1] < -0.05) {
      // (in a cut, down to its floor; a part whose samples don't reach its bounds' foot is judged by its bounds)
      const deep = samples[i]!.find((q) => q[1] < floorAt(q, CUT_SLACK) - 0.05)
      const seen = samples[i]!.some((q) => q[1] < b.min[1] + 0.05)
      if (!cuts.length || (!deep && !seen)) out.push(`site: ${p.id} goes below the ground (${b.min[1].toFixed(2)})`)
      else if (deep) {
        const f = floorAt(deep, CUT_SLACK)
        out.push(`site: ${p.id} goes below ${f < 0 ? `its cut's floor (${f.toFixed(2)})` : 'the ground outside the cuts'} to ${deep[1].toFixed(2)} at ${fmt(deep)}`)
      }
    }
  })

  // the contact graph
  const touch: number[][] = parts.map(() => [])
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      if (gapBetween(parts[i]!, bounds[i]!, parts[j]!, bounds[j]!) <= TOL) {
        touch[i]!.push(j)
        touch[j]!.push(i)
      }
    }
  }
  // support: a chain of touching parts down to the ground
  const reached = grounded.slice()
  const queue = parts.map((_, i) => i).filter((i) => grounded[i])
  while (queue.length) for (const j of touch[queue.pop()!]!) if (!reached[j]) (reached[j] = true), queue.push(j)
  parts.forEach((p, i) => {
    if (!reached[i]) out.push(`support: ${p.id} isn't connected to the ground${touch[i]!.length ? ` (it touches only ${touch[i]!.map((j) => parts[j]!.id).join(', ')})` : ' (it touches nothing)'}`)
  })
  // rests: the solid kinds sit on something reaching lower
  parts.forEach((p, i) => {
    if (!RESTING.includes(p.kind) || grounded[i]) return
    const under = touch[i]!.filter((j) => !['sign', 'flags', 'stair'].includes(parts[j]!.kind) && bounds[j]!.min[1] < bounds[i]!.min[1] - 0.05)
    if (!under.length) out.push(`rests: ${p.kind} ${p.id} (foot ${bounds[i]!.min[1].toFixed(1)} m up) rests on nothing${touch[i]!.length ? ` (it touches ${touch[i]!.map((j) => parts[j]!.id).join(', ')})` : ''}`)
  })

  const nearest = (q: V3, kinds: Kind[], self: Part) => {
    let best = Infinity
    let who = ''
    for (const o of parts) {
      if (o === self || !kinds.includes(o.kind)) continue
      const d = distanceTo(o, q)
      if (d < best) [best, who] = [d, o.id]
    }
    return { d: best, who }
  }
  for (const p of parts) {
    // pipe ends on or in a vessel, a deck or a pipe
    if (p.kind === 'pipe' && !p.closed) {
      for (const [end, q] of [['start', p.points[0]!], ['end', p.points[p.points.length - 1]!]] as const) {
        const n = nearest(q, ['vessel', 'deck', 'pipe'], p)
        if (n.d > TOL) out.push(`pipe-end: ${p.id}'s ${end} ${fmt(q)} is ${n.d.toFixed(2)} m off a vessel, deck or pipe (nearest ${n.who})`)
      }
    }
    // stair ends on a deck at its level, or the ground
    if (p.kind === 'stair') {
      for (const [end, q] of [['foot', p.from], ['head', p.to]] as const) {
        if (q[1] <= groundAt(q) + 0.25) continue
        let best = Infinity
        let who = ''
        for (const o of parts) {
          if (o.kind !== 'deck') continue
          const d = Math.hypot(Math.max(0, polyDist(o.outline, q[0], q[2])), Math.abs(o.y - q[1]))
          if (d < best) [best, who] = [d, o.id]
        }
        if (best > 0.3) out.push(`stair-end: ${p.id}'s ${end} ${fmt(q)} lands on no deck (nearest ${who}, ${best.toFixed(2)} m off)`)
      }
    }
    // a truss's or a beam's ends meet something (its end face: the centre and the section's corners)
    if (p.kind === 'truss' || p.kind === 'beam') {
      const { w, n } = memberAxes(p.from, p.to, p.yaw)
      const kinds: Kind[] = spec.deckEnds?.test(p.id) ? ['deck'] : END_ON
      for (const [end, e] of [['from', p.from], ['to', p.to]] as const) {
        const face = [e, ...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]].map(([i, j]) => add(add(e, w, (i! * p.width) / 2), n, (j! * p.depth) / 2))]
        if (face.some((q) => q[1] <= groundAt(q) + 0.05)) continue
        let best = { d: Infinity, who: '' }
        for (const q of face) {
          const m = nearest(q, kinds, p)
          if (m.d < best.d) best = m
        }
        if (best.d > TOL) out.push(`member-end: ${p.kind} ${p.id}'s ${end} end ${fmt(e)} meets no ${kinds.join('/')} (nearest ${best.who}, ${best.d.toFixed(2)} m off)`)
      }
    }
    // the walkways' open (unrailed) ends meet decks
    if (p.kind === 'deck' && WALKWAY.test(p.id) && Array.isArray(p.rails)) {
      p.outline.forEach(([x0, z0], k) => {
        if ((p.rails as boolean[])[k]) return
        const [x1, z1] = p.outline[(k + 1) % p.outline.length]!
        for (const t of [0.15, 0.5, 0.85]) {
          const q: V3 = [x0 + (x1 - x0) * t, p.y - p.thick / 2, z0 + (z1 - z0) * t]
          const m = nearest(q, ['deck'], p)
          if (m.d > TOL) {
            out.push(`walkway: ${p.id}'s open edge ${k} at ${fmt(q)} meets no deck (nearest ${m.who}, ${m.d.toFixed(2)} m off)`)
            break
          }
        }
      })
    }
    // a sign's back flush on a wall
    if (p.kind === 'sign') {
      const b = signOBB(p)
      const back = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => add(add(p.at, b.ax[0], i! * b.h[0]), b.ax[1], j! * b.h[1]))
      const worst = Math.max(...back.map((q) => nearest(add(q, b.ax[2], -0.02), ['box', 'hall', 'vessel', 'wall', 'vault'], p).d))
      if (worst > 0.03) out.push(`sign: ${p.id}'s back stands ${worst.toFixed(2)} m off the wall`)
    }
    // the banners' rod within bracket reach of a wall
    if (p.kind === 'flags') {
      for (const q of [p.from, p.to]) {
        const m = nearest(q, ['box', 'hall', 'wall'], p)
        if (m.d > 0.35) out.push(`flags: ${p.id}'s rod at ${fmt(q)} is ${m.d.toFixed(2)} m from a wall (nearest ${m.who})`)
      }
    }
    // a hut's floor on a deck (a raised hall whose id says canopy is an overhang, carried by the block it laps onto)
    if (p.kind === 'hall' && (p.base ?? 0) > 0.05 && !OVERHANG.test(p.id)) {
      for (const [x, z] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const q = hallW(p, (x * p.width) / 2, -0.02, (z * p.length) / 2)
        const m = nearest(q, ['deck'], p)
        if (m.d > TOL) {
          out.push(`hut: ${p.id}'s floor at ${fmt(q)} overhangs its deck (nearest ${m.who}, ${m.d.toFixed(2)} m off)`)
          break
        }
      }
    }
  }

  // a planted slope stays above the ground to its edge (a paved ramp, a slope whose id says ramp, comes down to RAMP_FOOT:
  // 6 cm over the paving it runs onto, never flush with it), and each hole is filled by the round thing it's cut for
  for (const p of parts) {
    if (p.kind !== 'slope') continue
    const low = Math.min(...p.outline.map(([x, z]) => planeY(p.plane, x, z)))
    if (low < (RAMP.test(p.id) ? RAMP_FOOT : 0.25)) out.push(`slope: ${p.id}'s plane dips to ${low.toFixed(2)} m at its edge`)
    for (const h of p.holes) {
      const ring = Array.from({ length: 16 }, (_, k): V3 => {
        const [x, z] = [h.at[0] + h.r * Math.cos((k / 16) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 16) * Math.PI * 2)]
        return [x, Math.max(0.05, planeY(p.plane, x, z)) / 2, z]
      })
      const fill = Math.min(...parts.filter((o) => o.kind === 'vessel' || o.kind === 'disc').map((o) => Math.max(...ring.map((q) => distanceTo(o, q)))))
      if (fill > TOL) out.push(`slope: ${p.id}'s hole at (${h.at.join(', ')}) leaves a ${fill.toFixed(2)} m gap round what fills it`)
    }
  }

  // a hall with its own section: standing on its floor, within its width, and no doors (they're cut in gable walls)
  for (const p of parts) {
    if (p.kind !== 'hall' || !p.section) continue
    const ys = p.section.map(([, y]) => y)
    if (Math.min(...ys) < -1e-6 || Math.min(...ys) > 0.05) out.push(`hall: ${p.id}'s section doesn't stand on its floor (lowest y ${Math.min(...ys).toFixed(2)})`)
    if (p.section.some(([x]) => Math.abs(x) > p.width / 2 + 1e-6)) out.push(`hall: ${p.id}'s section is wider than its width (${p.width} m)`)
    if (Math.abs(Math.max(...ys) - p.ridge) > 0.01) out.push(`hall: ${p.id}'s ridge (${p.ridge}) isn't its section's top (${Math.max(...ys).toFixed(2)})`)
    if (p.doors?.length) out.push(`hall: ${p.id} has a section and doors (doors are cut in the gable's walls only)`)
  }
  // coplanar: two floors overlapping in plan with their tops within COPLANAR of each other flicker from afar
  const decks = parts.map((p, i) => [p, i] as const).filter((e): e is readonly [Deck, number] => e[0].kind === 'deck')
  const inner = (d: Deck): V2[] => {
    const n = d.outline.length
    const c: V2 = [d.outline.reduce((s, q) => s + q[0], 0) / n, d.outline.reduce((s, q) => s + q[1], 0) / n]
    return [...d.outline.map(([x, z]): V2 => [x + (c[0] - x) * 0.02, z + (c[1] - z) * 0.02]), c].filter((q) => polyDist(d.outline, q[0], q[1]) < -0.05)
  }
  for (let a = 0; spec.coplanar && a < decks.length; a++)
    for (let b = a + 1; b < decks.length; b++) {
      const [da, ia] = decks[a]!
      const [db, ib] = decks[b]!
      if (Math.abs(da.y - db.y) >= COPLANAR - 1e-6 || boxGap(bounds[ia]!, bounds[ib]!) > 0) continue
      const over = inner(da).find((q) => polyDist(db.outline, q[0], q[1]) < -0.05) ?? inner(db).find((q) => polyDist(da.outline, q[0], q[1]) < -0.05)
      if (over) out.push(`coplanar: decks ${da.id} and ${db.id} overlap at (${over.map((c) => c.toFixed(1)).join(', ')}) with their tops ${Math.abs(da.y - db.y).toFixed(2)} m apart`)
    }
  // water: a pool's surface sits WATER_DROP or more under a rim all round (a wall, a block or a vessel along each edge)
  for (const [w] of decks) {
    if (!WATER.test(w.id)) continue
    const n = w.outline.length
    for (let k = 0; k < n; k++) {
      const [x0, z0] = w.outline[k]!
      const [x1, z1] = w.outline[(k + 1) % n]!
      if (Math.hypot(x1 - x0, z1 - z0) < 0.3) continue
      for (const t of [0.2, 0.5, 0.8]) {
        const q: V3 = [x0 + (x1 - x0) * t, w.y - 0.02, z0 + (z1 - z0) * t]
        const rims = parts.filter((o) => (o.kind === 'wall' || o.kind === 'box' || o.kind === 'vessel') && distanceTo(o, q) <= 0.15)
        const low = rims.find((o) => boundsOf(o).max[1] < w.y + WATER_DROP - 1e-6)
        if (!rims.length) out.push(`water: ${w.id}'s edge ${k} at ${fmt(q)} has no rim`)
        else if (low) out.push(`water: ${w.id} stands ${(w.y - boundsOf(low).max[1]).toFixed(2)} m over its rim ${low.id} (it must sit ${WATER_DROP} m under it) at ${fmt(q)}`)
        else continue
        break
      }
    }
  }
  // the building's own rules
  for (const rule of spec.rules ?? []) out.push(...rule(parts))

  // clipping: a linear part running through a solid (or a pipe through a lattice's chords) away from its own ends
  const SOLID: Kind[] = ['vessel', 'box', 'hall', 'deck', 'wall', 'disc', 'sign', 'vault']
  const crossing = (a: Part, b: Part) => spec.crossings.some(([x, y]) => (x.test(a.id) && y.test(b.id)) || (x.test(b.id) && y.test(a.id)))
  parts.forEach((p, i) => {
    // the linear pieces, each with the two points it's meant to land at (kept clear of by a metre or two)
    let pieces: { s: Seg; ends: V3[] }[]
    // a lattice's chords clip only when their axis runs inside a solid (they may lie along what they carry); the rest
    // clip when their surface cuts into one
    if (p.kind === 'pipe') {
      const segs = segsOf(p)
      const ends = p.closed ? [] : [p.points[0]!, p.points[p.points.length - 1]!]
      pieces = segs.map((s) => ({ s, ends }))
    } else if (p.kind === 'stair') pieces = [{ s: { a: p.from, b: p.to, r: 0.3 }, ends: [p.from, p.to] }]
    else if (p.kind === 'beam') pieces = [{ s: { a: p.from, b: p.to, r: Math.min(p.width, p.depth) / 2 }, ends: [p.from, p.to] }]
    else if (p.kind === 'truss') pieces = segsOf(p).slice(0, 4).map((s) => ({ s, ends: [s.a, s.b] }))
    else return
    parts.forEach((o, j) => {
      if (i === j || crossing(p, o)) return
      const chords = p.kind === 'pipe' && o.kind === 'truss'
      if (!chords && !SOLID.includes(o.kind)) return
      if (boxGap(bounds[i]!, bounds[j]!) > 0) return
      for (const { s, ends } of pieces) {
        const skip = Math.max(1, 2 * s.r)
        const keep = (q: V3) => ends.every((e) => Math.hypot(...sub3(q, e)) > skip)
        let hit: V3 | undefined
        const probe = (target: Part, b: Box3) => {
          if (p.kind === 'truss' && !chords) {
            // sample the chord's axis for its deepest point inside the solid, away from its ends
            const L = Math.hypot(...sub3(s.b, s.a))
            const n = Math.max(1, Math.ceil(L / 0.2))
            for (let k = 0; k <= n; k++) {
              const q = lerp3(s.a, s.b, k / n)
              if (q[0] < b.min[0] - 0.2 || q[0] > b.max[0] + 0.2 || q[1] < b.min[1] - 0.2 || q[1] > b.max[1] + 0.2 || q[2] < b.min[2] - 0.2 || q[2] > b.max[2] + 0.2) continue
              if (keep(q) && depthIn(target, q) > 0.05) return q
            }
            return undefined
          }
          for (const cut of [0, skip]) {
            const g = segGap(target, b, s, ends.length ? cut : 0)
            if (g.gap < -0.05 && keep(g.at)) return g.at
          }
          return undefined
        }
        if (chords) {
          for (const c of segsOf(o).slice(0, 4)) hit ??= probe({ kind: 'pipe', id: '', group: '', role: 'steel', r: c.r, points: [c.a, c.b] }, bounds[j]!)
        } else hit = probe(o, bounds[j]!)
        if (hit) {
          out.push(`clip: ${p.kind} ${p.id} runs through ${o.kind} ${o.id} at ${fmt(hit)}`)
          break
        }
      }
    })
  })
  // stair-rail: a flight's handrails (both sides, top rail and mid-rail) clear of every other part along the flight
  out.push(...stairRailProblems(parts, bounds))
  // rail-join: the railings meet post to post
  out.push(...railJoinProblems(parts))
  // headroom: every flight, walkway and landing clear from its floor to HEADROOM
  out.push(...headroomProblems(parts, bounds))
  let bySpec = cache.get(parts)
  if (!bySpec) cache.set(parts, (bySpec = new WeakMap()))
  bySpec.set(spec, out)
  return out
}
