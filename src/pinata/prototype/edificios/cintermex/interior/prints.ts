// PROTOTYPE — Cintermex's interior: its printed boards (the booths' fascias, the expo's banners, the stage's screen, the
// way signs, the posters) as crisp canvas prints, like the kit's signs (../../kit/sign.ts: the mosaic can't letter a
// word), but packed into one atlas so the whole expo's lettering is one draw call. A print is a board colour, its words
// fitted as big as the board allows, a smaller line under them, a keyline; each is laid as a quad 4 cm or more proud of
// its board or wall, drawn with a polygon offset so it never fights it. The cells are packed (tallest first) and drawn
// when the quads are taken, so `take()` comes before `material()`.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'

export interface Print {
  text: string
  /** a smaller line under the words */
  sub?: string
  /** the board's size, metres */
  size: [number, number]
  board: string
  ink?: string
  /** a keyline inset from the edge */
  line?: string | null
  /** pixels a metre (default: 110, less for the big banners) */
  ppm?: number
  /** a row of little triangles along the top and bottom, like papel picado (the expo's banners) */
  picado?: string[]
}

const W = 2048
interface Cell { p: Print; w: number; h: number; x: number; y: number }

const FONT = (px: number) => `800 ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`

/** an atlas of prints and the quads that show them */
export class Prints {
  private cv = trackCanvas(document.createElement('canvas'), 'interior prints')
  private g: CanvasRenderingContext2D
  private cells = new Map<string, Cell>()
  private quads: { c: Cell; q: [V3, number, number][]; n: V3 }[] = []

  /** the atlas's height in pixels (2048 wide) */
  constructor(private H = 2048) {
    this.cv.width = W
    this.cv.height = H
    this.g = this.cv.getContext('2d')!
  }

  /** the print's cell (drawn once per distinct print, packed when the quads are taken): its size in pixels */
  private cell(p: Print) {
    const key = JSON.stringify(p)
    const had = this.cells.get(key)
    if (had) return had
    // (the big banners, read from across a hall, at no more than 40 px a metre; nothing wider than 900 px)
    let ppm = Math.min(p.ppm ?? 90, p.size[0] > 6 ? 40 : Infinity)
    if (p.size[0] * ppm > 900) ppm = 900 / p.size[0]
    const c = { p, w: Math.min(900, Math.round(p.size[0] * ppm)), h: Math.max(8, Math.round(p.size[1] * ppm)), x: 0, y: 0 }
    this.cells.set(key, c)
    return c
  }

  /** packs the cells, tallest first, in shelves; draws them */
  private pack() {
    let [x, y, row] = [0, 0, 0]
    for (const c of [...this.cells.values()].sort((a, b) => b.h - a.h)) {
      if (x + c.w > W) {
        x = 0
        y += row + 2
        row = 0
      }
      if (y + c.h > this.H) throw new Error(`cintermex prints: the atlas is full (${this.cells.size} prints, ${[...this.cells.values()].reduce((a, q) => a + q.w * q.h, 0)} px², tallest ${[...this.cells.values()].sort((a, q) => q.w * q.h - a.w * a.h).slice(0, 12).map((q) => `${q.p.text} ${q.w}×${q.h}`).join(', ')})`)
      c.x = x
      c.y = y
      x += c.w + 2
      row = Math.max(row, c.h)
      this.draw(c.p, [c.x, c.y, c.w, c.h])
    }
  }

  private draw(p: Print, [x, y, w, h]: [number, number, number, number]) {
    const g = this.g
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.fillStyle = p.board
    g.fillRect(x - 1, y - 1, w + 2, h + 2)
    const ink = p.ink ?? '#ffffff'
    let pad = 0
    if (p.picado) {
      // little paper flags along the top and bottom edges
      const n = Math.max(6, Math.round(w / (h * 0.16)))
      const fw = w / n
      const fh = h * 0.12
      for (let i = 0; i < n; i++) {
        g.fillStyle = p.picado[i % p.picado.length]!
        g.beginPath()
        g.moveTo(x + i * fw, y)
        g.lineTo(x + (i + 1) * fw, y)
        g.lineTo(x + (i + 0.5) * fw, y + fh)
        g.fill()
        g.beginPath()
        g.moveTo(x + i * fw, y + h)
        g.lineTo(x + (i + 1) * fw, y + h)
        g.lineTo(x + (i + 0.5) * fw, y + h - fh)
        g.fill()
      }
      pad = fh
    }
    if (p.line) {
      g.strokeStyle = p.line
      g.lineWidth = Math.max(2, h * 0.04)
      const inset = Math.max(3, h * 0.07) + pad
      g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2)
    }
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const room = w * 0.88
    const fit = (text: string, max: number) => {
      let fs = max
      g.font = FONT(fs)
      while (g.measureText(text).width > room && fs > 6) g.font = FONT((fs *= 0.94))
      return fs
    }
    const inner = h - pad * 2
    if (p.sub) {
      const fs = fit(p.text, inner * 0.46)
      g.font = FONT(fs)
      g.fillText(p.text, x + w / 2, y + pad + inner * 0.36)
      const ss = fit(p.sub, inner * 0.22)
      g.font = FONT(ss).replace('800', '600')
      g.fillText(p.sub, x + w / 2, y + pad + inner * 0.76)
    } else {
      const fs = fit(p.text, inner * 0.66)
      g.font = FONT(fs)
      g.fillText(p.text, x + w / 2, y + pad + inner * 0.54)
    }
    g.restore()
  }

  /** a print on a quad centred at `c`, its words reading along `right`, upright along `up` (its face toward right × up) */
  quad(p: Print, c: V3, right: V3, up: V3 = [0, 1, 0]) {
    const cell = this.cell(p)
    const [hw, hh] = [p.size[0] / 2, p.size[1] / 2]
    const at = (sx: number, sy: number): V3 => [c[0] + right[0] * hw * sx + up[0] * hh * sy, c[1] + right[1] * hw * sx + up[1] * hh * sy, c[2] + right[2] * hw * sx + up[2] * hh * sy]
    const n: V3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]]
    // (corner, its u and v in the cell: 0 left / bottom, 1 right / top)
    this.quads.push({ c: cell, n, q: [[at(-1, -1), 0, 0], [at(1, -1), 1, 0], [at(1, 1), 1, 1], [at(-1, -1), 0, 0], [at(1, 1), 1, 1], [at(-1, 1), 0, 1]] })
  }

  get triangles() {
    return this.quads.length * 2
  }

  /** packs and draws the atlas, and gives the quads as one geometry */
  take() {
    this.pack()
    const pos: number[] = []
    const nrm: number[] = []
    const uv: number[] = []
    for (const { c, q, n } of this.quads)
      for (const [p, s, t] of q) {
        pos.push(...p)
        nrm.push(...n)
        // (texture v runs up; the canvas's rows run down)
        uv.push((c.x + 0.5 + s * (c.w - 1)) / W, 1 - (c.y + 0.5 + (1 - t) * (c.h - 1)) / this.H)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeBoundingSphere()
    this.quads = []
    return g
  }

  /** the atlas's material: matte print, mipmapped, pulled toward the camera in depth */
  material() {
    const tex = new THREE.CanvasTexture(this.cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    tex.generateMipmaps = true
    tex.minFilter = THREE.LinearMipmapLinearFilter
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  }
}
