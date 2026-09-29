// PROTOTYPE — the Auditorio Banamex, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler → papers
// → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic, sign). Every part takes the massing's own
// geometry, and each triangle chooses its paper by which way it faces (`routed`), so one piece carries several papers
// without a decal laid over it (nothing sits coplanar): the fan's outer wall its horizontal ribs, its skirt, drum and
// roof their own; the fins' and the side walls' leaning edges louvres; the entrance's leaning sides louvres, its canopy's
// underside a white soffit; the stage house's frieze its slats. The wings are the kit's quarter barrels, corrugated
// across. The signs are crisp prints: the logos and L1/L2 as letters alone, 6 cm off their walls. Every face is tagged
// for the landmark effects with its part's index and its role; the entrance glass is 'glass', so it glows at night.
import type * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { vaultPieces } from '../../../kit/massing'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Part, ROLES, type Role, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, dot, mul, norm, sub } from '../../../kit/sheet'
import { signFace } from '../../../kit/sign'
import { AXIS, dirOf, yawZ } from '../../info'
import { INK, PAINT } from './paint'

export interface Sheets {
  /** the sails and their posts, in the house mosaic */
  paper: Sheet
  /** the building on the kit's straight grid (the staggered rows made its sheet metal and smooth cast concrete read as
   *  stone, u02): the fan's cladding, the wings' corrugation, the fins' and the side walls' concrete and louvres, the
   *  entrance's panels, the stage house and its frieze's slats */
  panels: Sheet
  /** the plaza and the beds; the terracotta bands laid on the paving (`inlay`): two layers, the inlay drawn with more
   *  polygon offset (../l.ts), since the park's depth steps are ~10 cm at 400 m and they lie 6 cm apart */
  ground: Sheet
  inlay: Sheet
  /** the entrance glass: glossy paper on a straight grid, its own mesh */
  glass: Sheet
  /** meshes with their own material (the printed signs) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the tiles squared to the fan's axis (the entrance and the stage house run along it) */
const YAW = yawZ(dirOf(AXIS))

/** a face's direction and middle, as the router sees it */
interface Tri { c: V3; n: V3 }

/** the papers laid on the grid sheet (the rest go on the mosaic's) */
const GRID = new Set<Paint>([PAINT.rimWall, PAINT.skirt, PAINT.drum, PAINT.roof, PAINT.shell, PAINT.fascia, PAINT.endWall, PAINT.entrance, PAINT.louvre, PAINT.soffit, PAINT.frieze, PAINT.concrete, PAINT.stage])
const sheetFor = (s: Sheets, paint: Paint) => (GRID.has(paint) ? s.panels : s.paper)

/** lay a geometry triangle by triangle, each in the paper `pick` chooses for it (with its tile yaw), in `role`, on the
 *  sheet its paper belongs to */
function routed(s: Sheets, g: THREE.BufferGeometry, role: Role, pick: (t: Tri) => [Paint, number]) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3]
    const nn = cross(sub(b, a), sub(c, a))
    if (Math.hypot(...nn) < 1e-9) continue
    const [paint, yaw] = pick({ c: mul(add(add(a, b), c), 1 / 3), n: norm(nn) })
    sheetFor(s, paint).role(role).use(paint, yaw).tri(a, b, c)
  }
  if (n !== g) n.dispose()
  g.dispose()
}

/** a hall's (or a vault's) local frame: across (x) and along (z) in the world, from its yaw */
const frame = (yaw: number) => ({ x: [Math.cos(yaw), 0, -Math.sin(yaw)] as V3, z: [Math.sin(yaw), 0, Math.cos(yaw)] as V3 })

// ── the fan ───────────────────────────────────────────────────────────────────────────────────────────────────────

function fan(s: Sheets, p: Extract<Part, { kind: 'vessel' }>) {
  const [wall, top] =
    p.id === 'rim' ? [PAINT.rimWall, PAINT.skirt] : p.id === 'drum' ? [PAINT.drum, PAINT.drum] : [PAINT.drum, PAINT.roof]
  for (const piece of piecesOf(p))
    routed(s, piece.geometry, piece.role, ({ c, n }) => {
      // out from the fan's centre: the curved walls face it, the flat ends don't
      const r = norm([c[0] - p.at[0], 0, c[2] - p.at[2]])
      if (n[1] > 0.3) return [top, YAW]
      if (dot(n, r) > 0.5) return [wall, YAW]
      return [p.id === 'roof' ? PAINT.drum : wall === PAINT.rimWall ? PAINT.skirt : wall, YAW]
    })
}

// ── halls: the fins, the side walls, the entrance and its canopy ─────────────────────────────────────────────────

