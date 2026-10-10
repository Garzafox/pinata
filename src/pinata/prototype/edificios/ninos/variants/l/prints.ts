// PROTOTYPE — Niños CONARTE y Muscera, variant L: the two signs as crisp canvas prints (the kit's sign.ts can only print
// a word, and these need their marks): letters alone on a clear face (cut out by alpha), mipmapped so they stay sharp
// and clean from across the plaza, 6 cm off the wall with a polygon offset (as the kit's signFace).
//   NIÑOS CONARTE  dark letters high on the west gable, its five coloured shapes under them, left-aligned (w01)
//   muscera        the museum's lowercase pink letters with a yellow edge, on the portal's dark face (u05, u10)
import * as THREE from 'three'
import { INK } from './paint'

const PX = 128
const FONT = (s: number, w = 800) => `${w} ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`

function canvas(size: [number, number]) {
  const cv = document.createElement('canvas')
  cv.width = Math.round(size[0] * PX)
  cv.height = Math.round(size[1] * PX)
  return { cv, g: cv.getContext('2d')!, W: cv.width, H: cv.height }
}

function texture(cv: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** NIÑOS CONARTE over its shapes: the word on the upper 55%, the marks on the lower 40% from the word's left edge */
function ninosPrint(size: [number, number]) {
  const { cv, g, W, H } = canvas(size)
  const word = 'NIÑOS CONARTE'
  let fs = H * 0.42
  g.font = FONT(fs)
  while (g.measureText(word).width > W * 0.94 && fs > 10) g.font = FONT((fs *= 0.95))
  const w = g.measureText(word).width
  const x0 = (W - w) / 2
  g.fillStyle = INK.ninos
  g.textBaseline = 'alphabetic'
  g.fillText(word, x0, H * 0.44)
  // the marks, each about the row's height
  const r = H * 0.17
  const cy = H * 0.74
  let x = x0 + r
  // a red ring
  g.lineWidth = r * 0.62
  g.strokeStyle = INK.ring
  g.beginPath()
  g.arc(x, cy, r * 0.72, 0, Math.PI * 2)
  g.stroke()
  x += r * 2.3
  // two orange dots
  g.fillStyle = INK.dots
  for (const k of [0, 1]) {
    g.beginPath()
    g.arc(x + k * r * 1.05, cy + r * 0.15, r * 0.36, 0, Math.PI * 2)
    g.fill()
  }
  x += r * 2.6
  // an orange arc, open to the left
  g.strokeStyle = INK.arc
  g.lineWidth = r * 0.55
  g.beginPath()
  g.arc(x - r * 0.4, cy, r * 0.75, -Math.PI * 0.45, Math.PI * 0.45)
  g.stroke()
  x += r * 1.9
  // a pink bowl (a half disc, flat side up)
  g.fillStyle = INK.bowl
  g.beginPath()
  g.arc(x, cy - r * 0.2, r * 0.95, 0, Math.PI)
  g.closePath()
  g.fill()
  x += r * 2.6
  // a green wave: an S drawn as two half rings
  g.strokeStyle = INK.wave
  g.lineWidth = r * 0.5
  g.beginPath()
  g.arc(x - r * 0.45, cy, r * 0.5, Math.PI, 0, false)
  g.arc(x + r * 0.55, cy, r * 0.5, Math.PI, 0, true)
  g.stroke()
  return texture(cv)
}

/** "muscera" in pink lowercase, its yellow edge a stroke under the fill */
function musceraPrint(size: [number, number]) {
  const { cv, g, W, H } = canvas(size)
  const word = 'muscera'
  let fs = H * 0.8
  g.font = FONT(fs, 900)
  while (g.measureText(word).width > W * 0.9 && fs > 10) g.font = FONT((fs *= 0.95), 900)
  const w = g.measureText(word).width
  const x = (W - w) / 2
  const y = H * 0.72
  g.lineJoin = 'round'
  g.lineWidth = fs * 0.14
  g.strokeStyle = INK.musceraEdge
  g.strokeText(word, x, y)
  g.fillStyle = INK.muscera
  g.fillText(word, x, y)
  return texture(cv)
}

/** a print's face: a plane of `size` centred on `at`, facing yaw (0 faces +z), `out` metres proud of it */
export function printFace(kind: 'ninos' | 'muscera', size: [number, number], at: [number, number, number], yaw: number, out = 0.06) {
  const geometry = new THREE.PlaneGeometry(size[0], size[1]).translate(0, 0, out).rotateY(yaw).translate(...at)
  const map = kind === 'ninos' ? ninosPrint(size) : musceraPrint(size)
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, transparent: true, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return { geometry, material }
}
