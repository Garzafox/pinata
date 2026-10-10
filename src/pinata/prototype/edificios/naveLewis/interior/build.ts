// PROTOTYPE — Nave Lewis inside: the build. Every part of ./blueprint.ts laid in Horno 3 L's tile-mosaic paper (the kit's
// Sheet and mosaicMaterial, squared to the nave's frame as Nave Lewis A is) in ./paint.ts's papers, and round them what
// the walker never bumps: the roof's steel trusses and lamps, the banners, the papel picado, the overhead crane, the
// stands' fascias and goods, the chairs, the band's kit, the history panels' prints, the crowd. Merged per material:
//   paper, floor, inlay (its carpets and mat over the floor), glass (the wall bands and the clerestory, see-through),
//   prints (./prints.ts: one atlas), glow (the hot bar and the lamps' bulbs, unlit), people (../../interior/people.ts),
//   two ceilings (hidden from above), and what turns (the spin contract): the mill's flywheel, the lobby's sign drum and
//   its prints, the kids' piñata, the hand mill's crank.
import * as THREE from 'three'
import { peopleGeometry, peopleMaterial, type Person } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, Role, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { HALL_U, N, YAW_U } from '../info'
import * as B from './blueprint'
import { board, PAPER } from './paint'
import { FONT, Prints, fit } from './prints'

const FRAME = HALL_U
const { F, U_DIR, V_DIR, FACE } = B
const Q = (u: number, y: number, v: number) => N(u, y, v)
const UP: V3 = [0, 1, 0]
const TAU = Math.PI * 2
/** the roofwork's "ceiling": never reached, so it's never hidden; a ceiling mesh casts no sun shadow (the trusses'
 *  shadows striped the whole floor) */
const ROOFWORK = 1e6
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]

/** a seeded random */
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

// ── sheets and helpers ────────────────────────────────────────────────────────────────────────────────────────────

/** lays a geometry's triangles on a sheet (without its downward faces, `skipDown`: a slab's underside on the floor) */
function lay(sheet: Sheet, g: THREE.BufferGeometry, skipDown = false) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    const nm = b.clone().sub(a).cross(c.clone().sub(a))
    const l = nm.length()
    if (l < 1e-9) continue
    if (skipDown && nm.y / l < -0.9) continue
    sheet.tri(a.toArray() as V3, b.toArray() as V3, c.toArray() as V3)
  }
  if (n !== g) n.dispose()
  g.dispose()
}

/** a block on the plan rectangle u0…u1 × v0…v1 from y0 to y1 */
function blk(sh: Sheet, u0: number, v0: number, u1: number, v1: number, y0: number, y1: number) {
  const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2]
  sh.bar(Q(cu, y0, cv), Q(cu, y1, cv), Math.abs(u1 - u0), Math.abs(v1 - v0), U_DIR)
}

/** a strut a → b, w × d, its four long faces only (its ends sunk in what it joins) */
function strut(sh: Sheet, a: V3, b: V3, w: number, d: number, side?: V3) {
  const ax = norm(sub(b, a))
  let u = side ?? cross(ax, UP)
  if (Math.hypot(...u) < 1e-4) u = U_DIR
  u = norm(u)
  const v = norm(cross(u, ax))
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(u, (i! * w) / 2), mul(v, (j! * d) / 2)))
  const mid = mul(add(a, b), 0.5)
  for (let k = 0; k < 4; k++) {
    const q = [add(a, cs[k]!), add(a, cs[(k + 1) % 4]!), add(b, cs[(k + 1) % 4]!), add(b, cs[k]!)]
    sh.face(q, sub(mul(add(q[0]!, q[2]!), 0.5), mid))
  }
}

/** a cylinder a → b (radius r at a, r2 at b) */
function cyl(sh: Sheet, a: V3, b: V3, r: number, sides = 8, r2 = r, open = false) {
  const A = new THREE.Vector3(...a)
  const Bv = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(r2, r, A.distanceTo(Bv), sides, 1, open)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()))
  g.translate(...(A.add(Bv).multiplyScalar(0.5).toArray() as V3))
  sh.geometry(g)
}

function ball(sh: Sheet, c: V3, r: number, w = 8, h = 5, sy = 1) {
  sh.geometry(new THREE.SphereGeometry(r, w, h).scale(1, sy, 1).translate(...c))
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1))

/** the unlit things: the hot bar, the lamps' bulbs, the stage's lights */
class Glow {
  pos: number[] = []
  col: number[] = []
  add(g: THREE.BufferGeometry, hex: string) {
    const n = g.index ? g.toNonIndexed() : g
    const p = n.attributes.position as THREE.BufferAttribute
    const c = new THREE.Color(hex)
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      this.col.push(c.r, c.g, c.b)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }
  get triangles() {
    return this.pos.length / 9
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/** the kit's see-through glass with its panes on a straight grid, a curtain wall's (the staggered rows read as stone);
 *  as Nave Lewis A's ../variants/a/paper.ts gridGlass */
function gridGlass() {
  const m = mosaicMaterial({ glass: true })
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (sh, r) {
    base.call(this, sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('vec4 mTile;', '#define MOSAIC_GRID\nvec4 mTile;')
  }
  m.customProgramCacheKey = () => 'naveLewis-inside-glass'
  return m
}

/** a paper by name, or a counter's board colour (`counter:#hex`) */
const paperOf = (key: string): Paint => (key.startsWith('counter:') ? board(key.slice(8)) : (PAPER[key] ?? PAPER.panel!))

// ── the prints ────────────────────────────────────────────────────────────────────────────────────────────────────

/** a fascia: the stand's name on its board, a keyline */
function fasciaPrint(pr: Prints, name: string, bg: string, ink: string, w: number) {
  return pr.def(`fascia:${name}`, [w, 0.8], (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.strokeStyle = ink
    g.lineWidth = H * 0.05
    g.strokeRect(H * 0.1, H * 0.1, W - H * 0.2, H - H * 0.2)
    fit(g, name, W / 2, H / 2, W - H * 0.6, H * 0.56, ink)
  }, bg)
}

/** a hanging banner: stacked letters on a bright cloth, a band top and bottom */
function bannerPrint(pr: Prints, word: string, bg: string, ink: string, size: [number, number]) {
  return pr.def(`banner:${word}:${bg}`, size, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.fillStyle = ink
    g.fillRect(0, H * 0.04, W, H * 0.025)
    g.fillRect(0, H * 0.93, W, H * 0.025)
    const letters = [...word]
    const room = (H * 0.82) / letters.length
    letters.forEach((ch, k) => fit(g, ch, W / 2, H * 0.09 + room * (k + 0.5), W * 0.8, room * 0.92, ink, 900))
  }, bg)
}

/** a sign: words on a board, optionally a smaller line under them */
function signPrint(pr: Prints, key: string, size: [number, number], bg: string, ink: string, big: string, small?: string, accent?: string) {
  return pr.def(key, size, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    if (accent) {
      g.fillStyle = accent
      g.fillRect(0, H * 0.86, W, H * 0.14)
    }
    if (small) {
      fit(g, big, W / 2, H * 0.36, W * 0.9, H * 0.48, ink)
      fit(g, small, W / 2, H * 0.7, W * 0.86, H * 0.18, ink, 600)
    } else fit(g, big, W / 2, H * 0.47, W * 0.9, H * 0.66, ink)
  }, bg)
}

/** the history panels' posters: a year, a title, a little picture */
const POSTERS: [string, string, string, string][] = [
  ['1900', 'Nace la Fundidora', '#8c4b2a', 'furnace'],
  ['1903', 'Primer acero de Latinoamérica', '#38383c', 'pour'],
  ['1956', 'Arranca el Molino Lewis', '#45705a', 'mill'],
  ['1968', 'Se enciende el Horno 3', '#c2302f', 'furnace'],
  ['1981', 'El molino se va a AHMSA', '#24476b', 'truck'],
  ['1986', 'Cierra la Fundidora', '#4a3022', 'gate'],
  ['1988', 'Nace el Parque Fundidora', '#3fae72', 'tree'],
  ['2007', 'La Nave Lewis renace', '#d9479b', 'globe'],
]
function posterPrint(pr: Prints, [year, title, bg, pic]: [string, string, string, string]) {
  return pr.def(`poster:${year}`, [2.6, 2.2], (g, W, H) => {
    g.fillStyle = '#f4efe2'
    g.fillRect(0, 0, W, H)
    g.fillStyle = bg
    g.fillRect(W * 0.05, H * 0.05, W * 0.9, H * 0.5)
    // the picture, in cream on the colour
    g.fillStyle = '#f4efe2'
    g.strokeStyle = '#f4efe2'
    g.lineWidth = W * 0.018
    const [cx, cy] = [W * 0.5, H * 0.32]
    if (pic === 'furnace') {
      g.fillRect(cx - W * 0.08, cy - H * 0.2, W * 0.16, H * 0.38)
      g.fillRect(cx + W * 0.12, cy - H * 0.22, W * 0.05, H * 0.4)
      g.fillRect(cx - W * 0.25, cy - H * 0.14, W * 0.05, H * 0.32)
    } else if (pic === 'pour') {
      g.beginPath()
      g.moveTo(cx - W * 0.2, cy - H * 0.15)
      g.lineTo(cx + W * 0.05, cy - H * 0.15)
      g.lineTo(cx, cy + H * 0.02)
      g.lineTo(cx - W * 0.15, cy + H * 0.02)
      g.fill()
      g.fillStyle = '#f0a630'
      g.fillRect(cx + W * 0.01, cy - H * 0.05, W * 0.03, H * 0.2)
      g.fillRect(cx - W * 0.1, cy + H * 0.15, W * 0.3, H * 0.04)
    } else if (pic === 'mill') {
      for (const dy of [-0.07, 0.07]) {
        g.beginPath()
        g.arc(cx, cy + H * dy, H * 0.065, 0, TAU)
        g.fill()
      }
      g.fillRect(cx - W * 0.2, cy - H * 0.18, W * 0.04, H * 0.36)
      g.fillRect(cx + W * 0.16, cy - H * 0.18, W * 0.04, H * 0.36)
      g.fillStyle = '#f0a630'
      g.fillRect(cx - W * 0.4, cy - H * 0.006, W * 0.8, H * 0.012)
    } else if (pic === 'truck') {
      g.fillRect(cx - W * 0.22, cy - H * 0.08, W * 0.3, H * 0.14)
      g.fillRect(cx + W * 0.09, cy - H * 0.04, W * 0.12, H * 0.1)
      for (const dx of [-0.15, 0.0, 0.15]) {
        g.beginPath()
        g.arc(cx + W * dx, cy + H * 0.09, H * 0.04, 0, TAU)
        g.fill()
      }
    } else if (pic === 'gate') {
      for (let k = 0; k < 7; k++) g.fillRect(cx - W * 0.21 + k * W * 0.07, cy - H * 0.16, W * 0.016, H * 0.34)
      g.fillRect(cx - W * 0.23, cy - H * 0.17, W * 0.46, H * 0.03)
    } else if (pic === 'tree') {
      g.beginPath()
      g.arc(cx, cy - H * 0.06, H * 0.13, 0, TAU)
      g.fill()
      g.fillRect(cx - W * 0.015, cy, W * 0.03, H * 0.18)
    } else {
      g.beginPath()
      g.arc(cx, cy, H * 0.17, 0, TAU)
      g.stroke()
      g.beginPath()
      g.ellipse(cx, cy, H * 0.07, H * 0.17, 0, 0, TAU)
      g.stroke()
      g.beginPath()
      g.moveTo(cx - H * 0.17, cy)
      g.lineTo(cx + H * 0.17, cy)
      g.stroke()
    }
    fit(g, year, W / 2, H * 0.67, W * 0.8, H * 0.17, bg, 900)
    fit(g, title, W / 2, H * 0.84, W * 0.88, H * 0.1, '#2a221d', 700)
  }, '#f4efe2')
}

/** a Lotería card: the cream border, its number, a picture, its name */
function loteriaPrint(pr: Prints, name: string, no: string, picture: (g: CanvasRenderingContext2D, W: number, H: number) => void) {
  return pr.def(`loteria:${name}`, [0.6, 0.9], (g, W, H) => {
    g.fillStyle = '#f7efd9'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#2a221d'
    g.lineWidth = W * 0.02
    g.strokeRect(W * 0.06, H * 0.05, W * 0.88, H * 0.9)
    g.save()
    g.beginPath()
    g.rect(W * 0.09, H * 0.08, W * 0.82, H * 0.7)
    g.clip()
    picture(g, W, H)
    g.restore()
    fit(g, no, W * 0.2, H * 0.14, W * 0.2, H * 0.08, '#2a221d', 800)
    fit(g, name, W / 2, H * 0.86, W * 0.8, H * 0.09, '#2a221d', 800)
  }, '#f7efd9')
}
const SUN = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#4fa3d9'
  g.fillRect(0, 0, W, H)
  const [cx, cy, r] = [W / 2, H * 0.43, W * 0.2]
  g.fillStyle = '#f2b51c'
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    g.beginPath()
    g.moveTo(cx + Math.cos(a - 0.12) * r, cy + Math.sin(a - 0.12) * r)
    g.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75)
    g.lineTo(cx + Math.cos(a + 0.12) * r, cy + Math.sin(a + 0.12) * r)
    g.fill()
  }
  g.beginPath()
  g.arc(cx, cy, r * 1.05, 0, TAU)
  g.fillStyle = '#f7d23a'
  g.fill()
  g.fillStyle = '#2a221d'
  for (const dx of [-0.35, 0.35]) {
    g.beginPath()
    g.arc(cx + r * dx, cy - r * 0.15, r * 0.1, 0, TAU)
    g.fill()
  }
  g.lineWidth = r * 0.08
  g.strokeStyle = '#2a221d'
  g.beginPath()
  g.arc(cx, cy + r * 0.1, r * 0.4, 0.2 * Math.PI, 0.8 * Math.PI)
  g.stroke()
}
const GALLO = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#f0c24a'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#b5172f'
  g.beginPath()
  g.ellipse(W * 0.48, H * 0.48, W * 0.24, H * 0.14, 0, 0, TAU)
  g.fill()
  g.beginPath()
  g.arc(W * 0.66, H * 0.3, W * 0.1, 0, TAU)
  g.fill()
  g.fillStyle = '#2a7a3f'
  g.beginPath()
  g.moveTo(W * 0.28, H * 0.45)
  g.lineTo(W * 0.12, H * 0.25)
  g.lineTo(W * 0.2, H * 0.52)
  g.fill()
  g.fillStyle = '#e2423b'
  g.fillRect(W * 0.62, H * 0.17, W * 0.08, H * 0.05)
}
const CORAZON = (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = '#f4efe2'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#c2302f'
  const [cx, cy, r] = [W / 2, H * 0.4, W * 0.17]
  g.beginPath()
  g.arc(cx - r * 0.95, cy, r, Math.PI, 0)
  g.arc(cx + r * 0.95, cy, r, Math.PI, 0)
  g.lineTo(cx, cy + r * 2.4)
  g.closePath()
  g.fill()
}

