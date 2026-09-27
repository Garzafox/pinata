// PROTOTYPE — Horno 3, variant F: a pop-up book. The furnace rises off an open book's spread as a pop-up made only of
// flat printed card, every cut edge showing white:
//   the furnace    a star of eight crossed silhouette fins (a carousel pop-up) printed with riveted, rusting plates
//                  and painted round, hoops and the bustle pipe slotted over them, die-cut platforms, railings, knee
//                  braces and zig-zag sawtooth stairs
//   the top works  the hoist house (a folded box) under a box of four die-cut truss cards, the top platform at 70 m
//   the pipes      the uptakes and the horns, V-folded strips glued back to back, their roundness printed on
//   skip bridge    a folded truss bridge (two die-cut trusses, a deck, top ties) down to the east on a trestle
//   the A-frame    two V-folded box girders braced back to the west, laced with die-cut trusses, the crane beams
//   the pavilion   angled folded walls printed with louvres, a faceted hipped roof with a clerestory band, the
//                  entrance annex with its glass, orange sign and banners, glue tabs along its foot
//   the book       a cloth board, curved pages with a printed border, text block and compass rose, pop-up trees
// The mechanisms live in ./f (press: the card; print: the shader; popup: the mechanisms; book: the base).
import * as THREE from 'three'
import type { BuildingVariant } from '../../types'
import { book } from './f/book'
import { at3, bridge, deck, frustum, girder, gusset, ngon, popTree, railing, ringWall, stair, starFins, tab, truss, vpipe, zigzag } from './f/popup'
import { type P2, Press, UP, V, type V3, ink } from './f/press'
import { PRINT, printMaterial } from './f/print'

// the furnace's axis
const FX = 6
const FZ = -4

// ── the inks ──────────────────────────────────────────────────────────────────────────────────────────────────────
const plate = ink(PRINT.PLATE, '#4d3b33', 0.6, 2.4)
const vessel = ink(PRINT.PLATE, '#5a4136', 0.6, 2.2)
const plateDark = ink(PRINT.PLATE, '#3b302c', 0.4, 1.8)
const plateRust = ink(PRINT.PLATE, '#6a3f2c', 0.8, 2.0)
const pipeInk = ink(PRINT.PIPE, '#3c3e44', 4.5)
const girderInk = ink(PRINT.PIPE, '#2e2d30', 8)
const rail = ink(PRINT.METAL, '#d0692a')
const trussInk = ink(PRINT.METAL, '#b3572c')
const steel = ink(PRINT.METAL, '#5a4038')
const grate = ink(PRINT.GRATE, '#7d5443')
const tread = ink(PRINT.GRATE, '#9a6448')
const louvre = ink(PRINT.LOUVRE, '#4a4e54', 0.6, 4.2)
const louvreDark = ink(PRINT.LOUVRE, '#35383d', 0.5, 3.0)
const clere = ink(PRINT.LOUVRE, '#666b72', 0.45, 2.6)
const roof = ink(PRINT.ROOF, '#5c5f66', 0.9)
const glass = ink(PRINT.GLASS, '#86a9bd', 1.6)
const house = ink(PRINT.CORRUGATED, '#70503f', 1)
const houseRoof = ink(PRINT.ROOF, '#4a3a33', 0.6)
const tabInk = ink(PRINT.TAB, '#f6efdf')
const concrete = ink(PRINT.METAL, '#b9b2a6')

const c3 = (y = 0) => V(FX, y, FZ)
/** a point at angle a (rad, from +x toward +z) and radius r round the furnace's axis */
const polar = (a: number, r: number, y: number) => V(FX + Math.cos(a) * r, y, FZ + Math.sin(a) * r)
const around = (pts: P2[]): P2[] => pts.map(([x, z]) => [FX + x, FZ + z])

/** the vessel's profile, [y, radius] from the ground up: hearth, a step, bosh, shaft, the cone to the top works */
const VESSEL: [number, number][] = [[0, 7.0], [14, 7.0], [14, 7.4], [20.5, 7.4], [27, 8.8], [38, 7.6], [48, 6.2], [54, 3.4]]

// ── the furnace ───────────────────────────────────────────────────────────────────────────────────────────────────

/** a hoop: a flat ring of card slotted over the vessel's fins at y */
function belt(p: Press, y: number, r: number, k = plateDark, sides = 12) {
  deck(p, around(ngon(r, sides, Math.PI / 12)), null, y, k, 0.35)
}

