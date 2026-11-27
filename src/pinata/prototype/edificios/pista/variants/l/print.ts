// PROTOTYPE — the Pista de Hielo, variant L: its boards' prints. The kit's sign (../../../kit/sign) prints one line; the
// rink's boards stack "PISTA DE HIELO" over a bigger "FUNDIDORA" (w01, w03, w04), so this is the kit's print copied
// with lines: a crisp canvas texture, mipmapped so it stays sharp up close and fades clean from across the park, on a
// plane standing `out` proud of the board, pulled toward the camera in depth so it never z-fights the board.
import * as THREE from 'three'
import type { V3 } from '../../../kit/parts'

export interface Print {
  /** the lines, top to bottom, each with its relative height */
  lines: { text: string; size: number }[]
  /** the print's size, metres */
  size: [number, number]
  board: string
  ink: string
  /** a keyline inset from the edge; null for none */
  line?: string | null
}

/** the print as a texture, `px` pixels per metre */
export function printTexture({ lines, size, board, ink, line = null }: Print, px = 160) {
  const W = Math.round(size[0] * px)
  const H = Math.round(size[1] * px)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = board
  g.fillRect(0, 0, W, H)
  if (line) {
    g.strokeStyle = line
    g.lineWidth = Math.min(W, H) * 0.035
    const i = Math.min(W, H) * 0.08
    g.strokeRect(i, i, W - 2 * i, H - 2 * i)
  }
  // the lines share 74% of the height (a fifth of a line's height between them), each as wide as the board allows
  const total = lines.reduce((s, l) => s + l.size, 0) + 0.2 * (lines.length - 1) * (lines[0]?.size ?? 1)
  const unit = (H * 0.74) / total
  const room = W - H * 0.24
  const font = (s: number) => `800 ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.fillStyle = ink
  g.textBaseline = 'alphabetic'
  g.textAlign = 'center'
  let y = H * 0.13
  for (const l of lines) {
    // the cap height is ~0.72 of the font size: the line's box is its caps
    let fs = (unit * l.size) / 0.72
    g.font = font(fs)
    while (g.measureText(l.text).width > room && fs > 8) g.font = font((fs *= 0.95))
    y += unit * l.size
    g.fillText(l.text, W / 2, y)
    y += unit * 0.2 * (lines[0]?.size ?? 1)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** the printed face: a plane of `size` centred on `at`, facing yaw (0 faces +z), `out` metres proud of it */
export function printFace(p: Print & { at: V3; yaw: number; out: number }) {
  const geometry = new THREE.PlaneGeometry(p.size[0], p.size[1]).translate(0, 0, p.out).rotateY(p.yaw).translate(...p.at)
  const material = new THREE.MeshStandardMaterial({ map: printTexture(p), roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return { geometry, material }
}
