// PROTOTYPE — Horno 3, variant F (pop-up book): the pop-up mechanisms, each a handful of printed cards (./press.ts),
// reusable for any landmark built this way:
//   starFins   crossed silhouette fins round an axis (a carousel pop-up)
//   ringWall   a folded band of card panels round a polygon, straight or tapered (box pop-ups: vessels, walls)
//   deck       a platform lying flat, with its hole for what passes through it
//   railing    a die-cut railing strip folded round a path
//   truss      a die-cut Warren truss card between two points
//   bridge     a folded truss bridge: two truss cards, a deck, top ties (a U-fold)
//   vpipe      a pipe as two V-folded strips glued back to back along a path, its roundness printed on
//   girder     a box girder (a V-folded pipe with a plainer print)
//   stair      a flight of die-cut stairs: sawtooth stringers, treads, a handrail
//   zigzag     flights and landings stacked up a face
//   gusset     a die-cut knee brace under a deck
//   tab        a glue tab lying on the page at a card's foot
//   popTree    a tree of two crossed die-cut cards
import * as THREE from 'three'
import { type Ink, type P2, Press, UP, V, type V3, lying, standing } from './press'

/** a regular polygon's corners (x, z), radius to its corners */
export function ngon(r: number, sides: number, rot = 0): P2[] {
  return Array.from({ length: sides }, (_, i): P2 => {
    const a = rot + (i / sides) * Math.PI * 2
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
}
/** a polygon's corners (x, z) offset to world at (cx, cz) and lifted to y */
export const at3 = (pts: P2[], cx: number, cz: number, y: number) => pts.map(([x, z]) => V(cx + x, y, cz + z))

/**
 * A folded band of card panels between a lower ring and an upper ring of the same count (tapered, straight or
 * leaning), facing away from `center`. Print coordinates run round the band (x, metres) and up it (y, world height),
 * so plates, louvres and seams carry on across the folds.
 */
export function ringWall(p: Press, lower: V3[], upper: V3[], center: V3, k: Ink, o: { closed?: boolean; thick?: number; edge?: Ink } = {}) {
  const closed = o.closed ?? true
  const n = lower.length
  let s = 0
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n
    const a = lower[i]!
    const b = lower[j]!
    const dir = V().subVectors(b, a).setY(0)
    const len = dir.length()
    dir.normalize()
    const mid = V().add(a).add(b).add(upper[i]!).add(upper[j]!).multiplyScalar(0.25)
    const out = V().subVectors(mid, center).setY(0)
    const s0 = s
    p.poly([a, b, upper[j]!, upper[i]!], k, { out, thick: o.thick ?? 0.35, edge: o.edge, uvOf: (q) => [s0 + V().subVectors(q, a).dot(dir), q.y] })
    s += len
  }
}

/** a tapered band round an axis: `sides` panels from radius r0 at y0 to r1 at y1 */
export function frustum(p: Press, cx: number, cz: number, sides: number, rot: number, y0: number, y1: number, r0: number, r1: number, k: Ink, thick = 0.35) {
  ringWall(p, at3(ngon(r0, sides, rot), cx, cz, y0), at3(ngon(r1, sides, rot), cx, cz, y1), V(cx, 0, cz), k, { thick })
}

/**
 * A star of crossed silhouette fins round an axis (a carousel pop-up): `fins` half-profiles radiating from the axis,
 * each cut to the profile ([y, r] from the bottom up) in stacked segments, so a step in the profile shows its white cut
 * edge. Seen from any side the fins give the full silhouette. The print's `c` is set to each segment's radius so a
 * roundness print can darken toward the silhouette.
 */
export function starFins(p: Press, cx: number, cz: number, profile: [number, number][], fins: number, rot: number, k: Ink, thick = 0.45) {
  for (let f = 0; f < fins; f++) {
    const a = rot + (f / fins) * Math.PI * 2
    const fr = standing(V(cx, 0, cz), V(Math.cos(a), 0, Math.sin(a)))
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, r0] = profile[i]!
      const [y1, r1] = profile[i + 1]!
      if (y1 - y0 < 1e-3) continue
      p.card([[0, y0], [r0, y0], [r1, y1], [0, y1]], [], fr, { ...k, c: Math.max(r0, r1) }, { thick })
    }
  }
}

