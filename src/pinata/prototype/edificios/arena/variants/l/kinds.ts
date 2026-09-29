// PROTOTYPE — Arena Monterrey, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler → papers →
// one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic, sign). The kinds that carry the look are built
// here: the vault (the kit's shell, fascia and ribs in their papers; its glass ends laid again in bands of mirror
// paper, their edges on the soffit's own points), the drums as banded mirror glass under white caps, the compass
// rose's star and chequered rim laid 5 cm proud of its disc, and the signs: the letters on the glass printed alone on
// a clear face 6 cm off it, the boards (the entrance boards, the pylon's) as L's board and print. The plain kinds take
// the massing's own geometry and only choose papers. Every face is tagged for the landmark effects with its part's
// index and its role; the mirror glass is 'glass', so it glows at night.
import type * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { boxOBB, vaultArc, vaultGlass, vaultW } from '../../../kit/geometry'
import { piecesOf, vaultPieces } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Part, ROLES, SIGN_DEPTH, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, sub } from '../../../kit/sheet'
import { signFace } from '../../../kit/sign'
import { HALL_U } from '../../info'
import { MIRROR, PAINT } from './paint'

export interface Sheets {
  /** the building: the vault, its arches and ribs, the drums' caps, the Taquilla, the pylon, the boards */
  paper: Sheet
  /** the plazas, the lots and the strips; the rose's disc and the red bands laid on them (`inlay`), and the rose's
   *  star and rim laid on its disc (`decal`): three layers, each drawn with more polygon offset than the one under it
   *  (../l.ts), since the park's depth steps are ~10 cm at 400 m and these lie 5–10 cm apart */
  ground: Sheet
  inlay: Sheet
  decal: Sheet
  /** the mirror glass: glossy paper, its own mesh */
  mirror: Sheet
  /** meshes with their own material (the printed signs) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the tiles squared to the arena's frame (its rows run along the vault's axis and across it) */
const YAW = HALL_U
const TAU = Math.PI * 2

/** lay a massing piece list, painting piece i with papers[i] (the last repeats) */
function pieces(sheet: Sheet, p: Part, papers: Paint[]) {
  piecesOf(p).forEach((piece, i) => sheet.role(piece.role).use(papers[Math.min(i, papers.length - 1)]!, YAW).geometry(piece.geometry))
  sheet.role(p.role)
}

/** walls standing on a closed plan ring (x, z) from y0 to y1, cut into the mirror's bands, each face wound away from
 *  the ring's middle */
function mirrorWalls(sheet: Sheet, ring: V2[], y0: number, y1: number) {
  const n = ring.length
  const cx = ring.reduce((a, q) => a + q[0], 0) / n
  const cz = ring.reduce((a, q) => a + q[1], 0) / n
  let lo = y0
  for (const [top, paint] of MIRROR) {
    const hi = Math.min(top, y1)
    if (hi <= lo) continue
    sheet.use(paint, YAW)
    for (let i = 0; i < n; i++) {
      const [ax, az] = ring[i]!
      const [bx, bz] = ring[(i + 1) % n]!
      sheet.face([[ax, lo, az], [bx, lo, bz], [bx, hi, bz], [ax, hi, az]], [(ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz])
    }
    lo = hi
  }
}

// ── the vault ─────────────────────────────────────────────────────────────────────────────────────────────────────

const VAULT_SEGS = 56

function vault(s: Sheets, p: Extract<Part, { kind: 'vault' }>) {
  const [shell, trim, glass, ribs] = vaultPieces(p, VAULT_SEGS, true)
  s.paper.role(p.role).use(PAINT.shell, YAW).geometry(shell!.geometry)
  s.paper.role('white').use(PAINT.fascia, YAW).geometry(trim!.geometry)
  if (ribs) s.paper.role(p.role).use(PAINT.rib, YAW).geometry(ribs.geometry)
  glass!.geometry.dispose()
  // the glass ends again, in bands: the inner arch's right half from its foot to the crown (the soffit's own points, so
  // the glass meets it exactly), each band's outline cut from it at its heights, mirrored for the left half
  const half: V2[] = []
  for (let k = VAULT_SEGS; k >= VAULT_SEGS / 2; k--) half.push(vaultArc(p, k / VAULT_SEGS, true))
  const at = (y: number): V2 => {
    for (let i = 1; i < half.length; i++) {
      const [x0, y0] = half[i - 1]!
      const [x1, y1] = half[i]!
      if (y <= y1 + 1e-9) return [x0 + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1), y]
    }
    return half[half.length - 1]!
  }
  const crown = half[half.length - 1]![1]
  const zg = vaultGlass(p)
  s.mirror.role('glass')
  for (const e of [-1, 1]) {
    const along = sub(vaultW(p, 0, 0, e), vaultW(p, 0, 0, 0))
    let lo = 0
    for (const [top, paint] of MIRROR) {
      const hi = Math.min(top, crown)
      if (hi <= lo) continue
      const right: V2[] = [at(lo), ...half.filter(([, y]) => y > lo + 1e-6 && y < hi - 1e-6), at(hi)]
      const outline: V2[] = [...right, ...right.slice().reverse().map(([x, y]): V2 => [-x, y])]
      s.mirror.use(paint, YAW).face(outline.map(([x, y]) => vaultW(p, x, y, e * zg)), along)
      lo = hi
    }
  }
  s.mirror.role(p.role)
}
// ── the drums ─────────────────────────────────────────────────────────────────────────────────────────────────────

function drumBody(s: Sheets, p: Part) {
  s.mirror.role('glass')
  if (p.kind === 'box') {
    const o = boxOBB(p)
    const ring: V2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => {
      const q = add(add(o.c, o.ax[0], i! * o.h[0]), o.ax[2], k! * o.h[2])
      return [q[0], q[2]]
    })
    mirrorWalls(s.mirror, ring, p.at[1], p.at[1] + p.size[1])
  } else if (p.kind === 'vessel') {
    const r = p.profile[1]![0]
    const h = p.profile[2]![1]
    const ring: V2[] = Array.from({ length: 28 }, (_, k) => [p.at[0] + r * Math.cos((k / 28) * TAU), p.at[2] + r * Math.sin((k / 28) * TAU)])
    mirrorWalls(s.mirror, ring, p.at[1], p.at[1] + h)
  }
  s.mirror.role(p.role)
}

