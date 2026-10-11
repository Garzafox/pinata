// PROTOTYPE — the Auditorio Banamex's interior, built (docs/reference/places/fundidora/auditorio-interior.md): the
// blueprint's parts (./blueprint.ts) in Horno 3 L's tile-mosaic paper (../../kit/mosaic, sheet), in the hall's own
// colours (./paint.ts), and everything that makes it a night at the Auditorio: the rake stepped row by row with its blue
// seats and a crowd in the colours of their shirts, the stalls' red seats and the paper audience in them, the mariachi
// on the stage under its backdrop, the curtains, the borders and the legs, the trusses, the line arrays, the LED
// screens, the sound desk, the boxes on the cross-aisle, the lobby's taquilla, photo wall and flights, the foyers'
// bars, merchandise and dulcería, the piñata backstage. The moving heads' beams sweep and the mirror ball turns (the
// spin contract). The ceilings are their own meshes (hidden from above). One mesh a material: ~20 draw calls.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Person, peopleGeometry, peopleMaterial } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, V2, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import type { Spin } from '../../types'
import {
  BLOCKS, COLUMNS, COUNTERS, COUNTER_R, DESK_U, DESK_V, FOH_V, FOYER, LOBBY, PALCOS, PARTS, RISER_V, STAGE_PLAN, checkInterior,
} from './blueprint'
import { type Charro, charroGeometry } from './charros'
import {
  ALONG, CARD_AT, CARD_D, D0, D1, DC, DRUM, DU, DV, FLOOR_Y, FOYER_TOP, GLASS, HALF, HALL_TOP, IN_E, IN_W, LOBBY_TOP, LOBBY_U, MEZZ_V, P, PROSC, Q,
  RING, SPLAY_V, STAGE_BACK, STAGE_TOP, STAGE_U, STAGE_Y, Y1, chord, chordLine, clipSeg, insideWalls, mid, polarUV, rakeY, wallU, type Half,
} from './frame'
import { PAPER } from './paint'
import { PrintSheet, paintPrints } from './prints'

type Mesh = InteriorBuilt['meshes'][number]

// ── little helpers ────────────────────────────────────────────────────────────────────────────────────────────────

/** a plan direction (du, dv) in the building's (x, z), unit */
const F = (du: number, dv: number): [number, number] => {
  const x = du * DU[0] + dv * DV[0]
  const z = du * DU[1] + dv * DV[1]
  const l = Math.hypot(x, z) || 1
  return [x / l, z / l]
}
/** the tile frame's yaw that runs the rows along the plan direction (dx, dz) */
const tileYaw = (dx: number, dz: number) => Math.atan2(-dz, dx)
/** tiles squared to the hall's axis */
const YT = tileYaw(DU[0], DU[1])
const lerp2 = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
/** a segment shrunk by `m` metres at each end (null if that leaves nothing) */
function shrink([a, b]: [V2, V2], m0: number, m1 = m0): [V2, V2] | null {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (l <= m0 + m1 + 0.05) return null
  return [lerp2(a, b, m0 / l), lerp2(a, b, 1 - m1 / l)]
}
/** a seeded random */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
/** the yaw a figure at (x, z) takes to face the plan point (tx, tz) */
const faceTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
/** the stage's middle, which the audience faces */
const STAGE_MID = P(0, 9)

/** lay a geometry on a sheet in a paper */
const lay = (sh: Sheet, g: THREE.BufferGeometry, paint: Paint, yaw = YT) => sh.use(paint, yaw).geometry(g)
/** lay a geometry triangle by triangle, each on the sheet and in the paper `pick` gives it by its centre and normal */
function routed(g: THREE.BufferGeometry, pick: (c: V3, n: V3) => [Sheet, Paint, number]) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < p.count; i += 3) {
    const v = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k)))
    const nn = v[1]!.clone().sub(v[0]!).cross(v[2]!.clone().sub(v[0]!))
    if (nn.lengthSq() < 1e-12) continue
    nn.normalize()
    const c = v[0]!.clone().add(v[1]!).add(v[2]!).multiplyScalar(1 / 3)
    const [sh, paint, yaw] = pick([c.x, c.y, c.z], [nn.x, nn.y, nn.z])
    sh.use(paint, yaw).tri([v[0]!.x, v[0]!.y, v[0]!.z], [v[1]!.x, v[1]!.y, v[1]!.z], [v[2]!.x, v[2]!.y, v[2]!.z])
  }
  if (n !== g) n.dispose()
  g.dispose()
}
/** a block standing at (u, y, v), size [across, up, along], its local z along the plan direction (du, dv) */
function block(sh: Sheet, paint: Paint, u: number, y: number, v: number, size: V3, dir: [number, number] = [0, 1]) {
  const [fx, fz] = F(...dir)
  const yaw = Math.atan2(fx, fz)
  const [x, , z] = Q(u, 0, v)
  lay(sh, new THREE.BoxGeometry(...size).rotateY(yaw).translate(x, y + size[1] / 2, z), paint, tileYaw(fz, -fx))
}
/** a round rod or can from a to b */
function cyl(sh: Sheet, paint: Paint, a: V3, b: V3, r: number, n = 8, r1 = r) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const len = A.distanceTo(B)
  if (len < 1e-3) return
  const g = new THREE.CylinderGeometry(r1, r, len, n)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()))
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  lay(sh, g, paint)
}
/** a slab on a plan polygon (u, v) from y0 to y1: its top, its underside and its edges */
function slab(sh: Sheet, paint: Paint, poly: V2[], y0: number, y1: number) {
  const pts = poly.map((q) => P(...q))
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])
  sh.use(paint, YT)
  for (const t of tris) {
    const [A, B, C] = [pts[t[0]!]!, pts[t[1]!]!, pts[t[2]!]!]
    sh.face([[A[0], y1, A[1]], [B[0], y1, B[1]], [C[0], y1, C[1]]], [0, 1, 0])
    sh.face([[A[0], y0, A[1]], [B[0], y0, B[1]], [C[0], y0, C[1]]], [0, -1, 0])
  }
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!
    sh.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]])
  })
}
/** a plan point at height y */
const at3 = ([u, v]: V2, y: number): V3 => Q(u, y, v)

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function buildInterior(): InteriorBuilt {
  for (const p of checkInterior()) console.warn(`[auditorio inside] blueprint: ${p}`)
  const paper = new Sheet()
  const grid = new Sheet()
  const floor = new Sheet()
  const glass = new Sheet()
  const ball = new Sheet()
  const ceil = { hall: new Sheet(), stage: new Sheet(), lobby: new Sheet(), foyer: new Sheet() }
  for (const sh of [paper, grid, floor, glass, ball, ...Object.values(ceil)]) sh.tag(0, 'grey')
  const atlas = paintPrints()
  const prints = new PrintSheet(atlas.rect)
  const glow = new PrintSheet(atlas.rect)
  const people: Person[] = []
  const band: Charro[] = []
  const rand = rng(20101022)

  parts(PARTS, { paper, grid, floor, glass })
  rake(paper, grid, glow, people, rand)
  stalls(grid, people, rand)
  stageShow(paper, grid, glow, prints, band, people)
  hall(paper, grid, glow, prints, people)
  lobby(paper, grid, glass, glow, prints, people)
  foyers(paper, grid, glass, glow, prints, people, rand)
  ceilings(ceil)

  const meshes: Mesh[] = []
  let triangles = 0
  const push = (m: Mesh) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  // (pulled forward more than the park's plaza paving, which runs on under the lobby at the same 10 cm)
  const floorMat = Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 })
  for (const [sh, material] of [[paper, mosaicMaterial()], [grid, mosaicMaterial({ grid: true })], [floor, floorMat], [glass, mosaicMaterial({ glass: true })]] as const) {
    if (sh.triangles) push({ geometry: sh.build(), material })
  }
  const ceilMat = mosaicMaterial({ grid: true })
  push({ geometry: ceil.hall.build(), material: ceilMat, ceiling: HALL_TOP })
  push({ geometry: ceil.stage.build(), material: ceilMat, ceiling: STAGE_TOP })
  push({ geometry: ceil.lobby.build(), material: ceilMat, ceiling: LOBBY_TOP })
  push({ geometry: ceil.foyer.build(), material: ceilMat, ceiling: FOYER_TOP })
  push({ geometry: mergeGeometries([peopleGeometry(people), charroGeometry(band)]), material: peopleMaterial() })
  const printMat = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.8, metalness: 0, alphaTest: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  push({ geometry: prints.build(), material: printMat })
  const glowMat = new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  push({ geometry: glow.build(), material: glowMat })
  // what moves: the moving heads' beams sweeping over the stage, and the mirror ball with its specks of light
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  for (const m of movingHeads()) push({ ...m, material: beamMat })
  const ballSpin: Spin = { pivot: BALL, axis: [0, 1, 0], rate: (Math.PI * 2) / 14 }
  mirrorBall(ball)
  push({ geometry: ball.build(), material: mosaicMaterial({ mirror: true }), spin: ballSpin })
  push({ geometry: ballSpecks(), material: beamMat, spin: ballSpin })
  return { meshes, triangles }
}

