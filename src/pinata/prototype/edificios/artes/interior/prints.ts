// PROTOTYPE — the Centro de las Artes's interiors: every printed thing on one canvas atlas (one texture, two draw calls:
// the lit prints and the glowing ones), painted here at build time. The film stills on the cinemas' screens (piñatas,
// crisp: the burro before Horno 3 and the Cerro de la Silla at sunset, a fox under the moon over the chimneys, a colibrí
// in the garden), the coming-attractions posters, the Fototeca's photographs (sepia and black-and-white Fundidora: the
// furnaces, the workers, the Cerro, portraits, streets; the contest's colour prints upstairs), Galería 1's landscape
// paintings, the Taller's canvases half done, the signs (the kit's sign print's lettering: bold, centred, on a board), a
// Lotería card, the dulcería's menu, the photo booth's strip. Each painter fills its own rectangle.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'

type G = CanvasRenderingContext2D
export interface Rect {
  u0: number
  v0: number
  u1: number
  v1: number
}

/** a seeded random (xorshift) */
export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

const PAD = 6

/** the atlas: rectangles packed in shelves, each painted by its own function */
export class Atlas {
  readonly cv: HTMLCanvasElement
  private g: G
  private x = 0
  private y = 0
  private row = 0
  constructor(readonly W = 2048, readonly H = 2048) {
    this.cv = trackCanvas(document.createElement('canvas'), 'interior prints')
    this.cv.width = W
    this.cv.height = H
    this.g = this.cv.getContext('2d')!
    this.g.fillStyle = '#808080'
    this.g.fillRect(0, 0, W, H)
  }

  /** a w × h px rectangle, painted by `draw` (in its own coordinates); its UVs */
  add(w: number, h: number, draw: (g: G, w: number, h: number) => void): Rect {
    w = Math.round(w)
    h = Math.round(h)
    if (this.x + w + PAD * 2 > this.W) {
      this.x = 0
      this.y += this.row
      this.row = 0
    }
    if (this.y + h + PAD * 2 > this.H) throw new Error('artes interior: the prints atlas is full')
    const x = this.x + PAD
    const y = this.y + PAD
    const g = this.g
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.rect(0, 0, w, h)
    g.clip()
    draw(g, w, h)
    g.restore()
    // the padding takes the edge's colours, so the mipmaps never bleed a neighbour in
    g.drawImage(this.cv, x, y, w, 1, x, y - PAD, w, PAD)
    g.drawImage(this.cv, x, y + h - 1, w, 1, x, y + h, w, PAD)
    g.drawImage(this.cv, x, y - PAD, 1, h + PAD * 2, x - PAD, y - PAD, PAD, h + PAD * 2)
    g.drawImage(this.cv, x + w - 1, y - PAD, 1, h + PAD * 2, x + w, y - PAD, PAD, h + PAD * 2)
    this.x += w + PAD * 2
    this.row = Math.max(this.row, h + PAD * 2)
    return { u0: x / this.W, u1: (x + w) / this.W, v0: 1 - (y + h) / this.H, v1: 1 - y / this.H }
  }

  texture() {
    const tex = new THREE.CanvasTexture(this.cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    tex.generateMipmaps = true
    tex.minFilter = THREE.LinearMipmapLinearFilter
    return tex
  }
}

/** flat prints: quads with UVs into the atlas, each facing its way, `out` proud of where it's laid */
export class Prints {
  private pos: number[] = []
  private uv: number[] = []
  private nrm: number[] = []
  /** a print centred on `c`, facing `n` (unit, level or not), w × h, its up `up` (default the world's) */
  quad(c: V3, n: V3, w: number, h: number, r: Rect, out = 0.04, up: V3 = [0, 1, 0]) {
    // the viewer's right: up × n
    let rx = up[1] * n[2] - up[2] * n[1]
    let ry = up[2] * n[0] - up[0] * n[2]
    let rz = up[0] * n[1] - up[1] * n[0]
    const rl = Math.hypot(rx, ry, rz) || 1
    rx /= rl
    ry /= rl
    rz /= rl
    // the print's own up: n × right
    const ux = n[1] * rz - n[2] * ry
    const uy = n[2] * rx - n[0] * rz
    const uz = n[0] * ry - n[1] * rx
    const o: V3 = [c[0] + n[0] * out, c[1] + n[1] * out, c[2] + n[2] * out]
    const P = (i: number, j: number) => [o[0] + rx * (w / 2) * i + ux * (h / 2) * j, o[1] + ry * (w / 2) * i + uy * (h / 2) * j, o[2] + rz * (w / 2) * i + uz * (h / 2) * j]
    const a = P(-1, -1)
    const b = P(1, -1)
    const cc = P(1, 1)
    const d = P(-1, 1)
    this.pos.push(...a, ...b, ...cc, ...a, ...cc, ...d)
    this.uv.push(r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v0, r.u1, r.v1, r.u0, r.v1)
    for (let k = 0; k < 6; k++) this.nrm.push(n[0], n[1], n[2])
  }
  get triangles() {
    return this.pos.length / 9
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.computeBoundingSphere()
    return g
  }
}

// ── painting helpers ─────────────────────────────────────────────────────────────────────────────────────────────

const FONT = (s: number, w = 800) => `${w} ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`
const poly = (g: G, pts: [number, number][], fill: string) => {
  g.fillStyle = fill
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fill()
}
const sky = (g: G, w: number, h: number, stops: string[]) => {
  const gr = g.createLinearGradient(0, 0, 0, h)
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c))
  g.fillStyle = gr
  g.fillRect(0, 0, w, h)
}
/** a word fitted to a width, centred at (x, y) on its baseline */
function word(g: G, text: string, x: number, y: number, size: number, maxW: number, color: string, weight = 800) {
  let s = size
  g.font = FONT(s, weight)
  while (g.measureText(text).width > maxW && s > 6) g.font = FONT((s *= 0.94), weight)
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillText(text, x, y)
}