/** a Lotería tabla: a 4 × 4 grid of little pictures, beans on some */
function tablaPrint(pr: Prints, seed: number) {
  return pr.def(`tabla:${seed}`, [0.4, 0.55], (g, W, H) => {
    const r = rng(seed)
    g.fillStyle = '#f7efd9'
    g.fillRect(0, 0, W, H)
    const cols = ['#c2302f', '#2f8fce', '#3fae72', '#f0a630', '#7b4fc4', '#d9479b', '#38383c']
    const [cw, ch] = [(W * 0.9) / 4, (H * 0.9) / 4]
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = W * 0.05 + i * cw
        const y = H * 0.05 + j * ch
        g.fillStyle = cols[Math.floor(r() * cols.length)]!
        g.fillRect(x + 2, y + 2, cw - 4, ch - 4)
        if (r() < 0.35) {
          g.fillStyle = '#5a3a28'
          g.beginPath()
          g.ellipse(x + cw / 2, y + ch / 2, cw * 0.16, ch * 0.11, 0.4, 0, TAU)
          g.fill()
        }
      }
  }, '#f7efd9')
}

/** a trading card (the piñata cards): a coloured frame, a round creature, a stat bar */
function cardPrint(pr: Prints, k: number) {
  const pal = [['#7b4fc4', '#f2d23c'], ['#e2423b', '#2f8fce'], ['#1f9e9a', '#f0a630'], ['#3fae72', '#d9479b']][k % 4]!
  return pr.def(`card:${k}`, [0.25, 0.35], (g, W, H) => {
    g.fillStyle = pal[0]!
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#f7efd9'
    g.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.5)
    g.fillStyle = pal[1]!
    g.beginPath()
    g.arc(W / 2, H * 0.36, W * 0.24, 0, TAU)
    g.fill()
    g.fillStyle = '#f7efd9'
    g.fillRect(W * 0.1, H * 0.68, W * 0.8, H * 0.06)
    g.fillRect(W * 0.1, H * 0.8, W * 0.5, H * 0.06)
  }, pal[0])
}

/** papel picado: a coloured tissue flag with cut holes (its transparent pixels) and a scalloped foot */
function picadoPrint(pr: Prints, color: string) {
  return pr.def(`picado:${color}`, [0.42, 0.56], (g, W, H) => {
    g.fillStyle = color
    g.fillRect(0, 0, W, H * 0.9)
    // the scallops
    for (let k = 0; k < 5; k++) {
      g.beginPath()
      g.arc(W * (0.1 + k * 0.2), H * 0.9, W * 0.1, 0, Math.PI)
      g.fill()
    }
    g.globalCompositeOperation = 'destination-out'
    // a flower in the middle, diamonds round it
    const [cx, cy] = [W / 2, H * 0.46]
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      g.beginPath()
      g.ellipse(cx + Math.cos(a) * W * 0.13, cy + Math.sin(a) * W * 0.13, W * 0.07, W * 0.035, a, 0, TAU)
      g.fill()
    }
    g.beginPath()
    g.arc(cx, cy, W * 0.05, 0, TAU)
    g.fill()
    for (const [x, y] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.78], [0.85, 0.78], [0.5, 0.12]] as [number, number][]) {
      g.beginPath()
      g.moveTo(W * x, H * y - W * 0.06)
      g.lineTo(W * x + W * 0.05, H * y)
      g.lineTo(W * x, H * y + W * 0.06)
      g.lineTo(W * x - W * 0.05, H * y)
      g.fill()
    }
    g.globalCompositeOperation = 'source-over'
  })
}

