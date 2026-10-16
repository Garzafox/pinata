// PROTOTYPE — Horno 3's interior: its printed signs, screens and photo walls (the kit's crisp-print rule, ../../kit/sign.ts:
// a mosaic can't letter a word), all on one canvas atlas, so every print of a kind is one mesh: the lettered boards
// (kit signTexture), the timeline frieze, the sepia photo walls, the show's screen. Each print is a plane `out` metres
// proud of its board, pulled forward in depth too (a polygon offset), so it never z-fights what it hangs on.
import * as THREE from 'three'
import { trackCanvas } from '../../../jardin/canvases'
import { type SignPrint, signTexture } from '../../kit/sign'

export interface Print {
  /** metres */
  w: number
  h: number
  /** a lettered board (the kit's print), or a drawing of its own on a W × H px canvas */
  sign?: SignPrint
  draw?: (g: CanvasRenderingContext2D, W: number, H: number) => void
}

export interface Placed {
  print: Print
  /** the plane's centre, the way it faces (rad, 0 faces +z), how far proud of `at` */
  at: [number, number, number]
  yaw: number
  out?: number
}

const ATLAS = 2048
/** how far a print stands off what it's on: in front of its backing board (5 cm deep) by 4 cm */
export const BACKED = 0.09

/** the prints on one atlas, as one mesh's geometry and its texture */
export function printsGeometry(items: Placed[]) {
  const cv = trackCanvas(document.createElement('canvas'), 'interior prints')
  cv.width = ATLAS
  cv.height = ATLAS
  const g = cv.getContext('2d')!
  // shelf packing, tallest first
  const order = items.map((_, i) => i).sort((a, b) => items[b]!.print.h / items[b]!.print.w - items[a]!.print.h / items[a]!.print.w)
  const uv: [number, number, number, number][] = new Array(items.length)
  // pixels a metre: as fine as fits (the frieze is long), shared so the shelves pack
  const area = items.reduce((s, p) => s + p.print.w * p.print.h, 0)
  let pxm = Math.min(150, Math.floor(Math.sqrt((ATLAS * ATLAS * 0.62) / area)))
  const pack = () => {
    let x = 0
    let y = 0
    let row = 0
    for (const i of order) {
      const p = items[i]!.print
      let W = Math.round(p.w * pxm)
      let H = Math.round(p.h * pxm)
      if (W > ATLAS) {
        H = Math.round((H * ATLAS) / W)
        W = ATLAS
      }
      if (x + W > ATLAS) {
        x = 0
        y += row + 4
        row = 0
      }
      if (y + H > ATLAS) return false
      uv[i] = [x, y, W, H]
      x += W + 4
      row = Math.max(row, H)
    }
    return true
  }
  while (!pack() && pxm > 8) pxm = Math.floor(pxm * 0.9)
  for (let i = 0; i < items.length; i++) {
    const [x, y, W, H] = uv[i]!
    const p = items[i]!.print
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.rect(0, 0, W, H)
    g.clip()
    if (p.sign) {
      const t = signTexture(p.sign, Math.max(40, Math.round(W / p.w)))
      g.drawImage(t.image as HTMLCanvasElement, 0, 0, W, H)
      t.dispose()
    } else p.draw?.(g, W, H)
    g.restore()
  }
  const pos: number[] = []
  const uvs: number[] = []
  const nrm: number[] = []
  items.forEach((it, i) => {
    const [x, y, W, H] = uv[i]!
    const { w, h } = it.print
    const c = Math.cos(it.yaw)
    const s = Math.sin(it.yaw)
    const n: [number, number, number] = [s, 0, c]
    const side: [number, number, number] = [c, 0, -s]
    const o = it.out ?? BACKED
    const P = (u: number, v: number) => [it.at[0] + side[0] * u + n[0] * o, it.at[1] + v, it.at[2] + side[2] * u + n[2] * o]
    const U = (u: number, v: number) => [(x + u * W) / ATLAS, 1 - (y + (1 - v) * H) / ATLAS]
    const q = [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)]
    const t = [U(0, 0), U(1, 0), U(1, 1), U(0, 1)]
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]!)
      uvs.push(...t[k]!)
      nrm.push(...n)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeBoundingSphere()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return { geometry, tex }
}

/** a lit board (lettering, photos): matte paper print */
export const boardMaterial = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
/** a screen: it shines by itself */
export const screenMaterial = (map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ map, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })

// ── the drawings ──────────────────────────────────────────────────────────────────────────────────────────────────

const FONT = (px: number, w = 800) => `${w} ${Math.round(px)}px "Helvetica Neue", Helvetica, Arial, sans-serif`

/** fits a line of text to a width */
function fit(g: CanvasRenderingContext2D, text: string, px: number, max: number, w = 800) {
  let s = px
  g.font = FONT(s, w)
  while (g.measureText(text).width > max && s > 6) g.font = FONT((s *= 0.94), w)
  return s
}

/** the timeline frieze: years in orange over a dark band, a line with dots, the captions in cream */
export function timeline(entries: [string, string][]): Print['draw'] {
  return (g, W, H) => {
    g.fillStyle = '#2b2a2e'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#f08a24'
    g.fillRect(0, H * 0.06, W, H * 0.025)
    const n = entries.length
    const cw = W / n
    g.strokeStyle = '#f7e9d2'
    g.lineWidth = H * 0.018
    g.beginPath()
    g.moveTo(cw * 0.2, H * 0.5)
    g.lineTo(W - cw * 0.2, H * 0.5)
    g.stroke()
    entries.forEach(([year, text], k) => {
      const x = cw * k + cw * 0.08
      g.fillStyle = '#f7e9d2'
      g.beginPath()
      g.arc(cw * k + cw * 0.5, H * 0.5, H * 0.045, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#f08a24'
      fit(g, year, H * 0.3, cw * 0.84)
      g.textBaseline = 'alphabetic'
      g.fillText(year, x, H * 0.4)
      g.fillStyle = '#f7e9d2'
      const words = text.split(' ')
      let line = ''
      let y = H * 0.66
      const px = H * 0.09
      g.font = FONT(px, 600)
      for (const w of words) {
        const t = line ? `${line} ${w}` : w
        if (g.measureText(t).width > cw * 0.84 && line) {
          g.fillText(line, x, y)
          line = w
          y += px * 1.2
        } else line = t
      }
      if (line) g.fillText(line, x, y)
    })
  }
}

/** a wall of old sepia photos: the furnace, the stoves, a row of workers, a pour of steel (cut-paper silhouettes) */
export function photos(seed: number, title?: string): Print['draw'] {
  return (g, W, H) => {
    g.fillStyle = '#2f2c2b'
    g.fillRect(0, 0, W, H)
    const top = title ? H * 0.2 : H * 0.06
    if (title) {
      g.fillStyle = '#f7e9d2'
      fit(g, title, H * 0.11, W * 0.9)
      g.textBaseline = 'middle'
      g.fillText(title, W * 0.05, H * 0.1)
    }
    const n = 3
    const pw = (W * 0.9) / n
    for (let k = 0; k < n; k++) {
      const x = W * 0.05 + k * pw + pw * 0.06
      const w = pw * 0.88
      const h = H - top - H * 0.08
      const grd = g.createLinearGradient(0, top, 0, top + h)
      grd.addColorStop(0, '#e8d6b4')
      grd.addColorStop(1, '#b8946a')
      g.fillStyle = '#f4ead6'
      g.fillRect(x - w * 0.04, top - w * 0.04, w * 1.08, h + w * 0.08)
      g.fillStyle = grd
      g.fillRect(x, top, w, h)
      g.fillStyle = '#4a3324'
      const kind = (seed + k) % 4
      const base = top + h * 0.92
      if (kind === 0) {
        // the furnace and its frame, a stack, the skip bridge
        g.fillRect(x + w * 0.38, top + h * 0.25, w * 0.22, h * 0.67)
        g.fillRect(x + w * 0.3, top + h * 0.2, w * 0.38, h * 0.06)
        g.fillRect(x + w * 0.75, top + h * 0.1, w * 0.06, h * 0.82)
        g.beginPath()
        g.moveTo(x + w * 0.42, top + h * 0.22)
        g.lineTo(x + w * 0.05, base)
        g.lineTo(x + w * 0.12, base)
        g.lineTo(x + w * 0.46, top + h * 0.26)
        g.fill()
      } else if (kind === 1) {
        // three domed stoves
        for (let s = 0; s < 3; s++) {
          const sx = x + w * (0.12 + s * 0.28)
          g.fillRect(sx, top + h * 0.3, w * 0.2, h * 0.62)
          g.beginPath()
          g.arc(sx + w * 0.1, top + h * 0.3, w * 0.1, Math.PI, 0)
          g.fill()
        }
      } else if (kind === 2) {
        // a row of workers in helmets
        for (let s = 0; s < 5; s++) {
          const sx = x + w * (0.1 + s * 0.18)
          g.fillRect(sx, top + h * 0.45, w * 0.1, h * 0.47)
          g.beginPath()
          g.arc(sx + w * 0.05, top + h * 0.38, w * 0.05, 0, Math.PI * 2)
          g.fill()
          g.fillRect(sx - w * 0.01, top + h * 0.33, w * 0.12, h * 0.03)
        }
      } else {
        // the pour: a ladle tipping, the stream, sparks
        g.fillRect(x + w * 0.15, top + h * 0.2, w * 0.3, h * 0.25)
        g.fillStyle = '#f6efe2'
        g.fillRect(x + w * 0.42, top + h * 0.4, w * 0.06, h * 0.45)
        for (let s = 0; s < 14; s++) g.fillRect(x + w * (0.3 + ((s * 37) % 50) / 100), top + h * (0.55 + ((s * 23) % 35) / 100), w * 0.015, w * 0.015)
        g.fillStyle = '#4a3324'
        g.fillRect(x + w * 0.3, top + h * 0.85, w * 0.4, h * 0.07)
      }
    }
  }
}

/** the Show del Horno's screen: the furnace at the moment of the pour, the title over it */
export const showScreen: Print['draw'] = (g, W, H) => {
  const grd = g.createRadialGradient(W * 0.5, H * 0.75, H * 0.05, W * 0.5, H * 0.6, W * 0.6)
  grd.addColorStop(0, '#fff3b0')
  grd.addColorStop(0.25, '#ffb12e')
  grd.addColorStop(0.6, '#c2421c')
  grd.addColorStop(1, '#2a0d08')
  g.fillStyle = grd
  g.fillRect(0, 0, W, H)
  // the furnace's silhouette and its frame
  g.fillStyle = '#1a0c08'
  g.fillRect(W * 0.38, H * 0.18, W * 0.24, H * 0.62)
  g.fillRect(W * 0.3, H * 0.12, W * 0.4, H * 0.05)
  g.fillRect(W * 0.32, H * 0.12, W * 0.025, H * 0.7)
  g.fillRect(W * 0.645, H * 0.12, W * 0.025, H * 0.7)
  // the stream
  g.fillStyle = '#fff6c8'
  g.fillRect(W * 0.485, H * 0.62, W * 0.03, H * 0.3)
  // sparks
  for (let s = 0; s < 90; s++) {
    const a = (s * 2.39996) % (Math.PI * 2)
    const r = ((s * 53) % 100) / 100
    g.fillStyle = s % 3 ? '#ffe27a' : '#ffffff'
    g.fillRect(W * 0.5 + Math.cos(a) * W * 0.3 * r, H * 0.78 - Math.abs(Math.sin(a)) * H * 0.5 * r, W * 0.006, W * 0.006)
  }
  g.fillStyle = '#ffffff'
  g.textBaseline = 'alphabetic'
  fit(g, 'SHOW DEL HORNO', H * 0.16, W * 0.8, 900)
  const tw = g.measureText('SHOW DEL HORNO').width
  g.fillText('SHOW DEL HORNO', (W - tw) / 2, H * 0.1 + H * 0.06)
}

/** a panel of interpretive text: a title band, the lines below */
export function panel(title: string, lines: string[], color = '#f08a24'): Print['draw'] {
  return (g, W, H) => {
    g.fillStyle = '#26252a'
    g.fillRect(0, 0, W, H)
    g.fillStyle = color
    g.fillRect(0, 0, W, H * 0.3)
    g.fillStyle = '#231c19'
    g.textBaseline = 'middle'
    fit(g, title, H * 0.2, W * 0.9)
    g.fillText(title, W * 0.05, H * 0.155)
    g.fillStyle = '#f7e9d2'
    const px = Math.min(H * 0.13, (H * 0.62) / Math.max(1, lines.length) / 1.2)
    lines.forEach((l, k) => {
      fit(g, l, px, W * 0.9, 600)
      g.fillText(l, W * 0.05, H * 0.3 + px * 0.9 + k * px * 1.25)
    })
  }
}