/** the Cerro de la Silla's saddle across a band (x0…x1, foot at y, its peaks h tall) */
function cerro(g: G, x0: number, x1: number, y: number, h: number, fill: string) {
  const W = x1 - x0
  const pts: [number, number][] = [[x0, y], [x0 + W * 0.1, y - h * 0.35], [x0 + W * 0.28, y - h * 0.82], [x0 + W * 0.36, y - h], [x0 + W * 0.45, y - h * 0.7], [x0 + W * 0.56, y - h * 0.62], [x0 + W * 0.66, y - h * 0.86], [x0 + W * 0.72, y - h * 0.95], [x0 + W * 0.84, y - h * 0.55], [x1, y - h * 0.2], [x1, y]]
  poly(g, pts, fill)
}
/** Horno 3's silhouette: the furnace, its stoves, the skip tower, the stack */
function horno(g: G, x: number, y: number, s: number, fill: string) {
  g.fillStyle = fill
  g.fillRect(x - 0.12 * s, y - 0.62 * s, 0.24 * s, 0.62 * s)
  poly(g, [[x - 0.16 * s, y - 0.62 * s], [x + 0.16 * s, y - 0.62 * s], [x + 0.09 * s, y - 0.8 * s], [x - 0.09 * s, y - 0.8 * s]], fill)
  g.fillRect(x - 0.03 * s, y - 1.0 * s, 0.06 * s, 0.22 * s)
  for (const k of [0, 1, 2]) {
    const sx = x + (0.26 + k * 0.13) * s
    g.fillRect(sx - 0.05 * s, y - 0.5 * s, 0.1 * s, 0.5 * s)
    g.beginPath()
    g.arc(sx, y - 0.5 * s, 0.05 * s, Math.PI, 0)
    g.fill()
  }
  // the skip's incline and the stack
  poly(g, [[x - 0.6 * s, y], [x - 0.52 * s, y], [x - 0.1 * s, y - 0.72 * s], [x - 0.16 * s, y - 0.74 * s]], fill)
  g.fillRect(x - 0.42 * s, y - 0.95 * s, 0.05 * s, 0.95 * s)
}
/** horizontal fringed stripes filling a rectangle (a piñata's paper), in turn through the colours */
function fringe(g: G, x: number, y: number, w: number, h: number, colors: string[], band: number, seed = 1) {
  const r = rng(seed)
  const n = Math.ceil(h / band)
  for (let i = 0; i < n; i++) {
    const y0 = y + i * band
    g.fillStyle = colors[i % colors.length]!
    g.beginPath()
    g.moveTo(x, y0)
    g.lineTo(x + w, y0)
    const yb = Math.min(y + h, y0 + band * 1.25)
    const teeth = Math.max(3, Math.round(w / (band * 0.45)))
    for (let k = teeth; k >= 0; k--) g.lineTo(x + (w * k) / teeth, yb - (k % 2 ? band * (0.25 + r() * 0.15) : 0))
    g.closePath()
    g.fill()
  }
}
/** a burro piñata standing on (x, y), s tall at the back */
function burro(g: G, x: number, y: number, s: number, colors: string[]) {
  const bw = s * 1.35
  const bh = s * 0.62
  // legs, tail
  for (const dx of [0.12, 0.32, 0.92, 1.12]) fringe(g, x + dx * s, y - s * 0.42, s * 0.16, s * 0.42, colors.slice(2), s * 0.08, 3)
  poly(g, [[x, y - s * 0.75], [x - s * 0.22, y - s * 0.35], [x - s * 0.12, y - s * 0.33], [x + s * 0.04, y - s * 0.68]], colors[3]!)
  // the body, the neck and head, the ears
  g.save()
  g.beginPath()
  g.roundRect(x, y - s * 0.42 - bh, bw, bh, s * 0.18)
  g.clip()
  fringe(g, x, y - s * 0.42 - bh, bw, bh, colors, s * 0.1, 5)
  g.restore()
  g.save()
  g.beginPath()
  g.moveTo(x + bw * 0.85, y - s * 0.42 - bh * 0.6)
  g.lineTo(x + bw * 1.02, y - s * 1.5)
  g.lineTo(x + bw * 1.22, y - s * 1.42)
  g.lineTo(x + bw * 1.05, y - s * 0.42 - bh * 0.2)
  g.closePath()
  g.clip()
  fringe(g, x + bw * 0.8, y - s * 1.6, bw * 0.5, s * 1.2, colors.slice(1), s * 0.09, 7)
  g.restore()
  g.save()
  g.beginPath()
  g.roundRect(x + bw * 0.98, y - s * 1.62, s * 0.62, s * 0.34, s * 0.12)
  g.clip()
  fringe(g, x + bw * 0.98, y - s * 1.62, s * 0.62, s * 0.34, colors.slice(4), s * 0.09, 9)
  g.restore()
  for (const dx of [0.02, 0.16]) poly(g, [[x + bw * 1.02 + dx * s, y - s * 1.58], [x + bw * 1.0 + dx * s, y - s * 2.05], [x + bw * 1.1 + dx * s, y - s * 1.6]], colors[(dx > 0.1 ? 1 : 0)]!)
  // the eye
  g.fillStyle = '#1a1414'
  g.beginPath()
  g.arc(x + bw * 1.06 + s * 0.3, y - s * 1.5, s * 0.04, 0, Math.PI * 2)
  g.fill()
}
/** a seven-point star piñata, centred, radius r */
function star(g: G, cx: number, cy: number, r: number, colors: string[]) {
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 - Math.PI / 2
    const a0 = a - 0.26
    const a1 = a + 0.26
    poly(g, [[cx + Math.cos(a0) * r * 0.42, cy + Math.sin(a0) * r * 0.42], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a1) * r * 0.42, cy + Math.sin(a1) * r * 0.42]], colors[k % colors.length]!)
    // the tassel
    g.fillStyle = colors[(k + 3) % colors.length]!
    g.fillRect(cx + Math.cos(a) * r - r * 0.04, cy + Math.sin(a) * r, r * 0.08, r * 0.22)
  }
  g.fillStyle = '#f4ead2'
  g.beginPath()
  g.arc(cx, cy, r * 0.46, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = colors[0]!
  g.lineWidth = r * 0.06
  for (let k = 1; k < 4; k++) {
    g.beginPath()
    g.arc(cx, cy, r * 0.12 * k, 0, Math.PI * 2)
    g.stroke()
  }
}
const BRIGHT = ['#ec4f9a', '#f39a2a', '#f6d33c', '#3fb56a', '#2f8fd8', '#8a55cc', '#e2423b']