// ── the parts, laid in their papers ───────────────────────────────────────────────────────────────────────────────

function parts(list: Part[], s: { paper: Sheet; grid: Sheet; floor: Sheet; glass: Sheet }) {
  for (const p of list) {
    switch (p.kind) {
      case 'wall': {
        // (the skins are colliders only, inside the exterior's walls: ./blueprint.ts)
        if (p.id.startsWith('skin')) break
        const yaw = tileYaw(p.to[0] - p.from[0], p.to[1] - p.from[1])
        const paint = p.id.startsWith('side-') && !p.id.endsWith('foyer') ? PAPER.slats
          : p.id.startsWith('drum') ? PAPER.fabric
          : p.id.startsWith('stage') ? PAPER.stageBox
          : p.id.startsWith('prosc') ? PAPER.prosc
          : p.id.startsWith('lobby') ? PAPER.whiteWall
          : PAPER.cream
        for (const piece of piecesOf(p)) lay(s.grid, piece.geometry, paint, yaw)
        break
      }
      case 'box': {
        const [piece] = piecesOf(p)
        const g = piece!.geometry
        const yaw = p.yaw ?? 0
        const ty = tileYaw(Math.cos(yaw), -Math.sin(yaw))
        if (p.id.startsWith('block-')) {
          g.dispose()
          break
        }
        if (p.role === 'glass') lay(s.glass, g, PAPER.glass, ty)
        else if (p.id === 'stage-door-lintel') lay(s.grid, g, PAPER.stageBox, ty)
        else if (p.id === 'prosc-header') lay(s.grid, g, PAPER.prosc, ty)
        else if (p.id === 'bulkhead') lay(s.grid, g, PAPER.fabric, ty)
        else if (p.id.startsWith('lintel') || p.id === 'front-wall') lay(s.grid, g, PAPER.whiteWall, ty)
        else if (p.id === 'riser') routed(g, (_, n) => [s.paper, n[1] > 0.9 ? PAPER.boards : PAPER.skirt, ty])
        else if (p.id.startsWith('sub-')) routed(g, (_, n) => [s.grid, n[1] > 0.9 ? PAPER.black : PAPER.speaker, ty])
        else if (p.id.startsWith('cases')) lay(s.grid, g, PAPER.cases, ty)
        else if (p.id === 'foh') routed(g, (_, n) => [s.grid, n[1] > 0.9 ? PAPER.steel : PAPER.black, ty])
        else if (p.id.startsWith('palco')) lay(s.grid, g, PAPER.seatGold, ty)
        else routed(g, (_, n) => [s.grid, n[1] > 0.9 ? PAPER.top : PAPER.counter, ty])
        break
      }
      case 'deck': {
        const pieces = piecesOf(p)
        const top = p.id === 'stalls' ? PAPER.stalls : p.id === 'cross-aisle' ? PAPER.aisle : p.id === 'stage' ? PAPER.boards : p.id === 'dock' ? PAPER.riser : PAPER.terrazzo
        const side = p.id === 'stage' ? PAPER.black : p.id === 'cross-aisle' ? PAPER.whiteWall : p.id === 'dock' ? PAPER.riser : PAPER.terrazzo
        routed(pieces[0]!.geometry, (_, n) => (n[1] > 0.9 ? [s.floor, top, YT] : [s.grid, side, YT]))
        for (const r of pieces.slice(1)) lay(s.paper, r.geometry, PAPER.steel)
        break
      }
      case 'stair': {
        const pieces = piecesOf(p)
        const steps = p.id.startsWith('steps')
        lay(s.grid, pieces[0]!.geometry, steps ? PAPER.black : p.id === 'dock-steps' ? PAPER.steel : PAPER.top)
        for (const r of pieces.slice(1)) lay(s.paper, r.geometry, PAPER.steel)
        break
      }
      case 'beam':
        for (const piece of piecesOf(p)) lay(s.grid, piece.geometry, PAPER.whiteWall)
        break
      default:
        // the rake's slopes are stepped row by row (rake), the rest have nothing more to draw
        break
    }
  }
}

// ── the rake ──────────────────────────────────────────────────────────────────────────────────────────────────────

const ROWS = 36
const PITCH = (D1 - D0) / ROWS
const AISLE = 0.6
const WALL_FACE: Half[] = [[IN_E[0], IN_E[1], IN_E[2] - 0.15], [IN_W[0], IN_W[1], IN_W[2] - 0.15]]
/** wedge i's row line at depth d, inside the walls' faces */
function rowAt(i: number, d: number): [V2, V2] | null {
  let s: [V2, V2] | null = [chord(i, d), chord(i + 1, d)]
  for (const h of WALL_FACE) s = s && clipSeg(s[0], s[1], h)
  return s
}
const CROWD = [PAPER.crowdA, PAPER.crowdB, PAPER.crowdC, PAPER.crowdD]