/** a platform round the vessel: the deck, its railing (inset from its edge), knee braces under it */
function platform(p: Press, outline: P2[], y: number, braces: { r: number; len: number; drop: number; n: number; rot: number } | null, skip?: (i: number) => boolean) {
  deck(p, around(outline), null, y, grate, 0.45)
  const inset = outline.map(([x, z]): P2 => {
    const l = Math.hypot(x, z)
    return [x * (1 - 0.35 / l), z * (1 - 0.35 / l)]
  })
  railing(p, at3(inset, FX, FZ, y), true, rail, { h: 1.5, bay: 2.2, skip })
  if (braces)
    for (let i = 0; i < braces.n; i++) {
      const a = braces.rot + (i / braces.n) * Math.PI * 2
      gusset(p, polar(a, braces.r - 0.3, y - 0.45), V(Math.cos(a), 0, Math.sin(a)), braces.len, braces.drop, steel)
    }
}

function furnace(p: Press) {
  const R12 = Math.PI / 12
  // the vessel: a star of eight crossed silhouette fins (hearth, bosh, shaft, the cone at the top), each printed with
  // riveted plates and painted round, the hoops, bustle pipe and decks slotted over them as flat rings
  starFins(p, FX, FZ, VESSEL, 8, Math.PI / 8, vessel)
  belt(p, 14, 7.8)
  belt(p, 16.6, 8.1)
  belt(p, 18.6, 8.1)
  // the bustle pipe: a fat ring box, with the tuyere stubs dropping from it into the hearth
  frustum(p, FX, FZ, 12, R12, 21, 23, 9.8, 9.8, pipeInk)
  belt(p, 21.05, 10.0, pipeInk)
  belt(p, 23.15, 10.0, pipeInk)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    vpipe(p, [polar(a, 9.6, 21.3), polar(a, 9.0, 19.8), polar(a, 7.2, 19.2)], 0.35, V(-Math.sin(a), 0, Math.cos(a)), pipeInk)
  }
  // the cast-house deck, and the shaft above
  const FINS = { n: 8, rot: Math.PI / 8 }
  platform(p, ngon(15, 8, Math.PI / 8), 27, { r: 8.8, len: 5.2, drop: 4.4, ...FINS })
  belt(p, 32.5, 8.9)
  platform(p, ngon(11.5, 12, R12), 38, { r: 7.6, len: 3.6, drop: 3.2, ...FINS })
  belt(p, 43, 7.5)
  platform(p, ngon(10.5 * Math.SQRT2, 4, Math.PI / 4), 48, null)
  // (the skip bridge comes in over its east side)
  platform(p, ngon(9, 8, Math.PI / 8), 54, { r: 3.4, len: 2.6, drop: 2.4, ...FINS }, (i) => i === 7)
  // the furnace structure: four corner columns from the cast-house deck up to the square deck
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    girder(p, [V(FX + sx * 9.4, 26.6, FZ + sz * 9.4), V(FX + sx * 9.4, 47.6, FZ + sz * 9.4)], 0.55, V(sx, 0, -sz), girderInk)
  }
  // the top works: the hoist house (a folded box), a box of four die-cut truss cards over it, the top platform
  const hs: P2[] = [[3, 3], [-3, 3], [-3, -3], [3, -3]]
  ringWall(p, at3(hs, FX, FZ, 54), at3(hs, FX, FZ, 62.6), c3(), house, { thick: 0.3 })
  deck(p, around([[3.7, 3.7], [-3.7, 3.7], [-3.7, -3.7], [3.7, -3.7]]), null, 63, houseRoof, 0.4)
  const tw: P2[] = [[3.3, 3.3], [-3.3, 3.3], [-3.3, -3.3], [3.3, -3.3]]
  const T = at3(tw, FX, FZ, 63)
  for (let i = 0; i < 4; i++) truss(p, T[i]!, T[(i + 1) % 4]!, UP, 6.6, trussInk, { panel: 3.3, bar: 0.55 })
  for (const q of T) girder(p, [q, q.clone().setY(69.8)], 0.4, V(1, 0, 1), girderInk)
  const top = ngon(6.2 * Math.SQRT2, 4, Math.PI / 4)
  deck(p, around(top), null, 70, grate, 0.45)
  railing(p, at3(top.map(([x, z]): P2 => [x * 0.95, z * 0.95]), FX, FZ, 70), true, rail, { h: 1.5, bay: 2.1 })
  // sheave wheels on top: die-cut discs with spoked holes
  for (const dz of [-1.8, 1.8]) {
    const hub = V(FX + 1.5, 72.4, FZ + dz)
    const rim = ngon(1.9, 16).map(([x, y]): P2 => [x, y])
    const holes: P2[][] = []
    for (let s = 0; s < 5; s++) {
      const a0 = (s / 5) * Math.PI * 2 + 0.25
      const a1 = a0 + (Math.PI * 2) / 5 - 0.5
      const arc: P2[] = [[Math.cos(a0) * 0.55, Math.sin(a0) * 0.55]]
      for (let t = 0; t <= 3; t++) {
        const a = a0 + ((a1 - a0) * t) / 3
        arc.push([Math.cos(a) * 1.45, Math.sin(a) * 1.45])
      }
      arc.push([Math.cos(a1) * 0.55, Math.sin(a1) * 0.55])
      holes.push(arc)
    }
    p.card(rim, holes, { o: hub, u: V(1, 0, 0), v: UP.clone() }, rail, { thick: 0.25 })
    p.card([[-0.3, -2.4], [0.3, -2.4], [0.3, 0], [-0.3, 0]], [], { o: hub, u: V(1, 0, 0), v: UP.clone() }, steel, { thick: 0.3 })
  }
  // stairs: zig-zags up the south face from the cast-house deck to the square deck, a flight up the west side to the
  // cone's deck, and a zig-zag up the north side of the top works to the top platform
  zigzag(p, V(FX + 5, 27, FZ + 12.6), V(-1, 0, 0), 9, [5.5, 5.5, 5, 5], 2.2, trussInk, tread, grate, rail)
  stair(p, V(FX - 8, 48, FZ + 4), V(0, 0, -1), 7, 6, 2.2, trussInk, tread, { rail })
  zigzag(p, V(FX - 3, 54, FZ - 7.6), V(1, 0, 0), 6, [5.5, 5.5, 5], 2.0, trussInk, tread, grate, rail)
}

