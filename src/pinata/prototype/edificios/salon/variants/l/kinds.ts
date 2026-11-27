// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano, variant L: the per-kind styling, in Horno 3 L's pattern (part →
// kind styler → papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic), after the Centro de las
// Artes' L and the Papalote's (copied, not imported). No decal lies flush on a wall: every wall is cut into cells by its
// openings (`wallFace`), and each cell takes its own paper (brick, the plinth, a window on the glass sheet in the glass
// role); the arched windows' heads are fans cut into the same plane.
//   halls      the vaulted blocks drawn face by face: their walls (the north wings' strip windows, the east wing's arched
//              windows), their gables (the Mitras profile, the hall's segment) and their vaults in the brick laid down
//              the curve; the hall's barrel in long strips with fourteen lighter ribs standing proud across it (w04)
//   boxes      the brick blocks with their plinth, their flat roofs' pale render inside a brick coping; the portal's
//              deep segmental arch (spandrels and soffit between the piers, under the head) over its glass front, the
//              black canopy over the doors; the chimney with its dark cap; the seating terrace's white rows
//   canopies   the batting cages' grey corrugated roofs on dark posts, their nets a light print (see-through, fading to
//              a faint haze far off); the pergola's slats on two beams and posts, lean (each slat one flat card)
//   decks      the ground in layers: the forecourt's pale slabs and the round plaza's squares (its grey ones among the
//              pale, on the straight grid), then the forecourt's brick diamonds 4 cm over them on a second layer; the
//              roof garden inside the garden wing's coping
//   vessels    the pitcher in dark stone on his bed of grey stones (a ground patch); the mirador's brick drum and its
//              paved top
//   prints     the lettering "SALÓN DE LA FAMA / DEL BEISBOL MEXICANO" in black, crisp, 6 cm off the brick (w01); the
//              perforations of the west tower and of the tall block's canal wall, dark voids on a clear print 5 cm off
//              the brick, mipmapped, so far off they fade to a faint shade instead of shimmering
// Every face is tagged with its part's index and its role (a window in a brick wall is 'glass').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { hallSection, hallW } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Box, type Canopy, type Deck, type Hall, type Part, ROLES, type Role, type Sign, type Slope, type V2, type V3, type Vessel } from '../../../kit/parts'
import { type Sheet, add, cross, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { BED, PORTAL } from '../../blueprint'
import { E, type Frame, M, W } from '../../info'
import { INK, PAINT, type Paint } from './paint'

export interface Sheets {
  /** the house mosaic: the brick, the vaults, the flat roofs, the stone, the garden, the seats */
  paper: Sheet
  /** the steel on the straight grid: the cages' roofs and posts, the pergola, the black canopy, the chimney's cap */
  metal: Sheet
  /** the portal's glass and the windows (the kit's mirror paper: nothing modelled behind them) */
  glass: Sheet
  /** the ground's first layer: the forecourt's slabs, the pitcher's stone bed */
  ground: Sheet
  /** the ground's first layer on the straight grid: the round plaza */
  plaza: Sheet
  /** the ground's second layer: the forecourt's brick diamonds */
  inlay: Sheet
  /** meshes with their own material (the prints, the nets) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

// ── frames ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the run a part stands in (info W, M, E): its tile grid is squared to it */
function frameOf(p: Part): Frame {
  if (/^(ala-norte-m|mitras)/.test(p.id)) return M
  if (/^(plaza-circular|pergola|torre|boveda|jaula|nave|ala-norte$|gradas)/.test(p.id)) return W
  return E
}
const yawOf = (p: Part) => (p.kind === 'box' && p.id === 'ala-letrero' ? (p.yaw ?? 0) : frameOf(p).yaw)

// ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────

const UP: V3 = [0, 1, 0]

/** a geometry's triangles (it's disposed) */
function trisOf(g: THREE.BufferGeometry): [V3, V3, V3][] {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  const out: [V3, V3, V3][] = []
  for (let i = 0; i + 2 < p.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3])
  if (n !== g) n.dispose()
  g.dispose()
  return out
}

/** a part's pieces laid triangle by triangle, each on the sheet and in the paper `pick` gives for its normal (null:
 *  left out) */
function routed(p: Part, yaw: number, pick: (n: V3) => [Sheet, Paint] | null) {
  for (const piece of piecesOf(p)) {
    for (const [a, b, c] of trisOf(piece.geometry)) {
      const n = cross(sub(b, a), sub(c, a))
      const l = len(n)
      if (l < 1e-9) continue
      const got = pick(mul(n, 1 / l))
      if (!got) continue
      got[0].use(got[1], yaw).tri(a, b, c)
    }
  }
}
/** a whole part in one paper, without its faces lying on the ground */
const laid = (sheet: Sheet, p: Part, paint: Paint, yaw: number) => routed(p, yaw, (n) => (n[1] < -0.9 ? null : [sheet, paint]))

/** a convex polygon (in (s, y)) cut by another convex one (the clip region): Sutherland–Hodgman */
function clipConvex(poly: V2[], region: V2[]): V2[] {
  let area = 0
  for (let i = 0; i < region.length; i++) {
    const [x0, y0] = region[i]!
    const [x1, y1] = region[(i + 1) % region.length]!
    area += x0 * y1 - x1 * y0
  }
  const r = area < 0 ? [...region].reverse() : region
  let out = poly
  for (let i = 0; i < r.length && out.length; i++) {
    const [ax, ay] = r[i]!
    const [bx, by] = r[(i + 1) % r.length]!
    const side = ([x, y]: V2) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    const next: V2[] = []
    for (let k = 0; k < out.length; k++) {
      const p = out[k]!
      const q = out[(k + 1) % out.length]!
      const sp = side(p)
      const sq = side(q)
      if (sp >= -1e-9) next.push(p)
      if ((sp >= -1e-9) !== (sq >= -1e-9)) {
        const t = sp / (sp - sq)
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
    out = next
  }
  return out
}

// ── walls: cells by their openings ───────────────────────────────────────────────────────────────────────────────

/** an opening in a wall, in the wall's own (s along it, y up): its paper (glass on the glass sheet), and an arched head
 *  over the rect (`arch`: the rect is the head's zone, a half disc in `paint`, the wall's paper in its corners) */
interface Opening { s0: number; s1: number; y0: number; y1: number; paint: Paint; glass?: boolean; head?: 'arch' }

/** the plinth course's height */
const PLINTH = 0.6
/** the arches' facets a quarter */
const ARC = 6

/**
 * A flat convex wall (poly in (s, y), mapped into the world by F, facing `out`) in `base` paper, cut into cells along
 * every opening's edges: each cell takes the first opening it lies in (or the plinth under PLINTH, on a wall standing
 * on the ground), and each row's run of cells in one paper is laid as one face; the heads' zones are laid as fans.
 */
function wallFace(s: Sheets, poly: V2[], F: (a: number, y: number) => V3, out: V3, openings: Opening[], yaw: number, base: Paint = PAINT.brick, plinth = true) {
  const sMin = Math.min(...poly.map((q) => q[0]))
  const sMax = Math.max(...poly.map((q) => q[0]))
  const yMin = Math.min(...poly.map((q) => q[1]))
  const yMax = Math.max(...poly.map((q) => q[1]))
  const inRange = (v: number, a: number, b: number) => v > a + 1e-6 && v < b - 1e-6
  const xs = [...new Set([sMin, sMax, ...openings.flatMap((o) => [o.s0, o.s1]).filter((v) => inRange(v, sMin, sMax))])].sort((a, b) => a - b)
  const cuts = [...openings.flatMap((o) => [o.y0, o.y1]), ...(plinth ? [PLINTH] : [])].filter((v) => inRange(v, yMin, yMax))
  const ys = [...new Set([yMin, yMax, ...cuts])].sort((a, b) => a - b)
  const face = (pts: V2[], paint: Paint, glass: boolean) => {
    const piece = clipConvex(pts, poly)
    if (piece.length < 3) return
    const sheet = glass ? s.glass : s.paper
    if (glass) sheet.role('glass')
    sheet.use(paint, yaw).face(piece.map(([a, y]) => F(a, y)), out)
  }
  for (let j = 0; j + 1 < ys.length; j++) {
    const [y0, y1] = [ys[j]!, ys[j + 1]!]
    const cells: ({ s0: number; s1: number; paint: Paint; glass: boolean } | null)[] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const [s0, s1] = [xs[i]!, xs[i + 1]!]
      const cs = (s0 + s1) / 2
      const cy = (y0 + y1) / 2
      const o = openings.find((q) => cs > q.s0 && cs < q.s1 && cy > q.y0 && cy < q.y1)
      cells.push(o?.head ? null : { s0, s1, paint: o ? o.paint : plinth && cy < PLINTH ? PAINT.plinth : base, glass: !!o?.glass })
    }
    for (let i = 0; i < cells.length; ) {
      const c = cells[i]
      if (!c) {
        i++
        continue
      }
      let k = i + 1
      while (k < cells.length && cells[k] && cells[k]!.paint === c.paint && cells[k]!.glass === c.glass) k++
      face([[c.s0, y0], [cells[k - 1]!.s1, y0], [cells[k - 1]!.s1, y1], [c.s0, y1]], c.paint, c.glass)
      i = k
    }
  }
  for (const o of openings) if (o.head) head(s, o, F, out, base, yaw)
}

/** an arch's head: fans in its zone, the opening's paper inside the curve, the wall's in the corners */
function head(s: Sheets, o: Opening, F: (a: number, y: number) => V3, out: V3, base: Paint, yaw: number) {
  const R = (o.s1 - o.s0) / 2
  const cx = (o.s0 + o.s1) / 2
  const cy = o.y0
  const inner = o.glass ? s.glass : s.paper
  const at = (t: number): V2 => [cx + R * Math.cos(t), cy + Math.min(R, o.y1 - o.y0) * Math.sin(t)]
  const quarters: [number, number, V2][] = [[Math.PI / 2, Math.PI, [o.s0, o.y1]], [0, Math.PI / 2, [o.s1, o.y1]]]
  for (const [t0, t1, corner] of quarters) {
    for (let k = 0; k < ARC; k++) {
      const a = at(t0 + ((t1 - t0) * k) / ARC)
      const b = at(t0 + ((t1 - t0) * (k + 1)) / ARC)
      if (o.glass) inner.role('glass')
      inner.use(o.paint, yaw).face([F(cx, cy), F(...a), F(...b)], out)
      s.paper.use(base, yaw).face([F(...corner), F(...a), F(...b)], out)
    }
  }
}

const win = (c: number, w: number, y0: number, y1: number, paint: Paint = PAINT.window): Opening => ({ s0: c - w / 2, s1: c + w / 2, y0, y1, paint, glass: true })
/** an arched window: its rect and, over it, its round head (`rise` tall, at most half its width) */
const archWin = (c: number, w: number, y0: number, y1: number, rise = w / 2): Opening[] => [
  win(c, w, y0, y1, PAINT.arched),
  { s0: c - w / 2, s1: c + w / 2, y0: y1, y1: y1 + rise, paint: PAINT.arched, glass: true, head: 'arch' },
]

// ── the prints: lettering, perforations, nets ─────────────────────────────────────────────────────────────────────

/** a quad print: corners bottom-left, bottom-right, top-right, top-left as seen from the front, uv 0…1 (or scaled) */
function quad(cs: [V3, V3, V3, V3], uv: [number, number] = [1, 1]) {
  const g = new THREE.BufferGeometry()
  const [a, b, c, d] = cs
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
  const [u, v] = uv
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2))
  g.computeVertexNormals()
  return g
}