// ── the ground ────────────────────────────────────────────────────────────────────────────────────────────────────

/** how far the rose's star and rim stand proud of its disc (decals z-fight nearer than ~4 cm from afar) */
const PROUD = 0.05

function rose(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  pieces(s.inlay, p, [PAINT.roseBase])
  const n = p.outline.length
  const cx = p.outline.reduce((a, q) => a + q[0], 0) / n
  const cz = p.outline.reduce((a, q) => a + q[1], 0) / n
  const R = Math.max(...p.outline.map(([x, z]) => Math.hypot(x - cx, z - cz)))
  const y = p.y + PROUD
  const up: V3 = [0, 1, 0]
  const P = (r: number, a: number): V3 => [cx + r * Math.sin(a), y, cz - r * Math.cos(a)]
  // north on the rose is the world's north; the eight rays as kites, each split down its middle into a dark half and a
  // terracotta (the cardinals) or grey (the diagonals) half; their bases meet round a small cream heart
  const base = R * 0.14
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU
    const tip = P(k % 2 ? R * 0.62 : R * 0.9, a)
    const heart = P(0.35, a)
    s.decal.use(PAINT.roseDark, YAW).face([heart, P(base, a - TAU / 16), tip], up)
    s.decal.use(k % 2 ? PAINT.roseGrey : PAINT.roseRay, YAW).face([heart, tip, P(base, a + TAU / 16)], up)
  }
  // the chequered rim
  const r0 = R * 0.93
  const r1 = R * 0.985
  const segs = 48
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * TAU
    const a1 = ((k + 1) / segs) * TAU
    s.decal.use(k % 2 ? PAINT.rimDark : PAINT.rimLight, YAW).face([P(r0, a0), P(r1, a0), P(r1, a1), P(r0, a1)], up)
  }
}

function deck(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  if (p.id === 'rose') return rose(s, p)
  if (p.id.startsWith('paving-red')) return pieces(s.inlay, p, [PAINT.redPave])
  pieces(s.ground, p, [p.id.startsWith('lot') ? PAINT.asphalt : p.id.startsWith('strip') ? PAINT.green : PAINT.paving])
}

// ── signs ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the letters on the glass (no board): printed alone on a clear face */
const LETTERS = /^sign-(arena|taquilla)/

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  const [w, h] = p.size
  if (LETTERS.test(p.id)) {
    // white capitals over the mirror glass, underlined like the real letters; 6 cm off the glass and pulled forward in
    // depth, so they never z-fight it from afar
    const face = signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: 0.06, board: null, ink: '#f7f5ef', line: null, logo: false, underline: p.id.startsWith('sign-arena'), scale: 0.86 })
    // white even in the arch's shade, as the real letters read against the mirror
    const m = face.material as THREE.MeshStandardMaterial
    m.emissive.set('#ffffff')
    m.emissiveMap = m.map
    m.emissiveIntensity = 0.5
    s.extra.push(face)
    return
  }
  // a board: its back flush on the wall, the print 4 cm proud of its face
  const d = SIGN_DEPTH
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const fwd: V3 = [sn, 0, c]
  const side: V3 = [c, 0, -sn]
  const mid = add(p.at, fwd, d / 2)
  const pylon = p.id === 'pylon-logo'
  s.paper.use(pylon ? PAINT.black : PAINT.blue, YAW).bar(add(mid, side, -(w / 2 + 0.1)), add(mid, side, w / 2 + 0.1), d, h + 0.2, fwd)
  const print = pylon
    ? { board: '#1f2024', ink: '#f3efe6', line: '#c9a24a' }
    : { board: '#2f5fb3', ink: '#ffffff', line: null }
  s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: d + 0.04, logo: false, scale: pylon ? 0.34 : 0.4, ...print }))
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'vault':
      return vault(s, p)
    case 'box':
    case 'vessel':
      if (/^drum-..$|^drum-..-end$/.test(p.id)) return drumBody(s, p)
      return pieces(s.paper, p, [PAINT.white])
    case 'canopy':
      return pieces(s.paper, p, [PAINT.white, PAINT.post])
    case 'hall':
      return pieces(s.paper, p, [PAINT.black])
    case 'deck':
      return deck(s, p)
    case 'sign':
      return sign(s, p)
    default:
      return pieces(s.paper, p, [PAINT.white])
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.ground, s.inlay, s.decal, s.mirror]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