/** a deck lying flat at y (its top at y): an outline (x, z, world) with an optional hole */
export function deck(p: Press, outline: P2[], hole: P2[] | null, y: number, k: Ink, thick = 0.4) {
  const flip = (q: P2[]) => q.map(([x, z]): P2 => [x, -z])
  p.card(flip(outline), hole ? [flip(hole)] : [], lying(y - thick / 2), k, { thick })
}

/**
 * A die-cut railing strip standing on a path (world points at deck level), folded at each corner: posts about every
 * `bay` m, a top rail, a mid rail and a kick plate.
 */
export function railing(p: Press, path: V3[], closed: boolean, k: Ink, o: { h?: number; bay?: number; post?: number; rail?: number; thick?: number; skip?: (i: number) => boolean } = {}) {
  const h = o.h ?? 1.5
  const bay = o.bay ?? 2.2
  const post = o.post ?? 0.26
  const rail = o.rail ?? 0.24
  const n = path.length
  let s = 0
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = path[i]!
    const b = path[(i + 1) % n]!
    const dir = V().subVectors(b, a).setY(0)
    const L = dir.length()
    if (L < 0.5) continue
    if (o.skip?.(i)) {
      s += L
      continue
    }
    const m = Math.max(1, Math.round(L / bay))
    const bl = L / m
    const holes: P2[][] = []
    const mid = h * 0.52
    for (let q = 0; q < m; q++) {
      const x0 = q * bl + post / 2 + (q === 0 ? post / 2 : 0)
      const x1 = (q + 1) * bl - post / 2 - (q === m - 1 ? post / 2 : 0)
      if (x1 - x0 < 0.2) continue
      holes.push([[x0, 0.3], [x1, 0.3], [x1, mid - rail / 2], [x0, mid - rail / 2]])
      holes.push([[x0, mid + rail / 2], [x1, mid + rail / 2], [x1, h - rail], [x0, h - rail]])
    }
    p.card([[0, 0], [L, 0], [L, h], [0, h]], holes, standing(a, dir), k, { thick: o.thick ?? 0.12, uvOff: [s, a.y] })
    s += L
  }
}

/** shrinks a triangle toward its incentre so each edge moves in by d (null if nothing is left) */
function inset(a: P2, b: P2, c: P2, d: number): P2[] | null {
  const la = Math.hypot(b[0] - c[0], b[1] - c[1])
  const lb = Math.hypot(a[0] - c[0], a[1] - c[1])
  const lc = Math.hypot(a[0] - b[0], a[1] - b[1])
  const per = la + lb + lc
  const ix = (la * a[0] + lb * b[0] + lc * c[0]) / per
  const iy = (la * a[1] + lb * b[1] + lc * c[1]) / per
  const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
  const r = (2 * area) / per
  if (r <= d * 1.25) return null
  const f = (r - d) / r
  return [a, b, c].map(([x, y]): P2 => [ix + (x - ix) * f, iy + (y - iy) * f])
}

/**
 * A die-cut Warren truss card from a to b, `depth` deep toward `up` (perpendicular to a→b, in the card's plane): the
 * chords and diagonals are the card left between triangular holes, `bar` wide.
 */
export function truss(p: Press, a: V3, b: V3, up: V3, depth: number, k: Ink, o: { panel?: number; bar?: number; thick?: number } = {}) {
  const bar = o.bar ?? 0.7
  const u = V().subVectors(b, a)
  const L = u.length()
  u.normalize()
  const v = up.clone().addScaledVector(u, -up.dot(u)).normalize()
  const m = Math.max(1, Math.round(L / (o.panel ?? depth * 1.1)))
  const pl = L / m
  const lo = bar / 2
  const hi = depth - bar / 2
  const B = (i: number): P2 => [i * pl, lo]
  const T = (x: number): P2 => [x, hi]
  const tris: [P2, P2, P2][] = []
  for (let i = 0; i < m; i++) tris.push([B(i), B(i + 1), T((i + 0.5) * pl)])
  for (let i = 1; i < m; i++) tris.push([T((i - 0.5) * pl), B(i), T((i + 0.5) * pl)])
  tris.push([T(0), B(0), T(0.5 * pl)])
  tris.push([T((m - 0.5) * pl), B(m), T(L)])
  const holes = tris.map(([x, y, z]) => inset(x, y, z, bar / 2)).filter((h): h is P2[] => h !== null)
  p.card([[0, 0], [L, 0], [L, depth], [0, depth]], holes, { o: a, u, v }, k, { thick: o.thick ?? 0.25 })
}

