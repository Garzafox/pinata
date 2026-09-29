// PROTOTYPE — Horno 3's massing: the blueprint (./blueprint) built as a white-card architect's maquette, one plain
// construction per kind (lathes, round pipes, open box lattices of chords and card strips, slabs with railings, flights
// of steps, blocks, gabled sheds, the sunflower disc, the planted slope…), merged into one flat-tinted mesh per material
// role. Round-2 styles can reuse it as their base: KINDS is the per-kind function map (part → pieces, each with a role),
// and buildMassing takes the parts, the colours and a filter. Every vertex is tagged with its part's index in `parts` and its
// role's in ROLES (aPart / aRole, ../fx/tag.ts), so the stage's intros and night lighting work on it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { tagPart } from '../fx/tag'
import type { BuildingBuilt } from '../types'
import { type Kind, type Part, type Role, ROLES, SIGN_DEPTH, type TrussDoor, type V3, hallWalls, planeY } from './blueprint'

/** a piece of geometry and the role it's painted in */
export interface Piece {
  role: Role
  geometry: THREE.BufferGeometry
}

/** the maquette's card tints */
export const CARD: Record<Role, string> = {
  rust: '#a4674a', steel: '#4b4e54', grey: '#a3a7ad', bluegrey: '#8ea3b4', glass: '#bcd3dc', concrete: '#d2cdc2', white: '#f4f1ea', green: '#8fae6a', accent: '#e39a3b',
}

const UP = new THREE.Vector3(0, 1, 0)
const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

/** a flat, position-only, non-indexed triangle soup (so everything merges) */
function soup(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k)
  if (n !== g) g.dispose()
  return n
}

function fromTris(tris: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3))
  return g
}

const pushQuad = (t: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) =>
  t.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z)

/** the across (w) and the other way (d) directions of a member from → to; a vertical one turned by yaw */
function frame(from: THREE.Vector3, to: THREE.Vector3, yaw = 0) {
  const ax = to.clone().sub(from)
  const len = ax.length()
  const a = ax.clone().divideScalar(len)
  let w: THREE.Vector3
  if (Math.abs(a.y) > 0.985) w = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  else w = new THREE.Vector3().crossVectors(a, UP).normalize()
  const d = new THREE.Vector3().crossVectors(w, a).normalize()
  return { a, len, w, d }
}

/** a box from → to with a rectangular section (w × d) */
function member(t: number[], from: THREE.Vector3, to: THREE.Vector3, w: THREE.Vector3, d: THREE.Vector3, sw: number, sd: number) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => w.clone().multiplyScalar((i! * sw) / 2).add(d.clone().multiplyScalar((j! * sd) / 2)))
  // wind outward whichever way (w, d, axis) turn, so back-face shadows don't speckle the lit faces
  const flip = new THREE.Vector3().crossVectors(w, d).dot(to.clone().sub(from)) < 0
  if (flip) c.reverse()
  const A = c.map((o) => from.clone().add(o))
  const B = c.map((o) => to.clone().add(o))
  for (let k = 0; k < 4; k++) pushQuad(t, A[k]!, A[(k + 1) % 4]!, B[(k + 1) % 4]!, B[k]!)
  pushQuad(t, A[3]!, A[2]!, A[1]!, A[0]!)
  pushQuad(t, B[0]!, B[1]!, B[2]!, B[3]!)
}

/** a flat card strip from p to q, lying in the plane with normal n */
function strip(t: number[], p: THREE.Vector3, q: THREE.Vector3, n: THREE.Vector3, width: number) {
  const s = new THREE.Vector3().crossVectors(n, q.clone().sub(p)).normalize().multiplyScalar(width / 2)
  pushQuad(t, p.clone().sub(s), q.clone().sub(s), q.clone().add(s), p.clone().add(s))
}

/** a lathe profile's radius at height y (the widest where it steps) */
function radiusAt(profile: [number, number][], y: number) {
  let r = 0
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (y < Math.min(y0, y1) || y > Math.max(y0, y1)) continue
    r = Math.max(r, y1 === y0 ? Math.max(r0, r1) : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0))
  }
  return r
}

function lathe(profile: [number, number][], sides: number) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), sides)
}