/** a canvas as a crisp, mipmapped texture */
function canvasTexture(cv: HTMLCanvasElement, repeat = false) {
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** a small seeded random */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** the lettering, two lines, the second set in a little (w01, w06): black letters alone on a clear face */
function letteringTexture(lines: string[], size: [number, number], px = 160) {
  const W_ = Math.round(size[0] * px)
  const H = Math.round(size[1] * px)
  const cv = document.createElement('canvas')
  cv.width = W_
  cv.height = H
  const g = cv.getContext('2d')!
  const indent = W_ * 0.07
  let fs = H * 0.44
  const font = (f: number) => `600 ${f}px "Avenir Next", "Century Gothic", Futura, "Gill Sans", "Helvetica Neue", Arial, sans-serif`
  g.font = font(fs)
  const widest = () => Math.max(...lines.map((l, k) => g.measureText(l).width + (k ? indent : 0)))
  while (widest() > W_ * 0.97 && fs > 10) g.font = font((fs *= 0.96))
  g.fillStyle = INK.letters
  g.textBaseline = 'alphabetic'
  const x0 = (W_ - widest()) / 2
  lines.forEach((l, k) => g.fillText(l, x0 + (k ? indent : 0), H * (0.44 + k * 0.48)))
  return canvasTexture(cv)
}

/** the perforations (w02, w04, w05): dark half-brick voids in courses, scattered, thicker toward `dense` (0 the
 *  bottom, 1 the top) */
function voidsTexture(size: [number, number], seed: number, dense: (u: number, v: number) => number, px = 40) {
  const W_ = Math.round(size[0] * px)
  const H = Math.round(size[1] * px)
  const cv = document.createElement('canvas')
  cv.width = W_
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = INK.voids
  const r = rng(seed)
  const [hw, hh, row, col] = [0.34, 0.14, 0.52, 0.62]
  for (let y = row; y < size[1] - row * 0.6; y += row) {
    const slide = (Math.round(y / row) % 2) * col * 0.5
    for (let x = col * 0.6 + slide; x < size[0] - col * 0.6; x += col) {
      if (r() > dense(x / size[0], y / size[1])) continue
      g.fillRect((x - hw / 2) * px, H - (y + hh / 2) * px, hw * px, hh * px)
    }
  }
  return canvasTexture(cv)
}

/** the nets' mesh: a fine dark square mesh, a 1 m tile of 7 × 7 cells */
let netMap: THREE.Texture | null = null
function netTexture() {
  if (netMap) return netMap
  const cv = document.createElement('canvas')
  cv.width = cv.height = 112
  const g = cv.getContext('2d')!
  g.strokeStyle = INK.net
  g.globalAlpha = 0.75
  g.lineWidth = 2
  for (let k = 0; k < 7; k++) {
    const q = k * 16 + 1
    g.beginPath()
    g.moveTo(q, 0)
    g.lineTo(q, 112)
    g.moveTo(0, q)
    g.lineTo(112, q)
    g.stroke()
  }
  netMap = canvasTexture(cv, true)
  return netMap
}

/** a print's material: pulled toward the camera in depth (it stands a few cm off the brick); `cut` cuts the letters
 *  out (crisp), else it blends (the voids and the nets fade with their mipmaps far off, instead of shimmering) */
function printMaterial(map: THREE.Texture, cut: boolean, double = false) {
  return new THREE.MeshStandardMaterial({
    map, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
    ...(cut ? { transparent: true, alphaTest: 0.35 } : { transparent: true, depthWrite: false }),
  })
}

/** a perforation print on a wall face: (s0…s1, y0…y1) of the face F (s left → right seen from the front), 5 cm off */
function voids(s: Sheets, F: (a: number, y: number) => V3, out: V3, rect: [number, number, number, number], seed: number, dense: (u: number, v: number) => number) {
  const [s0, s1, y0, y1] = rect
  const o = mul(norm(out), 0.05)
  const cs = [F(s0, y0), F(s1, y0), F(s1, y1), F(s0, y1)].map((q) => add(q, o)) as [V3, V3, V3, V3]
  s.extra.push({ geometry: quad(cs), material: printMaterial(voidsTexture([s1 - s0, y1 - y0], seed, dense), false) })
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type Side = '+x' | '-x' | '+z' | '-z'
/** a box's side: F(s, y) on it (s left → right seen from outside, y up from the box's foot), its facing, its half width */
interface Face { F: (s: number, y: number) => V3; out: V3; half: number }

function boxSides(p: Box): Record<Side, Face> {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, , sz] = p.size
  const at = (a: V3, ka: number, b: V3, kb: number, y: number): V3 => [p.at[0] + a[0] * ka + b[0] * kb, p.at[1] + y, p.at[2] + a[2] * ka + b[2] * kb]
  return {
    '+x': { F: (s, y) => at(ex, sx / 2, ez, -s, y), out: ex, half: sz / 2 },
    '-x': { F: (s, y) => at(ex, -sx / 2, ez, s, y), out: mul(ex, -1), half: sz / 2 },
    '+z': { F: (s, y) => at(ez, sz / 2, ex, s, y), out: ez, half: sx / 2 },
    '-z': { F: (s, y) => at(ez, -sz / 2, ex, -s, y), out: mul(ez, -1), half: sx / 2 },
  }
}

interface BoxLook {
  base?: Paint
  /** openings per side */
  openings?: Partial<Record<Side, Opening[]>>
  /** sides left out (buried against another block) */
  skip?: Side[]
  /** the top: a flat roof's paper inside a coping `ring` wide (null: the coping ring alone, the middle covered;
   *  'none': no top) */
  top?: Paint | null | 'none'
  ring?: number
  /** the underside drawn (the portal's head over the arch) */
  under?: Paint
}

function boxStyled(s: Sheets, p: Box, look: BoxLook) {
  const yaw = yawOf(p)
  const base = look.base ?? PAINT.brick
  const sides = boxSides(p)
  const h = p.size[1]
  const plinth = p.at[1] < 0.01 && base === PAINT.brick
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) {
    if (look.skip?.includes(side)) continue
    const f = sides[side]
    wallFace(s, [[-f.half, 0], [f.half, 0], [f.half, h], [-f.half, h]], f.F, f.out, look.openings?.[side] ?? [], yaw, base, plinth)
  }
  // the top: the coping ring, the flat roof inside it
  const top = look.top === undefined ? PAINT.roofFlat : look.top
  const yawB = p.yaw ?? 0
  const ex: V3 = [Math.cos(yawB), 0, -Math.sin(yawB)]
  const ez: V3 = [Math.sin(yawB), 0, Math.cos(yawB)]
  const [sx, , sz] = p.size
  const c = (i: number, j: number, y: number): V3 => [p.at[0] + ex[0] * i + ez[0] * j, p.at[1] + y, p.at[2] + ex[2] * i + ez[2] * j]
  const rect = (a: number, b: number, y: number): V3[] => [c(-a, -b, y), c(a, -b, y), c(a, b, y), c(-a, b, y)]
  if (top !== 'none') {
    const ring = Math.min(look.ring ?? 0.35, sx / 2 - 0.05, sz / 2 - 0.05)
    const O = rect(sx / 2, sz / 2, h)
    const I = rect(sx / 2 - ring, sz / 2 - ring, h)
    if (ring > 0.01) {
      s.paper.use(PAINT.coping, yaw)
      for (let k = 0; k < 4; k++) s.paper.face([O[k]!, O[(k + 1) % 4]!, I[(k + 1) % 4]!, I[k]!], UP)
    }
    if (top) s.paper.use(top, yaw).face(I, UP)
  }
  if (look.under) s.paper.use(look.under, yaw).face(rect(sx / 2, sz / 2, 0), [0, -1, 0])
}