// ── the pipes, the A-frame, the skip bridge ───────────────────────────────────────────────────────────────────────

function steelwork(p: Press) {
  // the uptakes: four pipes out of the cone, up past the top works
  const UPT = 6.4
  const ups = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]
  for (const a of ups) {
    const across = V(-Math.sin(a), 0, Math.cos(a))
    const west = Math.cos(a) < 0
    const path = [polar(a, 3.5, 50.5), polar(a, UPT, 53.2), polar(a, UPT, 66.5)]
    if (west) {
      // the west pair bend in to meet the downcomer's head
      path.push(polar(a, UPT * 0.93, 68.6), V(FX - 4.5, 70, FZ + Math.sign(Math.sin(a)) * 1.2))
    } else {
      // the east pair are goosenecks: up, over and down outward to the square deck (the horns)
      path.push(polar(a, UPT, 71), polar(a, UPT + 0.9, 74.4), polar(a, UPT + 2.6, 76.2), polar(a, UPT + 4.5, 75.4), polar(a, UPT + 5.6, 72.6), polar(a, UPT + 5.9, 69), polar(a, UPT + 5.9, 48.3))
    }
    vpipe(p, path, 1.15, across, pipeInk, { smooth: 1.6 })
  }
  // the downcomer: from the head over the top, a great arc to the west, then down between the A-frame's legs into
  // the dust catcher (the other horn)
  vpipe(
    p,
    [V(FX - 4.5, 68.5, FZ), V(FX - 4.6, 72.5, FZ), V(FX - 6.2, 76, FZ), V(FX - 9, 78, FZ), V(FX - 12.2, 77.6, FZ), V(FX - 14.6, 75, FZ), V(FX - 16, 71, FZ), V(FX - 26.6, 36, FZ), V(FX - 27, 31.5, FZ)],
    1.6,
    V(0, 0, 1),
    pipeInk,
    { smooth: 1.8 },
  )
  frustum(p, FX - 4.5, FZ, 4, Math.PI / 4, 67.2, 71.2, 2.6, 2.4, plateDark)
  deck(p, around(ngon(2.5, 4, Math.PI / 4).map(([x, z]): P2 => [x - 4.5, z])), null, 71.4, plateDark, 0.3)
  // the dust catcher: a banded can with a cone on top, poking up through the pavilion's roof
  frustum(p, FX - 27, FZ, 12, Math.PI / 12, 10, 27.5, 4.6, 4.6, plate)
  deck(p, around(ngon(5.2, 12, Math.PI / 12).map(([x, z]): P2 => [x - 27, z])), null, 20, plateDark, 0.35)
  deck(p, around(ngon(5.3, 12, Math.PI / 12).map(([x, z]): P2 => [x - 27, z])), around(ngon(4.2, 12, Math.PI / 12).map(([x, z]): P2 => [x - 27, z])), 27.6, plateDark, 0.35)
  frustum(p, FX - 27, FZ, 12, Math.PI / 12, 27.5, 31, 4.6, 1.8, plateRust)

  // the A-frame: two legs braced back from the top works to the ground on the west, laced with trusses
  const legTop = (s: number) => V(FX - 7.5, 62.2, FZ + s * 6.5)
  const legFoot = (s: number) => V(FX - 40, 0, FZ + s * 9.5)
  const onLeg = (s: number, y: number) => legTop(s).lerp(legFoot(s), 1 - y / legTop(s).y)
  for (const s of [1, -1]) {
    girder(p, [legFoot(s), legTop(s)], 1.25, V(0, 0, 1), girderInk)
    // the footing: a little folded box, glue tabs round it
    frustum(p, legFoot(s).x, legFoot(s).z, 4, Math.PI / 4, 0, 2.2, 2.8, 2.4, concrete)
  }
  for (const [y0, y1] of [[12, 19], [30, 36]] as const) {
    const a = onLeg(1, y0)
    const b = onLeg(-1, y0)
    const along = V().subVectors(onLeg(1, y1), a).normalize()
    truss(p, a, b, along, V().subVectors(onLeg(1, y1), a).length(), trussInk, { panel: 4, bar: 0.6 })
  }
  girder(p, [onLeg(1, 48), onLeg(-1, 48)], 0.6, V(1, 0, 0), girderInk)
  // the crane beams, cantilevered west over the legs from the top works
  for (const s of [1, -1]) {
    girder(p, [V(FX - 22, 62.8, FZ + s * 6.5), V(FX - 1, 62.8, FZ + s * 6.5)], 0.75, V(0, 0, 1), girderInk)
    girder(p, [V(FX - 1, 54, FZ + s * 6.5), V(FX - 1, 62.1, FZ + s * 6.5)], 0.5, V(1, 0, 0), girderInk)
  }
  girder(p, [V(FX - 21.5, 62.8, FZ + 7.2), V(FX - 21.5, 62.8, FZ - 7.2)], 0.6, V(1, 0, 0), girderInk)

  // the skip bridge: a folded truss bridge down to the east, on a trestle, into its pit
  const top = V(FX + 3.3, 63.2, FZ)
  const foot = V(FX + 44, 0.4, FZ)
  bridge(p, top, foot, 4.6, 4.4, trussInk, grate, { panel: 5.2, bar: 0.7 })
  const tx = FX + 30
  const ty = top.y + ((foot.y - top.y) * (tx - top.x)) / (foot.x - top.x) - 0.3
  for (const s of [1, -1]) {
    girder(p, [V(tx, 0, FZ + s * 6.5), V(tx, ty, FZ + s * 2.6)], 0.6, V(1, 0, 0), girderInk)
    frustum(p, tx, FZ + s * 6.5, 4, Math.PI / 4, 0, 1.6, 1.8, 1.6, concrete)
  }
  // laced between the legs in two stages, each as wide as the legs at its top
  const legZ = (y: number) => 6.5 - 3.9 * (y / ty)
  for (const [y0, y1] of [[3, ty * 0.48], [ty * 0.52, ty - 1.2]]) {
    const w = legZ(y1!) - 0.3
    truss(p, V(tx, y0!, FZ - w), V(tx, y0!, FZ + w), UP, y1! - y0!, trussInk, { panel: 3, bar: 0.5 })
  }
  frustum(p, foot.x + 1.5, FZ, 4, Math.PI / 4, 0, 2.4, 5, 4.6, concrete)
}