// ── the film stills ──────────────────────────────────────────────────────────────────────────────────────────────

/** a screen's still: letterboxed, a subtitle in the bar */
export function still(kind: 'burro' | 'zorro' | 'colibri') {
  return (g: G, w: number, h: number) => {
    const bar = h * 0.08
    const H = h - bar * 2
    g.save()
    g.translate(0, bar)
    if (kind === 'burro') {
      sky(g, w, H, ['#3b2a6b', '#c6457a', '#f28a3c', '#f9c75b'])
      g.fillStyle = '#fff3c4'
      g.beginPath()
      g.arc(w * 0.62, H * 0.62, H * 0.13, 0, Math.PI * 2)
      g.fill()
      cerro(g, w * 0.3, w * 1.05, H * 0.8, H * 0.5, '#5b2e5e')
      horno(g, w * 0.2, H * 0.82, H * 0.62, '#2b1b33')
      poly(g, [[0, H * 0.8], [w, H * 0.78], [w, H], [0, H]], '#2f5a3a')
      for (let k = 0; k < 40; k++) {
        const r = rng(k + 11)
        g.fillStyle = BRIGHT[k % 7]!
        g.fillRect(r() * w, r() * H * 0.7, H * 0.012, H * 0.03)
      }
      burro(g, w * 0.38, H * 0.97, H * 0.32, BRIGHT)
      star(g, w * 0.83, H * 0.28, H * 0.16, BRIGHT)
    } else if (kind === 'zorro') {
      sky(g, w, H, ['#0d1633', '#1f2f5c', '#3a4f7a'])
      g.fillStyle = '#f4f0d8'
      g.beginPath()
      g.arc(w * 0.75, H * 0.25, H * 0.12, 0, Math.PI * 2)
      g.fill()
      for (let k = 0; k < 60; k++) {
        const r = rng(k + 3)
        g.fillStyle = '#f4f0d8'
        g.fillRect(r() * w, r() * H * 0.5, 2, 2)
      }
      for (const [x, hh] of [[0.1, 0.62], [0.16, 0.7], [0.22, 0.58], [0.88, 0.66], [0.94, 0.55]] as [number, number][]) {
        g.fillStyle = '#121a2e'
        g.fillRect(w * x, H * (1 - hh), w * 0.03, H * hh)
      }
      poly(g, [[0, H * 0.85], [w * 0.3, H * 0.7], [w * 0.6, H * 0.74], [w, H * 0.8], [w, H], [0, H]], '#1d3a2c')
      // the fox piñata on the hill
      const fx = w * 0.45
      const fy = H * 0.72
      const s = H * 0.3
      g.save()
      g.beginPath()
      g.ellipse(fx, fy - s * 0.35, s * 0.55, s * 0.32, 0, 0, Math.PI * 2)
      g.clip()
      fringe(g, fx - s * 0.6, fy - s * 0.7, s * 1.2, s * 0.7, ['#f08a24', '#e2662b', '#f6b23c'], s * 0.09, 4)
      g.restore()
      poly(g, [[fx + s * 0.35, fy - s * 0.5], [fx + s * 0.8, fy - s * 0.62], [fx + s * 0.5, fy - s * 0.25]], '#f08a24')
      poly(g, [[fx + s * 0.42, fy - s * 0.58], [fx + s * 0.5, fy - s * 0.95], [fx + s * 0.6, fy - s * 0.6]], '#e2662b')
      poly(g, [[fx + s * 0.6, fy - s * 0.6], [fx + s * 0.72, fy - s * 0.9], [fx + s * 0.76, fy - s * 0.6]], '#e2662b')
      poly(g, [[fx - s * 0.5, fy - s * 0.4], [fx - s * 1.0, fy - s * 0.65], [fx - s * 0.9, fy - s * 0.3]], '#f6f0e0')
      g.fillStyle = '#111'
      g.beginPath()
      g.arc(fx + s * 0.58, fy - s * 0.5, s * 0.03, 0, Math.PI * 2)
      g.fill()
    } else {
      sky(g, w, H, ['#7fd0f0', '#bfe8f6', '#eaf7f2'])
      poly(g, [[0, H * 0.7], [w * 0.4, H * 0.62], [w, H * 0.68], [w, H], [0, H]], '#5ab55a')
      for (let k = 0; k < 18; k++) {
        const r = rng(k + 21)
        const x = r() * w
        const y = H * (0.75 + r() * 0.22)
        g.fillStyle = '#2f7a3a'
        g.fillRect(x - 2, y - H * 0.08, 4, H * 0.08)
        g.fillStyle = BRIGHT[k % 7]!
        g.beginPath()
        g.arc(x, y - H * 0.09, H * 0.03, 0, Math.PI * 2)
        g.fill()
      }
      // the colibrí piñata, hovering at a flower
      const cx = w * 0.5
      const cy = H * 0.42
      const s = H * 0.25
      poly(g, [[cx - s * 0.2, cy - s * 0.1], [cx - s * 0.9, cy - s * 0.9], [cx - s * 0.1, cy - s * 0.35]], '#8fd6c8')
      poly(g, [[cx + s * 0.05, cy - s * 0.1], [cx + s * 0.5, cy - s * 1.0], [cx + s * 0.25, cy - s * 0.25]], '#6cc0b2')
      g.save()
      g.beginPath()
      g.ellipse(cx, cy, s * 0.48, s * 0.24, -0.35, 0, Math.PI * 2)
      g.clip()
      fringe(g, cx - s * 0.5, cy - s * 0.4, s, s * 0.8, ['#1f9e9a', '#2fb38f', '#e2507f'], s * 0.1, 8)
      g.restore()
      g.strokeStyle = '#2b2522'
      g.lineWidth = s * 0.04
      g.beginPath()
      g.moveTo(cx + s * 0.42, cy - s * 0.2)
      g.lineTo(cx + s * 0.95, cy - s * 0.42)
      g.stroke()
      poly(g, [[cx - s * 0.42, cy + s * 0.12], [cx - s * 0.85, cy + s * 0.32], [cx - s * 0.8, cy + s * 0.05]], '#e2507f')
    }
    g.restore()
    g.fillStyle = '#050505'
    g.fillRect(0, 0, w, bar)
    g.fillRect(0, h - bar, w, bar)
    const sub = kind === 'burro' ? '—¡Dale, dale, dale! ¡No pierdas el tino!' : kind === 'zorro' ? '—El zorro sabe dónde caen los dulces.' : '—Una flor más y nos vamos.'
    word(g, sub, w / 2, h - bar * 0.28, bar * 0.62, w * 0.8, '#f6e9a8', 600)
  }
}