/** the portal's deep segmental arch (w01, w06): nearly the block's whole width between its thin piers, under the head
 *  (15.4 m), springing at `spring` from the piers (w01: a flat segment, 2 m of rise over 15.8 m); its spandrels on the
 *  front (the head's +x side, facing up the forecourt), its soffit running back to 10 cm short of the glass front */
const ARCH = { spring: 13.4, n: 10, deep: PORTAL.u1 - PORTAL.glass - 0.2 }
/** the arch's curve (s across from the axis → y), for an opening `half` wide under `crown` */
function archCurve(half: number, crown: number) {
  const rise = crown - ARCH.spring
  const R = (half * half + rise * rise) / (2 * rise)
  const yc = crown - R
  return { R, yc, a: Math.asin(half / R), at: (u: number) => yc + Math.sqrt(R * R - u * u) }
}
function portalArch(s: Sheets, head: Box) {
  const yaw = yawOf(head)
  const crown = head.at[1]
  const half = head.size[2] / 2
  const { R, yc, a } = archCurve(half, crown)
  const front = boxSides(head)['+x']
  // a point on the arch's front plane (s across from the axis, y up from the ground), `back` metres behind it
  const F = (u: number, y: number, back = 0) => add(front.F(u, y - crown), mul(front.out, -back))
  const deep = ARCH.deep
  const pts: V2[] = Array.from({ length: ARCH.n + 1 }, (_, k) => {
    const t = -a + (2 * a * k) / ARCH.n
    return [R * Math.sin(t), yc + R * Math.cos(t)]
  })
  for (let k = 0; k < ARCH.n; k++) {
    const [p0, p1] = [pts[k]!, pts[k + 1]!]
    s.paper.use(PAINT.brick, yaw).face([F(p0[0], p0[1]), F(p1[0], p1[1]), F(p1[0], crown), F(p0[0], crown)], front.out)
    const mid: V2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
    s.paper.use(PAINT.soffit, yaw).face([F(p0[0], p0[1]), F(p1[0], p1[1]), F(p1[0], p1[1], deep), F(p0[0], p0[1], deep)], sub(F(0, yc), F(mid[0], mid[1])))
  }
}

