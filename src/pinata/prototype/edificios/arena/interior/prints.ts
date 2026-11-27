// PROTOTYPE — Arena Monterrey's interior prints: every crisp face (the court's lines, the card-battle board, the
// Lotería cards, the video cube's screens, the LED ribbons, the stands' boards, the banners) painted onto one canvas
// atlas, so they all draw as one or two meshes (one material each: printed card, and lit screens). Like the kit's
// sign prints (../../kit/sign.ts): a canvas, mipmapped, sharp from across the bowl. A print is registered once (`add`,
// shelf-packed as it comes) and laid on any number of quads (`quad`), each taking its rectangle's UVs.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'

const SIZE = 2048
const PAD = 4
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const SERIF = 'Georgia, "Times New Roman", serif'

/** a print's place in the atlas (filled in when the atlas is packed) */
export interface Rect { x: number; y: number; w: number; h: number }
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void

export class Atlas {
  canvas: HTMLCanvasElement | null = null
  /** the canvas's height, once packed (its width is SIZE) */
  height = SIZE
  private todo: { r: Rect; draw: Draw }[] = []
  private keys = new Map<string, Rect>()
  /** registers a print w × h px, drawn by `draw` in its own frame; its rectangle is placed when the atlas is packed */
  add(key: string, w: number, h: number, draw: Draw): Rect {
    const have = this.keys.get(key)
    if (have) return have
    const r = { x: 0, y: 0, w: Math.round(w), h: Math.round(h) }
    this.todo.push({ r, draw })
    this.keys.set(key, r)
    return r
  }
  /** shelf-packs the prints, tallest first, on a canvas SIZE wide and as tall as they need (a power of two), and draws them */
  pack() {
    if (this.canvas) return
    const items = [...this.todo].sort((a, b) => b.r.h - a.r.h)
    let cx = 0
    let cy = 0
    let row = 0
    for (const { r } of items) {
      if (cx + r.w > SIZE) {
        cx = 0
        cy += row + PAD
        row = 0
      }
      r.x = cx
      r.y = cy
      cx += r.w + PAD
      row = Math.max(row, r.h)
    }
    this.height = 2 ** Math.ceil(Math.log2(Math.max(256, cy + row)))
    const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
    cv.width = SIZE
    cv.height = this.height
    const g = cv.getContext('2d')!
    for (const { r, draw } of items) {
      g.save()
      g.translate(r.x, r.y)
      g.beginPath()
      g.rect(0, 0, r.w, r.h)
      g.clip()
      draw(g, r.w, r.h)
      g.restore()
    }
    this.canvas = cv
  }
  texture() {
    this.pack()
    const t = new THREE.CanvasTexture(this.canvas!)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    return t
  }
}

/** a growing quad list: bl, br, tr, tl corners in the world, a print's rectangle (optionally a slice u0…u1 of its
 *  width); the UVs are worked out when it's built, after the atlas is packed */
