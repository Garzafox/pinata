// PROTOTYPE — Nave Lewis inside: its printed things (the fascias, the banners, the history panels, the signs, the
// Lotería cards, the papel picado) as crisp canvas prints, like the kit's sign.ts, but all of them packed into one
// atlas so the whole hall's lettering is one material and a draw call or two: each print is drawn once into its own
// padded cell, and each placement is a quad mapping it. Cut-outs (the papel picado's holes) are its transparent pixels,
// dropped by alphaTest. The quads sit 4 cm proud of what they're printed on, with a polygon offset.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import type { V3 } from '../../kit/parts'

export type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void

interface Entry {
  w: number
  h: number
  draw: Draw
  bg?: string
  x: number
  y: number
}

const ATLAS_W = 2048
const PAD = 6

export const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'

/** text as big as fits the box (w × h, px) centred on (cx, cy) */
export function fit(g: CanvasRenderingContext2D, text: string, cx: number, cy: number, w: number, h: number, color: string, weight = 800) {
  let fs = h
  g.font = `${weight} ${fs}px ${FONT}`
  while (g.measureText(text).width > w && fs > 6) g.font = `${weight} ${(fs *= 0.94)}px ${FONT}`
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, cx, cy + fs * 0.04)
}

export class Prints {
  private entries = new Map<string, Entry>()
  private layers = new Map<string, { pos: number[]; uv: number[]; nrm: number[]; key: string[] }>()
  quads = 0

  /** pixels a metre, and the widest cell */
  constructor(
    private ppm = 110,
    private maxPx = 900,
  ) {}

  has(key: string) {
    return this.entries.has(key)
  }

  /** a print (once per key), `size` its aspect in metres; `bg` fills its padding (so its edge never bleeds) */
  def(key: string, size: [number, number], draw: Draw, bg?: string) {
    if (this.entries.has(key)) return key
    let w = size[0] * this.ppm
    let h = size[1] * this.ppm
    const k = Math.min(1, this.maxPx / Math.max(w, h))
    w = Math.max(8, Math.round(w * k))
    h = Math.max(8, Math.round(h * k))
    this.entries.set(key, { w, h, draw, bg, x: 0, y: 0 })
    return key
  }

  /** a placement of print `key`: a quad centred on `at`, `right` and `up` its unit axes (right × up is its face), size m */
  quad(key: string, at: V3, right: V3, up: V3, size: [number, number], layer = 'main') {
    const l = this.layers.get(layer) ?? { pos: [], uv: [], nrm: [], key: [] }
    this.layers.set(layer, l)
    const [hw, hh] = [size[0] / 2, size[1] / 2]
    const c = (i: number, j: number): V3 => [at[0] + right[0] * hw * i + up[0] * hh * j, at[1] + right[1] * hw * i + up[1] * hh * j, at[2] + right[2] * hw * i + up[2] * hh * j]
    const n: V3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]]
    const corners = [c(-1, -1), c(1, -1), c(1, 1), c(-1, -1), c(1, 1), c(-1, 1)]
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]
    corners.forEach((q, k) => {
      l.pos.push(...q)
      l.nrm.push(...n)
      l.uv.push(...uvs[k]!)
      l.key.push(key)
    })
    this.quads++
  }

  /** a print facing yaw (0 faces +z), upright, `out` m along its facing from `at` */
  face(key: string, at: V3, yaw: number, size: [number, number], out = 0.04, layer = 'main') {
    const f: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
    const right: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
    this.quad(key, [at[0] + f[0] * out, at[1], at[2] + f[2] * out], right, [0, 1, 0], size, layer)
  }

  /** a card hanging free, printed both sides (each reads right from its side) */
  hang(key: string, at: V3, yaw: number, size: [number, number], back = key, layer = 'main') {
    this.face(key, at, yaw, size, 0.012, layer)
    this.face(back, at, yaw + Math.PI, size, 0.012, layer)
  }

  /** packs the atlas and draws it; the material, and each layer's geometry */
  build() {
    // shelf packing, tallest first
    const list = [...this.entries.values()].sort((a, b) => b.h - a.h)
    let x = 0
    let y = 0
    let shelf = 0
    for (const e of list) {
      if (x + e.w + 2 * PAD > ATLAS_W) {
        x = 0
        y += shelf
        shelf = 0
      }
      e.x = x + PAD
      e.y = y + PAD
      x += e.w + 2 * PAD
      shelf = Math.max(shelf, e.h + 2 * PAD)
    }
    const H = y + shelf
    const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
    cv.width = ATLAS_W
    cv.height = Math.max(8, H)
    const g = cv.getContext('2d')!
    for (const e of list) {
      g.save()
      if (e.bg) {
        g.fillStyle = e.bg
        g.fillRect(e.x - PAD, e.y - PAD, e.w + 2 * PAD, e.h + 2 * PAD)
      }
      g.translate(e.x, e.y)
      g.beginPath()
      g.rect(0, 0, e.w, e.h)
      g.clip()
      e.draw(g, e.w, e.h)
      g.restore()
    }
    const map = new THREE.CanvasTexture(cv)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    const geometry = (layer: string) => {
      const l = this.layers.get(layer)
      if (!l) return null
      const uv: number[] = []
      for (let i = 0; i < l.key.length; i++) {
        const e = this.entries.get(l.key[i]!)!
        const u = (e.x + l.uv[2 * i]! * e.w) / ATLAS_W
        const v = 1 - (e.y + (1 - l.uv[2 * i + 1]!) * e.h) / cv.height
        uv.push(u, v)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3))
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(l.nrm, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.computeBoundingSphere()
      return geo
    }
    return { material, geometry, height: cv.height }
  }
}