/** the glass front (w01): it fills the opening up to the arch (the soffit hides its corners), facing up the forecourt:
 *  the doors' darker band at its foot under the black canopy, the tall panes over it, the strong mezzanine transom a
 *  little over half its height (the user's mark), lighter transoms over the canopy and near the top, black mullions
 *  standing 8 cm proud up to the arch (lean: one bar each) */
const GLASS = { doors: 3.8, transom: 7.6, lines: [4.5, 11.2], mullions: 6 }
function portalGlass(s: Sheets, p: Box) {
  const f = boxSides(p)['+x']
  const h = p.size[1]
  const yaw = yawOf(p)
  const D = GLASS.doors
  s.glass.role('glass').use(PAINT.doors, yaw).face([f.F(-f.half, 0), f.F(f.half, 0), f.F(f.half, D), f.F(-f.half, D)], f.out)
  s.glass.use(PAINT.portalGlass, yaw).face([f.F(-f.half, D), f.F(f.half, D), f.F(f.half, h), f.F(-f.half, h)], f.out)
  const o = f.out
  const out = (q: V3, d: number) => add(q, o, d)
  s.metal.role('steel').use(PAINT.dark, yaw)
  // the canopy over the doors, 0.5 m deep
  s.metal.bar(out(f.F(-f.half + 0.15, D + 0.15), 0.32), out(f.F(f.half - 0.15, D + 0.15), 0.32), 0.5, 0.3, o)
  // the mezzanine's transom, a deep dark band; the lighter transoms
  s.metal.bar(out(f.F(-f.half, GLASS.transom), 0.2), out(f.F(f.half, GLASS.transom), 0.2), 0.4, 0.5, o)
  for (const y of GLASS.lines) s.metal.bar(out(f.F(-f.half, y), 0.06), out(f.F(f.half, y), 0.06), 0.12, 0.14, o)
  // the mullions, from the canopy up to the arch's curve (the glass's own grid draws the panes between them)
  const curve = archCurve(f.half + 0.1, p.at[1] + h + 0.1)
  for (let k = 1; k <= GLASS.mullions; k++) {
    const sk = -f.half + (2 * f.half * k) / (GLASS.mullions + 1)
    s.metal.bar(out(f.F(sk, D + 0.3), 0.06), out(f.F(sk, curve.at(sk) - p.at[1] - 0.1), 0.06), 0.12, 0.12, o)
  }
  s.metal.role(p.role)
}