function hall(s: Sheets, p: Extract<Part, { kind: 'hall' }>) {
  const f = frame(p.yaw)
  const [piece] = piecesOf(p)
  const g = piece!.geometry
  if (p.id.startsWith('fin-'))
    // the leaning outer edge (it faces in over the rim and down): louvres; the rest pale concrete panels, the tiles
    // squared to the fin's own face
    return routed(s, g, p.role, ({ n }) => [dot(n, f.x) < -0.5 ? PAINT.louvre : PAINT.concrete, p.yaw])
  if (p.id.startsWith('side-'))
    // the prow's end leaning out over the arch (it faces out along the side and down): louvres
    return routed(s, g, p.role, ({ n }) => [dot(n, f.x) > 0.4 && n[1] < -0.3 ? PAINT.louvre : PAINT.concrete, p.yaw])
  if (p.id === 'entrance-canopy')
    // the fascia's front and top in the entrance's panels, its underside the white soffit, its leaning sides louvred
    return routed(s, g, p.role, ({ n }) => [n[1] < -0.9 ? PAINT.soffit : Math.abs(dot(n, f.x)) > 0.7 ? PAINT.louvre : PAINT.entrance, p.yaw])
  // the entrance block: its leaning sides louvred
  routed(s, g, p.role, ({ n }) => [Math.abs(dot(n, f.x)) > 0.7 && Math.abs(n[1]) < 0.9 ? PAINT.louvre : PAINT.entrance, p.yaw])
}

// ── the wings ─────────────────────────────────────────────────────────────────────────────────────────────────────

const VAULT_SEGS = 40

function wing(s: Sheets, p: Extract<Part, { kind: 'vault' }>) {
  const [shell, trim, ends] = vaultPieces(p, VAULT_SEGS, false)
  // the corrugations run down the curve: tiles narrow along the wing, squared to it
  s.panels.role(p.role).use(PAINT.shell, p.yaw).geometry(shell!.geometry)
  s.panels.role('white').use(PAINT.fascia, p.yaw).geometry(trim!.geometry)
  // the walls under the arches: ribbed grey panels, not glass (u02: L2 and a door)
  s.panels.role('grey').use(PAINT.endWall, p.yaw).geometry(ends!.geometry)
  s.panels.role(p.role)
}

// ── blocks ────────────────────────────────────────────────────────────────────────────────────────────────────────

function box(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const [piece] = piecesOf(p)
  if (p.id === 'entrance-glass') {
    s.glass.role('glass').use(PAINT.glass, p.yaw ?? 0).geometry(piece!.geometry)
    s.glass.role(p.role)
    return
  }
  if (p.id === 'stage-frieze') return routed(s, piece!.geometry, p.role, ({ n }) => [Math.abs(n[1]) > 0.9 ? PAINT.fascia : PAINT.frieze, p.yaw ?? 0])
  s.panels.role(piece!.role).use(PAINT.stage, p.yaw ?? 0).geometry(piece!.geometry)
}

// ── the ground and the sails ──────────────────────────────────────────────────────────────────────────────────────

function deck(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  const [sheet, paint] = p.id.startsWith('band-') ? [s.inlay, PAINT.band] : p.id.startsWith('bed-') ? [s.ground, PAINT.green] : [s.ground, PAINT.paving]
  for (const piece of piecesOf(p)) sheet.role(piece.role).use(paint, YAW).geometry(piece.geometry)
  sheet.role(p.role)
}

function sail(s: Sheets, p: Extract<Part, { kind: 'canopy' }>) {
  piecesOf(p).forEach((piece, i) => s.paper.role(piece.role).use(i ? PAINT.post : PAINT.sail, YAW).geometry(piece.geometry))
  s.paper.role(p.role)
}

// ── signs ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  // letters alone on a clear face, 6 cm off the wall and pulled forward in depth (the kit's print): the logo's
  // metallic grey on the fins, L1 / L2 big and dark on the walls under the arches
  const logo = p.id.startsWith('logo-')
  s.extra.push(signFace({ text: p.text, size: p.size, at: p.at, yaw: p.yaw, out: 0.06, board: null, ink: logo ? INK.logo : INK.bay, line: null, logo: false, scale: logo ? 0.34 : 0.9 }))
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'vessel':
      return fan(s, p)
    case 'hall':
      return hall(s, p)
    case 'vault':
      return wing(s, p)
    case 'box':
      return box(s, p)
    case 'deck':
      return deck(s, p)
    case 'canopy':
      return sail(s, p)
    case 'sign':
      return sign(s, p)
    default:
      for (const piece of piecesOf(p)) s.paper.role(piece.role).use(PAINT.concrete, YAW).geometry(piece.geometry)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.panels, s.ground, s.inlay, s.glass]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