// ── the pavilion ──────────────────────────────────────────────────────────────────────────────────────────────────

/** the pavilion's plan (x, z from the furnace's axis), an elongated octagon wrapping the furnace, long to the west */
const PLAN: P2[] = [[22, -9], [22, 9], [12, 21], [-18, 23], [-34, 13], [-34, -13], [-18, -23], [12, -21]]
const SPINE: [P2, P2] = [[-18, 0], [0, 0]]
const EAVE = 11

/** a plan point pulled toward the roof's spine, keeping fraction f of its distance */
function toSpine([x, z]: P2, f: number): P2 {
  const [[ax, az], [bx, bz]] = SPINE
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
  const qx = ax + (bx - ax) * t
  const qz = az + (bz - az) * t
  return [qx + (x - qx) * f, qz + (z - qz) * f]
}

/** a facet of card between two rings: one quad card if it's flat, else folded into two triangles */
function facet(p: Press, a: V3, b: V3, c: V3, d: V3, k: typeof roof, uvOf: (q: V3) => P2) {
  const n = V().subVectors(b, a).cross(V().subVectors(d, a)).normalize()
  const out = V().addVectors(a, b).multiplyScalar(0.5).sub(c3(a.y)).setY(0).normalize().add(V(0, 1.2, 0))
  if (Math.abs(V().subVectors(c, a).dot(n)) < 0.04) p.poly([a, b, c, d], k, { out, thick: 0.3, uvOf })
  else {
    p.poly([a, b, c], k, { out, thick: 0.3, uvOf })
    p.poly([a, c, d], k, { out, thick: 0.3, uvOf })
  }
}

