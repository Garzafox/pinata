// PROTOTYPE — Horno 3, variant J (Maqueta de cartulina): the blueprint's kinds as printed card pieces. One builder per
// kind (KINDS: part → pieces into a JKit), each asking a Style which ink every slot of the part is printed in
// (ink(part, slot)) and how many facets its tubes get, so a building's look is one table of inks (see ../j.ts) and the
// construction stays the same for any building made of the same kinds. Detail is printed, not modelled: vessels are
// folded tubes with their bands as printed strips, lattices, railings, bracing and ladders are die-cut single panels,
// stairs a printed tread strip between cut railings, halls flat card walls printed with louvres. Each part's pieces
// (and its extras) are tagged with its index in PARTS and its role for the fx; deck rails take the deck's railRole
// (the tower's yellow rails are 'accent', so the night strings lamps along them), the skylight 'glass', the garden
// slope's retaining walls 'concrete', a canopy's posts 'steel'.
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { type Kind, type Part, ROLES, type Role, SIGN_DEPTH, type V3 as B3, planeY } from '../../blueprint'
import { fillet } from '../b/card'
import { type Ink, JKit, type P2, ROW, UP, type V3, v3 } from './card'

/** the slots a part's pieces are printed in */
export type Slot =
  | 'body' // a vessel's shell, a box's sides, a member
  | 'band' // a vessel's bands
  | 'roof' // sloped or flat roofs (a vessel's shallow bands, a hall's roof, a box's top)
  | 'cap' // an open pipe or can's mouth
  | 'deck' // a slab's top
  | 'rim' // a slab's cut rim
  | 'rail' // die-cut railings
  | 'lattice' // die-cut lattice panels
  | 'tread' // stair treads
  | 'gable' // a hall's gable ends
  | 'clere' // a hall's clerestory walls
  | 'glass' // glazing
  | 'post' // posts
  | 'edge' // retaining walls and plinths

export interface Style {
  ink(p: Part, slot: Slot): Ink
  /** facets round a vessel or a pipe */
  sides(p: Part): number
  /** extra, purely decorative pieces for a part (a skip track, a ladder…) */
  extra?(k: JKit, p: Part): void
}

const v = (p: B3) => v3(p[0], p[1], p[2])
/** a role's index in ROLES (the fx's aRole) */
export const R = (role: Role) => ROLES.indexOf(role)

/** the across (w) and the other way (d) directions of a member from → to; a vertical one turned by yaw */
export function frameOf(from: V3, to: V3, yaw = 0) {
  const ax = to.clone().sub(from)
  const len = ax.length()
  const a = ax.clone().divideScalar(len)
  const w = Math.abs(a.y) > 0.985 ? v3(Math.cos(yaw), 0, -Math.sin(yaw)) : new THREE.Vector3().crossVectors(a, UP).normalize()
  const d = new THREE.Vector3().crossVectors(w, a).normalize()
  return { a, len, w, d }
}

/** a vessel's profile with its bands split out as their own strips ([r, y], and which bands are bands) */
function banded(profile: [number, number][], bands: number[], half = 0.3) {
  const top = profile[profile.length - 1]![1]
  const rAt = (y: number) => {
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      if (y >= y0 && y <= y1) return y1 > y0 ? r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) : r1
    }
    return profile[profile.length - 1]![0]
  }
  const ys = bands.filter((b) => b - half > profile[0]![1] && b + half < top)
  const pts: { r: number; y: number; band: boolean }[] = profile.map(([r, y]) => ({ r, y, band: false }))
  for (const b of ys) {
    for (const y of [b - half, b + half]) {
      if (pts.some((p) => Math.abs(p.y - y) < 1e-3)) continue
      const i = pts.findIndex((p) => p.y > y)
      pts.splice(i, 0, { r: rAt(y), y, band: false })
    }
  }
  const isBand = (i: number) => ys.some((b) => pts[i]!.y >= b - half - 1e-3 && pts[i + 1]!.y <= b + half + 1e-3)
  return { prof: pts.map((p) => [p.r, p.y] as P2), isBand }
}