function rake(paper: Sheet, grid: Sheet, glow: PrintSheet, people: Person[], rand: () => number) {
  for (let i = 0; i < 5; i++) {
    const R: V2 = [Math.sin(mid(i)), Math.cos(mid(i))]
    let prev = FLOOR_Y
    for (let k = 0; k <= ROWS; k++) {
      const d0 = D0 + k * PITCH
      const s0 = rowAt(i, d0)
      if (!s0) continue
      const y = k < ROWS ? rakeY(d0 + PITCH / 2) : Y1
      // the riser up to this row's tread, its aisle ends' step lights
      grid.use(PAPER.riser, tileYaw(...F(s0[1][0] - s0[0][0], s0[1][1] - s0[0][1])))
      grid.face([at3(s0[0], prev), at3(s0[1], prev), at3(s0[1], y), at3(s0[0], y)])
      for (const [e, o] of [[s0[0], s0[1]], [s0[1], s0[0]]] as const) {
        const m = shrink([e, o], AISLE / 2 - 0.1)
        if (!m) continue
        const a = m[0]
        const b = shrink([e, o], AISLE / 2 + 0.1)![0]
        const off = (q: V2): V2 => [q[0] - R[0] * 0.04, q[1] - R[1] * 0.04]
        glow.patch([at3(off(a), y - 0.1), at3(off(b), y - 0.1), at3(off(b), y - 0.04), at3(off(a), y - 0.04)], '#ffd27a')
      }
      prev = y
      if (k === ROWS) break
      const s1 = rowAt(i, d0 + PITCH)
      if (!s1) continue
      // the tread: aisle, seats, aisle
      const in0 = shrink(s0, AISLE)
      const in1 = shrink(s1, AISLE)
      const ry = tileYaw(...F(s0[1][0] - s0[0][0], s0[1][1] - s0[0][1]))
      if (in0 && in1) {
        paper.use(PAPER.aisle, ry)
        paper.face([at3(s0[0], y), at3(in0[0], y), at3(in1[0], y), at3(s1[0], y)])
        paper.face([at3(in0[1], y), at3(s0[1], y), at3(s1[1], y), at3(in1[1], y)])
        paper.use(PAPER.tread, ry)
        paper.face([at3(in0[0], y), at3(in0[1], y), at3(in1[1], y), at3(in1[0], y)])
      }
      // the seats: a cushion and a back along the row
      const seatRow = (d: number) => {
        const r = rowAt(i, d)
        return r && shrink(r, AISLE + 0.05)
      }
      const cush = seatRow(d0 + 0.38)
      const back = seatRow(d0 + PITCH - 0.14)
      if (!cush || !back) continue
      grid.use(PAPER.seatBlue, ry)
      grid.bar(at3(cush[0], y + 0.42), at3(cush[1], y + 0.42), 0.45, 0.08)
      grid.bar(at3(back[0], y + 0.62), at3(back[1], y + 0.62), 0.08, 0.5)
      // the audience: paper people in the three middle wedges' front rows, a crowd in their shirts' colours beyond
      const len = Math.hypot(cush[1][0] - cush[0][0], cush[1][1] - cush[0][1])
      const seatsN = Math.floor(len / 0.55)
      if (k < 3 && i >= 1 && i <= 3) {
        for (let j = 0; j < seatsN; j++) {
          if (rand() > 0.55) continue
          const q = lerp2(cush[0], cush[1], (j + 0.5) / seatsN)
          const [x, , z] = at3(q, 0)
          people.push({ at: [x, y + 0.46, z], yaw: faceTo(x, z, ...STAGE_MID), seed: people.length * 7 + 3, pose: 'sit', wave: rand() < 0.25 })
        }
        continue
      }
      const fill = k < 18 ? 0.85 : 0.6
      let j = 0
      while (j < seatsN) {
        const run = 2 + Math.floor(rand() * 10)
        const j1 = Math.min(seatsN, j + run)
        if (rand() < fill) {
          const torso = (dd: number) => {
            const r = rowAt(i, dd)
            const sr = r && shrink(r, AISLE + 0.05)
            return sr && ([lerp2(sr[0], sr[1], j / seatsN + 0.08 / len), lerp2(sr[0], sr[1], j1 / seatsN - 0.08 / len)] as [V2, V2])
          }
          const t = torso(d0 + 0.5)
          const th = torso(d0 + 0.47)
          if (t && th) {
            // each one a little card: the shirt (a trapezoid, its shoulders narrower), the head over it, 3 cm nearer
            // the stage so the two never share a plane
            const paperOf = CROWD[Math.floor(rand() * CROWD.length)]!
            const n = j1 - j
            const [ax, az] = F(t[1][0] - t[0][0], t[1][1] - t[0][1])
            for (let h = 0; h < n; h++) {
              const [x, , z] = at3(lerp2(t[0], t[1], (h + 0.5) / n), 0)
              const w0 = 0.21
              const w1 = 0.16
              grid.use(rand() < 0.5 ? paperOf : CROWD[Math.floor(rand() * CROWD.length)]!, ry)
              grid.face([[x - ax * w0, y + 0.46, z - az * w0], [x + ax * w0, y + 0.46, z + az * w0], [x + ax * w1, y + 1.03, z + az * w1], [x - ax * w1, y + 1.03, z - az * w1]])
              const [hx, , hz] = at3(lerp2(th[0], th[1], (h + 0.5) / n), 0)
              const hy = y + 1.15 + (h % 3) * 0.02
              grid.use(PAPER.heads, ry)
              grid.face(Array.from({ length: 6 }, (_, e): V3 => {
                const a = (e / 6) * Math.PI * 2 + Math.PI / 6
                return [hx + ax * Math.cos(a) * 0.13, hy + Math.sin(a) * 0.15, hz + az * Math.cos(a) * 0.13]
              }))
            }
          }
        }
        j = j1 + (rand() < 0.5 ? 0 : 1)
      }
    }
  }
}

// ── the stalls: six blocks of red (front) and blue seats, a paper audience ───────────────────────────────────────

function stalls(grid: Sheet, people: Person[], rand: () => number) {
  BLOCKS.forEach((b, n) => {
    const m = mid(b.i)
    const R: V2 = [Math.sin(m), Math.cos(m)]
    const A: V2 = [Math.cos(m), -Math.sin(m)]
    const front = b.r1 <= 37
    const rows = Math.floor((b.r1 - b.r0 - 0.15) / 0.9)
    const ry = tileYaw(...F(...A))
    for (let k = 0; k < rows; k++) {
      const r = b.r0 + 0.4 + k * 0.9
      const end = (rr: number, s: number): V2 => [R[0] * rr + A[0] * s * (b.w / 2 - 0.15), R[1] * rr + A[1] * s * (b.w / 2 - 0.15)]
      grid.use(front ? PAPER.seatRed : PAPER.seatBlue, ry)
      grid.bar(at3(end(r, -1), FLOOR_Y + 0.42), at3(end(r, 1), FLOOR_Y + 0.42), 0.45, 0.08)
      grid.bar(at3(end(r + 0.33, -1), FLOOR_Y + 0.62), at3(end(r + 0.33, 1), FLOOR_Y + 0.62), 0.08, 0.5)
      // the legs' standards at the row's ends
      grid.use(PAPER.black, ry)
      for (const s of [-1, 1]) grid.bar(at3(end(r + 0.1, s), FLOOR_Y + 0.21), at3(end(r + 0.1, s * 1.001), FLOOR_Y + 0.21), 0.6, 0.42)
      const seats = Math.floor((b.w - 0.3) / 0.55)
      for (let j = 0; j < seats; j++) {
        if (rand() > (front ? 0.5 : 0.28)) continue
        const q = lerp2(end(r + 0.05, -1), end(r + 0.05, 1), (j + 0.5) / seats)
        const [x, , z] = at3(q, 0)
        people.push({ at: [x, FLOOR_Y + 0.46, z], yaw: faceTo(x, z, ...STAGE_MID), seed: n * 1000 + k * 40 + j, pose: 'sit', wave: rand() < 0.3 })
      }
    }
  })
}

// ── the stage: the mariachi, the backdrop, curtains, masking, trusses, speakers, screens, backstage ──────────────

/** the moving heads under the front truss (u), and the truss's line */
const HEADS = [-7, 0, 7]
const TRUSS_V = 17
const TRUSS_Y = 10.6