/**
 * A folded truss bridge from a to b (its bottom chord's centreline): two truss cards `width` apart, the deck between
 * their feet (printed `deckInk`), and ties across the top every few panels. `side` is the horizontal across it.
 */
export function bridge(p: Press, a: V3, b: V3, width: number, depth: number, k: Ink, deckInk: Ink, o: { panel?: number; bar?: number } = {}) {
  const d = V().subVectors(b, a).normalize()
  const side = V().crossVectors(d, UP).normalize()
  const up = V().crossVectors(side, d).normalize()
  for (const sgn of [1, -1]) {
    const off = side.clone().multiplyScalar((sgn * width) / 2)
    truss(p, a.clone().add(off), b.clone().add(off), up, depth, k, { panel: o.panel ?? depth * 1.2, bar: o.bar ?? 0.75 })
  }
  const hw = width / 2
  p.poly([a.clone().addScaledVector(side, hw), b.clone().addScaledVector(side, hw), b.clone().addScaledVector(side, -hw), a.clone().addScaledVector(side, -hw)], deckInk, {
    out: up,
    thick: 0.3,
    uvOf: (q) => [V().subVectors(q, a).dot(side), V().subVectors(q, a).dot(d)],
  })
  const L = a.distanceTo(b)
  const ties = Math.floor(L / 7)
  for (let i = 1; i < ties; i++) {
    const c = a.clone().addScaledVector(d, (i / ties) * L).addScaledVector(up, depth - 0.25)
    const w = 0.5
    p.poly(
      [c.clone().addScaledVector(side, hw).addScaledVector(d, -w), c.clone().addScaledVector(side, hw).addScaledVector(d, w), c.clone().addScaledVector(side, -hw).addScaledVector(d, w), c.clone().addScaledVector(side, -hw).addScaledVector(d, -w)],
      k,
      { out: up, thick: 0.2 },
    )
  }
}

/**
 * A pipe along a path as two V-folded strips glued back to back (a diamond in section): its ridges face ±`across`
 * (the direction it's mostly seen from), its silhouette edges lie in the path's plane. The print paints it round:
 * bright along the ridges, dark toward the silhouette. The open ends get a white card rim.
 */
export function vpipe(p: Press, path: V3[], R: number, across: V3, k: Ink, o: { caps?: boolean; smooth?: number } = {}) {
  // bends drawn through the path's points as a smooth curve, `smooth` m a segment
  let pts = path
  if (o.smooth && path.length > 2) {
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal')
    pts = curve.getSpacedPoints(Math.max(2, Math.ceil(curve.getLength() / o.smooth)))
  }
  const n = pts.length
  const A = across.clone().normalize()
  const T: V3[] = []
  for (let i = 0; i < n; i++) {
    const t = V().subVectors(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize()
    T.push(t)
  }
  const rings: V3[][] = []
  for (let i = 0; i < n; i++) {
    const t = T[i]!
    const m = V().crossVectors(A, t)
    if (m.lengthSq() < 1e-6) m.crossVectors(V(1, 0, 0), t)
    m.normalize()
    // widen the joint so the pipe keeps its width through a bend
    let sc = 1
    if (i > 0 && i < n - 1) {
      const seg = V().subVectors(pts[i]!, pts[i - 1]!).normalize()
      sc = 1 / Math.max(0.5, seg.dot(t))
    }
    const a = A.clone().addScaledVector(t, -A.dot(t)).normalize()
    const c = pts[i]!
    rings.push([c.clone().addScaledVector(a, R), c.clone().addScaledVector(m, R * sc), c.clone().addScaledVector(a, -R), c.clone().addScaledVector(m, -R * sc)])
  }
  let s = 0
  for (let i = 0; i < n - 1; i++) {
    const L = pts[i]!.distanceTo(pts[i + 1]!)
    const inside = V().addVectors(pts[i]!, pts[i + 1]!).multiplyScalar(0.5)
    for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4
      // faces run ridge (even corner) → silhouette (odd corner); print x 0 at the ridge
      const [u0, u1] = f % 2 === 0 ? [0, 1] : [1, 0]
      p.skin(rings[i]![f]!, rings[i]![g]!, rings[i + 1]![g]!, rings[i + 1]![f]!, inside, [u0, s], [u1, s], [u1, s + L], [u0, s + L], k)
    }
    s += L
  }
  if (o.caps ?? true)
    for (const i of [0, n - 1]) {
      const r = rings[i]!
      const out = i === 0 ? T[0]!.clone().negate() : T[n - 1]!.clone()
      p.poly([r[0]!, r[1]!, r[2]!, r[3]!], k, { out, thick: 0.25 })
    }
}

