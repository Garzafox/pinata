// PROTOTYPE — Horno 3, variant K (cartón pintado): a lettered board. The one piece that uses a texture: the lettering
// is painted onto a canvas (big, bold, dark on orange, so it reads from across the plaza), and the board is a slab of
// card whose edges and back take the canvas's plain orange margin. Any landmark's name board can reuse it.
import * as THREE from 'three'
import { SIGN_DEPTH, type Sign } from '../../blueprint'

export interface SignColours {
  board: string
  ink: string
  rim: string
}

function lettering(text: string, w: number, h: number, c: SignColours): THREE.CanvasTexture {
  const H = 320
  const W = Math.round((H * w) / h)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = c.board
  g.fillRect(0, 0, W, H)
  // a hand-painted darker rim just inside the edge
  g.strokeStyle = c.rim
  g.lineWidth = H * 0.05
  g.lineJoin = 'round'
  const m = H * 0.09
  g.strokeRect(m, m, W - 2 * m, H - 2 * m)
  // the word, as big as fits
  g.fillStyle = c.ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = H * 0.72
  const font = (s: number) => `900 ${s}px "Arial Rounded MT Bold", "Arial Black", "Helvetica Neue", Arial, sans-serif`
  g.font = font(size)
  const fit = (W - 4 * m) / g.measureText(text).width
  if (fit < 1) size *= fit
  g.font = font(size)
  g.fillText(text, W / 2, H * 0.5 + size * 0.04)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** the board: its back flush on the wall at the sign's point, standing out along its yaw (0 faces +z) */
export function signMesh(p: Sign, c: SignColours = { board: '#ef8a24', ink: '#2a211d', rim: '#c9661b' }, depth = SIGN_DEPTH) {
  const [w, h] = p.size
  const g = new THREE.BoxGeometry(w, h, depth)
  // every face but the front (+z, faces 4) takes the plain orange margin of the canvas
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let face = 0; face < 6; face++) {
    if (face === 4) continue
    for (let k = 0; k < 4; k++) uv.setXY(face * 4 + k, 0.004, 0.5)
  }
  g.translate(0, 0, depth / 2).rotateY(p.yaw).translate(...p.at)
  const material = new THREE.MeshStandardMaterial({ map: lettering(p.text, w, h, c), roughness: 0.88, metalness: 0 })
  return { geometry: g, material }
}