function stageShow(paper: Sheet, grid: Sheet, glow: PrintSheet, prints: PrintSheet, band: Charro[], people: Person[]) {
  const toAudience = F(0, 1)
  // the backdrop on its batten, its lines up to the grid
  const BACK_V = 1.2
  prints.face('backdrop', Q(0, STAGE_Y + 0.9 + 5.25, BACK_V), toAudience, 28, 10.5)
  grid.use(PAPER.black, YT)
  grid.bar(Q(-14.6, STAGE_Y + 11.75, BACK_V - 0.08), Q(14.6, STAGE_Y + 11.75, BACK_V - 0.08), 0.12, 0.3)
  // (the cloth's back, 4 cm behind its print)
  grid.face([Q(-14, STAGE_Y + 0.9, BACK_V - 0.05), Q(14, STAGE_Y + 0.9, BACK_V - 0.05), Q(14, STAGE_Y + 11.4, BACK_V - 0.05), Q(-14, STAGE_Y + 11.4, BACK_V - 0.05)])
  for (const u of [-12, -4, 4, 12]) cyl(paper, PAPER.steel, Q(u, STAGE_Y + 11.9, BACK_V - 0.08), Q(u, STAGE_TOP, BACK_V - 0.08), 0.03, 4)

  // the masking: black legs either side and borders across, on their battens
  for (const v of [4.5, 10, 15]) {
    const edge = v <= SPLAY_V ? STAGE_U - 0.3 : (ALONG - v * Math.cos(HALF)) / Math.sin(HALF) - 0.4
    for (const s of [-1, 1]) block(grid, PAPER.black, s * (edge - 1.6), STAGE_Y, v, [3, 12.6, 0.12])
    block(grid, PAPER.black, 0, 12.4 + STAGE_Y, v, [2 * edge, 2.4, 0.12])
    cyl(paper, PAPER.steel, Q(-edge, 15.05, v), Q(edge, 15.05, v), 0.05, 6)
    for (const u of [-edge + 1, 0, edge - 1]) cyl(paper, PAPER.steel, Q(u, 15.05, v), Q(u, STAGE_TOP, v), 0.025, 4)
  }

  // the main curtain, gathered either side, and its valance; the proscenium's gilt frame
  const CURT_V = PROSC - 0.45
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const u0 = s * (7.4 + k * 0.33)
      const u1 = s * (7.4 + (k + 1) * 0.33)
      const v0 = CURT_V - (k % 2 ? 0.18 : 0)
      const v1 = CURT_V - (k % 2 ? 0 : 0.18)
      paper.use(PAPER.curtain, YT)
      paper.face([Q(u0, STAGE_Y, v0), Q(u1, STAGE_Y, v1), Q(u1, 10, v1), Q(u0, 10, v0)])
    }
  }
  for (let k = 0; k < 60; k++) {
    const u0 = -10 + (k * 20) / 60
    const u1 = -10 + ((k + 1) * 20) / 60
    const v0 = CURT_V - 0.1 - (k % 2 ? 0.15 : 0)
    const v1 = CURT_V - 0.1 - (k % 2 ? 0 : 0.15)
    paper.use(PAPER.curtain, YT)
    paper.face([Q(u0, 9.3, v0), Q(u1, 9.3, v1), Q(u1, 11, v1), Q(u0, 11, v0)])
  }
  grid.use(PAPER.prosc, YT)
  for (const s of [-1, 1]) grid.bar(Q(s * 10.2, STAGE_Y, PROSC + 0.35), Q(s * 10.2, 11.3, PROSC + 0.35), 0.5, 0.2)
  grid.bar(Q(-10.45, 11.15, PROSC + 0.35), Q(10.45, 11.15, PROSC + 0.35), 0.3, 0.2)

  // the band: violins in front, trumpets on the riser with the guitars, the guitarrón, the harp; the singer forward
  const R_TOP = STAGE_Y + 0.45
  const playing: [number, number, number, Charro['plays']][] = [
    [-5.4, STAGE_Y, 10.8, 'violin'], [-3.9, STAGE_Y, 11.1, 'violin'], [-2.4, STAGE_Y, 11.2, 'violin'], [2.4, STAGE_Y, 11.2, 'violin'], [3.9, STAGE_Y, 11.1, 'violin'],
    [-5, R_TOP, RISER_V, 'trumpet'], [-3.5, R_TOP, RISER_V + 0.2, 'trumpet'], [-1.2, R_TOP, RISER_V + 0.3, 'guitar'], [0.6, R_TOP, RISER_V + 0.3, 'vihuela'],
    [2.6, R_TOP, RISER_V + 0.2, 'guitarron'], [5, R_TOP, RISER_V, 'harp'], [0, STAGE_Y, 15.6, 'sing'],
  ]
  playing.forEach(([u, y, v, plays], k) => {
    const [x, , z] = Q(u, 0, v)
    const [tx, tz] = P(u * 0.4, 40)
    band.push({ at: [x, y, z], yaw: faceTo(x, z, tx, tz), seed: k + 1, plays })
  })
  // music stands and the singer's microphone, the stage monitors along the front
  for (const [u, v] of [[-5.1, 11.6], [-3.6, 11.9], [-2.1, 12], [2.7, 12], [4.2, 11.9]] as const) {
    cyl(paper, PAPER.black, Q(u, STAGE_Y, v), Q(u, STAGE_Y + 1.1, v), 0.02, 4)
    block(paper, PAPER.black, u, STAGE_Y + 1.05, v, [0.45, 0.32, 0.03], [0.2, -1])
  }
  cyl(paper, PAPER.black, Q(0.15, STAGE_Y, 16.1), Q(0.15, STAGE_Y + 1.45, 15.9), 0.02, 4)
  for (const u of [-6, -2, 2, 6]) block(grid, PAPER.speaker, u, STAGE_Y, 21.4, [1, 0.45, 0.6], [0, -1])

  // the trusses over the stage on their chain hoists, the moving heads under the front one, PARs on the mid one
  const truss = (v: number, y: number, half: number) => {
    paper.use(PAPER.truss, YT)
    for (const [dy, dv] of [[-0.25, -0.25], [-0.25, 0.25], [0.25, -0.25], [0.25, 0.25]] as const) paper.bar(Q(-half, y + dy, v + dv), Q(half, y + dy, v + dv), 0.06, 0.06)
    for (let k = 0; k < half * 2; k++) {
      const u0 = -half + k
      paper.bar(Q(u0, y - 0.25, v - 0.25), Q(u0 + 1, y + 0.25, v - 0.25), 0.04, 0.04)
      paper.bar(Q(u0, y - 0.25, v + 0.25), Q(u0 + 1, y + 0.25, v + 0.25), 0.04, 0.04)
    }
    for (const u of [-half + 1, half - 1]) cyl(paper, PAPER.steel, Q(u, y + 0.25, v), Q(u, STAGE_TOP, v), 0.03, 4)
  }
  truss(TRUSS_V, TRUSS_Y, 11)
  truss(8.5, 12.5, 12)
  for (const u of HEADS) {
    cyl(grid, PAPER.black, Q(u, TRUSS_Y - 0.25, TRUSS_V), Q(u, TRUSS_Y - 0.55, TRUSS_V), 0.28, 10)
    glow.patch([Q(u - 0.2, TRUSS_Y - 0.56, TRUSS_V - 0.2), Q(u + 0.2, TRUSS_Y - 0.56, TRUSS_V - 0.2), Q(u + 0.2, TRUSS_Y - 0.56, TRUSS_V + 0.2), Q(u - 0.2, TRUSS_Y - 0.56, TRUSS_V + 0.2)], '#fff3c8')
  }
  const PAR = ['#e8478f', '#f2c12e', '#1fb3a8', '#7b4fc4', '#f07a2a']
  for (let k = 0; k < 11; k++) {
    const u = -10 + k * 2
    cyl(grid, PAPER.black, Q(u, 12.2, 8.5 + 0.3), Q(u, 11.7, 8.5 + 0.7), 0.16, 8)
    const c = PAR[k % PAR.length]!
    glow.patch([Q(u - 0.13, 11.68, 8.5 + 0.62), Q(u + 0.13, 11.68, 8.5 + 0.62), Q(u + 0.13, 11.6, 8.5 + 0.8), Q(u - 0.13, 11.6, 8.5 + 0.8)], c)
  }

  // the line arrays, flown from the hall's ceiling either side of the proscenium; the LED screens beyond them
  for (const s of [-1, 1]) {
    const u = s * 12.9
    const v = 22.6
    grid.use(PAPER.speaker, YT)
    let y = 15.3
    for (let k = 0; k < 9; k++) {
      const tilt = k * 0.035
      grid.bar(Q(u - 0.6, y, v - tilt), Q(u + 0.6, y, v - tilt), 0.75, 0.36)
      y -= 0.4
    }
    grid.use(PAPER.steel, YT)
    grid.bar(Q(u - 0.7, 15.6, v), Q(u + 0.7, 15.6, v), 0.9, 0.12)
    for (const du of [-0.5, 0.5]) cyl(paper, PAPER.steel, Q(u + du, 15.66, v), Q(u + du, HALL_TOP, v), 0.03, 4)
    // the screen, turned toward the stalls' middle
    const c: V2 = [s * 17.3, 27.8]
    const [fx, fz] = F(-c[0], 58 - c[1])
    const face = Math.atan2(fx, fz)
    const right: [number, number] = [fz, -fx]
    const sc = Q(c[0], 11.6, c[1])
    glow.face('screen', [sc[0] + fx * 0.12, sc[1], sc[2] + fz * 0.12], [fx, fz], 7, 3.94)
    lay(grid, new THREE.BoxGeometry(7.3, 4.2, 0.2).rotateY(face).translate(sc[0], sc[1], sc[2]), PAPER.black, tileYaw(right[0], right[1]))
    for (const k of [-3, 3]) cyl(paper, PAPER.steel, [sc[0] + right[0] * k, sc[1] + 2.1, sc[2] + right[1] * k], [sc[0] + right[0] * k, HALL_TOP, sc[2] + right[1] * k], 0.03, 4)
  }

  // backstage: the stage door and its sign, the costume rack, the mirror table, the piñata on its fly line
  const DOOR_U = 6
  // (the door stands open against the wall inside, its frame round the opening)
  block(grid, PAPER.steel, DOOR_U - 0.9 - 0.06, STAGE_Y, STAGE_BACK + 1.06, [0.06, 2.35, 1.75])
  grid.use(PAPER.top, YT)
  for (const s of [-1, 1]) grid.bar(Q(DOOR_U + s * 0.95, STAGE_Y, STAGE_BACK + 0.2), Q(DOOR_U + s * 0.95, STAGE_Y + 2.45, STAGE_BACK + 0.2), 0.1, 0.1)
  grid.bar(Q(DOOR_U - 1, STAGE_Y + 2.45, STAGE_BACK + 0.2), Q(DOOR_U + 1, STAGE_Y + 2.45, STAGE_BACK + 0.2), 0.1, 0.1)
  prints.face('artistas', Q(DOOR_U, STAGE_Y + 3.1, STAGE_BACK + 0.24), toAudience, 3.2, 0.7)
  glow.face('salida', Q(DOOR_U, STAGE_Y + 2.65, STAGE_BACK + 0.25), toAudience, 0.9, 0.34)
  paper.use(PAPER.steel, YT)
  paper.bar(Q(9.2, STAGE_Y + 1.7, -0.8), Q(11.8, STAGE_Y + 1.7, -0.8), 0.04, 0.04)
  for (const u of [9.2, 11.8]) cyl(paper, PAPER.steel, Q(u, STAGE_Y, -0.8), Q(u, STAGE_Y + 1.7, -0.8), 0.025, 4)
  for (let k = 0; k < 7; k++) block(paper, k % 2 ? PAPER.shirts : PAPER.curtain, 9.5 + k * 0.33, STAGE_Y + 0.55, -0.8, [0.08, 1.1, 0.55])
  block(grid, PAPER.cases, -14.5, STAGE_Y, -2.4, [3, 0.8, 0.7])
  for (let k = 0; k < 5; k++) glow.patch([Q(-15.6 + k * 0.55, STAGE_Y + 1.5, -2.73), Q(-15.45 + k * 0.55, STAGE_Y + 1.5, -2.73), Q(-15.45 + k * 0.55, STAGE_Y + 1.65, -2.73), Q(-15.6 + k * 0.55, STAGE_Y + 1.65, -2.73)], '#fff3c8')
  pinata(paper, Q(-8, STAGE_Y + 2.2, -1))
  // the crew: the stage manager at her desk in the wings, two hands backstage
  block(grid, PAPER.black, -14.8, STAGE_Y, 12.4, [1.4, 1.1, 0.7], [0.4, 1])
  glow.patch([Q(-15.3, STAGE_Y + 1.12, 12.3), Q(-14.4, STAGE_Y + 1.12, 12.3), Q(-14.4, STAGE_Y + 1.12, 12.6), Q(-15.3, STAGE_Y + 1.12, 12.6)], '#9fd3ff')
  const crew: [number, number, number][] = [[-14.6, 11.6, 1], [-11, -0.2, 0], [12.5, 2.5, -1]]
  for (const [u, v, f] of crew) {
    const [x, , z] = Q(u, 0, v)
    const [tx, tz] = P(u + f * 3, v + 2)
    people.push({ at: [x, STAGE_Y, z], yaw: faceTo(x, z, tx, tz), seed: 900 + people.length, wave: false })
  }
}