function box(s: Sheets, p: Box) {
  const id = p.id
  switch (true) {
    case id === 'torre-oeste': {
      boxStyled(s, p, {})
      // the perforations: thick over the west face's upper two thirds (w04), a looser scatter on the north (w05)
      const f = boxSides(p)
      const h = p.size[1]
      voids(s, f['-x'].F, f['-x'].out, [-f['-x'].half + 1, f['-x'].half - 1, 2.2, h - 0.8], 11, (u, v) => 0.08 + 0.34 * v * (0.65 + 0.35 * Math.sin(u * 9 + v * 5)))
      voids(s, f['-z'].F, f['-z'].out, [-f['-z'].half + 0.8, f['-z'].half - 0.8, 4, h - 1], 23, (_u, v) => 0.06 + 0.22 * v)
      return
    }
    case id === 'ala-norte':
      // the canal front's strip windows, ground floor and upper (w05)
      return boxStyled(s, p, {
        openings: { '-z': [...[-22, -13, -2, 9, 20].map((c) => win(c, 4.6, 1.2, 2.8)), ...[-17.5, -7, 14.5, 24].map((c) => win(c, 3.2, 4.7, 6.1))] },
        skip: ['-x', '+z'],
      })
    case id === 'ala-norte-m':
      return boxStyled(s, p, { openings: { '-z': [win(-4, 3.2, 1.2, 2.8), win(5, 3.2, 1.2, 2.8), win(0.5, 2.4, 4.6, 6.0)] } })
    case id === 'ala-jardin':
      // the strip windows on the canal side (w02), the roof garden inside its coping
      return boxStyled(s, p, { openings: { '-z': [...[-12.5, -4, 4.5, 13].map((c) => win(c, 4.6, 1.0, 2.8)), win(-8.3, 1.6, 0, 2.6, PAINT.dark)] }, top: null, ring: 0.4 })
    case id === 'gradas':
      return boxStyled(s, p, { base: PAINT.seats, top: PAINT.seats, ring: 0 })
    case id === 'chimenea': {
      boxStyled(s, p, { top: 'none' })
      // the dark steel cap (w01, w02)
      const [x, y, z] = p.at
      const h = p.size[1]
      s.metal.use(PAINT.dark, yawOf(p)).bar([x, y + h - 0.4, z], [x, y + h + 0.25, z], p.size[0] + 0.24, p.size[2] + 0.24, [Math.cos(p.yaw ?? 0), 0, -Math.sin(p.yaw ?? 0)])
      return
    }
    case id === 'portal-cabeza':
      // (its sides lie in the piers; its front over the arch and its west face show)
      boxStyled(s, p, { under: PAINT.soffit, skip: ['+z', '-z'] })
      return portalArch(s, p)
    case id === 'portal-cuerpo':
      // the lobby, between the piers, under the head, behind the glass: only its west wall shows, over the bays
      return boxStyled(s, p, { skip: ['+x', '+z', '-z'], top: 'none' })
    case id === 'portal-vidrio':
      return portalGlass(s, p)
    case id === 'portal-pilar-n':
      // the north pier: its inner face is the arch's north reveal, the lettered wall's plane run on under the arch,
      // a tall dark door in it 3 m in from the front (w01)
      return boxStyled(s, p, { top: PAINT.coping, openings: { '+z': [{ s0: p.size[0] / 2 - 3.7, s1: p.size[0] / 2 - 2.3, y0: 0, y1: 3.6, paint: PAINT.dark }] } })
    case id.startsWith('portal-pilar'):
      return boxStyled(s, p, { top: PAINT.coping })
    case id === 'ala-letrero':
      return boxStyled(s, p, {})
    default:
      // the south bays
      return boxStyled(s, p, {})
  }
}

