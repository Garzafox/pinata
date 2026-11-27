// PROTOTYPE — the Auditorio Banamex interior's prints: every sign, screen, poster and the stage's backdrop painted onto
// one canvas atlas (one texture, two draw calls: the lit prints and the glowing ones), crisp and mipmapped like the kit's
// prints (../../kit/sign.ts, whose word boards are drawn into it). Each print is a quad placed in the building's frame
// (`face`), 4 cm or more proud of what it hangs on, its material pulled forward in depth so it never z-fights.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'
import { signTexture } from '../../kit/sign'

const SIZE = 2048
/** each print's pixel rectangle in the atlas */
export interface Rect { x: number; y: number; w: number; h: number }

const FONT = (px: number, weight = 800) => `${weight} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`

/** a plain shelf packer over the canvas (8 px between prints, so their mipmaps don't bleed) */
class Packer {
  x = 8
  y = 8
  row = 0
  take(w: number, h: number): Rect {
    if (this.x + w + 8 > SIZE) {
      this.x = 8
      this.y += this.row + 8
      this.row = 0
    }
    const r = { x: this.x, y: this.y, w, h }
    this.x += w + 8
    this.row = Math.max(this.row, h)
    if (this.y + h > SIZE) throw new Error('auditorio interior: the prints overflow the atlas')
    return r
  }
}