/** a box girder along a path: a V-folded pipe section printed as painted steel */
export function girder(p: Press, pts: V3[], R: number, across: V3, k: Ink) {
  vpipe(p, pts, R, across, k)
}

/**
 * A flight of stairs from `a` (the foot of its centreline) along the horizontal `dir`, climbing `rise` over `run`:
 * two sawtooth die-cut stringers, a tread card on each step, a die-cut handrail on each side.
 */
export function stair(p: Press, a: V3, dir: V3, run: number, rise: number, width: number, k: Ink, treadInk: Ink, o: { rail?: Ink } = {}) {
  const d = dir.clone().setY(0).normalize()
  const side = V().crossVectors(d, UP).normalize()
  const n = Math.max(3, Math.round(rise / 0.8))
  const g = run / n
  const h = rise / n
  const dep = 0.9
  const saw: P2[] = [[0, 0]]
  for (let i = 0; i < n; i++) saw.push([i * g, (i + 1) * h], [(i + 1) * g, (i + 1) * h])
  saw.push([run, rise - dep], [(dep * run) / rise, 0])
  for (const sgn of [1, -1]) {
    const o3 = a.clone().addScaledVector(side, (sgn * width) / 2)
    p.card(saw, [], standing(o3, d), k, { thick: 0.22 })
    // the handrail: a parallelogram strip riding the nosings, die-cut into bays
    const rh = 1.5
    const slope = rise / run
    const y0 = (x: number) => h + x * slope
    const bays = Math.max(1, Math.round(run / 2.2))
    const holes: P2[][] = []
    for (let q = 0; q < bays; q++) {
      const x0 = (q / bays) * run + 0.2
      const x1 = ((q + 1) / bays) * run - 0.2
      holes.push([[x0, y0(x0) + 0.25], [x1, y0(x1) + 0.25], [x1, y0(x1) + rh - 0.25], [x0, y0(x0) + rh - 0.25]])
    }
    p.card([[0, y0(0) - 0.3], [run, y0(run) - 0.3], [run, y0(run) + rh], [0, y0(0) + rh]], holes, standing(o3.clone().addScaledVector(side, sgn * 0.05), d), o.rail ?? k, { thick: 0.12 })
  }
  for (let i = 0; i < n; i++) {
    const c = a.clone().addScaledVector(d, (i + 0.5) * g)
    c.y += (i + 1) * h
    const hw = width / 2
    const hg = g / 2
    p.poly(
      [c.clone().addScaledVector(d, -hg).addScaledVector(side, -hw), c.clone().addScaledVector(d, hg).addScaledVector(side, -hw), c.clone().addScaledVector(d, hg).addScaledVector(side, hw), c.clone().addScaledVector(d, -hg).addScaledVector(side, hw)],
      treadInk,
      { out: UP, thick: 0.14 },
    )
  }
}

/**
 * Zig-zag stairs from `a` up `levels` (the height of each landing above the last), each flight running along ±dir,
 * turning on a landing (with its railing) at the end of each; the flights are `width` wide, side by side.
 */
