// PROTOTYPE — variant M's "horno³" sign: an orange card board with its face printed from a canvas (big, heavy dark
// letters and a raised ³, a thin cream keyline), so it reads from the base view. The board's body is cut card in the
// sheet; the printed face is its own small mesh with the canvas texture.
import * as THREE from 'three'
import { type Sheet, type V3, hex } from './sheet'

const ORANGE = '#ee7a1f'
const INK = '#1e1b19'

/** the printed face, as a texture (w × h px for a board of aspect w/h) */
function signTexture(text: string, aspect: number) {
  const h = 256
  const w = Math.round(h * aspect)
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const g = cv.getContext('2d')!
  g.fillStyle = ORANGE
  g.fillRect(0, 0, w, h)
  // a cream keyline just inside the edge
  g.strokeStyle = '#f7e6c8'
  g.lineWidth = 7
  g.strokeRect(14, 14, w - 28, h - 28)
  // the word, and its ³ small and raised
  const base = text.replace(/[³²¹]/g, '')
  const sup = text.slice(base.length).replace('³', '3').replace('²', '2').replace('¹', '1')
  g.fillStyle = INK
  g.textBaseline = 'alphabetic'
  const font = (px: number) => `900 ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  let size = 200
  g.font = font(size)
  const supScale = 0.5
  const measure = () => g.measureText(base).width + (sup ? g.measureText(sup).width * supScale + size * 0.04 : 0)
  while (measure() > w * 0.84 && size > 40) g.font = font((size -= 4))
  const total = measure()
  const x0 = (w - total) / 2
  const y0 = h * 0.5 + size * 0.36
  g.fillText(base, x0, y0)
  if (sup) {
    const bw = g.measureText(base).width
    g.font = font(size * supScale)
    g.fillText(sup, x0 + bw + size * 0.04, y0 - size * 0.42)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/**
 * The sign: its board (cut card, orange, with a dark back and pale cut edge) goes into `card`; the printed face is
 * returned as its own mesh. `at` is the board's centre, facing yaw (0 faces +z), size [w, h].
 */
export function horno3Sign(card: Sheet, text: string, at: V3, yaw: number, size: [number, number], back = 0.3) {
  const [w, h] = size
  const u: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const n: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const f = { o: at, u, v: [0, 1, 0] as V3, n }
  // the board: from `back` behind the centre plane to just in front of it
  card.card([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [], f, -back, 0.12, hex(ORANGE), { back: hex('#2a2522') })
  const geometry = new THREE.PlaneGeometry(w, h)
  geometry.rotateY(yaw)
  geometry.translate(at[0] + n[0] * 0.135, at[1], at[2] + n[2] * 0.135)
  const material = new THREE.MeshStandardMaterial({ map: signTexture(text, w / h), roughness: 0.9, metalness: 0 })
  return { geometry, material, triangles: 2 }
}