function extrudeXZ(outline: [number, number][], depth: number, holes: { at: [number, number]; r: number }[] = []) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))
  for (const h of holes) shape.holes.push(new THREE.Path().absarc(h.at[0], -h.at[1], h.r, 0, Math.PI * 2, true))
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2)
}

/** the height of a railing's top rail and its mid-rail over its floor (decks and flights alike) */
export const RAIL_TOP = 1.1
const RAIL_MID = 0.55

/** railings along a polyline's edges: a top rail, a mid-rail and card posts */
function railings(t: number[], outline: [number, number][], y: number, flags: boolean | boolean[]) {
  const n = outline.length
  for (let i = 0; i < n; i++) {
    if (flags === false || (Array.isArray(flags) && !flags[i])) continue
    const [x0, z0] = outline[i]!
    const [x1, z1] = outline[(i + 1) % n]!
    const p = new THREE.Vector3(x0, y, z0)
    const q = new THREE.Vector3(x1, y, z1)
    const len = p.distanceTo(q)
    if (len < 0.3) continue
    const along = q.clone().sub(p).normalize()
    const out = new THREE.Vector3(along.z, 0, -along.x)
    member(t, p.clone().setY(y + RAIL_TOP), q.clone().setY(y + RAIL_TOP), out, UP, 0.09, 0.09)
    member(t, p.clone().setY(y + RAIL_MID), q.clone().setY(y + RAIL_MID), out, UP, 0.05, 0.05)
    const posts = Math.max(1, Math.round(len / 2.2))
    for (let k = 0; k <= posts; k++) {
      const b = p.clone().lerp(q, k / posts)
      strip(t, b, b.clone().setY(y + RAIL_TOP), out, 0.1)
    }
  }
}

/**
 * A flight's handrails: up each side, on its stringer's line, a top rail and a mid-rail at the decks' railing heights
 * over the treads' line, and card posts (as the decks' railings have) up to the top rail, one at each end of the flight (where it
 * meets the deck's railing, cut open to exactly the flight's width) and about every 1.6 m between.
 */
function stairRails(lo: THREE.Vector3, hi: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3, width: number) {
  const t: number[] = []
  const len = lo.distanceTo(hi)
  const posts = Math.max(1, Math.round(len / 1.6))
  for (const s of [-1, 1]) {
    const o = side.clone().multiplyScalar((s * width) / 2)
    const a = lo.clone().add(o)
    const b = hi.clone().add(o)
    member(t, a.clone().setY(a.y + RAIL_TOP), b.clone().setY(b.y + RAIL_TOP), side, up, 0.09, 0.09)
    member(t, a.clone().setY(a.y + RAIL_MID), b.clone().setY(b.y + RAIL_MID), side, up, 0.05, 0.05)
    for (let k = 0; k <= posts; k++) {
      const q = a.clone().lerp(b, k / posts)
      strip(t, q, q.clone().setY(q.y + RAIL_TOP), side, 0.1)
    }
  }
  return t
}

/** a slatted pergola on a canopy's four corners: posts, two beams along one pair of edges, slats across them */
function pergola(p: Extract<Part, { kind: 'canopy' }>): Piece[] {
  const t: number[] = []
  const [c0, c1, c2, c3] = p.corners.map(v) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  // the slats' tops at the corners' height, the beams under them, the posts under the beams
  const slat = 0.18
  const beam = Math.max(0.2, p.thick - slat)
  const at = (c: THREE.Vector3, dy: number) => c.clone().setY(c.y + dy)
  for (const c of [c0, c1, c2, c3]) member(t, new THREE.Vector3(c.x, 0, c.z), at(c, -slat - beam), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 0.2, 0.2)
  for (const [a, b] of [[c0, c3], [c1, c2]] as const) member(t, at(a, -slat - beam / 2), at(b, -slat - beam / 2), frame(a, b).w, UP, beam, beam)
  // the slats across the beams, running a little past them
  const n = Math.max(4, Math.round(c0.distanceTo(c3) / 0.45))
  for (let k = 0; k <= n; k++) {
    const a = at(c0.clone().lerp(c3, k / n), -slat / 2)
    const b = at(c1.clone().lerp(c2, k / n), -slat / 2)
    const along = b.clone().sub(a).normalize()
    member(t, a.addScaledVector(along, -0.25), b.addScaledVector(along, 0.25), frame(a, b).w, UP, 0.12, slat)
  }
  return [{ role: p.role, geometry: fromTris(t) }]
}