export class Quads {
  private list: { rect: Rect; c: [V3, V3, V3, V3]; u0: number; u1: number }[] = []
  quad(rect: Rect, c: [V3, V3, V3, V3], u0 = 0, u1 = 1) {
    this.list.push({ rect, c, u0, u1 })
  }
  get triangles() {
    return this.list.length * 2
  }
  build(atlas: Atlas) {
    atlas.pack()
    const H = atlas.height
    const pos: number[] = []
    const uv: number[] = []
    for (const { rect, c: [bl, br, tr, tl], u0, u1 } of this.list) {
      const x0 = (rect.x + 0.5 + (rect.w - 1) * u0) / SIZE
      const x1 = (rect.x + 0.5 + (rect.w - 1) * u1) / SIZE
      const y0 = 1 - (rect.y + rect.h - 0.5) / H
      const y1 = 1 - (rect.y + 0.5) / H
      const P = [bl, br, tr, bl, tr, tl]
      const U = [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]
      for (let i = 0; i < 6; i++) {
        pos.push(...P[i]!)
        uv.push(...U[i]!)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

/** the printed card: matte, pulled toward the camera in depth so it never z-fights what it's laid on */
export const printMaterial = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
/** lit screens: the print glows (video cube, LED ribbons, the stage wall) */
export const screenMaterial = (map: THREE.Texture) => {
  const m = printMaterial(map)
  m.emissive.set('#ffffff')
  m.emissiveMap = map
  m.emissiveIntensity = 0.75
  m.roughness = 0.5
  return m
}

// ── drawing helpers ────────────────────────────────────────────────────────────────────────────────────────────

const font = (px: number, weight = 800, face = FONT) => `${weight} ${px}px ${face}`
/** a word as big as fits the box (centred on cx, its baseline at by) */
function fit(g: CanvasRenderingContext2D, text: string, cx: number, by: number, maxW: number, px: number, weight = 800, face = FONT) {
  g.font = font(px, weight, face)
  while (g.measureText(text).width > maxW && px > 6) g.font = font((px *= 0.94), weight, face)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillText(text, cx, by)
  return px
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}
function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, n = 5, inner = 0.45) {
  g.beginPath()
  for (let k = 0; k < n * 2; k++) {
    const a = (k / (n * 2)) * Math.PI * 2 - Math.PI / 2
    const rr = k % 2 ? r * inner : r
    g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a))
  }
  g.closePath()
}
function heart(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath()
  g.moveTo(cx, cy + s * 0.9)
  g.bezierCurveTo(cx - s * 1.4, cy, cx - s * 0.9, cy - s * 1.1, cx, cy - s * 0.45)
  g.bezierCurveTo(cx + s * 0.9, cy - s * 1.1, cx + s * 1.4, cy, cx, cy + s * 0.9)
  g.closePath()
}

/** a Lotería card's picture, by name */
const PICTURES: Record<string, (g: CanvasRenderingContext2D, cx: number, cy: number, s: number) => void> = {
  'EL CORAZÓN': (g, cx, cy, s) => {
    g.fillStyle = '#d6232a'
    heart(g, cx, cy, s * 0.8)
    g.fill()
    g.fillStyle = '#ffffff55'
    heart(g, cx - s * 0.25, cy - s * 0.2, s * 0.22)
    g.fill()
    g.strokeStyle = '#6b4a2a'
    g.lineWidth = s * 0.08
    g.beginPath()
    g.moveTo(cx - s * 1.0, cy + s * 0.7)
    g.lineTo(cx + s * 1.0, cy - s * 0.7)
    g.stroke()
  },
  'LA ESTRELLA': (g, cx, cy, s) => {
    g.fillStyle = '#f2c230'
    star(g, cx, cy, s * 0.95)
    g.fill()
    g.strokeStyle = '#b8862a'
    g.lineWidth = s * 0.05
    g.stroke()
  },
  'EL SOL': (g, cx, cy, s) => {
    g.fillStyle = '#f0a630'
    star(g, cx, cy, s * 0.95, 14, 0.72)
    g.fill()
    g.fillStyle = '#f7d23a'
    g.beginPath()
    g.arc(cx, cy, s * 0.6, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#7a4a1a'
    for (const dx of [-0.2, 0.2]) {
      g.beginPath()
      g.arc(cx + dx * s, cy - s * 0.1, s * 0.07, 0, Math.PI * 2)
      g.fill()
    }
    g.lineWidth = s * 0.05
    g.strokeStyle = '#7a4a1a'
    g.beginPath()
    g.arc(cx, cy + s * 0.05, s * 0.25, 0.2, Math.PI - 0.2)
    g.stroke()
  },
  'EL GALLO': (g, cx, cy, s) => {
    g.fillStyle = '#e2423b'
    g.beginPath()
    g.ellipse(cx, cy + s * 0.15, s * 0.6, s * 0.45, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#2f8f55'
    g.beginPath()
    g.moveTo(cx + s * 0.4, cy + s * 0.1)
    g.quadraticCurveTo(cx + s * 1.2, cy - s * 0.8, cx + s * 0.9, cy + s * 0.5)
    g.fill()
    g.fillStyle = '#f0a630'
    g.beginPath()
    g.arc(cx - s * 0.55, cy - s * 0.35, s * 0.28, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#d6232a'
    star(g, cx - s * 0.6, cy - s * 0.68, s * 0.2, 3, 0.5)
    g.fill()
    g.strokeStyle = '#6b4a2a'
    g.lineWidth = s * 0.07
    for (const dx of [-0.15, 0.15]) {
      g.beginPath()
      g.moveTo(cx + dx * s, cy + s * 0.55)
      g.lineTo(cx + dx * s, cy + s * 0.95)
      g.stroke()
    }
  },
}

/** a Lotería card: cream ground, black frame, its number, its picture, its name */
export function drawLoteria(g: CanvasRenderingContext2D, w: number, h: number, name: string, n: number) {
  g.fillStyle = '#f6efdc'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#1b1b1b'
  g.lineWidth = w * 0.05
  g.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12)
  g.lineWidth = w * 0.012
  g.strokeRect(w * 0.12, h * 0.1, w * 0.76, h * 0.68)
  g.fillStyle = '#1b1b1b'
  g.font = font(w * 0.13, 700, SERIF)
  g.textAlign = 'left'
  g.fillText(String(n), w * 0.13, h * 0.09)
  ;(PICTURES[name] ?? PICTURES['LA ESTRELLA']!)(g, w / 2, h * 0.45, w * 0.32)
  g.fillStyle = '#1b1b1b'
  fit(g, name, w / 2, h * 0.9, w * 0.8, w * 0.13, 700, SERIF)
}

/** a lit board: dark ground, a bright word, a keyline */
export function drawBoard(g: CanvasRenderingContext2D, w: number, h: number, text: string, board: string, ink = '#ffffff', line: string | null = '#ffffff') {
  g.fillStyle = board
  g.fillRect(0, 0, w, h)
  if (line) {
    g.strokeStyle = line
    g.lineWidth = h * 0.05
    g.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18)
  }
  g.fillStyle = ink
  fit(g, text, w / 2, h * 0.72, w - h * 0.6, h * 0.58)
}

/** an LED ribbon: black, the words in bright colours between stars */
export function drawRibbon(g: CanvasRenderingContext2D, w: number, h: number, words: string[], colours: string[]) {
  g.fillStyle = '#0b0c10'
  g.fillRect(0, 0, w, h)
  const seg = w / words.length
  words.forEach((word, i) => {
    g.fillStyle = colours[i % colours.length]!
    fit(g, word, seg * i + seg / 2, h * 0.76, seg * 0.82, h * 0.7)
    g.fillStyle = '#f7f3ea'
    star(g, seg * (i + 1), h / 2, h * 0.26)
    g.fill()
  })
}

/** the basketball court: maple planks, Fuerza Regia's red keys, white lines; the card arena's ring at centre court */
export function drawCourt(g: CanvasRenderingContext2D, w: number, h: number) {
  const m = w / 28
  for (let i = 0; i * 0.12 * m < h; i++) {
    g.fillStyle = i % 3 === 0 ? '#d6a466' : i % 3 === 1 ? '#dcad70' : '#d19e60'
    g.fillRect(0, i * 0.12 * m, w, 0.12 * m + 1)
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = '#00000014'
    g.fillRect(((i * 7.3) % 28) * m, Math.floor((i * 3.7) % 15 / 0.12) * 0.12 * m, 0.04 * m, 0.12 * m)
  }
  const X = (u: number) => u * m
  const Y = (v: number) => v * m
  const lw = 0.06 * m
  // the keys (4.9 wide, 5.8 deep), the three-point arcs (6.75), red
  for (const end of [0, 1]) {
    const bx = end ? 28 : 0
    const s = end ? -1 : 1
    g.fillStyle = '#c8352e'
    g.fillRect(Math.min(X(bx), X(bx + s * 5.8)), Y(7.5 - 2.45), 5.8 * m, 4.9 * m)
    g.strokeStyle = '#ffffff'
    g.lineWidth = lw
    g.strokeRect(Math.min(X(bx), X(bx + s * 5.8)), Y(7.5 - 2.45), 5.8 * m, 4.9 * m)
    g.beginPath()
    g.arc(X(bx + s * 5.8), Y(7.5), 1.8 * m, 0, Math.PI * 2)
    g.stroke()
    // the arc, and its straight wings 0.9 m in from the sidelines
    // (the basket 1.575 m in; the wings meet the arc 1.415 m past it, 6.6 m off the middle line)
    g.beginPath()
    const hx = X(bx + s * 1.575)
    g.moveTo(X(bx), Y(0.9))
    g.lineTo(X(bx + s * 2.99), Y(0.9))
    g.arc(hx, Y(7.5), 6.75 * m, Math.atan2(-6.6, s * 1.415), Math.atan2(6.6, s * 1.415), !!end)
    g.lineTo(X(bx), Y(14.1))
    g.stroke()
    g.fillStyle = '#ffffff'
    g.save()
    g.translate(X(bx + s * 3), Y(7.5))
    g.rotate(s * Math.PI / 2)
    fit(g, 'MONTERREY', 0, 0.35 * m, 4.4 * m, 0.7 * m)
    g.restore()
  }
  g.strokeStyle = '#ffffff'
  g.lineWidth = lw * 1.4
  g.strokeRect(lw, lw, w - 2 * lw, h - 2 * lw)
  g.lineWidth = lw
  g.beginPath()
  g.moveTo(X(14), 0)
  g.lineTo(X(14), h)
  g.stroke()
  // the card arena's ring, round the dais
  g.fillStyle = '#7b4fc4'
  g.beginPath()
  g.ellipse(X(14), Y(7.5), 7.2 * m, 5.4 * m, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#f2c230'
  g.lineWidth = 0.2 * m
  g.stroke()
  g.fillStyle = '#f2c230'
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2
    star(g, X(14) + Math.cos(a) * 6.6 * m, Y(7.5) + Math.sin(a) * 4.85 * m, 0.22 * m)
    g.fill()
  }
  // the sideline lettering
  g.fillStyle = '#1b1b1b'
  fit(g, 'FUERZA REGIA', X(14), Y(14.6), 9 * m, 0.55 * m)
  g.save()
  g.translate(X(14), Y(0.4))
  g.rotate(Math.PI)
  fit(g, 'ARENA DE CARTAS', 0, 0.2 * m, 9 * m, 0.55 * m)
  g.restore()
}

/** the card-battle board on the table: green felt, a row of card slots each side, played cards, the heroes' rings,
 *  the mana gems */
export function drawBoardGame(g: CanvasRenderingContext2D, w: number, h: number) {
  const grd = g.createRadialGradient(w / 2, h / 2, h * 0.1, w / 2, h / 2, w * 0.6)
  grd.addColorStop(0, '#2f8f55')
  grd.addColorStop(1, '#1d5e37')
  g.fillStyle = grd
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#c9a24a'
  g.lineWidth = h * 0.03
  roundRect(g, h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1, h * 0.08)
  g.stroke()
  g.strokeStyle = '#f2c23088'
  g.lineWidth = h * 0.012
  g.beginPath()
  g.moveTo(w * 0.15, h / 2)
  g.lineTo(w * 0.85, h / 2)
  g.stroke()
  const cw = h * 0.27
  const ch = h * 0.36
  const cols = ['#e2423b', '#2f8fce', '#f0a630', '#d9479b', '#7b4fc4', '#3fae72']
  for (const side of [0, 1]) {
    const y = side ? h * 0.56 : h * 0.08
    for (let k = 0; k < 5; k++) {
      const x = w * 0.22 + k * (cw * 1.18)
      g.strokeStyle = '#f2c23077'
      g.lineWidth = 2
      roundRect(g, x, y, cw, ch, 6)
      g.stroke()
      if ((k + side * 2) % 3 !== 2) {
        g.fillStyle = '#f6efdc'
        roundRect(g, x + 3, y + 3, cw - 6, ch - 6, 5)
        g.fill()
        g.fillStyle = cols[(k * 2 + side) % cols.length]!
        g.beginPath()
        g.arc(x + cw / 2, y + ch * 0.45, cw * 0.28, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#1b1b1b'
        g.font = font(ch * 0.16, 800)
        g.textAlign = 'left'
        g.fillText(String(2 + ((k * 3 + side) % 6)), x + 6, y + ch * 0.95)
        g.textAlign = 'right'
        g.fillText(String(1 + ((k + side * 3) % 5)), x + cw - 6, y + ch * 0.95)
      }
    }
    // the hero's ring and the mana gems
    const hx = side ? w * 0.92 : w * 0.08
    g.fillStyle = side ? '#d9479b' : '#2f8fce'
    g.beginPath()
    g.arc(hx, h / 2 + (side ? 1 : -1) * h * 0.18, h * 0.13, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#f2c230'
    g.lineWidth = h * 0.02
    g.stroke()
    g.fillStyle = '#3aa8e8'
    for (let k = 0; k < 6; k++) {
      const gx = w * 0.22 + k * h * 0.07
      const gy = side ? h * 0.97 : h * 0.03 + h * 0.0
      g.beginPath()
      g.moveTo(gx, gy - h * 0.025)
      g.lineTo(gx + h * 0.022, gy)
      g.lineTo(gx, gy + h * 0.025)
      g.lineTo(gx - h * 0.022, gy)
      g.fill()
    }
  }
}

/** the video cube's faces */
export function drawScreen(g: CanvasRenderingContext2D, w: number, h: number, face: number) {
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#13183a')
  bg.addColorStop(1, '#070915')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#2f5fb3'
  g.lineWidth = h * 0.03
  g.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06)
  if (face === 0) {
    // the score
    g.fillStyle = '#e2423b'
    g.fillRect(w * 0.06, h * 0.1, w * 0.4, h * 0.22)
    g.fillStyle = '#2f8fce'
    g.fillRect(w * 0.54, h * 0.1, w * 0.4, h * 0.22)
    g.fillStyle = '#ffffff'
    fit(g, 'FUERZA REGIA', w * 0.26, h * 0.27, w * 0.36, h * 0.14)
    fit(g, 'VISITA', w * 0.74, h * 0.27, w * 0.36, h * 0.14)
    g.fillStyle = '#f2c230'
    fit(g, '88', w * 0.26, h * 0.72, w * 0.36, h * 0.38)
    fit(g, '79', w * 0.74, h * 0.72, w * 0.36, h * 0.38)
    g.fillStyle = '#ffffff'
    fit(g, '4º · 02:14', w / 2, h * 0.92, w * 0.4, h * 0.13)
  } else if (face === 1) {
    // the card duel
    g.fillStyle = '#f2c230'
    fit(g, 'DUELO DE CARTAS', w / 2, h * 0.24, w * 0.86, h * 0.17)
    const cw = h * 0.42
    for (const [k, name] of ['EL CORAZÓN', 'EL GALLO'].entries()) {
      g.save()
      g.translate(w * (k ? 0.72 : 0.28) - cw / 2, h * 0.33)
      g.rotate(k ? 0.08 : -0.08)
      drawLoteria(g, cw, cw * 1.53 * 0.75, name, k ? 1 : 27)
      g.restore()
    }
    g.fillStyle = '#ffffff'
    fit(g, 'VS', w / 2, h * 0.68, w * 0.14, h * 0.2)
  } else if (face === 2) {
    // a piñata on the cam
    g.fillStyle = '#d9479b'
    star(g, w / 2, h * 0.52, h * 0.34, 7, 0.42)
    g.fill()
    g.fillStyle = '#f2c230'
    g.beginPath()
    g.arc(w / 2, h * 0.52, h * 0.15, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffffff'
    fit(g, '¡PIÑATA CAM!', w / 2, h * 0.16, w * 0.7, h * 0.13)
  } else {
    g.fillStyle = '#f7f3ea'
    fit(g, 'ARENA', w / 2, h * 0.45, w * 0.8, h * 0.3)
    fit(g, 'MONTERREY', w / 2, h * 0.75, w * 0.86, h * 0.24)
    g.fillStyle = '#e2423b'
    g.fillRect(w * 0.2, h * 0.82, w * 0.6, h * 0.03)
  }
}

/** the stage's LED wall */
export function drawStageWall(g: CanvasRenderingContext2D, w: number, h: number) {
  const bg = g.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#7b2fc4')
  bg.addColorStop(0.5, '#d9479b')
  bg.addColorStop(1, '#f0a630')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#ffffff22'
  for (let k = 0; k < 9; k++) {
    g.beginPath()
    g.moveTo(w / 2, h * 1.1)
    g.lineTo(w * (k / 8) - w * 0.04, 0)
    g.lineTo(w * (k / 8) + w * 0.04, 0)
    g.fill()
  }
  g.fillStyle = '#ffffff'
  fit(g, '¡ARENA MONTERREY!', w / 2, h * 0.5, w * 0.86, h * 0.24)
  g.fillStyle = '#f2c230'
  fit(g, 'LA NOCHE DE LA LOTERÍA', w / 2, h * 0.78, w * 0.8, h * 0.13)
}

/** a hanging banner (Fuerza Regia's) */
export function drawBanner(g: CanvasRenderingContext2D, w: number, h: number, title: string, line: string, colour: string) {
  g.fillStyle = colour
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#1b1b1b'
  g.beginPath()
  g.moveTo(0, h)
  g.lineTo(w / 2, h * 0.88)
  g.lineTo(w, h)
  g.fill()
  g.fillStyle = '#f2c230'
  star(g, w / 2, h * 0.22, w * 0.22)
  g.fill()
  g.fillStyle = '#ffffff'
  fit(g, title, w / 2, h * 0.5, w * 0.84, w * 0.2)
  fit(g, line, w / 2, h * 0.65, w * 0.8, w * 0.13)
}