function pavilion(p: Press, pageY: (x: number) => number) {
  const lower = at3(PLAN, FX, FZ, 0)
  const upper = at3(PLAN, FX, FZ, EAVE)
  const mid = c3()
  ringWall(p, lower, upper, mid, louvre, { thick: 0.4 })
  // glue tabs along the walls' feet
  for (let i = 0; i < lower.length; i++) {
    const a = lower[i]!.clone()
    const b = lower[(i + 1) % lower.length]!.clone()
    const out = V().addVectors(a, b).multiplyScalar(0.5).sub(mid).setY(0)
    a.y = pageY(a.x) + 0.04
    b.y = pageY(b.x) + 0.04
    tab(p, a, b, out, 1.5, tabInk)
  }
  // the roof: a lower slope, the clerestory band, an upper slope, and the flat crown the furnace rises through
  const ring = (f: number, y: number) => PLAN.map((q) => {
    const [x, z] = toSpine(q, f)
    return V(FX + x, y, FZ + z)
  })
  const R1 = ring(0.64, 15.2)
  const R1t = ring(0.64, 17.8)
  const R2 = ring(0.24, 22.4)
  const overhang = (outer: V3[], inner: V3[], by: number) =>
    outer.map((q, i) => {
      const d = V().subVectors(q, inner[i]!)
      return q.clone().addScaledVector(d, by / Math.hypot(d.x, d.z))
    })
  const R0e = overhang(upper, R1, 1.1)
  const R1e = overhang(R1t, R2, 0.7)
  const n = PLAN.length
  let s = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const along = V().subVectors(R0e[j]!, R0e[i]!).setY(0).normalize()
    const s0 = s
    const uvOf = (q: V3): P2 => [s0 + V().subVectors(q, R0e[i]!).dot(along), q.y * 2.2]
    facet(p, R0e[i]!, R0e[j]!, R1[j]!, R1[i]!, roof, uvOf)
    facet(p, R1e[i]!, R1e[j]!, R2[j]!, R2[i]!, roof, uvOf)
    s += R0e[i]!.distanceTo(R0e[j]!)
  }
  ringWall(p, R1, R1t, mid, clere, { thick: 0.3 })
  deck(p, R2.map((q): P2 => [q.x, q.z]), null, 22.6, roof, 0.4)

  // glazed entrances in two of the facets
  for (const i of [1, 3]) {
    const a = lower[i]!
    const b = lower[(i + 1) % n]!
    const dir = V().subVectors(b, a).setY(0)
    const L = dir.length()
    dir.normalize()
    const out = V(dir.z, 0, -dir.x)
    if (out.dot(V().subVectors(a, mid)) < 0) out.negate()
    const o = a.clone().addScaledVector(dir, L * 0.35).addScaledVector(out, 0.35)
    p.card([[0, 0], [L * 0.3, 0], [L * 0.3, 4.4], [0, 4.4]], [], { o, u: dir, v: UP.clone() }, glass, { thick: 0.2 })
  }

  // the entrance annex on the south: a low folded box, glass doors, the orange sign, the banners
  const ax0 = FX - 26
  const ax1 = FX + 10
  const az0 = FZ + 21
  const az1 = FZ + 30
  const box: P2[] = [[ax0, az0], [ax1, az0], [ax1, az1], [ax0, az1]]
  ringWall(p, box.map(([x, z]) => V(x, 0, z)), box.map(([x, z]) => V(x, 7.2, z)), V((ax0 + ax1) / 2, 0, (az0 + az1) / 2), louvreDark, { thick: 0.35 })
  deck(p, [[ax0 - 0.6, az0], [ax1 + 0.6, az0], [ax1 + 0.6, az1 + 0.8], [ax0 - 0.6, az1 + 0.8]], null, 7.6, roof, 0.4)
  const front = (x: number, y: number) => V(x, y, az1 + 0.3)
  p.card([[0, 0], [8, 0], [8, 4.6], [0, 4.6]], [], { o: front(FX - 12, 0), u: V(1, 0, 0), v: UP.clone() }, glass, { thick: 0.2 })
  p.card([[0, 0], [10.5, 0], [10.5, 3.6], [0, 3.6]], [], { o: front(FX - 24.5, 2.8).add(V(0, 0, 0.1)), u: V(1, 0, 0), v: UP.clone() }, ink(PRINT.SIGN, '#ef7d22', 10.5, 3.6), { thick: 0.3 })
  const banners = ['#e0407a', '#f2c230', '#6cbf4a', '#e5553a', '#3d7fd6']
  for (const [i, hex] of banners.entries()) {
    const x = FX - 2 + i * 2.6
    p.card(([[0, 0], [1.9, 0], [1.9, 5.4], [0.95, 4.9], [0, 5.4]] as P2[]).map(([u, v]): P2 => [u, 6.6 - v]), [], { o: front(x, 0).add(V(0, 0, 0.25)), u: V(1, 0, 0), v: UP.clone() }, ink(PRINT.BANNER, hex, 6.6), {
      thick: 0.14,
    })
  }
  for (const [a, b, out] of [
    [V(ax0, 0, az1), V(ax1, 0, az1), V(0, 0, 1)],
    [V(ax0, 0, az0), V(ax0, 0, az1), V(-1, 0, 0)],
    [V(ax1, 0, az1), V(ax1, 0, az0), V(1, 0, 0)],
  ] as const) {
    tab(p, a.clone().setY(pageY(a.x) + 0.04), b.clone().setY(pageY(b.x) + 0.04), out, 1.3, tabInk)
  }
}