// ── halls: the vaulted blocks ─────────────────────────────────────────────────────────────────────────────────────

interface HallLook {
  /** the vault's paper */
  roof: Paint
  /** openings on the long walls (+1: the section's +x side, the canal side for a block along its run) */
  wall?: (side: 1 | -1) => Opening[]
  /** openings on the gable ends (+1: the end at +length/2, east for a block along its run) */
  gable?: (end: 1 | -1) => Opening[]
  /** perforations on the +x long wall: its (s0, s1, y0, y1) */
  voids?: [number, number, number, number]
  /** ribs standing proud across the vault */
  ribs?: number
}

const LOOKS: Record<string, HallLook> = {
  nave: { roof: PAINT.barrel, ribs: 14 },
  'boveda-oeste': { roof: PAINT.vault },
  'mitras-1': { roof: PAINT.vault },
  // the tall block's canal wall: a scatter of perforations over two small windows (w02)
  'mitras-2': { roof: PAINT.vault, wall: (k) => (k > 0 ? [win(-3.5, 1.4, 3.0, 5.2), win(6.5, 1.4, 3.0, 5.2)] : []), voids: [-6.5, 4.5, 9.5, 15.5] },
  // the east wing, its vault rising east: its high east wall over the tip carries the big segmental arched window seen
  // over the lettered wall from the forecourt (w01, round 3), the canal gable a tall arched window under the high end
  // (w02); the south gable plain brick over the lettered wall (w01)
  'ala-este': { roof: PAINT.vault, wall: (k) => (k > 0 ? archWin(0, 10, 4.5, 10.5, 3) : []), gable: (e) => (e < 0 ? archWin(-8.2, 3.6, 3.5, 9.0, 1.8) : []) },
}

function hall(s: Sheets, p: Hall) {
  const look = LOOKS[p.id] ?? { roof: PAINT.vault }
  const yaw = yawOf(p)
  const sec = hallSection(p)
  const L = p.length / 2
  const dir = (x: number, y: number, z: number): V3 => sub(hallW(p, x, y, z), hallW(p, 0, 0, 0))
  for (let i = 0; i < sec.length; i++) {
    const [xa, ya] = sec[i]!
    const [xb, yb] = sec[(i + 1) % sec.length]!
    if (ya < 0.01 && yb < 0.01) continue
    if (Math.abs(xa - xb) < 1e-6) {
      // a wall
      const [y0, y1] = [Math.min(ya, yb), Math.max(ya, yb)]
      const k = Math.sign(xa) as 1 | -1
      // (s left → right seen from outside: along −z on the +x wall)
      const F = (a: number, y: number) => hallW(p, xa, y, -k * a)
      wallFace(s, [[-L, y0], [L, y0], [L, y1], [-L, y1]], F, dir(k, 0, 0), look.wall?.(k) ?? [], yaw)
      if (look.voids && k > 0) voids(s, F, dir(k, 0, 0), look.voids, 37, (u, v) => 0.1 + 0.22 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v))
      continue
    }
    // a facet of the vault, its outward normal from the section's winding (counter-clockwise)
    s.paper.use(look.roof, yaw).face([hallW(p, xa, ya, -L), hallW(p, xb, yb, -L), hallW(p, xb, yb, L), hallW(p, xa, ya, L)], dir(yb - ya, xa - xb, 0))
  }
  // the gables (the section, convex), cut at their windows
  for (const e of [-1, 1] as const) {
    const z = e * L
    const F = (x: number, y: number) => hallW(p, e * x, y, z)
    wallFace(s, sec.map(([x, y]): V2 => [e * x, y]), F, dir(0, 0, e), look.gable?.(e) ?? [], yaw)
  }
  if (look.ribs) ribs(s, p, look.ribs, yaw)
}

// ── slopes: the lawn berms ────────────────────────────────────────────────────────────────────────────────────────

/** a berm: its lawn, its kerbs dark steel edging (w01) */
const berm = (s: Sheets, p: Slope) => routed(p, yawOf(p), (n) => (n[1] < -0.9 ? null : n[1] > 0.5 ? [s.paper, PAINT.lawn] : [s.metal, PAINT.dark]))

/** the hall's ribs: `n` arches across the barrel, RIB wide, standing RIB_OUT proud of it (sunk 5 cm into it), each
 *  through every other point of the section's arc (so its chords stay clear of the barrel's facets) */