/** the Teatro's backdrop: the Cerro de la Silla at dusk under papel picado, the stage's name */
export function backdrop(g: G, w: number, h: number) {
  sky(g, w, h, ['#2a2a5a', '#7a3a7a', '#f08a5a', '#f6c86a'])
  cerro(g, w * 0.05, w * 0.95, h * 0.82, h * 0.48, '#3a2448')
  poly(g, [[0, h * 0.82], [w, h * 0.8], [w, h], [0, h]], '#24402e')
  for (let row = 0; row < 2; row++) {
    const y = h * (0.04 + row * 0.14)
    g.strokeStyle = '#2b2522'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(w, y)
    g.stroke()
    for (let k = 0; k < 24; k++) {
      g.fillStyle = BRIGHT[(k + row * 3) % 7]!
      g.fillRect((w * k) / 24 + 3, y, w / 24 - 6, h * 0.1)
    }
  }
  star(g, w * 0.82, h * 0.42, h * 0.13, BRIGHT)
  word(g, 'TEATRO DE LAS ARTES', w / 2, h * 0.96, h * 0.09, w * 0.7, '#f6e9a8')
}

// ── the posters ──────────────────────────────────────────────────────────────────────────────────────────────────

const POSTERS: { title: string; bg: [string, string]; ink: string; motif: 'burro' | 'star' | 'fox' | 'horno' | 'fish' | 'candy' }[] = [
  { title: 'EL BURRO DE ACERO', bg: ['#f39a2a', '#c6457a'], ink: '#fff6dc', motif: 'burro' },
  { title: 'NOCHE DE PIÑATAS', bg: ['#14204a', '#5b2e8e'], ink: '#f6d33c', motif: 'star' },
  { title: 'ZORRO DEL CERRO', bg: ['#1f6f6a', '#0f3b3a'], ink: '#f39a2a', motif: 'fox' },
  { title: 'EL HORNO ALTO', bg: ['#2b1b33', '#b03a2e'], ink: '#f6e9a8', motif: 'horno' },
  { title: 'PEZ DE PAPEL', bg: ['#2f8fd8', '#7fd0f0'], ink: '#fff', motif: 'fish' },
  { title: 'CARAMELO', bg: ['#ec4f9a', '#f6d33c'], ink: '#2b1b33', motif: 'candy' },
]
export const POSTER_COUNT = POSTERS.length