function boxCorners(at: B3, size: B3, yaw = 0) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const P = (x: number, y: number, z: number) => v3(at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c)
  return P
}

type Builder<K extends Kind> = (k: JKit, p: Extract<Part, { kind: K }>, st: Style) => void

export const KINDS: { [K in Kind]: Builder<K> } = {
  vessel: (k, p, st) => {
    const { prof, isBand } = banded(p.profile, p.bands ?? [])
    const open = prof[prof.length - 1]![0] > 1e-3
    k.lathe(v(p.at), prof, st.sides(p), (b, wall) => (isBand(b) ? st.ink(p, 'band') : wall ? st.ink(p, 'body') : st.ink(p, 'roof')), {
      yaw: p.yaw,
      cap: open ? st.ink(p, 'cap') : undefined,
    })
  },

  pipe: (k, p, st) => {
    const pts = p.points.map(v)
    const run = p.closed ? pts : fillet(pts, p.r * 1.6, 3)
    k.pipe(run, p.r, st.sides(p), st.ink(p, 'body'), { closed: p.closed, caps: st.ink(p, 'cap') })
  },

  truss: (k, p, st) => {
    const from = v(p.from)
    const to = v(p.to)
    const { w, d } = frameOf(from, to, p.yaw)
    const c = (i: number, j: number) => w.clone().multiplyScalar((i * p.width) / 2).addScaledVector(d, (j * p.depth) / 2)
    const ink = st.ink(p, 'lattice')
    const row = p.id.startsWith('silo-legs') || p.id.startsWith('lone-legs') ? ROW.XBRACE : ROW.WARREN
    // four die-cut sides: ±w (across the depth), ±d (across the width)
    const sides: [number, number, number, number, number][] = [
      [1, -1, 1, 1, p.depth],
      [-1, -1, -1, 1, p.depth],
      [-1, 1, 1, 1, p.width],
      [-1, -1, 1, -1, p.width],
    ]
    for (const [i0, j0, i1, j1, across] of sides) {
      const a0 = c(i0, j0)
      const a1 = c(i1, j1)
      k.cut(from.clone().add(a0), to.clone().add(a0), to.clone().add(a1), from.clone().add(a1), row, Math.max(0.8, across * 1.1), ink)
    }
  },

  beam: (k, p, st) => {
    const from = v(p.from)
    const to = v(p.to)
    const { w, d } = frameOf(from, to, p.yaw)
    k.member(from, to, w, d, p.width, p.depth, st.ink(p, 'body'))
  },

  deck: (k, p, st) => {
    const bottom = p.y - p.thick > 0.02
    k.slab(p.outline, p.y, p.thick, st.ink(p, 'deck'), st.ink(p, 'rim'), { bottom })
    if (p.rails === false) return
    const rail = st.ink(p, 'rail')
    const n = p.outline.length
    k.as(R(p.railRole ?? p.role), () => {
      for (let i = 0; i < n; i++) {
        if (Array.isArray(p.rails) && !p.rails[i]) continue
        const [x0, z0] = p.outline[i]!
        const [x1, z1] = p.outline[(i + 1) % n]!
        if (Math.hypot(x1 - x0, z1 - z0) < 0.3) continue
        k.cut(v3(x0, p.y, z0), v3(x1, p.y, z1), v3(x1, p.y + 1.1, z1), v3(x0, p.y + 1.1, z0), ROW.RAIL, 1.8, rail)
      }
    })
  },

  stair: (k, p, st) => {
    const lo = v(p.from)
    const hi = v(p.to)
    const run = hi.clone().sub(lo).setY(0)
    const side = new THREE.Vector3().crossVectors(run.clone().normalize(), UP).normalize().multiplyScalar(p.width / 2)
    const L = lo.distanceTo(hi)
    const W = p.width
    const q = [lo.clone().sub(side), lo.clone().add(side), hi.clone().add(side), hi.clone().sub(side)]
    k.face(q, [[0, 0], [W, 0], [W, L], [0, L]], st.ink(p, 'tread'), { facing: UP })
    // the stringers and handrails: a die-cut railing each side, its toe board the stringer
    const rail = st.ink(p, 'rail')
    for (const s of [-1, 1]) {
      const o = side.clone().multiplyScalar(s)
      const a = lo.clone().add(o)
      const b = hi.clone().add(o)
      k.cut(a.clone().setY(a.y - 0.3), b.clone().setY(b.y - 0.3), b.clone().setY(b.y + 1.0), a.clone().setY(a.y + 1.0), ROW.RAIL, 2.2, rail)
    }
  },

  box: (k, p, st) => {
    const [sx, sy, sz] = p.size
    const P = boxCorners(p.at, p.size, p.yaw)
    const x = sx / 2
    const z = sz / 2
    const foot = [P(-x, 0, -z), P(x, 0, -z), P(x, 0, z), P(-x, 0, z)]
    const head = [P(-x, sy, -z), P(x, sy, -z), P(x, sy, z), P(-x, sy, z)]
    const ctr = P(0, sy / 2, 0)
    const body = st.ink(p, 'body')
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const mid = foot[i]!.clone().add(foot[j]!).multiplyScalar(0.5).setY(ctr.y)
      k.wall(foot[i]!, foot[j]!, head[i]!, head[j]!, body, mid.sub(ctr), p.at[1])
    }
    k.flat(head, st.ink(p, 'roof'), { facing: UP })
    if (p.at[1] > 0.02) k.flat(foot, st.ink(p, 'roof'), { facing: UP.clone().negate(), tint: 0.7 })
  },

  hall: (k, p, st) => {
    const c = Math.cos(p.yaw)
    const s = Math.sin(p.yaw)
    const base = p.base ?? 0
    const P = (x: number, y: number, z: number) => v3(p.at[0] + x * c + z * s, base + y, p.at[1] - x * s + z * c)
    const dir = (x: number, y: number, z: number) => v3(x * c + z * s, y, -x * s + z * c)
    const h = p.width / 2
    const L = p.length / 2
    const cl = p.clerestory
    const wall = st.ink(p, 'body')
    const roof = st.ink(p, 'roof')
    // the long walls
    for (const sx of [-1, 1]) {
      const a = P(sx * h, 0, -L)
      const b = P(sx * h, 0, L)
      k.wall(a, b, P(sx * h, p.eaves, -L), P(sx * h, p.eaves, L), wall, dir(sx, 0, 0), base)
    }
    // the section, as convex pieces: the lower pentagon (to the clerestory's foot, or the ridge) and the tiers above
    const sec: P2[][] = cl
      ? [
          [[-h, 0], [h, 0], [h, p.eaves], [cl.half, cl.base], [-cl.half, cl.base], [-h, p.eaves]],
          [[-cl.half, cl.base], [cl.half, cl.base], [cl.half, cl.top], [-cl.half, cl.top]],
          [[-cl.ridgeHalf, cl.top], [cl.ridgeHalf, cl.top], [0, p.ridge]],
        ]
      : [[[-h, 0], [h, 0], [h, p.eaves], [0, p.ridge], [-h, p.eaves]]]
    const gable = st.ink(p, 'gable')
    for (const sz of [-1, 1]) {
      for (const piece of sec) {
        k.face(piece.map(([x, y]) => P(x, y, sz * L)), piece.map(([x, y]) => [x + h, y] as P2), gable, { facing: dir(0, 0, sz), edges: piece.length <= 4 ? undefined : null })
      }
    }
    // the roof slopes (and the clerestory walls and upper roof)
    const slope = (x0: number, y0: number, x1: number, y1: number, ink: Ink, out: V3) => {
      const a = P(x0, y0, -L)
      const b = P(x0, y0, L)
      const top0 = P(x1, y1, -L)
      const top1 = P(x1, y1, L)
      const len = Math.hypot(x1 - x0, y1 - y0)
      k.face([a, b, top1, top0], [[0, 0], [p.length, 0], [p.length, len], [0, len]], ink, { facing: out })
    }
    for (const sx of [-1, 1]) {
      if (cl) {
        slope(sx * h, p.eaves, sx * cl.half, cl.base, roof, dir(sx * (cl.base - p.eaves), h - cl.half, 0))
        k.wall(P(sx * cl.half, cl.base, -L), P(sx * cl.half, cl.base, L), P(sx * cl.half, cl.top, -L), P(sx * cl.half, cl.top, L), st.ink(p, 'clere'), dir(sx, 0, 0), base)
        // the upper roof's overhang soffit and its slope
        slope(sx * cl.half, cl.top, sx * cl.ridgeHalf, cl.top, roof, dir(0, -1, 0))
        slope(sx * cl.ridgeHalf, cl.top, 0, p.ridge, roof, dir(sx * (p.ridge - cl.top), cl.ridgeHalf, 0))
      } else {
        slope(sx * h, p.eaves, 0, p.ridge, roof, dir(sx * (p.ridge - p.eaves), h, 0))
      }
    }
  },

  disc: (k, p, st) => {
    const [x, top, z] = p.at
    const c = v3(x, 0, z)
    const rim = st.ink(p, 'body')
    k.lathe(c, [[p.r + 0.8, 0], [p.r + 0.8, top], [p.r, top], [p.r, top - 0.6]], 36, (b) => (b === 1 ? st.ink(p, 'roof') : rim))
    const ring = Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * Math.PI * 2
      return [Math.cos(a) * p.r, Math.sin(a) * p.r] as P2
    })
    k.as(R('glass'), () => k.face(ring.map(([dx, dz]) => v3(x + dx, top - 0.6, z + dz)), ring, st.ink(p, 'glass'), { edges: null, facing: UP }))
    // the hub, a low drum on the glass
    k.lathe(v3(x, top - 0.6, z), [[p.hub, 0], [p.hub, 0.9]], 24, () => rim, { cap: st.ink(p, 'roof') })
  },

  slope: (k, p, st) => {
    const holes = p.holes.map((h) => Array.from({ length: 24 }, (_, i) => [h.at[0] + h.r * Math.cos((i / 24) * Math.PI * 2), h.at[1] + h.r * Math.sin((i / 24) * Math.PI * 2)] as P2))
    const yAt = (x: number, z: number) => planeY(p.plane, x, z)
    const tri = THREE.ShapeUtils.triangulateShape(
      p.outline.map(([x, z]) => new THREE.Vector2(x, z)),
      holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
    )
    const all = [...p.outline, ...holes.flat()]
    const top = st.ink(p, 'deck')
    for (const t of tri) {
      const ps = t.map((i) => all[i]!)
      k.face(ps.map(([x, z]) => v3(x, yAt(x, z), z)), ps, top, { edges: null, facing: UP })
    }
    const edge = st.ink(p, 'edge')
    const walls = (pts: P2[], outward: number) => {
      let area = 0
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length]!
        area += a[0] * b[1] - b[0] * a[1]
      })
      const sgn = (area > 0 ? 1 : -1) * outward
      pts.forEach(([x0, z0], i) => {
        const [x1, z1] = pts[(i + 1) % pts.length]!
        const out = v3((z1 - z0) * sgn, 0, -(x1 - x0) * sgn)
        k.wall(v3(x0, 0, z0), v3(x1, 0, z1), v3(x0, yAt(x0, z0), z0), v3(x1, yAt(x1, z1), z1), edge, out)
      })
    }
    k.as(R('concrete'), () => {
      walls(p.outline, 1)
      for (const h of holes) walls(h, -1)
    })
  },

  wall: (k, p, st) => {
    const a = v3(p.from[0], 0, p.from[1])
    const b = v3(p.to[0], 0, p.to[1])
    const along = b.clone().sub(a).normalize()
    const out = v3(along.z, 0, -along.x).multiplyScalar(p.thick / 2)
    const body = st.ink(p, 'body')
    for (const s of [-1, 1]) {
      const o = out.clone().multiplyScalar(s)
      const a0 = a.clone().add(o)
      const b0 = b.clone().add(o)
      k.wall(a0, b0, a0.clone().setY(p.height), b0.clone().setY(p.height), body, o)
    }
    const cap = st.ink(p, 'roof')
    k.flat([a.clone().sub(out).setY(p.height), b.clone().sub(out).setY(p.height), b.clone().add(out).setY(p.height), a.clone().add(out).setY(p.height)], cap, { facing: UP })
    for (const [e, d] of [[a, along.clone().negate()], [b, along]] as const) {
      k.flat([e.clone().sub(out), e.clone().add(out), e.clone().add(out).setY(p.height), e.clone().sub(out).setY(p.height)], cap, { facing: d })
    }
  },

  canopy: (k, p, st) => {
    const cs0 = p.corners.map(v)
    const up = cs0[1]!.clone().sub(cs0[0]!).cross(cs0[3]!.clone().sub(cs0[0]!)).y > 0
    const [c0, c1, c2, c3] = (up ? cs0 : [cs0[0]!, cs0[3]!, cs0[2]!, cs0[1]!]) as [V3, V3, V3, V3]
    const at = (u: number, w: number) => c0.clone().lerp(c1, u).lerp(c3.clone().lerp(c2, u), w)
    const flat = Math.abs(c0.y - c1.y) + Math.abs(c0.y - c2.y) + Math.abs(c0.y - c3.y) < 0.01
    const N = flat ? 1 : 4
    const top = st.ink(p, 'roof')
    const lenU = c0.distanceTo(c1)
    const lenW = c0.distanceTo(c3)
    const down = v3(0, -p.thick, 0)
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const q = [at(i / N, j / N), at((i + 1) / N, j / N), at((i + 1) / N, (j + 1) / N), at(i / N, (j + 1) / N)]
        const uv: P2[] = [[(i / N) * lenU, (j / N) * lenW], [((i + 1) / N) * lenU, (j / N) * lenW], [((i + 1) / N) * lenU, ((j + 1) / N) * lenW], [(i / N) * lenU, ((j + 1) / N) * lenW]]
        k.face(q, uv, top, { facing: UP, edges: flat ? undefined : null })
        if (p.thick > 0.1) k.face(q.map((x) => x.clone().add(down)), uv, top, { facing: UP.clone().negate(), tint: 0.8, edges: null })
      }
    }
    if (p.thick > 0.1) {
      const cs = [c0, c1, c2, c3]
      for (let i = 0; i < 4; i++) {
        const a = cs[i]!
        const b = cs[(i + 1) % 4]!
        const mid = a.clone().add(b).multiplyScalar(0.5)
        const ctr = c0.clone().add(c2).multiplyScalar(0.5)
        k.flat([a.clone().add(down), b.clone().add(down), b.clone(), a.clone()], st.ink(p, 'rim'), { facing: mid.sub(ctr).setY(0) })
      }
    }
    if (p.posts) {
      const post = st.ink(p, 'post')
      k.as(R('steel'), () => {
        for (const c of cs0) k.member(v3(c.x, 0, c.z), c, v3(1, 0, 0), v3(0, 0, 1), 0.25, 0.25, post)
      })
    }
  },

  sign: (k, p, st) => {
    // the board's back (flush on the wall at `at`) and cut sides; its printed face is the sign mesh (see signFace)
    const [w, h] = p.size
    const z = SIGN_DEPTH / 2
    const P = boxCorners([p.at[0] + Math.sin(p.yaw) * z, p.at[1] - h / 2, p.at[2] + Math.cos(p.yaw) * z], [w, h, SIGN_DEPTH], p.yaw)
    const x = w / 2
    const foot = [P(-x, 0, -z), P(x, 0, -z), P(x, 0, z), P(-x, 0, z)]
    const head = [P(-x, h, -z), P(x, h, -z), P(x, h, z), P(-x, h, z)]
    const ctr = P(0, h / 2, 0)
    const edge = st.ink(p, 'edge')
    for (let i = 0; i < 4; i++) {
      if (i === 2) continue
      const j = (i + 1) % 4
      const mid = foot[i]!.clone().add(foot[j]!).multiplyScalar(0.5).setY(ctr.y)
      k.flat([foot[i]!, foot[j]!, head[j]!, head[i]!], i === 0 ? st.ink(p, 'body') : edge, { facing: mid.sub(ctr) })
    }
    k.flat(head, edge, { facing: UP })
    k.flat(foot, edge, { facing: UP.clone().negate() })
  },

  flags: (k, p, st) => {
    const a = v(p.from)
    const b = v(p.to)
    const along = b.clone().sub(a).normalize()
    const out = v3(along.z, 0, -along.x)
    // the hanging rod and its two brackets back to the wall behind (the rod runs 0.12 m proud of it)
    const rod = st.ink(p, 'post')
    const lift = v3(0, 0.12, 0)
    k.member(a.clone().addScaledVector(along, -0.5).add(lift), b.clone().addScaledVector(along, 0.5).add(lift), out, UP, 0.1, 0.12, rod)
    for (const e of [a.clone().addScaledVector(along, -0.4), b.clone().addScaledVector(along, 0.4)]) {
      const wallSide = out.clone().multiplyScalar(out.z > 0 ? -0.14 : 0.14)
      k.member(e.clone().add(lift), e.clone().add(lift).add(wallSide), along, UP, 0.1, 0.1, rod)
    }
    const [fw, fh] = p.size
    for (let i = 0; i < p.count; i++) {
      const q = a.clone().lerp(b, p.count > 1 ? i / (p.count - 1) : 0.5)
      const ink = st.ink({ ...p, id: `${p.id}-${i}` }, 'body')
      const l = q.clone().addScaledVector(along, -fw / 2)
      const r = q.clone().addScaledVector(along, fw / 2)
      const notch = q.clone().setY(q.y - fh + 0.5)
      // fanned from the notch so the swallowtail stays one convex fan
      k.face(
        [notch, r.clone().setY(q.y - fh), r, l, l.clone().setY(q.y - fh)],
        [[fw / 2, 0.5], [fw, 0], [fw, fh], [0, fh], [0, 0]],
        ink,
        { facing: out, edges: null },
      )
    }
  },

  rock: (k, p, st) => {
    const g = new THREE.IcosahedronGeometry(p.r, 0)
    const pos = g.attributes.position as THREE.BufferAttribute
    let s = p.seed * 9301 + 49297
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
    const jitter = new Map<string, number>()
    const pts: V3[] = []
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
      if (!jitter.has(key)) jitter.set(key, 0.8 + rnd() * 0.4)
      const f = jitter.get(key)!
      pts.push(v3(p.at[0] + pos.getX(i) * f, p.at[1] + p.r * 0.45 + pos.getY(i) * f * 0.7, p.at[2] + pos.getZ(i) * f))
    }
    g.dispose()
    const ink = st.ink(p, 'body')
    const ctr = v3(p.at[0], p.at[1] + p.r * 0.45, p.at[2])
    for (let i = 0; i < pts.length; i += 3) {
      const tri = [pts[i]!, pts[i + 1]!, pts[i + 2]!]
      const m = tri[0]!.clone().add(tri[1]!).add(tri[2]!).divideScalar(3)
      k.flat(tri, ink, { facing: m.sub(ctr), tint: 0.92 + ((i / 3) % 3) * 0.05 })
    }
  },
}

/** builds one part (PARTS[index]) into the kit, then its decorative extras, all tagged with the part (fx) */
export function buildPart(k: JKit, p: Part, index: number, st: Style) {
  k.tag(index, R(p.role))
  ;(KINDS[p.kind] as Builder<Kind>)(k, p as never, st)
  k.tag(index, R(p.role))
  st.extra?.(k, p)
}

/** the printed face of a sign board, as its own little geometry (position, normal, uv) for the sign's material, tagged
 *  as PARTS[index] */
export function signFace(p: Extract<Part, { kind: 'sign' }>, index: number) {
  const [w, h] = p.size
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  const z = SIGN_DEPTH + 0.005
  const P = (x: number, y: number) => [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] - x * s + z * c]
  const q = [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)]
  const idx = [0, 1, 2, 0, 2, 3]
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap((i) => q[i]!), 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(idx.flatMap(() => [s, 0, c]), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(idx.flatMap((i) => uvs[i]!), 2))
  tagPart(g, index, R(p.role))
  g.computeBoundingSphere()
  return g
}