const RIB = 0.4
const RIB_OUT = 0.32
function ribs(s: Sheets, p: Hall, n: number, yaw: number) {
  const sec = hallSection(p)
  const arc = sec.slice(2)
  const half = p.width / 2
  const rise = p.ridge - p.eaves
  const R = (half * half + rise * rise) / (2 * rise)
  const yc = p.ridge - R
  const pts = arc.filter((_, k) => k % 2 === 0)
  const off = (q: V2, d: number): V2 => {
    const l = Math.hypot(q[0], q[1] - yc)
    return [q[0] + (q[0] / l) * d, q[1] + ((q[1] - yc) / l) * d]
  }
  const dir = (x: number, y: number, z: number): V3 => sub(hallW(p, x, y, z), hallW(p, 0, 0, 0))
  s.paper.use(PAINT.rib, yaw)
  for (let r = 0; r < n; r++) {
    const z = -p.length / 2 + ((r + 1) * p.length) / (n + 1)
    const [z0, z1] = [z - RIB / 2, z + RIB / 2]
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k]!, pts[k + 1]!]
      const [ao, bo, ai, bi] = [off(a, RIB_OUT), off(b, RIB_OUT), off(a, -0.05), off(b, -0.05)]
      const m = off([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1)
      s.paper.face([hallW(p, ao[0], ao[1], z0), hallW(p, bo[0], bo[1], z0), hallW(p, bo[0], bo[1], z1), hallW(p, ao[0], ao[1], z1)], dir(m[0], m[1] - yc, 0))
      for (const [zz, e] of [[z0, -1], [z1, 1]] as const) s.paper.face([hallW(p, ai[0], ai[1], zz), hallW(p, bi[0], bi[1], zz), hallW(p, bo[0], bo[1], zz), hallW(p, ao[0], ao[1], zz)], dir(0, 0, e))
    }
  }
}

// ── canopies: the cages, the pergola ──────────────────────────────────────────────────────────────────────────────

/** posts: a square bar from the ground up to y */
const post = (s: Sheets, q: V3, y: number, w: number, yaw: number) => s.metal.use(PAINT.post, yaw).bar([q[0], 0, q[2]], [q[0], y, q[2]], w, w, [Math.cos(yaw), 0, -Math.sin(yaw)])