export function poster(i: number) {
  const p = POSTERS[i % POSTERS.length]!
  return (g: G, w: number, h: number) => {
    sky(g, w, h, [p.bg[0], p.bg[1]])
    const cx = w / 2
    const cy = h * 0.46
    if (p.motif === 'burro') burro(g, w * 0.12, h * 0.68, h * 0.2, BRIGHT)
    else if (p.motif === 'star') star(g, cx, cy, w * 0.36, BRIGHT)
    else if (p.motif === 'horno') {
      cerro(g, 0, w, h * 0.66, h * 0.25, 'rgba(0,0,0,0.35)')
      horno(g, cx, h * 0.7, h * 0.5, '#1a1014')
    } else if (p.motif === 'fox') {
      poly(g, [[cx - w * 0.3, cy - h * 0.12], [cx, cy + h * 0.22], [cx + w * 0.3, cy - h * 0.12], [cx + w * 0.22, cy - h * 0.3], [cx + w * 0.1, cy - h * 0.15], [cx - w * 0.1, cy - h * 0.15], [cx - w * 0.22, cy - h * 0.3]], '#f08a24')
      poly(g, [[cx - w * 0.12, cy + h * 0.02], [cx, cy + h * 0.22], [cx + w * 0.12, cy + h * 0.02]], '#f6f0e0')
      g.fillStyle = '#111'
      for (const d of [-1, 1]) {
        g.beginPath()
        g.arc(cx + d * w * 0.1, cy - h * 0.04, w * 0.025, 0, Math.PI * 2)
        g.fill()
      }
    } else if (p.motif === 'fish') {
      g.save()
      g.beginPath()
      g.ellipse(cx - w * 0.05, cy, w * 0.3, h * 0.12, 0, 0, Math.PI * 2)
      g.clip()
      fringe(g, cx - w * 0.4, cy - h * 0.14, w * 0.7, h * 0.28, ['#f39a2a', '#f6d33c', '#e2423b'], h * 0.03, 2)
      g.restore()
      poly(g, [[cx + w * 0.22, cy], [cx + w * 0.42, cy - h * 0.1], [cx + w * 0.42, cy + h * 0.1]], '#e2423b')
    } else {
      for (let k = 0; k < 14; k++) {
        const r = rng(k + 40)
        g.fillStyle = BRIGHT[k % 7]!
        g.save()
        g.translate(w * (0.15 + r() * 0.7), h * (0.2 + r() * 0.45))
        g.rotate(r() * 3)
        g.fillRect(-w * 0.07, -h * 0.025, w * 0.14, h * 0.05)
        poly(g, [[-w * 0.07, 0], [-w * 0.12, -h * 0.03], [-w * 0.12, h * 0.03]], BRIGHT[(k + 2) % 7]!)
        poly(g, [[w * 0.07, 0], [w * 0.12, -h * 0.03], [w * 0.12, h * 0.03]], BRIGHT[(k + 2) % 7]!)
        g.restore()
      }
    }
    word(g, p.title, cx, h * 0.84, h * 0.085, w * 0.88, p.ink)
    word(g, 'CINETECA NUEVO LEÓN · PRÓXIMAMENTE', cx, h * 0.93, h * 0.032, w * 0.86, p.ink, 600)
    g.strokeStyle = p.ink
    g.lineWidth = w * 0.015
    g.strokeRect(w * 0.04, h * 0.03, w * 0.92, h * 0.94)
  }
}