/** a classic seven-pointed star piñata hanging on its rope, streamers at its points */
function pinata(paper: Sheet, c: V3) {
  const papers = [PAPER.pinataPink, PAPER.pinataGold, PAPER.pinataTeal]
  lay(paper, new THREE.IcosahedronGeometry(0.5, 1).translate(...c), PAPER.pinataPink)
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.9, Math.sin(a) * 0.35).normalize()
    if (k === 1 || k === 2) dir.set(Math.cos(a) * 0.6, 0.75, Math.sin(a) * 0.3).normalize()
    const base = new THREE.Vector3(...c).addScaledVector(dir, 0.35)
    const tip = new THREE.Vector3(...c).addScaledVector(dir, 1.15)
    const g = new THREE.ConeGeometry(0.2, 0.8, 8)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
    g.translate((base.x + tip.x) / 2, (base.y + tip.y) / 2, (base.z + tip.z) / 2)
    lay(paper, g, papers[k % 3]!)
    // two streamers from its tip
    paper.use(papers[(k + 1) % 3]!, YT)
    for (const o of [-0.05, 0.05]) paper.face([[tip.x + o, tip.y, tip.z], [tip.x + o + 0.04, tip.y, tip.z], [tip.x + o + 0.08, tip.y - 0.55, tip.z + 0.03], [tip.x + o + 0.04, tip.y - 0.55, tip.z + 0.03]])
  }
  cyl(paper, PAPER.steel, [c[0], c[1] + 0.48, c[2]], [c[0], STAGE_TOP, c[2]], 0.015, 4)
}