/** a batting cage: its grey corrugated roof on six dark posts, the nets hung round it (a light print) */
function cage(s: Sheets, p: Canopy) {
  const yaw = yawOf(p)
  const cs = [...p.corners]
  const down: V3 = [0, -p.thick, 0]
  const bot = cs.map((c) => add(c, down))
  const mid = mul(cs.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 0.25)
  s.metal.use(PAINT.cage, yaw).face(cs, UP)
  s.metal.use(PAINT.post, yaw)
  for (let k = 0; k < 4; k++) {
    const e = mul(add(cs[k]!, cs[(k + 1) % 4]!), 0.5)
    s.metal.face([cs[k]!, cs[(k + 1) % 4]!, bot[(k + 1) % 4]!, bot[k]!], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
  s.metal.face(bot, [0, -1, 0])
  // the posts at the corners and halfway along the long sides (corners 0→1 and 3→2 run along the run), set in 15 cm
  const top = cs[0]![1] - p.thick
  const inset = (q: V3) => lerp(q, mid, 0.15 / len(sub(q, mid)))
  for (const q of [cs[0]!, cs[1]!, cs[2]!, cs[3]!, lerp(cs[0]!, cs[1]!, 0.5), lerp(cs[3]!, cs[2]!, 0.5)]) post(s, inset(q), top, 0.16, yaw)
  // the nets: a panel down each side, from the roof's underside to the ground, 30 cm inside the edge
  const net = netTexture()
  const pos: number[] = []
  const uv: number[] = []
  const inn = bot.map((q) => lerp(q, mid, 0.3 / len(sub(q, mid))))
  for (let k = 0; k < 4; k++) {
    const [a, b] = [inn[k]!, inn[(k + 1) % 4]!]
    const l = len(sub(b, a))
    const ag: V3 = [a[0], 0.02, a[2]]
    const bg: V3 = [b[0], 0.02, b[2]]
    const hgt = a[1] - 0.02
    pos.push(...ag, ...bg, ...b, ...ag, ...b, ...a)
    uv.push(0, 0, l, 0, l, hgt, 0, 0, l, hgt, 0, hgt)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  const material = printMaterial(net, false, true)
  material.polygonOffset = false
  s.extra.push({ geometry: g, material })
}

/** a ring of the pergola: two beams along its inner and outer chords on posts (at its first end; the last ring's at
 *  both, so no two posts stand in one place), slats across them standing on edge (fins, so they read from the plaza and
 *  from above), each one card running a little past the beams, through their tops */
const SLAT = { fin: 0.3, pitch: 0.42, over: 0.3, beam: 0.22 }
function pergola(s: Sheets, p: Canopy) {
  const yaw = yawOf(p)
  const [c0, c1, c2, c3] = p.corners
  const y = c0[1]
  const by = y - SLAT.beam / 2 - 0.06
  const at = (q: V3, yy: number): V3 => [q[0], yy, q[2]]
  s.metal.use(PAINT.post, yaw)
  for (const [a, b] of [[c0, c3], [c1, c2]] as const) s.metal.bar(at(a, by), at(b, by), SLAT.beam, SLAT.beam)
  const ends = p.id === 'pergola-anillo-4' ? [c0, c1, c2, c3] : [c0, c1]
  for (const q of ends) post(s, q, by - SLAT.beam / 2, 0.2, yaw)
  const n = Math.max(4, Math.round(len(sub(c3, c0)) / SLAT.pitch))
  s.metal.use(PAINT.slat, yaw)
  for (let k = 0; k <= n; k++) {
    const a = at(lerp(c0, c3, k / n), y)
    const b = at(lerp(c1, c2, k / n), y)
    const along = norm(sub(b, a))
    const [A, B] = [add(a, along, -SLAT.over), add(b, along, SLAT.over)]
    const drop: V3 = [0, -SLAT.fin, 0]
    s.metal.face([add(A, drop), add(B, drop), B, A], cross(along, UP))
  }
}

// ── the ground ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the forecourt's brick diamonds (w01): a checker of big diamonds DIAMOND across on the portal's axis, the brick ones
 *  meeting at their points, LIFT over the slabs on the second layer, clipped to the forecourt */
const DIAMOND = 5
const LIFT = 0.04

/** a polygon cut by a triangle (both counter-clockwise or not; Sutherland–Hodgman) */
const clipTri = (poly: V2[], tri: V2[]) => clipConvex(poly, tri)

function diamonds(s: Sheets, p: Deck) {
  const toE = ([x, z]: V2): V2 => [x * E.u[0] + z * E.u[1], x * E.v[0] + z * E.v[1]]
  const poly = p.outline.map(toE)
  const ix = THREE.ShapeUtils.triangulateShape(poly.map(([a, b]) => new THREE.Vector2(a, b)), [])
  const tris = ix.map(([a, b, c]) => [poly[a!]!, poly[b!]!, poly[c!]!])
  const lo = [Math.min(...poly.map((q) => q[0])), Math.min(...poly.map((q) => q[1]))]
  const hi = [Math.max(...poly.map((q) => q[0])), Math.max(...poly.map((q) => q[1]))]
  const y = p.y + LIFT
  const h = DIAMOND / 2
  // centred on the portal's axis (v at the opening's middle), the first column's points on its front
  const axis = (PORTAL.v0 + PORTAL.v1) / 2
  s.inlay.use(PAINT.diamond, E.yaw + Math.PI / 4)
  for (let i = Math.floor((lo[0]! - PORTAL.u1) / DIAMOND) - 1; i <= Math.ceil((hi[0]! - PORTAL.u1) / DIAMOND) + 1; i++) {
    for (let j = Math.floor((lo[1]! - axis) / DIAMOND) - 1; j <= Math.ceil((hi[1]! - axis) / DIAMOND) + 1; j++) {
      // every other square of the turned grid: the brick diamonds meet the concrete ones at their points
      const cu = PORTAL.u1 + i * DIAMOND
      const cv = axis + j * DIAMOND
      const d: V2[] = [[cu, cv - h], [cu + h, cv], [cu, cv + h], [cu - h, cv]]
      for (const t of tris) {
        const piece = clipTri(d, t)
        if (piece.length < 3) continue
        s.inlay.face(piece.map(([u, v]) => E.at3(u, y, v)), UP)
      }
    }
  }
}

function deck(s: Sheets, p: Deck) {
  const yaw = yawOf(p)
  if (p.id === 'plaza-circular') return routed(p, yaw, (n) => (n[1] < -0.9 ? null : n[1] > 0.9 ? [s.plaza, PAINT.plaza] : [s.ground, PAINT.concrete]))
  if (p.id === 'jardin-azotea') return routed(p, yaw, (n) => (n[1] < -0.9 ? null : n[1] > 0.9 ? [s.paper, PAINT.green] : [s.paper, PAINT.coping]))
  routed(p, yaw, (n) => (n[1] < -0.9 ? null : [s.ground, PAINT.concrete]))
  if (p.id === 'plaza-diamante') diamonds(s, p)
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

function vessel(s: Sheets, p: Vessel) {
  const yaw = yawOf(p)
  if (p.id === 'estatua-pitcher') {
    laid(s.paper, p, PAINT.stone, yaw)
    // his bed (the blueprint's BED, under the arch and out along the walk), 5 cm over the ground
    for (const q of BED) s.ground.use(PAINT.gravel, yaw).face(q.map(([u, v]) => E.at3(u, 0.05, v)), UP)
    return
  }
  // the mirador: its brick drum and its paved top
  routed(p, yaw, (n) => (n[1] < -0.9 ? null : n[1] > 0.9 ? [s.paper, PAINT.terrace] : [s.paper, PAINT.brick]))
}

// ── prints ────────────────────────────────────────────────────────────────────────────────────────────────────────

function sign(s: Sheets, p: Sign) {
  // "SALÓN DE LA FAMA / DEL BEISBOL MEXICANO": black letters alone on the brick, 6 cm off it
  const lines = p.text.includes(' DEL ') ? [p.text.slice(0, p.text.indexOf(' DEL ')), p.text.slice(p.text.indexOf(' DEL ') + 1)] : [p.text]
  const geometry = new THREE.PlaneGeometry(p.size[0], p.size[1]).translate(0, 0, 0.06).rotateY(p.yaw).translate(...p.at)
  s.extra.push({ geometry, material: printMaterial(letteringTexture(lines, p.size), true) })
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'hall':
      return hall(s, p)
    case 'box':
      return box(s, p)
    case 'canopy':
      return p.id.startsWith('pergola') ? pergola(s, p) : cage(s, p)
    case 'deck':
      return deck(s, p)
    case 'vessel':
      return vessel(s, p)
    case 'sign':
      return sign(s, p)
    case 'slope':
      return berm(s, p)
    default:
      return laid(s.paper, p, PAINT.brick, yawOf(p))
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.metal, s.glass, s.ground, s.plaza, s.inlay]) sh.tag(index, p.role as Role)
  const extras = s.extra.length
  style(s, p)
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