// ── the photographs ──────────────────────────────────────────────────────────────────────────────────────────────

/** a photograph on a white mat: Fundidora in sepia or black and white, or (`color`) the contest's prints upstairs */
export function photo(seed: number, mode: 'sepia' | 'bw' | 'color') {
  return (g: G, w: number, h: number) => {
    const r = rng(seed * 7 + 1)
    g.fillStyle = '#f5f2ea'
    g.fillRect(0, 0, w, h)
    const m = Math.round(Math.min(w, h) * 0.1)
    g.save()
    g.translate(m, m)
    const W = w - m * 2
    const H = h - m * 2
    g.beginPath()
    g.rect(0, 0, W, H)
    g.clip()
    const tone = (v: number) => {
      // v 0…1 → the photo's tone
      if (mode === 'sepia') return `rgb(${Math.round(60 + v * 175)},${Math.round(42 + v * 150)},${Math.round(28 + v * 118)})`
      const k = Math.round(25 + v * 210)
      return `rgb(${k},${k},${k})`
    }
    const scene = Math.floor(r() * 5)
    if (mode === 'color') {
      // the contest: an agave field at dusk, the Cerro, a market's colours, the Huasteca's walls
      const kind = seed % 4
      if (kind === 0) {
        sky(g, W, H, ['#f2a05a', '#f6d18a', '#d9e6c8'])
        cerro(g, -W * 0.1, W * 1.1, H * 0.62, H * 0.4, '#6a5a8a')
        poly(g, [[0, H * 0.62], [W, H * 0.6], [W, H], [0, H]], '#5f8c4a')
        for (let k = 0; k < 16; k++) poly(g, [[W * (k / 16), H], [W * (k / 16 + 0.02), H * 0.7], [W * (k / 16 + 0.05), H]], '#3f6e5a')
      } else if (kind === 1) {
        sky(g, W, H, ['#4a90c8', '#9fd0ee'])
        poly(g, [[0, H], [W * 0.15, H * 0.15], [W * 0.35, H * 0.5], [W * 0.55, H * 0.1], [W * 0.8, H * 0.45], [W, H * 0.25], [W, H]], '#8a6a5a')
        poly(g, [[0, H], [W * 0.3, H * 0.6], [W * 0.7, H * 0.7], [W, H * 0.6], [W, H]], '#6c9a4a')
      } else if (kind === 2) {
        g.fillStyle = '#3a2a2a'
        g.fillRect(0, 0, W, H)
        for (let k = 0; k < 10; k++) {
          g.fillStyle = BRIGHT[k % 7]!
          g.fillRect(W * (k / 10), H * 0.2 + (k % 3) * H * 0.08, W * 0.09, H * 0.5)
        }
        g.fillStyle = '#f4ead2'
        g.fillRect(0, H * 0.78, W, H * 0.22)
      } else {
        sky(g, W, H, ['#1a2a5a', '#d0507a', '#f6b05a'])
        poly(g, [[0, H * 0.75], [W, H * 0.7], [W, H], [0, H]], '#2a1a2a')
        horno(g, W * 0.5, H * 0.78, H * 0.6, '#1a1014')
      }
    } else if (scene === 0) {
      // the furnaces under smoke
      g.fillStyle = tone(0.75)
      g.fillRect(0, 0, W, H)
      for (let k = 0; k < 9; k++) {
        g.fillStyle = tone(0.55 + r() * 0.2)
        g.beginPath()
        g.arc(W * (0.3 + r() * 0.5), H * (0.1 + r() * 0.3), H * (0.08 + r() * 0.1), 0, Math.PI * 2)
        g.fill()
      }
      horno(g, W * (0.4 + r() * 0.2), H * 0.85, H * 0.75, tone(0.12))
      g.fillStyle = tone(0.2)
      g.fillRect(0, H * 0.85, W, H * 0.15)
    } else if (scene === 1) {
      // the workers under a girder
      g.fillStyle = tone(0.6)
      g.fillRect(0, 0, W, H)
      g.fillStyle = tone(0.15)
      g.fillRect(0, H * 0.08, W, H * 0.1)
      const n = 4 + Math.floor(r() * 4)
      for (let k = 0; k < n; k++) {
        const x = W * ((k + 0.5) / n)
        const s = H * (0.5 + r() * 0.12)
        g.fillStyle = tone(0.1 + r() * 0.15)
        poly(g, [[x - s * 0.14, H], [x - s * 0.18, H - s * 0.62], [x + s * 0.18, H - s * 0.62], [x + s * 0.14, H]], tone(0.12 + r() * 0.15))
        g.beginPath()
        g.arc(x, H - s * 0.72, s * 0.1, 0, Math.PI * 2)
        g.fill()
        g.fillRect(x - s * 0.15, H - s * 0.85, s * 0.3, s * 0.05)
      }
    } else if (scene === 2) {
      // the Cerro de la Silla over the city
      sky(g, W, H, [tone(0.85), tone(0.7)])
      cerro(g, -W * 0.05, W * 1.05, H * 0.72, H * 0.5, tone(0.35))
      g.fillStyle = tone(0.22)
      for (let k = 0; k < 14; k++) g.fillRect(W * (k / 14), H * (0.62 + r() * 0.12), W * 0.06, H)
    } else if (scene === 3) {
      // a portrait
      g.fillStyle = tone(0.25)
      g.fillRect(0, 0, W, H)
      poly(g, [[W * 0.15, H], [W * 0.25, H * 0.68], [W * 0.75, H * 0.68], [W * 0.85, H]], tone(0.12))
      g.fillStyle = tone(0.78)
      g.beginPath()
      g.ellipse(W / 2, H * 0.45, W * 0.17, H * 0.22, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = tone(0.08)
      g.beginPath()
      g.ellipse(W / 2, H * 0.3, W * 0.19, H * 0.1, 0, Math.PI, 0)
      g.fill()
    } else {
      // a street of the Obrera, in perspective
      g.fillStyle = tone(0.8)
      g.fillRect(0, 0, W, H)
      poly(g, [[W * 0.35, H * 0.5], [W * 0.65, H * 0.5], [W, H], [0, H]], tone(0.45))
      poly(g, [[0, H * 0.1], [W * 0.35, H * 0.38], [W * 0.35, H * 0.55], [0, H * 0.8]], tone(0.3))
      poly(g, [[W, H * 0.15], [W * 0.65, H * 0.4], [W * 0.65, H * 0.55], [W, H * 0.85]], tone(0.25))
    }
    // grain and a vignette
    if (mode !== 'color')
      for (let k = 0; k < 120; k++) {
        g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)'
        g.fillRect(r() * W, r() * H, 1.5, 1.5)
      }
    g.restore()
  }
}