// ── the build ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function build(): InteriorBuilt {
  for (const p of B.checkInterior()) console.warn(`[naveLewis inside] blueprint: ${p}`)
  const PARTS = B.PARTS
  const idx = (id: string) => PARTS.findIndex((p) => p.id === id)
  const paper = new Sheet()
  /** the roof's steel and what hangs from it: drawn always, casting no sun shadow (a ceiling mesh never hidden) */
  const roof = new Sheet()
  const floor = new Sheet()
  const inlay = new Sheet()
  const glass = new Sheet()
  const ceilHi = new Sheet()
  const ceilLo = new Sheet()
  const fly = new Sheet()
  const drum = new Sheet()
  const pin = new Sheet()
  const wheel = new Sheet()
  const glow = new Glow()
  const pr = new Prints()
  const people: Person[] = []
  let seed = 1
  const person = (u: number, y: number, v: number, yaw: number, pose: Person['pose'] = 'stand', wave = false) => people.push({ at: Q(u, y, v), yaw, seed: seed++, pose, wave })
  const use = (sh: Sheet, key: string | Paint, part = 0, role: Role = 'grey', lock = -1) => sh.tag(part, role).use(typeof key === 'string' ? paperOf(key) : key, FRAME, lock)

  // ── the parts, kind by kind ──
  PARTS.forEach((p, i) => {
    const key = B.PAPER_OF.get(p.id) ?? 'panel'
    if (p.kind === 'wall') return wall(p, i)
    if (p.kind === 'deck') {
      const sh = p.id === 'floor' ? floor : p.id === 'stage' ? paper : inlay
      use(sh, key, i, p.role)
      for (const piece of piecesOf(p)) lay(sh, piece.geometry, true)
      return
    }
    if (p.kind === 'canopy') {
      const sh = p.id === 'ceiling-aisle' ? ceilLo : ceilHi
      use(sh, key, i, p.role, 1)
      for (const piece of piecesOf(p)) lay(sh, piece.geometry)
      return
    }
    if (p.id === 'flywheel') return flywheel(i)
    if (p.kind === 'stair') return steps(p, i)
    if (p.id.startsWith('doorglass-')) return doorGlass(p, i)
    if (p.id.startsWith('chairs-')) return chairs(p, i)
    if (p.id.endsWith('-counter')) return counter(p, i, key)
    if (p.id === 'ore-cart') return cart(i)
    if (p.id === 'sections') return sections(i)
    use(paper, key, i, p.role)
    for (const piece of piecesOf(p)) lay(paper, piece.geometry, p.kind === 'box')
  })

  /** a door's glass screen: see-through, framed in bronze */
  function doorGlass(p: Part, i: number) {
    if (p.kind !== 'box') return
    use(glass, 'glass', i, 'glass')
    for (const piece of piecesOf(p)) lay(glass, piece.geometry)
    const [sx, sy, sz] = p.size
    const along = sx > sz ? U_DIR : V_DIR
    const len = Math.max(sx, sz)
    const c: V3 = [p.at[0], p.at[1], p.at[2]]
    use(paper, 'bronze', i, 'steel')
    const n = Math.max(1, Math.round(len / 1.5))
    for (let k = 0; k <= n; k++) {
      const q = add(c, mul(along, -len / 2 + (len * k) / n))
      paper.bar(q, [q[0], q[1] + sy, q[2]], 0.12, 0.16, along)
    }
    for (const y of [p.at[1] + 0.02, p.at[1] + sy - 0.02]) paper.bar(add([c[0], y, c[2]], mul(along, -len / 2)), add([c[0], y, c[2]], mul(along, len / 2)), 0.16, 0.1)
  }

  /** a wall: its glass band (see-through) to GLASS_TO, pale panels over it */
  function wall(p: Extract<Part, { kind: 'wall' }>, i: number) {
    const g = B.GLASS_TO.get(p.id) ?? 0
    const [a, b] = [p.from, p.to]
    const dir = norm([b[0] - a[0], 0, b[1] - a[1]])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const mid = (y: number): V3 => [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2]
    if (g > 0) {
      use(glass, 'glass', i, 'glass')
      glass.bar(mid(0), mid(Math.min(g, p.height)), len, p.thick, dir)
    }
    if (p.height > g) {
      use(paper, B.PAPER_OF.get(p.id) ?? 'wall', i, p.role)
      paper.bar(mid(g), mid(p.height), len, p.thick, dir)
    }
  }

  // ── the roof: trusses on the columns, the head beam, the clerestory, the gables' infill ──
  const under = (v: number) => B.yHigh(v) - B.CT
  const floorIx = idx('floor')
  use(roof, 'steelBlue', idx('ceiling-s'), 'steel')
  for (const u of B.TRUSS_U) {
    // the tie, wall to column
    strut(roof, Q(u, B.TIE, B.IV0), Q(u, B.TIE, B.VC - 0.2), 0.2, 0.22, U_DIR)
    // the rafters, sunk 5 cm into the ceiling
    const raf = (v: number) => Q(u, under(v) - 0.13 + 0.05, v)
    strut(roof, raf(B.IV0), raf(B.V_RIDGE), 0.2, 0.26, U_DIR)
    strut(roof, raf(B.V_RIDGE), raf(B.VC), 0.2, 0.26, U_DIR)
    // the web: posts and diagonals between them
    const n = 10
    const vs = Array.from({ length: n + 1 }, (_, k) => B.IV0 + 0.1 + ((B.VC - 0.3 - B.IV0) * k) / n)
    vs.forEach((v, k) => {
      if (k === 0 || k === n) return
      strut(roof, Q(u, B.TIE + 0.1, v), Q(u, under(v) - 0.2, v), 0.12, 0.12, U_DIR)
      const v2 = vs[k + (v < B.V_RIDGE ? 1 : -1)]!
      strut(roof, Q(u, B.TIE + 0.1, v), Q(u, under(v2) - 0.2, v2), 0.1, 0.1, U_DIR)
    })
    strut(roof, Q(u, B.TIE, B.IV0 + 0.1), Q(u, under(B.IV0 + 0.1) - 0.1, B.IV0 + 0.1), 0.14, 0.14, U_DIR)
  }
  // the head beam along the column line, under the aisle's ceiling's edge
  const headY = B.yAisle(B.V_HI1) - B.CT - 0.12
  strut(roof, Q(B.IU0, headY, B.VC), Q(B.IU1, headY, B.VC), 0.34, 0.34, V_DIR)
  // the clerestory: glass over the aisle's ceiling, up to the high one, 6 cm off the columns
  use(glass, 'glass', idx('ceiling-n'), 'glass')
  {
    const v = B.V_HI1 + 0.06
    glass.face([Q(B.IU0, B.yAisle(v), v), Q(B.IU1, B.yAisle(v), v), Q(B.IU1, under(v), v), Q(B.IU0, under(v), v)], neg(V_DIR))
  }
  // the gables over the walls: the high shed's triangle, the aisle's
  for (const [u, out] of [[B.IU0, U_DIR], [B.IU1, neg(U_DIR)]] as [number, V3][]) {
    use(ceilHi, 'wall', idx('ceiling-s'), 'grey')
    ceilHi.face([Q(u, B.H_HIGH, B.V_HI0), Q(u, under(B.V_RIDGE), B.V_RIDGE), Q(u, under(B.V_HI1), B.V_HI1)], out)
    use(ceilLo, 'wall', idx('ceiling-aisle'), 'grey')
    ceilLo.face([Q(u, B.H_NORTH, B.V_HI1), Q(u, B.H_NORTH, B.V_AI1), Q(u, B.yAisle(B.V_HI1) - B.CT, B.V_HI1)], out)
  }

  // ── lamps under the ties, banners from them ──
  B.TRUSS_U.forEach((u, k) => {
    use(roof, 'steel', floorIx, 'steel')
    const v = -4
    cyl(roof, Q(u, B.TIE - 0.11, v), Q(u, B.TIE - 0.9, v), 0.025, 4)
    cyl(roof, Q(u, B.TIE - 1.25, v), Q(u, B.TIE - 0.88, v), 0.42, 8, 0.12, true)
    glow.add(new THREE.SphereGeometry(0.16, 6, 3).translate(...Q(u, B.TIE - 1.2, v)), '#fff1c4')
    // banners in the lobby and the Ala Acero (the fair has papel picado)
    if (u > B.PART_E || k === 13 || k === 14) return
    const words = u < B.PART_W ? ['ACERO', 'LEWIS', '1956', 'MOLINO'] : ['NAVE', 'LEWIS', 'EXPO']
    const cols = [['#c2407e', '#fdf6e3'], ['#e0a53a', '#2a221d'], ['#1f9e9a', '#fdf6e3'], ['#45705a', '#f2d23c']]
    const [bg, ink] = cols[k % cols.length]!
    const bv = k % 2 ? -12 : 0.4
    const word = words[k % words.length]!
    const key = bannerPrint(pr, word, bg!, ink!, [1.3, 3.6])
    use(roof, board(bg!), floorIx, 'accent')
    strut(roof, Q(u, B.TIE - 0.11, bv - 0.8), Q(u, B.TIE - 0.11, bv + 0.8), 0.06, 0.06)
    for (const dv of [-0.75, 0.75]) strut(roof, Q(u, B.TIE - 0.11, bv + dv), Q(u, B.TIE - 0.24, bv + dv), 0.03, 0.03, V_DIR)
    pr.hang(key, Q(u, B.TIE - 0.24 - 1.8, bv), FACE['u+'], [1.3, 3.6], key, 'roof')
  })

  // ── the papel picado over the fair: strings from tie to tie, sagging ──
  {
    const cols = ['#e2423b', '#f2d23c', '#2f8fce', '#3fae72', '#d9479b', '#f0a630', '#7b4fc4']
    const keys = cols.map((c) => picadoPrint(pr, c))
    const us = B.TRUSS_U.filter((u) => u > B.PART_E - 10 && u < 104)
    let f = 0
    for (let k = 0; k + 1 < us.length; k++)
      for (const v of [-12.5, -6, 0.5]) {
        const [u0, u1] = [us[k]!, us[k + 1]!]
        const y0 = B.TIE - 0.11
        const at = (t: number) => Q(u0 + (u1 - u0) * t, y0 - 1.3 * 4 * t * (1 - t), v)
        use(roof, 'rope', floorIx, 'accent')
        for (let s = 0; s < 6; s++) strut(roof, at(s / 6), at((s + 1) / 6), 0.025, 0.025)
        for (let j = 1; j < 12; j++) {
          const q = at(j / 12)
          pr.hang(keys[f % keys.length]!, [q[0], q[1] - 0.3, q[2]], FACE['v+'], [0.42, 0.56], keys[f++ % keys.length]!, 'roof')
        }
      }
  }

  // ── the lobby ──
  // the hero sign, hung from two trusses between the doors and the desk
  {
    const [ua, ub] = [B.TRUSS_U[13]!, B.TRUSS_U[14]!]
    const v = 0
    const key = signPrint(pr, 'sign:hero', [7.4, 1.7], '#3a2a1f', '#f4e9d4', 'NAVE LEWIS', 'CENTRO DE EXPOSICIONES · PARQUE FUNDIDORA', '#c98a4e')
    use(roof, 'bronze', idx('info-desk'), 'steel')
    roof.bar(Q((ua + ub) / 2, 7.0, v), Q((ua + ub) / 2, 8.8, v), ub - ua, 0.12, U_DIR)
    for (const u of [ua, ub]) strut(roof, Q(u, 8.8, v), Q(u, B.TIE - 0.11, v), 0.04, 0.04, U_DIR)
    pr.face(key, Q((ua + ub) / 2, 7.9, v), FACE['v-'], [7.4, 1.7], 0.1, 'roof')
    pr.face(signPrint(pr, 'sign:hero-back', [7.4, 1.7], '#3a2a1f', '#f4e9d4', 'EXPOSICIONES · FERIA', 'ALA ACERO ←   → ALA MAESTRANZA', '#c98a4e'), Q((ua + ub) / 2, 7.9, v), FACE['v+'], [7.4, 1.7], 0.1, 'roof')
  }
  // the turning sign drum, hung from a truss over the lobby's middle
  const drumAt = { u: B.TRUSS_U[15]!, v: -1.5, y0: 6.2, y1: 7.5, w: 2.4 }
  {
    use(roof, 'steel', idx('info-desk'), 'steel')
    strut(roof, Q(drumAt.u, drumAt.y1, drumAt.v), Q(drumAt.u, B.TIE - 0.11, drumAt.v), 0.05, 0.05, U_DIR)
    use(drum, 'bronze', idx('info-desk'), 'steel')
    drum.bar(Q(drumAt.u, drumAt.y0, drumAt.v), Q(drumAt.u, drumAt.y1, drumAt.v), drumAt.w, drumAt.w, U_DIR)
    const faces: [string, Facing][] = [['BIENVENIDOS', 'v-'], ['NAVE LEWIS', 'u+'], ['WELCOME', 'v+'], ['FUNDIDORA', 'u-']]
    faces.forEach(([word, f], k) => {
      const key = signPrint(pr, `drum:${word}`, [2.3, 1.2], ['#e2423b', '#1f9e9a', '#f2d23c', '#7b4fc4'][k]!, k === 2 ? '#2a221d' : '#fdf6e3', word)
      const d = f === 'v-' ? neg(V_DIR) : f === 'v+' ? V_DIR : f === 'u+' ? U_DIR : neg(U_DIR)
      const c = add(Q(drumAt.u, (drumAt.y0 + drumAt.y1) / 2, drumAt.v), mul(d, drumAt.w / 2))
      pr.face(key, c, FACE[f], [2.3, 1.2], 0.04, 'drum')
    })
  }
  // the information desk's front, its top
  {
    const [u0, v0, u1, v1] = B.INFO
    use(paper, 'tableTop', idx('info-desk'), 'white')
    blk(paper, u0 - 0.05, v0 - 0.05, u1 + 0.05, v1 + 0.05, F + 1.05, F + 1.1)
    pr.face(signPrint(pr, 'sign:info', [4.4, 0.6], '#1f9e9a', '#fdf6e3', 'i  INFORMACIÓN'), Q((u0 + u1) / 2, F + 0.62, v0), FACE['v-'], [4.4, 0.6])
    // a stack of leaflets and a screen
    use(paper, 'steel', idx('info-desk'), 'steel')
    blk(paper, u0 + 0.6, v1 - 0.4, u0 + 1.2, v1 - 0.25, F + 1.1, F + 1.45)
    pr.face(signPrint(pr, 'sign:screen', [0.56, 0.32], '#2f8fce', '#ffffff', 'MAPA'), Q(u0 + 0.9, F + 1.28, v1 - 0.4), FACE['v-'], [0.54, 0.3])
  }
  // the doors' signs, on the lintels' inner faces
  pr.face(signPrint(pr, 'sign:main', [5, 0.9], '#3a2a1f', '#f4e9d4', 'ACCESO PRINCIPAL', undefined, '#c98a4e'), Q(-15, 7.8, -17.0), FACE['v+'], [5, 0.9])
  pr.face(signPrint(pr, 'sign:east', [6, 0.9], '#3a2a1f', '#f4e9d4', 'ACCESO MAESTRANZA', undefined, '#c98a4e'), Q(107, 7.8, -17.0), FACE['v+'], [6, 0.9])
  pr.face(signPrint(pr, 'sign:west', [6, 0.9], '#3a2a1f', '#f4e9d4', 'ACCESO BLVD. ACERO', undefined, '#c98a4e'), Q(B.IU0, 7.8, -3), FACE['u+'], [6, 0.9])
  // the Domo's tunnel: a bronze frame round the doorway, its name over it, the tube's dark mouth inside the wall
  {
    const [u0, u1] = B.DOOR_DOMO
    const v = B.IV1 - 0.08
    use(paper, 'bronze', idx('lintel-domo'), 'steel')
    for (const u of [u0 - 0.1, u1 + 0.1]) blk(paper, u - 0.1, v, u + 0.1, B.IV1 + 0.0, F, B.DOOR_DOMO_H)
    pr.face(signPrint(pr, 'sign:domo', [4.6, 0.8], '#f1f4f7', '#24476b', 'DOMO DE PROYECCIONES'), Q((u0 + u1) / 2, 4.3, B.IV1), FACE['v-'], [4.4, 0.75])
    pr.def('tunnel', [4, 3.4], (g, W, H) => {
      const grd = g.createRadialGradient(W / 2, H * 0.55, 4, W / 2, H * 0.55, W * 0.6)
      grd.addColorStop(0, '#dfe8ef')
      grd.addColorStop(0.18, '#8fa2b2')
      grd.addColorStop(0.5, '#33414c')
      grd.addColorStop(1, '#1b2228')
      g.fillStyle = grd
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#c9d4dc'
      g.lineWidth = 3
      for (const k of [0.3, 0.55, 0.8]) {
        g.beginPath()
        g.ellipse(W / 2, H * 0.55, W * 0.5 * k, H * 0.5 * k, 0, 0, TAU)
        g.stroke()
      }
    }, '#1b2228')
    pr.face('tunnel', Q((u0 + u1) / 2, F + (B.DOOR_DOMO_H - F) / 2, B.IV1 + 0.25), FACE['v-'], [u1 - u0, B.DOOR_DOMO_H - F], 0)
  }
  // the partitions' signs, both faces
  for (const [u, west, east] of [[B.PART_W, '← LOBBY', 'ALA ACERO'], [B.PART_E, 'ALA MAESTRANZA', 'LOBBY →']] as const) {
    const sub = u === B.PART_W ? 'EL MOLINO LEWIS 1956 – 1981' : 'FERIA · EXPO · ESCENARIO'
    const kw = signPrint(pr, `part:${west}`, [5, 1.6], '#2a221d', '#fdf6e3', west, u === B.PART_E ? sub : undefined, '#f0a630')
    const ke = signPrint(pr, `part:${east}`, [5, 1.6], '#2a221d', '#fdf6e3', east, u === B.PART_W ? sub : undefined, '#f0a630')
    pr.face(kw, Q(u - 0.1, 3.6, -12.5), FACE['u-'], [5, 1.6])
    pr.face(ke, Q(u + 0.1, 3.6, -12.5), FACE['u+'], [5, 1.6])
  }
  // the coil's bore
  use(paper, 'iron', idx('coil'), 'steel')
  cyl(paper, Q(B.COIL.u - B.COIL.len / 2, F + 0.3 + B.COIL.r, B.COIL.v), Q(B.COIL.u + B.COIL.len / 2, F + 0.3 + B.COIL.r, B.COIL.v), 0.42, 12, 0.42, true)
  pr.face(signPrint(pr, 'sign:coil', [1.6, 0.3], '#38383c', '#f0a630', 'ROLLO DE ALAMBRÓN · 1974'), Q(B.COIL.u, F + 0.18, B.COIL.v - 1.0), FACE['v-'], [1.6, 0.26])
  // the pots' topiary
  B.POTS.forEach(([u, v]) => {
    use(paper, 'topiary', floorIx, 'green')
    ball(paper, Q(u, F + 0.95, v), 0.42, 8, 6)
  })

  // ── the stands: fascias, counters' goods, staff and customers ──
  const r = rng(7)
  for (const s of B.STANDS) {
    const d = s.dir
    const yaw = d > 0 ? FACE['v+'] : FACE['v-']
    // the fascia board on the back panel's face, its print
    use(paper, board(s.board), floorIx, 'accent')
    blk(paper, s.u - s.w / 2 + 0.06, Math.min(s.vb, s.vb + d * 0.1), s.u + s.w / 2 - 0.06, Math.max(s.vb, s.vb + d * 0.1), F + 2.0, F + 3.05)
    pr.face(fasciaPrint(pr, s.name, s.board, s.ink, s.w - 0.4), Q(s.u, F + 2.55, s.vb + d * 0.1), yaw, [s.w - 0.4, 0.8])
    goods(s)
    // the stallholder behind the counter, a customer or two before it
    person(s.u + (r() - 0.5) * 1.2, F, s.vb + d * 1.2, yaw)
    if (r() < 0.7) person(s.u + (r() - 0.5) * 1.6, F, s.vb + d * (B.STAND_DEPTH + 0.55 + r() * 0.4), yaw + Math.PI, r() < 0.2 ? 'kid' : 'stand')
    if (r() < 0.35) person(s.u + (r() - 0.5) * 2.4, F, s.vb + d * (B.STAND_DEPTH + 1.1 + r() * 0.5), yaw + Math.PI + (r() - 0.5))
  }

  /** what's on a stand's counter, from its kind */
  function goods(s: B.Stand) {
    const d = s.dir
    const vc = s.vb + d * (B.STAND_DEPTH - 0.3)
    const top = F + 1.04
    const n = Math.max(3, Math.round(s.w - 0.6))
    const col = (k: number) => ['#e2423b', '#f2d23c', '#2f8fce', '#3fae72', '#d9479b', '#f0a630', '#7b4fc4'][(((Math.round(k + s.u * 7) % 7) + 7) % 7)]!
    const ix = idx(`${s.id}-counter`)
    for (let k = 0; k < n; k++) {
      const u = s.u - s.w / 2 + 0.7 + ((s.w - 1.4) * (k + 0.5)) / n
      const c = col(k)
      use(paper, board(c), ix, 'accent')
      switch (s.goods) {
        case 'plants':
        case 'pots':
          use(paper, s.goods === 'plants' ? 'pot' : board(k % 2 ? '#24476b' : '#f4f1ea'), ix, 'white')
          cyl(paper, Q(u, top, vc), Q(u, top + 0.24, vc), 0.12, 7, 0.16)
          if (s.goods === 'plants') {
            use(paper, 'topiary', ix, 'green')
            ball(paper, Q(u, top + 0.38, vc), 0.17, 6, 4)
          }
          break
        case 'balloons':
          use(paper, 'rope', ix, 'white')
          strut(paper, Q(u, top, vc), Q(u, top + 1.1, vc), 0.015, 0.015)
          use(paper, board(c), ix, 'accent')
          ball(paper, Q(u, top + 1.3, vc), 0.22, 7, 5, 1.2)
          break
        case 'aguas':
          use(paper, board(['#c2302f', '#f4f1ea', '#6cbf4a'][k % 3]!), ix, 'glass')
          cyl(paper, Q(u, top, vc), Q(u, top + 0.5, vc), 0.2, 8, 0.22)
          break
        case 'corn':
        case 'candles':
          for (const du of [-0.1, 0.1]) cyl(paper, Q(u + du, top, vc), Q(u + du, top + 0.3, vc), 0.06, 5)
          break
        case 'hats':
          cyl(paper, Q(u, top, vc), Q(u, top + 0.03, vc), 0.32, 9)
          cyl(paper, Q(u, top + 0.03, vc), Q(u, top + 0.28, vc), 0.13, 7, 0.06)
          break
        case 'pinatas':
          ball(paper, Q(u, top + 0.3, vc), 0.18, 6, 4)
          for (const a of [0, 2.1, 4.2]) cyl(paper, Q(u + Math.cos(a) * 0.15, top + 0.3 + Math.sin(a) * 0.15, vc), Q(u + Math.cos(a) * 0.38, top + 0.3 + Math.sin(a) * 0.38, vc), 0.07, 5, 0.01)
          break
        case 'alebrijes':
        case 'toys':
        case 'masks':
          ball(paper, Q(u, top + 0.16, vc), 0.16, 6, 4)
          break
        case 'screens':
          use(paper, 'speaker', ix, 'steel')
          blk(paper, u - 0.25, vc - 0.04, u + 0.25, vc + 0.04, top, top + 0.36)
          pr.face(signPrint(pr, `screen:${k % 3}`, [0.44, 0.28], ['#2f8fce', '#3fae72', '#d9479b'][k % 3]!, '#ffffff', ['▶', 'GO', '★'][k % 3]!), Q(u, top + 0.2, vc + d * 0.04), d > 0 ? FACE['v+'] : FACE['v-'], [0.42, 0.26])
          break
        case 'solar':
          use(paper, board('#24476b'), ix, 'glass')
          paper.face([Q(u - 0.3, top, vc - 0.2), Q(u + 0.3, top, vc - 0.2), Q(u + 0.3, top + 0.4, vc + 0.1), Q(u - 0.3, top + 0.4, vc + 0.1)])
          break
        case 'steel':
        case 'machines':
          use(paper, s.goods === 'steel' ? 'roll' : 'machineGreen', ix, 'steel')
          blk(paper, u - 0.22, vc - 0.15, u + 0.22, vc + 0.15, top, top + (s.goods === 'steel' ? 0.12 : 0.34))
          break
        default:
          blk(paper, u - 0.2, vc - 0.14, u + 0.2, vc + 0.14, top, top + 0.12 + (k % 3) * 0.1)
      }
    }
  }

  /** a stand's counter: its board's colour, a white top */
  function counter(p: Part, i: number, key: string) {
    if (p.kind !== 'box') return
    use(paper, key, i, 'accent')
    for (const piece of piecesOf(p)) lay(paper, piece.geometry, true)
    const h = p.size[1]
    use(paper, 'tableTop', i, 'white')
    paper.bar([p.at[0], p.at[1] + h, p.at[2]], [p.at[0], p.at[1] + h + 0.04, p.at[2]], p.size[0] + 0.06, p.size[2] + 0.06, U_DIR)
  }

  // ── the queue at the taquilla, visitors in the lobby ──
  for (let k = 0; k < 4; k++) person(-29.6 + (k % 2) * 0.3, F, -13.4 + k * 0.75, FACE['v-'])
  person(-14.6, F, -4.5, FACE['v-'])
  person(-16.2, F + 0.06, -7.6, FACE['v+'])
  person(-13.4, F + 0.06, -8.0, FACE['v+'], 'kid')
  const lob = rng(11)
  for (let k = 0; k < 14; k++) {
    const u = -42 + lob() * 48
    const v = -15 + lob() * 18
    if (Math.abs(u + 15) < 3 && v > -7 && v < -3) continue
    if (Math.abs(u - B.COIL.u) < 2 && Math.abs(v - B.COIL.v) < 1.6) continue
    person(u, u > -27.4 && u < -2 && v < -7.5 ? F + 0.06 : F, v, lob() * TAU, lob() < 0.15 ? 'kid' : 'stand', lob() < 0.08)
  }
  for (const [du, dv, f] of [[-1.6, -1.8, 'v+'], [1.7, -1.6, 'v+'], [0, 1.9, 'v-']] as const) person(B.COIL.u + du, F, B.COIL.v + dv, FACE[f])
  // on the benches
  B.BENCHES.forEach(([u0, v0, u1, v1], k) => {
    if (k % 3 === 2) return
    person((u0 + u1) / 2 - 0.5, F + 0.45, (v0 + v1) / 2, FACE['v+'], 'sit')
    if (k % 2) person((u0 + u1) / 2 + 0.6, F + 0.45, (v0 + v1) / 2, FACE['v+'], 'sit')
  })

  // ── the Ala Acero ──
  // the flywheel: its rim, six spokes, its hub (it turns on the axle)
  function flywheel(i: number) {
    const { u, v, y, r: R, t } = B.FLY
    use(fly, 'iron', i, 'steel')
    const n = 24
    const ri = R - 0.32
    const P = (a: number, rr: number, du: number) => add(Q(u + du, y, v), add(mul(V_DIR, Math.cos(a) * rr), [0, Math.sin(a) * rr, 0]))
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * TAU, ((k + 1) / n) * TAU]
      const h = t / 2
      fly.face([P(a0, R, -h), P(a1, R, -h), P(a1, R, h), P(a0, R, h)])
      fly.face([P(a0, ri, -h), P(a1, ri, -h), P(a1, ri, h), P(a0, ri, h)])
      for (const du of [-h, h]) fly.face([P(a0, ri, du), P(a1, ri, du), P(a1, R, du), P(a0, R, du)])
    }
    use(fly, 'red', i, 'accent')
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      strut(fly, P(a, 0.4, 0), P(a, ri + 0.05, 0), 0.22, 0.16, U_DIR)
    }
    use(fly, 'iron', i, 'steel')
    cyl(fly, Q(u - 0.3, y, v), Q(u + 0.3, y, v), 0.45, 10)
  }
  // the drive's coupling flanges on the motor and the pinion stand
  use(paper, 'brass', idx('axle'), 'steel')
  for (const u of [B.MOTOR[0] - 0.12, B.PINION[2] + 0.12]) cyl(paper, Q(u - 0.12, B.FLY.y, B.FLY.v), Q(u + 0.12, B.FLY.y, B.FLY.v), 0.38, 10)
  // the roller table's rollers, and the hot bar on them
  use(paper, 'roll', idx('roller-table'), 'steel')
  for (let u = B.TABLE[0] + 0.4; u < B.TABLE[2] - 0.2; u += 0.8) {
    if (B.ROLL_STANDS.some((s) => Math.abs(u - s) < 0.7)) continue
    cyl(paper, Q(u, F + B.TABLE_H + 0.06, B.MILL_V - 0.75), Q(u, F + B.TABLE_H + 0.06, B.MILL_V + 0.75), 0.12, 6)
  }
  {
    const y = F + B.TABLE_H + 0.18
    glow.add(new THREE.BoxGeometry(9, 0.14, 0.32).translate(0, 0.07, 0).rotateY(YAW_U).translate(...Q(-72, y, B.MILL_V)), '#ff8a2a')
  }
  // the mill's nameplates on the housings
  B.ROLL_STANDS.forEach((u, k) => {
    pr.face(signPrint(pr, `stand:${k}`, [0.9, 0.36], '#2a221d', '#f0a630', `CAJA ${k + 1}`), Q(u, F + 4.0, B.MILL_V - B.HOUSING.gap / 2 - B.HOUSING.dv), FACE['v-'], [0.86, 0.34])
  })
  pr.face(signPrint(pr, 'sign:mill', [3.4, 0.9], '#2a221d', '#f4e9d4', 'MOLINO DE COMBINACIÓN LEWIS', 'Lewis Foundry & Machinery · 1956', '#45705a'), Q(-55.25, F + 0.75, -5.75), FACE['v-'], [3.2, 0.85])
  use(paper, 'steel', idx('roller-table'), 'steel')
  // the plaque's post
  blk(paper, -55.4, -5.75, -55.1, -5.6, F, F + 1.25)
  // the stanchions and their rope round the mill line
  {
    const [u0, u1, v0, v1] = [-87.5, -46.6, -5.5, 1.5]
    const ring: [number, number][] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    const posts: [number, number][] = []
    for (let k = 0; k < 4; k++) {
      const [a, b] = [ring[k]!, ring[(k + 1) % 4]!]
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.5))
      for (let j = 0; j < n; j++) posts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
    }
    posts.forEach(([u, v], k) => {
      // (gaps for the plaque, and where the veteran shows the stands)
      if (Math.abs(u + 55.25) < 1.2 && v < -5) return
      use(paper, 'brass', idx('roller-table'), 'steel')
      cyl(paper, Q(u, F, v), Q(u, F + 0.95, v), 0.04, 5)
      cyl(paper, Q(u, F, v), Q(u, F + 0.04, v), 0.18, 6)
      const [nu, nv] = posts[(k + 1) % posts.length]!
      if (Math.abs(nu + 55.25) < 1.2 && nv < -5) return
      use(paper, 'carpetRed', idx('roller-table'), 'accent')
      const sag = (t: number) => Q(u + (nu - u) * t, F + 0.9 - 0.18 * 4 * t * (1 - t), v + (nv - v) * t)
      for (let s = 0; s < 3; s++) strut(paper, sag(s / 3), sag((s + 1) / 3), 0.035, 0.035)
    })
  }
  // the overhead crane: runways on brackets (south) and the columns (north), its yellow bridge over the middle stand
  {
    const yr = 7.8
    const [ua, ub] = [B.IU0, B.TRUSS_U[9]!]
    const vs = B.IV0 + 0.45
    const vn = B.VC - 0.2 - 0.25
    use(paper, 'steelBlue', idx('wall-s-1'), 'steel')
    strut(paper, Q(ua, yr, vs), Q(ub + 0.2, yr, vs), 0.4, 0.5, V_DIR)
    strut(paper, Q(ua, yr, vn), Q(ub + 0.2, yr, vn), 0.4, 0.5, V_DIR)
    for (const u of B.TRUSS_U.filter((x) => x <= ub + 0.01)) blk(paper, u - 0.2, B.IV0, u + 0.2, vs + 0.2, yr - 0.6, yr - 0.25)
    const uc = -76
    use(paper, 'yellow', idx('wall-s-1'), 'accent')
    for (const du of [-0.55, 0.55]) blk(paper, uc + du - 0.25, vs - 0.3, uc + du + 0.25, vn + 0.3, yr + 0.25, yr + 0.95)
    for (const v of [vs, vn]) blk(paper, uc - 1.2, v - 0.3, uc + 1.2, v + 0.3, yr + 0.25, yr + 0.7)
    blk(paper, uc - 0.9, B.MILL_V - 0.8, uc + 0.9, B.MILL_V + 0.8, yr + 0.95, yr + 1.5)
    use(paper, 'steel', idx('wall-s-1'), 'steel')
    for (const dv of [-0.18, 0.18]) strut(paper, Q(uc, yr + 0.95, B.MILL_V + dv), Q(uc, 6.15, B.MILL_V + dv), 0.03, 0.03, U_DIR)
    use(paper, 'yellow', idx('wall-s-1'), 'accent')
    blk(paper, uc - 0.3, B.MILL_V - 0.3, uc + 0.3, B.MILL_V + 0.3, 5.75, 6.15)
    use(paper, 'steel', idx('wall-s-1'), 'steel')
    cyl(paper, Q(uc, 5.75, B.MILL_V), Q(uc, 5.45, B.MILL_V), 0.06, 5)
  }
  // the history panels' feet and posters, both faces
  B.PANELS.forEach((u, k) => {
    const ix = idx(`panel-${k + 1}`)
    use(paper, 'steel', ix, 'steel')
    for (const du of [-1.1, 1.1]) blk(paper, u + du - 0.06, B.PANEL_V - 0.35, u + du + 0.06, B.PANEL_V + 0.35, F, F + 0.08)
    pr.face(posterPrint(pr, POSTERS[2 * k]!), Q(u, F + 1.3, B.PANEL_V - 0.08), FACE['v-'], [2.6, 2.2])
    pr.face(posterPrint(pr, POSTERS[2 * k + 1]!), Q(u, F + 1.3, B.PANEL_V + 0.08), FACE['v+'], [2.6, 2.2])
    person(u - 0.6, F, B.PANEL_V + 1.6, FACE['v-'])
    if (k % 2) person(u + 0.8, F, B.PANEL_V - 1.5, FACE['v+'], k === 3 ? 'kid' : 'stand')
  })
  // the hand-cranked mill on its table: two little housings, two rolls, the crank wheel (it turns)
  {
    const [u0, v0, u1, v1] = B.HANDMILL
    const top = F + 0.9
    const cu = (u0 + u1) / 2
    use(paper, 'machineGreen', idx('handmill-table'), 'steel')
    for (const v of [v0 + 0.25, v1 - 0.25]) blk(paper, cu - 0.2, v - 0.06, cu + 0.2, v + 0.06, top, top + 0.75)
    blk(paper, cu - 0.22, v0 + 0.15, cu + 0.22, v1 - 0.15, top + 0.75, top + 0.83)
    use(paper, 'roll', idx('handmill-table'), 'steel')
    for (const y of [top + 0.32, top + 0.52]) cyl(paper, Q(cu, y, v0 + 0.25), Q(cu, y, B.HANDWHEEL.v), 0.09, 8)
    // a strip of tin coming out of the rolls
    use(paper, 'roll', idx('handmill-table'), 'steel')
    blk(paper, u0 + 0.1, (v0 + v1) / 2 - 0.15, cu - 0.12, (v0 + v1) / 2 + 0.15, top, top + 0.02)
    const { u, v, y, r: R } = B.HANDWHEEL
    use(wheel, 'red', idx('handmill-table'), 'accent')
    const P = (a: number, rr: number): V3 => add(Q(u, y, v), add(mul(U_DIR, Math.cos(a) * rr), [0, Math.sin(a) * rr, 0]))
    for (let k = 0; k < 16; k++) strut(wheel, P((k / 16) * TAU, R), P(((k + 1) / 16) * TAU, R), 0.06, 0.06, V_DIR)
    for (let k = 0; k < 4; k++) strut(wheel, P((k / 4) * TAU + 0.3, 0.05), P((k / 4) * TAU + 0.3, R), 0.04, 0.04, V_DIR)
    use(wheel, 'wood', idx('handmill-table'), 'accent')
    const h = P(0.3, R)
    cyl(wheel, h, add(h, mul(V_DIR, 0.22)), 0.04, 6)
    pr.face(signPrint(pr, 'sign:hand', [1.8, 0.45], '#c2302f', '#fdf6e3', '¡GIRA LA MANIVELA!'), Q(cu, F + 0.55, v1), FACE['v+'], [1.8, 0.4])
    person(u - 0.9, F, v + 1.0, FACE['v-'], 'kid', true)
    person(u + 0.9, F, v + 1.1, FACE['v-'], 'kid')
  }
  // the ladle's trunnions; the cart on its rails; the card on the crate; the maqueta's models
  {
    const { u, v } = B.LADLE
    use(paper, 'steel', idx('ladle'), 'steel')
    for (const s of [-1, 1]) cyl(paper, Q(u + s * 1.4, F + 2.4, v), Q(u + s * 1.85, F + 2.4, v), 0.18, 8)
    pr.face(signPrint(pr, 'sign:ladle', [1.8, 0.36], '#2a221d', '#f0a630', 'CUCHARA DE COLADA'), Q(u, F + 0.45, v - 0.6), FACE['v-'], [1.8, 0.34])
    person(u - 1.2, F, v - 2.2, FACE['v+'])
    person(u + 1.0, F, v - 2.0, FACE['v+'], 'kid', true)
  }
  function cart(i: number) {
    const [u0, v0, u1, v1] = B.CART
    const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2]
    // the track under it: sleepers, two rails
    use(paper, 'wood', i, 'accent')
    for (let u = -116; u <= -106; u += 0.8) blk(paper, u - 0.1, cv - 0.7, u + 0.1, cv + 0.7, F, F + 0.07)
    use(paper, 'steel', i, 'steel')
    for (const dv of [-0.45, 0.45]) blk(paper, -116.2, cv + dv - 0.04, -105.8, cv + dv + 0.04, F + 0.07, F + 0.17)
    // the wheels, on the rails
    use(paper, 'iron', i, 'steel')
    for (const du of [-0.6, 0.6]) for (const dv of [-0.45, 0.45]) cyl(paper, Q(cu + du, F + 0.45, cv + dv - 0.06), Q(cu + du, F + 0.45, cv + dv + 0.06), 0.28, 8)
    blk(paper, u0 + 0.1, v0 + 0.25, u1 - 0.1, v1 - 0.25, F + 0.45, F + 0.6)
    // the hopper: a square frustum
    use(paper, 'cart', i, 'rust')
    const g = new THREE.CylinderGeometry(1.05, 0.72, 0.75, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.75).rotateY(YAW_U).translate(...Q(cu, F + 0.6 + 0.375, cv))
    lay(paper, g)
    use(paper, 'iron', i, 'steel')
    ball(paper, Q(cu, F + 1.25, cv), 0.42, 7, 4, 0.5)
    person(cu + 1.8, F, cv - 1.4, FACE['u-'], 'kid')
  }
  {
    const [u0, v0, u1, v1] = B.CRATE
    pr.quad(loteriaPrint(pr, 'EL SOL', '35', SUN), Q((u0 + u1) / 2, F + 0.84, (v0 + v1) / 2), U_DIR, V_DIR, [0.5, 0.75])
    glow.add(new THREE.OctahedronGeometry(0.12, 0).translate(...Q((u0 + u1) / 2 + 0.35, F + 1.25, (v0 + v1) / 2)), '#fff3a0')
  }
  {
    const [u0, v0, u1, v1] = B.MAQUETA
    const top = F + 0.9
    const ix = idx('maqueta-table')
    use(paper, 'topiary', ix, 'green')
    blk(paper, u0 + 0.2, v0 + 0.2, u1 - 0.2, v1 - 0.2, top, top + 0.06)
    const t = top + 0.06
    use(paper, board('#7eaac0'), ix, 'glass')
    blk(paper, u0 + 3.6, v0 + 0.5, u0 + 5.2, v0 + 1.4, t, t + 0.02)
    use(paper, board('#c56b3e'), ix, 'rust')
    blk(paper, u0 + 0.6, v0 + 1.6, u0 + 3.2, v0 + 2.0, t, t + 0.18)
    use(paper, 'ladle', ix, 'rust')
    cyl(paper, Q(u0 + 4.4, t, v0 + 2.2), Q(u0 + 4.4, t + 0.7, v0 + 2.2), 0.15, 8, 0.12)
    for (const [du, dv] of [[1.0, 0.6], [1.4, 0.7], [1.8, 0.55]] as [number, number][]) cyl(paper, Q(u0 + du, t, v0 + dv), Q(u0 + du, t + 0.75, v0 + dv), 0.04, 5, 0.03)
    use(paper, board('#f1f4f7'), ix, 'bluegrey')
    ball(paper, Q(u0 + 1.9, t + 0.02, v0 + 2.35), 0.22, 8, 4)
    pr.face(signPrint(pr, 'sign:maqueta', [2.2, 0.36], '#2a221d', '#f4e9d4', 'PARQUE FUNDIDORA'), Q((u0 + u1) / 2, F + 0.6, v0), FACE['v-'], [2.2, 0.34])
    for (const [du, dv, f, pose] of [[-1.2, -0.8, 'v+', 'stand'], [0.4, -0.9, 'v+', 'kid'], [1.6, -0.8, 'v+', 'stand'], [3.6, 1.5, 'u-', 'stand'], [-3.6, 1.2, 'u+', 'kid']] as const)
      person((u0 + u1) / 2 + du, F, v0 + dv, FACE[f], pose)
  }
  function sections(i: number) {
    const [u0, v0, u1, v1] = B.BEAMS
    use(paper, 'steelBlue', i, 'steel')
    const n = 4
    for (let layer = 0; layer < 3; layer++) {
      const y = F + layer * 0.3
      for (let k = 0; k < n; k++) {
        const vc = v0 + ((v1 - v0) * (k + 0.5)) / n
        const w = ((v1 - v0) / n) * 0.8
        blk(paper, u0 + layer * 0.3, vc - w / 2, u1 - layer * 0.3, vc + w / 2, y, y + 0.04)
        blk(paper, u0 + layer * 0.3, vc - 0.04, u1 - layer * 0.3, vc + 0.04, y + 0.04, y + 0.26)
        blk(paper, u0 + layer * 0.3, vc - w / 2, u1 - layer * 0.3, vc + w / 2, y + 0.26, y + 0.3)
      }
    }
  }
  // the veteran and the visitors along the mill line
  person(-72, F, -6.0, FACE['v+'], 'stand', true)
  const mr = rng(23)
  for (let k = 0; k < 12; k++) {
    const u = -86 + mr() * 38
    const south = mr() < 0.6
    person(u, F, south ? -6.4 - mr() * 1.2 : 2.3 + mr() * 1.2, south ? FACE['v+'] : FACE['v-'], mr() < 0.25 ? 'kid' : 'stand', mr() < 0.15)
  }
  for (let k = 0; k < 6; k++) person(-120 + mr() * 70, F, 7.5 + mr() * 3, mr() * TAU)
  person(-79.4, F + 0.45, 7.27, FACE['v+'], 'sit')

  // ── the fair ──
  // the food court's stools and diners
  B.FOOD_TABLES.forEach(([u, v], k) => {
    use(paper, 'steel', idx(`food-table-${k + 1}`), 'steel')
    for (const [du, dv, f] of [[0, -1.0, 'v+'], [0, 1.0, 'v-'], [-1.0, 0, 'u+'], [1.0, 0, 'u-']] as const) {
      cyl(paper, Q(u + du, F, v + dv), Q(u + du, F + 0.45, v + dv), 0.18, 6)
      if ((k + du + dv * 3) % 2 === 0 || k % 3 === 0) person(u + du, F + 0.45, v + dv, FACE[f], 'sit')
    }
    // plates
    use(paper, 'tableTop', idx(`food-table-${k + 1}`), 'white')
    cyl(paper, Q(u - 0.2, F + 0.75, v), Q(u - 0.2, F + 0.78, v), 0.16, 8)
    use(paper, board('#f0a630'), idx(`food-table-${k + 1}`), 'accent')
    cyl(paper, Q(u + 0.25, F + 0.75, v + 0.1), Q(u + 0.25, F + 0.95, v + 0.1), 0.06, 6)
  })
  // the queue at the taquería
  for (let k = 0; k < 3; k++) person(14.2 + (k % 2) * 0.3, F, 13.2 - k * 0.7, FACE['v+'])
  // the card-trading tables: stools, players, cards dealt
  B.CARD_TABLES.forEach(([u0, v0, u1, v1], k) => {
    const ix = idx(`card-table-${k + 1}`)
    const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2]
    use(paper, 'steel', ix, 'steel')
    for (const du of [-1.0, 1.0]) for (const s of [-1, 1]) {
      cyl(paper, Q(cu + du, F, cv + s * 1.1), Q(cu + du, F + 0.45, cv + s * 1.1), 0.18, 6)
      if (!(k === 0 && du < 0 && s < 0)) person(cu + du, F + 0.45, cv + s * 1.1, s < 0 ? FACE['v+'] : FACE['v-'], 'sit', (k + du) % 2 === 0 && s > 0)
      for (let c = 0; c < 3; c++) pr.quad(cardPrint(pr, c + k + (du > 0 ? 1 : 0)), Q(cu + du + (c - 1) * 0.28, F + 0.79, cv + s * 0.35), U_DIR, s < 0 ? V_DIR : neg(V_DIR), [0.25, 0.35])
    }
    person(cu, F, cv + 1.9, FACE['v-'])
  })
  pr.face(signPrint(pr, 'sign:cards', [3.6, 0.6], '#7b4fc4', '#f2d23c', 'INTERCAMBIO DE CARTAS'), Q(49.35, F + 0.42, 9.4), FACE['v-'], [3.4, 0.5])
  // the Lotería table: the tablas, the players, the gritón with his card
  {
    const [u0, v0, u1, v1] = B.LOTERIA
    const ix = idx('loteria-table')
    const cv = (v0 + v1) / 2
    use(paper, 'steel', ix, 'steel')
    for (let k = 0; k < 5; k++) {
      const u = u0 + 0.7 + k * 1.4
      for (const s of [-1, 1]) {
        cyl(paper, Q(u, F, cv + s * 1.05), Q(u, F + 0.45, cv + s * 1.05), 0.18, 6)
        if ((k + (s > 0 ? 1 : 0)) % 3 !== 2) person(u, F + 0.45, cv + s * 1.05, s < 0 ? FACE['v+'] : FACE['v-'], 'sit')
        pr.quad(tablaPrint(pr, k * 2 + (s > 0 ? 1 : 0)), Q(u, F + 0.79, cv + s * 0.3), U_DIR, s < 0 ? V_DIR : neg(V_DIR), [0.4, 0.55])
      }
    }
    person(u1 + 0.8, F, cv, FACE['u-'], 'stand', true)
    pr.hang(loteriaPrint(pr, 'EL GALLO', '1', GALLO), Q(u1 + 0.75, F + 1.95, cv - 0.1), FACE['u-'], [0.42, 0.63])
    pr.face(signPrint(pr, 'sign:loteria', [3.0, 0.6], '#f2d23c', '#b5172f', '¡LOTERÍA!'), Q((u0 + u1) / 2, F + 0.42, v0), FACE['v-'], [2.8, 0.5])
    pr.quad(loteriaPrint(pr, 'EL CORAZÓN', '27', CORAZON), Q(u1 - 0.5, F + 0.79, cv), U_DIR, V_DIR, [0.4, 0.6])
  }
  // the kids' corner: the star piñata on its rope (it turns), the kids round it
  {
    const { u, v, y } = B.PINATA
    const ix = idx('kids-mat')
    const c = Q(u, y - 0.55, v)
    use(paper, 'rope', ix, 'white')
    strut(paper, Q(u, y, v), Q(u, B.yAisle(v) - B.CT + 0.05, v), 0.03, 0.03, U_DIR)
    use(pin, board('#d9479b'), ix, 'accent')
    ball(pin, c, 0.55, 10, 7)
    const tips = ['#f2d23c', '#2f8fce', '#3fae72', '#f0a630', '#e2423b', '#7b4fc4']
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      const d: V3 = add(mul(U_DIR, Math.cos(a)), mul(V_DIR, Math.sin(a)))
      use(pin, board(tips[k]!), ix, 'accent')
      cyl(pin, add(c, mul(d, 0.42)), add(c, mul(d, 1.3)), 0.24, 8, 0.03)
      use(pin, board(tips[(k + 2) % 6]!), ix, 'accent')
      // the tissue tassel at its tip
      cyl(pin, add(c, mul(d, 1.28)), add(add(c, mul(d, 1.3)), [0, -0.45, 0]), 0.06, 5, 0.12)
    }
    use(pin, board('#f2d23c'), ix, 'accent')
    cyl(pin, add(c, [0, -0.42, 0]), add(c, [0, -1.25, 0]), 0.24, 8, 0.03)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.3
      const at = Q(u + Math.cos(a) * 2.3, F + 0.06, v + Math.sin(a) * 2.0)
      person(u + Math.cos(a) * 2.3, F + 0.06, v + Math.sin(a) * 2.0, Math.atan2(c[0] - at[0], c[2] - at[2]), 'kid', k === 2 || k === 5)
    }
    // the stick, held up by one of them
    use(paper, 'wood', ix, 'accent')
    const a = (2 / 8) * TAU + 0.3
    const hand = Q(u + Math.cos(a) * 2.3, F + 0.06 + 1.0, v + Math.sin(a) * 2.0)
    strut(paper, hand, Q(u + Math.cos(a) * 1.4, F + 1.9, v + Math.sin(a) * 1.25), 0.05, 0.05)
    person(u - 3.2, F + 0.06, v + 3.0, FACE['v-'])
    pr.face(signPrint(pr, 'sign:kids', [2.6, 0.7], '#6cbf4a', '#fdf6e3', 'RINCÓN INFANTIL'), Q(u, 4.6, B.IV1), FACE['v-'], [2.6, 0.7])
  }
  // the fair's walkers on the carpets
  const fr = rng(31)
  for (let k = 0; k < 30; k++) {
    const [[u0, v0, u1, v1]] = B.CARPETS[k % 2]!
    person(u0 + 1 + fr() * (u1 - u0 - 2), F + 0.06, v0 + 0.8 + fr() * (v1 - v0 - 1.6), fr() * TAU, fr() < 0.2 ? 'kid' : 'stand', fr() < 0.1)
  }
  for (let k = 0; k < 8; k++) person(70 + fr() * 14, F, -14 + fr() * 18, fr() * TAU, fr() < 0.2 ? 'kid' : 'stand')

  // ── the stage ──
  function steps(p: Extract<Part, { kind: 'stair' }>, i: number) {
    use(paper, 'stageWood', i, 'concrete')
    const n = 3
    const [lo, hi] = [p.from, p.to]
    const ua = B.STAGE[0] - 1.8
    const v = B.STAGE_STEPS[Number(p.id.slice(-1)) - 1]!
    for (let k = 0; k < n; k++) {
      const u = ua + (1.8 * k) / n
      blk(paper, u, v - B.STEP_W / 2, B.STAGE[0], v + B.STEP_W / 2, lo[1], lo[1] + ((hi[1] - lo[1]) * (k + 1)) / n)
    }
  }
  pr.def('backdrop', [10.6, 4.6], (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H)
    grd.addColorStop(0, '#7b2fa0')
    grd.addColorStop(1, '#d9479b')
    g.fillStyle = grd
    g.fillRect(0, 0, W, H)
    const cols = ['#f2d23c', '#2f8fce', '#3fae72', '#f0a630', '#e2423b']
    for (let k = 0; k < 22; k++) {
      g.fillStyle = cols[k % cols.length]!
      g.beginPath()
      g.moveTo((k / 22) * W, 0)
      g.lineTo(((k + 1) / 22) * W, 0)
      g.lineTo(((k + 0.5) / 22) * W, H * 0.12)
      g.fill()
    }
    fit(g, 'FERIA FUNDIDORA', W / 2, H * 0.45, W * 0.86, H * 0.3, '#fff4d0', 900)
    fit(g, 'MÚSICA · BAILE · PIÑATAS', W / 2, H * 0.72, W * 0.7, H * 0.12, '#fff4d0', 700)
  }, '#7b2fa0')
  pr.face('backdrop', Q(B.BACKDROP[0], B.STAGE_Y + 3.0, (B.BACKDROP[1] + B.BACKDROP[3]) / 2), FACE['u-'], [10.6, 4.6])
  B.SPEAKERS.forEach(([u0, v0, , v1]) => {
    pr.def('speaker-face', [1.2, 1.9], (g, W, H) => {
      g.fillStyle = '#222326'
      g.fillRect(0, 0, W, H)
      g.fillStyle = '#4a4b50'
      for (const [y, rr] of [[0.25, 0.28], [0.65, 0.4]] as [number, number][]) {
        g.beginPath()
        g.arc(W / 2, H * y, W * rr, 0, TAU)
        g.fill()
      }
    }, '#222326')
    pr.face('speaker-face', Q(u0, B.STAGE_Y + 0.95, (v0 + v1) / 2), FACE['u-'], [1.1, 1.8])
  })
  // the band: a drum kit, mic stands, four musicians; dancers on the floor before the stage
  {
    const y = B.STAGE_Y
    use(paper, 'red', idx('stage'), 'accent')
    cyl(paper, Q(115, y + 0.4, -1.8), Q(115.35, y + 0.4, -1.8), 0.4, 10)
    cyl(paper, Q(114.8, y, -1.0), Q(114.8, y + 0.5, -1.0), 0.22, 8)
    cyl(paper, Q(114.8, y, -2.6), Q(114.8, y + 0.45, -2.6), 0.2, 8)
    use(paper, 'brass', idx('stage'), 'steel')
    for (const dv of [-0.4, 0.4]) {
      cyl(paper, Q(114.5, y, -1.8 + dv * 3), Q(114.5, y + 1.2, -1.8 + dv * 3), 0.02, 4)
      cyl(paper, Q(114.5, y + 1.2, -1.8 + dv * 3), Q(114.5, y + 1.22, -1.8 + dv * 3), 0.3, 8)
    }
    use(paper, 'steel', idx('stage'), 'steel')
    for (const v of [-4.5, -1.8, 1.0]) cyl(paper, Q(110.6, y, v), Q(110.6, y + 1.5, v), 0.02, 4)
    for (const [u, v, w] of [[111.0, -4.5, true], [111.0, 1.0, false], [116.0, -1.8, false], [111.0, -1.8, true]] as const) person(u, y, v, FACE['u-'], 'stand', w)
    const dr = rng(41)
    for (let k = 0; k < 16; k++) person(100.5 + dr() * 6, F, -7.5 + dr() * 11, FACE['u+'] + (dr() - 0.5) * 0.8, dr() < 0.2 ? 'kid' : 'stand', dr() < 0.45)
    // the lights on the truss
    for (let k = 0; k < 6; k++) {
      const v = B.TOWERS[0]![1] + 1.4 + k * ((B.TOWERS[1]![1] - B.TOWERS[0]![1] - 2.8) / 5)
      use(paper, 'truss', idx('light-truss'), 'steel')
      const top = Q(B.TOWERS[0]![0], B.TOWER_TOP - 0.4, v)
      const lamp = Q(B.TOWERS[0]![0] + 0.25, B.TOWER_TOP - 0.85, v)
      strut(paper, top, lamp, 0.04, 0.04)
      cyl(paper, lamp, Q(B.TOWERS[0]![0] + 0.55, B.TOWER_TOP - 1.15, v), 0.16, 8, 0.2)
      glow.add(new THREE.SphereGeometry(0.15, 6, 3).translate(...Q(B.TOWERS[0]![0] + 0.55, B.TOWER_TOP - 1.15, v)), ['#ff4fa3', '#ffd23c', '#3cc8ff'][k % 3]!)
    }
    person(86.4, F, -1.55, FACE['u+'])
    pr.face(signPrint(pr, 'sign:foh', [1.4, 0.3], '#222326', '#3cc8ff', 'AUDIO · LUCES'), Q(B.FOH[0], F + 0.7, (B.FOH[1] + B.FOH[3]) / 2), FACE['u-'], [1.3, 0.28])
  }
  // the chairs and their audience
  function chairs(p: Part, i: number) {
    if (p.kind !== 'box') return
    const m = /chairs-(\d+)-(\d+)/.exec(p.id)!
    const u = B.CHAIR_ROWS[Number(m[1]) - 1]!
    const [v0, v1] = B.CHAIR_BLOCKS[Number(m[2]) - 1]!
    const n = Math.floor((v1 - v0) / B.CHAIR_PITCH)
    const cr = rng(i)
    for (let k = 0; k < n; k++) {
      const v = v0 + B.CHAIR_PITCH * (k + 0.5) + (v1 - v0 - n * B.CHAIR_PITCH) / 2
      use(paper, 'chair', i, 'accent')
      blk(paper, u + 0.04, v - 0.22, u + 0.48, v + 0.22, F + 0.42, F + 0.46)
      blk(paper, u, v - 0.22, u + 0.05, v + 0.22, F + 0.46, F + 0.85)
      use(paper, 'steel', i, 'steel')
      paper.face([Q(u + 0.02, F, v - 0.2), Q(u + 0.46, F, v - 0.2), Q(u + 0.46, F + 0.42, v - 0.2), Q(u + 0.02, F + 0.42, v - 0.2)])
      paper.face([Q(u + 0.02, F, v + 0.2), Q(u + 0.46, F, v + 0.2), Q(u + 0.46, F + 0.42, v + 0.2), Q(u + 0.02, F + 0.42, v + 0.2)])
      if (cr() < 0.62) person(u + 0.22, F + 0.46, v, FACE['u+'], 'sit', cr() < 0.12)
    }
  }

  // ── the meshes ──
  const paperMat = mosaicMaterial()
  const groundLayer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -2 * k })
  const prints = pr.build()
  const meshes: InteriorBuilt['meshes'] = []
  let triangles = 0
  const push = (m: InteriorBuilt['meshes'][number]) => {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  push({ geometry: paper.build(), material: paperMat })
  push({ geometry: floor.build(), material: groundLayer(1) })
  push({ geometry: inlay.build(), material: groundLayer(2) })
  push({ geometry: glass.build(), material: gridGlass() })
  push({ geometry: prints.geometry('main')!, material: prints.material })
  push({ geometry: glow.build(), material: new THREE.MeshBasicMaterial({ vertexColors: true }) })
  push({ geometry: peopleGeometry(people), material: peopleMaterial() })
  push({ geometry: roof.build(), material: paperMat, ceiling: ROOFWORK })
  push({ geometry: prints.geometry('roof')!, material: prints.material, ceiling: ROOFWORK })
  push({ geometry: ceilHi.build(), material: paperMat, ceiling: under(B.V_HI1) })
  push({ geometry: ceilLo.build(), material: paperMat, ceiling: B.H_NORTH })
  // what turns
  const fl = B.FLY
  push({ geometry: fly.build(), material: paperMat, spin: { pivot: Q(fl.u, fl.y, fl.v), axis: U_DIR, rate: TAU / 7 } })
  const dspin = { pivot: Q(drumAt.u, 0, drumAt.v), axis: UP, rate: TAU / 24 }
  push({ geometry: drum.build(), material: paperMat, spin: dspin })
  push({ geometry: prints.geometry('drum')!, material: prints.material, spin: dspin })
  push({ geometry: pin.build(), material: paperMat, spin: { pivot: Q(B.PINATA.u, 0, B.PINATA.v), axis: UP, rate: TAU / 16 } })
  const hw = B.HANDWHEEL
  push({ geometry: wheel.build(), material: paperMat, spin: { pivot: Q(hw.u, hw.y, hw.v), axis: V_DIR, rate: TAU / 3 } })
  for (const [k, sh] of Object.entries({ paper, roof, floor, inlay, glass, ceilHi, ceilLo, fly, drum, pin, wheel })) if (sh.untagged) console.warn(`[naveLewis inside] ${sh.untagged} untagged vertices on the ${k} sheet`)
  return { meshes, triangles }
}

type Facing = B.Facing