/** the pop-up trees on the page: x, z, height */
const TREES: [number, number, number][] = [
  [-40, 34, 9], [-20, 40, 7.5], [24, 38, 7], [40, 24, 9.5], [58, 34, 8], [46, -34, 10], [18, -44, 8.5], [-12, -46, 9], [-46, -38, 8], [62, -20, 7.5], [-52, 8, 8.5],
]
const TREE_GREENS = ['#4f8a3a', '#6a9a3c', '#3f7a44', '#7aa844']

export default {
  name: 'Libro pop-up',
  blurb: 'A pop-up spread: crossed silhouette fins, folded walls, die-cut trusses and railings, V-folded pipes, white cut edges, rising off an open book',
  build: () => {
    const mat = printMaterial()
    const base = new Press()
    const { pageY } = book(base, FX, FZ, 64, 110)
    const fur = new Press()
    furnace(fur)
    const stl = new Press()
    steelwork(stl)
    const pav = new Press()
    pavilion(pav, pageY)
    // pop-up trees round the pavilion, slotted crosses of card
    for (const [i, [x, z, h]] of TREES.entries()) popTree(pav, V(x, pageY(x), z), h, i * 0.7, ink(PRINT.TREE, TREE_GREENS[i % TREE_GREENS.length]!), i + 1)
    const meshes = [fur, stl, pav, base].map((p) => ({ geometry: p.geometry(), material: mat as THREE.Material }))
    return { meshes, triangles: [fur, stl, pav, base].reduce((n, p) => n + p.triangles, 0) }
  },
} satisfies BuildingVariant