/** a landscape painting (Galería 1: the north-east's mountains and light), canvas to the edge */
export function painting(seed: number) {
  return (g: G, w: number, h: number) => {
    const r = rng(seed * 13 + 5)
    const pal = [
      ['#f6c86a', '#e98a4a', '#9a4a6a', '#4a3a6a', '#2a5a4a'],
      ['#9fd0ee', '#c8b4e0', '#6a5a9a', '#3a6a7a', '#c89a4a'],
      ['#f4e0b0', '#d8a060', '#a85a3a', '#5a3a2a', '#7a9a4a'],
      ['#ffd0a0', '#f07a6a', '#7a4a8a', '#2a2a5a', '#d0a040'],
    ][seed % 4]!
    sky(g, w, h, [pal[0]!, pal[1]!])
    for (let layer = 0; layer < 3; layer++) {
      const base = h * (0.45 + layer * 0.17)
      const pts: [number, number][] = [[0, h]]
      for (let k = 0; k <= 12; k++) pts.push([(w * k) / 12, base - h * (0.08 + r() * 0.18) * (layer === 0 ? 1.6 : 1)])
      pts.push([w, h])
      poly(g, pts, pal[2 + layer]!)
    }
    // the brush's dabs
    for (let k = 0; k < 80; k++) {
      g.fillStyle = `${pal[Math.floor(r() * pal.length)]!}88`
      g.beginPath()
      g.ellipse(r() * w, r() * h, w * 0.02, h * 0.01, r() * 3, 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** a canvas on an easel in the Taller, half painted: the burro model in pencil, its colour coming in */
export function canvasWip(seed: number) {
  return (g: G, w: number, h: number) => {
    const r = rng(seed * 17 + 3)
    g.fillStyle = '#faf7ef'
    g.fillRect(0, 0, w, h)
    g.save()
    const k = 0.3 + r() * 0.5
    g.beginPath()
    g.rect(0, 0, w * k + w * 0.2, h)
    g.clip()
    burro(g, w * 0.08, h * 0.85, h * 0.3, BRIGHT.slice(seed % 3))
    g.restore()
    g.strokeStyle = '#6a6a6a'
    g.lineWidth = 1.2
    g.strokeRect(w * 0.08, h * 0.35, w * 0.6, h * 0.25)
    g.beginPath()
    g.moveTo(w * 0.68, h * 0.35)
    g.lineTo(w * 0.8, h * 0.12)
    g.stroke()
  }
}

// ── signs, the card, the menu, the strip ─────────────────────────────────────────────────────────────────────────

/** a sign: bold centred letters on a board (a second, smaller line under them), a keyline */
export function sign(text: string, { board = '#2e3034', ink = '#f4f0e6', sub = '', line = true }: { board?: string; ink?: string; sub?: string; line?: boolean } = {}) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = board
    g.fillRect(0, 0, w, h)
    if (line) {
      g.strokeStyle = ink
      g.lineWidth = h * 0.03
      g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14)
    }
    if (sub) {
      word(g, text, w / 2, h * 0.58, h * 0.46, w * 0.88, ink)
      word(g, sub, w / 2, h * 0.84, h * 0.17, w * 0.86, ink, 600)
    } else word(g, text, w / 2, h * 0.74, h * 0.6, w * 0.88, ink)
  }
}

/** the Lotería card: LA PIÑATA, number 55 (a card of the park's game, not the traditional deck's) */
export function loteria(g: G, w: number, h: number) {
  g.fillStyle = '#f7f1df'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#1a1414'
  g.lineWidth = w * 0.03
  g.strokeRect(w * 0.06, h * 0.05, w * 0.88, h * 0.9)
  g.fillStyle = '#9fd8e6'
  g.fillRect(w * 0.1, h * 0.13, w * 0.8, h * 0.66)
  star(g, w / 2, h * 0.46, w * 0.34, BRIGHT)
  g.fillStyle = '#1a1414'
  g.font = FONT(h * 0.08)
  g.textAlign = 'left'
  g.fillText('55', w * 0.12, h * 0.12)
  word(g, 'LA PIÑATA', w / 2, h * 0.9, h * 0.085, w * 0.8, '#1a1414')
}

/** the dulcería's menu board */
export function menu(g: G, w: number, h: number) {
  g.fillStyle = '#1d1b22'
  g.fillRect(0, 0, w, h)
  word(g, 'DULCERÍA', w / 2, h * 0.22, h * 0.17, w * 0.8, '#f6d33c')
  const items: [string, string][] = [['Palomitas', '$45'], ['Refresco', '$30'], ['Dulces de piñata', '$20'], ['Obleas de cajeta', '$25'], ['Café de olla', '$28']]
  g.font = FONT(h * 0.085, 600)
  items.forEach(([a, b], i) => {
    const y = h * (0.38 + i * 0.13)
    g.fillStyle = BRIGHT[i % 7]!
    g.beginPath()
    g.arc(w * 0.08, y - h * 0.03, h * 0.025, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#f4f0e6'
    g.textAlign = 'left'
    g.fillText(a, w * 0.13, y)
    g.textAlign = 'right'
    g.fillText(b, w * 0.93, y)
  })
}

/** the photo booth's sample strip: four frames of a gardener and a piñata */
export function strip(g: G, w: number, h: number) {
  g.fillStyle = '#f4f0e6'
  g.fillRect(0, 0, w, h)
  for (let k = 0; k < 4; k++) {
    const y = h * 0.03 + k * h * 0.24
    g.fillStyle = ['#e2507f', '#2f8fd8', '#f39a2a', '#3fb56a'][k]!
    g.fillRect(w * 0.1, y, w * 0.8, h * 0.21)
    g.fillStyle = '#f1c7a0'
    g.beginPath()
    g.arc(w * 0.38, y + h * 0.1, w * 0.13, 0, Math.PI * 2)
    g.fill()
    star(g, w * 0.68, y + h * 0.1, w * 0.16, BRIGHT)
  }
}