/** a lattice's faces in the order the truss builder walks its corners ((-w,-d) → (+w,-d) → (+w,+d) → (-w,+d)) */
const TRUSS_FACES: TrussDoor['face'][] = ['-d', '+w', '+d', '-w']

/** one part → its pieces */
type Builder<K extends Kind> = (p: Extract<Part, { kind: K }>) => Piece[]

export const KINDS: { [K in Kind]: Builder<K> } = {
  vessel: (p) => {
    const sides = p.sides ?? 16
    const g = lathe(p.profile, sides)
    // the bands: a proud hoop at each height (from `at`, like the profile), hugging the profile's radius there
    const hoops = (p.bands ?? []).map((y) => {
      const r = radiusAt(p.profile, y) + 0.12
      return lathe([[r - 0.14, y - 0.25], [r, y - 0.25], [r, y + 0.25], [r - 0.14, y + 0.25], [r - 0.14, y - 0.25]], sides)
    })
    return [g, ...hoops].map((geometry) => {
      if (p.yaw) geometry.rotateY(p.yaw)
      return { role: p.role, geometry: geometry.translate(...p.at) }
    })
  },

  pipe: (p) => {
    const gs: THREE.BufferGeometry[] = []
    const pts = p.closed ? [...p.points, p.points[0]!] : p.points
    for (let i = 1; i < pts.length; i++) {
      const a = v(pts[i - 1]!)
      const b = v(pts[i]!)
      const len = a.distanceTo(b)
      if (len < 1e-3) continue
      const c = new THREE.CylinderGeometry(p.r, p.r, len, 10, 1, true)
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()))
      gs.push(c.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()))
    }
    const joints = p.closed ? pts.slice(0, -1) : pts.slice(1, -1)
    for (const q of joints) gs.push(new THREE.SphereGeometry(p.r, 10, 5).translate(...q))
    return gs.map((geometry) => ({ role: p.role, geometry }))
  },

  truss: (p) => {
    const t: number[] = []
    const from = v(p.from)
    const to = v(p.to)
    const { a, len, w, d } = frame(from, to, p.yaw)
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => w.clone().multiplyScalar((i! * p.width) / 2).add(d.clone().multiplyScalar((j! * p.depth) / 2)))
    const chord = Math.min(0.45, Math.max(0.12, Math.min(p.width, p.depth) * 0.1))
    for (const c of corners) member(t, from.clone().add(c), to.clone().add(c), w, d, chord, chord)
    const bays = Math.max(1, Math.round(len / (Math.max(p.width, p.depth) * 1.15)))
    const at = (s: number) => from.clone().addScaledVector(a, s)
    for (let f = 0; f < 4; f++) {
      const c0 = corners[f]!
      const c1 = corners[(f + 1) % 4]!
      const n = c0.clone().add(c1).normalize()
      // this face's doorways: its bracing left out over them, a strip across at their sill and head
      const doors = (p.doors ?? []).filter((d) => d.face === TRUSS_FACES[f]).map((d): [number, number] => [d.y0, d.y0 + d.height])
      const inDoor = (s: number) => doors.some(([d0, d1]) => s > d0 + 1e-3 && s < d1 - 1e-3)
      const across = [...Array.from({ length: bays + 1 }, (_, b) => (len * b) / bays), ...doors.flat().filter((s) => s > 1e-3 && s < len - 1e-3)]
      for (const s of across) if (!inDoor(s)) strip(t, at(s).add(c0), at(s).add(c1), n, chord * 0.8)
      for (let b = 0; b < bays; b++) {
        // the bay, less its doorways; each piece braced corner to corner
        let pieces: [number, number][] = [[(len * b) / bays, (len * (b + 1)) / bays]]
        for (const [d0, d1] of doors) pieces = pieces.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, d0)], [Math.max(s0, d1), s1]]).filter(([s0, s1]) => s1 - s0 > 0.3)
        const [p0, p1] = (b + f) % 2 ? [c0, c1] : [c1, c0]
        for (const [s0, s1] of pieces) strip(t, at(s0).add(p0), at(s1).add(p1), n, chord * 0.7)
      }
    }
    return [{ role: p.role, geometry: fromTris(t) }]
  },

  beam: (p) => {
    const t: number[] = []
    const from = v(p.from)
    const to = v(p.to)
    const { w, d } = frame(from, to, p.yaw)
    member(t, from, to, w, d, p.width, p.depth)
    return [{ role: p.role, geometry: fromTris(t) }]
  },

  deck: (p) => {
    const slab = extrudeXZ(p.outline, p.thick).translate(0, p.y - p.thick, 0)
    const out: Piece[] = [{ role: p.role, geometry: slab }]
    if (p.rails !== false) {
      const t: number[] = []
      railings(t, p.outline, p.y, p.rails)
      out.push({ role: p.railRole ?? p.role, geometry: fromTris(t) })
    }
    return out
  },

  stair: (p) => {
    const t: number[] = []
    const lo = v(p.from)
    const hi = v(p.to)
    const run = hi.clone().sub(lo).setY(0)
    const side = new THREE.Vector3().crossVectors(run.clone().normalize(), UP).normalize()
    const { a } = frame(lo, hi)
    const up = new THREE.Vector3().crossVectors(side, a).normalize()
    for (const s of [-1, 1]) {
      const o = side.clone().multiplyScalar((s * p.width) / 2)
      member(t, lo.clone().add(o), hi.clone().add(o), side, up, 0.12, 0.35)
    }
    const steps = Math.max(2, Math.ceil((hi.y - lo.y) / 0.32))
    const tread = run.clone().divideScalar(steps)
    const half = side.clone().multiplyScalar(p.width / 2)
    for (let k = 0; k < steps; k++) {
      const c = lo.clone().lerp(hi, (k + 0.5) / steps)
      const f = c.clone().addScaledVector(tread, -0.5)
      const b = c.clone().addScaledVector(tread, 0.5)
      pushQuad(t, f.clone().sub(half), f.clone().add(half), b.clone().add(half), b.clone().sub(half))
    }
    const out: Piece[] = [{ role: p.role, geometry: fromTris(t) }]
    // the handrails, in the decks' rail colour (a piece of their own, 'accent')
    if (p.rails !== false) out.push({ role: 'accent', geometry: fromTris(stairRails(lo, hi, side, up, p.width)) })
    return out
  },

  box: (p) => {
    const g = new THREE.BoxGeometry(...p.size).translate(0, p.size[1] / 2, 0)
    if (p.yaw) g.rotateY(p.yaw)
    return [{ role: p.role, geometry: g.translate(...p.at) }]
  },

  hall: (p) => {
    const h = p.width / 2
    const c = p.clerestory
    const sec: [number, number][] = c
      ? [[-h, 0], [h, 0], [h, p.eaves], [c.half, c.base], [c.half, c.top], [c.ridgeHalf, c.top], [0, p.ridge], [-c.ridgeHalf, c.top], [-c.half, c.top], [-c.half, c.base], [-h, p.eaves]]
      : [[-h, 0], [h, 0], [h, p.eaves], [0, p.ridge], [-h, p.eaves]]
    if (!p.doors?.length) {
      const shape = new THREE.Shape(sec.map(([x, y]) => new THREE.Vector2(x, y)))
      const g = new THREE.ExtrudeGeometry(shape, { depth: p.length, bevelEnabled: false }).translate(0, 0, -p.length / 2)
      return [{ role: p.role, geometry: g.rotateY(p.yaw).translate(p.at[0], p.base ?? 0, p.at[1]) }]
    }
    // with doorways: its walls less the doors, the gables' triangles, the roof (no floor: it's a room on its deck)
    const t: number[] = []
    const L = p.length / 2
    const cy = Math.cos(p.yaw)
    const sy = Math.sin(p.yaw)
    const W = (x: number, y: number, z: number) => new THREE.Vector3(p.at[0] + x * cy + z * sy, (p.base ?? 0) + y, p.at[1] - x * sy + z * cy)
    for (const wl of hallWalls(p)) {
      const k = wl.side[0] === '+' ? 1 : -1
      const P = (u: number, y: number) => (wl.side[1] === 'x' ? W(k * h, y, u) : W(u, y, k * L))
      pushQuad(t, P(wl.u0, wl.y0), P(wl.u1, wl.y0), P(wl.u1, wl.y1), P(wl.u0, wl.y1))
    }
    for (const k of [-1, 1]) {
      const a = W(-h, p.eaves, k * L)
      const b = W(h, p.eaves, k * L)
      const c = W(0, p.ridge, k * L)
      t.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
      pushQuad(t, W(k * h, p.eaves, -L), W(k * h, p.eaves, L), W(0, p.ridge, L), W(0, p.ridge, -L))
    }
    return [{ role: p.role, geometry: fromTris(t) }]
  },

  disc: (p) => {
    const [x, top, z] = p.at
    const rim = lathe([[p.r, 0], [p.r + 0.8, 0], [p.r + 0.8, top], [p.r, top], [p.r, 0]], 40).translate(x, 0, z)
    const glass = new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2).translate(x, top - 0.6, z)
    const t: number[] = []
    for (let k = 0; k < p.ribs; k++) {
      const ang = (k / p.ribs) * Math.PI * 2
      const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang))
      const a = new THREE.Vector3(x, top - 0.1, z).addScaledVector(dir, p.hub)
      const b = new THREE.Vector3(x, top - 0.1, z).addScaledVector(dir, p.r)
      member(t, a, b, new THREE.Vector3(-dir.z, 0, dir.x), UP, 0.4, 0.45)
    }
    const hub = new THREE.CylinderGeometry(p.hub, p.hub, 0.9, 28).translate(x, top, z)
    return [
      { role: p.role, geometry: rim },
      { role: p.role, geometry: fromTris(t) },
      { role: p.role, geometry: hub },
      { role: 'glass', geometry: glass },
    ]
  },

  slope: (p) => {
    const shape = new THREE.Shape(p.outline.map(([x, z]) => new THREE.Vector2(x, -z)))
    for (const h of p.holes) shape.holes.push(new THREE.Path().absarc(h.at[0], -h.at[1], h.r, 0, Math.PI * 2, true))
    const g = new THREE.ShapeGeometry(shape, 16)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = -pos.getY(i)
      pos.setXYZ(i, x, Math.max(0.05, planeY(p.plane, x, z)), z)
    }
    // retaining walls round the edge and the holes
    const t: number[] = []
    const edge = (pts: [number, number][]) => {
      for (let i = 0; i < pts.length; i++) {
        const [x0, z0] = pts[i]!
        const [x1, z1] = pts[(i + 1) % pts.length]!
        const y0 = Math.max(0.05, planeY(p.plane, x0, z0))
        const y1 = Math.max(0.05, planeY(p.plane, x1, z1))
        pushQuad(t, new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 0, z1), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x0, y0, z0))
      }
    }
    edge(p.outline)
    for (const h of p.holes) edge(Array.from({ length: 20 }, (_, k) => [h.at[0] + h.r * Math.cos((k / 20) * Math.PI * 2), h.at[1] + h.r * Math.sin((k / 20) * Math.PI * 2)] as [number, number]))
    return [
      { role: p.role, geometry: g },
      { role: 'concrete', geometry: fromTris(t) },
    ]
  },

  wall: (p) => {
    const t: number[] = []
    const a = new THREE.Vector3(p.from[0], p.height / 2, p.from[1])
    const b = new THREE.Vector3(p.to[0], p.height / 2, p.to[1])
    const along = b.clone().sub(a).normalize()
    member(t, a, b, new THREE.Vector3(along.z, 0, -along.x), UP, p.thick, p.height)
    return [{ role: p.role, geometry: fromTris(t) }]
  },

  canopy: (p) => {
    if (p.id.startsWith('pergola')) return pergola(p)
    const t: number[] = []
    // corners ordered so the top faces up
    const cs0 = p.corners.map(v)
    const up = cs0[1]!.clone().sub(cs0[0]!).cross(cs0[3]!.clone().sub(cs0[0]!)).y > 0
    const [c0, c1, c2, c3] = (up ? cs0 : [cs0[0]!, cs0[3]!, cs0[2]!, cs0[1]!]) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
    const at = (u: number, w: number) => c0.clone().lerp(c1, u).lerp(c3.clone().lerp(c2, u), w)
    const N = 4
    const down = new THREE.Vector3(0, -p.thick, 0)
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = at(i / N, j / N)
      const b = at((i + 1) / N, j / N)
      const c = at((i + 1) / N, (j + 1) / N)
      const d = at(i / N, (j + 1) / N)
      pushQuad(t, a, b, c, d)
      if (p.thick > 0.1) pushQuad(t, d.clone().add(down), c.clone().add(down), b.clone().add(down), a.clone().add(down))
    }
    if (p.thick > 0.1) {
      const cs = [c0, c1, c2, c3]
      for (let k = 0; k < 4; k++) pushQuad(t, cs[k]!, cs[k]!.clone().add(down), cs[(k + 1) % 4]!.clone().add(down), cs[(k + 1) % 4]!)
    }
    const out: Piece[] = [{ role: p.role, geometry: fromTris(t) }]
    if (p.posts) {
      const s: number[] = []
      for (const c of p.corners) member(s, new THREE.Vector3(c[0], 0, c[2]), v(c), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 0.25, 0.25)
      out.push({ role: 'steel', geometry: fromTris(s) })
    }
    return out
  },

  // the board stands out from its back (`at`, flush on the wall) along its facing
  sign: (p) => [
    {
      role: p.role,
      geometry: new THREE.BoxGeometry(p.size[0], p.size[1], SIGN_DEPTH)
        .rotateY(p.yaw)
        .translate(p.at[0] + (Math.sin(p.yaw) * SIGN_DEPTH) / 2, p.at[1], p.at[2] + (Math.cos(p.yaw) * SIGN_DEPTH) / 2),
    },
  ],

  flags: (p) => {
    const gs: THREE.BufferGeometry[] = []
    const a = v(p.from)
    const b = v(p.to)
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x)
    for (let k = 0; k < p.count; k++) {
      const q = a.clone().lerp(b, p.count > 1 ? k / (p.count - 1) : 0.5)
      gs.push(new THREE.BoxGeometry(p.size[0], p.size[1], 0.08).rotateY(yaw).translate(q.x, q.y - p.size[1] / 2, q.z))
    }
    return gs.map((geometry) => ({ role: p.role, geometry }))
  },

  rock: (p) => {
    const g = new THREE.IcosahedronGeometry(p.r, 0)
    const pos = g.attributes.position as THREE.BufferAttribute
    let s = p.seed * 9301 + 49297
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    const jitter = new Map<string, number>()
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
      if (!jitter.has(key)) jitter.set(key, 0.8 + rnd() * 0.4)
      const k = jitter.get(key)!
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.7, pos.getZ(i) * k)
    }
    return [{ role: p.role, geometry: g.translate(p.at[0], p.at[1] + p.r * 0.45, p.at[2]) }]
  },
}