/** the moving heads' beams: each head throws five coloured beams fanned down over the stage, and the fan turns */
function movingHeads(): { geometry: THREE.BufferGeometry; spin: Spin }[] {
  const COLS = [['#ff4fa3', '#ffd34f', '#4fe3d6', '#a56bff', '#ff8a3d'], ['#4fe3d6', '#ff4fa3', '#ffd34f', '#ff8a3d', '#a56bff'], ['#ffd34f', '#a56bff', '#ff4fa3', '#4fe3d6', '#ff8a3d']]
  return HEADS.map((u, h) => {
    const pivot = Q(u, TRUSS_Y - 0.55, TRUSS_V)
    const pos: number[] = []
    const col: number[] = []
    const c = new THREE.Color()
    for (let k = 0; k < 5; k++) {
      const az = (k / 5) * Math.PI * 2 + h
      const tilt = 0.32 + (k % 2) * 0.22
      const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(az), -Math.cos(tilt), Math.sin(tilt) * Math.sin(az))
      const len = (pivot[1] - STAGE_Y) / Math.cos(tilt)
      const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize()
      const up = new THREE.Vector3().crossVectors(side, dir).normalize()
      const apex = new THREE.Vector3(...pivot)
      const end = apex.clone().addScaledVector(dir, len)
      const n = 8
      const r0 = 0.12
      const r1 = 0.75
      c.set(COLS[h]![k]!)
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2
        const a1 = ((i + 1) / n) * Math.PI * 2
        const ring = (r: number, a: number, base: THREE.Vector3) => base.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
        const q = [ring(r0, a0, apex), ring(r0, a1, apex), ring(r1, a1, end), ring(r1, a0, end)]
        const bright = [1, 1, 0.15, 0.15]
        for (const j of [0, 1, 2, 0, 2, 3]) {
          pos.push(q[j]!.x, q[j]!.y, q[j]!.z)
          col.push(c.r * bright[j]!, c.g * bright[j]!, c.b * bright[j]!)
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geometry.computeBoundingSphere()
    const spin: Spin = { pivot, axis: [0, 1, 0], rate: (h % 2 ? -1 : 1) * 0.55 }
    return { geometry, spin }
  })
}

// ── the hall: its walls' sconces, the lighting rings, the mirror ball, the sound desk, the boxes, its signs ──────

const BALL: V3 = Q(0, 12.6, 36.5)

function mirrorBall(ball: Sheet) {
  lay(ball, new THREE.IcosahedronGeometry(0.9, 2).translate(...BALL), PAPER.mirror)
}
/** the mirror ball's specks: thin beams thrown out and down from it, turning with it */
function ballSpecks() {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  const r = rng(77)
  for (let k = 0; k < 26; k++) {
    const az = r() * Math.PI * 2
    const el = -0.15 - r() * 1.1
    const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(0.05)
    const a = new THREE.Vector3(...BALL).addScaledVector(dir, 0.9)
    const b = a.clone().addScaledVector(dir, 9 + r() * 8)
    c.set(k % 3 ? '#fff6dc' : '#bfe3ff')
    const q = [a.clone().sub(side), a.clone().add(side), b.clone().addScaledVector(side, 3), b.clone().addScaledVector(side, -3)]
    const bright = [0.9, 0.9, 0.05, 0.05]
    for (const j of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[j]!.x, q[j]!.y, q[j]!.z)
      col.push(c.r * bright[j]!, c.g * bright[j]!, c.b * bright[j]!)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}

function hall(paper: Sheet, grid: Sheet, glow: PrintSheet, prints: PrintSheet, people: Person[]) {
  // the mirror ball's cable
  cyl(paper, PAPER.steel, [BALL[0], BALL[1] + 0.9, BALL[2]], [BALL[0], HALL_TOP, BALL[2]], 0.02, 4)
  // sconces up the side walls, over the floor or the rake under them
  for (const s of [-1, 1]) {
    for (let v = 26; v < 82; v += 7) {
      const u = wallU(v) - 0.2
      const q: V2 = [s * u, v]
      const d = q[0] * Math.sin(mid(s > 0 ? 4 : 0)) + q[1] * Math.cos(mid(s > 0 ? 4 : 0))
      const y = Math.max(FLOOR_Y, d > D0 ? rakeY(Math.min(d, D1)) : FLOOR_Y) + 2.8
      const along = F(s * Math.sin(HALF), Math.cos(HALF))
      const [x, , z] = Q(q[0], 0, q[1])
      const h = 0.25
      glow.patch([[x - along[0] * h, y, z - along[1] * h], [x + along[0] * h, y, z + along[1] * h], [x + along[0] * h, y + 1.1, z + along[1] * h], [x - along[0] * h, y + 1.1, z - along[1] * h]], '#ffd9a0')
    }
  }
  // the lighting rings under the ceiling, on drop rods, their PARs
  const PAR = ['#e8478f', '#f2c12e', '#1fb3a8', '#ffffff']
  for (const r of [46, 66]) {
    const n = 12
    let prev: V3 | null = null
    for (let k = 0; k <= n; k++) {
      const a = -0.7 + (1.4 * k) / n
      const [pu, pv] = polarUV(r, a)
      const q = Q(pu, 15.5, pv)
      if (prev) {
        paper.use(PAPER.truss, YT)
        paper.bar(prev, q, 0.35, 0.35)
      }
      if (k % 3 === 0) cyl(paper, PAPER.steel, q, [q[0], HALL_TOP, q[2]], 0.03, 4)
      if (k < n) {
        cyl(grid, PAPER.black, [q[0], q[1] - 0.2, q[2]], [q[0], q[1] - 0.6, q[2]], 0.16, 8)
        glow.patch([[q[0] - 0.12, q[1] - 0.62, q[2] - 0.12], [q[0] + 0.12, q[1] - 0.62, q[2] - 0.12], [q[0] + 0.12, q[1] - 0.62, q[2] + 0.12], [q[0] - 0.12, q[1] - 0.62, q[2] + 0.12]], PAR[k % PAR.length]!)
      }
      prev = q
    }
  }
  // the sound desk: its console and screens, the two engineers behind it
  const fohTop = FLOOR_Y + 1.1
  block(grid, PAPER.speaker, 0, fohTop, FOH_V + 0.2, [3.6, 0.15, 1.2])
  glow.face('white', Q(-0.9, fohTop + 0.5, FOH_V + 0.5), F(0, -1), 0.9, 0.5, '#9fd3ff')
  glow.face('white', Q(0.9, fohTop + 0.5, FOH_V + 0.5), F(0, -1), 0.9, 0.5, '#ffd27a')
  grid.use(PAPER.black, YT)
  grid.bar(Q(-1.4, fohTop + 0.5, FOH_V + 0.56), Q(1.4, fohTop + 0.5, FOH_V + 0.56), 0.08, 0.6)
  for (const u of [-0.8, 0.8]) {
    const [x, , z] = Q(u, 0, FOH_V + 2)
    people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, ...STAGE_MID), seed: 700 + u * 10 })
  }
  // the ushers: one at the stalls, one where the mezzanine opens onto the cross-aisle
  for (const [u, y, v, f] of [[-17, FLOOR_Y, 33, 1], [2.2, Y1, 85.2, -1]] as const) {
    const [x, , z] = Q(u, 0, v)
    const [tx, tz] = P(u + f * 2, v - 1)
    people.push({ at: [x, y, z], yaw: faceTo(x, z, tx, tz), seed: 1201, wave: true })
  }
  // people in the boxes and on the cross-aisle
  PALCOS.forEach((a, k) => {
    if (k >= PALCOS.length - 2) return
    const q = polarUV(D1 + 2.6, a + (a > 0 ? 0.04 : -0.04))
    const [x, , z] = Q(q[0], 0, q[1])
    people.push({ at: [x, Y1, z], yaw: faceTo(x, z, ...STAGE_MID), seed: 1300 + k, wave: k % 2 === 0 })
    // a little table in each box
    cyl(paper, PAPER.top, Q(q[0], Y1 + 0.75, q[1]), Q(q[0], Y1 + 0.78, q[1]), 0.35, 8)
    cyl(paper, PAPER.steel, Q(q[0], Y1, q[1]), Q(q[0], Y1 + 0.75, q[1]), 0.04, 4)
  })
  // the lost Lotería card, standing in the aisle high in the rake, its back in plain card
  {
    const y = rakeY(CARD_D)
    const [x, , z] = at3(CARD_AT, 0)
    const f = F(-CARD_AT[0], -CARD_AT[1])
    prints.face('loteria', [x, y + 0.42, z], f, 0.5, 0.75)
    grid.use(PAPER.top, YT)
    grid.face([[x - f[1] * 0.25 - f[0] * 0.03, y + 0.045, z + f[0] * 0.25 - f[1] * 0.03], [x + f[1] * 0.25 - f[0] * 0.03, y + 0.045, z - f[0] * 0.25 - f[1] * 0.03], [x + f[1] * 0.25 - f[0] * 0.03, y + 0.795, z - f[0] * 0.25 - f[1] * 0.03], [x - f[1] * 0.25 - f[0] * 0.03, y + 0.795, z + f[0] * 0.25 - f[1] * 0.03]])
  }
  // the boxes' signs and the hall's name over the lobby's mouth, its exits
  for (const i of [1, 3]) {
    const c = polarUV(DRUM - 0.2, mid(i))
    prints.face('platinum', Q(c[0], 12.6, c[1]), F(-Math.sin(mid(i)), -Math.cos(mid(i))), 6.5, 1.42)
  }
  prints.face('hallName', Q(0, 15, DRUM - 0.2), F(0, -1), 19, 1.74)
  for (const s of [-1, 1]) glow.face('salida', Q(s * 12.6, 14.6, DRUM - 0.2), F(0, -1), 1.6, 0.6)
  // the zones' signs on the side walls, where the stalls meet the rake
  for (const s of [-1, 1]) {
    const v = 32
    prints.face(s < 0 ? 'luneta' : 'platea', Q(s * (wallU(v) - 0.21 / Math.cos(HALF)), 2.9, v), F(-s * Math.cos(HALF), Math.sin(HALF)), 2.4, 0.6)
  }
}