export function zigzag(p: Press, a: V3, dir: V3, run: number, rises: number[], width: number, k: Ink, treadInk: Ink, deckInk: Ink, railInk: Ink) {
  const d = dir.clone().setY(0).normalize()
  const side = V().crossVectors(d, UP).normalize()
  let foot = a.clone()
  let sgn = 1
  for (const [i, rise] of rises.entries()) {
    const fd = d.clone().multiplyScalar(sgn)
    stair(p, foot, fd, run, rise, width, k, treadInk, { rail: railInk })
    const top = foot.clone().addScaledVector(fd, run)
    top.y += rise
    if (i < rises.length - 1) {
      // the landing: across both flights, a little beyond the top step
      const l0 = top.clone().addScaledVector(side, (-sgn * width) / 2 - 0.1 * sgn)
      const land = [l0, l0.clone().addScaledVector(fd, 2.4), l0.clone().addScaledVector(fd, 2.4).addScaledVector(side, sgn * (width * 2 + 0.6)), l0.clone().addScaledVector(side, sgn * (width * 2 + 0.6))]
      p.poly(land, deckInk, { out: UP, thick: 0.3, uvOf: (q) => [q.x, -q.z] })
      railing(p, [land[0]!, land[1]!, land[2]!], false, railInk, { h: 1.5, bay: 1.6 })
    }
    foot = top.clone().addScaledVector(side, sgn * (width + 0.4))
    sgn = -sgn
  }
}

/** a die-cut knee brace: a right triangle with a lightening hole, from a point under a deck along the horizontal `out` */
export function gusset(p: Press, top: V3, out: V3, len: number, drop: number, k: Ink) {
  const d = out.clone().setY(0).normalize()
  const hole = inset([0.35, -0.35], [len * 0.9, -0.35], [0.35, -drop * 0.9], 0.35)
  p.card([[0, 0], [len, 0], [0, -drop]], hole ? [hole] : [], standing(top, d), k, { thick: 0.22 })
}

/** a glue tab lying on the page at a card's foot: from a to b (the fold), `depth` out toward `out`, its ends chamfered */
export function tab(p: Press, a: V3, b: V3, out: V3, depth: number, k: Ink) {
  const o = out.clone().setY(0).normalize().multiplyScalar(depth)
  const along = V().subVectors(b, a).setY(0)
  const L = along.length()
  along.normalize()
  const ch = Math.min(depth, L / 3)
  p.poly([a, b, b.clone().add(o).addScaledVector(along, -ch), a.clone().add(o).addScaledVector(along, ch)], k, { out: UP, thick: 0.08, uvOf: (q) => [q.x, -q.z] })
}

/** a vertical cylinder's worth of print coordinates on a lying card: world (x, −z) */
export const flatUv = (q: THREE.Vector3): P2 => [q.x, -q.z]

/**
 * A pop-up tree: two die-cut cards slotted across each other, a trunk and a lumpy round crown, printed (the print's `c`
 * is where the trunk ends and the crown begins). Stands at `base` (on the page), `h` tall, turned by `rot`.
 */
export function popTree(p: Press, base: V3, h: number, rot: number, k: Ink, seed = 1) {
  const cy = h * 0.6
  const rx = h * 0.3
  const ry = h * 0.4
  const tw = Math.max(0.3, h * 0.045)
  const pts: P2[] = [[-tw, 0], [tw, 0]]
  const N = 20
  const a0 = -Math.PI / 2 + 0.22
  const a1 = (3 * Math.PI) / 2 - 0.22
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N
    const bump = 1 + 0.09 * Math.sin(a * 5 + seed * 1.7) + 0.05 * Math.sin(a * 9 + seed)
    pts.push([Math.cos(a) * rx * bump, cy + Math.sin(a) * ry * bump])
  }
  pts.splice(2, 0, [tw, cy - ry * 0.9])
  pts.push([-tw, cy - ry * 0.9])
  const crown = { ...k, c: cy - ry * 0.95 }
  for (const a of [rot, rot + Math.PI / 2]) p.card(pts, [], standing(base, V(Math.cos(a), 0, Math.sin(a))), crown, { thick: 0.2 })
}