/** the papel picado's colours, and a string of its flags across a width */
const PICADO = ['#e8478f', '#f2c12e', '#1fb3a8', '#e2423b', '#7b4fc4', '#3fae72', '#f07a2a']
function picado(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, fw: number, fh: number, seed = 0) {
  g.strokeStyle = '#f4f1ea'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(x0, y)
  g.lineTo(x1, y)
  g.stroke()
  let k = seed
  for (let x = x0 + 4; x + fw < x1; x += fw * 1.12) {
    g.fillStyle = PICADO[k++ % PICADO.length]!
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + fw, y)
    // a scalloped foot
    for (let s = 4; s >= 0; s--) g.lineTo(x + (fw * s) / 4, y + fh - (s % 2 ? fh * 0.12 : 0))
    g.closePath()
    g.fill()
    // its cut-outs
    g.fillStyle = 'rgba(255,255,255,0.0)'
    g.save()
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      g.beginPath()
      g.arc(x + fw * (0.25 + i * 0.25), y + fh * (0.3 + j * 0.3), fw * 0.07, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
}

/** the stage's backdrop: a sunset over the Cerro de la Silla, papel picado, the show's name */
function backdrop(g: CanvasRenderingContext2D, r: Rect) {
  const { x, y, w, h } = r
  const sky = g.createLinearGradient(0, y, 0, y + h)
  sky.addColorStop(0, '#2b1a5c')
  sky.addColorStop(0.45, '#c2307a')
  sky.addColorStop(0.75, '#f07a2a')
  sky.addColorStop(1, '#f6c544')
  g.fillStyle = sky
  g.fillRect(x, y, w, h)
  // the sun
  g.fillStyle = '#ffe27a'
  g.beginPath()
  g.arc(x + w * 0.5, y + h * 0.78, h * 0.2, Math.PI, 0)
  g.fill()
  // its rays
  g.strokeStyle = 'rgba(255,226,122,0.45)'
  g.lineWidth = 6
  for (let k = 0; k < 13; k++) {
    const a = Math.PI + (k / 12) * Math.PI
    g.beginPath()
    g.moveTo(x + w * 0.5 + Math.cos(a) * h * 0.24, y + h * 0.78 + Math.sin(a) * h * 0.24)
    g.lineTo(x + w * 0.5 + Math.cos(a) * h * 0.5, y + h * 0.78 + Math.sin(a) * h * 0.5)
    g.stroke()
  }
  // the Cerro de la Silla: its saddle, dark against the sun
  g.fillStyle = '#3a1f4a'
  g.beginPath()
  g.moveTo(x, y + h)
  const pts = [[0, 0.86], [0.12, 0.8], [0.24, 0.66], [0.3, 0.58], [0.36, 0.64], [0.44, 0.75], [0.52, 0.72], [0.6, 0.62], [0.66, 0.5], [0.71, 0.56], [0.8, 0.7], [0.9, 0.78], [1, 0.84]]
  for (const [px, py] of pts) g.lineTo(x + w * px!, y + h * py!)
  g.lineTo(x + w, y + h)
  g.closePath()
  g.fill()
  // Monterrey's lights at its foot
  for (let k = 0; k < 90; k++) {
    const px = ((k * 97) % 1000) / 1000
    const py = 0.9 + (((k * 61) % 100) / 100) * 0.08
    g.fillStyle = k % 3 ? '#ffd27a' : '#f4f1ea'
    g.fillRect(x + w * px, y + h * py, 4, 4)
  }
  // papel picado in two strings
  picado(g, x, x + w, y + h * 0.04, w * 0.045, h * 0.13, 0)
  picado(g, x, x + w, y + h * 0.2, w * 0.04, h * 0.11, 3)
  // the show's name
  g.textAlign = 'center'
  g.fillStyle = '#fff6e0'
  g.strokeStyle = '#2b1a5c'
  g.lineWidth = 10
  g.font = FONT(h * 0.17, 900)
  g.strokeText('¡VIVA EL MARIACHI!', x + w / 2, y + h * 0.5)
  g.fillText('¡VIVA EL MARIACHI!', x + w / 2, y + h * 0.5)
  g.font = FONT(h * 0.06, 700)
  g.fillStyle = '#ffe27a'
  g.fillText('MARIACHI DE FUNDIDORA · MONTERREY', x + w / 2, y + h * 0.6)
  g.textAlign = 'left'
}

/** an LED screen: the singer close up, under his sombrero, and the hall's name */
function screen(g: CanvasRenderingContext2D, r: Rect) {
  const { x, y, w, h } = r
  const bg = g.createRadialGradient(x + w / 2, y + h * 0.45, 4, x + w / 2, y + h * 0.45, w * 0.6)
  bg.addColorStop(0, '#f07a2a')
  bg.addColorStop(1, '#5a1650')
  g.fillStyle = bg
  g.fillRect(x, y, w, h)
  const cx = x + w / 2
  // shoulders: the black charro jacket, its silver buttons, the red moño
  g.fillStyle = '#18161b'
  g.beginPath()
  g.ellipse(cx, y + h * 1.02, w * 0.3, h * 0.32, 0, Math.PI, 0)
  g.fill()
  g.fillStyle = '#f4f1ea'
  g.fillRect(cx - w * 0.05, y + h * 0.72, w * 0.1, h * 0.3)
  g.fillStyle = '#c22a3c'
  g.beginPath()
  g.moveTo(cx - w * 0.07, y + h * 0.72)
  g.lineTo(cx + w * 0.07, y + h * 0.8)
  g.lineTo(cx + w * 0.07, y + h * 0.72)
  g.lineTo(cx - w * 0.07, y + h * 0.8)
  g.fill()
  g.fillStyle = '#d9dde4'
  for (let k = 0; k < 5; k++) g.fillRect(cx - w * 0.2, y + h * (0.78 + k * 0.045), 6, 6), g.fillRect(cx + w * 0.2 - 6, y + h * (0.78 + k * 0.045), 6, 6)
  // the face, singing
  g.fillStyle = '#c99068'
  g.beginPath()
  g.ellipse(cx, y + h * 0.52, w * 0.1, h * 0.2, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#2a1d17'
  g.fillRect(cx - w * 0.06, y + h * 0.47, w * 0.035, h * 0.03)
  g.fillRect(cx + w * 0.025, y + h * 0.47, w * 0.035, h * 0.03)
  g.fillRect(cx - w * 0.05, y + h * 0.57, w * 0.1, h * 0.02)
  g.fillStyle = '#5a1620'
  g.beginPath()
  g.ellipse(cx, y + h * 0.63, w * 0.03, h * 0.05, 0, 0, Math.PI * 2)
  g.fill()
  // the sombrero: a wide brim and a tall crown, silver trim
  g.fillStyle = '#1d1a18'
  g.beginPath()
  g.ellipse(cx, y + h * 0.36, w * 0.32, h * 0.07, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(cx - w * 0.1, y + h * 0.36)
  g.quadraticCurveTo(cx, y - h * 0.02, cx + w * 0.1, y + h * 0.36)
  g.fill()
  g.strokeStyle = '#d9dde4'
  g.lineWidth = 4
  g.beginPath()
  g.ellipse(cx, y + h * 0.36, w * 0.3, h * 0.06, 0, 0, Math.PI * 2)
  g.stroke()
  // the hall's name
  g.font = FONT(h * 0.07, 800)
  g.fillStyle = '#ffffff'
  g.fillText('auditorio citibanamex', x + w * 0.03, y + h * 0.95)
  // the LED's pixel grid
  g.fillStyle = 'rgba(0,0,0,0.18)'
  for (let k = 0; k < w; k += 6) g.fillRect(x + k, y, 1, h)
  for (let k = 0; k < h; k += 6) g.fillRect(x, y + k, w, 1)
}

/** a Lotería card: El Músico (the game's own card for the hall) */
function loteria(g: CanvasRenderingContext2D, r: Rect) {
  const { x, y, w, h } = r
  g.fillStyle = '#f7efdc'
  g.fillRect(x, y, w, h)
  g.strokeStyle = '#1d1c22'
  g.lineWidth = 8
  g.strokeRect(x + 10, y + 10, w - 20, h - 20)
  g.fillStyle = '#f2c12e'
  g.fillRect(x + 22, y + 22, w - 44, h * 0.72)
  // the musician: a charro with his guitar
  const cx = x + w / 2
  g.fillStyle = '#1d1c22'
  g.fillRect(cx - w * 0.14, y + h * 0.36, w * 0.28, h * 0.36)
  g.fillStyle = '#c99068'
  g.beginPath()
  g.arc(cx, y + h * 0.3, w * 0.1, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#1d1c22'
  g.beginPath()
  g.ellipse(cx, y + h * 0.22, w * 0.3, h * 0.035, 0, 0, Math.PI * 2)
  g.fill()
  g.fillRect(cx - w * 0.08, y + h * 0.13, w * 0.16, h * 0.09)
  g.fillStyle = '#a4622e'
  g.beginPath()
  g.ellipse(cx + w * 0.05, y + h * 0.55, w * 0.16, h * 0.1, -0.5, 0, Math.PI * 2)
  g.fill()
  g.fillRect(cx + w * 0.12, y + h * 0.32, w * 0.04, h * 0.2)
  g.fillStyle = '#1d1c22'
  g.font = FONT(h * 0.09, 900)
  g.textAlign = 'center'
  g.fillText('EL MÚSICO', cx, y + h * 0.9)
  g.font = FONT(h * 0.06, 800)
  g.textAlign = 'left'
  g.fillText('47', x + 28, y + h * 0.08 + 22)
}

/** a concert poster: a colour field, a name and a date */
function poster(g: CanvasRenderingContext2D, r: Rect, [bg, ink, title, sub]: [string, string, string, string]) {
  const { x, y, w, h } = r
  g.fillStyle = bg
  g.fillRect(x, y, w, h)
  g.fillStyle = ink
  g.beginPath()
  g.arc(x + w / 2, y + h * 0.38, w * 0.3, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = bg
  g.beginPath()
  g.arc(x + w / 2, y + h * 0.38, w * 0.18, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = ink
  g.textAlign = 'center'
  g.font = FONT(w * 0.15, 900)
  g.fillText(title, x + w / 2, y + h * 0.78, w * 0.9)
  g.font = FONT(w * 0.08, 700)
  g.fillText(sub, x + w / 2, y + h * 0.9, w * 0.9)
  g.textAlign = 'left'
}

/** the step-and-repeat photo wall: the hall's name in a grid */
function photoWall(g: CanvasRenderingContext2D, r: Rect) {
  const { x, y, w, h } = r
  g.fillStyle = '#f4f1ea'
  g.fillRect(x, y, w, h)
  const cols = 4
  const rows = 4
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const cx = x + ((i + (j % 2 ? 0.5 : 0.25)) / cols) * w
    const cy = y + ((j + 0.6) / rows) * h
    g.fillStyle = j % 2 ? '#c22a3c' : '#1f5fae'
    g.font = FONT(h * 0.085, 900)
    g.textAlign = 'center'
    g.fillText(j % 2 ? 'citibanamex' : 'auditorio', cx, cy)
  }
  g.textAlign = 'left'
}

/** a word board from the kit's printer, drawn in */
function board(g: CanvasRenderingContext2D, r: Rect, text: string, boardColour: string | null, ink: string, scale = 0.62, underline = false) {
  const tex = signTexture({ text, size: [r.w / 64, r.h / 64], board: boardColour, ink, line: null, logo: false, scale, underline }, 64)
  g.drawImage(tex.image as HTMLCanvasElement, r.x, r.y, r.w, r.h)
  tex.dispose()
}

/** a neon word on a dark board */
function neon(g: CanvasRenderingContext2D, r: Rect, text: string, colour: string, sub?: string) {
  g.fillStyle = '#16141c'
  g.fillRect(r.x, r.y, r.w, r.h)
  g.textAlign = 'center'
  g.shadowColor = colour
  g.shadowBlur = r.h * 0.18
  g.fillStyle = '#ffffff'
  g.font = FONT(r.h * (sub ? 0.46 : 0.62), 900)
  g.fillText(text, r.x + r.w / 2, r.y + r.h * (sub ? 0.52 : 0.72), r.w * 0.94)
  g.shadowBlur = 0
  g.fillStyle = colour
  if (sub) {
    g.font = FONT(r.h * 0.2, 700)
    g.fillText(sub, r.x + r.w / 2, r.y + r.h * 0.85, r.w * 0.94)
  }
  g.textAlign = 'left'
}

export interface Prints {
  texture: THREE.CanvasTexture
  rect: Record<PrintKey, Rect>
}
export type PrintKey =
  | 'backdrop' | 'screen' | 'hallName' | 'taquilla' | 'info' | 'bar' | 'merch' | 'dulceria' | 'salida' | 'loteria'
  | 'posterA' | 'posterB' | 'posterC' | 'artistas' | 'platinum' | 'sanitarios' | 'photo' | 'banner' | 'white' | 'platea' | 'luneta'

/** paints the atlas */
export function paintPrints(): Prints {
  const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
  cv.width = SIZE
  cv.height = SIZE
  const g = cv.getContext('2d')!
  const pk = new Packer()
  const rect = {} as Record<PrintKey, Rect>
  const take = (k: PrintKey, w: number, h: number) => (rect[k] = pk.take(w, h))
  backdrop(g, take('backdrop', 2032, 700))
  screen(g, take('screen', 576, 324))
  photoWall(g, take('photo', 640, 260))
  loteria(g, take('loteria', 200, 300))
  poster(g, take('posterA', 200, 300), ['#e8478f', '#fff1c2', 'MARIACHI', 'SÁB 10 OCT · 21:00'])
  poster(g, take('posterB', 200, 300), ['#1f5fae', '#f2c12e', 'NORTEÑO', 'VIE 16 OCT · 20:30'])
  poster(g, take('posterC', 200, 300), ['#f2c12e', '#2b1a5c', 'CUMBIA', 'SÁB 24 OCT · 21:00'])
  poster(g, take('banner', 160, 480), ['#c22a3c', '#fff1c2', '¡HOY!', 'MARIACHI DE FUNDIDORA'])
  board(g, take('hallName', 1400, 128), 'auditorio citibanamex', null, '#f4f1ea', 0.7)
  board(g, take('taquilla', 512, 128), 'TAQUILLA', '#1f5fae', '#ffffff')
  board(g, take('info', 512, 128), 'INFORMACIÓN', '#1f5fae', '#ffffff')
  neon(g, take('bar', 512, 160), 'BAR', '#f0a630', 'CERVEZA · MICHELADA · AGUAS FRESCAS')
  neon(g, take('merch', 512, 160), 'MERCANCÍA', '#e8478f', 'PLAYERAS · GORRAS · PIÑATAS')
  neon(g, take('dulceria', 512, 160), 'DULCERÍA', '#1fb3a8', 'PALOMITAS · ELOTES · NIEVE')
  board(g, take('salida', 256, 96), 'SALIDA', '#1f9e4a', '#ffffff', 0.66)
  board(g, take('artistas', 512, 112), 'ACCESO ARTISTAS', '#f2c12e', '#1d1c22', 0.6)
  board(g, take('platinum', 512, 112), 'PALCOS PLATINUM', '#1d1c22', '#e6c26a', 0.6)
  board(g, take('sanitarios', 384, 96), 'SANITARIOS', '#f4f1ea', '#1f5fae', 0.6)
  board(g, take('platea', 384, 96), 'PLATEA ↑', '#1f5fae', '#ffffff', 0.62)
  board(g, take('luneta', 384, 96), 'LUNETA', '#c22a3c', '#ffffff', 0.62)
  const w = take('white', 32, 32)
  g.fillStyle = '#ffffff'
  g.fillRect(w.x, w.y, w.w, w.h)
  const texture = new THREE.CanvasTexture(cv)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return { texture, rect }
}

/** collects print quads: position, uv, colour */
export class PrintSheet {
  pos: number[] = []
  uv: number[] = []
  col: number[] = []
  constructor(private rect: Record<PrintKey, Rect>) {}
  /** a quad centred at c, facing the plan direction f (unit, x z), w × h, its print `k` (a sub-rectangle in 0…1 with `sub`) */
  face(k: PrintKey, c: V3, f: [number, number], w: number, h: number, colour = '#ffffff', sub?: [number, number, number, number]) {
    const r = this.rect[k]
    let [u0, v0, u1, v1] = [r.x / SIZE, 1 - (r.y + r.h) / SIZE, (r.x + r.w) / SIZE, 1 - r.y / SIZE]
    if (sub) [u0, v0, u1, v1] = [u0 + (u1 - u0) * sub[0], v0 + (v1 - v0) * sub[1], u0 + (u1 - u0) * sub[2], v0 + (v1 - v0) * sub[3]]
    // its right, as the viewer facing it sees it
    const right: V3 = [f[1], 0, -f[0]]
    const at = (sx: number, sy: number): V3 => [c[0] + right[0] * sx * w * 0.5, c[1] + sy * h * 0.5, c[2] + right[2] * sx * w * 0.5]
    this.quad([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], colour)
  }
  /** any four corners (counter-clockwise seen from the front), with their uvs */
  quad(p: [V3, V3, V3, V3], t: [[number, number], [number, number], [number, number], [number, number]], colour = '#ffffff') {
    const c = new THREE.Color(colour)
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...p[i]!)
      this.uv.push(...t[i]!)
      this.col.push(c.r, c.g, c.b)
    }
  }
  /** a flat glowing patch in a colour (the atlas's white square) */
  patch(p: [V3, V3, V3, V3], colour: string) {
    const r = this.rect.white
    const u = (r.x + r.w / 2) / SIZE
    const v = 1 - (r.y + r.h / 2) / SIZE
    this.quad(p, [[u, v], [u, v], [u, v], [u, v]], colour)
  }
  get triangles() {
    return this.pos.length / 9
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
