// PROTOTYPE — the Papalote Museo del Niño, variant L: its logo as a crisp canvas print (the kit's signs print one line;
// this is Papalote's own mark, after the kit's sign.ts): the butterfly-kite (two hollow upper wings, two ringed lower
// ones, a body), "PAPALOTE · MUSEO DEL NIÑO" curving under it and "MONTERREY" below, in lime (u06), letters alone on a
// clear face, stood `out` metres off its wall and pulled toward the camera in depth, so it never z-fights the brick.
import * as THREE from 'three'
import { LIME } from './paint'

const PX = 128

function logoTexture([w, h]: [number, number], words: boolean) {
  const W = Math.round(w * PX)
  const H = Math.round(h * PX)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = LIME
  g.strokeStyle = '#4d5a18'
  g.lineJoin = 'round'
  // the butterfly-kite
  const cx = W * 0.5
  const cy = words ? H * 0.3 : H * 0.45
  const s = (words ? H * 0.13 : H * 0.24)
  const cut = (draw: () => void) => {
    g.save()
    g.globalCompositeOperation = 'destination-out'
    draw()
    g.fill()
    g.restore()
  }
  const quad = (x: number, y: number, r: number, turn: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.beginPath()
    g.roundRect(-r, -r, 2 * r, 2 * r, r * 0.35)
    g.restore()
  }
  for (const k of [-1, 1]) {
    // an upper wing: a rounded square, hollow
    quad(cx + k * s * 0.95, cy - s * 0.55, s * 0.72, k * 0.35)
    g.fill()
    cut(() => quad(cx + k * s * 0.95, cy - s * 0.55, s * 0.36, k * 0.35))
    // a lower wing: a ring
    g.beginPath()
    g.arc(cx + k * s * 0.75, cy + s * 0.75, s * 0.52, 0, Math.PI * 2)
    g.fill()
    cut(() => {
      g.beginPath()
      g.arc(cx + k * s * 0.75, cy + s * 0.75, s * 0.24, 0, Math.PI * 2)
    })
  }
  // the body and its feelers
  g.lineCap = 'round'
  g.lineWidth = s * 0.22
  g.strokeStyle = LIME
  g.beginPath()
  g.moveTo(cx, cy - s * 1.1)
  g.lineTo(cx, cy + s * 1.1)
  g.stroke()
  g.lineWidth = s * 0.1
  for (const k of [-1, 1]) {
    g.beginPath()
    g.moveTo(cx, cy - s * 1.05)
    g.quadraticCurveTo(cx + k * s * 0.2, cy - s * 1.6, cx + k * s * 0.55, cy - s * 1.7)
    g.stroke()
  }
  if (words) {
    const font = (px: number) => `800 ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    // the arc under the butterfly, read left to right
    const text = 'PAPALOTE · MUSEO DEL NIÑO'
    const R = s * 2.75
    const fs = H * 0.068
    g.font = font(fs)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const span = Math.PI * 1.05
    const chars = [...text]
    chars.forEach((ch, i) => {
      const a = Math.PI / 2 + span / 2 - (span * (i + 0.5)) / chars.length
      g.save()
      g.translate(cx + R * Math.cos(a), cy + R * Math.sin(a))
      g.rotate(a - Math.PI / 2)
      g.fillText(ch, 0, 0)
      g.restore()
    })
    // MONTERREY below, big
    let big = H * 0.15
    g.font = font(big)
    while (g.measureText('MONTERREY').width > W * 0.92 && big > 8) g.font = font((big *= 0.95))
    g.fillText('MONTERREY', cx, H * 0.9)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** the printed logo: a plane of `size` centred on `at`, facing yaw (0 faces +z), `out` metres proud of its wall;
 *  `words` false prints the butterfly alone (the fin) */
export function logoFace({ at, yaw, size, out, words = true }: { at: [number, number, number]; yaw: number; size: [number, number]; out: number; words?: boolean }) {
  const geometry = new THREE.PlaneGeometry(size[0], size[1]).translate(0, 0, out).rotateY(yaw).translate(...at)
  const material = new THREE.MeshStandardMaterial({
    map: logoTexture(size, words), roughness: 0.7, metalness: 0, transparent: true, alphaTest: 0.35,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  })
  return { geometry, material }
}