// ── the lobby ─────────────────────────────────────────────────────────────────────────────────────────────────────

function lobby(paper: Sheet, grid: Sheet, glass: Sheet, glow: PrintSheet, prints: PrintSheet, people: Person[]) {
  // the photo wall on the cross-aisle's face under the mezzanine
  prints.face('photo', Q(0, 3.6, DC + 0.06), F(0, 1), 13, 5.3)
  // the taquilla and the information desk: their glass screens, their signs on the walls behind
  for (const s of [-1, 1]) {
    const u = s * DESK_U
    block(glass, PAPER.glass, u - s * 0.42, 1.25, (DESK_V[0] + DESK_V[1]) / 2, [0.06, 0.9, DESK_V[1] - DESK_V[0] - 0.4])
    prints.face(s < 0 ? 'taquilla' : 'info', Q(s * (LOBBY_U - 0.21), 3.4, (DESK_V[0] + DESK_V[1]) / 2), F(-s, 0), 4, 1)
    for (const v of [96.4, 98.6]) {
      const [x, , z] = Q(s * 13.6, 0, v)
      const [tx, tz] = P(0, v)
      people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, tx, tz), seed: 1400 + v * 3 + s })
    }
  }
  // the queue at the taquilla
  for (let k = 0; k < 5; k++) {
    const [x, , z] = Q(-10.6, 0, 97.2 + k * 0.85)
    const [tx, tz] = P(-12.5, 97.2 + k * 0.85 - 0.6)
    people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, tx, tz), seed: 1500 + k, pose: k === 3 ? 'kid' : 'stand' })
  }
  // posing at the photo wall, and the friend taking it
  for (const [u, v, w] of [[-1.2, 85.2, true], [-0.4, 85.1, false], [0.9, 85.3, true]] as const) {
    const [x, , z] = Q(u, 0, v)
    const [tx, tz] = P(u * 0.2, 92)
    people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, tx, tz), seed: 1600 + Math.round(u * 10), wave: w })
  }
  {
    const [x, , z] = Q(0.2, 0, 90.5)
    const [tx, tz] = P(0, 85)
    people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, tx, tz), seed: 1650 })
  }
  // visitors about the lobby and up the flights
  const about: [number, number, number][] = [[-3, 0, 95.5], [-2.2, 0, 96.1], [3.4, 0, 94], [2.6, 0, 99.2], [-12.4, Y1, 87], [10.8, Y1, 86.6], [-4, Y1, 87.2]]
  about.forEach(([u, y, v], k) => {
    const [x, , z] = Q(u, 0, v)
    const [tx, tz] = P(u + (k % 2 ? 1 : -1), v - 2)
    people.push({ at: [x, y || FLOOR_Y, z], yaw: faceTo(x, z, tx, tz), seed: 1700 + k, pose: k === 1 ? 'kid' : 'stand', wave: k === 4 })
  })
  // the banners hanging in the lobby, the plants by the glass, the exit over the doors
  for (const s of [-1, 1]) {
    prints.face('banner', Q(s * 3.2, 9.6, 97.5), F(0, 1), 2, 6)
    grid.use(PAPER.black, YT)
    grid.face([Q(s * 3.2 - 1, 6.6, 97.47), Q(s * 3.2 + 1, 6.6, 97.47), Q(s * 3.2 + 1, 12.6, 97.47), Q(s * 3.2 - 1, 12.6, 97.47)])
    cyl(paper, PAPER.steel, Q(s * 3.2 - 1.05, 12.65, 97.48), Q(s * 3.2 + 1.05, 12.65, 97.48), 0.03, 4)
    for (const k of [-0.9, 0.9]) cyl(paper, PAPER.steel, Q(s * 3.2 + k, 12.65, 97.48), Q(s * 3.2 + k, LOBBY_TOP, 97.48), 0.015, 4)
    for (const v of [101.4, 90.6]) plant(paper, Q(s * 13.6, FLOOR_Y, v))
  }
  glow.face('salida', Q(0, 7.1, GLASS - 0.22), F(0, -1), 2.2, 0.82)
  // the lobby floor's inlaid blue band, cut into the terrazzo (a strip of its own paper beside it, not on it)
  // (the doors' frames)
  grid.use(PAPER.steel, YT)
  for (const s of [-1, 1]) grid.bar(Q(s * 2.05, FLOOR_Y, GLASS - 0.12), Q(s * 2.05, 3.2, GLASS - 0.12), 0.12, 0.14)
  // the mezzanine's columns' capitals in blue
  for (const s of [-1, 1]) for (const c of COLUMNS) block(grid, PAPER.blueWall, s * c, Y1 - 1.1, MEZZ_V - 0.4, [0.72, 0.6, 0.72])
  // blue bands along the lobby's walls
  for (const s of [-1, 1]) {
    for (const [v0, v1] of [[DC + 0.2, 89], [93, GLASS - 0.05]] as const) {
      grid.use(PAPER.blueWall, YT)
      grid.bar(Q(s * (LOBBY_U - 0.19), 5.4, v0), Q(s * (LOBBY_U - 0.19), 5.4, v1), 0.08, 0.7)
    }
  }
}