/** the pieces of one part */
export function piecesOf(p: Part): Piece[] {
  return (KINDS[p.kind] as Builder<Kind>)(p as never)
}

export interface MassingOptions {
  /** role tints (defaults to CARD) */
  colors?: Partial<Record<Role, string>>
  /** which parts to build */
  only?: (p: Part) => boolean
}

/** the blueprint as plain geometry: one flat-tinted Lambert mesh per role */
export function buildMassing(parts: Part[], opts: MassingOptions = {}): BuildingBuilt {
  const byRole = new Map<Role, THREE.BufferGeometry[]>()
  parts.forEach((p, index) => {
    if (opts.only && !opts.only(p)) return
    for (const piece of piecesOf(p)) {
      const list = byRole.get(piece.role) ?? []
      // the landmark effects' tags (../fx/tag.ts): which part, which role
      list.push(tagPart(soup(piece.geometry), index, ROLES.indexOf(piece.role)))
      byRole.set(piece.role, list)
    }
  })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const role of ROLES) {
    const list = byRole.get(role)
    if (!list?.length) continue
    const geometry = mergeGeometries(list)
    for (const g of list) g.dispose()
    geometry.computeVertexNormals()
    triangles += geometry.attributes.position!.count / 3
    const color = opts.colors?.[role] ?? CARD[role]
    meshes.push({ geometry, material: new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide }) })
  }
  return { meshes, triangles }
}