/** a potted plant */
function plant(paper: Sheet, at: V3) {
  cyl(paper, PAPER.pot, at, [at[0], at[1] + 0.6, at[2]], 0.35, 8, 0.42)
  lay(paper, new THREE.IcosahedronGeometry(0.7, 1).scale(1, 1.3, 1).translate(at[0], at[1] + 1.4, at[2]), PAPER.plant)
}

// ── the side foyers ───────────────────────────────────────────────────────────────────────────────────────────────

function foyers(paper: Sheet, grid: Sheet, glass: Sheet, glow: PrintSheet, prints: PrintSheet, people: Person[], rand: () => number) {
  const D = Math.PI / 180
  // a blue band round the ring walls
  for (const s of [-1, 1]) {
    for (let a = 10; a < 52; a += 4) {
      const p0 = polarUV(RING - 0.19, s * a * D)
      const p1 = polarUV(RING - 0.19, s * Math.min(52, a + 4) * D)
      grid.use(PAPER.blueWall, YT)
      grid.bar(at3(p0, 4.3), at3(p1, 4.3), 0.08, 0.5)
    }
  }
  for (const [id, a0, a1] of COUNTERS) {
    const s = a0 < 0 ? -1 : 1
    // the back bar's shelves (or the merchandise rack) on the ring wall behind the counter
    const shelf = id.startsWith('bar') ? PAPER.shelf : id.startsWith('merch') ? PAPER.shirts : PAPER.popcorn
    for (let a = a0; s * a < s * a1; a += s * 3) {
      const b = s * Math.min(s * (a + s * 3), s * a1)
      grid.use(shelf, YT)
      grid.bar(at3(polarUV(RING - 0.4, a * D), 1.9), at3(polarUV(RING - 0.4, b * D), 1.9), 0.42, 1.6)
    }
    const am = ((a0 + a1) / 2) * D
    const c = polarUV(RING - 0.2, am)
    const key = id.startsWith('bar') ? 'bar' : id.startsWith('merch') ? 'merch' : 'dulceria'
    glow.face(key, at3(c, 3.4), F(-Math.sin(am), -Math.cos(am)), 3.6, 1.12)
    // the one behind it, and those at it
    for (const f of [0.3, 0.7]) {
      const a = (a0 + (a1 - a0) * f) * D
      const q = polarUV(94.4, a)
      const [x, , z] = Q(q[0], 0, q[1])
      people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, 0, 0) + 0 * a, seed: 1800 + Math.round(a * 100) })
      const p = polarUV(91.4, a + (rand() - 0.5) * 0.02)
      const [px, , pz] = Q(p[0], 0, p[1])
      const [tx, tz] = P(...polarUV(95, a))
      people.push({ at: [px, FLOOR_Y, pz], yaw: faceTo(px, pz, tx, tz), seed: 1850 + Math.round(a * 100), pose: rand() < 0.2 ? 'kid' : 'stand' })
    }
    // the popcorn machine on the dulcería's counter
    if (key === 'dulceria') {
      const q = polarUV(COUNTER_R, (a0 + 2) * D)
      block(glass, PAPER.glass, q[0], 1.2, q[1], [0.7, 0.8, 0.6], [Math.sin(am), Math.cos(am)])
      block(paper, PAPER.popcorn, q[0], 1.21, q[1], [0.6, 0.3, 0.5], [Math.sin(am), Math.cos(am)])
    }
  }
  // the ring walls: the staff faces fixed above (they face the hall's centre, the counters between)
  // high tables in the foyers with people round them
  for (const s of [-1, 1]) {
    for (const a of [20, 33, 45]) {
      const q = polarUV(89.2, s * a * D)
      cyl(paper, PAPER.steel, at3(q, FLOOR_Y), at3(q, 1.05), 0.05, 6)
      cyl(paper, PAPER.top, at3(q, 1.05), at3(q, 1.1), 0.4, 10)
      for (const k of [0, 1]) {
        const p = polarUV(89.2 + (k ? 0.7 : -0.7), s * a * D + (k ? 0.006 : -0.004))
        const [x, , z] = at3(p, 0)
        people.push({ at: [x, FLOOR_Y, z], yaw: faceTo(x, z, ...P(...q)), seed: 1900 + a * 3 + k + (s > 0 ? 50 : 0), wave: k === 1 && a === 33 })
      }
    }
    // posters and the restrooms on the drum wall's foyer side; the doorway's sign
    const drumFace = (i: number, f: number): [V2, number] => {
      const a = chord(i, DRUM + 0.2)
      const b = chord(i + 1, DRUM + 0.2)
      const c = lerp2(a, b, f)
      return [c, mid(i)]
    }
    const posters = ['posterA', 'posterB', 'posterC'] as const
    posters.forEach((k, n) => {
      const [c, m] = drumFace(s > 0 ? 3 : 1, 0.2 + n * 0.3)
      prints.face(k, at3(c, 2.4), F(Math.sin(m), Math.cos(m)), 1.6, 2.4)
    })
    const [rc, rm] = drumFace(s > 0 ? 4 : 0, s > 0 ? 0.35 : 0.65)
    prints.face('sanitarios', at3(rc, 3.3), F(Math.sin(rm), Math.cos(rm)), 2.4, 0.6)
    for (const o of [-1.1, 1.1]) {
      const R: V2 = [Math.cos(rm), -Math.sin(rm)]
      const q: V2 = [rc[0] + R[0] * o, rc[1] + R[1] * o]
      block(grid, PAPER.steel, q[0], FLOOR_Y, q[1], [1.1, 2.3, 0.08], [Math.sin(rm), Math.cos(rm)])
    }
    glow.face('salida', Q(s * (LOBBY_U + 0.2), 4.5, 91), F(s, 0), 1.5, 0.56)
  }
}

// ── the ceilings ──────────────────────────────────────────────────────────────────────────────────────────────────

function ceilings(c: { hall: Sheet; stage: Sheet; lobby: Sheet; foyer: Sheet }) {
  const HALL = insideWalls([[-60, PROSC], [60, PROSC], ...chordLine(DRUM).reverse()])
  slab(c.hall, PAPER.hallCeil, HALL, HALL_TOP, HALL_TOP + 0.3)
  const room = STAGE_PLAN.filter(([, v]) => v <= PROSC + 1e-6)
  slab(c.stage, PAPER.stageBox, room, STAGE_TOP, STAGE_TOP + 0.3)
  slab(c.lobby, PAPER.ceilWhite, LOBBY, LOBBY_TOP, LOBBY_TOP + 0.3)
  slab(c.foyer, PAPER.ceilWhite, FOYER, FOYER_TOP, FOYER_TOP + 0.3)
  slab(c.foyer, PAPER.ceilWhite, FOYER.map(([u, v]): V2 => [-u, v]).reverse(), FOYER_TOP, FOYER_TOP + 0.3)
}
